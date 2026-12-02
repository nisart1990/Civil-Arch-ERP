import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/security/crypto.service';
import { AuditService, EmailFoundationService } from '../shared/shared.services';

@ApiTags('Users & Invitations')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly email: EmailFoundationService,
  ) {}

  @Get()
  @RequirePermissions('user:*:view')
  async listUsers(@Req() req: AuthenticatedRequest) {
    const users = await this.prisma.raw.user.findMany({
      where: { companyId: req.user!.companyId, deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        userType: true,
        employeeId: true,
        isActive: true,
        mfaEnabled: true,
        lastLoginAt: true,
        roles: { include: { role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: users };
  }

  @Post('invite')
  @RequirePermissions('user:*:create')
  async inviteUser(
    @Req() req: AuthenticatedRequest,
    @Body() body: { email: string; fullName: string; roleId: string; branchId?: string; departmentId?: string },
  ) {
    const rawToken = this.crypto.randomToken(24);
    const invitation = await this.prisma.raw.userInvitation.create({
      data: {
        companyId: req.user!.companyId,
        email: body.email.toLowerCase(),
        fullName: body.fullName,
        roleId: body.roleId,
        branchId: body.branchId,
        departmentId: body.departmentId,
        tokenHash: this.crypto.sha256(rawToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.email.queueEmail({
      companyId: req.user!.companyId,
      toEmail: body.email.toLowerCase(),
      subject: 'Invitation to CivilArch ERP',
      bodyHtml: `<p>Hello ${body.fullName}, you have been invited to CivilArch ERP.</p>`,
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'USER_INVITED',
      entityType: 'UserInvitation',
      entityId: invitation.id,
    });

    return { success: true, data: invitation };
  }

  @Patch(':userId/status')
  @RequirePermissions('user:*:edit')
  async toggleStatus(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() body: { isActive: boolean },
  ) {
    await this.prisma.raw.user.updateMany({
      where: { id: userId, companyId: req.user!.companyId },
      data: { isActive: body.isActive },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: body.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: userId,
    });
    return { success: true, data: { userId, isActive: body.isActive } };
  }

  @Patch(':userId/employee-link')
  @RequirePermissions('user:*:edit')
  async linkEmployee(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() body: { employeeId: string },
  ) {
    await this.prisma.raw.user.updateMany({
      where: { id: userId, companyId: req.user!.companyId },
      data: { employeeId: body.employeeId },
    });
    return { success: true, data: { userId, employeeId: body.employeeId } };
  }

  @Post(':userId/roles')
  @RequirePermissions('role:*:manage_permissions')
  async assignRole(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() body: { roleId: string; scopeType?: string; branchId?: string; departmentId?: string; projectId?: string },
  ) {
    const userRole = await this.prisma.raw.userRole.create({
      data: {
        userId,
        roleId: body.roleId,
        scopeType: body.scopeType ?? 'COMPANY',
        branchId: body.branchId,
        departmentId: body.departmentId,
        projectId: body.projectId,
      },
    });
    return { success: true, data: userRole };
  }
}
