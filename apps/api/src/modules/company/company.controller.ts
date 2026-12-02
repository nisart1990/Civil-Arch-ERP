import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../shared/shared.services';

@ApiTags('Company & Organization')
@ApiBearerAuth()
@Controller('company')
export class CompanyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('profile')
  @RequirePermissions('company:*:view')
  async getProfile(@Req() req: AuthenticatedRequest) {
    const company = await this.prisma.raw.company.findUniqueOrThrow({
      where: { id: req.user!.companyId },
    });
    return { success: true, data: company };
  }

  @Patch('profile')
  @RequirePermissions('company:*:configure')
  async updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      name?: string;
      legalName?: string;
      logoUrl?: string;
      brandColor?: string;
      registeredAddress?: string;
      gstin?: string;
      pan?: string;
      tan?: string;
      currency?: string;
      timezone?: string;
      settingsJson?: Record<string, unknown>;
    },
  ) {
    const updated = await this.prisma.raw.company.update({
      where: { id: req.user!.companyId },
      data: {
        ...body,
        settingsJson: body.settingsJson ? (body.settingsJson as object) : undefined,
      },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'COMPANY_UPDATED',
      entityType: 'Company',
      entityId: updated.id,
    });
    return { success: true, data: updated };
  }

  @Get('branches')
  @RequirePermissions('branch:*:view')
  async listBranches(@Req() req: AuthenticatedRequest) {
    const branches = await this.prisma.raw.companyBranch.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'asc' },
    });
    return { success: true, data: branches };
  }

  @Post('branches')
  @RequirePermissions('branch:*:create')
  async createBranch(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; code: string; gstin?: string; stateCode?: string; address?: string; isHeadOffice?: boolean },
  ) {
    const branch = await this.prisma.raw.companyBranch.create({
      data: { companyId: req.user!.companyId, ...body },
    });
    return { success: true, data: branch };
  }

  @Get('departments')
  @RequirePermissions('department:*:view')
  async listDepartments(@Req() req: AuthenticatedRequest) {
    const departments = await this.prisma.raw.department.findMany({
      where: { companyId: req.user!.companyId },
      include: { teams: true },
    });
    return { success: true, data: departments };
  }

  @Post('departments')
  @RequirePermissions('department:*:create')
  async createDepartment(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; code: string; branchId?: string; headUserId?: string },
  ) {
    const dept = await this.prisma.raw.department.create({
      data: { companyId: req.user!.companyId, ...body },
    });
    return { success: true, data: dept };
  }

  @Post('teams')
  @RequirePermissions('department:*:create')
  async createTeam(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; code: string; departmentId?: string; leadUserId?: string },
  ) {
    const team = await this.prisma.raw.team.create({
      data: { companyId: req.user!.companyId, ...body },
    });
    return { success: true, data: team };
  }

  @Get('cost-centres')
  @RequirePermissions('company:*:view')
  async listCostCentres(@Req() req: AuthenticatedRequest) {
    const items = await this.prisma.raw.costCentre.findMany({
      where: { companyId: req.user!.companyId },
    });
    return { success: true, data: items };
  }

  @Post('cost-centres')
  @RequirePermissions('company:*:configure')
  async createCostCentre(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code: string; name: string; branchId?: string; budgetLimit?: number },
  ) {
    const item = await this.prisma.raw.costCentre.create({
      data: { companyId: req.user!.companyId, ...body },
    });
    return { success: true, data: item };
  }

  @Get('financial-years')
  @RequirePermissions('company:*:view')
  async listFinancialYears(@Req() req: AuthenticatedRequest) {
    const items = await this.prisma.raw.financialYear.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { startDate: 'desc' },
    });
    return { success: true, data: items };
  }

  @Post('financial-years')
  @RequirePermissions('company:*:configure')
  async createFinancialYear(
    @Req() req: AuthenticatedRequest,
    @Body() body: { label: string; startDate: string; endDate: string; isActive?: boolean },
  ) {
    const fy = await this.prisma.raw.financialYear.create({
      data: {
        companyId: req.user!.companyId,
        label: body.label,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        isActive: Boolean(body.isActive),
      },
    });
    return { success: true, data: fy };
  }

  @Get('numbering-series')
  @RequirePermissions('company:*:view')
  async listNumberingSeries(@Req() req: AuthenticatedRequest) {
    const series = await this.prisma.raw.numberingSeries.findMany({
      where: { companyId: req.user!.companyId },
    });
    return { success: true, data: series };
  }

  @Post('numbering-series')
  @RequirePermissions('company:*:configure')
  async upsertNumberingSeries(
    @Req() req: AuthenticatedRequest,
    @Body() body: { entityType: string; prefix: string; nextNumber?: number; padding?: number; suffix?: string; resetPolicy?: string },
  ) {
    const series = await this.prisma.raw.numberingSeries.upsert({
      where: { companyId_entityType: { companyId: req.user!.companyId, entityType: body.entityType } },
      update: body,
      create: { companyId: req.user!.companyId, ...body },
    });
    return { success: true, data: series };
  }
}
