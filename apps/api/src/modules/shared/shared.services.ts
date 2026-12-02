import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/security/crypto.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    companyId: string;
    actorId?: string;
    action: string;
    entityType: string;
    entityId: string;
    diffJson?: Record<string, unknown>;
    ipAddress?: string;
  }) {
    return this.prisma.raw.auditLog.create({
      data: {
        companyId: params.companyId,
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        diffJson: (params.diffJson ?? {}) as object,
        ipAddress: params.ipAddress,
      },
    });
  }

  async list(companyId: string, limit = 50) {
    return this.prisma.raw.auditLog.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}

@Injectable()
export class ActivityTimelineService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: {
    companyId: string;
    actorId?: string;
    actorName?: string;
    entityType: string;
    entityId: string;
    summary: string;
    metaJson?: Record<string, unknown>;
  }) {
    return this.prisma.raw.activityTimeline.create({
      data: {
        companyId: params.companyId,
        actorId: params.actorId,
        actorName: params.actorName,
        entityType: params.entityType,
        entityId: params.entityId,
        summary: params.summary,
        metaJson: (params.metaJson ?? {}) as object,
      },
    });
  }

  async list(companyId: string, entityType?: string, entityId?: string) {
    return this.prisma.raw.activityTimeline.findMany({
      where: {
        companyId,
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}

@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  formatNumber(prefix: string, seq: number, padding: number, suffix?: string | null): string {
    const padded = seq.toString().padStart(padding, '0');
    return `${prefix}${padded}${suffix ?? ''}`;
  }

  async nextDocumentNumber(companyId: string, entityType: string): Promise<string> {
    return this.prisma.raw.$transaction(async (tx) => {
      const series = await tx.numberingSeries.findUnique({
        where: { companyId_entityType: { companyId, entityType } },
      });
      if (!series) {
        const created = await tx.numberingSeries.create({
          data: {
            companyId,
            entityType,
            prefix: `${entityType.slice(0, 3).toUpperCase()}-`,
            nextNumber: 2,
            padding: 4,
          },
        });
        return this.formatNumber(created.prefix, 1, created.padding, created.suffix);
      }

      const current = series.nextNumber;
      await tx.numberingSeries.update({
        where: { id: series.id },
        data: { nextNumber: current + 1 },
      });
      return this.formatNumber(series.prefix, current, series.padding, series.suffix);
    });
  }
}

@Injectable()
export class EmailFoundationService {
  constructor(private readonly prisma: PrismaService) {}

  async queueEmail(params: { companyId: string; toEmail: string; subject: string; bodyHtml: string }) {
    return this.prisma.raw.emailOutbox.create({
      data: {
        companyId: params.companyId,
        toEmail: params.toEmail,
        subject: params.subject,
        bodyHtml: params.bodyHtml,
        status: 'QUEUED',
      },
    });
  }
}

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailFoundationService,
  ) {}

  async notify(params: {
    companyId: string;
    userId: string;
    eventType: string;
    title: string;
    body: string;
    linkUrl?: string;
    toEmail?: string;
  }) {
    const notif = await this.prisma.raw.notification.create({
      data: {
        companyId: params.companyId,
        userId: params.userId,
        eventType: params.eventType,
        title: params.title,
        body: params.body,
        linkUrl: params.linkUrl,
      },
    });

    if (params.toEmail) {
      await this.emailService.queueEmail({
        companyId: params.companyId,
        toEmail: params.toEmail,
        subject: params.title,
        bodyHtml: `<p>${params.body}</p>`,
      });
    }

    return notif;
  }

  async getPreferences(companyId: string, userId: string) {
    return this.prisma.raw.notificationPreference.findMany({
      where: { companyId, userId },
    });
  }

  async upsertPreference(params: {
    companyId: string;
    userId: string;
    eventType: string;
    inApp: boolean;
    email: boolean;
    push: boolean;
  }) {
    return this.prisma.raw.notificationPreference.upsert({
      where: {
        companyId_userId_eventType: {
          companyId: params.companyId,
          userId: params.userId,
          eventType: params.eventType,
        },
      },
      update: { inApp: params.inApp, email: params.email, push: params.push },
      create: params,
    });
  }
}

@Injectable()
export class StorageFoundationService {
  constructor(private readonly cryptoService: CryptoService) {}

  createPresignedUploadMeta(params: {
    companyId: string;
    entityType: string;
    entityId: string;
    fileName: string;
  }) {
    const safeName = params.fileName
      .replace(/\.{2,}/g, '_')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const token = this.cryptoService.randomToken(12);
    const s3Key = `${params.companyId}/${params.entityType}/${params.entityId}/${token}-${safeName}`;
    return {
      s3Key,
      uploadUrl: `${process.env.S3_ENDPOINT || 'http://localhost:9000'}/${process.env.S3_BUCKET || 'civil-arch-erp-docs'}/${s3Key}`,
      expiresInSeconds: 300,
      encryptedAtRest: true,
    };
  }
}

@Injectable()
export class BackgroundJobsService {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(companyId: string, queueName: string, jobName: string, payload: Record<string, unknown>) {
    return this.prisma.raw.backgroundJobLog.create({
      data: {
        companyId,
        queueName,
        jobName,
        payloadJson: payload as object,
        status: 'QUEUED',
      },
    });
  }
}

@Injectable()
export class ApprovalEngineService {
  constructor(private readonly prisma: PrismaService) {}

  async startWorkflow(params: {
    companyId: string;
    definitionId: string;
    entityType: string;
    entityId: string;
    actorId: string;
  }) {
    const instance = await this.prisma.raw.workflowInstance.create({
      data: {
        companyId: params.companyId,
        definitionId: params.definitionId,
        entityType: params.entityType,
        entityId: params.entityId,
        currentStep: 1,
        status: 'SUBMITTED',
      },
    });
    await this.prisma.raw.workflowActionLog.create({
      data: {
        instanceId: instance.id,
        actorId: params.actorId,
        stepIndex: 0,
        action: 'SUBMIT',
      },
    });
    return instance;
  }
}

@Injectable()
export class GlobalSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(companyId: string, query: string) {
    const q = query.trim();
    if (!q) return { projects: [], users: [], branches: [] };

    const [projects, users, branches] = await Promise.all([
      this.prisma.raw.project.findMany({
        where: { companyId, deletedAt: null, OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] },
        take: 10,
      }),
      this.prisma.raw.user.findMany({
        where: { companyId, deletedAt: null, OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
        select: { id: true, fullName: true, email: true, userType: true },
        take: 10,
      }),
      this.prisma.raw.companyBranch.findMany({
        where: { companyId, OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] },
        take: 10,
      }),
    ]);

    return { projects, users, branches };
  }
}
