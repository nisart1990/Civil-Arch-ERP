import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AccountingService } from './accounting.service';

describe('AccountingService (Double-Entry, GST & Project Costing)', () => {
  const service = new AccountingService();

  it('enforces balanced double-entry journals and rejects imbalanced entries', () => {
    const res = service.validateBalancedJournal([
      { accountId: 'acc-bank', debitAmount: 118000, creditAmount: 0 },
      { accountId: 'acc-rev', debitAmount: 0, creditAmount: 100000 },
      { accountId: 'acc-gst', debitAmount: 0, creditAmount: 18000 },
    ]);
    expect(res.totalDebit).toBe(118000);
    expect(res.totalCredit).toBe(118000);

    expect(() =>
      service.validateBalancedJournal([
        { accountId: 'acc-bank', debitAmount: 1000, creditAmount: 0 },
        { accountId: 'acc-rev', debitAmount: 0, creditAmount: 900 },
      ]),
    ).toThrow(BadRequestException);
  });

  it('splits GST into CGST+SGST for intra-state and IGST for inter-state', () => {
    const intra = service.calculateGstSplit({
      taxableValue: 100000,
      gstRatePercent: 18,
      companyStateCode: '27',
      placeOfSupplyState: '27',
    });
    expect(intra.isInterState).toBe(false);
    expect(intra.cgstAmount).toBe(9000);
    expect(intra.sgstAmount).toBe(9000);
    expect(intra.igstAmount).toBe(0);
    expect(intra.lineTotal).toBe(118000);

    const inter = service.calculateGstSplit({
      taxableValue: 100000,
      gstRatePercent: 18,
      companyStateCode: '27',
      placeOfSupplyState: '29',
    });
    expect(inter.isInterState).toBe(true);
    expect(inter.cgstAmount).toBe(0);
    expect(inter.sgstAmount).toBe(0);
    expect(inter.igstAmount).toBe(18000);
    expect(inter.lineTotal).toBe(118000);
  });

  it('calculates subcontractor RA bill deductions (retention, advance recovery, TDS)', () => {
    const net = service.calculateSubcontractorNetPayable({
      grossCertified: 1000000,
      gstAmount: 180000,
      retentionPercent: 5,
      advanceRecovery: 100000,
      tdsPercent: 2,
    });
    expect(net.retentionAmount).toBe(50000);
    expect(net.tdsAmount).toBe(20000);
    expect(net.netPayable).toBe(1010000);
  });

  it('reconciles project costing and gross margin', () => {
    const prof = service.computeProjectProfitability({
      originalBudget: 60000000,
      approvedRevisedBudget: 64000000,
      committedCosts: 42000000,
      actualCosts: 28000000,
      accruals: 2000000,
      contractValue: 75000000,
      certifiedRevenue: 40000000,
    });
    expect(prof.totalIncurred).toBe(30000000);
    expect(prof.grossMargin).toBe(10000000);
    expect(prof.marginPercent).toBe(25);
  });

  it('computes P&L, Balance Sheet, Fixed Asset depreciation, Budget variance, GSTR summary, and Ageing', () => {
    const st = service.computeFinancialStatements([
      { accountType: 'REVENUE', totalDebit: 0, totalCredit: 500000 },
      { accountType: 'EXPENSE', totalDebit: 300000, totalCredit: 0 },
      { accountType: 'ASSET', totalDebit: 800000, totalCredit: 0 },
      { accountType: 'LIABILITY', totalDebit: 0, totalCredit: 600000 },
    ]);
    expect(st.profitAndLoss.netProfit).toBe(200000);
    expect(st.balanceSheet.totalAssets).toBe(800000);

    const dep = service.computeDepreciation(100000, 15, 0);
    expect(dep.annualDep).toBe(15000);
    expect(dep.netBookValue).toBe(85000);

    const bdg = service.evaluateBudgetUtilization(100000, 80000, 30000, 25000);
    expect(bdg.exceedsBudget).toBe(true);
    expect(bdg.requiresSpecialApproval).toBe(true);

    const gstr = service.computeGstrSummary({ outwardTaxable: 100000, outputTax: 18000, eligibleItc: 12000, rcmTax: 0 });
    expect(gstr.netTaxPayable).toBe(6000);

    const age = service.computeAgeingBuckets([
      { outstanding: 10000, invoiceDate: new Date('2026-11-20') },
      { outstanding: 20000, invoiceDate: new Date('2026-08-01') },
    ], new Date('2026-12-01'));
    expect(age.days0to30).toBe(10000);
    expect(age.days90Plus).toBe(20000);
  });
});
