'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/shell/AppShell';
import { CheckCircle2, FileText, FolderKanban, Printer } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface ProposalRow {
  id: string;
  proposalNumber: string;
  title: string;
  currentVersion: number;
  status: string;
  client?: { id: string; name: string };
  versions: { preliminaryEstimate: string | number; scopeText: string }[];
}

export default function ProposalsPage() {
  const { token } = useAuth();
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [banner, setBanner] = useState('');
  const [err, setErr] = useState('');

  const loadProposals = useCallback(async () => {
    if (!token) return;
    apiFetch<ProposalRow[]>('/proposals', { token }).then(setProposals).catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  const approveProposal = async (id: string) => {
    setErr('');
    try {
      await apiFetch(`/proposals/${id}/approve`, { method: 'POST', token });
      await loadProposals();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Approval failed');
    }
  };

  const convertToProject = async (p: ProposalRow) => {
    setErr('');
    try {
      const prj = await apiFetch<{ code: string; name: string }>(`/proposals/${p.id}/convert-to-project`, {
        method: 'POST',
        token,
        body: JSON.stringify({}),
      });
      setBanner(`Created Project ${prj.code} (${prj.name}) from ${p.proposalNumber}!`);
      await loadProposals();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Project conversion failed');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Proposal Management</h1>
            <p className="text-sm text-slate-500">Approve proposals and convert them into live Projects without duplicate data entry.</p>
          </div>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Printer className="h-3.5 w-3.5" /> Print / Export PDF
          </button>
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{err}</div>}
        {banner && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <span>{banner}</span>
            <Link href="/projects" className="underline">Open Project Workspace →</Link>
          </div>
        )}

        {proposals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            {token ? 'No proposals yet. Convert a lead from /crm to create a proposal.' : 'Sign in to view proposals.'}
          </div>
        ) : (
          <div className="space-y-4">
            {proposals.map((p) => {
              const latest = p.versions[0];
              return (
                <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blueprint-600" />
                        <span className="font-mono text-xs font-bold text-blueprint-600">{p.proposalNumber}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">v{p.currentVersion}</span>
                        <span className="rounded-full bg-blueprint-50 px-2.5 py-0.5 text-[10px] font-bold text-blueprint-700">{p.status}</span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900">{p.title}</h2>
                      <p className="text-xs text-slate-500">
                        Client: {p.client?.name ?? '—'} • Estimate: <strong>₹{Number(latest?.preliminaryEstimate ?? 0).toLocaleString('en-IN')}</strong>
                      </p>
                      {latest?.scopeText && <p className="mt-2 text-xs text-slate-600">{latest.scopeText}</p>}
                    </div>

                    <div className="flex items-center gap-2">
                      {p.status === 'DRAFT' && (
                        <button onClick={() => approveProposal(p.id)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {(p.status === 'APPROVED' || p.status === 'SUBMITTED') && (
                        <button onClick={() => convertToProject(p)} className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blueprint-700">
                          <FolderKanban className="h-3.5 w-3.5" /> Convert to Project
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
