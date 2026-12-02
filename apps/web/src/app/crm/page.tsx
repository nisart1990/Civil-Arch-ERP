'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/shell/AppShell';
import { ArrowRight, MapPin, Plus } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface LeadRow {
  id: string;
  code: string;
  title: string;
  source: string;
  stage: string;
  estimatedValue?: string | number | null;
  siteLocation?: string | null;
  client?: { id: string; name: string } | null;
}

const STAGES = ['NEW', 'QUALIFIED', 'SITE_VISIT', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON'];

export default function CrmPipelinePage() {
  const { token } = useAuth();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('DIRECT');
  const [estimatedValue, setEstimatedValue] = useState('5000000');
  const [siteLocation, setSiteLocation] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadLeads = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiFetch<LeadRow[]>('/crm/leads', { token });
      setLeads(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load leads');
    }
  }, [token]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const createLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/crm/leads', {
        method: 'POST',
        token,
        body: JSON.stringify({
          title,
          source,
          estimatedValue: Number(estimatedValue || 0),
          siteLocation,
        }),
      });
      setTitle('');
      setSiteLocation('');
      setShowForm(false);
      setMsg('Lead created in database.');
      await loadLeads();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create lead');
    }
  };

  const advanceStage = async (lead: LeadRow) => {
    const idx = STAGES.indexOf(lead.stage);
    const nextStage = STAGES[Math.min(idx + 1, STAGES.length - 1)];
    await apiFetch(`/crm/leads/${lead.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ stage: nextStage }),
    });
    await loadLeads();
  };

  const convertToProposal = async (lead: LeadRow) => {
    setErr('');
    try {
      await apiFetch(`/crm/leads/${lead.id}/convert-to-proposal`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          scopeText: `Design and execution scope for ${lead.title}`,
          preliminaryEstimate: Number(lead.estimatedValue ?? 0),
        }),
      });
      setMsg(`Converted ${lead.code} into a Proposal!`);
      await loadLeads();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Conversion failed');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">CRM &amp; Lead Pipeline</h1>
            <p className="text-sm text-slate-500">Create leads, advance pipeline stages, and convert directly to Proposals.</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/proposals" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              View Proposals
            </Link>
            <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
              <Plus className="h-3.5 w-3.5" />
              New Lead
            </button>
          </div>
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">{msg}</div>}

        {showForm && (
          <form onSubmit={createLead} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4 text-xs">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Lead / Project Title" className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2" />
            <select value={source} onChange={(e) => setSource(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              <option value="DIRECT">Direct</option>
              <option value="WEBSITE">Website</option>
              <option value="REFERRAL">Referral</option>
              <option value="TENDER_PORTAL">Tender Portal</option>
            </select>
            <input type="number" value={estimatedValue} onChange={(e) => setEstimatedValue(e.target.value)} placeholder="Est. Value (₹)" className="rounded-lg border border-slate-200 px-3 py-2" />
            <input value={siteLocation} onChange={(e) => setSiteLocation(e.target.value)} placeholder="Site Location (e.g. Hubli, KA)" className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-3" />
            <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white hover:bg-blueprint-700">Save Lead</button>
          </form>
        )}

        {leads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            {token ? 'No leads yet. Click "New Lead" above to add one.' : 'Sign in to manage live CRM leads.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {leads.map((lead) => (
              <div key={lead.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-blueprint-600">{lead.code}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">{lead.stage}</span>
                  </div>
                  <h2 className="mt-2 text-sm font-bold text-slate-900">{lead.title}</h2>
                  <p className="text-xs text-slate-500">{lead.client?.name ?? 'New Client'} • {lead.source}</p>
                  {lead.siteLocation && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {lead.siteLocation}</p>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-sm font-bold text-slate-900">₹{Number(lead.estimatedValue ?? 0).toLocaleString('en-IN')}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => advanceStage(lead)} className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                      Next Stage
                    </button>
                    <button onClick={() => convertToProposal(lead)} className="inline-flex items-center gap-1 rounded-md bg-blueprint-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blueprint-700">
                      To Proposal <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
