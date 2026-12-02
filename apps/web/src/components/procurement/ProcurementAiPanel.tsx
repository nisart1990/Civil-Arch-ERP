'use client';

import { useState } from 'react';
import { Bot, ShieldAlert } from 'lucide-react';
import { PROCUREMENT_AI_AGENTS } from '@erp/shared-types';
import { apiFetch } from '@/lib/api';

interface Props {
  token: string | null;
}

export function ProcurementAiPanel({ token }: Props) {
  const [selectedAgent, setSelectedAgent] = useState<string>(PROCUREMENT_AI_AGENTS[0].code);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    agent: string;
    summary: string;
    governance?: { requiresHumanApproval: boolean; reason: string };
    [key: string]: unknown;
  } | null>(null);
  const [err, setErr] = useState('');

  const runAgent = async () => {
    if (!token) return;
    setLoading(true);
    setErr('');
    try {
      const data = await apiFetch<typeof result>('/procurement/ai/run', {
        method: 'POST',
        token,
        body: JSON.stringify({ agent: selectedAgent }),
      });
      setResult(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to run AI agent');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Bot className="h-4 w-4 text-blueprint-600" /> Governed Procurement &amp; Inventory AI Agents
            </h2>
            <p className="mt-0.5 text-slate-500">
              All 8 specialized agents obey tenant RBAC and hybrid human-approval governance.
            </p>
          </div>
          <button
            type="button"
            onClick={runAgent}
            disabled={loading}
            className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white hover:bg-blueprint-700 disabled:opacity-50"
          >
            {loading ? 'Running...' : 'Run Selected Agent'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PROCUREMENT_AI_AGENTS.map((a) => (
            <button
              key={a.code}
              type="button"
              onClick={() => setSelectedAgent(a.code)}
              className={`rounded-lg border p-3 text-left transition ${
                selectedAgent === a.code
                  ? 'border-blueprint-600 bg-blueprint-50/50 ring-1 ring-blueprint-600'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="font-semibold text-slate-900">{a.name}</div>
              <div className="mt-1 text-[11px] text-slate-500">{a.capability}</div>
            </button>
          ))}
        </div>
      </div>

      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 font-semibold text-rose-700">
          {err}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-900">{result.agent}</span>
            {result.governance && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                <ShieldAlert className="h-3 w-3" />
                {result.governance.requiresHumanApproval ? 'Human Approval Required' : 'Advisory'}
              </span>
            )}
          </div>
          <p className="text-slate-700">{result.summary}</p>
          <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
