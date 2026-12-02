import { ForbiddenException, Injectable } from '@nestjs/common';
import { PROCUREMENT_AI_AGENTS, PROCUREMENT_PERMISSION_KEYS } from '@erp/shared-types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AiGovernanceService } from '../ai/ai-governance.service';
import { InventoryPolicyService } from './inventory-policy.service';

export type ProcurementAiAgentCode = (typeof PROCUREMENT_AI_AGENTS)[number]['code'];

export interface RunProcurementAiInput {
  companyId: string;
  userId: string;
  userRoles: string[];
  userPermissions: string[];
  agent: ProcurementAiAgentCode;
  contextId?: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class ProcurementAiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: InventoryPolicyService,
    private readonly aiGovernance: AiGovernanceService,
  ) {}

  private assertPermission(roles: string[], perms: string[], required: string) {
    const isAdmin = roles.includes('SUPER_ADMIN') || roles.includes('COMPANY_ADMIN');
    if (isAdmin) return;
    if (perms.includes(required) || perms.includes('procurement:*:view') || perms.includes('procurement:*:approve')) {
      return;
    }
    throw new ForbiddenException(`AI agent requires permission: ${required}`);
  }

  async runAgent(input: RunProcurementAiInput) {
    if (!PROCUREMENT_AI_AGENTS.some((a) => a.code === input.agent)) {
      throw new ForbiddenException(`Unsupported procurement AI agent: ${input.agent}`);
    }

    const governance = this.aiGovernance.evaluateActionGovernance(input.agent, false);

    switch (input.agent) {
      case 'PROCUREMENT_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, 'procurement:requisition:create');
        const pendingMrs = await this.prisma.raw.materialRequisition.findMany({
          where: { companyId: input.companyId, status: { in: ['DRAFT', 'AVAILABILITY_CHECKED'] } },
          include: { material: true },
          take: 15,
          orderBy: { createdAt: 'desc' },
        });
        const recommendations = await Promise.all(
          pendingMrs.map(async (mr) => {
            const balances = await this.prisma.raw.stockBalance.findMany({
              where: { companyId: input.companyId, materialId: mr.materialId },
            });
            const availableQty = balances.reduce(
              (acc, b) => acc + this.policy.computeAvailableStock(Number(b.currentQty), Number(b.reservedQty)),
              0,
            );
            const action = availableQty >= Number(mr.quantity) ? 'STORE_ISSUE' : 'RAISE_RFQ_OR_PO';
            return {
              mrId: mr.id,
              mrNumber: mr.mrNumber,
              material: mr.material.name,
              requestedQty: Number(mr.quantity),
              availableQty,
              isEmergency: mr.isEmergency,
              recommendedAction: action,
            };
          }),
        );
        return {
          agent: input.agent,
          governance,
          summary: `Analyzed ${recommendations.length} open material requisitions against live warehouse stock.`,
          recommendations,
        };
      }

      case 'VENDOR_INTEL_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.VENDOR_MANAGE);
        const vendors = await this.prisma.raw.vendor.findMany({
          where: { companyId: input.companyId },
          include: { purchaseOrders: true, invoiceMatches: true },
          take: 25,
        });
        const now = Date.now();
        const insights = vendors.map((v) => {
          const docExpired = v.docExpiryDate ? v.docExpiryDate.getTime() < now : false;
          const totalSpend = v.purchaseOrders.reduce((s, po) => s + Number(po.totalAmount), 0);
          const mismatches = v.invoiceMatches.filter((m) => m.matchStatus.includes('MISMATCH')).length;
          return {
            vendorId: v.id,
            name: v.name,
            kycStatus: v.kycStatus,
            suspensionStatus: v.suspensionStatus,
            rating: Number(v.rating),
            performanceScore: v.performanceScore,
            totalSpend: Number(totalSpend.toFixed(2)),
            invoiceMismatches: mismatches,
            docExpired,
            riskFlag: v.suspensionStatus !== 'ACTIVE' || v.kycStatus !== 'VERIFIED' || docExpired || mismatches > 1,
          };
        });
        return {
          agent: input.agent,
          governance,
          summary: `Evaluated ${insights.length} vendors for KYC compliance, spend, and invoice accuracy.`,
          insights,
        };
      }

      case 'STOCK_FORECAST_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.INVENTORY_MANAGE);
        const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000);
        const [balances, outwardEntries] = await Promise.all([
          this.prisma.raw.stockBalance.findMany({
            where: { companyId: input.companyId },
            include: { material: true, store: true },
          }),
          this.prisma.raw.stockLedgerEntry.findMany({
            where: {
              companyId: input.companyId,
              createdAt: { gte: thirtyDaysAgo },
              movementType: { in: ['ISSUE', 'CONSUMPTION', 'WASTAGE'] },
            },
          }),
        ]);
        const burnByMaterial = new Map<string, number>();
        for (const e of outwardEntries) {
          burnByMaterial.set(e.materialId, (burnByMaterial.get(e.materialId) ?? 0) + Math.abs(Number(e.qtyDelta)));
        }
        const forecasts = balances.map((b) => {
          const monthlyBurn = burnByMaterial.get(b.materialId) ?? 0;
          const dailyBurn = monthlyBurn / 30;
          const available = this.policy.computeAvailableStock(Number(b.currentQty), Number(b.reservedQty));
          const daysOfCover = dailyBurn > 0 ? Math.round(available / dailyBurn) : null;
          return {
            store: b.store.name,
            materialId: b.materialId,
            material: b.material.name,
            availableQty: available,
            thirtyDayConsumption: Number(monthlyBurn.toFixed(2)),
            dailyBurnRate: Number(dailyBurn.toFixed(2)),
            estimatedDaysOfCover: daysOfCover,
          };
        });
        return {
          agent: input.agent,
          governance,
          summary: `Forecasted days-of-cover across ${forecasts.length} warehouse stock items using 30-day ledger burn rate.`,
          forecasts,
        };
      }

      case 'REORDER_REC_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.REQUISITION_CREATE);
        const materials = await this.prisma.raw.materialMaster.findMany({
          where: { companyId: input.companyId, isActive: true },
          include: { stock: true },
        });
        const alerts = materials
          .map((m) => {
            const currentQty = m.stock.reduce((s, b) => s + Number(b.currentQty), 0);
            const reservedQty = m.stock.reduce((s, b) => s + Number(b.reservedQty), 0);
            const evalRes = this.policy.evaluateReorderStatus(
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
              lastPurchaseRate: Number(m.lastPurchaseRate),
              ...evalRes,
            };
          })
          .filter((a) => a.needsReorder);
        return {
          agent: input.agent,
          governance: { ...governance, requiresHumanApproval: true },
          summary: `Identified ${alerts.length} materials at or below reorder/min stock thresholds.`,
          alerts,
        };
      }

      case 'PRICE_COMPARE_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.RFQ_MANAGE);
        const rfq = input.contextId
          ? await this.prisma.raw.rfq.findFirst({
              where: { id: input.contextId, companyId: input.companyId },
              include: { quotations: { include: { vendor: true } } },
            })
          : await this.prisma.raw.rfq.findFirst({
              where: { companyId: input.companyId },
              include: { quotations: { include: { vendor: true } } },
              orderBy: { createdAt: 'desc' },
            });
        if (!rfq) {
          return { agent: input.agent, governance, summary: 'No RFQ found to compare.', comparisons: [] };
        }
        const qty = Number(input.payload?.quantity ?? 100);
        const comparisons = rfq.quotations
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
              deliveryDays: q.deliveryDays,
              paymentTerms: q.paymentTerms,
              ...scored,
            };
          })
          .sort((a, b) => a.landedCost - b.landedCost);
        return {
          agent: input.agent,
          governance,
          summary: `Compared ${comparisons.length} vendor quotations for ${rfq.rfqNumber}. Lowest landed cost: ${comparisons[0]?.vendorName ?? 'N/A'}.`,
          rfqNumber: rfq.rfqNumber,
          comparisons,
        };
      }

      case 'GRN_VERIFY_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.INSPECTION_APPROVE);
        const grns = await this.prisma.raw.goodsReceiptNote.findMany({
          where: { companyId: input.companyId },
          include: { items: true, po: true },
          orderBy: { createdAt: 'desc' },
          take: 15,
        });
        const checks = grns.map((g) => {
          const totalReceived = g.items.reduce((s, i) => s + Number(i.receivedQty), 0);
          const totalDamaged = g.items.reduce((s, i) => s + Number(i.damagedQty), 0);
          const totalShortage = g.items.reduce((s, i) => s + Number(i.shortageQty), 0);
          const totalQuarantined = g.items.reduce((s, i) => s + Number(i.quarantinedQty), 0);
          return {
            grnId: g.id,
            grnNumber: g.grnNumber,
            poNumber: g.po.poNumber,
            inspectionStatus: g.inspectionStatus,
            totalReceived,
            discrepancyTotal: totalDamaged + totalShortage + totalQuarantined,
            hasPhotos: Array.isArray(g.inspectionPhotosJson) && g.inspectionPhotosJson.length > 0,
            recommendation:
              totalDamaged + totalQuarantined > 0
                ? 'QUARANTINE_OR_PARTIAL_PASS_AND_RETURN'
                : g.inspectionStatus === 'PENDING_INSPECTION'
                  ? 'READY_FOR_INSPECTION_APPROVAL'
                  : 'VERIFIED',
          };
        });
        return {
          agent: input.agent,
          governance,
          summary: `Verified ${checks.length} GRNs for quantity discrepancies, damage, and inspection photo evidence.`,
          checks,
        };
      }

      case 'INVOICE_OCR_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, PROCUREMENT_PERMISSION_KEYS.INVOICE_VERIFY);
        const rawOcr = input.payload ?? {};
        const extracted = {
          supplierInvoiceNo: String(rawOcr.supplierInvoiceNo ?? 'OCR-INV-001'),
          invoiceAmount: Number(rawOcr.invoiceAmount ?? 0),
          gstAmount: Number(rawOcr.gstAmount ?? 0),
          invoiceDate: String(rawOcr.invoiceDate ?? new Date().toISOString().slice(0, 10)),
        };
        const pendingMatches = await this.prisma.raw.supplierInvoiceMatch.findMany({
          where: { companyId: input.companyId, matchStatus: { in: ['PENDING_MATCH', 'PRICE_MISMATCH', 'QTY_MISMATCH'] } },
          include: { vendor: true, po: true },
          take: 15,
        });
        return {
          agent: input.agent,
          governance: { ...governance, requiresHumanApproval: true },
          summary: `Parsed OCR payload and reviewed ${pendingMatches.length} supplier invoices awaiting 3-way match or discrepancy resolution.`,
          extracted,
          pendingMatches: pendingMatches.map((m) => ({
            id: m.id,
            supplierInvoiceNo: m.supplierInvoiceNo,
            vendor: m.vendor.name,
            poNumber: m.po.poNumber,
            matchStatus: m.matchStatus,
            discrepancyNotes: m.discrepancyNotes,
          })),
        };
      }

      case 'FRAUD_ANOMALY_AI': {
        this.assertPermission(input.userRoles, input.userPermissions, 'procurement:reports:view');
        const [vendors, matches, pos] = await Promise.all([
          this.prisma.raw.vendor.findMany({ where: { companyId: input.companyId } }),
          this.prisma.raw.supplierInvoiceMatch.findMany({ where: { companyId: input.companyId } }),
          this.prisma.raw.purchaseOrder.findMany({ where: { companyId: input.companyId } }),
        ]);
        const anomalies: { severity: string; entity: string; detail: string }[] = [];
        for (const v of vendors) {
          if (v.suspensionStatus !== 'ACTIVE') {
            const activePos = pos.filter((p) => p.vendorId === v.id && p.status !== 'CANCELLED');
            if (activePos.length > 0) {
              anomalies.push({
                severity: 'HIGH',
                entity: v.name,
                detail: `${v.suspensionStatus} vendor has ${activePos.length} non-cancelled PO(s).`,
              });
            }
          }
        }
        for (const m of matches) {
          if (m.matchStatus === 'PRICE_MISMATCH' || m.matchStatus === 'QTY_MISMATCH' || m.matchStatus === 'DUPLICATE_BLOCKED') {
            anomalies.push({
              severity: m.matchStatus === 'DUPLICATE_BLOCKED' ? 'HIGH' : 'MEDIUM',
              entity: m.supplierInvoiceNo,
              detail: m.discrepancyNotes || m.matchStatus,
            });
          }
        }
        return {
          agent: input.agent,
          governance,
          summary: `Anomaly scan detected ${anomalies.length} procurement/invoice risk signal(s).`,
          anomalies,
        };
      }
    }
  }
}
