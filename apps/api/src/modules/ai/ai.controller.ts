import { Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AI_SPECIALIZED_AGENTS } from '@erp/shared-types';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../shared/shared.services';
import { AiGovernanceService, type MaterialRequestAutomationInput, type RagDocumentSource } from './ai-governance.service';

@ApiTags('AI Agents & Automation')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly governance: AiGovernanceService,
    private readonly audit: AuditService,
  ) {}

  @Get('agents')
  async listAgents() {
    return { success: true, data: AI_SPECIALIZED_AGENTS };
  }

  @Post('command-centre')
  async queryCommandCentre(
    @Req() req: AuthenticatedRequest,
    @Body() body: { agentCode: string; query: string; proposedActionType?: string },
  ) {
    const companyId = req.user!.companyId;

    // Fetch live tenant-scoped summaries for RAG context
    const [projects, overdueInvoices] = await Promise.all([
      this.prisma.raw.project.findMany({ where: { companyId, deletedAt: null }, take: 5 }),
      this.prisma.raw.invoice.findMany({ where: { companyId, status: { in: ['POSTED', 'PARTIAL_PAID'] } }, take: 5 }),
    ]);

    const candidateSources: RagDocumentSource[] = [
      ...projects.map((p) => ({
        id: p.id,
        companyId,
        module: 'PROJECT' as const,
        title: `${p.code} — ${p.name}`,
        excerpt: `Status: ${p.status}, Progress: ${p.progressPercent}%, Budget: ${p.budget ?? 0}`,
      })),
      ...overdueInvoices.map((inv) => ({
        id: inv.id,
        companyId,
        module: 'FINANCE' as const,
        title: `Invoice ${inv.invoiceNumber}`,
        excerpt: `Total: ${inv.totalAmount}, Paid: ${inv.paidAmount}, Status: ${inv.status}`,
      })),
    ];

    const authorizedSources = this.governance.filterAuthorizedRagSources(
      companyId,
      req.user!.roles,
      req.user!.permissions,
      candidateSources,
    );

    const govDecision = body.proposedActionType
      ? this.governance.evaluateActionGovernance(body.proposedActionType, false)
      : { requiresHumanApproval: false, canAutoExecute: true, reason: 'Read-only analysis' };

    const log = await this.prisma.raw.aiExecutionLog.create({
      data: {
        companyId,
        userId: req.user!.sub,
        agentCode: body.agentCode,
        promptText: body.query,
        retrievedDocIdsJson: authorizedSources.map((s) => s.id) as object,
        outputJson: {
          answer: `Analyzed ${authorizedSources.length} authorized record(s) for query: "${body.query}".`,
          sources: authorizedSources.map((s) => ({ id: s.id, title: s.title, module: s.module })),
          governance: govDecision,
        },
        tokensIn: Math.max(50, body.query.length * 2),
        tokensOut: 180,
        estimatedCostUsd: 0.00045,
        status: govDecision.requiresHumanApproval ? 'REQUIRES_HUMAN_APPROVAL' : 'COMPLETED',
        requiresHumanApproval: govDecision.requiresHumanApproval,
      },
    });

    return { success: true, data: log };
  }

  @Post('executions/:id/approve')
  async approveExecution(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const exec = await this.prisma.raw.aiExecutionLog.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!exec) throw new NotFoundException('AI execution log not found');

    const updated = await this.prisma.raw.aiExecutionLog.update({
      where: { id: exec.id },
      data: { status: 'COMPLETED', approvedById: req.user!.sub, approvedAt: new Date() },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'AI_ACTION_APPROVED',
      entityType: 'AiExecutionLog',
      entityId: exec.id,
    });

    return { success: true, data: updated };
  }

  @Get('executions')
  async listExecutions(@Req() req: AuthenticatedRequest) {
    const logs = await this.prisma.raw.aiExecutionLog.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { success: true, data: logs };
  }

  @Post('automation/material-request')
  async runMaterialRequestAutomation(
    @Req() req: AuthenticatedRequest,
    @Body() body: MaterialRequestAutomationInput,
  ) {
    const result = this.governance.evaluateMaterialRequestAutomation(body);
    return { success: true, data: result };
  }
}
