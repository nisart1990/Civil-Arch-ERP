import { Body, Controller, Get, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  ActivityTimelineService,
  AuditService,
  GlobalSearchService,
  NotificationService,
  StorageFoundationService,
} from './shared.services';

@ApiTags('Shared Platform Services')
@ApiBearerAuth()
@Controller('platform')
export class SharedController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly timelineService: ActivityTimelineService,
    private readonly notificationService: NotificationService,
    private readonly storageService: StorageFoundationService,
    private readonly searchService: GlobalSearchService,
  ) {}

  @Get('notifications')
  async getNotifications(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.notification.findMany({
      where: { companyId: req.user!.companyId, userId: req.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    return { success: true, data };
  }

  @Post('notifications/mark-all-read')
  async markAllRead(@Req() req: AuthenticatedRequest) {
    await this.prisma.raw.notification.updateMany({
      where: { companyId: req.user!.companyId, userId: req.user!.sub, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true, data: { updated: true } };
  }

  @Get('audit-logs')
  @RequirePermissions('audit:*:view')
  async getAuditLogs(@Req() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    const data = await this.auditService.list(req.user!.companyId, limit ? Number(limit) : 50);
    return { success: true, data };
  }

  @Get('activity')
  async getTimeline(
    @Req() req: AuthenticatedRequest,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    const data = await this.timelineService.list(req.user!.companyId, entityType, entityId);
    return { success: true, data };
  }

  @Get('search')
  async search(@Req() req: AuthenticatedRequest, @Query('q') q = '') {
    const data = await this.searchService.search(req.user!.companyId, q);
    return { success: true, data };
  }

  @Post('documents/presign-upload')
  async presignUpload(
    @Req() req: AuthenticatedRequest,
    @Body() body: { entityType: string; entityId: string; fileName: string },
  ) {
    const data = this.storageService.createPresignedUploadMeta({
      companyId: req.user!.companyId,
      ...body,
    });
    return { success: true, data };
  }

  @Get('notifications/preferences')
  async getNotificationPrefs(@Req() req: AuthenticatedRequest) {
    const data = await this.notificationService.getPreferences(req.user!.companyId, req.user!.sub);
    return { success: true, data };
  }

  @Put('notifications/preferences')
  async updateNotificationPref(
    @Req() req: AuthenticatedRequest,
    @Body() body: { eventType: string; inApp: boolean; email: boolean; push: boolean },
  ) {
    const data = await this.notificationService.upsertPreference({
      companyId: req.user!.companyId,
      userId: req.user!.sub,
      ...body,
    });
    return { success: true, data };
  }
}
