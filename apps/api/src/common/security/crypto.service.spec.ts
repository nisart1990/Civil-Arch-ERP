import { describe, expect, it } from 'vitest';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CryptoService } from './crypto.service';
import { AuthGuard } from '../guards/auth.guard';
import { RbacGuard } from '../guards/rbac.guard';

describe('Phase 02 Security, MFA & Tenant Isolation', () => {
  const cryptoService = new CryptoService();

  it('hashes and verifies passwords securely', () => {
    const hash = cryptoService.hashPassword('Str0ng!Pass#2026');
    expect(cryptoService.verifyPassword('Str0ng!Pass#2026', hash)).toBe(true);
    expect(cryptoService.verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('encrypts and decrypts MFA secrets with AES-256-GCM', () => {
    const secret = cryptoService.generateTotpSecret();
    const cipher = cryptoService.encryptSecret(secret);
    expect(cipher).not.toContain(secret);
    expect(cryptoService.decryptSecret(cipher)).toBe(secret);
  });

  it('generates and verifies RFC 6238 TOTP codes', () => {
    const secret = cryptoService.generateTotpSecret();
    const code = cryptoService.generateTotpCode(secret);
    expect(code).toHaveLength(6);
    expect(cryptoService.verifyTotpCode(secret, code)).toBe(true);
    expect(cryptoService.verifyTotpCode(secret, '000000')).toBe(false);
  });

  it('blocks cross-tenant X-Company-Id spoofing in AuthGuard', () => {
    const token = cryptoService.signJwt({
      sub: 'user-1',
      companyId: 'company-A',
      email: 'admin@companya.in',
      roles: ['COMPANY_ADMIN'],
      permissions: [],
      mfaVerified: true,
      sessionId: 'sess-1',
    });

    const reflector = { getAllAndOverride: () => false } as unknown as Reflector;
    const guard = new AuthGuard(reflector, cryptoService);

    const mockContext = (companyHeader?: string) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: `Bearer ${token}`,
              ...(companyHeader ? { 'x-company-id': companyHeader } : {}),
            },
          }),
        }),
      }) as never;

    expect(guard.canActivate(mockContext('company-A'))).toBe(true);
    expect(() => guard.canActivate(mockContext('company-B'))).toThrow(UnauthorizedException);
  });

  it('enforces RBAC permissions server-side', () => {
    const reflector = { getAllAndOverride: () => ['boq:*:approve'] } as unknown as Reflector;
    const guard = new RbacGuard(reflector);

    const ctxWithPerms = (roles: string[], permissions: string[]) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { roles, permissions } }),
        }),
      }) as never;

    expect(guard.canActivate(ctxWithPerms(['PROJECT_MANAGER'], ['boq:*:approve']))).toBe(true);
    expect(() => guard.canActivate(ctxWithPerms(['SITE_ENGINEER'], ['site:*:view']))).toThrow(ForbiddenException);
  });
});
