'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/shell/AppShell';
import { CheckCircle2, ClipboardCheck, MapPin, Plus, Smartphone, Truck, Users } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface SiteRow { id: string; code: string; name: string; location: string; projectId: string; }
interface DprRow { id: string; dprNumber: string; reportDate: string; weather: string; siteConditions: string; status: string; }
interface WorkerRow { id: string; workerCode: string; fullName: string; category: string; contractorName?: string | null; dailyWageRate: string | number; }
interface EquipRow { id: string; assetCode: string; name: string; category: string; status: string; }

export default function SiteOperationsPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<'Sites' | 'DPR' | 'Labour' | 'Equipment'>('DPR');
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [dprs, setDprs] = useState<DprRow[]>([]);
  const [workers, setWorkers] = useState<WorkerRow[]>([]);
  const [equipment, setEquipment] = useState<EquipRow[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Form states
  const [siteName, setSiteName] = useState('');
  const [siteCode, setSiteCode] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [projectId, setProjectId] = useState('');

  const [dprSiteId, setDprSiteId] = useState('');
  const [weather, setWeather] = useState('Clear (29°C)');
  const [siteConditions, setSiteConditions] = useState('Dry & Accessible');
  const [remarks, setRemarks] = useState('');

  const [workerName, setWorkerName] = useState('');
  const [workerCat, setWorkerCat] = useState('MASON');
  const [workerWage, setWorkerWage] = useState('850');

  const [eqName, setEqName] = useState('');
  const [eqCat, setEqCat] = useState('Concrete / Lifting');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'labour') setActiveTab('Labour');
      else if (tab === 'equipment') setActiveTab('Equipment');
      else if (tab === 'sites') setActiveTab('Sites');
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [p, s, d, w, eq] = await Promise.all([
        apiFetch<{ id: string; code: string; name: string }[]>('/projects', { token }),
        apiFetch<SiteRow[]>('/site/sites', { token }),
        apiFetch<DprRow[]>('/site/dprs', { token }),
        apiFetch<WorkerRow[]>('/site/labour/workers', { token }),
        apiFetch<EquipRow[]>('/site/equipment', { token }),
      ]);
      setProjects(p);
      setSites(s);
      setDprs(d);
      setWorkers(w);
      setEquipment(eq);
      if (p.length > 0 && !projectId) setProjectId(p[0].id);
      if (s.length > 0 && !dprSiteId) setDprSiteId(s[0].id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load site data');
    }
  }, [token, projectId, dprSiteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const createSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/site/sites', {
        method: 'POST',
        token,
        body: JSON.stringify({ projectId, code: siteCode, name: siteName, location: siteLocation }),
      });
      setSiteName('');
      setSiteCode('');
      setSiteLocation('');
      setMsg('Project Site created.');
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create site');
    }
  };

  const submitDpr = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const targetSite = sites.find((s) => s.id === dprSiteId) ?? sites[0];
    if (!targetSite) {
      setErr('Create a Site first under the Sites tab.');
      return;
    }
    try {
      await apiFetch('/site/dprs', {
        method: 'POST',
        token,
        body: JSON.stringify({
          projectId: targetSite.projectId,
          siteId: targetSite.id,
          reportDate: new Date().toISOString(),
          weather,
          siteConditions,
          manpowerSummaryJson: { total: workers.length },
          workCompletedJson: [{ description: remarks || 'Daily site execution' }],
          qtyCompletedJson: [],
          materialsConsumedJson: [],
          equipmentUsedJson: [],
          remarks,
        }),
      });
      setRemarks('');
      setMsg('DPR submitted.');
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to submit DPR');
    }
  };

  const approveDpr = async (id: string) => {
    await apiFetch(`/site/dprs/${id}/approve`, { method: 'POST', token });
    setMsg('DPR approved.');
    await loadData();
  };

  const addWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/site/labour/workers', {
      method: 'POST',
      token,
      body: JSON.stringify({ fullName: workerName, category: workerCat, dailyWageRate: Number(workerWage || 700) }),
    });
    setWorkerName('');
    setMsg('Worker registered.');
    await loadData();
  };

  const markPresent = async (workerId: string) => {
    const siteId = dprSiteId || sites[0]?.id;
    if (!siteId) {
      setErr('Create a Site first to mark attendance.');
      return;
    }
    await apiFetch('/site/labour/attendance', {
      method: 'POST',
      token,
      body: JSON.stringify({ siteId, workerId, attendanceDate: new Date().toISOString(), status: 'PRESENT' }),
    });
    setMsg('Attendance marked PRESENT for today.');
  };

  const addEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/site/equipment', {
      method: 'POST',
      token,
      body: JSON.stringify({ name: eqName, category: eqCat, assignedSiteId: dprSiteId || undefined }),
    });
    setEqName('');
    setMsg('Equipment registered.');
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Site Operations &amp; Field Management</h1>
            <p className="text-sm text-slate-500">Manage sites, Daily Progress Reports (DPR), labour muster, and equipment.</p>
          </div>
          <Link href="/field" className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
            <Smartphone className="h-4 w-4" /> Open Mobile Field &amp; Offline Mode
          </Link>
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        <div className="flex gap-4 border-b border-slate-200 pb-2 text-xs font-semibold">
          {(['Sites', 'DPR', 'Labour', 'Equipment'] as const).map((t) => (
            <button key={t} onClick={() => setActiveTab(t)} className={`pb-1 ${activeTab === t ? 'border-b-2 border-blueprint-600 text-blueprint-600' : 'text-slate-500'}`}>
              {t} ({t === 'Sites' ? sites.length : t === 'DPR' ? dprs.length : t === 'Labour' ? workers.length : equipment.length})
            </button>
          ))}
        </div>

        {activeTab === 'Sites' && (
          <div className="space-y-4">
            <form onSubmit={createSite} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-5 text-xs">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
              <input value={siteCode} onChange={(e) => setSiteCode(e.target.value)} required placeholder="Site Code (SITE-A)" className="rounded-lg border border-slate-200 px-3 py-2" />
              <input value={siteName} onChange={(e) => setSiteName(e.target.value)} required placeholder="Site Name" className="rounded-lg border border-slate-200 px-3 py-2" />
              <input value={siteLocation} onChange={(e) => setSiteLocation(e.target.value)} required placeholder="Location" className="rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-blueprint-600 px-3 py-2 font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Add Site</button>
            </form>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {sites.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
                  <span className="font-mono font-bold text-blueprint-600">{s.code}</span>
                  <h3 className="mt-1 flex items-center gap-1.5 text-sm font-bold"><MapPin className="h-4 w-4 text-slate-400" /> {s.name}</h3>
                  <p className="mt-1 text-slate-500">{s.location}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'DPR' && (
          <div className="space-y-4">
            <form onSubmit={submitDpr} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4 text-xs">
              <select value={dprSiteId} onChange={(e) => setDprSiteId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                {sites.length === 0 ? <option value="">Create a Site first</option> : sites.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
              <input value={weather} onChange={(e) => setWeather(e.target.value)} placeholder="Weather" className="rounded-lg border border-slate-200 px-3 py-2" />
              <input value={siteConditions} onChange={(e) => setSiteConditions(e.target.value)} placeholder="Site Conditions" className="rounded-lg border border-slate-200 px-3 py-2" />
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Work Completed / Remarks" className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-3" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Submit DPR</button>
            </form>

            {dprs.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
                <div>
                  <p className="flex items-center gap-1.5 font-bold text-slate-900"><ClipboardCheck className="h-4 w-4 text-blueprint-600" /> {d.dprNumber}</p>
                  <p className="text-slate-500">{new Date(d.reportDate).toLocaleDateString()} • {d.weather} • {d.siteConditions}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold">{d.status}</span>
                  {d.status !== 'APPROVED' && (
                    <button onClick={() => approveDpr(d.id)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"><CheckCircle2 className="h-3 w-3" /> Approve</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Labour' && (
          <div className="space-y-4">
            <form onSubmit={addWorker} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
              <input value={workerName} onChange={(e) => setWorkerName(e.target.value)} required placeholder="Worker Full Name" className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <select value={workerCat} onChange={(e) => setWorkerCat(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                <option value="MASON">Mason</option>
                <option value="BAR_BENDER">Bar Bender</option>
                <option value="CARPENTER">Carpenter</option>
                <option value="HELPER">Helper</option>
              </select>
              <input type="number" value={workerWage} onChange={(e) => setWorkerWage(e.target.value)} placeholder="Daily Wage ₹" className="w-28 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Register Worker</button>
            </form>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold"><Users className="h-4 w-4 text-blueprint-600" /> Workforce &amp; Muster</h2>
              {workers.map((w) => (
                <div key={w.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span>{w.workerCode} — {w.fullName} ({w.category}) • ₹{Number(w.dailyWageRate)}/day</span>
                  <button onClick={() => markPresent(w.id)} className="rounded bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100">Mark Present</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'Equipment' && (
          <div className="space-y-4">
            <form onSubmit={addEquipment} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
              <input value={eqName} onChange={(e) => setEqName(e.target.value)} required placeholder="Equipment Name (e.g. Tower Crane 12T)" className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <input value={eqCat} onChange={(e) => setEqCat(e.target.value)} placeholder="Category" className="rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Add Equipment</button>
            </form>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold"><Truck className="h-4 w-4 text-blueprint-600" /> Equipment Register</h2>
              {equipment.map((eq) => <p key={eq.id} className="mt-2">{eq.assetCode} — {eq.name} ({eq.category}) [{eq.status}]</p>)}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
