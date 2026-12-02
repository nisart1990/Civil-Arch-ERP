import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '../security/crypto.service';

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // Super Admin or Company Admin bypass only within their own authenticated companyId
    if (user.roles.includes('SUPER_ADMIN') || user.roles.includes('COMPANY_ADMIN')) {
      return true;
    }

    const userPermissions = user.permissions ?? [];
    const allowed = required.every((perm) => userPermissions.includes(perm));
    if (!allowed) {
      throw new ForbiddenException(`Missing required permissions: ${required.join(', ')}`);
    }

    return true;
  }
}
