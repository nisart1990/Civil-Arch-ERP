import { CanActivate, ExecutionContext, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CryptoService, JwtPayload } from '../security/crypto.service';

export const PUBLIC_ROUTE_KEY = 'isPublic';
export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: JwtPayload;
  tenantId?: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly cryptoService: CryptoService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    if (!token) {
      throw new UnauthorizedException('Missing Bearer access token');
    }

    try {
      const payload = this.cryptoService.verifyJwt(token);
      const headerCompany = req.headers['x-company-id'];
      const requestedCompany = Array.isArray(headerCompany) ? headerCompany[0] : headerCompany;

      // Prevent cross-tenant header spoofing
      if (requestedCompany && requestedCompany !== payload.companyId) {
        throw new UnauthorizedException('Cross-tenant access denied');
      }

      req.user = payload;
      req.tenantId = payload.companyId;
      return true;
    } catch (err) {
      throw new UnauthorizedException(err instanceof Error ? err.message : 'Invalid token');
    }
  }
}
