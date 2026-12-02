'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { DRAWING_DISCIPLINES, DRAWING_FILE_CAPABILITIES, type DrawingStatus } from '@erp/shared-types';
import { AlertOctagon, CheckCircle2, FileCheck2, ShieldAlert, Upload } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface DrawingRow {
  id: string;
  drawingNumber: string;
  title: string;
  discipline: string;
  floorLevel?: string | null;
  buildingZone?: string | null;
  currentRevision: string;
  status: DrawingStatus;
  issuePurpose: string;
  revisions: { id: string; revisionCode: string; sourceFileName: string; previewFileKey?: string | null; status: string }[];
}

export default function DrawingsPage() {
  const { token } = useAuth();
  const [drawings, setDrawings] = useState<DrawingRow[]>([]);
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [disciplineFilter, setDisciplineFilter] = useState('ALL');
  const [siteGfcOnly, setSiteGfcOnly] = useState(false);
  const [selected, setSelected] = useState<DrawingRow | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  const [projectId, setProjectId] = useState('');
  const [drawingNumber, setDrawingNumber] = useState('');
  const [title, setTitle] = useState('');
  const [discipline, setDiscipline] = useState('ARCHITECTURAL');
  const [sourceFileName, setSourceFileName] = useState('A-101-Plan.pdf');

  const loadData = useCallback(async () => {
    if (!token) return;
    const params = new URLSearchParams();
    if (disciplineFilter !== 'ALL') params.set('discipline', disciplineFilter);
    if (siteGfcOnly) params.set('siteGfcOnly', 'true');
    const [drw, prj] = await Promise.all([
      apiFetch<DrawingRow[]>(`/drawings?${params.toString()}`, { token }),
      apiFetch<{ id: string; code: string; name: string }[]>('/projects', { token }),
    ]);
    setDrawings(drw);
    setProjects(prj);
    if (prj.length > 0 && !projectId) setProjectId(prj[0].id);
    if (drw.length > 0 && !selected) setSelected(drw[0]);
  }, [token, disciplineFilter, siteGfcOnly, projectId, selected]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const uploadDrawing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    await apiFetch('/drawings', {
      method: 'POST',
      token,
      body: JSON.stringify({
        projectId,
        drawingNumber,
        title,
        discipline,
        description: 'Initial upload',
        sourceFileName,
        sourceFileKey: `uploads/${sourceFileName}`,
        sourceMimeType: 'application/octet-stream',
        sourceSizeBytes: 102400,
      }),
    });
    setDrawingNumber('');
    setTitle('');
    setShowUpload(false);
    await loadData();
  };

  const transitionRev = async (drawingId: string, revisionId: string, action: string) => {
    await apiFetch(`/drawings/${drawingId}/revisions/${revisionId}/transition`, {
      method: 'POST',
      token,
      body: JSON.stringify({ action, issuePurpose: action === 'ISSUE' ? 'GFC' : undefined }),
    });
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Architecture, Engineering &amp; Drawing Control</h1>
            <p className="text-sm text-slate-500">Multi-discipline drawing register, workflow transitions, and Site GFC controls.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSiteGfcOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${siteGfcOnly ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 bg-white text-slate-700'}`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              {siteGfcOnly ? 'Site GFC Active Only: ON' : 'Site GFC Active Only'}
            </button>
            <button onClick={() => setShowUpload((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
              <Upload className="h-3.5 w-3.5" /> Upload Drawing
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blueprint-600" />
          <p><strong>Controlled File Pipeline:</strong> Original CAD/BIM files (DWG, DXF, RVT, SKP) are stored as controlled source files alongside generated PDF/PNG previews. Native AutoCAD/Revit/SketchUp editing is not performed in-browser.</p>
        </div>

        {showUpload && (
          <form onSubmit={uploadDrawing} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-5 text-xs">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
            </select>
            <input value={drawingNumber} onChange={(e) => setDrawingNumber(e.target.value)} required placeholder="Drawing # (e.g. ARC-101)" className="rounded-lg border border-slate-200 px-3 py-2" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Drawing Title" className="rounded-lg border border-slate-200 px-3 py-2" />
            <select value={discipline} onChange={(e) => setDiscipline(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              {DRAWING_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input value={sourceFileName} onChange={(e) => setSourceFileName(e.target.value)} required placeholder="File name (e.g. A-101.dwg)" className="rounded-lg border border-slate-200 px-3 py-2" />
            <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white sm:col-span-5">Register Drawing</button>
          </form>
        )}

        <div className="flex justify-end">
          <select value={disciplineFilter} onChange={(e) => setDisciplineFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
            <option value="ALL">All Disciplines</option>
            {DRAWING_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Drawing #</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Discipline</th>
                  <th className="px-4 py-3">Rev</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drawings.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-400">{token ? 'No drawings yet.' : 'Sign in to view drawings.'}</td></tr>
                ) : (
                  drawings.map((d) => {
                    const isObsolete = d.status === 'SUPERSEDED';
                    return (
                      <tr key={d.id} onClick={() => setSelected(d)} className={`cursor-pointer hover:bg-slate-50 ${isObsolete ? 'bg-rose-50/40 opacity-75' : ''}`}>
                        <td className="px-4 py-3 font-mono font-bold text-blueprint-600">{d.drawingNumber}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{d.title}</td>
                        <td className="px-4 py-3 text-slate-600">{d.discipline}</td>
                        <td className="px-4 py-3 font-mono">{d.currentRevision}</td>
                        <td className="px-4 py-3">
                          {isObsolete ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700"><AlertOctagon className="h-3 w-3" /> OBSOLETE</span>
                          ) : d.status === 'ISSUED' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"><CheckCircle2 className="h-3 w-3" /> ISSUED ({d.issuePurpose})</span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{d.status}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <p className="font-mono font-bold text-blueprint-600">{selected.drawingNumber} • {selected.currentRevision}</p>
              <h2 className="mt-1 text-sm font-bold text-slate-900">{selected.title}</h2>
              {selected.revisions[0] && (
                <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
                  <p><strong>Source:</strong> {selected.revisions[0].sourceFileName}</p>
                  <p className="text-slate-500">
                    {DRAWING_FILE_CAPABILITIES[selected.revisions[0].sourceFileName.split('.').pop()?.toLowerCase() ?? '']?.label}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {selected.revisions[0].status === 'DRAFT' && (
                      <button onClick={() => transitionRev(selected.id, selected.revisions[0].id, 'SUBMIT_FOR_CHECK')} className="rounded bg-blueprint-600 px-2.5 py-1 font-semibold text-white">Submit for Check</button>
                    )}
                    {selected.revisions[0].status === 'INTERNAL_CHECKING' && (
                      <>
                        <button onClick={() => transitionRev(selected.id, selected.revisions[0].id, 'APPROVE')} className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white">Approve</button>
                        <button onClick={() => transitionRev(selected.id, selected.revisions[0].id, 'REQUEST_REVISION')} className="rounded bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">Request Rev</button>
                      </>
                    )}
                    {selected.revisions[0].status === 'APPROVED' && (
                      <button onClick={() => transitionRev(selected.id, selected.revisions[0].id, 'ISSUE')} className="rounded bg-blueprint-600 px-2.5 py-1 font-semibold text-white">Issue GFC</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
