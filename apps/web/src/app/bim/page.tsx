'use client';

import { useCallback, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { BimViewport3D, type BimSceneElement } from '@/components/bim/BimViewport3D';
import { Box, Camera, Clock, Layers, ShieldAlert } from 'lucide-react';

const MODEL_ELEMENTS: BimSceneElement[] = [
  { id: 'E1', globalId: '2O2Fr$t4X7Zf8NOew3FLOH', name: 'Raft Foundation Slab', ifcType: 'IfcSlab', discipline: 'STRUCTURAL', phaseWeek: 1, wbsCode: '1.2', boqCode: 'CIV-101', qty: 145.5, unit: 'Cum', rate: 5250, isReviewed: true, pos: [0, 0.25, 0], size: [10, 0.5, 8], color: 0x64748b },
  { id: 'E2', globalId: '3A9Kr$t4X7Zf8NOew3ABCD', name: 'Podium Columns (Grid A-D)', ifcType: 'IfcColumn', discipline: 'STRUCTURAL', phaseWeek: 2, wbsCode: '2.1', boqCode: 'CIV-102', qty: 64.0, unit: 'Cum', rate: 7877.1, isReviewed: true, pos: [-3.5, 2.25, -2.5], size: [0.8, 3.5, 0.8], color: 0x475569 },
  { id: 'E3', globalId: '1Z8Pq$t4X7Zf8NOew3WXYZ', name: 'Podium Transfer Beam B-204', ifcType: 'IfcBeam', discipline: 'STRUCTURAL', phaseWeek: 3, wbsCode: '2.1', boqCode: 'CIV-102', qty: 82.5, unit: 'Cum', rate: 7877.1, isReviewed: false, pos: [0, 3.8, 0], size: [9, 0.6, 0.8], color: 0x3b82f6 },
  { id: 'E4', globalId: '9M4Rt$t4X7Zf8NOew3HVAC', name: 'Main HVAC Supply Duct D-12', ifcType: 'IfcDuctSegment', discipline: 'MEP', phaseWeek: 4, wbsCode: '2.3', boqCode: 'MEP-301', qty: 48.0, unit: 'Rmt', rate: 3200, isReviewed: true, pos: [1.5, 3.6, 0], size: [0.6, 0.5, 7], color: 0x10b981 },
  { id: 'E5', globalId: '7C1Lm$t4X7Zf8NOew3WALL', name: 'North Curtain Wall Facade', ifcType: 'IfcCurtainWall', discipline: 'ARCHITECTURAL', phaseWeek: 5, wbsCode: '2.2', boqCode: 'FAC-401', qty: 320.0, unit: 'Sqm', rate: 9400, isReviewed: true, pos: [0, 2.25, 4.1], size: [10, 4, 0.2], color: 0x38bdf8 },
];

const VIEWPOINTS = [
  { name: 'Isometric Overview', pos: [14, 10, 14] as [number, number, number], target: [0, 2, 0] as [number, number, number] },
  { name: 'Top Plan View', pos: [0, 18, 0.1] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
  { name: 'MEP Clash Zoom (B-204 / D-12)', pos: [5, 5, 5] as [number, number, number], target: [1, 3.6, 0] as [number, number, number] },
];

export default function BimViewerPage() {
  const [elements, setElements] = useState(MODEL_ELEMENTS);
  const [selected, setSelected] = useState<BimSceneElement | null>(MODEL_ELEMENTS[2]);
  const [currentWeek, setCurrentWeek] = useState(5);
  const [viewpointIdx, setViewpointIdx] = useState(0);
  const [visibleDisciplines, setVisibleDisciplines] = useState<Record<string, boolean>>({
    STRUCTURAL: true,
    ARCHITECTURAL: true,
    MEP: true,
  });

  const handleSelect = useCallback((el: BimSceneElement | null) => {
    setSelected(el);
  }, []);

  const markReviewed = (id: string) => {
    setElements((prev) => prev.map((e) => (e.id === id ? { ...e, isReviewed: true } : e)));
    setSelected((prev) => (prev && prev.id === id ? { ...prev, isReviewed: true } : prev));
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">BIM 3D Viewer, 4D/5D &amp; Digital Twin</h1>
            <p className="text-sm text-slate-500">
              Interactive Three.js WebGL inspection, element properties, saved viewpoints, 4D schedule playback, 5D BOQ linkage, and Digital Twin assets.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {VIEWPOINTS.map((vp, idx) => (
              <button
                key={vp.name}
                onClick={() => setViewpointIdx(idx)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                  viewpointIdx === idx
                    ? 'border-blueprint-600 bg-blueprint-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                {vp.name}
              </button>
            ))}
          </div>
        </div>

        {/* Visibility & 4D Timeline Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 font-bold text-slate-700">
              <Layers className="h-4 w-4 text-blueprint-600" />
              Visibility:
            </span>
            {(['STRUCTURAL', 'ARCHITECTURAL', 'MEP'] as const).map((disc) => (
              <label key={disc} className="flex items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={visibleDisciplines[disc]}
                  onChange={() => setVisibleDisciplines((prev) => ({ ...prev, [disc]: !prev[disc] }))}
                  className="rounded border-slate-300 text-blueprint-600"
                />
                {disc}
              </label>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-bold text-slate-700">
              <Clock className="h-4 w-4 text-blueprint-600" />
              4D Schedule Week {currentWeek} / 5:
            </span>
            <input
              type="range"
              min={1}
              max={5}
              value={currentWeek}
              onChange={(e) => setCurrentWeek(Number(e.target.value))}
              className="w-36"
            />
          </div>
        </div>

        {/* 3D Viewport + Element & 5D Inspector */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <BimViewport3D
              elements={elements}
              visibleDisciplines={visibleDisciplines}
              selectedId={selected?.id ?? null}
              currentWeek={currentWeek}
              viewpointPreset={VIEWPOINTS[viewpointIdx]}
              onSelectElement={handleSelect}
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Drag to Rotate • Scroll to Zoom • Right-Click to Pan • Click any 3D element to inspect IFC/4D/5D properties.
            </p>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 border-b border-slate-100 pb-3 text-sm font-bold text-slate-900">
              <Box className="h-4 w-4 text-blueprint-600" />
              Element &amp; 4D/5D Inspector
            </h2>
            {selected ? (
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-mono text-[11px] text-blueprint-600">{selected.ifcType} • {selected.globalId}</p>
                  <p className="text-sm font-bold text-slate-900">{selected.name}</p>
                </div>
                <dl className="space-y-1.5 rounded-lg bg-slate-50 p-3">
                  <div className="flex justify-between"><dt className="text-slate-500">Discipline</dt><dd className="font-semibold">{selected.discipline}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">4D WBS Task</dt><dd className="font-mono font-semibold">{selected.wbsCode} (Week {selected.phaseWeek})</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">5D BOQ Item</dt><dd className="font-mono font-semibold">{selected.boqCode}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Derived Qty</dt><dd className="font-mono">{selected.qty} {selected.unit}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Est. Cost</dt><dd className="font-mono font-bold">₹{(selected.qty * selected.rate).toLocaleString('en-IN')}</dd></div>
                </dl>
                {!selected.isReviewed ? (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="font-semibold text-amber-800">
                      <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
                      Estimator review required before financial use.
                    </p>
                    <button
                      onClick={() => markReviewed(selected.id)}
                      className="w-full rounded-md bg-amber-600 py-1.5 font-semibold text-white hover:bg-amber-700"
                    >
                      Confirm Model Quantity
                    </button>
                  </div>
                ) : (
                  <p className="rounded-lg bg-emerald-50 p-2 text-center font-semibold text-emerald-700">
                    5D Quantity Reviewed by Estimator
                  </p>
                )}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">Select an element in the 3D scene.</p>
            )}
          </div>
        </div>

        {/* Coordination Issues & Digital Twin */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Coordination &amp; AABB Clash Issues</h2>
            <div className="mt-3 rounded-lg border border-rose-100 bg-rose-50/60 p-3 text-xs">
              <p className="font-semibold text-rose-900">BIM-ISS-04 • CLASH_HARD: Beam B-204 vs HVAC Duct D-12</p>
              <p className="mt-1 text-rose-700">AABB Bounding-Box Overlap detected • Assigned to MEP Lead • Viewpoint #3 linked</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Digital Twin Asset Registry</h2>
            <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-900">AST-0019 • HVAC Chiller Unit #1 (Linked to IfcDuctSegment)</p>
              <p className="mt-1 text-slate-600">Warranty: 2029-12-01 • Service Cycle: Every 90 days • Handover: PENDING</p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
