import { Body, Controller, Get, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService, NumberingService } from '../shared/shared.services';
import { OfflineSyncService, type OfflineMutationItem, type SyncItemResult } from './offline-sync.service';

@ApiTags('Site Operations, DPR & Offline Sync')
@ApiBearerAuth()
@Controller('site')
export class SiteController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly syncService: OfflineSyncService,
  ) {}

  @Get('sites')
  async listSites(@Req() req: AuthenticatedRequest, @Query('projectId') projectId?: string) {
    const sites = await this.prisma.raw.projectSite.findMany({
      where: { companyId: req.user!.companyId, ...(projectId ? { projectId } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    return { success: true, data: sites };
  }

  @Post('sites')
  async createSite(
    @Req() req: AuthenticatedRequest,
    @Body() body: { projectId: string; code: string; name: string; location: string; zonesJson?: string[] },
  ) {
    const site = await this.prisma.raw.projectSite.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        code: body.code.toUpperCase(),
        name: body.name,
        location: body.location,
        zonesJson: (body.zonesJson ?? ['Zone A']) as object,
      },
    });
    return { success: true, data: site };
  }

  @Get('dprs')
  async listDprs(@Req() req: AuthenticatedRequest, @Query('siteId') siteId?: string) {
    const dprs = await this.prisma.raw.dailyProgressReport.findMany({
      where: { companyId: req.user!.companyId, ...(siteId ? { siteId } : {}) },
      orderBy: { reportDate: 'desc' },
    });
    return { success: true, data: dprs };
  }

  @Post('dprs')
  async createDpr(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      siteId: string;
      reportDate: string;
      weather: string;
      siteConditions: string;
      manpowerSummaryJson: Record<string, unknown>;
      workCompletedJson: unknown[];
      qtyCompletedJson: unknown[];
      materialsConsumedJson: unknown[];
      equipmentUsedJson: unknown[];
      subcontractorActivityJson?: unknown[];
      delaysJson?: unknown[];
      hindrancesJson?: unknown[];
      safetyObservations?: string;
      photosJson?: string[];
      remarks?: string;
      clientMutationId?: string;
    },
  ) {
    const dprNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'DPR');
    const dpr = await this.prisma.raw.dailyProgressReport.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        siteId: body.siteId,
        dprNumber,
        reportDate: new Date(body.reportDate),
        weather: body.weather,
        siteConditions: body.siteConditions,
        manpowerSummaryJson: body.manpowerSummaryJson as object,
        workCompletedJson: body.workCompletedJson as object,
        qtyCompletedJson: body.qtyCompletedJson as object,
        materialsConsumedJson: body.materialsConsumedJson as object,
        equipmentUsedJson: body.equipmentUsedJson as object,
        subcontractorActivityJson: (body.subcontractorActivityJson ?? []) as object,
        delaysJson: (body.delaysJson ?? []) as object,
        hindrancesJson: (body.hindrancesJson ?? []) as object,
        safetyObservations: body.safetyObservations,
        photosJson: (body.photosJson ?? []) as object,
        remarks: body.remarks,
        status: 'SUBMITTED',
        submittedById: req.user!.sub,
        clientMutationId: body.clientMutationId,
      },
    });
    return { success: true, data: dpr };
  }

  @Post('dprs/:id/approve')
  @RequirePermissions('site:*:approve')
  async approveDpr(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const dpr = await this.prisma.raw.dailyProgressReport.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!dpr) throw new NotFoundException('DPR not found');

    const updated = await this.prisma.raw.dailyProgressReport.update({
      where: { id: dpr.id },
      data: { status: 'APPROVED', approvedById: req.user!.sub, approvedAt: new Date(), version: { increment: 1 } },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'DPR_APPROVED',
      entityType: 'DailyProgressReport',
      entityId: dpr.id,
    });
    return { success: true, data: updated };
  }

  @Get('labour/workers')
  async listWorkers(@Req() req: AuthenticatedRequest) {
    const workers = await this.prisma.raw.labourWorker.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
    });
    return { success: true, data: workers };
  }

  @Post('labour/workers')
  async createWorker(
    @Req() req: AuthenticatedRequest,
    @Body() body: { fullName: string; category: string; contractorName?: string; dailyWageRate: number },
  ) {
    const workerCode = await this.numbering.nextDocumentNumber(req.user!.companyId, 'LAB');
    const worker = await this.prisma.raw.labourWorker.create({
      data: {
        companyId: req.user!.companyId,
        workerCode,
        fullName: body.fullName,
        category: body.category,
        contractorName: body.contractorName,
        dailyWageRate: body.dailyWageRate,
      },
    });
    return { success: true, data: worker };
  }

  @Post('labour/attendance')
  async markAttendance(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      siteId: string;
      workerId: string;
      attendanceDate: string;
      shift?: string;
      workAllocation?: string;
      hoursWorked?: number;
      overtimeHours?: number;
      status?: string;
      clientMutationId?: string;
    },
  ) {
    const record = await this.prisma.raw.labourAttendance.create({
      data: {
        companyId: req.user!.companyId,
        siteId: body.siteId,
        workerId: body.workerId,
        attendanceDate: new Date(body.attendanceDate),
        shift: body.shift ?? 'DAY',
        workAllocation: body.workAllocation,
        hoursWorked: body.hoursWorked ?? 8,
        overtimeHours: body.overtimeHours ?? 0,
        status: body.status ?? 'PRESENT',
        clientMutationId: body.clientMutationId,
      },
    });
    return { success: true, data: record };
  }

  @Get('equipment')
  async listEquipment(@Req() req: AuthenticatedRequest) {
    const assets = await this.prisma.raw.equipmentAsset.findMany({
      where: { companyId: req.user!.companyId },
      include: { logs: { orderBy: { logDate: 'desc' }, take: 5 } },
    });
    return { success: true, data: assets };
  }

  @Post('equipment')
  async createEquipment(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; category: string; assignedSiteId?: string; fuelType?: string },
  ) {
    const assetCode = await this.numbering.nextDocumentNumber(req.user!.companyId, 'EQP');
    const asset = await this.prisma.raw.equipmentAsset.create({
      data: {
        companyId: req.user!.companyId,
        assetCode,
        name: body.name,
        category: body.category,
        assignedSiteId: body.assignedSiteId,
        fuelType: body.fuelType,
      },
    });
    return { success: true, data: asset };
  }

  @Post('sync/batch')
  async syncOfflineBatch(
    @Req() req: AuthenticatedRequest,
    @Body() body: { deviceId: string; mutations: OfflineMutationItem[] },
  ) {
    const existing = await this.prisma.raw.offlineSyncRecord.findMany({
      where: {
        companyId: req.user!.companyId,
        clientMutationId: { in: body.mutations.map((m) => m.clientMutationId) },
      },
      select: { clientMutationId: true },
    });
    const seen = new Set(existing.map((e) => e.clientMutationId));
    const results: SyncItemResult[] = [];

    for (const mut of body.mutations) {
      const evaluation = this.syncService.evaluateMutation(mut, seen);
      results.push(evaluation);

      if (!seen.has(mut.clientMutationId)) {
        seen.add(mut.clientMutationId);
        await this.prisma.raw.offlineSyncRecord.create({
          data: {
            companyId: req.user!.companyId,
            userId: req.user!.sub,
            deviceId: body.deviceId,
            clientMutationId: mut.clientMutationId,
            entityType: mut.entityType,
            payloadJson: mut.payload as object,
            status: evaluation.status,
            conflictReason: evaluation.reason,
          },
        });
      }
    }

    return { success: true, data: { results } };
  }

  @Get('sync/history')
  async getSyncHistory(@Req() req: AuthenticatedRequest) {
    const history = await this.prisma.raw.offlineSyncRecord.findMany({
      where: { companyId: req.user!.companyId, userId: req.user!.sub },
      orderBy: { syncedAt: 'desc' },
      take: 30,
    });
    return { success: true, data: history };
  }
}
