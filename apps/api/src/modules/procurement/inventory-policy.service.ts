import { BadRequestException, Injectable } from '@nestjs/common';

export interface ReconciliationInput {
  boqRequirement: number;
  approvedMrQty: number;
  purchasedQty: number;
  receivedQty: number;
  issuedQty: number;
  consumedQty: number;
  returnedQty: number;
  wastageQty: number;
}

export interface ThreeWayMatchInput {
  poTotalAmount: number;
  poGstAmount: number;
  poOrderedQty: number;
  grnAcceptedQty: number;
  grnAcceptedAmount: number;
  invoiceAmount: number;
  invoiceGstAmount: number;
  invoiceQty?: number;
  tolerancePercent?: number;
}

export interface QuotationScoringInput {
  unitRate: number;
  taxPercent: number;
  discountAmount: number;
  deliveryCharge: number;
  deliveryDays: number;
  vendorRating: number;
  qty: number;
}

@Injectable()
export class InventoryPolicyService {
  /**
   * Available stock = currentQty - reservedQty (clamped at 0).
   */
  computeAvailableStock(currentQty: number, reservedQty: number): number {
    return Math.max(0, Number((currentQty - reservedQty).toFixed(4)));
  }

  /**
   * Mandatory invariant: no goods may enter available inventory until
   * applicable inspection and acceptance workflow completes (PASSED or PARTIAL_PASS).
   */
  assertGrnCanPostToStock(inspectionStatus: string, acceptedQtyTotal: number) {
    if (inspectionStatus !== 'PASSED' && inspectionStatus !== 'PARTIAL_PASS') {
      throw new BadRequestException(
        `GRN inspection status "${inspectionStatus}" cannot be posted to available stock. Only PASSED or PARTIAL_PASS may enter inventory.`,
      );
    }
    if (acceptedQtyTotal <= 0) {
      throw new BadRequestException('Accepted quantity must be greater than zero to post stock.');
    }
  }

  /**
   * Full Material Reconciliation from BOQ -> MR -> PO -> GRN -> Issue -> Site Consumption -> Return -> Wastage.
   */
  computeReconciliation(input: ReconciliationInput) {
    const pendingDelivery = Number((input.purchasedQty - input.receivedQty).toFixed(4));
    const unaccountedVariance = Number(
      (input.issuedQty - (input.consumedQty + input.returnedQty + input.wastageQty)).toFixed(4),
    );
    const boqVariance = Number((input.approvedMrQty - input.boqRequirement).toFixed(4));

    return {
      ...input,
      pendingDelivery,
      accountedOnSite: Number((input.consumedQty + input.returnedQty + input.wastageQty).toFixed(4)),
      unaccountedVariance,
      boqVariance,
    };
  }

  /**
   * Weighted-average inventory valuation after an inward receipt.
   */
  computeWeightedAverageCost(
    existingQty: number,
    existingAvgCost: number,
    incomingQty: number,
    incomingUnitCost: number,
  ): number {
    const totalQty = existingQty + incomingQty;
    if (totalQty <= 0) return Number(incomingUnitCost.toFixed(4));
    const existingValue = Math.max(0, existingQty) * Math.max(0, existingAvgCost);
    const incomingValue = Math.max(0, incomingQty) * Math.max(0, incomingUnitCost);
    return Number(((existingValue + incomingValue) / totalQty).toFixed(4));
  }

  /**
   * Evaluate stock against min/max/reorder thresholds and compute suggested order qty.
   */
  evaluateReorderStatus(
    currentQty: number,
    reservedQty: number,
    minStockLevel: number,
    reorderLevel: number,
    maxStockLevel: number,
  ) {
    const availableQty = this.computeAvailableStock(currentQty, reservedQty);
    const threshold = Math.max(minStockLevel, reorderLevel);
    const needsReorder = threshold > 0 && availableQty <= threshold;

    let urgency: 'CRITICAL' | 'LOW' | 'OK' | 'OVERSTOCK' = 'OK';
    if (minStockLevel > 0 && availableQty <= minStockLevel) {
      urgency = 'CRITICAL';
    } else if (needsReorder) {
      urgency = 'LOW';
    } else if (maxStockLevel > 0 && availableQty > maxStockLevel) {
      urgency = 'OVERSTOCK';
    }

    const targetLevel = maxStockLevel > threshold ? maxStockLevel : threshold * 2;
    const suggestedOrderQty = needsReorder ? Math.max(0, Number((targetLevel - availableQty).toFixed(4))) : 0;

    return {
      availableQty,
      needsReorder,
      urgency,
      suggestedOrderQty,
    };
  }

