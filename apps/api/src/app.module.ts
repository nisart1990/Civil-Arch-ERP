import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AiGovernanceService } from './modules/ai/ai-governance.service';
import { AiController } from './modules/ai/ai.controller';
import { BimService } from './modules/bim/bim.service';
import { BimController } from './modules/bim/bim.controller';
import { AuthGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { RbacGuard } from './common/guards/rbac.guard';
import { TenantInterceptor } from './common/interceptors/tenant.interceptor';
import { PrismaService } from './common/prisma/prisma.service';
import { CryptoService } from './common/security/crypto.service';
import { AuthController } from './modules/auth/auth.controller';
import { BoqMathService } from './modules/boq/boq-math.service';
import { BoqController } from './modules/boq/boq.controller';
import { InventoryPolicyService } from './modules/procurement/inventory-policy.service';
import { ProcurementAiService } from './modules/procurement/procurement-ai.service';
import { ProcurementController } from './modules/procurement/procurement.controller';
import { CompanyController } from './modules/company/company.controller';
import { CrmController } from './modules/crm/crm.controller';
import { ProposalsController } from './modules/crm/proposals.controller';
import { DrawingWorkflowService } from './modules/drawings/drawing-workflow.service';
import { DrawingsController } from './modules/drawings/drawings.controller';
import { AccountingService } from './modules/finance/accounting.service';
import { FinanceController } from './modules/finance/finance.controller';
import { HandoverController } from './modules/handover/handover.controller';
import { HandoverService } from './modules/handover/handover.service';
import { HealthController } from './modules/health/health.controller';
import { HrQaSafetyController } from './modules/hr-qa-safety/hr-qa-safety.controller';
import { FaceAttendanceService } from './modules/hr-qa-safety/face-attendance.service';
import { HrQaSafetyService } from './modules/hr-qa-safety/hr-qa-safety.service';
import { CollaborationController } from './modules/projects/collaboration.controller';
import { CpmService } from './modules/projects/cpm.service';
import { ProjectsController } from './modules/projects/projects.controller';
import { RbacController } from './modules/rbac/rbac.controller';
import { OfflineSyncService } from './modules/site/offline-sync.service';
import { SiteController } from './modules/site/site.controller';
import { SharedController } from './modules/shared/shared.controller';
import {
  ActivityTimelineService,
  ApprovalEngineService,
  AuditService,
  BackgroundJobsService,
  EmailFoundationService,
  GlobalSearchService,
  NotificationService,
  NumberingService,
  StorageFoundationService,
} from './modules/shared/shared.services';
import { UsersController } from './modules/users/users.controller';

@Module({
  imports: [],
  controllers: [
    HealthController,
    AuthController,
    CompanyController,
    UsersController,
    RbacController,
    SharedController,
    CrmController,
    ProposalsController,
    ProjectsController,
    CollaborationController,
    DrawingsController,
    BoqController,
    SiteController,
    ProcurementController,
    FinanceController,
    HandoverController,
    HrQaSafetyController,
    AiController,
    BimController,
  ],
  providers: [
    PrismaService,
    CryptoService,
    CpmService,
    DrawingWorkflowService,
    BoqMathService,
    OfflineSyncService,
    InventoryPolicyService,
    ProcurementAiService,
    AccountingService,
    HandoverService,
    HrQaSafetyService,
    FaceAttendanceService,
    AiGovernanceService,
    BimService,
    AuditService,
    ActivityTimelineService,
    NumberingService,
    EmailFoundationService,
    NotificationService,
    StorageFoundationService,
    BackgroundJobsService,
    ApprovalEngineService,
    GlobalSearchService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RbacGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
  ],
})
export class AppModule {}
