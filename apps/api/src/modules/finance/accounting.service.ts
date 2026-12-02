import { BadRequestException, Injectable } from '@nestjs/common';

export interface JournalLineInput {
  accountId: string;
  debitAmount: number;
  creditAmount: number;
}

export interface GstLineCalcInput {
  taxableValue: number;
  gstRatePercent: number;
  companyStateCode: string;
  placeOfSupplyState: string;
}

export interface ProjectCostingInput {
  originalBudget: number;
  approvedRevisedBudget: number;
  committedCosts: number;
  actualCosts: number;
  accruals: number;
  contractValue: number;
  certifiedRevenue: number;
}

@Injectable()
export class AccountingService {
  /**
   * Double-entry invariant: total debits must equal total credits in integer paise.
   */
  validateBalancedJournal(lines: JournalLineInput[]): { totalDebit: number; totalCredit: number } {
    if (lines.length < 2) {
      throw new BadRequestException('A double-entry journal requires at least 2 lines.');
    }

    let debitPaise = 0;
    let creditPaise = 0;
    for (const l of lines) {
      if (l.debitAmount < 0 || l.creditAmount < 0) {
        throw new BadRequestException('Debit and credit amounts must be non-negative.');
      }
      if (l.debitAmount > 0 && l.creditAmount > 0) {
        throw new BadRequestException('A single journal line cannot have both debit and credit.');
      }
      debitPaise += Math.round(l.debitAmount * 100);
      creditPaise += Math.round(l.creditAmount * 100);
    }

    if (debitPaise <= 0) {
      throw new BadRequestException('Journal entry total must be greater than zero.');
    }
    if (debitPaise !== creditPaise) {
      throw new BadRequestException(
        `Unbalanced journal entry: Debits (${(debitPaise / 100).toFixed(2)}) != Credits (${(creditPaise / 100).toFixed(2)})`,
      );
    }

    return {
      totalDebit: debitPaise / 100,
      totalCredit: creditPaise / 100,
    };
  }

  calculateGstSplit(input: GstLineCalcInput) {
    const isInterState = input.companyStateCode.trim() !== input.placeOfSupplyState.trim();
    const taxablePaise = Math.round(input.taxableValue * 100);
    const totalTaxPaise = Math.round((taxablePaise * input.gstRatePercent) / 100);

    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (isInterState) {
      igstPaise = totalTaxPaise;
    } else {
      cgstPaise = Math.floor(totalTaxPaise / 2);
      sgstPaise = totalTaxPaise - cgstPaise;
    }

    return {
      isInterState,
      cgstAmount: cgstPaise / 100,
      sgstAmount: sgstPaise / 100,
      igstAmount: igstPaise / 100,
      lineTotal: (taxablePaise + cgstPaise + sgstPaise + igstPaise) / 100,
    };
  }

  calculateSubcontractorNetPayable(params: {
    grossCertified: number;
    gstAmount: number;
    retentionPercent: number;
    advanceRecovery: number;
    tdsPercent: number;
  }) {
    const retentionAmount = Number(((params.grossCertified * params.retentionPercent) / 100).toFixed(2));
    const tdsAmount = Number(((params.grossCertified * params.tdsPercent) / 100).toFixed(2));
    const netPayable = Number(
      (params.grossCertified + params.gstAmount - retentionAmount - params.advanceRecovery - tdsAmount).toFixed(2),
    );
    return { retentionAmount, tdsAmount, netPayable };
  }

  computeProjectProfitability(input: ProjectCostingInput) {
    const totalIncurred = Number((input.actualCosts + input.accruals).toFixed(2));
    const forecastFinalCost = Number(Math.max(input.approvedRevisedBudget, input.committedCosts + totalIncurred).toFixed(2));
    const grossMargin = Number((input.certifiedRevenue - totalIncurred).toFixed(2));
    const marginPercent = input.certifiedRevenue > 0
      ? Number(((grossMargin / input.certifiedRevenue) * 100).toFixed(2))
      : 0;

    return {
      ...input,
      totalIncurred,
      forecastFinalCost,
      grossMargin,
      marginPercent,
    };
  }

