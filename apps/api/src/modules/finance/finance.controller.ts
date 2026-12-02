import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FINANCE_PERMISSION_KEYS, GST_PERMISSION_KEYS } from '@erp/shared-types';
import type { AuthenticatedRequest } from '../../common/guards/auth.guard';
import { RequirePermissions } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AiGovernanceService } from '../ai/ai-governance.service';
import { AuditService, NumberingService } from '../shared/shared.services';
import { AccountingService } from './accounting.service';

@ApiTags('Finance, Accounting, GST & Project Costing')
@ApiBearerAuth()
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounting: AccountingService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly aiGovernance: AiGovernanceService,
  ) {}

  @Get('coa')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listAccounts(@Req() req: AuthenticatedRequest) {
    const accounts = await this.prisma.raw.chartOfAccount.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
      orderBy: { code: 'asc' },
    });
    return { success: true, data: accounts };
  }

  @Post('journals')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async createAndPostJournal(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      entryDate: string;
      referenceType: string;
      referenceId: string;
      narration: string;
      lines: { accountId: string; projectId?: string; costCentreId?: string; costCode?: string; debitAmount: number; creditAmount: number; description?: string }[];
    },
  ) {
    this.accounting.validateBalancedJournal(body.lines);
    const fiscalPeriod = body.entryDate.slice(0, 7);
    const lockedPeriod = await this.prisma.raw.financialPeriod.findFirst({
      where: { companyId: req.user!.companyId, periodCode: fiscalPeriod, isLocked: true },
    });
    if (lockedPeriod) {
      throw new BadRequestException(`Financial period ${fiscalPeriod} is locked. Use an open period or authorized unlock.`);
    }
    const entryNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'JRN');

    const entry = await this.prisma.raw.journalEntry.create({
      data: {
        companyId: req.user!.companyId,
        entryNumber,
        entryDate: new Date(body.entryDate),
        referenceType: body.referenceType,
        referenceId: body.referenceId,
        narration: body.narration,
        status: 'POSTED',
        postedById: req.user!.sub,
        postedAt: new Date(),
        lines: { create: body.lines },
      },
      include: { lines: true },
    });

    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'JOURNAL_POSTED',
      entityType: 'JournalEntry',
      entityId: entry.id,
    });

    return { success: true, data: entry };
  }

  /**
   * Accounting records are never overwritten; reversals create a contra journal entry.
   */
  @Post('journals/:id/reverse')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.MANAGER_APPROVE)
  async reverseJournal(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const original = await this.prisma.raw.journalEntry.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: { lines: true },
    });
    if (!original) throw new NotFoundException('Journal entry not found');
    if (original.status === 'REVERSED') throw new BadRequestException('Journal entry is already reversed');

    const entryNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, 'JRN');
    const contra = await this.prisma.raw.$transaction(async (tx) => {
      await tx.journalEntry.update({ where: { id: original.id }, data: { status: 'REVERSED' } });
      return tx.journalEntry.create({
        data: {
          companyId: req.user!.companyId,
          entryNumber,
          entryDate: new Date(),
          referenceType: 'REVERSAL',
          referenceId: original.id,
          narration: `Contra reversal of ${original.entryNumber}`,
          status: 'POSTED',
          reversedEntryId: original.id,
          postedById: req.user!.sub,
          postedAt: new Date(),
          lines: {
            create: original.lines.map((l) => ({
              accountId: l.accountId,
              projectId: l.projectId,
              costCentreId: l.costCentreId,
              costCode: l.costCode,
              debitAmount: l.creditAmount,
              creditAmount: l.debitAmount,
              description: `Reversal: ${l.description ?? ''}`,
            })),
          },
        },
        include: { lines: true },
      });
    });

    return { success: true, data: contra };
  }

  @Get('reports/trial-balance')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async getTrialBalance(@Req() req: AuthenticatedRequest) {
    const accounts = await this.prisma.raw.chartOfAccount.findMany({
      where: { companyId: req.user!.companyId },
      include: {
        lines: {
          where: { journalEntry: { status: 'POSTED' } },
          include: { journalEntry: { select: { entryNumber: true, entryDate: true, referenceType: true } } },
        },
      },
      orderBy: { code: 'asc' },
    });

    const rows = accounts.map((acc) => {
      const totalDebit = acc.lines.reduce((s, l) => s + Number(l.debitAmount), 0);
      const totalCredit = acc.lines.reduce((s, l) => s + Number(l.creditAmount), 0);
      return {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        totalDebit,
        totalCredit,
        sourceLineCount: acc.lines.length,
      };
    });

    return { success: true, data: rows };
  }

  @Get('invoices')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listInvoices(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.invoice.findMany({
      where: { companyId: req.user!.companyId },
      include: { lines: true },
      orderBy: { invoiceDate: 'desc' },
    });
    return { success: true, data };
  }

  @Get('bank-accounts')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listBankAccounts(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.bankCashAccount.findMany({
      where: { companyId: req.user!.companyId },
    });
    return { success: true, data };
  }

  @Get('gst-rules')
  async listGstRules(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.gstTaxRule.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
    });
    return { success: true, data };
  }

  @Post('invoices')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async createInvoice(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      projectId?: string;
      clientId?: string;
      vendorId?: string;
      invoiceType: string;
      invoiceDate: string;
      placeOfSupplyState: string;
      companyStateCode: string;
      lines: { description: string; hsnSacCode: string; qty: number; unitRate: number; gstRatePercent: number }[];
    },
  ) {
    const invoiceNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, body.invoiceType);
    const computedLines = body.lines.map((l) => {
      const taxableValue = Number((l.qty * l.unitRate).toFixed(2));
      const gst = this.accounting.calculateGstSplit({
        taxableValue,
        gstRatePercent: l.gstRatePercent,
        companyStateCode: body.companyStateCode,
        placeOfSupplyState: body.placeOfSupplyState,
      });
      return { ...l, taxableValue, ...gst };
    });

    const subtotalAmount = computedLines.reduce((s, l) => s + l.taxableValue, 0);
    const cgstAmount = computedLines.reduce((s, l) => s + l.cgstAmount, 0);
    const sgstAmount = computedLines.reduce((s, l) => s + l.sgstAmount, 0);
    const igstAmount = computedLines.reduce((s, l) => s + l.igstAmount, 0);
    const totalAmount = Number((subtotalAmount + cgstAmount + sgstAmount + igstAmount).toFixed(2));

    const invoice = await this.prisma.raw.invoice.create({
      data: {
        companyId: req.user!.companyId,
        projectId: body.projectId,
        clientId: body.clientId,
        vendorId: body.vendorId,
        invoiceNumber,
        invoiceType: body.invoiceType,
        invoiceDate: new Date(body.invoiceDate),
        placeOfSupplyState: body.placeOfSupplyState,
        companyStateCode: body.companyStateCode,
        isInterState: body.companyStateCode !== body.placeOfSupplyState,
        subtotalAmount,
        cgstAmount,
        sgstAmount,
        igstAmount,
        totalAmount,
        taxSnapshotJson: {
          capturedAt: new Date().toISOString(),
          companyStateCode: body.companyStateCode,
          placeOfSupplyState: body.placeOfSupplyState,
          rates: body.lines.map((l) => ({ hsnSacCode: l.hsnSacCode, gstRatePercent: l.gstRatePercent })),
        },
        lines: {
          create: computedLines.map((l) => ({
            description: l.description,
            hsnSacCode: l.hsnSacCode,
            qty: l.qty,
            unitRate: l.unitRate,
            taxableValue: l.taxableValue,
            gstRatePercent: l.gstRatePercent,
            cgstAmount: l.cgstAmount,
            sgstAmount: l.sgstAmount,
            igstAmount: l.igstAmount,
            lineTotal: l.lineTotal,
          })),
        },
      },
      include: { lines: true },
    });

    return { success: true, data: invoice };
  }

  @Post('payments')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.CASHIER_RECEIPT)
  async recordPayment(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      txType: 'RECEIPT' | 'PAYMENT' | 'EXPENSE_VOUCHER' | 'ADVANCE';
      bankAccountId: string;
      invoiceId?: string;
      partyType: 'CLIENT' | 'VENDOR' | 'CONTRACTOR';
      partyId?: string;
      txDate: string;
      amount: number;
      referenceNo?: string;
    },
  ) {
    const voucherNumber = await this.numbering.nextDocumentNumber(req.user!.companyId, body.txType);
    const tx = await this.prisma.raw.paymentTransaction.create({
      data: {
        companyId: req.user!.companyId,
        voucherNumber,
        txType: body.txType,
        bankAccountId: body.bankAccountId,
        invoiceId: body.invoiceId,
        partyType: body.partyType,
        partyId: body.partyId,
        txDate: new Date(body.txDate),
        amount: body.amount,
        referenceNo: body.referenceNo,
        createdById: req.user!.sub,
      },
    });
    return { success: true, data: tx };
  }

  @Get('project-costing/:projectId')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async getProjectCosting(@Req() req: AuthenticatedRequest, @Param('projectId') projectId: string, @Query('accruals') accruals = '0') {
    const project = await this.prisma.raw.project.findFirst({
      where: { id: projectId, companyId: req.user!.companyId },
    });
    if (!project) throw new NotFoundException('Project not found');

    const [poAgg, journalExpenseLines, revenueInvoices] = await Promise.all([
      this.prisma.raw.purchaseOrder.aggregate({
        where: { companyId: req.user!.companyId, projectId, status: { not: 'CANCELLED' } },
        _sum: { totalAmount: true },
      }),
      this.prisma.raw.journalLine.aggregate({
        where: { projectId, journalEntry: { companyId: req.user!.companyId, status: 'POSTED' }, account: { accountType: 'EXPENSE' } },
        _sum: { debitAmount: true },
      }),
      this.prisma.raw.invoice.aggregate({
        where: { companyId: req.user!.companyId, projectId, invoiceType: { in: ['RA_BILL', 'TAX_INVOICE', 'FINAL_BILL'] } },
        _sum: { subtotalAmount: true },
      }),
    ]);

    const result = this.accounting.computeProjectProfitability({
      originalBudget: Number(project.budget ?? 0),
      approvedRevisedBudget: Number(project.budget ?? 0),
      committedCosts: Number(poAgg._sum.totalAmount ?? 0),
      actualCosts: Number(journalExpenseLines._sum.debitAmount ?? 0),
      accruals: Number(accruals),
      contractValue: Number(project.contractValue ?? 0),
      certifiedRevenue: Number(revenueInvoices._sum.subtotalAmount ?? 0),
    });

    return { success: true, data: result };
  }

  // =========================================================================
  // EXTENDED FINANCE: COA, PERIOD LOCKING, STATEMENTS, AP/AR AGEING, BUDGETS, ASSETS
  // =========================================================================

  @Post('coa')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async createCoaAccount(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code: string; name: string; accountType: string; accountGroup?: string; openingBalance?: number },
  ) {
    const acc = await this.prisma.raw.chartOfAccount.create({
      data: {
        companyId: req.user!.companyId,
        code: body.code,
        name: body.name,
        accountType: body.accountType,
        accountGroup: body.accountGroup,
        openingBalance: body.openingBalance ?? 0,
      },
    });
    return { success: true, data: acc };
  }

  @Get('journals')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listJournals(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.journalEntry.findMany({
      where: { companyId: req.user!.companyId },
      include: { lines: { include: { account: { select: { code: true, name: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { success: true, data };
  }

  @Get('periods')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listFinancialPeriods(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.financialPeriod.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { periodCode: 'desc' },
    });
    return { success: true, data };
  }

  @Post('periods/lock')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.MANAGER_APPROVE)
  async lockFinancialPeriod(
    @Req() req: AuthenticatedRequest,
    @Body() body: { periodCode: string; startDate: string; endDate: string; isLocked: boolean },
  ) {
    const period = await this.prisma.raw.financialPeriod.upsert({
      where: { companyId_periodCode: { companyId: req.user!.companyId, periodCode: body.periodCode } },
      update: { isLocked: body.isLocked, lockedById: req.user!.sub, lockedAt: new Date() },
      create: {
        companyId: req.user!.companyId,
        periodCode: body.periodCode,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        isLocked: body.isLocked,
        lockedById: req.user!.sub,
        lockedAt: new Date(),
      },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: body.isLocked ? 'FINANCIAL_PERIOD_LOCKED' : 'FINANCIAL_PERIOD_UNLOCKED',
      entityType: 'FinancialPeriod',
      entityId: period.id,
    });
    return { success: true, data: period };
  }

  @Get('reports/statements')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async getFinancialStatements(@Req() req: AuthenticatedRequest) {
    const accounts = await this.prisma.raw.chartOfAccount.findMany({
      where: { companyId: req.user!.companyId },
      include: { lines: { where: { journalEntry: { status: 'POSTED' } } } },
    });
    const rows = accounts.map((acc) => ({
      accountType: acc.accountType,
      openingBalance: Number(acc.openingBalance),
      totalDebit: acc.lines.reduce((s, l) => s + Number(l.debitAmount), 0),
      totalCredit: acc.lines.reduce((s, l) => s + Number(l.creditAmount), 0),
    }));
    const statements = this.accounting.computeFinancialStatements(rows);
    const payments = await this.prisma.raw.paymentTransaction.findMany({ where: { companyId: req.user!.companyId } });
    const cashInflow = payments.filter((p) => p.txType === 'RECEIPT').reduce((s, p) => s + Number(p.amount), 0);
    const cashOutflow = payments.filter((p) => p.txType !== 'RECEIPT').reduce((s, p) => s + Number(p.amount), 0);

    return {
      success: true,
      data: {
        ...statements,
        cashFlow: {
          inflow: Number(cashInflow.toFixed(2)),
          outflow: Number(cashOutflow.toFixed(2)),
          netCashFlow: Number((cashInflow - cashOutflow).toFixed(2)),
        },
      },
    };
  }

  @Get('reports/ageing')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async getApArAgeing(@Req() req: AuthenticatedRequest) {
    const invoices = await this.prisma.raw.invoice.findMany({ where: { companyId: req.user!.companyId } });
    const ap = invoices
      .filter((i) => i.invoiceType === 'SUPPLIER_BILL' || i.invoiceType === 'SUBCONTRACTOR_BILL')
      .map((i) => ({ outstanding: Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), invoiceDate: i.invoiceDate }));
    const ar = invoices
      .filter((i) => i.invoiceType !== 'SUPPLIER_BILL' && i.invoiceType !== 'SUBCONTRACTOR_BILL')
      .map((i) => ({ outstanding: Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), invoiceDate: i.invoiceDate }));

    return {
      success: true,
      data: {
        accountsPayable: this.accounting.computeAgeingBuckets(ap),
        accountsReceivable: this.accounting.computeAgeingBuckets(ar),
      },
    };
  }

  @Post('bank-accounts')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async createBankAccount(
    @Req() req: AuthenticatedRequest,
    @Body() body: { accountCode: string; name: string; accountKind: 'BANK' | 'CASH'; bankName?: string; ifsc?: string; currentBalance?: number },
  ) {
    const gl = await this.prisma.raw.chartOfAccount.findFirst({ where: { companyId: req.user!.companyId, accountType: 'ASSET' } });
    const acc = await this.prisma.raw.bankCashAccount.create({
      data: {
        companyId: req.user!.companyId,
        accountCode: body.accountCode,
        name: body.name,
        accountKind: body.accountKind,
        bankName: body.bankName,
        ifsc: body.ifsc,
        glAccountId: gl?.id ?? 'DEFAULT-CASH',
        currentBalance: body.currentBalance ?? 0,
      },
    });
    return { success: true, data: acc };
  }

  @Get('payments')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listPayments(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.paymentTransaction.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { txDate: 'desc' },
      take: 50,
    });
    return { success: true, data };
  }

  @Post('bank-reconciliation')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async reconcileBank(
    @Req() req: AuthenticatedRequest,
    @Body() body: { bankAccountId: string; statementDate: string; statementBalance: number; transactionIds: string[] },
  ) {
    const bank = await this.prisma.raw.bankCashAccount.findFirst({
      where: { id: body.bankAccountId, companyId: req.user!.companyId },
    });
    if (!bank) throw new NotFoundException('Bank account not found');

    if (body.transactionIds.length > 0) {
      await this.prisma.raw.paymentTransaction.updateMany({
        where: { companyId: req.user!.companyId, id: { in: body.transactionIds } },
        data: { isReconciled: true, reconciledAt: new Date() },
      });
    }

    const rec = await this.prisma.raw.bankReconciliation.create({
      data: {
        companyId: req.user!.companyId,
        bankAccountId: bank.id,
        statementDate: new Date(body.statementDate),
        statementBalance: body.statementBalance,
        bookBalance: Number(bank.currentBalance),
        matchedTxCount: body.transactionIds.length,
        reconciledById: req.user!.sub,
      },
    });
    return { success: true, data: rec };
  }

  @Get('budgets')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listBudgets(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.budget.findMany({ where: { companyId: req.user!.companyId } });
    return { success: true, data };
  }

  @Post('budgets')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.MANAGER_APPROVE)
  async createBudget(
    @Req() req: AuthenticatedRequest,
    @Body() body: { fiscalYear: string; scopeType: string; departmentId?: string; projectId?: string; allocatedAmount: number; approvalLimit?: number },
  ) {
    const budget = await this.prisma.raw.budget.create({
      data: {
        companyId: req.user!.companyId,
        fiscalYear: body.fiscalYear,
        scopeType: body.scopeType,
        departmentId: body.departmentId,
        projectId: body.projectId,
        allocatedAmount: body.allocatedAmount,
        approvalLimit: body.approvalLimit ?? 0,
      },
    });
    return { success: true, data: budget };
  }

  @Get('fixed-assets')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async listFixedAssets(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.fixedAsset.findMany({ where: { companyId: req.user!.companyId } });
    return { success: true, data };
  }

  @Post('fixed-assets')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async registerFixedAsset(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; category: string; acquisitionDate: string; acquisitionCost: number; depreciationRatePercent?: number },
  ) {
    const assetCode = await this.numbering.nextDocumentNumber(req.user!.companyId, 'FA');
    const asset = await this.prisma.raw.fixedAsset.create({
      data: {
        companyId: req.user!.companyId,
        assetCode,
        name: body.name,
        category: body.category,
        acquisitionDate: new Date(body.acquisitionDate),
        acquisitionCost: body.acquisitionCost,
        depreciationRatePercent: body.depreciationRatePercent ?? 15,
        netBookValue: body.acquisitionCost,
      },
    });
    return { success: true, data: asset };
  }

  @Post('fixed-assets/:id/depreciate')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async depreciateAsset(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const asset = await this.prisma.raw.fixedAsset.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    const dep = this.accounting.computeDepreciation(
      Number(asset.acquisitionCost),
      Number(asset.depreciationRatePercent),
      Number(asset.accumulatedDepreciation),
    );
    const updated = await this.prisma.raw.fixedAsset.update({
      where: { id: asset.id },
      data: { accumulatedDepreciation: dep.nextAccumulated, netBookValue: dep.netBookValue },
    });
    return { success: true, data: { asset: updated, depreciationPosted: dep.annualDep } };
  }

  // =========================================================================
  // GST & TAXATION — INDIA
  // =========================================================================

  @Get('gst/registrations')
  async listGstRegistrations(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.gstRegistration.findMany({ where: { companyId: req.user!.companyId } });
    return { success: true, data };
  }

  @Post('gst/registrations')
  @RequirePermissions(GST_PERMISSION_KEYS.REG_MANAGE)
  async createGstRegistration(
    @Req() req: AuthenticatedRequest,
    @Body() body: { gstin: string; stateCode: string; legalName: string; filingFreq?: string; isPrimary?: boolean },
  ) {
    const reg = await this.prisma.raw.gstRegistration.create({
      data: {
        companyId: req.user!.companyId,
        gstin: body.gstin,
        stateCode: body.stateCode,
        legalName: body.legalName,
        filingFreq: body.filingFreq ?? 'MONTHLY',
        isPrimary: body.isPrimary ?? false,
      },
    });
    return { success: true, data: reg };
  }

  @Post('gst-rules')
  @RequirePermissions(GST_PERMISSION_KEYS.REG_MANAGE)
  async createGstRule(
    @Req() req: AuthenticatedRequest,
    @Body() body: { hsnSacCode: string; description: string; gstRatePercent: number; cessPercent?: number; rcmApplicable?: boolean },
  ) {
    const rule = await this.prisma.raw.gstTaxRule.create({
      data: {
        companyId: req.user!.companyId,
        hsnSacCode: body.hsnSacCode,
        description: body.description,
        gstRatePercent: body.gstRatePercent,
        cessPercent: body.cessPercent ?? 0,
        rcmApplicable: body.rcmApplicable ?? false,
        effectiveFrom: new Date(),
      },
    });
    return { success: true, data: rule };
  }

  @Get('gst/returns')
  async listGstReturns(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.gstReturn.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('gst/returns/prepare')
  @RequirePermissions(GST_PERMISSION_KEYS.RETURN_PREPARE)
  async prepareGstReturn(
    @Req() req: AuthenticatedRequest,
    @Body() body: { gstin: string; returnType: 'GSTR1' | 'GSTR3B' | 'GSTR2B_RECON'; returnPeriod: string },
  ) {
    const [invoices, itc] = await Promise.all([
      this.prisma.raw.invoice.findMany({ where: { companyId: req.user!.companyId } }),
      this.prisma.raw.itcRecord.findMany({ where: { companyId: req.user!.companyId, returnPeriod: body.returnPeriod } }),
    ]);

    const sales = invoices.filter((i) => i.invoiceType !== 'SUPPLIER_BILL' && i.invoiceType !== 'SUBCONTRACTOR_BILL');
    const outwardTaxable = sales.reduce((s, i) => s + Number(i.subtotalAmount), 0);
    const outputTax = sales.reduce((s, i) => s + Number(i.cgstAmount) + Number(i.sgstAmount) + Number(i.igstAmount), 0);
    const eligibleItc = itc
      .filter((r) => r.isEligible)
      .reduce((s, r) => s + Number(r.igstAmount) + Number(r.cgstAmount) + Number(r.sgstAmount), 0);

    const summary = this.accounting.computeGstrSummary({ outwardTaxable, outputTax, eligibleItc, rcmTax: 0 });
    const ret = await this.prisma.raw.gstReturn.upsert({
      where: {
        companyId_gstin_returnType_returnPeriod: {
          companyId: req.user!.companyId,
          gstin: body.gstin,
          returnType: body.returnType,
          returnPeriod: body.returnPeriod,
        },
      },
      update: {
        outwardTaxable: summary.outwardTaxable,
        outputTax: summary.outputTax,
        itcClaimed: summary.eligibleItc,
        netTaxPayable: summary.netTaxPayable,
        status: 'PREPARED',
      },
      create: {
        companyId: req.user!.companyId,
        gstin: body.gstin,
        returnType: body.returnType,
        returnPeriod: body.returnPeriod,
        outwardTaxable: summary.outwardTaxable,
        outputTax: summary.outputTax,
        itcClaimed: summary.eligibleItc,
        netTaxPayable: summary.netTaxPayable,
        status: 'PREPARED',
      },
    });
    return { success: true, data: ret };
  }

  @Post('gst/returns/:id/approve')
  @RequirePermissions(GST_PERMISSION_KEYS.RETURN_APPROVE)
  async approveGstReturn(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const ret = await this.prisma.raw.gstReturn.updateMany({
      where: { id, companyId: req.user!.companyId },
      data: { status: 'APPROVED', approvedById: req.user!.sub },
    });
    return { success: true, data: ret };
  }

  @Post('gst/returns/:id/submit')
  @RequirePermissions(GST_PERMISSION_KEYS.RETURN_SUBMIT)
  async submitGstReturn(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const ret = await this.prisma.raw.gstReturn.findFirst({ where: { id, companyId: req.user!.companyId } });
    if (!ret) throw new NotFoundException('GST return not found');
    if (ret.status !== 'APPROVED') {
      throw new BadRequestException('GST return must be APPROVED by an authorized approver before submission.');
    }
    const arnNumber = `ARN-${Date.now()}`;
    const filed = await this.prisma.raw.gstReturn.update({
      where: { id: ret.id },
      data: { status: 'FILED', filedById: req.user!.sub, filedAt: new Date(), arnNumber },
    });
    await this.audit.log({
      companyId: req.user!.companyId,
      actorId: req.user!.sub,
      action: 'GST_RETURN_FILED',
      entityType: 'GstReturn',
      entityId: ret.id,
      diffJson: { arnNumber },
    });
    return { success: true, data: filed };
  }

  @Get('gst/e-records')
  async listEInvoiceRecords(@Req() req: AuthenticatedRequest) {
    const data = await this.prisma.raw.eInvoiceEwayRecord.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @Post('gst/e-records')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.ACCOUNTANT_POST)
  async generateEInvoiceOrWaybill(
    @Req() req: AuthenticatedRequest,
    @Body() body: { invoiceId: string; recordKind: 'E_INVOICE' | 'E_WAY_BILL' },
  ) {
    const rec = await this.prisma.raw.eInvoiceEwayRecord.create({
      data: {
        companyId: req.user!.companyId,
        invoiceId: body.invoiceId,
        recordKind: body.recordKind,
        irn: body.recordKind === 'E_INVOICE' ? `IRN-${Date.now()}` : undefined,
        ackNo: `ACK-${Date.now()}`,
        ewayBillNo: body.recordKind === 'E_WAY_BILL' ? `EWB-${Date.now()}` : undefined,
        validUntil: new Date(Date.now() + 3 * 86400000),
      },
    });
    return { success: true, data: rec };
  }

  @Post('ai/run')
  @RequirePermissions(FINANCE_PERMISSION_KEYS.REPORT_VIEW)
  async runFinanceOrGstAi(
    @Req() req: AuthenticatedRequest,
    @Body() body: { agent: 'FINANCE_EXPENSE_AI' | 'GST_COMPLIANCE_AI' },
  ) {
    const governance = this.aiGovernance.evaluateActionGovernance('STATUTORY_SUBMISSION', false);
    if (body.agent === 'GST_COMPLIANCE_AI') {
      const [rules, returns] = await Promise.all([
        this.prisma.raw.gstTaxRule.count({ where: { companyId: req.user!.companyId } }),
        this.prisma.raw.gstReturn.findMany({ where: { companyId: req.user!.companyId }, take: 5 }),
      ]);
      return {
        success: true,
        data: {
          agent: body.agent,
          governance,
          summary: `Active HSN/SAC rules: ${rules}. Prepared/Filed GST returns: ${returns.length}. Return submission requires human approval.`,
          returns,
        },
      };
    }

    const budgets = await this.prisma.raw.budget.findMany({ where: { companyId: req.user!.companyId } });
    const overBudget = budgets.filter((b) => Number(b.utilizedAmount) > Number(b.allocatedAmount));
    return {
      success: true,
      data: {
        agent: body.agent,
        governance,
        summary: `Analyzed ${budgets.length} budgets; ${overBudget.length} budget(s) exceed allocation.`,
        overBudget,
      },
    };
  }
}
