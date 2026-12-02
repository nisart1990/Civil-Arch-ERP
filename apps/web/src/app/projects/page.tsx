'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { AlertTriangle, Flag, GitBranch, MessageSquare, Plus, ShieldAlert } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface ProjectRow {
  id: string;
  code: string;
  name: string;
  type: string;
  contractType: string;
  status: string;
  location?: string | null;
  budget?: string | number | null;
  client?: { name: string } | null;
}

interface WbsRow {
  id: string;
  code: string;
  title: string;
  itemType: string;
  durationDays: number;
  progressPercent: number;
  isCriticalPath: boolean;
}

interface CollabSummary {
  discussions: { id: string; title: string; body: string }[];
  rfis: { id: string; rfiNumber: string; subject: string; status: string }[];
  issues: { id: string; issueNumber: string; title: string; severity: string }[];
  risks: { id: string; riskNumber: string; title: string; mitigationPlan: string }[];
  changeRequests: { id: string; crNumber: string; title: string; status: string }[];
}

const WORKSPACE_TABS = ['WBS & Gantt (CPM)', 'Discussions', 'RFI & Issues', 'Risks & CRs'] as const;

export default function ProjectsWorkspacePage() {
  const { token } = useAuth();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [wbs, setWbs] = useState<WbsRow[]>([]);
  const [collab, setCollab] = useState<CollabSummary | null>(null);
  const [activeTab, setActiveTab] = useState<(typeof WORKSPACE_TABS)[number]>('WBS & Gantt (CPM)');
  const [showNewProj, setShowNewProj] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjType, setNewProjType] = useState('COMMERCIAL');
  const [newProjBudget, setNewProjBudget] = useState('25000000');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDays, setNewTaskDays] = useState('7');
  const [msg, setMsg] = useState('');

  const loadProjects = useCallback(async () => {
    if (!token) return;
    try {
      const list = await apiFetch<ProjectRow[]>('/projects', { token });
      setProjects(list);
      if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
    } catch {
      // handled by apiFetch 401 redirect or error state
    }
  }, [token, selectedId]);

  const loadProjectDetails = useCallback(async () => {
    if (!token || !selectedId) return;
    try {
      const [wbsRes, collabRes] = await Promise.all([
        apiFetch<{ items: WbsRow[] }>(`/projects/${selectedId}/wbs`, { token }),
        apiFetch<CollabSummary>(`/projects/${selectedId}/collaboration/summary`, { token }),
      ]);
      setWbs(wbsRes.items);
      setCollab(collabRes);
    } catch {
      // handled gracefully
    }
  }, [token, selectedId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    void loadProjectDetails();
  }, [loadProjectDetails]);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiFetch<ProjectRow>('/projects', {
      method: 'POST',
      token,
      body: JSON.stringify({ name: newProjName, type: newProjType, budget: Number(newProjBudget || 0) }),
    });
    setNewProjName('');
    setShowNewProj(false);
    await loadProjects();
    setSelectedId(created.id);
    setMsg(`Created project ${created.code}`);
  };

  const addWbsTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !newTaskTitle.trim()) return;
    const now = new Date();
    const end = new Date(now.getTime() + Number(newTaskDays) * 86400000);
    await apiFetch(`/projects/${selectedId}/wbs`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        itemType: 'TASK',
        code: `T.${wbs.length + 1}`,
        title: newTaskTitle,
        startDate: now.toISOString(),
        endDate: end.toISOString(),
        durationDays: Number(newTaskDays || 1),
      }),
    });
    setNewTaskTitle('');
    await loadProjectDetails();
  };

  const recalcCpm = async () => {
    if (!selectedId) return;
    await apiFetch(`/projects/${selectedId}/recalculate-cpm`, { method: 'POST', token });
    setMsg('Critical Path (CPM) recalculated.');
    await loadProjectDetails();
  };

  const saveBaseline = async () => {
    if (!selectedId) return;
    await apiFetch(`/projects/${selectedId}/baseline`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason: 'Approved Schedule Baseline' }),
    });
    setMsg('Schedule baseline snapshot saved.');
  };

  const activeProject = projects.find((p) => p.id === selectedId);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blueprint-600">
              {activeProject ? `${activeProject.code} • ${activeProject.contractType}` : 'Project Workspace'}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{activeProject?.name ?? 'Select or Create a Project'}</h1>
            {activeProject && (
              <p className="text-xs text-slate-500">
                Client: {activeProject.client?.name ?? 'Internal'} • Budget ₹{Number(activeProject.budget ?? 0).toLocaleString('en-IN')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
            )}
            <button onClick={() => setShowNewProj((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-blueprint-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
              <Plus className="h-3.5 w-3.5" /> New Project
            </button>
            {activeProject && (
              <button onClick={saveBaseline} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Save Baseline
              </button>
            )}
          </div>
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        {showNewProj && (
          <form onSubmit={createProject} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4 text-xs">
            <input value={newProjName} onChange={(e) => setNewProjName(e.target.value)} required placeholder="Project Name" className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2" />
            <select value={newProjType} onChange={(e) => setNewProjType(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              <option value="COMMERCIAL">Commercial</option>
              <option value="RESIDENTIAL">Residential</option>
              <option value="INFRASTRUCTURE">Infrastructure</option>
              <option value="INDUSTRIAL">Industrial</option>
            </select>
            <input type="number" value={newProjBudget} onChange={(e) => setNewProjBudget(e.target.value)} placeholder="Budget (₹)" className="rounded-lg border border-slate-200 px-3 py-2" />
            <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white sm:col-span-4">Create Project</button>
          </form>
        )}

        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
          {WORKSPACE_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === tab ? 'border-blueprint-600 text-blueprint-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === 'WBS & Gantt (CPM)' && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <GitBranch className="h-4 w-4 text-blueprint-600" /> Work Breakdown Structure &amp; CPM
              </h2>
              {activeProject && (
                <button onClick={recalcCpm} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  Recalculate CPM
                </button>
              )}
            </div>

            {activeProject && (
              <form onSubmit={addWbsTask} className="flex flex-wrap gap-2 text-xs">
                <input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} required placeholder="New WBS Task Title" className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5" />
                <input type="number" min={1} value={newTaskDays} onChange={(e) => setNewTaskDays(e.target.value)} className="w-24 rounded-lg border border-slate-200 px-3 py-1.5" />
                <button type="submit" className="rounded-lg bg-blueprint-600 px-3 py-1.5 font-semibold text-white">Add Task</button>
              </form>
            )}

            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">WBS</th>
                  <th className="py-2">Task</th>
                  <th className="py-2">Duration</th>
                  <th className="py-2">Critical Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wbs.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-slate-400">No WBS tasks yet.</td></tr>
                ) : (
                  wbs.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 font-mono font-semibold">{item.code}</td>
                      <td className="py-2.5">
                        {item.itemType === 'MILESTONE' && <Flag className="mr-1 inline h-3 w-3 text-amber-600" />}
                        {item.title}
                      </td>
                      <td className="py-2.5 font-mono">{item.durationDays}d</td>
                      <td className="py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.isCriticalPath ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                          {item.isCriticalPath ? 'CRITICAL' : 'FLOAT'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'Discussions' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><MessageSquare className="h-4 w-4 text-blueprint-600" /> Discussions ({collab?.discussions.length ?? 0})</h2>
            <div className="mt-3 space-y-2">
              {(collab?.discussions ?? []).map((d) => (
                <div key={d.id} className="rounded-lg bg-slate-50 p-3"><p className="font-semibold">{d.title}</p><p className="text-slate-600">{d.body}</p></div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'RFI & Issues' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">RFI Register ({collab?.rfis.length ?? 0})</h2>
              {(collab?.rfis ?? []).map((r) => <p key={r.id} className="mt-2">{r.rfiNumber} • {r.subject} ({r.status})</p>)}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><AlertTriangle className="h-4 w-4 text-amber-600" /> Issue Register ({collab?.issues.length ?? 0})</h2>
              {(collab?.issues ?? []).map((i) => <p key={i.id} className="mt-2">{i.issueNumber} • {i.title} ({i.severity})</p>)}
            </div>
          </div>
        )}

        {activeTab === 'Risks & CRs' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ShieldAlert className="h-4 w-4 text-rose-600" /> Risks ({collab?.risks.length ?? 0})</h2>
              {(collab?.risks ?? []).map((r) => <p key={r.id} className="mt-2">{r.riskNumber} • {r.title}</p>)}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Change Requests ({collab?.changeRequests.length ?? 0})</h2>
              {(collab?.changeRequests ?? []).map((c) => <p key={c.id} className="mt-2">{c.crNumber} • {c.title} ({c.status})</p>)}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
