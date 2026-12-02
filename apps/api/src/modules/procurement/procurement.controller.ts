import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { ProcurementAiAgentCode } from './procurement-ai.service';
import { ProcurementAiService } from './procurement-ai.service';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/security/crypto.service';
import { AccountingService } from '../finance/accounting.service';
import {
  AuditService,
  EmailFoundationService,
  NotificationService,
  NumberingService,
  StorageFoundationService,
} from '../shared/shared.services';
import { InventoryPolicyService } from './inventory-policy.service';

@Controller('procurement')
export class ProcurementController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: InventoryPolicyService,
    private readonly procurementAi: ProcurementAiService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly notifications: NotificationService,
    private readonly email: EmailFoundationService,
    private readonly storage: StorageFoundationService,
    private readonly accounting: AccountingService,
  ) {}

  // =========================================================================
  // 1. VENDOR MANAGEMENT (KYC, Contracts, Suspension/Blacklist, Expiry, History)
  // =========================================================================

  @Get('vendors')
  async listVendors(@Req() req: AuthenticatedRequest, @Query('status') status?: string) {
    const data = await this.prisma.raw.vendor.findMany({
      where: {
        companyId: req.user!.companyId,
        ...(status ? { suspensionStatus: status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Get('vendors/alerts/expiring-docs')
  async listExpiringVendorDocs(@Req() req: AuthenticatedRequest, @Query('days') daysStr?: string) {
    const days = Number(daysStr ?? 30);
    const cutoff = new Date(Date.now() + days * 86400 * 1000);
    const vendors = await this.prisma.raw.vendor.findMany({
      where: {
        companyId: req.user!.companyId,
        docExpiryDate: { lte: cutoff },
      },
      orderBy: { docExpiryDate: 'asc' },
    });

    for (const v of vendors) {
      if (v.email) {
        await this.notifications.notify({
          companyId: req.user!.companyId,
          userId: req.user!.sub,
          eventType: 'VENDOR_DOC_EXPIRY',
          title: `Vendor Document Expiring: ${v.name}`,
          body: `Compliance/contract document for ${v.name} (${v.code}) expires on ${v.docExpiryDate?.toISOString().slice(0, 10)}.`,
          linkUrl: '/procurement',
        });
      }
    }

    return { success: true, data: vendors };
  }

  @Get('vendors/:vendorId')
  async getVendorDetail(@Req() req: AuthenticatedRequest, @Param('vendorId') vendorId: string) {
    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: vendorId, companyId: req.user!.companyId },
      include: {
        purchaseOrders: { orderBy: { createdAt: 'desc' }, take: 25 },
        quotations: { include: { rfq: true }, take: 25 },
        invoiceMatches: { orderBy: { createdAt: 'desc' }, take: 25 },
      },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const totalPurchaseValue = vendor.purchaseOrders.reduce((s, p) => s + Number(p.totalAmount), 0);
    const totalPaidValue = vendor.invoiceMatches
      .filter((m) => m.matchStatus === 'APPROVED_FOR_PAYMENT' || m.matchStatus === 'PAID')
      .reduce((s, m) => s + Number(m.invoiceAmount), 0);

    return {
      success: true,
      data: {
        ...vendor,
        summary: {
          totalPurchaseOrders: vendor.purchaseOrders.length,
          totalPurchaseValue: Number(totalPurchaseValue.toFixed(2)),
          totalPaidValue: Number(totalPaidValue.toFixed(2)),
          invoiceMatchCount: vendor.invoiceMatches.length,
        },
      },
    };
  }

  @Post('vendors')
  async createVendor(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code?: string;
      name: string;
      category: string;
      contactPerson?: string;
      phone?: string;
      email?: string;
      gstin?: string;
      pan?: string;
      paymentTerms?: string;
      bankDetailsPlain?: string;
      docExpiryDate?: string;
    },
  ) {
    const code = body.code?.trim() || (await this.numbering.nextDocumentNumber(req.user!.companyId, 'VND'));
    const bankDetailsEnc = body.bankDetailsPlain ? this.crypto.encryptSecret(body.bankDetailsPlain) : undefined;
    const vendor = await this.prisma.raw.vendor.create({
      data: {
        companyId: req.user!.companyId,
        code,
        name: body.name,
        category: body.category,
        contactPerson: body.contactPerson,
        phone: body.phone,
        email: body.email,
        gstin: body.gstin,
        pan: body.pan,
        paymentTerms: body.paymentTerms,
        bankDetailsEnc,
        docExpiryDate: body.docExpiryDate ? new Date(body.docExpiryDate) : undefined,
        kycStatus: body.gstin && body.pan ? 'PENDING' : 'PENDING',
      },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'VENDOR_CREATED',
      entityType: 'Vendor',
      entityId: vendor.id,
    });
    return { success: true, data: vendor };
  }

  @Post('vendors/:vendorId/verify-kyc')
  @RequirePermissions('procurement:vendor:manage')
  async verifyVendorKyc(
    @Req() req: AuthenticatedRequest,
    @Param('vendorId') vendorId: string,
    @Body() body: { kycStatus: 'VERIFIED' | 'REJECTED'; performanceScore?: number; rating?: number },
  ) {
    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: vendorId, companyId: req.user!.companyId },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const updated = await this.prisma.raw.vendor.update({
      where: { id: vendor.id },
      data: {
        kycStatus: body.kycStatus,
        kycVerifiedById: req.user!.sub,
        kycVerifiedAt: new Date(),
        ...(body.performanceScore !== undefined ? { performanceScore: body.performanceScore } : {}),
        ...(body.rating !== undefined ? { rating: body.rating } : {}),
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: `VENDOR_KYC_${body.kycStatus}`,
      entityType: 'Vendor',
      entityId: vendor.id,
    });

    return { success: true, data: updated };
  }

  @Post('vendors/:vendorId/status')
  @RequirePermissions('procurement:vendor:manage')
  async updateVendorSuspensionStatus(
    @Req() req: AuthenticatedRequest,
    @Param('vendorId') vendorId: string,
    @Body() body: { suspensionStatus: 'ACTIVE' | 'SUSPENDED' | 'BLACKLISTED'; reason?: string },
  ) {
    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: vendorId, companyId: req.user!.companyId },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const updated = await this.prisma.raw.vendor.update({
      where: { id: vendor.id },
      data: {
        suspensionStatus: body.suspensionStatus,
        suspensionReason: body.reason,
        suspendedAt: body.suspensionStatus === 'ACTIVE' ? null : new Date(),
        isActive: body.suspensionStatus === 'ACTIVE',
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: `VENDOR_STATUS_${body.suspensionStatus}`,
      entityType: 'Vendor',
      entityId: vendor.id,
      diffJson: { reason: body.reason },
    });

    return { success: true, data: updated };
  }

  @Post('vendors/:vendorId/contracts')
  @RequirePermissions('procurement:vendor:manage')
  async addVendorContract(
    @Req() req: AuthenticatedRequest,
    @Param('vendorId') vendorId: string,
    @Body() body: { title: string; fileName: string; expiryDate?: string },
  ) {
    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: vendorId, companyId: req.user!.companyId },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const uploadMeta = this.storage.createPresignedUploadMeta({
      companyId: req.user!.companyId,
      entityType: 'VendorContract',
      entityId: vendor.id,
      fileName: body.fileName,
    });

    const existingContracts = Array.isArray(vendor.contractsJson) ? (vendor.contractsJson as unknown[]) : [];
    const nextContracts = [
      ...existingContracts,
      {
        title: body.title,
        fileName: body.fileName,
        s3Key: uploadMeta.s3Key,
        expiryDate: body.expiryDate ?? null,
        uploadedAt: new Date().toISOString(),
      },
    ];

    const updated = await this.prisma.raw.vendor.update({
      where: { id: vendor.id },
      data: {
        contractsJson: nextContracts as any,
        ...(body.expiryDate ? { docExpiryDate: new Date(body.expiryDate) } : {}),
      },
    });

    return { success: true, data: { vendor: updated, uploadMeta } };
  }

  // =========================================================================
  // 2. MATERIALS, WAREHOUSES & REORDER AUTOMATION
  // =========================================================================

  @Get('materials')
  async listMaterials(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.materialMaster.findMany({
      where: { companyId: req.user!.companyId },
      include: { stock: true },
      orderBy: { name: 'asc' },
    });
    return { success: true, data };
  }

  @Post('materials')
  async createMaterial(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code?: string;
      name: string;
      category: string;
      unit: string;
      specification?: string;
      hsnCode?: string;
      taxRatePercent?: number;
      reorderLevel?: number;
      minStockLevel?: number;
      maxStockLevel?: number;
      trackBatch?: boolean;
      trackSerial?: boolean;
      trackExpiry?: boolean;
      valuationMethod?: 'WEIGHTED_AVG' | 'FIFO';
    },
  ) {
    const code = body.code?.trim() || (await this.numbering.nextDocumentNumber(req.user!.companyId, 'MAT'));
    const material = await this.prisma.raw.materialMaster.create({
      data: {
        companyId: req.user!.companyId,
        code,
        name: body.name,
        category: body.category,
        unit: body.unit,
        specification: body.specification,
        hsnCode: body.hsnCode,
        taxRatePercent: body.taxRatePercent ?? 18,
        reorderLevel: body.reorderLevel ?? 0,
        minStockLevel: body.minStockLevel ?? 0,
        maxStockLevel: body.maxStockLevel ?? 0,
        trackBatch: body.trackBatch ?? false,
        trackSerial: body.trackSerial ?? false,
        trackExpiry: body.trackExpiry ?? false,
        valuationMethod: body.valuationMethod ?? 'WEIGHTED_AVG',
      },
    });
    return { success: true, data: material };
  }

  @Get('materials/reorder-alerts')
  async getReorderAlerts(@Req() req: AuthenticatedRequest) {
    const materials = await this.prisma.raw.materialMaster.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
      include: { stock: true },
    });
    const alerts = materials
      .map((m) => {
        const currentQty = m.stock.reduce((s, b) => s + Number(b.currentQty), 0);
        const reservedQty = m.stock.reduce((s, b) => s + Number(b.reservedQty), 0);
        const status = this.policy.evaluateReorderStatus(
          currentQty,
          reservedQty,
          Number(m.minStockLevel),
          Number(m.reorderLevel),
          Number(m.maxStockLevel),
        );
        return {
          materialId: m.id,
          code: m.code,
          name: m.name,
          unit: m.unit,
          currentQty,
          reservedQty,
          minStockLevel: Number(m.minStockLevel),
          reorderLevel: Number(m.reorderLevel),
          maxStockLevel: Number(m.maxStockLevel),
          ...status,
        };
      })
      .filter((a) => a.needsReorder);

    return { success: true, data: alerts };
  }

  @Post('materials/reorder-auto-mr')
  @RequirePermissions('procurement:requisition:create')
  async autoCreateReorderRequisitions(
    @Req() req: AuthenticatedRequest,
    @Body() body: { projectId: string; siteId: string },
  ) {
    const materials = await this.prisma.raw.materialMaster.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
      include: { stock: true },
    });

    const created: unknown[] = [];
    for (const m of materials) {
      const currentQty = m.stock.reduce((s, b) => s + Number(b.currentQty), 0);
      const reservedQty = m.stock.reduce((s, b) => s + Number(b.reservedQty), 0);
      const status = this.policy.evaluateReorderStatus(
        currentQty,
        reservedQty,
        Number(m.minStockLevel),
        Number(m.reorderLevel),
        Number(m.maxStockLevel),
      );
      if (!status.needsReorder || status.suggestedOrderQty <= 0) continue;

      const mrNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'MR');
      const mr = await this.prisma.raw.materialRequisition.create({
        data: {
          companyId: req.user!.companyId,
          projectId: body.projectId,
          siteId: body.siteId,
          mrNumber,
          materialId: m.id,
          quantity: status.suggestedOrderQty,
          estimatedCost: Number((status.suggestedOrderQty * Number(m.lastPurchaseRate)).toFixed(2)),
          requiredDate: new Date(Date.now() + 7 * 86400 * 1000),
          isEmergency: status.urgency === 'CRITICAL',
          availableAtCheck: status.availableQty,
          aiRecommendation: `Auto-generated by Reorder Engine (${status.urgency})`,
          status: 'AVAILABILITY_CHECKED',
          requestedById: req.user!.sub,
        },
      });
      created.push(mr);
    }

    return { success: true, data: created };
  }

  @Get('stores')
  async listStores(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.storeWarehouse.findMany({
      where: { companyId: req.user!.companyId },
      include: { balances: true },
      orderBy: { name: 'asc' },
    });
    return { success: true, data };
  }

  @Post('stores')
  async createStore(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code?: string;
      name: string;
      location?: string;
      siteId?: string;
      branchId?: string;
      storageLocations?: string[];
    },
  ) {
    const code = body.code?.trim() || (await this.numbering.nextDocumentNumber(req.user!.companyId, 'STR'));
    const store = await this.prisma.raw.storeWarehouse.create({
      data: {
        companyId: req.user!.companyId,
        code,
        name: body.name,
        location: body.location,
        siteId: body.siteId,
        branchId: body.branchId,
        storageLocationsJson: body.storageLocations ?? [],
      },
    });
    return { success: true, data: store };
  }

  // =========================================================================
  // 3. PURCHASE REQUISITIONS (Department/Employee, Budget/Stock Check, Approvals)
  // =========================================================================

  @Get('requisitions')
  async listRequisitions(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.materialRequisition.findMany({
      where: { companyId: req.user!.companyId },
      include: { material: { select: { name: true, unit: true, code: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('requisitions')
  async createRequisition(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      siteId: string;
      departmentId?: string;
      employeeId?: string;
      materialId: string;
      quantity: number;
      estimatedCost?: number;
      requiredDate: string;
      workPackage?: string;
      costCode?: string;
      remarks?: string;
      isEmergency?: boolean;
    },
  ) {
    const balances = await this.prisma.raw.stockBalance.findMany({
      where: { companyId: req.user!.companyId, materialId: body.materialId },
    });
    const availableAtCheck = balances.reduce(
      (acc, b) => acc + this.policy.computeAvailableStock(Number(b.currentQty), Number(b.reservedQty)),
      0,
    );

    const mrNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'MR');
    const aiRecommendation =
      availableAtCheck >= body.quantity
        ? `Stock sufficient (${availableAtCheck} available) — recommend internal Store Issue.`
        : `Insufficient stock (${availableAtCheck} available) — recommend RFQ / Purchase Order.`;

    const mr = await this.prisma.raw.materialRequisition.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        siteId: body.siteId,
        departmentId: body.departmentId,
        employeeId: body.employeeId,
        mrNumber,
        materialId: body.materialId,
        quantity: body.quantity,
        estimatedCost: body.estimatedCost ?? 0,
        requiredDate: new Date(body.requiredDate),
        workPackage: body.workPackage,
        costCode: body.costCode,
        remarks: body.remarks,
        isEmergency: body.isEmergency ?? false,
        availableAtCheck,
        aiRecommendation,
        status: 'AVAILABILITY_CHECKED',
        requestedById: req.user!.sub,
      },
    });
    return { success: true, data: mr };
  }

  @Post('requisitions/:mrId/approve')
  @RequirePermissions('procurement:requisition:approve')
  async approveRequisition(
    @Req() req: AuthenticatedRequest,
    @Param('mrId') mrId: string,
    @Body() body: { approvalLevel?: number; budgetValidated?: boolean },
  ) {
    const mr = await this.prisma.raw.materialRequisition.findFirst({
      where: { id: mrId, companyId: req.user!.companyId },
    });
    if (!mr) throw new NotFoundException('Material requisition not found');

    const updated = await this.prisma.raw.materialRequisition.update({
      where: { id: mr.id },
      data: {
        status: 'APPROVED',
        approvedById: req.user!.sub,
        approvalLevel: body.approvalLevel ?? mr.approvalLevel + 1,
        budgetValidated: body.budgetValidated ?? true,
      },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: mr.isEmergency ? 'MR_EMERGENCY_APPROVED' : 'MR_APPROVED',
      entityType: 'MaterialRequisition',
      entityId: mr.id,
    });

    await this.notifications.notify({
      companyId: req.user!.companyId,
      userId: mr.requestedById,
      eventType: 'MR_APPROVED',
      title: `Requisition ${mr.mrNumber} Approved`,
      body: `Your material requisition ${mr.mrNumber} has been approved for procurement.`,
      linkUrl: '/procurement',
    });

    return { success: true, data: updated };
  }

  @Post('requisitions/:mrId/reject')
  @RequirePermissions('procurement:requisition:approve')
  async rejectRequisition(
    @Req() req: AuthenticatedRequest,
    @Param('mrId') mrId: string,
    @Body() body: { remarks?: string },
  ) {
    const mr = await this.prisma.raw.materialRequisition.findFirst({
      where: { id: mrId, companyId: req.user!.companyId },
    });
    if (!mr) throw new NotFoundException('Material requisition not found');

    const updated = await this.prisma.raw.materialRequisition.update({
      where: { id: mr.id },
      data: {
        status: 'REJECTED',
        remarks: body.remarks ?? mr.remarks,
      },
    });
    return { success: true, data: updated };
  }

  // =========================================================================
  // 4. RFQ & QUOTATION MANAGEMENT
  // =========================================================================

  @Get('rfqs')
  async listRfqs(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.rfq.findMany({
      where: { companyId: req.user!.companyId },
      include: { quotations: { include: { vendor: { select: { name: true, rating: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('rfqs')
  @RequirePermissions('procurement:rfq:manage')
  async createRfq(
    @Req() req: AuthenticatedRequest,
    @Body() body: { title: string; mrId?: string; dueDate?: string; vendorIds?: string[] },
  ) {
    const rfqNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'RFQ');
    const rfq = await this.prisma.raw.rfq.create({
      data: {
        companyId: req.user!.companyId,
        rfqNumber,
        mrId: body.mrId,
        title: body.title,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        sentVendorIdsJson: body.vendorIds ?? [],
      },
    });

    if (body.mrId) {
      await this.prisma.raw.materialRequisition.updateMany({
        where: { id: body.mrId, companyId: req.user!.companyId },
        data: { status: 'RFQ_OPEN' },
      });
    }

    if (body.vendorIds?.length) {
      const vendors = await this.prisma.raw.vendor.findMany({
        where: { companyId: req.user!.companyId, id: { in: body.vendorIds }, suspensionStatus: 'ACTIVE' },
      });
      for (const v of vendors) {
        if (v.email) {
          await this.email.queueEmail({
            companyId: req.user!.companyId,
            toEmail: v.email,
            subject: `Request for Quotation: ${rfqNumber} - ${body.title}`,
            bodyHtml: `<p>Dear ${v.name}, please submit your quotation for RFQ ${rfqNumber}.</p>`,
          });
        }
      }
    }

    return { success: true, data: rfq };
  }

  @Post('rfqs/:rfqId/quotations')
  @RequirePermissions('procurement:rfq:manage')
  async recordQuotation(
    @Req() req: AuthenticatedRequest,
    @Param('rfqId') rfqId: string,
    @Body()
    body: {
      vendorId: string;
      unitRate: number;
      taxPercent?: number;
      discountAmount?: number;
      deliveryCharge?: number;
      deliveryDays?: number;
      paymentTerms?: string;
      quantity?: number;
      remarks?: string;
      negotiationNote?: string;
    },
  ) {
    const rfq = await this.prisma.raw.rfq.findFirst({ where: { id: rfqId, companyId: req.user!.companyId } });
    if (!rfq) throw new NotFoundException('RFQ not found');

    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: body.vendorId, companyId: req.user!.companyId },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');
    if (vendor.suspensionStatus !== 'ACTIVE') {
      throw new BadRequestException(`Cannot accept quotation from ${vendor.suspensionStatus} vendor.`);
    }

    const qty = body.quantity ?? 1;
    const scored = this.policy.scoreVendorQuotation({
      unitRate: body.unitRate,
      taxPercent: body.taxPercent ?? 18,
      discountAmount: body.discountAmount ?? 0,
      deliveryCharge: body.deliveryCharge ?? 0,
      deliveryDays: body.deliveryDays ?? 7,
      vendorRating: Number(vendor.rating),
      qty,
    });

    const quote = await this.prisma.raw.vendorQuotation.create({
      data: {
        rfqId: rfq.id,
        vendorId: vendor.id,
        unitRate: body.unitRate,
        taxPercent: body.taxPercent ?? 18,
        discountAmount: body.discountAmount ?? 0,
        deliveryCharge: body.deliveryCharge ?? 0,
        deliveryDays: body.deliveryDays ?? 7,
        paymentTerms: body.paymentTerms ?? vendor.paymentTerms,
        remarks: body.remarks,
        negotiationLogJson: body.negotiationNote
          ? [{ at: new Date().toISOString(), by: req.user!.sub, note: body.negotiationNote }]
          : [],
        totalAmount: scored.landedCost,
      },
    });

    return { success: true, data: quote };
  }

  @Get('rfqs/:rfqId/compare')
  async compareRfq(
    @Req() req: AuthenticatedRequest,
    @Param('rfqId') rfqId: string,
    @Query('qty') qtyStr?: string,
  ) {
    const rfq = await this.prisma.raw.rfq.findFirst({
      where: { id: rfqId, companyId: req.user!.companyId },
      include: { quotations: { include: { vendor: true } } },
    });
    if (!rfq) throw new NotFoundException('RFQ not found');

    const qty = Number(qtyStr ?? 100);
    const ranked = rfq.quotations
      .map((q) => {
        const scored = this.policy.scoreVendorQuotation({
          unitRate: Number(q.unitRate),
          taxPercent: Number(q.taxPercent),
          discountAmount: Number(q.discountAmount),
          deliveryCharge: Number(q.deliveryCharge),
          deliveryDays: q.deliveryDays,
          vendorRating: Number(q.vendor.rating),
          qty,
        });
        return {
          quotationId: q.id,
          vendorId: q.vendorId,
          vendorName: q.vendor.name,
          kycStatus: q.vendor.kycStatus,
          unitRate: Number(q.unitRate),
          taxPercent: Number(q.taxPercent),
          discountAmount: Number(q.discountAmount),
          deliveryCharge: Number(q.deliveryCharge),
          deliveryDays: q.deliveryDays,
          paymentTerms: q.paymentTerms,
          isSelected: q.isSelected,
          ...scored,
        };
      })
      .sort((a, b) => a.landedCost - b.landedCost);

    return { success: true, data: { rfq, ranked } };
  }

  @Post('rfqs/:rfqId/award')
  @RequirePermissions('procurement:rfq:manage')
  async awardRfq(
    @Req() req: AuthenticatedRequest,
    @Param('rfqId') rfqId: string,
    @Body() body: { quotationId: string },
  ) {
    const rfq = await this.prisma.raw.rfq.findFirst({
      where: { id: rfqId, companyId: req.user!.companyId },
      include: { quotations: true },
    });
    if (!rfq) throw new NotFoundException('RFQ not found');

    await this.prisma.raw.$transaction(async (tx) => {
      await tx.vendorQuotation.updateMany({ where: { rfqId: rfq.id }, data: { isSelected: false } });
      await tx.vendorQuotation.update({ where: { id: body.quotationId }, data: { isSelected: true } });
      await tx.rfq.update({ where: { id: rfq.id }, data: { status: 'AWARDED' } });
    });

    return { success: true, data: { rfqId: rfq.id, awardedQuotationId: body.quotationId, status: 'AWARDED' } };
  }

  // =========================================================================
  // 5. PURCHASE ORDER MANAGEMENT (Create, Approve, Revise, Cancel, Print/Email)
  // =========================================================================

  @Get('pos')
  async listPos(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.purchaseOrder.findMany({
      where: { companyId: req.user!.companyId },
      include: { vendor: { select: { name: true, email: true, gstin: true } }, items: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('pos')
  async createPo(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId: string;
      vendorId: string;
      mrId?: string;
      rfqId?: string;
      termsAndConditions?: string;
      expectedDeliveryDate?: string;
      items: { materialId: string; orderedQty: number; unitRate: number; taxPercent?: number }[];
    },
  ) {
    const vendor = await this.prisma.raw.vendor.findFirst({
      where: { id: body.vendorId, companyId: req.user!.companyId },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');
    if (vendor.suspensionStatus !== 'ACTIVE') {
      throw new BadRequestException(`Cannot issue PO to ${vendor.suspensionStatus} vendor.`);
    }

    const poNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'PO');
    const subtotal = body.items.reduce((s, i) => s + i.orderedQty * i.unitRate, 0);
    const gstTotal = body.items.reduce(
      (s, i) => s + (i.orderedQty * i.unitRate * (i.taxPercent ?? 18)) / 100,
      0,
    );
    const totalAmount = Number((subtotal + gstTotal).toFixed(2));

    const po = await this.prisma.raw.purchaseOrder.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        vendorId: body.vendorId,
        mrId: body.mrId,
        rfqId: body.rfqId,
        poNumber,
        status: 'APPROVED',
        termsAndConditions: body.termsAndConditions,
        expectedDeliveryDate: body.expectedDeliveryDate ? new Date(body.expectedDeliveryDate) : undefined,
        gstTotal: Number(gstTotal.toFixed(2)),
        totalAmount,
        approvedById: req.user!.sub,
        approvedAt: new Date(),
        items: {
          create: body.items.map((i) => ({
            materialId: i.materialId,
            orderedQty: i.orderedQty,
            unitRate: i.unitRate,
            taxPercent: i.taxPercent ?? 18,
          })),
        },
      },
      include: { items: true, vendor: true },
    });

    if (body.mrId) {
      await this.prisma.raw.materialRequisition.updateMany({
        where: { id: body.mrId, companyId: req.user!.companyId },
        data: { status: 'PO_CREATED' },
      });
    }

    for (const item of body.items) {
      await this.prisma.raw.materialMaster.updateMany({
        where: { id: item.materialId, companyId: req.user!.companyId },
        data: { lastPurchaseRate: item.unitRate },
      });
    }

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'PO_CREATED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
    });

    if (vendor.email) {
      await this.email.queueEmail({
        companyId: req.user!.companyId,
        toEmail: vendor.email,
        subject: `Purchase Order ${poNumber}`,
        bodyHtml: `<p>Purchase Order ${poNumber} for total amount ${totalAmount} has been issued.</p>`,
      });
    }

    return { success: true, data: po };
  }

  @Post('pos/:poId/revise')
  @RequirePermissions('procurement:po:approve')
  async revisePo(
    @Req() req: AuthenticatedRequest,
    @Param('poId') poId: string,
    @Body() body: { revisionReason: string; termsAndConditions?: string },
  ) {
    const existing = await this.prisma.raw.purchaseOrder.findFirst({
      where: { id: poId, companyId: req.user!.companyId },
      include: { items: true },
    });
    if (!existing) throw new NotFoundException('PO not found');

    const revised = await this.prisma.raw.purchaseOrder.create({
      data: {
        companyId: existing.companyId,
        projectId: existing.projectId,
        vendorId: existing.vendorId,
        mrId: existing.mrId,
        rfqId: existing.rfqId,
        poNumber: existing.poNumber,
        revisionNumber: existing.revisionNumber + 1,
        status: 'APPROVED',
        termsAndConditions: body.termsAndConditions ?? existing.termsAndConditions,
        expectedDeliveryDate: existing.expectedDeliveryDate,
        gstTotal: existing.gstTotal,
        totalAmount: existing.totalAmount,
        revisionReason: body.revisionReason,
        approvedById: req.user!.sub,
        approvedAt: new Date(),
        items: {
          create: existing.items.map((i) => ({
            materialId: i.materialId,
            orderedQty: i.orderedQty,
            unitRate: i.unitRate,
            taxPercent: i.taxPercent,
          })),
        },
      },
      include: { items: true },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'PO_REVISED',
      entityType: 'PurchaseOrder',
      entityId: revised.id,
      diffJson: { revisionNumber: revised.revisionNumber, reason: body.revisionReason },
    });

    return { success: true, data: revised };
  }

  @Post('pos/:poId/cancel')
  @RequirePermissions('procurement:po:approve')
  async cancelPo(
    @Req() req: AuthenticatedRequest,
    @Param('poId') poId: string,
    @Body() body: { reason: string },
  ) {
    const po = await this.prisma.raw.purchaseOrder.findFirst({
      where: { id: poId, companyId: req.user!.companyId },
    });
    if (!po) throw new NotFoundException('PO not found');
    if (po.status === 'RECEIVED') {
      throw new BadRequestException('Cannot cancel a fully received PO.');
    }

    const updated = await this.prisma.raw.purchaseOrder.update({
      where: { id: po.id },
      data: { status: 'CANCELLED', cancelledReason: body.reason },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'PO_CANCELLED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      diffJson: { reason: body.reason },
    });

    return { success: true, data: updated };
  }

  // =========================================================================
  // 6. GRN AND INSPECTION GATE (Idempotent, Quarantine, Supplier Returns)
  // =========================================================================

  @Get('grns')
  async listGrns(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.goodsReceiptNote.findMany({
      where: { companyId: req.user!.companyId },
      include: { po: { select: { poNumber: true, vendorId: true } }, items: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('grns/presign-photo')
  async presignInspectionPhoto(
    @Req() req: AuthenticatedRequest,
    @Body() body: { grnId: string; fileName: string },
  ) {
    const meta = this.storage.createPresignedUploadMeta({
      companyId: req.user!.companyId,
      entityType: 'GrnInspectionPhoto',
      entityId: body.grnId,
      fileName: body.fileName,
    });
    return { success: true, data: meta };
  }

  @Post('grns')
  async createGrnDraft(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      poId: string;
      storeId: string;
      receivedDate: string;
      idempotencyKey?: string;
      supplierInvoiceNo?: string;
      remarks?: string;
      inspectionPhotosJson?: unknown[];
      items: {
        poItemId: string;
        materialId: string;
        receivedQty: number;
        damagedQty?: number;
        shortageQty?: number;
        excessQty?: number;
        batchNo?: string;
        expiryDate?: string;
      }[];
    },
  ) {
    if (body.idempotencyKey) {
      const existing = await this.prisma.raw.goodsReceiptNote.findFirst({
        where: { companyId: req.user!.companyId, idempotencyKey: body.idempotencyKey },
        include: { items: true },
      });
      if (existing) return { success: true, data: existing };
    }

    const grnNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'GRN');
    const grn = await this.prisma.raw.goodsReceiptNote.create({
      data: {
        companyId: req.user!.companyId,
        poId: body.poId,
        storeId: body.storeId,
        grnNumber,
        receivedDate: new Date(body.receivedDate),
        idempotencyKey: body.idempotencyKey,
        supplierInvoiceNo: body.supplierInvoiceNo,
        remarks: body.remarks,
        inspectionPhotosJson: (body.inspectionPhotosJson ?? []) as any,
        inspectionStatus: 'PENDING_INSPECTION',
        status: 'DRAFT_RECEIPT',
        items: {
          create: body.items.map((i) => ({
            poItemId: i.poItemId,
            materialId: i.materialId,
            receivedQty: i.receivedQty,
            damagedQty: i.damagedQty ?? 0,
            shortageQty: i.shortageQty ?? 0,
            excessQty: i.excessQty ?? 0,
            batchNo: i.batchNo,
            expiryDate: i.expiryDate ? new Date(i.expiryDate) : undefined,
          })),
        },
      },
      include: { items: true },
    });
    return { success: true, data: grn };
  }

  @Post('grns/:grnId/inspect-and-post')
  @RequirePermissions('procurement:*:approve')
  async inspectAndPostGrn(
    @Req() req: AuthenticatedRequest,
    @Param('grnId') grnId: string,
    @Body()
    body: {
      inspectionStatus: 'PASSED' | 'PARTIAL_PASS' | 'REJECTED' | 'QUARANTINED';
      acceptedItems: {
        grnItemId: string;
        acceptedQty: number;
        rejectedQty: number;
        damagedQty?: number;
        quarantinedQty?: number;
        inspectionNotes?: string;
      }[];
    },
  ) {
    const grn = await this.prisma.raw.goodsReceiptNote.findFirst({
      where: { id: grnId, companyId: req.user!.companyId },
      include: { items: true, po: { include: { items: true } } },
    });
    if (!grn) throw new NotFoundException('GRN not found');

    // Idempotent guard: already posted GRNs return safely without double-incrementing stock
    if (grn.status === 'INSPECTED_POSTED') {
      return { success: true, data: { grnId: grn.id, status: grn.status, idempotentReplay: true } };
    }

    // Handle REJECTED / QUARANTINED without posting to available stock (mandatory gate)
    if (body.inspectionStatus === 'REJECTED' || body.inspectionStatus === 'QUARANTINED') {
      await this.prisma.raw.$transaction(async (tx) => {
        for (const item of body.acceptedItems) {
          await tx.grnItem.update({
            where: { id: item.grnItemId },
            data: {
              acceptedQty: 0,
              rejectedQty: item.rejectedQty,
              damagedQty: item.damagedQty ?? 0,
              quarantinedQty: item.quarantinedQty ?? 0,
              inspectionNotes: item.inspectionNotes,
            },
          });
        }
        await tx.goodsReceiptNote.update({
          where: { id: grn.id },
          data: {
            inspectionStatus: body.inspectionStatus,
            inspectedById: req.user!.sub,
            inspectedAt: new Date(),
            status: body.inspectionStatus,
          },
        });
      });

      await this.audit.log({
        companyId: req.user!.companyId,
        actorId: req.user!.sub,
        action: `GRN_${body.inspectionStatus}`,
        entityType: 'GoodsReceiptNote',
        entityId: grn.id,
      });

      return { success: true, data: { grnId: grn.id, status: body.inspectionStatus } };
    }

    const totalAccepted = body.acceptedItems.reduce((acc, i) => acc + i.acceptedQty, 0);
    this.policy.assertGrnCanPostToStock(body.inspectionStatus, totalAccepted);

    await this.prisma.raw.$transaction(async (tx) => {
      for (const acc of body.acceptedItems) {
        const grnItem = grn.items.find((i) => i.id === acc.grnItemId);
        if (!grnItem) continue;

        await tx.grnItem.update({
          where: { id: grnItem.id },
          data: {
            acceptedQty: acc.acceptedQty,
            rejectedQty: acc.rejectedQty,
            damagedQty: acc.damagedQty ?? 0,
            quarantinedQty: acc.quarantinedQty ?? 0,
            inspectionNotes: acc.inspectionNotes,
          },
        });

        if (acc.acceptedQty <= 0) continue;

        const poItem = grn.po.items.find((p) => p.id === grnItem.poItemId);
        const unitCost = poItem ? Number(poItem.unitRate) : 0;

        await tx.purchaseOrderItem.update({
          where: { id: grnItem.poItemId },
          data: { receivedQty: { increment: acc.acceptedQty } },
        });

        const existingBalance = await tx.stockBalance.findUnique({
          where: { storeId_materialId: { storeId: grn.storeId, materialId: grnItem.materialId } },
        });

        if (existingBalance) {
          const nextAvgCost = this.policy.computeWeightedAverageCost(
            Number(existingBalance.currentQty),
            Number(existingBalance.averageUnitCost),
            acc.acceptedQty,
            unitCost,
          );
          const updated = await tx.stockBalance.updateMany({
            where: { id: existingBalance.id, version: existingBalance.version },
            data: {
              currentQty: { increment: acc.acceptedQty },
              averageUnitCost: nextAvgCost,
              version: { increment: 1 },
            },
          });
          if (updated.count === 0) {
            throw new ConflictException('Concurrent stock update detected during GRN posting. Please retry.');
          }
        } else {
          await tx.stockBalance.create({
            data: {
              companyId: req.user!.companyId,
              storeId: grn.storeId,
              materialId: grnItem.materialId,
              currentQty: acc.acceptedQty,
              averageUnitCost: unitCost,
              version: 1,
            },
          });
        }

        await tx.stockLedgerEntry.create({
          data: {
            companyId: req.user!.companyId,
            storeId: grn.storeId,
            materialId: grnItem.materialId,
            movementType: 'GRN_RECEIPT',
            qtyDelta: acc.acceptedQty,
            unitCost,
            totalValue: Number((acc.acceptedQty * unitCost).toFixed(2)),
            referenceType: 'GoodsReceiptNote',
            referenceId: grn.id,
            batchNo: grnItem.batchNo,
            expiryDate: grnItem.expiryDate,
            approvedById: req.user!.sub,
            createdById: req.user!.sub,
          },
        });
      }

      // Refresh PO status based on ordered vs received quantities
      const refreshedPoItems = await tx.purchaseOrderItem.findMany({ where: { poId: grn.poId } });
      const allReceived = refreshedPoItems.every((i) => Number(i.receivedQty) >= Number(i.orderedQty));
      await tx.purchaseOrder.update({
        where: { id: grn.poId },
        data: { status: allReceived ? 'RECEIVED' : 'PARTIAL_RECEIVED' },
      });

      await tx.goodsReceiptNote.update({
        where: { id: grn.id },
        data: {
          inspectionStatus: body.inspectionStatus,
          inspectedById: req.user!.sub,
          inspectedAt: new Date(),
          status: 'INSPECTED_POSTED',
        },
      });
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'GRN_INSPECTED_AND_POSTED',
      entityType: 'GoodsReceiptNote',
      entityId: grn.id,
    });

    return { success: true, data: { grnId: grn.id, status: 'INSPECTED_POSTED' } };
  }

  @Post('grns/:grnId/supplier-return')
  @RequirePermissions('procurement:inspection:approve')
  async initiateSupplierReturn(
    @Req() req: AuthenticatedRequest,
    @Param('grnId') grnId: string,
    @Body() body: { status: 'RETURN_INITIATED' | 'RETURNED'; remarks?: string },
  ) {
    const grn = await this.prisma.raw.goodsReceiptNote.findFirst({
      where: { id: grnId, companyId: req.user!.companyId },
    });
    if (!grn) throw new NotFoundException('GRN not found');

    const updated = await this.prisma.raw.goodsReceiptNote.update({
      where: { id: grn.id },
      data: {
        supplierReturnStatus: body.status,
        remarks: body.remarks ?? grn.remarks,
      },
    });
    return { success: true, data: updated };
  }

  // =========================================================================
  // 7. INVENTORY, STOCK LEDGER, TRANSFERS, REVERSALS & RECONCILIATION
  // =========================================================================

  @Get('stock/balances')
  async listStockBalances(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.stockBalance.findMany({
      where: { companyId: req.user!.companyId },
      include: {
        store: { select: { name: true, code: true } },
        material: { select: { name: true, code: true, unit: true, minStockLevel: true, reorderLevel: true } },
      },
    });
    return { success: true, data };
  }

  @Get('stock/ledger')
  async listStockLedger(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.stockLedgerEntry.findMany({
      where: { companyId: req.user!.companyId },
      include: { store: { select: { name: true } }, material: { select: { name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { success: true, data };
  }

  @Get('stock/availability')
  async checkAvailability(
    @Req() req: AuthenticatedRequest,
    @Query('materialId') materialId: string,
    @Query('storeId') storeId?: string,
  ) {
    const balances = await this.prisma.raw.stockBalance.findMany({
      where: {
        companyId: req.user!.companyId,
        materialId,
        ...(storeId ? { storeId } : {}),
      },
    });
    const currentQty = balances.reduce((acc, b) => acc + Number(b.currentQty), 0);
    const reservedQty = balances.reduce((acc, b) => acc + Number(b.reservedQty), 0);
    const availableQty = this.policy.computeAvailableStock(currentQty, reservedQty);

    return { success: true, data: { materialId, currentQty, reservedQty, availableQty } };
  }

  @Post('stock/movement')
  async recordStockMovement(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      storeId: string;
      materialId: string;
      departmentId?: string;
      movementType: 'ISSUE' | 'RETURN' | 'CONSUMPTION' | 'WASTAGE' | 'ADJUSTMENT';
      qty: number;
      referenceType: string;
      referenceId: string;
      batchNo?: string;
      serialNo?: string;
      remarks?: string;
    },
  ) {
    if (body.qty <= 0) throw new BadRequestException('Quantity must be positive');

    const isCredit = body.movementType === 'RETURN';
    const qtyDelta = isCredit ? body.qty : -body.qty;

    const entry = await this.prisma.raw.$transaction(async (tx) => {
      const balance = await tx.stockBalance.findUnique({
        where: { storeId_materialId: { storeId: body.storeId, materialId: body.materialId } },
      });
      if (!balance) throw new NotFoundException('Stock balance not found in warehouse.');

      if (!isCredit && Number(balance.currentQty) < body.qty) {
        throw new BadRequestException(
          `Insufficient stock (${Number(balance.currentQty)}) for ${body.movementType} of ${body.qty}.`,
        );
      }

      const updated = await tx.stockBalance.updateMany({
        where: { id: balance.id, version: balance.version },
        data: { currentQty: { increment: qtyDelta }, version: { increment: 1 } },
      });
      if (updated.count === 0) {
        throw new ConflictException('Concurrent stock update detected. Please retry.');
      }

      const unitCost = Number(balance.averageUnitCost);
      return tx.stockLedgerEntry.create({
        data: {
          companyId: req.user!.companyId,
          storeId: body.storeId,
          materialId: body.materialId,
          departmentId: body.departmentId,
          movementType: body.movementType,
          qtyDelta,
          unitCost,
          totalValue: Number((Math.abs(qtyDelta) * unitCost).toFixed(2)),
          referenceType: body.referenceType,
          referenceId: body.referenceId,
          batchNo: body.batchNo,
          serialNo: body.serialNo,
          remarks: body.remarks,
          createdById: req.user!.sub,
        },
      });
    });

    return { success: true, data: entry };
  }

  @Post('stock/transfer')
  @RequirePermissions('inventory:stock:manage')
  async transferStock(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      fromStoreId: string;
      toStoreId: string;
      materialId: string;
      qty: number;
      remarks?: string;
    },
  ) {
    if (body.qty <= 0) throw new BadRequestException('Transfer quantity must be positive.');
    if (body.fromStoreId === body.toStoreId) throw new BadRequestException('Source and destination stores must differ.');

    const result = await this.prisma.raw.$transaction(async (tx) => {
      const fromBal = await tx.stockBalance.findUnique({
        where: { storeId_materialId: { storeId: body.fromStoreId, materialId: body.materialId } },
      });
      if (!fromBal || Number(fromBal.currentQty) < body.qty) {
        throw new BadRequestException('Insufficient source warehouse stock for transfer.');
      }

      const dec = await tx.stockBalance.updateMany({
        where: { id: fromBal.id, version: fromBal.version },
        data: { currentQty: { decrement: body.qty }, version: { increment: 1 } },
      });
      if (dec.count === 0) throw new ConflictException('Concurrent source stock update detected.');

      const unitCost = Number(fromBal.averageUnitCost);
      const toBal = await tx.stockBalance.findUnique({
        where: { storeId_materialId: { storeId: body.toStoreId, materialId: body.materialId } },
      });
      if (toBal) {
        const nextAvg = this.policy.computeWeightedAverageCost(
          Number(toBal.currentQty),
          Number(toBal.averageUnitCost),
          body.qty,
          unitCost,
        );
        const inc = await tx.stockBalance.updateMany({
          where: { id: toBal.id, version: toBal.version },
          data: { currentQty: { increment: body.qty }, averageUnitCost: nextAvg, version: { increment: 1 } },
        });
        if (inc.count === 0) throw new ConflictException('Concurrent destination stock update detected.');
      } else {
        await tx.stockBalance.create({
          data: {
            companyId: req.user!.companyId,
            storeId: body.toStoreId,
            materialId: body.materialId,
            currentQty: body.qty,
            averageUnitCost: unitCost,
            version: 1,
          },
        });
      }

      const refId = `TRF-${Date.now()}`;
      const outEntry = await tx.stockLedgerEntry.create({
        data: {
          companyId: req.user!.companyId,
          storeId: body.fromStoreId,
          materialId: body.materialId,
          movementType: 'TRANSFER_OUT',
          qtyDelta: -body.qty,
          unitCost,
          totalValue: Number((body.qty * unitCost).toFixed(2)),
          referenceType: 'WarehouseTransfer',
          referenceId: refId,
          remarks: body.remarks,
          createdById: req.user!.sub,
        },
      });
      const inEntry = await tx.stockLedgerEntry.create({
        data: {
          companyId: req.user!.companyId,
          storeId: body.toStoreId,
          materialId: body.materialId,
          movementType: 'TRANSFER_IN',
          qtyDelta: body.qty,
          unitCost,
          totalValue: Number((body.qty * unitCost).toFixed(2)),
          referenceType: 'WarehouseTransfer',
          referenceId: refId,
          remarks: body.remarks,
          createdById: req.user!.sub,
        },
      });
      return { outEntry, inEntry };
    });

    return { success: true, data: result };
  }

  @Post('stock/reverse/:entryId')
  @RequirePermissions('inventory:stock:adjust')
  async reverseStockLedgerEntry(
    @Req() req: AuthenticatedRequest,
    @Param('entryId') entryId: string,
    @Body() body: { remarks: string },
  ) {
    const original = await this.prisma.raw.stockLedgerEntry.findFirst({
      where: { id: entryId, companyId: req.user!.companyId },
    });
    if (!original) throw new NotFoundException('Stock ledger entry not found');
    if (original.isReversal) throw new BadRequestException('Cannot reverse a reversal entry.');

    const existingReversal = await this.prisma.raw.stockLedgerEntry.findFirst({
      where: { companyId: req.user!.companyId, reversedEntryId: original.id },
    });
    if (existingReversal) throw new BadRequestException('This ledger entry has already been reversed.');

    const reversalDelta = -Number(original.qtyDelta);

    const reversal = await this.prisma.raw.$transaction(async (tx) => {
      const bal = await tx.stockBalance.findUnique({
        where: { storeId_materialId: { storeId: original.storeId, materialId: original.materialId } },
      });
      if (bal) {
        const updated = await tx.stockBalance.updateMany({
          where: { id: bal.id, version: bal.version },
          data: { currentQty: { increment: reversalDelta }, version: { increment: 1 } },
        });
        if (updated.count === 0) throw new ConflictException('Concurrent stock update during reversal.');
      }

      return tx.stockLedgerEntry.create({
        data: {
          companyId: req.user!.companyId,
          storeId: original.storeId,
          materialId: original.materialId,
          departmentId: original.departmentId,
          movementType: 'REVERSAL',
          qtyDelta: reversalDelta,
          unitCost: original.unitCost,
          totalValue: original.totalValue,
          referenceType: 'StockLedgerReversal',
          referenceId: original.id,
          isReversal: true,
          reversedEntryId: original.id,
          remarks: body.remarks,
          approvedById: req.user!.sub,
          createdById: req.user!.sub,
        },
      });
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'STOCK_LEDGER_REVERSAL',
      entityType: 'StockLedgerEntry',
      entityId: reversal.id,
      diffJson: { reversedEntryId: original.id, remarks: body.remarks },
    });

    return { success: true, data: reversal };
  }

  @Get('reconciliation')
  @RequirePermissions('procurement:reports:view')
  async getProcurementReconciliation(@Req() req: AuthenticatedRequest) {
    const [pos, grns, ledger, matches] = await Promise.all([
      this.prisma.raw.purchaseOrder.findMany({
        where: { companyId: req.user!.companyId, status: { not: 'CANCELLED' } },
        include: { items: true },
      }),
      this.prisma.raw.goodsReceiptNote.findMany({
        where: { companyId: req.user!.companyId },
        include: { items: true },
      }),
      this.prisma.raw.stockLedgerEntry.findMany({ where: { companyId: req.user!.companyId } }),
      this.prisma.raw.supplierInvoiceMatch.findMany({ where: { companyId: req.user!.companyId } }),
    ]);

    const orderedQty = pos.reduce((s, p) => s + p.items.reduce((is, i) => is + Number(i.orderedQty), 0), 0);
    const poTotalValue = pos.reduce((s, p) => s + Number(p.totalAmount), 0);
    const grnAcceptedQty = grns.reduce(
      (s, g) => s + g.items.reduce((is, i) => is + Number(i.acceptedQty), 0),
      0,
    );
    const ledgerInwardQty = ledger
      .filter((l) => l.movementType === 'GRN_RECEIPT')
      .reduce((s, l) => s + Number(l.qtyDelta), 0);
    const matchedInvoiceValue = matches.reduce((s, m) => s + Number(m.invoiceAmount), 0);

    return {
      success: true,
      data: {
        orderedQty: Number(orderedQty.toFixed(4)),
        grnAcceptedQty: Number(grnAcceptedQty.toFixed(4)),
        ledgerInwardQty: Number(ledgerInwardQty.toFixed(4)),
        grnToLedgerVariance: Number((grnAcceptedQty - ledgerInwardQty).toFixed(4)),
        poTotalValue: Number(poTotalValue.toFixed(2)),
        matchedInvoiceValue: Number(matchedInvoiceValue.toFixed(2)),
        totalPoCount: pos.length,
        totalGrnCount: grns.length,
        totalInvoiceMatchCount: matches.length,
      },
    };
  }

  // =========================================================================
  // 8. SUPPLIER INVOICE MATCHING (3-Way Match, OCR, Duplicate Prevention, Finance)
  // =========================================================================

  @Get('supplier-invoices')
  async listSupplierInvoices(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.supplierInvoiceMatch.findMany({
      where: { companyId: req.user!.companyId },
      include: {
        vendor: { select: { name: true, gstin: true } },
        po: { select: { poNumber: true, totalAmount: true } },
        grn: { select: { grnNumber: true, inspectionStatus: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('supplier-invoices')
  @RequirePermissions('procurement:invoice:verify')
  async registerAndMatchSupplierInvoice(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      vendorId: string;
      poId: string;
      grnId?: string;
      supplierInvoiceNo: string;
      invoiceDate: string;
      invoiceAmount: number;
      gstAmount: number;
      invoiceQty?: number;
      ocrPayloadJson?: Record<string, unknown>;
    },
  ) {
    const [vendor, po, duplicateCount] = await Promise.all([
      this.prisma.raw.vendor.findFirst({ where: { id: body.vendorId, companyId: req.user!.companyId } }),
      this.prisma.raw.purchaseOrder.findFirst({
        where: { id: body.poId, companyId: req.user!.companyId },
        include: { items: true },
      }),
      this.prisma.raw.supplierInvoiceMatch.count({
        where: {
          companyId: req.user!.companyId,
          vendorId: body.vendorId,
          supplierInvoiceNo: body.supplierInvoiceNo,
        },
      }),
    ]);

    if (!vendor) throw new NotFoundException('Vendor not found');
    if (!po) throw new NotFoundException('Purchase Order not found');
    if (duplicateCount > 0) {
      throw new ConflictException(
        `Duplicate supplier invoice "${body.supplierInvoiceNo}" already registered for this vendor.`,
      );
    }

    let grnAcceptedQty = 0;
    let grnAcceptedAmount = 0;
    if (body.grnId) {
      const grn = await this.prisma.raw.goodsReceiptNote.findFirst({
        where: { id: body.grnId, companyId: req.user!.companyId },
        include: { items: true },
      });
      if (!grn) throw new NotFoundException('GRN not found');
      for (const gi of grn.items) {
        const poItem = po.items.find((p) => p.id === gi.poItemId);
        const rate = poItem ? Number(poItem.unitRate) : 0;
        const taxPct = poItem ? Number(poItem.taxPercent) : 18;
        const accQty = Number(gi.acceptedQty);
        grnAcceptedQty += accQty;
        grnAcceptedAmount += accQty * rate * (1 + taxPct / 100);
      }
    } else {
      grnAcceptedQty = po.items.reduce((s, i) => s + Number(i.receivedQty), 0);
      grnAcceptedAmount = Number(po.totalAmount);
    }

    const poOrderedQty = po.items.reduce((s, i) => s + Number(i.orderedQty), 0);
    const anomaly = this.policy.detectVendorAndInvoiceAnomalies({
      vendorSuspensionStatus: vendor.suspensionStatus,
      vendorKycStatus: vendor.kycStatus,
      duplicateInvoiceCount: duplicateCount,
      invoiceAmount: body.invoiceAmount,
      poTotalAmount: Number(po.totalAmount),
    });

    const threeWay = this.policy.evaluateThreeWayMatch({
      poTotalAmount: Number(po.totalAmount),
      poGstAmount: Number(po.gstTotal),
      poOrderedQty,
      grnAcceptedQty,
      grnAcceptedAmount: Number(grnAcceptedAmount.toFixed(2)),
      invoiceAmount: body.invoiceAmount,
      invoiceGstAmount: body.gstAmount,
      invoiceQty: body.invoiceQty,
    });

    const matchRecord = await this.prisma.raw.supplierInvoiceMatch.create({
      data: {
        companyId: req.user!.companyId,
        vendorId: vendor.id,
        poId: po.id,
        grnId: body.grnId,
        supplierInvoiceNo: body.supplierInvoiceNo,
        invoiceDate: new Date(body.invoiceDate),
        invoiceAmount: body.invoiceAmount,
        gstAmount: body.gstAmount,
        poAmount: Number(po.totalAmount),
        grnAcceptedAmount: Number(grnAcceptedAmount.toFixed(2)),
        matchStatus: anomaly.blocked ? 'DUPLICATE_BLOCKED' : threeWay.matchStatus,
        discrepancyNotes: [...anomaly.flags, threeWay.discrepancyNotes].filter(Boolean).join(' | '),
        ocrPayloadJson: body.ocrPayloadJson as any,
      },
    });

    if (body.grnId && threeWay.matchStatus === 'MATCHED') {
      await this.prisma.raw.goodsReceiptNote.update({
        where: { id: body.grnId },
        data: { invoiceMatched: true, supplierInvoiceNo: body.supplierInvoiceNo },
      });
    }

    return { success: true, data: { matchRecord, threeWay, anomaly } };
  }

  @Post('supplier-invoices/:matchId/authorize-payment')
  @RequirePermissions('procurement:payment:authorize')
  async authorizeSupplierPayment(@Req() req: AuthenticatedRequest, @Param('matchId') matchId: string) {
    const match = await this.prisma.raw.supplierInvoiceMatch.findFirst({
      where: { id: matchId, companyId: req.user!.companyId },
      include: { po: true, vendor: true },
    });
    if (!match) throw new NotFoundException('Supplier invoice match record not found');
    if (match.matchStatus === 'DUPLICATE_BLOCKED') {
      throw new BadRequestException('Blocked duplicate/anomalous invoice cannot be authorized for payment.');
    }
    if (match.financeInvoiceId) {
      return { success: true, data: match };
    }

    const subtotal = Number((Number(match.invoiceAmount) - Number(match.gstAmount)).toFixed(2));
    const gstSplit = this.accounting.calculateGstSplit({
      taxableValue: subtotal,
      gstRatePercent: subtotal > 0 ? Number(((Number(match.gstAmount) / subtotal) * 100).toFixed(2)) : 18,
      companyStateCode: 'KA',
      placeOfSupplyState: 'KA',
    });

    const financeInvoiceNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'VINV');
    const updated = await this.prisma.raw.$transaction(async (tx) => {
      const finInv = await tx.invoice.create({
        data: {
          companyId: req.user!.companyId,
          projectId: match.po.projectId,
          vendorId: match.vendorId,
          invoiceNumber: financeInvoiceNumber,
          invoiceType: 'SUPPLIER_BILL',
          invoiceDate: match.invoiceDate,
          placeOfSupplyState: 'KA',
          companyStateCode: 'KA',
          isInterState: false,
          subtotalAmount: subtotal,
          cgstAmount: gstSplit.cgstAmount,
          sgstAmount: gstSplit.sgstAmount,
          igstAmount: gstSplit.igstAmount,
          totalAmount: match.invoiceAmount,
          taxSnapshotJson: { supplierInvoiceNo: match.supplierInvoiceNo, poNumber: match.po.poNumber },
          status: 'APPROVED',
        },
      });

      return tx.supplierInvoiceMatch.update({
        where: { id: match.id },
        data: {
          matchStatus: 'APPROVED_FOR_PAYMENT',
          financeInvoiceId: finInv.id,
          approvedById: req.user!.sub,
          approvedAt: new Date(),
        },
      });
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'SUPPLIER_PAYMENT_AUTHORIZED',
      entityType: 'SupplierInvoiceMatch',
      entityId: match.id,
      diffJson: { financeInvoiceId: updated.financeInvoiceId },
    });

    return { success: true, data: updated };
  }

  // =========================================================================
  // 9. PROCUREMENT & INVENTORY AI AGENTS (8 Governed Agents)
  // =========================================================================

  @Post('ai/run')
  async runProcurementAi(
    @Req() req: AuthenticatedRequest,
    @Body() body: { agent: ProcurementAiAgentCode; contextId?: string; payload?: Record<string, unknown> },
  ) {
    const data = await this.procurementAi.runAgent({
      companyId: req.user!.companyId,
      userId: req.user!.sub,
      userRoles: req.user!.roles,
      userPermissions: req.user!.permissions ?? [],
      agent: body.agent,
      contextId: body.contextId,
      payload: body.payload,
    });
    return { success: true, data };
  }
}