  /**
   * Compute Profit & Loss and Balance Sheet summaries from Trial Balance rows.
   */
  computeFinancialStatements(
    rows: { accountType: string; totalDebit: number; totalCredit: number; openingBalance?: number }[],
  ) {
    let totalRevenue = 0;
    let totalExpense = 0;
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalEquity = 0;

    for (const r of rows) {
      const open = r.openingBalance ?? 0;
      if (r.accountType === 'REVENUE') {
        totalRevenue += open + (r.totalCredit - r.totalDebit);
      } else if (r.accountType === 'EXPENSE') {
        totalExpense += open + (r.totalDebit - r.totalCredit);
      } else if (r.accountType === 'ASSET') {
        totalAssets += open + (r.totalDebit - r.totalCredit);
      } else if (r.accountType === 'LIABILITY') {
        totalLiabilities += open + (r.totalCredit - r.totalDebit);
      } else if (r.accountType === 'EQUITY') {
        totalEquity += open + (r.totalCredit - r.totalDebit);
      }
    }

    const netProfit = Number((totalRevenue - totalExpense).toFixed(2));
    return {
      profitAndLoss: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        totalExpense: Number(totalExpense.toFixed(2)),
        netProfit,
      },
      balanceSheet: {
        totalAssets: Number(totalAssets.toFixed(2)),
        totalLiabilities: Number(totalLiabilities.toFixed(2)),
        totalEquity: Number((totalEquity + netProfit).toFixed(2)),
      },
    };
  }

  /**
   * Straight-line / annual depreciation calculator for Fixed Assets.
   */
  computeDepreciation(acquisitionCost: number, ratePercent: number, accumulatedDepreciation: number) {
    const annualDep = Number(((acquisitionCost * ratePercent) / 100).toFixed(2));
    const nextAccumulated = Math.min(acquisitionCost, Number((accumulatedDepreciation + annualDep).toFixed(2)));
    const netBookValue = Math.max(0, Number((acquisitionCost - nextAccumulated).toFixed(2)));
    return { annualDep, nextAccumulated, netBookValue };
  }

  /**
   * Budget utilization & variance check.
   */
  evaluateBudgetUtilization(allocatedAmount: number, utilizedAmount: number, requestedAmount = 0, approvalLimit = 0) {
    const projected = Number((utilizedAmount + requestedAmount).toFixed(2));
    const variance = Number((allocatedAmount - projected).toFixed(2));
    const utilizationPercent = allocatedAmount > 0 ? Number(((projected / allocatedAmount) * 100).toFixed(2)) : 0;
    const exceedsBudget = projected > allocatedAmount;
    const requiresSpecialApproval = approvalLimit > 0 && requestedAmount > approvalLimit;
    return { projected, variance, utilizationPercent, exceedsBudget, requiresSpecialApproval };
  }

  /**
   * GSTR-1 / GSTR-3B tax liability summary.
   */
  computeGstrSummary(params: {
    outwardTaxable: number;
    outputTax: number;
    eligibleItc: number;
    rcmTax: number;
  }) {
    const netTaxPayable = Math.max(0, Number((params.outputTax + params.rcmTax - params.eligibleItc).toFixed(2)));
    const itcCarryForward = Math.max(0, Number((params.eligibleItc - (params.outputTax + params.rcmTax)).toFixed(2)));
    return { ...params, netTaxPayable, itcCarryForward };
  }

  /**
   * AP / AR Ageing buckets (0-30, 31-60, 61-90, 90+ days).
   */
  computeAgeingBuckets(
    invoices: { outstanding: number; invoiceDate: Date }[],
    asOfDate = new Date(),
  ) {
    const buckets = { days0to30: 0, days31to60: 0, days61to90: 0, days90Plus: 0, totalOutstanding: 0 };
    for (const inv of invoices) {
      if (inv.outstanding <= 0) continue;
      const days = Math.floor((asOfDate.getTime() - inv.invoiceDate.getTime()) / 86400000);
      if (days <= 30) buckets.days0to30 += inv.outstanding;
      else if (days <= 60) buckets.days31to60 += inv.outstanding;
      else if (days <= 90) buckets.days61to90 += inv.outstanding;
      else buckets.days90Plus += inv.outstanding;
      buckets.totalOutstanding += inv.outstanding;
    }
    return {
      days0to30: Number(buckets.days0to30.toFixed(2)),
      days31to60: Number(buckets.days31to60.toFixed(2)),
      days61to90: Number(buckets.days61to90.toFixed(2)),
      days90Plus: Number(buckets.days90Plus.toFixed(2)),
      totalOutstanding: Number(buckets.totalOutstanding.toFixed(2)),
    };
  }
}