  /**
   * Landed-cost and composite vendor quotation scoring for RFQ comparison.
   */
  scoreVendorQuotation(input: QuotationScoringInput) {
    const baseAmount = input.unitRate * input.qty;
    const taxableAmount = Math.max(0, baseAmount - input.discountAmount);
    const gstAmount = (taxableAmount * input.taxPercent) / 100;
    const landedCost = Number((taxableAmount + gstAmount + input.deliveryCharge).toFixed(2));
    const effectiveUnitRate = input.qty > 0 ? Number((landedCost / input.qty).toFixed(4)) : 0;

    // Higher rating & faster delivery boost score; normalized heuristic out of 100.
    const deliveryPenalty = Math.min(30, input.deliveryDays * 1.2);
    const ratingBonus = Math.min(25, input.vendorRating * 5);
    const compositeScore = Number(Math.max(0, Math.min(100, 75 + ratingBonus - deliveryPenalty)).toFixed(1));

    return {
      baseAmount: Number(baseAmount.toFixed(2)),
      gstAmount: Number(gstAmount.toFixed(2)),
      landedCost,
      effectiveUnitRate,
      compositeScore,
    };
  }

  /**
   * 3-Way Match: PO vs GRN Accepted vs Supplier Invoice (amount, GST, quantity).
   */
  evaluateThreeWayMatch(input: ThreeWayMatchInput) {
    const tolerancePct = input.tolerancePercent ?? 1.0;
    const priceVariance = Number((input.invoiceAmount - input.grnAcceptedAmount).toFixed(2));
    const poVariance = Number((input.invoiceAmount - input.poTotalAmount).toFixed(2));
    const gstVariance = Number((input.invoiceGstAmount - input.poGstAmount).toFixed(2));
    const invoiceQty = input.invoiceQty ?? input.grnAcceptedQty;
    const qtyVariance = Number((invoiceQty - input.grnAcceptedQty).toFixed(4));

    const allowedPriceDelta = Math.max(1, (input.grnAcceptedAmount * tolerancePct) / 100);
    const issues: string[] = [];
    let matchStatus: 'MATCHED' | 'PRICE_MISMATCH' | 'QTY_MISMATCH' = 'MATCHED';

    if (Math.abs(qtyVariance) > 0.0001) {
      matchStatus = 'QTY_MISMATCH';
      issues.push(`Invoice qty (${invoiceQty}) differs from GRN accepted qty (${input.grnAcceptedQty}).`);
    }
    if (Math.abs(priceVariance) > allowedPriceDelta || Math.abs(poVariance) > allowedPriceDelta) {
      if (matchStatus === 'MATCHED') matchStatus = 'PRICE_MISMATCH';
      issues.push(
        `Invoice amount (${input.invoiceAmount}) differs from GRN accepted (${input.grnAcceptedAmount}) / PO (${input.poTotalAmount}).`,
      );
    }
    if (Math.abs(gstVariance) > 1) {
      if (matchStatus === 'MATCHED') matchStatus = 'PRICE_MISMATCH';
      issues.push(`Invoice GST (${input.invoiceGstAmount}) differs from PO GST (${input.poGstAmount}).`);
    }

    return {
      matchStatus,
      priceVariance,
      poVariance,
      gstVariance,
      qtyVariance,
      discrepancyNotes: issues.length > 0 ? issues.join(' ') : '3-way match passed within tolerance.',
    };
  }

  /**
   * Vendor compliance & fraud/anomaly guard.
   */
  detectVendorAndInvoiceAnomalies(input: {
    vendorSuspensionStatus: string;
    vendorKycStatus: string;
    duplicateInvoiceCount: number;
    invoiceAmount: number;
    poTotalAmount: number;
  }) {
    const flags: string[] = [];
    let blocked = false;

    if (input.vendorSuspensionStatus === 'BLACKLISTED' || input.vendorSuspensionStatus === 'SUSPENDED') {
      blocked = true;
      flags.push(`Vendor is ${input.vendorSuspensionStatus}.`);
    }
    if (input.vendorKycStatus !== 'VERIFIED') {
      flags.push(`Vendor KYC status is ${input.vendorKycStatus}.`);
    }
    if (input.duplicateInvoiceCount > 0) {
      blocked = true;
      flags.push('Duplicate supplier invoice number detected for this vendor.');
    }
    if (input.poTotalAmount > 0 && input.invoiceAmount > input.poTotalAmount * 1.05) {
      flags.push('Invoice exceeds PO total by more than 5%.');
    }

    const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = blocked
      ? 'HIGH'
      : flags.length > 0
        ? 'MEDIUM'
        : 'LOW';

    return { blocked, riskLevel, flags };
  }
}
