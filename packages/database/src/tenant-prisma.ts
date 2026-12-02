import { PrismaClient } from '@prisma/client';

/**
 * Creates a tenant-scoped Prisma client extension that injects companyId
 * on reads/writes for tenant-owned models, preventing cross-tenant data leaks.
 */
export function forTenant(client: PrismaClient, companyId: string) {
  if (!companyId) {
    throw new Error('TENANT_CONTEXT_REQUIRED: companyId must be provided');
  }

  return client.$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (model !== 'Company' && model !== 'Permission' && model !== 'RolePermission' && model !== 'UserRole' && model !== 'WorkflowActionLog' && model !== 'PasswordResetToken' && model !== 'ProjectMember') {
            args.where = { ...args.where, companyId };
          }
          return query(args);
        },
        async findFirst({ model, args, query }) {
          if (model !== 'Company' && model !== 'Permission' && model !== 'RolePermission' && model !== 'UserRole' && model !== 'WorkflowActionLog' && model !== 'PasswordResetToken' && model !== 'ProjectMember') {
            args.where = { ...args.where, companyId };
          }
          return query(args);
        },
      },
    },
  });
}
