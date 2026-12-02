import { Body, Controller, Get, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BackgroundJobsService, NumberingService } from '../shared/shared.services';
import { BimService } from './bim.service';

@ApiTags('BIM, 4D/5D & Digital Twin')
@ApiBearerAuth()
@Controller('bim')
export class BimController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bimService: BimService,
    private readonly jobs: BackgroundJobsService,
    private readonly numbering: NumberingService,
  ) {}

  @Get('models')
  async listModels(@Req() req: AuthenticatedRequest, @Query('projectId') projectId?: string) {
    const models = await this.prisma.raw.bimModel.findMany({
      where: { companyId: req.user!.companyId, ...(projectId ? { projectId } : {}) },
      include: { viewpoints: true, issues: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: models };
  }

  @Post('models')
  async registerModel(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      modelCode: string;
      name: string;
      discipline: string;
      fileName: string;
      fileSizeBytes: number;
      s3Key: string;
    },
  ) {
    const { ext } = this.bimService.validateModelUpload(body.fileName, body.fileSizeBytes);

    const model = await this.prisma.raw.bimModel.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        modelCode: body.modelCode,
        name: body.name,
        discipline: body.discipline,
        fileName: body.fileName,
        fileExt: ext,
        fileSizeBytes: body.fileSizeBytes,
        s3Key: body.s3Key,
        processingStatus: 'QUEUED',
      },
    });

    await this.jobs.enqueue(req.user!.companyId, 'bim-processing', 'PARSE_IFC_METADATA', {
      bimModelId: model.id,
      s3Key: body.s3Key,
    });

    return { success: true, data: model };
  }

  @Post('models/:modelId/viewpoints')
  async saveViewpoint(
    @Req() req: AuthenticatedRequest,
    @Param('modelId') modelId: string,
    @Body() body: { name: string; cameraPosJson: unknown; cameraTargetJson: unknown; visibilityJson?: unknown },
  ) {
    const vp = await this.prisma.raw.bimViewpoint.create({
      data: {
        companyId: req.user!.companyId,
        bimModelId: modelId,
        name: body.name,
        cameraPosJson: body.cameraPosJson as object,
        cameraTargetJson: body.cameraTargetJson as object,
        visibilityJson: body.visibilityJson ? (body.visibilityJson as object) : undefined,
        createdById: req.user!.sub,
      },
    });
    return { success: true, data: vp };
  }

  @Post('elements/:elementId/link-4d-5d')
  @RequirePermissions('boq:*:edit')
  async link4d5d(
    @Req() req: AuthenticatedRequest,
    @Param('elementId') elementId: string,
    @Body() body: { wbsItemId?: string; boqItemId?: string; markQtyReviewed?: boolean },
  ) {
    const updated = await this.prisma.raw.bimElement.update({
      where: { id: elementId },
      data: {
        ...(body.wbsItemId ? { wbsItemId: body.wbsItemId } : {}),
        ...(body.boqItemId ? { boqItemId: body.boqItemId } : {}),
        ...(body.markQtyReviewed ? { isQtyReviewedByEstimator: true, reviewedById: req.user!.sub } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Post('issues')
  async createCoordinationIssue(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      bimModelId: string;
      issueType: 'CLASH_HARD' | 'CLASH_CLEARANCE' | 'DESIGN_COORDINATION';
      title: string;
      elementAId?: string;
      elementBId?: string;
      viewpointId?: string;
      assignedToId?: string;
    },
  ) {
    const issueNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'BIM-ISS');
    const issue = await this.prisma.raw.bimCoordinationIssue.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        bimModelId: body.bimModelId,
        issueNumber,
        issueType: body.issueType,
        title: body.title,
        elementAId: body.elementAId,
        elementBId: body.elementBId,
        viewpointId: body.viewpointId,
        assignedToId: body.assignedToId,
      },
    });
    return { success: true, data: issue };
  }

  @Get('digital-twin/assets')
  async listTwinAssets(@Req() req: AuthenticatedRequest, @Query('projectId') projectId?: string) {
    const assets = await this.prisma.raw.digitalTwinAsset.findMany({
      where: { companyId: req.user!.companyId, ...(projectId ? { projectId } : {}) },
    });
    return { success: true, data: assets };
  }

  @Post('digital-twin/assets')
  async createTwinAsset(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      bimElementId?: string;
      name: string;
      category: string;
      manufacturer?: string;
      warrantyExpiry?: string;
      maintenanceFreqDays?: number;
    },
  ) {
    const assetCode = await this.numbering.nextDocumentNumber(req.user!.companyId, 'AST');
    const asset = await this.prisma.raw.digitalTwinAsset.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        bimElementId: body.bimElementId,
        assetCode,
        name: body.name,
        category: body.category,
        manufacturer: body.manufacturer,
        warrantyExpiry: body.warrantyExpiry ? new Date(body.warrantyExpiry) : undefined,
        maintenanceFreqDays: body.maintenanceFreqDays ?? 90,
      },
    });
    return { success: true, data: asset };
  }
}
