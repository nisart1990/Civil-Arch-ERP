'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Calculator, CheckCircle2, FileSpreadsheet, Gavel, Lock, Plus, Ruler, Scale } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

const TABS = ['BOQ & QTO', 'Rate Analysis', 'Estimates', 'Tenders', 'Contracts & MB'] as const;

interface BoqItemRow {
  id: string;
  itemCode: string;
  description: string;
  unit: string;
  quantity: string | number;
  rate: string | number;
  amount: string | number;
  isAiExtracted: boolean;
  aiReviewedById?: string | null;
}

interface BoqRow {
  id: string;
  boqNumber: string;
  title: string;
  versionNumber: number;
  status: string;
  isApprovedLocked: boolean;
  sections: { id: string; title: string; items: BoqItemRow[] }[];
}

export default function BoqEstimationPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('BOQ & QTO');
  const [boqs, setBoqs] = useState<BoqRow[]>([]);
  const [estimates, setEstimates] = useState<{ id: string; estimateNumber: string; estimateType: string; totalEstimate: string | number; status: string }[]>([]);
  const [tenders, setTenders] = useState<{ id: string; tenderNumber: string; title: string; status: string; bids: { id: string; bidderName: string; commercialTotal: string | number; isRecommended: boolean }[] }[]>([]);
  const [contracts, setContracts] = useState<{ id: string; contractNumber: string; contractorName: string; contractValue: string | number; status: string }[]>([]);
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [newBoqTitle, setNewBoqTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [msg, setMsg] = useState('');

  // QTO & Rate Analysis live calculators
  const [qtoL, setQtoL] = useState(12.5);
  const [qtoW, setQtoW] = useState(8);
  const [qtoH, setQtoH] = useState(0.2);
  const [matCost, setMatCost] = useState(4000);
  const [labCost, setLabCost] = useState(1200);

  const loadAll = useCallback(async () => {
    if (!token) return;
    const [b, e, t, c, p] = await Promise.all([
      apiFetch<BoqRow[]>('/boq', { token }),
      apiFetch<typeof estimates>('/boq/estimates', { token }),
      apiFetch<typeof tenders>('/boq/tenders', { token }),
      apiFetch<typeof contracts>('/boq/contracts', { token }),
      apiFetch<{ id: string; code: string; name: string }[]>('/projects', { token }),
    ]);
    setBoqs(b);
    setEstimates(e);
    setTenders(t);
    setContracts(c);
    setProjects(p);
    if (p.length > 0 && !projectId) setProjectId(p[0].id);
  }, [token, projectId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createBoq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !newBoqTitle.trim()) return;
    await apiFetch('/boq', { method: 'POST', token, body: JSON.stringify({ projectId, title: newBoqTitle }) });
    setNewBoqTitle('');
    setMsg('BOQ created.');
    await loadAll();
  };

  const approveBoq = async (boqId: string) => {
    await apiFetch(`/boq/${boqId}/approve`, { method: 'POST', token });
    setMsg('BOQ approved & locked.');
    await loadAll();
  };

  const activeBoq = boqs[0];

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">BOQ, Estimation &amp; Tendering</h1>
            <p className="text-sm text-slate-500">Decimal-exact BOQ versions, QTO, Rate Analysis, Estimates, Tenders, and Contracts.</p>
          </div>
          {activeBoq && !activeBoq.isApprovedLocked && (
            <button onClick={() => approveBoq(activeBoq.id)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Lock {activeBoq.boqNumber}
            </button>
          )}
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
          {TABS.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold ${activeTab === tab ? 'border-blueprint-600 text-blueprint-600' : 'border-transparent text-slate-500'}`}>
              {tab}
            </button>
          ))}
        </div>

        {activeTab === 'BOQ & QTO' && (
          <div className="space-y-6">
            <form onSubmit={createBoq} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
              <input value={newBoqTitle} onChange={(e) => setNewBoqTitle(e.target.value)} required placeholder="New BOQ Title" className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">
                <Plus className="h-3.5 w-3.5" /> Create BOQ
              </button>
            </form>

            {boqs.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono font-bold text-blueprint-600">{b.boqNumber} v{b.versionNumber}</span>
                    <h2 className="text-sm font-bold text-slate-900">{b.title}</h2>
                  </div>
                  {b.isApprovedLocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800"><Lock className="h-3 w-3" /> LOCKED</span>
                  ) : (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-700">{b.status}</span>
                  )}
                </div>
                <table className="mt-3 w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Code</th><th className="py-2">Description</th><th className="py-2">Unit</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Amount</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {b.sections.flatMap((s) => s.items).map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 font-mono font-semibold">{item.itemCode}</td>
                        <td className="py-2">{item.description}</td>
                        <td className="py-2">{item.unit}</td>
                        <td className="py-2 text-right font-mono">{Number(item.quantity).toFixed(2)}</td>
                        <td className="py-2 text-right font-mono">₹{Number(item.rate).toLocaleString('en-IN')}</td>
                        <td className="py-2 text-right font-mono font-semibold">₹{Number(item.amount).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Ruler className="h-4 w-4 text-blueprint-600" /> QTO Volume Calculator</h2>
              <div className="mt-3 grid grid-cols-4 gap-3">
                <input type="number" step="0.01" value={qtoL} onChange={(e) => setQtoL(Number(e.target.value))} className="rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
                <input type="number" step="0.01" value={qtoW} onChange={(e) => setQtoW(Number(e.target.value))} className="rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
                <input type="number" step="0.01" value={qtoH} onChange={(e) => setQtoH(Number(e.target.value))} className="rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
                <div className="rounded bg-blueprint-50 px-3 py-1.5 font-mono font-bold text-blueprint-800">{(qtoL * qtoW * qtoH).toFixed(4)} Cum</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Rate Analysis' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Calculator className="h-4 w-4 text-blueprint-600" /> Quick Unit Rate Analysis</h2>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <label>Material (₹)<input type="number" value={matCost} onChange={(e) => setMatCost(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono" /></label>
              <label>Labour (₹)<input type="number" value={labCost} onChange={(e) => setLabCost(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono" /></label>
              <div className="rounded-lg bg-slate-50 p-3 font-mono font-bold">Total (+20% OH/Profit): ₹{((matCost + labCost) * 1.2).toFixed(2)}</div>
            </div>
          </div>
        )}

        {activeTab === 'Estimates' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><FileSpreadsheet className="h-4 w-4 text-blueprint-600" /> Project Estimates ({estimates.length})</h2>
            {estimates.map((e) => <p key={e.id} className="mt-2 font-mono">{e.estimateNumber} ({e.estimateType}) — ₹{Number(e.totalEstimate).toLocaleString('en-IN')} [{e.status}]</p>)}
          </div>
        )}

        {activeTab === 'Tenders' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Gavel className="h-4 w-4 text-blueprint-600" /> Tenders ({tenders.length})</h2>
            {tenders.map((t) => <p key={t.id} className="mt-2">{t.tenderNumber} — {t.title} ({t.bids.length} bids)</p>)}
          </div>
        )}

        {activeTab === 'Contracts & MB' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Scale className="h-4 w-4 text-blueprint-600" /> Contracts ({contracts.length})</h2>
            {contracts.map((c) => <p key={c.id} className="mt-2">{c.contractNumber} — {c.contractorName} (₹{Number(c.contractValue).toLocaleString('en-IN')})</p>)}
          </div>
        )}
      </div>
    </AppShell>
  );
}
