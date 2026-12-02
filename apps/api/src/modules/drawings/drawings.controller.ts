import { Body, Controller, Get, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { DrawingStatus } from '@erp/shared-types';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService, EmailFoundationService, NumberingService } from '../shared/shared.services';
import { DrawingTransitionAction, DrawingWorkflowService } from './drawing-workflow.service';

@ApiTags('Architecture, Engineering & Drawings')
@ApiBearerAuth()
@Controller('drawings')
export class DrawingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: DrawingWorkflowService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly email: EmailFoundationService,
  ) {}

  @Get('disciplines')
  async listDisciplines(@Req() req: AuthenticatedRequest) {
    const custom = await this.prisma.raw.drawingDisciplineConfig.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
    });
    return { success: true, data: custom };
  }

  @Post('disciplines')
  async addDiscipline(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code: string; name: string },
  ) {
    const disc = await this.prisma.raw.drawingDisciplineConfig.create({
      data: { companyId: req.user!.companyId, code: body.code.toUpperCase(), name: body.name },
    });
    return { success: true, data: disc };
  }

  @Get()
  async listDrawings(
    @Req() req: AuthenticatedRequest,
    @Query('projectId') projectId?: string,
    @Query('discipline') discipline?: string,
    @Query('status') status?: string,
    @Query('siteGfcOnly') siteGfcOnly?: string,
  ) {
    const drawings = await this.prisma.raw.drawing.findMany({
      where: {
        companyId: req.user!.companyId,
        deletedAt: null,
        ...(projectId ? { projectId } : {}),
        ...(discipline ? { discipline } : {}),
        ...(status ? { status } : {}),
        ...(siteGfcOnly === 'true' ? { isGfcActive: true, status: 'ISSUED' } : {}),
      },
      include: {
        revisions: { orderBy: { createdAt: 'desc' } },
        coordinationLinks: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
    return { success: true, data: drawings };
  }

  @Post()
  @RequirePermissions('drawing:*:create')
  async createDrawing(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      drawingNumber: string;
      title: string;
      discipline: string;
      category?: string;
      floorLevel?: string;
      buildingZone?: string;
      packageName?: string;
      issuePurpose?: string;
      revisionCode?: string;
      description: string;
      sourceFileName: string;
      sourceFileKey: string;
      sourceMimeType: string;
      sourceSizeBytes: number;
      previewFileKey?: string;
      previewMimeType?: string;
    },
  ) {
    const capability = this.workflow.validateFileExtension(body.sourceFileName);
    const revCode = body.revisionCode ?? 'R0';

    const drawing = await this.prisma.raw.drawing.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        drawingNumber: body.drawingNumber,
        title: body.title,
        discipline: body.discipline,
        category: body.category ?? 'GENERAL_ARRANGEMENT',
        floorLevel: body.floorLevel,
        buildingZone: body.buildingZone,
        packageName: body.packageName,
        currentRevision: revCode,
        status: 'DRAFT',
        issuePurpose: body.issuePurpose ?? 'FOR_REVIEW',
        authorId: req.user!.sub,
        revisions: {
          create: {
            revisionCode: revCode,
            description: body.description,
            status: 'DRAFT',
            sourceFileKey: body.sourceFileKey,
            sourceFileName: body.sourceFileName,
            sourceFileExt: capability.ext,
            sourceMimeType: body.sourceMimeType,
            sourceSizeBytes: body.sourceSizeBytes,
            previewFileKey: body.previewFileKey,
            previewMimeType: body.previewMimeType,
          },
        },
      },
      include: { revisions: true },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'DRAWING_CREATED',
      entityType: 'Drawing',
      entityId: drawing.id,
    });

    return { success: true, data: { drawing, capability } };
  }

  @Post(':drawingId/revisions')
  @RequirePermissions('drawing:*:edit')
  async addRevision(
    @Req() req: AuthenticatedRequest,
    @Param('drawingId') drawingId: string,
    @Body()
    body: {
      revisionCode: string;
      description: string;
      changeSummary?: string;
      sourceFileName: string;
      sourceFileKey: string;
      sourceMimeType: string;
      sourceSizeBytes: number;
      previewFileKey?: string;
      previewMimeType?: string;
    },
  ) {
    const drawing = await this.prisma.raw.drawing.findFirst({
      where: { id: drawingId, companyId: req.user!.companyId },
    });
    if (!drawing) throw new NotFoundException('Drawing not found');

    const capability = this.workflow.validateFileExtension(body.sourceFileName);

    const revision = await this.prisma.raw.drawingRevision.create({
      data: {
        drawingId: drawing.id,
        revisionCode: body.revisionCode,
        description: body.description,
        changeSummary: body.changeSummary,
        status: 'DRAFT',
        sourceFileKey: body.sourceFileKey,
        sourceFileName: body.sourceFileName,
        sourceFileExt: capability.ext,
        sourceMimeType: body.sourceMimeType,
        sourceSizeBytes: body.sourceSizeBytes,
        previewFileKey: body.previewFileKey,
        previewMimeType: body.previewMimeType,
      },
    });

    await this.prisma.raw.drawing.update({
      where: { id: drawing.id },
      data: { currentRevision: body.revisionCode, status: 'DRAFT' },
    });

    return { success: true, data: { revision, capability } };
  }

  @Post(':drawingId/revisions/:revisionId/transition')
  async transitionRevision(
    @Req() req: AuthenticatedRequest,
    @Param('drawingId') drawingId: string,
    @Param('revisionId') revisionId: string,
    @Body() body: { action: DrawingTransitionAction; issuePurpose?: string },
  ) {
    const drawing = await this.prisma.raw.drawing.findFirst({
      where: { id: drawingId, companyId: req.user!.companyId },
    });
    if (!drawing) throw new NotFoundException('Drawing not found');

    const rev = await this.prisma.raw.drawingRevision.findFirst({
      where: { id: revisionId, drawingId: drawing.id },
    });
    if (!rev) throw new NotFoundException('Revision not found');

    const nextStatus = this.workflow.transition(rev.status as DrawingStatus, body.action);

    await this.prisma.raw.$transaction(async (tx) => {
      // When issuing a new revision, automatically supersede all prior ISSUED revisions
      if (nextStatus === 'ISSUED') {
        await tx.drawingRevision.updateMany({
          where: { drawingId: drawing.id, id: { not: rev.id }, status: 'ISSUED' },
          data: { status: 'SUPERSEDED', isSuperseded: true },
        });
      }

      await tx.drawingRevision.update({
        where: { id: rev.id },
        data: {
          status: nextStatus,
          ...(body.action === 'SUBMIT_FOR_CHECK' || body.action === 'RESUBMIT' ? { submittedById: req.user!.sub } : {}),
          ...(body.action === 'APPROVE' ? { approvedById: req.user!.sub, approvedAt: new Date() } : {}),
          ...(body.action === 'ISSUE' ? { issuedAt: new Date() } : {}),
        },
      });

      await tx.drawing.update({
        where: { id: drawing.id },
        data: {
          status: nextStatus,
          currentRevision: rev.revisionCode,
          ...(body.issuePurpose ? { issuePurpose: body.issuePurpose } : {}),
          ...(nextStatus === 'ISSUED'
            ? { isGfcActive: (body.issuePurpose ?? drawing.issuePurpose) === 'GFC' }
            : {}),
        },
      });
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: `DRAWING_${body.action}`,
      entityType: 'DrawingRevision',
      entityId: rev.id,
      diffJson: { from: rev.status, to: nextStatus },
    });

    return { success: true, data: { revisionId: rev.id, status: nextStatus } };
  }

  @Post(':drawingId/revisions/:revisionId/comments')
  async addComment(
    @Req() req: AuthenticatedRequest,
    @Param('drawingId') drawingId: string,
    @Param('revisionId') revisionId: string,
    @Body() body: { commentType?: string; body: string; markupJson?: Record<string, unknown> },
  ) {
    const comment = await this.prisma.raw.drawingComment.create({
      data: {
        companyId: req.user!.companyId,
        drawingId,
        revisionId,
        authorId: req.user!.sub,
        commentType: body.commentType ?? 'COMMENT',
        body: body.body,
        markupJson: body.markupJson ? (body.markupJson as object) : undefined,
      },
    });
    return { success: true, data: comment };
  }

  @Post('transmittals')
  async createTransmittal(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      issuePurpose: string;
      recipientEmails: string[];
      notes?: string;
      items: { drawingId: string; revisionId: string }[];
    },
  ) {
    const transmittalNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'TRANSMITTAL');
    const transmittal = await this.prisma.raw.drawingTransmittal.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        transmittalNumber,
        issuePurpose: body.issuePurpose,
        recipientEmailsJson: body.recipientEmails as object,
        notes: body.notes,
        issuedById: req.user!.sub,
        items: { create: body.items },
      },
      include: { items: true },
    });

    for (const recipient of body.recipientEmails) {
      await this.email.queueEmail({
        companyId: req.user!.companyId,
        toEmail: recipient,
        subject: `Drawing Transmittal ${transmittalNumber} (${body.issuePurpose})`,
        bodyHtml: `<p>Transmittal ${transmittalNumber} has been issued with ${body.items.length} drawing(s).</p>`,
      });
    }

    return { success: true, data: transmittal };
  }

  @Post(':drawingId/link-coordination')
  async linkCoordination(
    @Req() req: AuthenticatedRequest,
    @Param('drawingId') drawingId: string,
    @Body() body: { linkType: 'RFI' | 'ISSUE'; targetId: string; notes?: string },
  ) {
    const link = await this.prisma.raw.drawingCoordinationLink.create({
      data: {
        companyId: req.user!.companyId,
        drawingId,
        linkType: body.linkType,
        targetId: body.targetId,
        notes: body.notes,
      },
    });
    return { success: true, data: link };
  }
}
