import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SYSTEM_ROLES } from '@erp/shared-types';
import { Public, type AuthenticatedRequest } from '../../common/guards/auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/security/crypto.service';
import { AuditService, EmailFoundationService } from '../shared/shared.services';

@ApiTags('Authentication & Sessions')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly email: EmailFoundationService,
  ) {}

  @Public()
  @Post('register-company')
  async registerCompany(
    @Body()
    body: {
      companyName: string;
      legalName?: string;
      slug: string;
      gstin?: string;
      adminName: string;
      adminEmail: string;
      password: string;
    },
  ) {
    if (!body.companyName || !body.slug || !body.adminEmail || !body.password || body.password.length < 8) {
      throw new BadRequestException('Invalid registration payload (password min 8 chars)');
    }

    const result = await this.prisma.raw.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: body.companyName,
          legalName: body.legalName ?? body.companyName,
          slug: body.slug.toLowerCase(),
          gstin: body.gstin,
        },
      });

      for (const r of SYSTEM_ROLES) {
        await tx.role.create({
          data: {
            companyId: company.id,
            code: r.code,
            name: r.label,
            description: r.description,
            isSystem: true,
            isPrivileged: Boolean(r.isPrivileged),
          },
        });
      }

      const adminRole = await tx.role.findUniqueOrThrow({
        where: { companyId_code: { companyId: company.id, code: 'COMPANY_ADMIN' } },
      });

      const user = await tx.user.create({
        data: {
          companyId: company.id,
          email: body.adminEmail.toLowerCase(),
          fullName: body.adminName,
          passwordHash: this.crypto.hashPassword(body.password),
          isActive: true,
        },
      });

      await tx.userRole.create({
        data: { userId: user.id, roleId: adminRole.id, scopeType: 'COMPANY' },
      });

      return { company, user };
    });

    await this.audit.log({
      companyId: result.company.id,
      actorId: result.user.id,
      action: 'COMPANY_REGISTERED',
      entityType: 'Company',
      entityId: result.company.id,
    });

    return {
      success: true,
      data: {
        companyId: result.company.id,
        userId: result.user.id,
        email: result.user.email,
      },
    };
  }

  @Public()
  @Post('login')
  async login(
    @Req() req: { ip?: string; headers: Record<string, string | string[] | undefined> },
    @Body() body: { companySlug: string; email: string; password: string; totpCode?: string },
  ) {
    const company = await this.prisma.raw.company.findUnique({ where: { slug: body.companySlug.toLowerCase() } });
    if (!company) throw new UnauthorizedException('Invalid company or credentials');

    const user = await this.prisma.raw.user.findUnique({
      where: { companyId_email: { companyId: company.id, email: body.email.toLowerCase() } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });

    const userAgent = String(req.headers['user-agent'] ?? 'unknown');
    if (!user || !user.isActive || !this.crypto.verifyPassword(body.password, user.passwordHash)) {
      await this.prisma.raw.loginHistory.create({
        data: {
          companyId: company.id,
          userId: user?.id,
          email: body.email.toLowerCase(),
          ipAddress: req.ip,
          userAgent,
          status: 'FAILED_PASSWORD',
          reason: 'Invalid credentials or inactive account',
        },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.mfaEnabled && user.mfaSecretEnc) {
      const secret = this.crypto.decryptSecret(user.mfaSecretEnc);
      if (!body.totpCode || !this.crypto.verifyTotpCode(secret, body.totpCode)) {
        await this.prisma.raw.loginHistory.create({
          data: {
            companyId: company.id,
            userId: user.id,
            email: user.email,
            ipAddress: req.ip,
            userAgent,
            status: 'FAILED_MFA',
          },
        });
        return { success: true, data: { mfaRequired: true } };
      }
    }

    const roles = user.roles.map((ur) => ur.role.code);
    const permissions = Array.from(
      new Set(user.roles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.key))),
    );

    const refreshToken = this.crypto.randomToken(32);
    const session = await this.prisma.raw.userSession.create({
      data: {
        userId: user.id,
        companyId: company.id,
        refreshTokenHash: this.crypto.sha256(refreshToken),
        ipAddress: req.ip,
        userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.prisma.raw.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.prisma.raw.loginHistory.create({
      data: {
        companyId: company.id,
        userId: user.id,
        email: user.email,
        ipAddress: req.ip,
        userAgent,
        status: 'SUCCESS',
      },
    });

    const accessToken = this.crypto.signJwt({
      sub: user.id,
      companyId: company.id,
      email: user.email,
      roles,
      permissions,
      mfaVerified: user.mfaEnabled,
      sessionId: session.id,
    });

    return {
      success: true,
      data: { accessToken, refreshToken, sessionId: session.id, roles },
    };
  }

  @ApiBearerAuth()
  @Get('me')
  async getMe(@Req() req: AuthenticatedRequest) {
    const user = await this.prisma.raw.user.findUniqueOrThrow({
      where: { id: req.user!.sub },
      select: {
        id: true,
        companyId: true,
        email: true,
        fullName: true,
        phone: true,
        userType: true,
        employeeId: true,
        mfaEnabled: true,
        lastLoginAt: true,
        company: { select: { id: true, name: true, slug: true, brandColor: true, gstin: true } },
      },
    });
    return {
      success: true,
      data: {
        ...user,
        roles: req.user!.roles,
        permissions: req.user!.permissions,
      },
    };
  }

  @ApiBearerAuth()
  @Post('mfa/enroll')
  async enrollMfa(@Req() req: AuthenticatedRequest) {
    const secret = this.crypto.generateTotpSecret();
    await this.prisma.raw.user.update({
      where: { id: req.user!.sub },
      data: { mfaSecretEnc: this.crypto.encryptSecret(secret) },
    });
    const otpauthUri = `otpauth://totp/CivilArchERP:${encodeURIComponent(req.user!.email)}?secret=${secret}&issuer=CivilArchERP`;
    return { success: true, data: { secret, otpauthUri } };
  }

  @ApiBearerAuth()
  @Post('mfa/verify')
  async verifyMfa(@Req() req: AuthenticatedRequest, @Body() body: { code: string }) {
    const user = await this.prisma.raw.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
    if (!user.mfaSecretEnc) throw new BadRequestException('MFA not enrolled');
    const secret = this.crypto.decryptSecret(user.mfaSecretEnc);
    if (!this.crypto.verifyTotpCode(secret, body.code)) {
      throw new BadRequestException('Invalid TOTP code');
    }
    await this.prisma.raw.user.update({ where: { id: user.id }, data: { mfaEnabled: true } });
    return { success: true, data: { mfaEnabled: true } };
  }

  @Public()
  @Post('password-reset/request')
  async requestPasswordReset(@Body() body: { companySlug: string; email: string }) {
    const company = await this.prisma.raw.company.findUnique({ where: { slug: body.companySlug.toLowerCase() } });
    if (company) {
      const user = await this.prisma.raw.user.findUnique({
        where: { companyId_email: { companyId: company.id, email: body.email.toLowerCase() } },
      });
      if (user) {
        const rawToken = this.crypto.randomToken(24);
        await this.prisma.raw.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash: this.crypto.sha256(rawToken),
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          },
        });
        await this.email.queueEmail({
          companyId: company.id,
          toEmail: user.email,
          subject: 'CivilArch ERP Password Reset',
          bodyHtml: `<p>Use this reset token within 1 hour: <strong>${rawToken}</strong></p>`,
        });
      }
    }
    return { success: true, data: { message: 'If the account exists, a reset email has been queued.' } };
  }

  @ApiBearerAuth()
  @Get('sessions')
  async listSessions(@Req() req: AuthenticatedRequest) {
    const sessions = await this.prisma.raw.userSession.findMany({
      where: { companyId: req.user!.companyId, userId: req.user!.sub, revokedAt: null },
      orderBy: { lastActiveAt: 'desc' },
    });
    return { success: true, data: sessions };
  }

  @ApiBearerAuth()
  @Delete('sessions/:sessionId')
  async revokeSession(@Req() req: AuthenticatedRequest, @Param('sessionId') sessionId: string) {
    await this.prisma.raw.userSession.updateMany({
      where: { id: sessionId, companyId: req.user!.companyId, userId: req.user!.sub },
      data: { revokedAt: new Date() },
    });
    return { success: true, data: { revoked: true } };
  }

  @ApiBearerAuth()
  @Get('login-history')
  async loginHistory(@Req() req: AuthenticatedRequest) {
    const history = await this.prisma.raw.loginHistory.findMany({
      where: { companyId: req.user!.companyId, userId: req.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { success: true, data: history };
  }
}
