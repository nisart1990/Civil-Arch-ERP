import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InventoryPolicyService } from './inventory-policy.service';

describe('InventoryPolicyService', () => {
  const policy = new InventoryPolicyService();

  it('computes available stock from current minus reserved', () => {
    expect(policy.computeAvailableStock(1420, 320)).toBe(1100);
    expect(policy.computeAvailableStock(100, 150)).toBe(0);
  });

  it('blocks GRN stock posting until inspection is PASSED or PARTIAL_PASS', () => {
    expect(() => policy.assertGrnCanPostToStock('PENDING_INSPECTION', 100)).toThrow(BadRequestException);
    expect(() => policy.assertGrnCanPostToStock('REJECTED', 100)).toThrow(BadRequestException);
    expect(() => policy.assertGrnCanPostToStock('QUARANTINED', 100)).toThrow(BadRequestException);
    expect(() => policy.assertGrnCanPostToStock('PASSED', 0)).toThrow(BadRequestException);

    expect(() => policy.assertGrnCanPostToStock('PASSED', 500)).not.toThrow();
    expect(() => policy.assertGrnCanPostToStock('PARTIAL_PASS', 450)).not.toThrow();
  });

  it('computes full material reconciliation from BOQ to site wastage', () => {
    const rec = policy.computeReconciliation({
      boqRequirement: 1000,
      approvedMrQty: 950,
      purchasedQty: 950,
      receivedQty: 900,
      issuedQty: 800,
      consumedQty: 740,
      returnedQty: 30,
      wastageQty: 20,
    });

    expect(rec.pendingDelivery).toBe(50);
    expect(rec.accountedOnSite).toBe(790);
    expect(rec.unaccountedVariance).toBe(10);
    expect(rec.boqVariance).toBe(-50);
  });

  it('computes weighted-average unit cost across inward receipts', () => {
    // 100 units @ 400 + 100 units @ 500 => avg 450
    expect(policy.computeWeightedAverageCost(100, 400, 100, 500)).toBe(450);
    // Initial receipt into empty warehouse
    expect(policy.computeWeightedAverageCost(0, 0, 50, 380)).toBe(380);
  });

  it('evaluates min/max/reorder thresholds and suggested order quantities', () => {
    const critical = policy.evaluateReorderStatus(40, 10, 50, 100, 500);
    expect(critical.availableQty).toBe(30);
    expect(critical.needsReorder).toBe(true);
    expect(critical.urgency).toBe('CRITICAL');
    expect(critical.suggestedOrderQty).toBe(470);

    const low = policy.evaluateReorderStatus(90, 0, 50, 100, 500);
    expect(low.needsReorder).toBe(true);
    expect(low.urgency).toBe('LOW');

    const ok = policy.evaluateReorderStatus(250, 0, 50, 100, 500);
    expect(ok.needsReorder).toBe(false);
    expect(ok.urgency).toBe('OK');

    const over = policy.evaluateReorderStatus(600, 0, 50, 100, 500);
    expect(over.needsReorder).toBe(false);
    expect(over.urgency).toBe('OVERSTOCK');
  });

  it('scores vendor quotations by landed cost including GST, discount, and delivery', () => {
    const quote = policy.scoreVendorQuotation({
      unitRate: 400,
      taxPercent: 18,
      discountAmount: 1000,
      deliveryCharge: 500,
      deliveryDays: 5,
      vendorRating: 4.5,
      qty: 100,
    });
    // Base = 40000 - 1000 = 39000; GST 18% = 7020; + 500 = 46520
    expect(quote.baseAmount).toBe(40000);
    expect(quote.gstAmount).toBe(7020);
    expect(quote.landedCost).toBe(46520);
    expect(quote.effectiveUnitRate).toBe(465.2);
    expect(quote.compositeScore).toBeGreaterThan(80);
  });

  it('performs 3-way PO vs GRN vs Supplier Invoice matching and detects mismatches', () => {
    const matched = policy.evaluateThreeWayMatch({
      poTotalAmount: 11800,
      poGstAmount: 1800,
      poOrderedQty: 100,
      grnAcceptedQty: 100,
      grnAcceptedAmount: 11800,
      invoiceAmount: 11800,
      invoiceGstAmount: 1800,
      invoiceQty: 100,
    });
    expect(matched.matchStatus).toBe('MATCHED');

    const qtyMismatch = policy.evaluateThreeWayMatch({
      poTotalAmount: 11800,
      poGstAmount: 1800,
      poOrderedQty: 100,
      grnAcceptedQty: 80,
      grnAcceptedAmount: 9440,
      invoiceAmount: 11800,
      invoiceGstAmount: 1800,
      invoiceQty: 100,
    });
    expect(qtyMismatch.matchStatus).toBe('QTY_MISMATCH');

    const priceMismatch = policy.evaluateThreeWayMatch({
      poTotalAmount: 11800,
      poGstAmount: 1800,
      poOrderedQty: 100,
      grnAcceptedQty: 100,
      grnAcceptedAmount: 11800,
      invoiceAmount: 12900,
      invoiceGstAmount: 1800,
      invoiceQty: 100,
    });
    expect(priceMismatch.matchStatus).toBe('PRICE_MISMATCH');
  });

  it('flags blacklisted/suspended vendors and duplicate supplier invoices', () => {
    const dup = policy.detectVendorAndInvoiceAnomalies({
      vendorSuspensionStatus: 'ACTIVE',
      vendorKycStatus: 'VERIFIED',
      duplicateInvoiceCount: 1,
      invoiceAmount: 10000,
      poTotalAmount: 10000,
    });
    expect(dup.blocked).toBe(true);
    expect(dup.riskLevel).toBe('HIGH');

    const blacklisted = policy.detectVendorAndInvoiceAnomalies({
      vendorSuspensionStatus: 'BLACKLISTED',
      vendorKycStatus: 'PENDING',
      duplicateInvoiceCount: 0,
      invoiceAmount: 10000,
      poTotalAmount: 10000,
    });
    expect(blacklisted.blocked).toBe(true);
    expect(blacklisted.flags.length).toBeGreaterThanOrEqual(2);
  });
});
