import { Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { HANDOVER_PERMISSION_KEYS } from '@erp/shared-types';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AiGovernanceService } from '../ai/ai-governance.service';
import { AuditService, NumberingService } from '../shared/shared.services';
import { HandoverService } from './handover.service';

@ApiTags('Project Handover, Snags, DLP, Retention & Assets')
@ApiBearerAuth()
@Controller('handover')
export class HandoverController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly handoverService: HandoverService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly aiGovernance: AiGovernanceService,
  ) {}

  @Get('records')
  async listHandovers(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.handoverRecord.findMany({
      where: { companyId: req.user!.companyId },
      include: { checklists: true, snags: true, dlp: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('records')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.CREATE)
  async createHandover(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      contractId?: string;
      checklistItems?: { category: string; title: string; department?: string; isMandatory?: boolean }[];
    },
  ) {
    const handoverNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'HND');
    const defaultChecklist = body.checklistItems?.length
      ? body.checklistItems
      : [
          { category: 'BOQ', title: 'Final BOQ & Measurement Verification', department: 'QS', isMandatory: true },
          { category: 'AS_BUILT', title: 'Approved As-Built Drawings Package', department: 'Design', isMandatory: true },
          { category: 'TESTING', title: 'Testing & Commissioning Certificates', department: 'QA', isMandatory: true },
          { category: 'O_AND_M', title: 'O&M Manuals & Warranty Documents', department: 'MEP', isMandatory: true },
        ];

    const record = await this.prisma.raw.handoverRecord.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        contractId: body.contractId,
        handoverNumber,
        checklists: { create: defaultChecklist },
      },
      include: { checklists: true },
    });
    return { success: true, data: record };
  }

  @Post('checklists/:itemId/complete')
  async updateChecklistItem(
    @Req() req: AuthenticatedRequest,
    @Param('itemId') itemId: string,
    @Body() body: { status: 'COMPLETED' | 'WAIVED'; waiverReason?: string },
  ) {
    const updated = await this.prisma.raw.handoverChecklistItem.update({
      where: { id: itemId },
      data: {
        status: body.status,
        waiverReason: body.waiverReason,
        verifiedById: req.user!.sub,
        verifiedAt: new Date(),
      },
    });
    return { success: true, data: updated };
  }

  @Post('records/:id/finalize')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.APPROVE)
  async finalizeHandover(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { clientAcceptedBy?: string; dlpDurationMonths?: number; contractorId?: string },
  ) {
    const rec = await this.prisma.raw.handoverRecord.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: { checklists: true },
    });
    if (!rec) throw new NotFoundException('Handover record not found');

    this.handoverService.assertChecklistReadyForHandover(rec.checklists);

    const startDate = new Date();
    const durationMonths = body.dlpDurationMonths ?? 12;
    const endDate = this.handoverService.computeDlpEndDate(startDate, durationMonths);

    const finalized = await this.prisma.raw.$transaction(async (tx) => {
      const updated = await tx.handoverRecord.update({
        where: { id: rec.id },
        data: {
          status: 'COMPLETED',
          pmApprovedById: req.user!.sub,
          qaApprovedById: req.user!.sub,
          financeClearedById: req.user!.sub,
          clientAcceptedBy: body.clientAcceptedBy ?? 'Client Representative',
          certificateIssuedAt: startDate,
        },
      });
      await tx.dlpRecord.create({
        data: {
          companyId: req.user!.companyId,
          projectId: rec.projectId,
          contractId: rec.contractId,
          handoverId: rec.id,
          contractorId: body.contractorId,
          durationMonths,
          startDate,
          endDate,
          status: 'ACTIVE',
        },
      });
      return updated;
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'HANDOVER_FINALIZED_AND_DLP_STARTED',
      entityType: 'HandoverRecord',
      entityId: rec.id,
    });

    return { success: true, data: finalized };
  }

  // =========================================================================
  // SNAG & DEFECT MANAGEMENT
  // =========================================================================

  @Get('snags')
  async listSnags(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.snagDefectItem.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('snags')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.DEFECT_MANAGE)
  async createSnag(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      handoverId?: string;
      dlpId?: string;
      locationPath: string;
      category: string;
      severity?: string;
      priority?: string;
      description: string;
      contractorId?: string;
      rectificationDue?: string;
    },
  ) {
    const defectNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'SNG');
    const snag = await this.prisma.raw.snagDefectItem.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        handoverId: body.handoverId,
        dlpId: body.dlpId,
        defectNumber,
        locationPath: body.locationPath,
        category: body.category,
        severity: body.severity ?? 'MEDIUM',
        priority: body.priority ?? 'P2',
        description: body.description,
        contractorId: body.contractorId,
        rectificationDue: body.rectificationDue ? new Date(body.rectificationDue) : undefined,
      },
    });
    return { success: true, data: snag };
  }

  @Post('snags/:id/transition')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.DEFECT_INSPECT)
  async transitionSnag(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { status: 'ASSIGNED' | 'RECTIFIED' | 'REINSPECTED' | 'REOPENED' | 'CLOSED' },
  ) {
    const snag = await this.prisma.raw.snagDefectItem.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!snag) throw new NotFoundException('Snag not found');

    const updated = await this.prisma.raw.snagDefectItem.update({
      where: { id: snag.id },
      data: {
        status: body.status,
        inspectedById: req.user!.sub,
        ...(body.status === 'CLOSED' ? { closedById: req.user!.sub } : {}),
      },
    });
    return { success: true, data: updated };
  }

  // =========================================================================
  // DLP & RETENTION / SECURITY GUARANTEES
  // =========================================================================

  @Get('dlp')
  async listDlpRecords(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.dlpRecord.findMany({ where: { companyId: req.user!.companyId } });
    return { success: true, data };
  }

  @Post('dlp/:id/extend')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.DLP_MANAGE)
  async extendDlp(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { additionalMonths: number; reason: string },
  ) {
    const dlp = await this.prisma.raw.dlpRecord.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!dlp) throw new NotFoundException('DLP record not found');

    const baseDate = dlp.extendedEndDate ?? dlp.endDate;
    const extendedEndDate = this.handoverService.computeDlpEndDate(baseDate, body.additionalMonths);
    const updated = await this.prisma.raw.dlpRecord.update({
      where: { id: dlp.id },
      data: { extendedEndDate, extensionReason: body.reason, status: 'EXTENDED' },
    });
    return { success: true, data: updated };
  }

  @Get('retentions')
  async listRetentions(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.retentionSecurityRecord.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('retentions')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.DLP_MANAGE)
  async createRetention(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      contractId?: string;
      contractorId?: string;
      recordKind: string;
      referenceNo: string;
      amount: number;
      retentionPercent?: number;
      releaseCondition: string;
      expiryDate?: string;
    },
  ) {
    const rec = await this.prisma.raw.retentionSecurityRecord.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        contractId: body.contractId,
        contractorId: body.contractorId,
        recordKind: body.recordKind,
        referenceNo: body.referenceNo,
        amount: body.amount,
        retentionPercent: body.retentionPercent ?? 5,
        releaseCondition: body.releaseCondition,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      },
    });
    return { success: true, data: rec };
  }

  @Post('retentions/:id/release')
  @RequirePermissions(HANDOVER_PERMISSION_KEYS.RETENTION_APPROVE)
  async releaseRetention(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { defectCleared: boolean; financeCleared: boolean },
  ) {
    const ret = await this.prisma.raw.retentionSecurityRecord.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!ret) throw new NotFoundException('Retention record not found');

    const openSnagsCount = await this.prisma.raw.snagDefectItem.count({
      where: {
        companyId: req.user!.companyId,
        projectId: ret.projectId,
        status: { not: 'CLOSED' },
      },
    });

    this.handoverService.assertRetentionReleaseEligible({
      defectCleared: body.defectCleared,
      financeCleared: body.financeCleared,
      openSnagsCount,
      hasAuthorizedApprover: Boolean(req.user?.sub),
    });

    const updated = await this.prisma.raw.retentionSecurityRecord.update({
      where: { id: ret.id },
      data: {
        defectCleared: true,
        financeCleared: true,
        status: 'RELEASED',
        approvedById: req.user!.sub,
        releasedAt: new Date(),
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'RETENTION_RELEASED',
      entityType: 'RetentionSecurityRecord',
      entityId: ret.id,
    });

    return { success: true, data: updated };
  }

  @Post('ai/run')
  async runHandoverAi(@Req() req: AuthenticatedRequest) {
    const governance = this.aiGovernance.evaluateActionGovernance('CONTRACT_EXECUTION', false);
    const [openSnags, activeDlps, heldRetentions] = await Promise.all([
      this.prisma.raw.snagDefectItem.count({ where: { companyId: req.user!.companyId, status: { not: 'CLOSED' } } }),
      this.prisma.raw.dlpRecord.count({ where: { companyId: req.user!.companyId, status: { in: ['ACTIVE', 'EXTENDED'] } } }),
      this.prisma.raw.retentionSecurityRecord.count({ where: { companyId: req.user!.companyId, status: 'HELD' } }),
    ]);

    return {
      success: true,
      data: {
        agent: 'HANDOVER_DLP_AI',
        governance,
        summary: `Open snags: ${openSnags}. Active DLP windows: ${activeDlps}. Held retentions/guarantees: ${heldRetentions}. Retention release & final handover require human sign-off.`,
      },
    };
  }
}
