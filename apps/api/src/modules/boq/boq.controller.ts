import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService, NumberingService } from '../shared/shared.services';
import { BoqMathService, type QtoInput, type RateAnalysisInput } from './boq-math.service';

@ApiTags('BOQ, Estimation, Tenders & Contracts')
@ApiBearerAuth()
@Controller('boq')
export class BoqController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly math: BoqMathService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async listBoqs(@Req() req: AuthenticatedRequest) {
    const boqs = await this.prisma.raw.boq.findMany({
      where: { companyId: req.user!.companyId },
      include: { sections: { include: { items: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: boqs };
  }

  @Post()
  @RequirePermissions('boq:*:create')
  async createBoq(
    @Req() req: AuthenticatedRequest,
    @Body() body: { projectId: string; title: string; sectionTitle?: string; workCategory?: string },
  ) {
    const boqNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'BOQ');
    const boq = await this.prisma.raw.boq.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        boqNumber,
        title: body.title,
        sections: {
          create: {
            code: 'SEC-01',
            title: body.sectionTitle ?? 'Civil & Structural Works',
            workCategory: body.workCategory ?? 'CIVIL',
          },
        },
      },
      include: { sections: true },
    });
    return { success: true, data: boq };
  }

  @Post(':boqId/items')
  @RequirePermissions('boq:*:edit')
  async addItem(
    @Req() req: AuthenticatedRequest,
    @Param('boqId') boqId: string,
    @Body()
    body: {
      sectionId: string;
      itemCode: string;
      description: string;
      specification?: string;
      unit: string;
      quantity: number;
      rate: number;
      taxRatePercent?: number;
      isAiExtracted?: boolean;
    },
  ) {
    const boq = await this.prisma.raw.boq.findFirst({
      where: { id: boqId, companyId: req.user!.companyId },
    });
    if (!boq) throw new NotFoundException('BOQ not found');
    if (boq.isApprovedLocked) {
      throw new BadRequestException('Approved BOQ versions are immutable. Create a new BOQ version to make changes.');
    }

    const taxPct = body.taxRatePercent ?? 18;
    const line = this.math.calculateLineAmount(body.quantity, body.rate, taxPct);

    const item = await this.prisma.raw.boqItem.create({
      data: {
        boqId: boq.id,
        sectionId: body.sectionId,
        itemCode: body.itemCode,
        description: body.description,
        specification: body.specification,
        unit: body.unit,
        quantity: body.quantity,
        rate: body.rate,
        amount: line.amount,
        taxRatePercent: taxPct,
        taxAmount: line.taxAmount,
        totalAmount: line.totalAmount,
        isAiExtracted: Boolean(body.isAiExtracted),
      },
    });
    return { success: true, data: item };
  }

  @Post('items/:itemId/qto')
  async addQtoMeasurement(
    @Req() req: AuthenticatedRequest,
    @Param('itemId') itemId: string,
    @Body() body: QtoInput & { drawingId?: string; unit: string; notes?: string },
  ) {
    const computedQty = this.math.calculateQto(body);
    const record = await this.prisma.raw.qtoMeasurement.create({
      data: {
        companyId: req.user!.companyId,
        boqItemId: itemId,
        drawingId: body.drawingId,
        calcType: body.calcType,
        dimensionsJson: body as unknown as object,
        computedQty,
        unit: body.unit,
        notes: body.notes,
        createdById: req.user!.sub,
      },
    });
    return { success: true, data: record };
  }

  @Post('items/:itemId/rate-analysis')
  async saveRateAnalysis(
    @Req() req: AuthenticatedRequest,
    @Param('itemId') itemId: string,
    @Body() body: RateAnalysisInput,
  ) {
    const calc = this.math.calculateRateAnalysis(body);
    const ra = await this.prisma.raw.rateAnalysis.upsert({
      where: { boqItemId: itemId },
      update: { ...body, finalUnitRate: calc.finalUnitRate, breakdownJson: calc as object },
      create: { companyId: req.user!.companyId, boqItemId: itemId, ...body, finalUnitRate: calc.finalUnitRate, breakdownJson: calc as object },
    });
    return { success: true, data: ra };
  }

  @Post(':boqId/approve')
  @RequirePermissions('boq:*:approve')
  async approveBoq(@Req() req: AuthenticatedRequest, @Param('boqId') boqId: string) {
    const boq = await this.prisma.raw.boq.findFirst({
      where: { id: boqId, companyId: req.user!.companyId },
      include: { items: true },
    });
    if (!boq) throw new NotFoundException('BOQ not found');

    const unreviewedAi = boq.items.filter((i) => i.isAiExtracted && !i.aiReviewedById);
    if (unreviewedAi.length > 0) {
      throw new BadRequestException(
        `${unreviewedAi.length} AI-extracted BOQ item(s) must be reviewed by a qualified estimator before approval.`,
      );
    }

    const updated = await this.prisma.raw.boq.update({
      where: { id: boq.id },
      data: {
        status: 'APPROVED',
        isApprovedLocked: true,
        approvedById: req.user!.sub,
        approvedAt: new Date(),
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'BOQ_APPROVED_AND_LOCKED',
      entityType: 'Boq',
      entityId: boq.id,
    });

    return { success: true, data: updated };
  }

  @Post(':boqId/new-version')
  @RequirePermissions('boq:*:create')
  async createNewVersion(@Req() req: AuthenticatedRequest, @Param('boqId') boqId: string) {
    const source = await this.prisma.raw.boq.findFirst({
      where: { id: boqId, companyId: req.user!.companyId },
      include: { sections: { include: { items: true } } },
    });
    if (!source) throw new NotFoundException('BOQ not found');

    const nextVer = source.versionNumber + 1;
    const cloned = await this.prisma.raw.boq.create({
      data: {
        companyId: source.companyId,
        projectId: source.projectId,
        boqNumber: source.boqNumber,
        title: source.title,
        versionNumber: nextVer,
        status: 'DRAFT',
        isApprovedLocked: false,
      },
    });
    return { success: true, data: cloned };
  }

  @Post('estimates/:estimateId/convert-to-contract')
  @RequirePermissions('boq:*:approve')
  async convertEstimateToContract(
    @Req() req: AuthenticatedRequest,
    @Param('estimateId') estimateId: string,
    @Body() body: { contractorName: string; retentionPercent?: number; advancePercent?: number; paymentTermsText?: string },
  ) {
    const estimate = await this.prisma.raw.projectEstimate.findFirst({
      where: { id: estimateId, companyId: req.user!.companyId },
    });
    if (!estimate) throw new NotFoundException('Estimate not found');
    if (estimate.status !== 'APPROVED') {
      throw new BadRequestException('Only an APPROVED estimate can be converted into a controlled contract BOQ.');
    }

    const contractNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'CONTRACT');
    const contract = await this.prisma.raw.contract.create({
      data: {
        companyId: req.user!.companyId,
        projectId: estimate.projectId,
        sourceBoqId: estimate.boqId,
        contractNumber,
        contractorName: body.contractorName,
        contractValue: estimate.totalEstimate,
        retentionPercent: body.retentionPercent ?? 5,
        advancePercent: body.advancePercent ?? 10,
        paymentTermsText: body.paymentTermsText,
      },
    });
    return { success: true, data: contract };
  }

  @Get('estimates')
  async listEstimates(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.projectEstimate.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('tenders')
  async listTenders(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.tender.findMany({
      where: { companyId: req.user!.companyId },
      include: { bids: { orderBy: { commercialTotal: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('contracts')
  async listContracts(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.contract.findMany({
      where: { companyId: req.user!.companyId },
      include: { variations: true, claims: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('measurement-book')
  async listMeasurementBook(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.measurementBookEntry.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { measurementDate: 'desc' },
    });
    return { success: true, data };
  }

  @Get('tenders/:tenderId/comparative')
  async getComparativeStatement(@Req() req: AuthenticatedRequest, @Param('tenderId') tenderId: string) {
    const tender = await this.prisma.raw.tender.findFirst({
      where: { id: tenderId, companyId: req.user!.companyId },
      include: { bids: { orderBy: { commercialTotal: 'asc' } } },
    });
    if (!tender) throw new NotFoundException('Tender not found');
    return { success: true, data: tender };
  }

  @Post('measurement-book')
  async addMeasurementBookEntry(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      boqItemId: string;
      workPackage: string;
      location: string;
      drawingId?: string;
      contractorName: string;
      measurementDate: string;
      lengthVal?: number;
      widthVal?: number;
      depthVal?: number;
      countVal?: number;
      unit: string;
    },
  ) {
    const measuredQty = this.math.calculateQto({
      calcType: 'VOLUME',
      length: body.lengthVal ?? 1,
      width: body.widthVal ?? 1,
      height: body.depthVal ?? 1,
      count: body.countVal ?? 1,
    });
    const entry = await this.prisma.raw.measurementBookEntry.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        boqItemId: body.boqItemId,
        workPackage: body.workPackage,
        location: body.location,
        drawingId: body.drawingId,
        contractorName: body.contractorName,
        measurementDate: new Date(body.measurementDate),
        lengthVal: body.lengthVal ?? 1,
        widthVal: body.widthVal ?? 1,
        depthVal: body.depthVal ?? 1,
        countVal: body.countVal ?? 1,
        measuredQty,
        unit: body.unit,
      },
    });
    return { success: true, data: entry };
  }
}
