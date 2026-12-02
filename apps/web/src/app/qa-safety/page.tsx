'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { CheckCircle2, ClipboardCheck, HardHat, Plus, ShieldAlert } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

export default function QaSafetyPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<'quality' | 'safety' | 'compliance'>('quality');
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [inspections, setInspections] = useState<{ id: string; inspectionNumber: string; title: string; status: string }[]>([]);
  const [permits, setPermits] = useState<{ id: string; permitNumber: string; permitType: string; status: string }[]>([]);
  const [compliance, setCompliance] = useState<{ id: string; category: string; title: string; status: string }[]>([]);
  const [msg, setMsg] = useState('');

  // Forms
  const [inspTitle, setInspTitle] = useState('');
  const [permitType, setPermitType] = useState('HEIGHT_WORK');
  const [compTitle, setCompTitle] = useState('');
  const [compRef, setCompRef] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'safety') setActiveTab('safety');
      else if (tab === 'compliance') setActiveTab('compliance');
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [prj, ins, pmt, cmp] = await Promise.all([
        apiFetch<typeof projects>('/projects', { token }),
        apiFetch<typeof inspections>('/qa/inspections', { token }),
        apiFetch<typeof permits>('/safety/permits', { token }),
        apiFetch<typeof compliance>('/compliance/records', { token }),
      ]);
      setProjects(prj);
      setInspections(ins);
      setPermits(pmt);
      setCompliance(cmp);
    } catch {
      // handled gracefully
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const addInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projects[0]) return;
    await apiFetch('/qa/inspections', { method: 'POST', token, body: JSON.stringify({ projectId: projects[0].id, inspectionType: 'ITP', title: inspTitle }) });
    setInspTitle('');
    setMsg('Quality Inspection created.');
    await loadData();
  };

  const certifyInspection = async (id: string) => {
    await apiFetch(`/qa/inspections/${id}/certify`, { method: 'POST', token, body: JSON.stringify({ result: 'PASS' }) });
    setMsg('Quality Inspection certified by human specialist.');
    await loadData();
  };

  const addPermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projects[0]) return;
    await apiFetch('/safety/permits', { method: 'POST', token, body: JSON.stringify({ projectId: projects[0].id, permitType }) });
    setMsg('Safety Permit created.');
    await loadData();
  };

  const approvePermit = async (id: string) => {
    await apiFetch(`/safety/permits/${id}/approve`, { method: 'POST', token, body: JSON.stringify({}) });
    setMsg('Safety Permit approved.');
    await loadData();
  };

  const addCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/compliance/records', { method: 'POST', token, body: JSON.stringify({ category: 'STATUTORY', title: compTitle, referenceNo: compRef, ownerName: 'Site EHS' }) });
    setCompTitle('');
    setCompRef('');
    setMsg('Compliance record added.');
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quality (QA/QC), Safety (EHS) &amp; Compliance</h1>
          <p className="text-sm text-slate-500">Live inspections, safety permits, and compliance register with human specialist sign-off.</p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span><strong>Specialist Sign-Off Control:</strong> AI can never independently certify structural safety, construction quality, or worker safety.</span>
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        <div className="flex gap-4 border-b border-slate-200 pb-2 text-xs font-semibold">
          <button onClick={() => setActiveTab('quality')} className={activeTab === 'quality' ? 'border-b-2 border-blueprint-600 pb-1 text-blueprint-600' : 'text-slate-500'}>Quality Inspections ({inspections.length})</button>
          <button onClick={() => setActiveTab('safety')} className={activeTab === 'safety' ? 'border-b-2 border-blueprint-600 pb-1 text-blueprint-600' : 'text-slate-500'}>Safety Permits ({permits.length})</button>
          <button onClick={() => setActiveTab('compliance')} className={activeTab === 'compliance' ? 'border-b-2 border-blueprint-600 pb-1 text-blueprint-600' : 'text-slate-500'}>Compliance Register ({compliance.length})</button>
        </div>

        {activeTab === 'quality' && (
          <div className="space-y-4 text-xs">
            <form onSubmit={addInspection} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <input value={inspTitle} onChange={(e) => setInspTitle(e.target.value)} required placeholder="New Inspection Title (e.g. M40 Cube Test)" className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Add Inspection</button>
            </form>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ClipboardCheck className="h-4 w-4 text-blueprint-600" /> Quality Inspections</h2>
              {inspections.map((i) => (
                <div key={i.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span>{i.inspectionNumber} — {i.title} ({i.status})</span>
                  {i.status !== 'CERTIFIED' && (
                    <button onClick={() => certifyInspection(i.id)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-white"><CheckCircle2 className="h-3 w-3" /> Sign Off</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'safety' && (
          <div className="space-y-4 text-xs">
            <form onSubmit={addPermit} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <select value={permitType} onChange={(e) => setPermitType(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                <option value="HEIGHT_WORK">Height Work</option>
                <option value="HOT_WORK">Hot Work</option>
                <option value="CRANE_LIFT">Crane Lift</option>
                <option value="EXCAVATION">Excavation</option>
              </select>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Issue Permit</button>
            </form>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><HardHat className="h-4 w-4 text-blueprint-600" /> Safety Permits (PTW)</h2>
              {permits.map((p) => (
                <div key={p.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span>{p.permitNumber} ({p.permitType}) — {p.status}</span>
                  {p.status === 'DRAFT' && (
                    <button onClick={() => approvePermit(p.id)} className="rounded bg-emerald-600 px-2.5 py-1 text-white">Approve</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'compliance' && (
          <div className="space-y-4 text-xs">
            <form onSubmit={addCompliance} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <input value={compTitle} onChange={(e) => setCompTitle(e.target.value)} required placeholder="Compliance Title" className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <input value={compRef} onChange={(e) => setCompRef(e.target.value)} required placeholder="Reference #" className="w-40 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Add Record</button>
            </form>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Compliance Register</h2>
              {compliance.map((c) => <p key={c.id} className="mt-2">{c.category} — {c.title} [{c.status}]</p>)}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
