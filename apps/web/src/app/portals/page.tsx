'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { AlertCircle, Bot, Building2, CheckCircle2, FileCheck, HardHat, Shield } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

const TABS = ['Client Portal', 'Contractor Portal', 'Handover & DLP'] as const;

export default function PortalsAndHandoverPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Client Portal');
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [handovers, setHandovers] = useState<
    { id: string; handoverNumber: string; status: string; checklists: { id: string; title: string; status: string; isMandatory: boolean }[]; dlp?: { id: string; durationMonths: number; endDate: string; status: string } }[]
  >([]);
  const [snags, setSnags] = useState<{ id: string; defectNumber: string; locationPath: string; severity: string; status: string; description: string }[]>([]);
  const [retentions, setRetentions] = useState<{ id: string; recordKind: string; referenceNo: string; amount: string | number; status: string }[]>([]);
  const [snagLocation, setSnagLocation] = useState('');
  const [snagDesc, setSnagDesc] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'handover') setActiveTab('Handover & DLP');
      else if (tab === 'contractor') setActiveTab('Contractor Portal');
    }
  }, []);

  const loadHandover = useCallback(async () => {
    if (!token) return;
    const [prjs, hnds, sngs, rets] = await Promise.all([
      apiFetch<typeof projects>('/projects', { token }).catch(() => []),
      apiFetch<typeof handovers>('/handover/records', { token }).catch(() => []),
      apiFetch<typeof snags>('/handover/snags', { token }).catch(() => []),
      apiFetch<typeof retentions>('/handover/retentions', { token }).catch(() => []),
    ]);
    setProjects(prjs);
    setHandovers(hnds);
    setSnags(sngs);
    setRetentions(rets);
  }, [token]);

  useEffect(() => {
    void loadHandover();
  }, [loadHandover]);

  const runAction = async (fn: () => Promise<void>, success: string) => {
    setErr('');
    setMsg('');
    try {
      await fn();
      setMsg(success);
      await loadHandover();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">External Portals, Handover &amp; DLP</h1>
          <p className="text-sm text-slate-500">
            Scoped external access for Clients and Subcontractors, plus Project Handover, Snag Lists, DLP, and Retention Release Governance.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === tab
                  ? 'border-blueprint-600 text-blueprint-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        {activeTab === 'Client Portal' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-blueprint-600" />
              Scoped Client View
            </h2>
            <p className="mt-2 text-xs text-slate-600">
              Active Projects: <strong>{projects.length}</strong> • Handovers Initiated: <strong>{handovers.length}</strong>
            </p>
          </div>
        )}

        {activeTab === 'Contractor Portal' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <HardHat className="h-4 w-4 text-blueprint-600" />
              Scoped Subcontractor View
            </h2>
            <p className="mt-2 text-xs text-slate-600">
              Open Snags Assigned: <strong>{snags.filter((s) => s.status !== 'CLOSED').length}</strong> • Held Retentions/BGs: <strong>{retentions.filter((r) => r.status === 'HELD').length}</strong>
            </p>
          </div>
        )}

        {activeTab === 'Handover & DLP' && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <FileCheck className="h-4 w-4 text-blueprint-600" /> Handover, Snags, DLP &amp; Retention Control
              </div>
              <div className="flex gap-2">
                {projects[0] && (
                  <button
                    type="button"
                    onClick={() => void runAction(() => apiFetch('/handover/records', { method: 'POST', token, body: JSON.stringify({ projectId: projects[0].id }) }).then(() => undefined), 'Handover checklist initiated.')}
                    className="rounded bg-blueprint-600 px-3 py-1.5 font-semibold text-white"
                  >
                    + Initiate Handover
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void apiFetch<{ summary: string }>('/handover/ai/run', { method: 'POST', token }).then((r) => setAiSummary(r.summary))}
                  className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                >
                  <Bot className="h-3.5 w-3.5" /> Handover &amp; DLP AI
                </button>
              </div>
            </div>

            {aiSummary && <div className="rounded-lg border border-blueprint-200 bg-blueprint-50 px-4 py-2 font-semibold text-blueprint-900">{aiSummary}</div>}

            {handovers.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{h.handoverNumber} [{h.status}]</span>
                  {h.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/handover/records/${h.id}/finalize`, { method: 'POST', token, body: JSON.stringify({ dlpDurationMonths: 12 }) }).then(() => undefined), `Handover ${h.handoverNumber} finalized & DLP started.`)}
                      className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                    >
                      Finalize &amp; Start DLP
                    </button>
                  )}
                </div>
                {h.checklists.map((c) => (
                  <div key={c.id} className="flex items-center justify-between border-b border-slate-100 py-1">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className={`h-3.5 w-3.5 ${c.status === 'COMPLETED' ? 'text-emerald-600' : 'text-slate-300'}`} />
                      {c.title} [{c.status}]
                    </span>
                    {c.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/handover/checklists/${c.id}/complete`, { method: 'POST', token, body: JSON.stringify({ status: 'COMPLETED' }) }).then(() => undefined), 'Checklist item verified.')}
                        className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700"
                      >
                        Mark Complete
                      </button>
                    )}
                  </div>
                ))}
                {h.dlp && (
                  <div className="pt-1 text-slate-600">
                    DLP: {h.dlp.durationMonths} Months (Ends {h.dlp.endDate.slice(0, 10)}) [{h.dlp.status}]
                  </div>
                )}
              </div>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!projects[0]) return;
                void runAction(
                  () => apiFetch('/handover/snags', { method: 'POST', token, body: JSON.stringify({ projectId: projects[0].id, locationPath: snagLocation, category: 'CIVIL', description: snagDesc }) }).then(() => { setSnagLocation(''); setSnagDesc(''); }),
                  'Snag registered.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={snagLocation} onChange={(e) => setSnagLocation(e.target.value)} required placeholder="Location (e.g. Tower A / Floor 3 / Flat 302)" className="w-64 rounded border border-slate-200 px-3 py-2" />
              <input value={snagDesc} onChange={(e) => setSnagDesc(e.target.value)} required placeholder="Snag / Defect Description" className="min-w-[200px] flex-1 rounded border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded bg-rose-600 px-4 py-2 font-semibold text-white">Log Snag</button>
            </form>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-bold"><AlertCircle className="h-4 w-4 text-rose-600" /> Snags &amp; Defects ({snags.length})</h3>
                {snags.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span>{s.defectNumber} — {s.locationPath}: {s.description} [{s.status}]</span>
                    {s.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/handover/snags/${s.id}/transition`, { method: 'POST', token, body: JSON.stringify({ status: 'CLOSED' }) }).then(() => undefined), `Closed ${s.defectNumber}.`)}
                        className="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white"
                      >
                        Close
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-bold"><Shield className="h-4 w-4 text-blueprint-600" /> Retention &amp; Security Guarantees ({retentions.length})</h3>
                {retentions.map((r) => (
                  <div key={r.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span>{r.recordKind} ({r.referenceNo}) — ₹{Number(r.amount).toLocaleString('en-IN')} [{r.status}]</span>
                    {r.status === 'HELD' && (
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/handover/retentions/${r.id}/release`, { method: 'POST', token, body: JSON.stringify({ defectCleared: true, financeCleared: true }) }).then(() => undefined), `Retention ${r.referenceNo} released.`)}
                        className="rounded bg-blueprint-600 px-2 py-0.5 font-semibold text-white"
                      >
                        Authorize Release
                      </button>
                    )}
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
