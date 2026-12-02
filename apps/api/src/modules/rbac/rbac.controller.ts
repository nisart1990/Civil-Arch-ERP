import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../shared/shared.services';

@ApiTags('Roles & RBAC')
@ApiBearerAuth()
@Controller('rbac')
export class RbacController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('roles')
  @RequirePermissions('role:*:view')
  async listRoles(@Req() req: AuthenticatedRequest) {
    const roles = await this.prisma.raw.role.findMany({
      where: { companyId: req.user!.companyId },
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: 'asc' },
    });
    return { success: true, data: roles };
  }

  @Post('roles')
  @RequirePermissions('role:*:create')
  async createRole(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; code: string; description?: string; isPrivileged?: boolean },
  ) {
    const role = await this.prisma.raw.role.create({
      data: {
        companyId: req.user!.companyId,
        name: body.name,
        code: body.code.toUpperCase(),
        description: body.description,
        isSystem: false,
        isPrivileged: Boolean(body.isPrivileged),
      },
    });
    return { success: true, data: role };
  }

  @Get('permissions')
  @RequirePermissions('role:*:view')
  async listPermissions() {
    const permissions = await this.prisma.raw.permission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });
    return { success: true, data: permissions };
  }

  @Put('roles/:roleId/permissions')
  @RequirePermissions('role:*:manage_permissions')
  async setRolePermissions(
    @Req() req: AuthenticatedRequest,
    @Param('roleId') roleId: string,
    @Body() body: { permissionIds: string[] },
  ) {
    const role = await this.prisma.raw.role.findFirstOrThrow({
      where: { id: roleId, companyId: req.user!.companyId },
    });

    await this.prisma.raw.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (body.permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: body.permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        });
      }
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'Role',
      entityId: role.id,
      diffJson: { permissionCount: body.permissionIds.length },
    });

    return { success: true, data: { roleId: role.id, permissionCount: body.permissionIds.length } };
  }
}
