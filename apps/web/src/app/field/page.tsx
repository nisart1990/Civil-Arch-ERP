'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { CheckCircle2, CloudOff, RefreshCw, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

type FieldEntityType = 'DPR' | 'ATTENDANCE' | 'INSPECTION' | 'MEASUREMENT' | 'MATERIAL_REQUEST' | 'INCIDENT';

interface QueuedMutation {
  clientMutationId: string;
  entityType: FieldEntityType;
  summary: string;
  createdAt: string;
  status: 'QUEUED_OFFLINE' | 'SYNCED' | 'DUPLICATE_IGNORED' | 'CONFLICT' | 'REJECTED_AUTH';
}

const STORAGE_KEY = 'civilarch_field_offline_queue_v1';

export default function MobileFieldOfflinePage() {
  const { token } = useAuth();
  const [isOffline, setIsOffline] = useState(true);
  const [entityType, setEntityType] = useState<FieldEntityType>('DPR');
  const [summary, setSummary] = useState('');
  const [queue, setQueue] = useState<QueuedMutation[]>([]);
  const [syncBanner, setSyncBanner] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setQueue(JSON.parse(saved) as QueuedMutation[]);
    } catch {
      // ignore
    }
  }, []);

  const persistQueue = (next: QueuedMutation[]) => {
    setQueue(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const saveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    const item: QueuedMutation = {
      clientMutationId: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityType,
      summary: summary.trim(),
      createdAt: new Date().toLocaleTimeString(),
      status: 'QUEUED_OFFLINE',
    };
    const next = [item, ...queue];
    persistQueue(next);
    setSummary('');
    if (!isOffline && token) {
      await syncBatch(next);
    } else {
      setSyncBanner('Saved to offline queue. Switch to Online and click Sync Now when ready.');
    }
  };

  const syncBatch = async (currentQueue: QueuedMutation[]) => {
    const pending = currentQueue.filter((q) => q.status === 'QUEUED_OFFLINE');
    if (pending.length === 0) return;

    const res = await apiFetch<{ results: { clientMutationId: string; status: QueuedMutation['status'] }[] }>(
      '/site/sync/batch',
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          deviceId: 'web-mobile-field',
          mutations: pending.map((p) => ({
            clientMutationId: p.clientMutationId,
            entityType: p.entityType,
            payload: { summary: p.summary, status: 'SUBMITTED' },
          })),
        }),
      },
    );

    const statusMap = new Map(res.results.map((r) => [r.clientMutationId, r.status]));
    const updated = currentQueue.map((q) => ({
      ...q,
      status: statusMap.get(q.clientMutationId) ?? q.status,
    }));
    persistQueue(updated);
    setSyncBanner(`Synchronized ${pending.length} record(s) with server.`);
  };

  const syncNow = async () => {
    if (isOffline) {
      setSyncBanner('Device is offline. Switch to Online first.');
      return;
    }
    if (!token) {
      setSyncBanner('Sign in required to sync with server.');
      return;
    }
    await syncBatch(queue);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blueprint-600">Mobile Field App</p>
            <h1 className="text-base font-bold text-slate-900">Site Supervisor Mode</h1>
          </div>
          <button onClick={() => setIsOffline((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${isOffline ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
            {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            {isOffline ? 'Offline' : 'Online'}
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-[11px] text-slate-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blueprint-600" />
          <span>Offline drafts sync via <code>POST /site/sync/batch</code> with idempotent duplicate prevention.</span>
        </div>

        {syncBanner && <div className="rounded-xl border border-blueprint-200 bg-blueprint-50 px-3.5 py-2.5 text-xs font-medium text-blueprint-800">{syncBanner}</div>}

        <form onSubmit={saveRecord} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <select value={entityType} onChange={(e) => setEntityType(e.target.value as FieldEntityType)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold">
            <option value="DPR">Daily Progress Report (DPR)</option>
            <option value="ATTENDANCE">Labour Attendance</option>
            <option value="INSPECTION">Site Inspection</option>
            <option value="MEASUREMENT">Work Measurement</option>
            <option value="MATERIAL_REQUEST">Material Request</option>
            <option value="INCIDENT">Safety Incident Report</option>
          </select>
          <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} required placeholder="Record site work, manpower, or incident..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          <button type="submit" className="w-full rounded-xl bg-blueprint-600 py-2.5 text-xs font-bold text-white hover:bg-blueprint-700">
            {isOffline ? 'Save Offline Draft to Queue' : 'Submit & Sync to Server'}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-xs font-bold text-slate-900">Sync Queue ({queue.filter((q) => q.status === 'QUEUED_OFFLINE').length} pending)</h2>
            <button onClick={syncNow} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <RefreshCw className="h-3.5 w-3.5" /> Sync Now
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {queue.map((item) => (
              <div key={item.clientMutationId} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">{item.entityType}</span>
                  {item.status === 'SYNCED' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Synced</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700"><CloudOff className="h-3.5 w-3.5" /> {item.status}</span>
                  )}
                </div>
                <p className="mt-1 text-slate-600">{item.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
