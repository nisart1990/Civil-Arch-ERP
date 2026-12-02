import { Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NumberingService } from '../shared/shared.services';
import { CpmService } from './cpm.service';

@ApiTags('Projects & WBS Planning')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly cpm: CpmService,
  ) {}

  @Get('dashboard/summary')
  async getDashboardSummary(@Req() req: AuthenticatedRequest) {
    const companyId = req.user!.companyId;
    const [projects, leads, proposals, overdueInvoices, openNcrs] = await Promise.all([
      this.prisma.raw.project.findMany({ where: { companyId, deletedAt: null } }),
      this.prisma.raw.lead.findMany({ where: { companyId, deletedAt: null } }),
      this.prisma.raw.proposal.findMany({ where: { companyId } }),
      this.prisma.raw.invoice.count({ where: { companyId, status: { in: ['POSTED', 'PARTIAL_PAID'] } } }),
      this.prisma.raw.nonConformanceReport.count({ where: { companyId, status: { not: 'VERIFIED_CLOSED' } } }),
    ]);

    const totalContractValue = projects.reduce((s, p) => s + Number(p.contractValue ?? p.budget ?? 0), 0);
    const delayedCount = projects.filter((p) => p.status === 'DELAYED').length;

    return {
      success: true,
      data: {
        activeProjectsCount: projects.length,
        delayedCount,
        totalContractValue,
        leadsCount: leads.length,
        proposalsCount: proposals.length,
        overdueInvoices,
        openNcrs,
      },
    };
  }

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const projects = await this.prisma.raw.project.findMany({
      where: { companyId: req.user!.companyId, deletedAt: null },
      include: { client: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: projects };
  }

  @Post()
  @RequirePermissions('project:*:create')
  async create(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      name: string;
      clientId?: string;
      type: string;
      contractType?: string;
      location?: string;
      projectManagerId?: string;
      budget?: number;
      contractValue?: number;
      startDate?: string;
      endDate?: string;
    },
  ) {
    const code = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PROJECT');
    const project = await this.prisma.raw.project.create({
      data: {
        companyId: req.user!.companyId,
        code,
        name: body.name,
        clientId: body.clientId,
        type: body.type,
        contractType: body.contractType ?? 'ITEM_RATE',
        location: body.location,
        projectManagerId: body.projectManagerId ?? req.user!.sub,
        budget: body.budget,
        contractValue: body.contractValue,
        startDate: body.startDate ? new Date(body.startDate) : undefined,
        endDate: body.endDate ? new Date(body.endDate) : undefined,
      },
    });
    return { success: true, data: project };
  }

  @Get(':projectId/wbs')
  async getWbs(@Req() req: AuthenticatedRequest, @Param('projectId') projectId: string) {
    const [items, dependencies] = await Promise.all([
      this.prisma.raw.wbsItem.findMany({
        where: { companyId: req.user!.companyId, projectId },
        orderBy: [{ sortOrder: 'asc' }, { startDate: 'asc' }],
      }),
      this.prisma.raw.taskDependency.findMany({ where: { projectId } }),
    ]);
    return { success: true, data: { items, dependencies } };
  }

  @Post(':projectId/wbs')
  async createWbsItem(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body()
    body: {
      parentId?: string;
      itemType: string;
      code: string;
      title: string;
      startDate: string;
      endDate: string;
      durationDays: number;
      assignedUserId?: string;
    },
  ) {
    const item = await this.prisma.raw.wbsItem.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        parentId: body.parentId,
        itemType: body.itemType,
        code: body.code,
        title: body.title,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        durationDays: body.durationDays,
        assignedUserId: body.assignedUserId,
      },
    });
    return { success: true, data: item };
  }

  @Post(':projectId/dependencies')
  async addDependency(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { predecessorId: string; successorId: string; dependencyType?: string; lagDays?: number },
  ) {
    const project = await this.prisma.raw.project.findFirst({
      where: { id: projectId, companyId: req.user!.companyId },
    });
    if (!project) throw new NotFoundException('Project not found');

    const dep = await this.prisma.raw.taskDependency.create({
      data: {
        projectId,
        predecessorId: body.predecessorId,
        successorId: body.successorId,
        dependencyType: body.dependencyType ?? 'FS',
        lagDays: body.lagDays ?? 0,
      },
    });
    return { success: true, data: dep };
  }

  @Post(':projectId/recalculate-cpm')
  async recalculateCpm(@Req() req: AuthenticatedRequest, @Param('projectId') projectId: string) {
    const [items, dependencies] = await Promise.all([
      this.prisma.raw.wbsItem.findMany({ where: { companyId: req.user!.companyId, projectId } }),
      this.prisma.raw.taskDependency.findMany({ where: { projectId } }),
    ]);

    const cpmResult = this.cpm.calculateCriticalPath(
      items.map((i) => ({ id: i.id, durationDays: i.durationDays })),
      dependencies,
    );

    await Promise.all(
      cpmResult.results.map((r) =>
        this.prisma.raw.wbsItem.update({
          where: { id: r.id },
          data: { isCriticalPath: r.isCritical },
        }),
      ),
    );

    return { success: true, data: cpmResult };
  }

  @Post(':projectId/baseline')
  async saveBaseline(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { reason: string },
  ) {
    const items = await this.prisma.raw.wbsItem.findMany({
      where: { companyId: req.user!.companyId, projectId },
    });

    await Promise.all(
      items.map((i) =>
        this.prisma.raw.wbsItem.update({
          where: { id: i.id },
          data: { baselineStartDate: i.startDate, baselineEndDate: i.endDate },
        }),
      ),
    );

    const revCount = await this.prisma.raw.scheduleRevision.count({ where: { projectId } });
    const revision = await this.prisma.raw.scheduleRevision.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        revisionNumber: revCount + 1,
        reason: body.reason || 'Baseline Snapshot',
        snapshotJson: items as unknown as object,
        createdById: req.user!.sub,
      },
    });
    return { success: true, data: revision };
  }
}
