'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { MapPin, Plus } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface BranchRow {
  id: string;
  code: string;
  name: string;
  stateCode?: string | null;
  gstin?: string | null;
  isHeadOffice: boolean;
}

export default function BranchesPage() {
  const { token } = useAuth();
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [stateCode, setStateCode] = useState('29');

  const loadBranches = useCallback(async () => {
    if (!token) return;
    apiFetch<BranchRow[]>('/company/branches', { token }).then(setBranches).catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    await apiFetch('/company/branches', {
      method: 'POST',
      token,
      body: JSON.stringify({ name, code: code.toUpperCase(), stateCode }),
    });
    setName('');
    setCode('');
    await loadBranches();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Branch Management</h1>
          <p className="text-sm text-slate-500">Live regional offices and state GSTIN registrations.</p>
        </div>

        <form onSubmit={addBranch} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
          <div>
            <label className="font-semibold text-slate-700">Branch Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="HBL-01" className="mt-1 block rounded-lg border border-slate-200 px-3 py-1.5" />
          </div>
          <div className="min-w-[220px] flex-1">
            <label className="font-semibold text-slate-700">Branch Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Hubli Regional Office" className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-1.5" />
          </div>
          <div>
            <label className="font-semibold text-slate-700">State Code</label>
            <input value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="mt-1 block w-20 rounded-lg border border-slate-200 px-3 py-1.5" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white hover:bg-blueprint-700">
            <Plus className="h-3.5 w-3.5" /> Add Branch
          </button>
        </form>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {branches.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="font-mono text-xs font-bold text-blueprint-600">{b.code}</span>
              <h2 className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900"><MapPin className="h-4 w-4 text-slate-400" /> {b.name}</h2>
              <p className="mt-2 text-xs text-slate-500">State Code: {b.stateCode ?? '—'}</p>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
