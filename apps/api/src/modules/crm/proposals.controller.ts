import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService, NumberingService } from '../shared/shared.services';

@ApiTags('Proposal Management')
@ApiBearerAuth()
@Controller('proposals')
export class ProposalsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const proposals = await this.prisma.raw.proposal.findMany({
      where: { companyId: req.user!.companyId },
      include: {
        client: { select: { id: true, name: true } },
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: proposals };
  }

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      clientId: string;
      leadId?: string;
      title: string;
      projectType?: string;
      contractType?: string;
      scopeText: string;
      workDescriptionsJson?: unknown[];
      inclusionsJson?: string[];
      exclusionsJson?: string[];
      assumptionsJson?: string[];
      preliminaryEstimate: number;
      commercialTermsText?: string;
    },
  ) {
    const proposalNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PROPOSAL');
    const proposal = await this.prisma.raw.proposal.create({
      data: {
        companyId: req.user!.companyId,
        clientId: body.clientId,
        leadId: body.leadId,
        proposalNumber,
        title: body.title,
        projectType: body.projectType ?? 'COMMERCIAL',
        contractType: body.contractType ?? 'ITEM_RATE',
        versions: {
          create: {
            versionNumber: 1,
            scopeText: body.scopeText,
            workDescriptionsJson: (body.workDescriptionsJson ?? []) as object,
            inclusionsJson: (body.inclusionsJson ?? []) as object,
            exclusionsJson: (body.exclusionsJson ?? []) as object,
            assumptionsJson: (body.assumptionsJson ?? []) as object,
            preliminaryEstimate: body.preliminaryEstimate,
            commercialTermsText: body.commercialTermsText,
            createdById: req.user!.sub,
          },
        },
      },
      include: { versions: true },
    });
    return { success: true, data: proposal };
  }

  @Post(':id/versions')
  async addVersion(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      scopeText: string;
      preliminaryEstimate: number;
      inclusionsJson?: string[];
      exclusionsJson?: string[];
      assumptionsJson?: string[];
      commercialTermsText?: string;
    },
  ) {
    const proposal = await this.prisma.raw.proposal.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!proposal) throw new NotFoundException('Proposal not found');

    const nextVer = proposal.currentVersion + 1;
    const version = await this.prisma.raw.proposalVersion.create({
      data: {
        proposalId: proposal.id,
        versionNumber: nextVer,
        scopeText: body.scopeText,
        preliminaryEstimate: body.preliminaryEstimate,
        inclusionsJson: (body.inclusionsJson ?? []) as object,
        exclusionsJson: (body.exclusionsJson ?? []) as object,
        assumptionsJson: (body.assumptionsJson ?? []) as object,
        commercialTermsText: body.commercialTermsText,
        createdById: req.user!.sub,
      },
    });
    await this.prisma.raw.proposal.update({
      where: { id: proposal.id },
      data: { currentVersion: nextVer },
    });
    return { success: true, data: version };
  }

  @Post(':id/approve')
  @RequirePermissions('project:*:approve')
  async approve(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const proposal = await this.prisma.raw.proposal.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!proposal) throw new NotFoundException('Proposal not found');

    const updated = await this.prisma.raw.proposal.update({
      where: { id: proposal.id },
      data: { status: 'APPROVED', approvedAt: new Date() },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'PROPOSAL_APPROVED',
      entityType: 'Proposal',
      entityId: proposal.id,
    });
    return { success: true, data: updated };
  }

  @Post(':id/convert-to-project')
  @RequirePermissions('project:*:create')
  async convertToProject(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { projectManagerId?: string; startDate?: string; endDate?: string; siteLocation?: string },
  ) {
    const proposal = await this.prisma.raw.proposal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 }, lead: true },
    });
    if (!proposal) throw new NotFoundException('Proposal not found');
    if (proposal.status !== 'APPROVED' && proposal.status !== 'ACCEPTED' && proposal.status !== 'SUBMITTED') {
      throw new BadRequestException('Proposal must be approved or submitted before converting to a project');
    }

    const code = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PROJECT');
    const latestVer = proposal.versions[0];

    const project = await this.prisma.raw.project.create({
      data: {
        companyId: req.user!.companyId,
        clientId: proposal.clientId,
        sourceProposalId: proposal.id,
        code,
        name: proposal.title,
        type: proposal.projectType,
        contractType: proposal.contractType,
        status: 'PLANNING',
        location: body.siteLocation ?? proposal.lead?.siteLocation,
        projectManagerId: body.projectManagerId ?? req.user!.sub,
        budget: latestVer?.preliminaryEstimate,
        contractValue: latestVer?.preliminaryEstimate,
        startDate: body.startDate ? new Date(body.startDate) : new Date(),
        endDate: body.endDate ? new Date(body.endDate) : undefined,
      },
    });

    if (proposal.leadId) {
      await this.prisma.raw.lead.update({
        where: { id: proposal.leadId },
        data: { stage: 'WON', convertedProjectId: project.id },
      });
    }

    return { success: true, data: project };
  }
}
