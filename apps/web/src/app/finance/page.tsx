'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { BookOpen, Bot, Building, FileText, Landmark, Lock, Percent, RefreshCw } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

type FinTab = 'overview' | 'journals' | 'invoices' | 'budgets' | 'gst';

export default function FinancePage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<FinTab>('overview');
  const [trialBalance, setTrialBalance] = useState<{ accountId: string; code: string; name: string; accountType: string; totalDebit: number; totalCredit: number }[]>([]);
  const [statements, setStatements] = useState<{
    profitAndLoss: { totalRevenue: number; totalExpense: number; netProfit: number };
    balanceSheet: { totalAssets: number; totalLiabilities: number; totalEquity: number };
    cashFlow: { inflow: number; outflow: number; netCashFlow: number };
  } | null>(null);
  const [ageing, setAgeing] = useState<{
    accountsPayable: { totalOutstanding: number; days90Plus: number };
    accountsReceivable: { totalOutstanding: number; days90Plus: number };
  } | null>(null);
  const [journals, setJournals] = useState<{ id: string; entryNumber: string; narration: string; status: string }[]>([]);
  const [invoices, setInvoices] = useState<{ id: string; invoiceNumber: string; invoiceType: string; totalAmount: string | number; status: string }[]>([]);
  const [banks, setBanks] = useState<{ id: string; name: string; accountKind: string; currentBalance: string | number }[]>([]);
  const [budgets, setBudgets] = useState<{ id: string; fiscalYear: string; scopeType: string; allocatedAmount: string | number; utilizedAmount: string | number }[]>([]);
  const [assets, setAssets] = useState<{ id: string; assetCode: string; name: string; netBookValue: string | number; status: string }[]>([]);
  const [gstRules, setGstRules] = useState<{ id: string; hsnSacCode: string; description: string; gstRatePercent: string | number }[]>([]);
  const [gstRegs, setGstRegs] = useState<{ id: string; gstin: string; legalName: string; stateCode: string }[]>([]);
  const [gstReturns, setGstReturns] = useState<{ id: string; gstin: string; returnType: string; returnPeriod: string; netTaxPayable: string | number; status: string }[]>([]);
  const [aiOutput, setAiOutput] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Quick forms
  const [gstinInput, setGstinInput] = useState('29AABCA1234F1Z5');
  const [legalNameInput, setLegalNameInput] = useState('');
  const [periodInput, setPeriodInput] = useState('2026-12');
  const [assetName, setAssetName] = useState('');
  const [assetCost, setAssetCost] = useState('250000');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'gst') setActiveTab('gst');
      else if (tab === 'journals') setActiveTab('journals');
      else if (tab === 'invoices') setActiveTab('invoices');
      else if (tab === 'budgets') setActiveTab('budgets');
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!token) return;
    const [tb, st, ag, jrn, inv, bnk, bdg, fa, rules, regs, rets] = await Promise.all([
      apiFetch<typeof trialBalance>('/finance/reports/trial-balance', { token }).catch(() => []),
      apiFetch<NonNullable<typeof statements>>('/finance/reports/statements', { token }).catch(() => null),
      apiFetch<NonNullable<typeof ageing>>('/finance/reports/ageing', { token }).catch(() => null),
      apiFetch<typeof journals>('/finance/journals', { token }).catch(() => []),
      apiFetch<typeof invoices>('/finance/invoices', { token }).catch(() => []),
      apiFetch<typeof banks>('/finance/bank-accounts', { token }).catch(() => []),
      apiFetch<typeof budgets>('/finance/budgets', { token }).catch(() => []),
      apiFetch<typeof assets>('/finance/fixed-assets', { token }).catch(() => []),
      apiFetch<typeof gstRules>('/finance/gst-rules', { token }).catch(() => []),
      apiFetch<typeof gstRegs>('/finance/gst/registrations', { token }).catch(() => []),
      apiFetch<typeof gstReturns>('/finance/gst/returns', { token }).catch(() => []),
    ]);
    setTrialBalance(tb);
    if (st) setStatements(st);
    if (ag) setAgeing(ag);
    setJournals(jrn);
    setInvoices(inv);
    setBanks(bnk);
    setBudgets(bdg);
    setAssets(fa);
    setGstRules(rules);
    setGstRegs(regs);
    setGstReturns(rets);
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, success: string) => {
    setErr('');
    setMsg('');
    try {
      await fn();
      setMsg(success);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Finance, Accounting, GST &amp; Project Costing</h1>
            <p className="text-sm text-slate-500">
              Double-entry general ledger, financial statements, AP/AR ageing, budgets, fixed assets, and Indian GST compliance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        <div className="flex flex-wrap gap-4 border-b border-slate-200 pb-2 text-xs font-semibold">
          {([
            ['overview', 'Statements & Trial Balance'],
            ['journals', `Journals & Periods (${journals.length})`],
            ['invoices', `Invoices & Banks (${invoices.length})`],
            ['budgets', `Budgets & Fixed Assets (${assets.length})`],
            ['gst', `GST & Returns (${gstReturns.length})`],
          ] as [FinTab, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setActiveTab(k)}
              className={activeTab === k ? 'border-b-2 border-blueprint-600 pb-1 text-blueprint-600' : 'pb-1 text-slate-500 hover:text-slate-800'}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">Net Profit (P&amp;L)</div>
                <div className="mt-1 text-xl font-bold text-slate-900">₹{(statements?.profitAndLoss.netProfit ?? 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">Total Assets</div>
                <div className="mt-1 text-xl font-bold text-slate-900">₹{(statements?.balanceSheet.totalAssets ?? 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">AR Outstanding</div>
                <div className="mt-1 text-xl font-bold text-emerald-700">₹{(ageing?.accountsReceivable.totalOutstanding ?? 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">AP Outstanding</div>
                <div className="mt-1 text-xl font-bold text-amber-700">₹{(ageing?.accountsPayable.totalOutstanding ?? 0).toLocaleString('en-IN')}</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><BookOpen className="h-4 w-4 text-blueprint-600" /> Trial Balance ({trialBalance.length} accounts)</h2>
              {trialBalance.map((a) => (
                <div key={a.accountId} className="mt-2 flex justify-between border-b border-slate-100 pb-1">
                  <span>{a.code} — {a.name} ({a.accountType})</span>
                  <span className="font-mono">Dr ₹{a.totalDebit.toLocaleString('en-IN')} / Cr ₹{a.totalCredit.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'journals' && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-800"><Lock className="h-4 w-4 text-blueprint-600" /> Period Lock Control</div>
              <div className="flex gap-2">
                <input value={periodInput} onChange={(e) => setPeriodInput(e.target.value)} className="w-28 rounded border border-slate-200 px-2.5 py-1.5" />
                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      () => apiFetch('/finance/periods/lock', { method: 'POST', token, body: JSON.stringify({ periodCode: periodInput, startDate: `${periodInput}-01`, endDate: `${periodInput}-28`, isLocked: true }) }).then(() => undefined),
                      `Locked financial period ${periodInput}.`,
                    )
                  }
                  className="rounded bg-slate-800 px-3 py-1.5 font-semibold text-white"
                >
                  Lock Period
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
              <h2 className="text-sm font-bold text-slate-900">General Ledger Journals ({journals.length})</h2>
              {journals.map((j) => (
                <div key={j.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                  <span>{j.entryNumber} — {j.narration} [{j.status}]</span>
                  {j.status === 'POSTED' && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/finance/journals/${j.id}/reverse`, { method: 'POST', token }).then(() => undefined), `Contra reversal posted for ${j.entryNumber}.`)}
                      className="rounded bg-amber-100 px-2.5 py-1 font-semibold text-amber-800"
                    >
                      Reverse
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'invoices' && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><FileText className="h-4 w-4 text-blueprint-600" /> Invoices &amp; RA Bills ({invoices.length})</h2>
              {invoices.map((i) => <p key={i.id} className="mt-2">{i.invoiceNumber} ({i.invoiceType}) — ₹{Number(i.totalAmount).toLocaleString('en-IN')} [{i.status}]</p>)}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Landmark className="h-4 w-4 text-blueprint-600" /> Bank &amp; Cash Accounts ({banks.length})</h2>
              {banks.map((b) => <p key={b.id} className="mt-2">{b.name} ({b.accountKind}) — ₹{Number(b.currentBalance).toLocaleString('en-IN')}</p>)}
            </div>
          </div>
        )}

        {activeTab === 'budgets' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiFetch('/finance/fixed-assets', { method: 'POST', token, body: JSON.stringify({ name: assetName, category: 'MACHINERY', acquisitionDate: new Date().toISOString(), acquisitionCost: Number(assetCost) }) }).then(() => setAssetName('')),
                  'Fixed asset registered.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={assetName} onChange={(e) => setAssetName(e.target.value)} required placeholder="Fixed Asset Name (e.g. Tower Crane)" className="min-w-[200px] flex-1 rounded border border-slate-200 px-3 py-2" />
              <input type="number" value={assetCost} onChange={(e) => setAssetCost(e.target.value)} className="w-32 rounded border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded bg-blueprint-600 px-4 py-2 font-semibold text-white">Register Asset</button>
            </form>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-bold">Budgets ({budgets.length})</h2>
                {budgets.map((b) => <p key={b.id} className="mt-2">{b.fiscalYear} ({b.scopeType}) — Allocated ₹{Number(b.allocatedAmount).toLocaleString('en-IN')}</p>)}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-bold"><Building className="h-4 w-4 text-blueprint-600" /> Fixed Assets ({assets.length})</h2>
                {assets.map((fa) => (
                  <div key={fa.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-1">
                    <span>{fa.assetCode} — {fa.name} (NBV ₹{Number(fa.netBookValue).toLocaleString('en-IN')})</span>
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/finance/fixed-assets/${fa.id}/depreciate`, { method: 'POST', token }).then(() => undefined), `Depreciation posted for ${fa.assetCode}.`)}
                      className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700"
                    >
                      Depreciate
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'gst' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiFetch('/finance/gst/registrations', { method: 'POST', token, body: JSON.stringify({ gstin: gstinInput, stateCode: gstinInput.slice(0, 2), legalName: legalNameInput || 'Registered Entity' }) }).then(() => setLegalNameInput('')),
                  'GSTIN registration saved.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={gstinInput} onChange={(e) => setGstinInput(e.target.value)} required placeholder="GSTIN" className="w-48 rounded border border-slate-200 px-3 py-2 font-mono" />
              <input value={legalNameInput} onChange={(e) => setLegalNameInput(e.target.value)} placeholder="Legal Name" className="min-w-[180px] flex-1 rounded border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded bg-blueprint-600 px-4 py-2 font-semibold text-white">Add GSTIN</button>
              <button
                type="button"
                onClick={() =>
                  void runAction(
                    () => apiFetch('/finance/gst/returns/prepare', { method: 'POST', token, body: JSON.stringify({ gstin: gstRegs[0]?.gstin ?? gstinInput, returnType: 'GSTR3B', returnPeriod: periodInput }) }).then(() => undefined),
                    `Prepared GSTR-3B for ${periodInput}.`,
                  )
                }
                className="rounded bg-slate-800 px-4 py-2 font-semibold text-white"
              >
                Prepare GSTR-3B
              </button>
              <button
                type="button"
                onClick={() => void apiFetch<{ summary: string }>('/finance/ai/run', { method: 'POST', token, body: JSON.stringify({ agent: 'GST_COMPLIANCE_AI' }) }).then((r) => setAiOutput(r.summary))}
                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-2 font-semibold text-white"
              >
                <Bot className="h-3.5 w-3.5" /> GST AI Audit
              </button>
            </form>

            {aiOutput && <div className="rounded-lg border border-blueprint-200 bg-blueprint-50 px-4 py-2 font-semibold text-blueprint-900">{aiOutput}</div>}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Percent className="h-4 w-4 text-blueprint-600" /> GST HSN/SAC Rules ({gstRules.length})</h2>
                {gstRules.map((g) => <p key={g.id} className="mt-2 font-mono">{g.hsnSacCode} — {g.description} ({Number(g.gstRatePercent)}%)</p>)}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-slate-900">GST Returns ({gstReturns.length})</h2>
                {gstReturns.map((r) => (
                  <div key={r.id} className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span>{r.returnType} ({r.returnPeriod}) — Payable ₹{Number(r.netTaxPayable).toLocaleString('en-IN')} [{r.status}]</span>
                    <div className="flex gap-1.5">
                      {r.status === 'PREPARED' && (
                        <button type="button" onClick={() => void runAction(() => apiFetch(`/finance/gst/returns/${r.id}/approve`, { method: 'POST', token }).then(() => undefined), 'GST Return approved.')} className="rounded bg-amber-600 px-2 py-0.5 font-semibold text-white">Approve</button>
                      )}
                      {r.status === 'APPROVED' && (
                        <button type="button" onClick={() => void runAction(() => apiFetch(`/finance/gst/returns/${r.id}/submit`, { method: 'POST', token }).then(() => undefined), 'GST Return filed.')} className="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white">Submit</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
