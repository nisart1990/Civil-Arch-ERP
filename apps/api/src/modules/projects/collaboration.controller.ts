import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NumberingService } from '../shared/shared.services';

@ApiTags('Project Collaboration')
@ApiBearerAuth()
@Controller('projects/:projectId/collaboration')
export class CollaborationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
  ) {}

  @Get('summary')
  async getSummary(@Req() req: AuthenticatedRequest, @Param('projectId') projectId: string) {
    const companyId = req.user!.companyId;
    const [discussions, minutes, rfis, issues, risks, decisions, changeRequests] = await Promise.all([
      this.prisma.raw.projectDiscussion.findMany({ where: { companyId, projectId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.raw.meetingMinute.findMany({ where: { companyId, projectId }, orderBy: { meetingDate: 'desc' } }),
      this.prisma.raw.rfiItem.findMany({ where: { companyId, projectId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.raw.projectIssue.findMany({ where: { companyId, projectId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.raw.projectRisk.findMany({ where: { companyId, projectId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.raw.projectDecision.findMany({ where: { companyId, projectId }, orderBy: { decidedAt: 'desc' } }),
      this.prisma.raw.changeRequest.findMany({ where: { companyId, projectId }, orderBy: { createdAt: 'desc' } }),
    ]);

    return {
      success: true,
      data: { discussions, minutes, rfis, issues, risks, decisions, changeRequests },
    };
  }

  @Post('rfis')
  async createRfi(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { subject: string; question: string; discipline?: string; priority?: string },
  ) {
    const rfiNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'RFI');
    const rfi = await this.prisma.raw.rfiItem.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        rfiNumber,
        subject: body.subject,
        question: body.question,
        discipline: body.discipline ?? 'STRUCTURAL',
        priority: body.priority ?? 'MEDIUM',
        raisedById: req.user!.sub,
      },
    });
    return { success: true, data: rfi };
  }

  @Post('issues')
  async createIssue(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { title: string; severity?: string },
  ) {
    const issueNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'ISSUE');
    const issue = await this.prisma.raw.projectIssue.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        issueNumber,
        title: body.title,
        severity: body.severity ?? 'MEDIUM',
      },
    });
    return { success: true, data: issue };
  }

  @Post('risks')
  async createRisk(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { title: string; probability?: string; impact?: string; mitigationPlan: string },
  ) {
    const riskNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'RISK');
    const risk = await this.prisma.raw.projectRisk.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        riskNumber,
        title: body.title,
        probability: body.probability ?? 'MEDIUM',
        impact: body.impact ?? 'HIGH',
        mitigationPlan: body.mitigationPlan,
      },
    });
    return { success: true, data: risk };
  }

  @Post('change-requests')
  async createChangeRequest(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { title: string; description: string; costImpact?: number; scheduleImpactDays?: number },
  ) {
    const crNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'CR');
    const cr = await this.prisma.raw.changeRequest.create({
      data: {
        companyId: req.user!.companyId,
        projectId,
        crNumber,
        title: body.title,
        description: body.description,
        costImpact: body.costImpact ?? 0,
        scheduleImpactDays: body.scheduleImpactDays ?? 0,
        requestedById: req.user!.sub,
      },
    });
    return { success: true, data: cr };
  }
}
