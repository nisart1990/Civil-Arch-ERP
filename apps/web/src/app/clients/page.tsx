'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Building2, Mail, Phone, Plus } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface ClientRow {
  id: string;
  name: string;
  category: string;
  gstin?: string | null;
  mobile?: string | null;
  email?: string | null;
  billingAddress?: string | null;
  outstandingBalance?: string | number | null;
  projects: { id: string; code: string; name: string }[];
}

export default function ClientsPage() {
  const { token } = useAuth();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('COMMERCIAL');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [billingAddress, setBillingAddress] = useState('');

  const loadClients = useCallback(async () => {
    if (!token) return;
    apiFetch<ClientRow[]>('/crm/clients', { token }).then(setClients).catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  const createClient = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/crm/clients', {
      method: 'POST',
      token,
      body: JSON.stringify({ name, category, mobile, email, gstin, billingAddress }),
    });
    setName('');
    setMobile('');
    setEmail('');
    setGstin('');
    setBillingAddress('');
    setShowForm(false);
    await loadClients();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Client Management</h1>
            <p className="text-sm text-slate-500">Live client directory, GSTIN, contacts, and permission-gated balances.</p>
          </div>
          <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
            <Plus className="h-3.5 w-3.5" /> Add Client
          </button>
        </div>

        {showForm && (
          <form onSubmit={createClient} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3 text-xs">
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Client / Company Name" className="rounded-lg border border-slate-200 px-3 py-2" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              <option value="COMMERCIAL">Commercial</option>
              <option value="RESIDENTIAL">Residential</option>
              <option value="GOVERNMENT">Government</option>
              <option value="INDUSTRIAL">Industrial</option>
            </select>
            <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN" className="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile" className="rounded-lg border border-slate-200 px-3 py-2" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-slate-200 px-3 py-2" />
            <input value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} placeholder="Billing Address" className="rounded-lg border border-slate-200 px-3 py-2" />
            <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white hover:bg-blueprint-700 sm:col-span-3">Save Client</button>
          </form>
        )}

        {clients.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            {token ? 'No clients yet. Click "Add Client" to create one.' : 'Sign in to view clients.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {clients.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="rounded bg-blueprint-50 px-2 py-0.5 text-[10px] font-bold text-blueprint-700">{c.category}</span>
                    <h2 className="mt-1.5 flex items-center gap-2 text-base font-bold text-slate-900"><Building2 className="h-4 w-4 text-slate-400" /> {c.name}</h2>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-400">Outstanding</p>
                    <p className="text-sm font-bold text-amber-600">
                      {c.outstandingBalance !== null && c.outstandingBalance !== undefined ? `₹${Number(c.outstandingBalance).toLocaleString('en-IN')}` : '[Restricted]'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  {c.mobile && <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-400" /> {c.mobile}</p>}
                  {c.email && <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-400" /> {c.email}</p>}
                  {c.billingAddress && <p><strong>Billing:</strong> {c.billingAddress}</p>}
                  {c.gstin && <p><strong>GSTIN:</strong> <span className="font-mono">{c.gstin}</span></p>}
                  <p><strong>Projects:</strong> {c.projects.length > 0 ? c.projects.map((p) => p.name).join(', ') : 'None yet'}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
