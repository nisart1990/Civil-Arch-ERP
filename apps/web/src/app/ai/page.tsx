'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { AI_SPECIALIZED_AGENTS, HIGH_RISK_AI_ACTIONS } from '@erp/shared-types';
import { Bot, CheckCircle2, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

const QUICK_PROMPTS = [
  'What is the status of my projects?',
  'Which projects are delayed?',
  'Which invoices are overdue?',
  'What is the current project profitability?',
];

export default function AiCommandCentrePage() {
  const { token } = useAuth();
  const [selectedAgent, setSelectedAgent] = useState('EXECUTIVE_AGENT');
  const [query, setQuery] = useState(QUICK_PROMPTS[0]);
  const [answer, setAnswer] = useState('Ask a question to query your authorized company records via POST /ai/command-centre.');
  const [sources, setSources] = useState<{ id: string; title: string; module: string }[]>([]);
  const [executions, setExecutions] = useState<{ id: string; agentCode: string; promptText: string; status: string; requiresHumanApproval: boolean }[]>([]);

  const loadExecutions = useCallback(async () => {
    if (!token) return;
    apiFetch<typeof executions>('/ai/executions', { token }).then(setExecutions).catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadExecutions();
  }, [loadExecutions]);

  const runQuery = async (q: string) => {
    setQuery(q);
    if (!token) return;
    const res = await apiFetch<{ outputJson: { answer: string; sources: { id: string; title: string; module: string }[] } }>(
      '/ai/command-centre',
      {
        method: 'POST',
        token,
        body: JSON.stringify({ agentCode: selectedAgent, query: q }),
      },
    );
    setAnswer(res.outputJson?.answer ?? 'Completed');
    setSources(res.outputJson?.sources ?? []);
    await loadExecutions();
  };

  const approveExec = async (id: string) => {
    await apiFetch(`/ai/executions/${id}/approve`, { method: 'POST', token });
    await loadExecutions();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">AI Command Centre &amp; Governed Automation</h1>
          <p className="text-sm text-slate-500">13 specialized RBAC-aware AI agents with live permission-scoped RAG retrieval.</p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span><strong>Approval Governance:</strong> Human approval strictly required for: {HIGH_RISK_AI_ACTIONS.join(', ').replace(/_/g, ' ')}.</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Sparkles className="h-4 w-4 text-blueprint-600" /> Live Command Centre</h2>
            <select value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold">
              {AI_SPECIALIZED_AGENTS.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button key={qp} onClick={() => void runQuery(qp)} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium hover:bg-blueprint-50">{qp}</button>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button onClick={() => void runQuery(query)} className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white"><Send className="h-3.5 w-3.5" /> Ask</button>
          </div>
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs">
            <p className="font-semibold text-slate-900">{answer}</p>
            {sources.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sources.map((s) => <span key={s.id} className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-blueprint-700 ring-1 ring-slate-200">{s.module}: {s.title}</span>)}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Bot className="h-4 w-4 text-blueprint-600" /> Execution History ({executions.length})</h2>
          {executions.map((ex) => (
            <div key={ex.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-2">
              <span><strong>{ex.agentCode}</strong>: {ex.promptText} ({ex.status})</span>
              {ex.status === 'REQUIRES_HUMAN_APPROVAL' && (
                <button onClick={() => approveExec(ex.id)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-white"><CheckCircle2 className="h-3 w-3" /> Approve</button>
              )}
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
