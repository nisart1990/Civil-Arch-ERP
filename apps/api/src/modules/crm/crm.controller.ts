import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ActivityTimelineService, AuditService, NumberingService } from '../shared/shared.services';

@ApiTags('CRM & Client Management')
@ApiBearerAuth()
@Controller('crm')
export class CrmController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly timeline: ActivityTimelineService,
  ) {}

  @Get('clients')
  async listClients(@Req() req: AuthenticatedRequest) {
    const canSeeBalance =
      req.user!.roles.includes('SUPER_ADMIN') ||
      req.user!.roles.includes('COMPANY_ADMIN') ||
      req.user!.roles.includes('MANAGING_DIRECTOR') ||
      req.user!.roles.includes('ACCOUNTANT') ||
      req.user!.permissions.includes('finance:*:view');

    const clients = await this.prisma.raw.client.findMany({
      where: { companyId: req.user!.companyId, deletedAt: null },
      include: { projects: { select: { id: true, code: true, name: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      data: clients.map((c) => ({
        ...c,
        outstandingBalance: canSeeBalance ? c.outstandingBalance : null,
      })),
    };
  }

  @Post('clients')
  async createClient(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      clientType?: string;
      name: string;
      category?: string;
      mobile?: string;
      email?: string;
      billingAddress?: string;
      gstin?: string;
      pan?: string;
      contactPersonsJson?: unknown[];
      siteAddressesJson?: unknown[];
    },
  ) {
    const client = await this.prisma.raw.client.create({
      data: {
        companyId: req.user!.companyId,
        clientType: body.clientType ?? 'COMPANY',
        name: body.name,
        category: body.category ?? 'COMMERCIAL',
        mobile: body.mobile,
        email: body.email,
        billingAddress: body.billingAddress,
        gstin: body.gstin,
        pan: body.pan,
        contactPersonsJson: (body.contactPersonsJson ?? []) as object,
        siteAddressesJson: (body.siteAddressesJson ?? []) as object,
      },
    });
    return { success: true, data: client };
  }

  @Get('leads')
  async listLeads(@Req() req: AuthenticatedRequest) {
    const leads = await this.prisma.raw.lead.findMany({
      where: { companyId: req.user!.companyId, deletedAt: null },
      include: {
        client: { select: { id: true, name: true } },
        activities: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: leads };
  }

  @Post('leads')
  async createLead(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      title: string;
      clientId?: string;
      source?: string;
      estimatedValue?: number;
      siteLocation?: string;
      assignedToId?: string;
      nextFollowUpAt?: string;
      notes?: string;
    },
  ) {
    const code = await this.numbering.nextDocumentNumber(req.user!.companyId, 'LEAD');
    const lead = await this.prisma.raw.lead.create({
      data: {
        companyId: req.user!.companyId,
        code,
        title: body.title,
        clientId: body.clientId,
        source: body.source ?? 'DIRECT',
        estimatedValue: body.estimatedValue,
        siteLocation: body.siteLocation,
        assignedToId: body.assignedToId,
        nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : undefined,
        notes: body.notes,
      },
    });
    await this.timeline.record({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      entityType: 'Lead',
      entityId: lead.id,
      summary: `Created lead ${lead.code}: ${lead.title}`,
    });
    return { success: true, data: lead };
  }

  @Patch('leads/:leadId')
  async updateLead(
    @Req() req: AuthenticatedRequest,
    @Param('leadId') leadId: string,
    @Body() body: { stage?: string; qualificationScore?: number; assignedToId?: string; notes?: string },
  ) {
    await this.prisma.raw.lead.updateMany({
      where: { id: leadId, companyId: req.user!.companyId },
      data: body,
    });
    return { success: true, data: { leadId, ...body } };
  }

  @Post('leads/:leadId/activities')
  async addLeadActivity(
    @Req() req: AuthenticatedRequest,
    @Param('leadId') leadId: string,
    @Body() body: { activityType: string; subject: string; summary?: string; scheduledAt?: string },
  ) {
    const lead = await this.prisma.raw.lead.findFirst({
      where: { id: leadId, companyId: req.user!.companyId },
    });
    if (!lead) throw new NotFoundException('Lead not found');

    const activity = await this.prisma.raw.leadActivity.create({
      data: {
        companyId: req.user!.companyId,
        leadId: lead.id,
        clientId: lead.clientId,
        activityType: body.activityType,
        subject: body.subject,
        summary: body.summary,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
        createdById: req.user!.sub,
      },
    });
    return { success: true, data: activity };
  }

  /**
   * Converts a qualified Lead directly into a Proposal (creating a Client if needed)
   * without requiring duplicate data entry.
   */
  @Post('leads/:leadId/convert-to-proposal')
  @RequirePermissions('project:*:create')
  async convertLeadToProposal(
    @Req() req: AuthenticatedRequest,
    @Param('leadId') leadId: string,
    @Body()
    body: {
      clientNameIfNew?: string;
      scopeText: string;
      preliminaryEstimate?: number;
      projectType?: string;
      contractType?: string;
    },
  ) {
    const lead = await this.prisma.raw.lead.findFirst({
      where: { id: leadId, companyId: req.user!.companyId },
    });
    if (!lead) throw new NotFoundException('Lead not found');

    let clientId = lead.clientId;
    if (!clientId) {
      const client = await this.prisma.raw.client.create({
        data: {
          companyId: req.user!.companyId,
          name: body.clientNameIfNew || `${lead.title} Client`,
          siteAddressesJson: lead.siteLocation ? [{ address: lead.siteLocation }] : [],
        },
      });
      clientId = client.id;
    }

    const proposalNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PROPOSAL');
    const proposal = await this.prisma.raw.proposal.create({
      data: {
        companyId: req.user!.companyId,
        leadId: lead.id,
        clientId,
        proposalNumber,
        title: lead.title,
        projectType: body.projectType ?? 'COMMERCIAL',
        contractType: body.contractType ?? 'ITEM_RATE',
        status: 'DRAFT',
        versions: {
          create: {
            versionNumber: 1,
            scopeText: body.scopeText,
            preliminaryEstimate: body.preliminaryEstimate ?? Number(lead.estimatedValue ?? 0),
            createdById: req.user!.sub,
          },
        },
      },
      include: { versions: true },
    });

    await this.prisma.raw.lead.update({
      where: { id: lead.id },
      data: { clientId, stage: 'PROPOSAL_SENT' },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'LEAD_CONVERTED_TO_PROPOSAL',
      entityType: 'Proposal',
      entityId: proposal.id,
    });

    return { success: true, data: proposal };
  }
}
