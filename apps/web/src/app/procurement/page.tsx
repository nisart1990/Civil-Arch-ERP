'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { ProcurementAiPanel } from '@/components/procurement/ProcurementAiPanel';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  ClipboardList,
  FileCheck2,
  PackageCheck,
  Plus,
  RefreshCw,
  Scale,
  ShoppingCart,
} from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

type ProcTab =
  | 'dashboard'
  | 'vendors'
  | 'requisitions'
  | 'rfqs'
  | 'pos'
  | 'grn'
  | 'ledger'
  | 'invoices'
  | 'ai';

interface VendorRow {
  id: string;
  code: string;
  name: string;
  category: string;
  gstin?: string;
  pan?: string;
  kycStatus: string;
  suspensionStatus: string;
  rating: string | number;
  performanceScore: number;
  docExpiryDate?: string;
}

interface MaterialRow {
  id: string;
  code: string;
  name: string;
  unit: string;
  minStockLevel?: string | number;
  reorderLevel?: string | number;
  maxStockLevel?: string | number;
}

interface PoRow {
  id: string;
  poNumber: string;
  revisionNumber?: number;
  totalAmount: string | number;
  gstTotal?: string | number;
  status: string;
  vendorId: string;
  vendor?: { name: string };
  items: { id: string; materialId: string; orderedQty: string | number; receivedQty?: string | number }[];
}

export default function ProcurementInventoryPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<ProcTab>('dashboard');
  const [projects, setProjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [sites, setSites] = useState<{ id: string; code: string; name: string }[]>([]);
  const [stores, setStores] = useState<{ id: string; code: string; name: string; location?: string }[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<
    (VendorRow & { summary?: { totalPurchaseOrders: number; totalPurchaseValue: number; totalPaidValue: number } }) | null
  >(null);
  const [mrs, setMrs] = useState<
    { id: string; mrNumber: string; quantity: string | number; status: string; isEmergency?: boolean; aiRecommendation?: string; material?: { name: string; unit: string } }[]
  >([]);
  const [rfqs, setRfqs] = useState<
    { id: string; rfqNumber: string; title: string; status: string; quotations: { id: string; vendorId: string; unitRate: string | number; totalAmount: string | number; deliveryDays: number; isSelected: boolean; vendor?: { name: string } }[] }[]
  >([]);
  const [pos, setPos] = useState<PoRow[]>([]);
  const [grns, setGrns] = useState<
    { id: string; grnNumber: string; inspectionStatus: string; status: string; supplierReturnStatus?: string; items: { id: string; receivedQty: string | number; acceptedQty?: string | number }[] }[]
  >([]);
  const [balances, setBalances] = useState<
    { id: string; currentQty: string | number; reservedQty: string | number; averageUnitCost: string | number; store?: { name: string }; material?: { name: string; unit: string } }[]
  >([]);
  const [ledger, setLedger] = useState<
    { id: string; movementType: string; qtyDelta: string | number; totalValue?: string | number; isReversal?: boolean; material?: { name: string }; store?: { name: string } }[]
  >([]);
  const [invoices, setInvoices] = useState<
    { id: string; supplierInvoiceNo: string; invoiceAmount: string | number; matchStatus: string; discrepancyNotes?: string; vendor?: { name: string }; po?: { poNumber: string } }[]
  >([]);
  const [reorderAlerts, setReorderAlerts] = useState<
    { materialId: string; code: string; name: string; availableQty: number; urgency: string; suggestedOrderQty: number }[]
  >([]);
  const [reconciliation, setReconciliation] = useState<{
    orderedQty: number;
    grnAcceptedQty: number;
    ledgerInwardQty: number;
    grnToLedgerVariance: number;
    poTotalValue: number;
    matchedInvoiceValue: number;
  } | null>(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Form states
  const [matName, setMatName] = useState('');
  const [matUnit, setMatUnit] = useState('Bags');
  const [matMin, setMatMin] = useState('50');
  const [matReorder, setMatReorder] = useState('100');
  const [storeName, setStoreName] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorCat, setVendorCat] = useState('RAW_MATERIAL');
  const [vendorGstin, setVendorGstin] = useState('');
  const [vendorPan, setVendorPan] = useState('');
  const [mrMatId, setMrMatId] = useState('');
  const [mrQty, setMrQty] = useState('100');
  const [mrEmergency, setMrEmergency] = useState(false);
  const [rfqTitle, setRfqTitle] = useState('');
  const [quoteRfqId, setQuoteRfqId] = useState('');
  const [quoteVendorId, setQuoteVendorId] = useState('');
  const [quoteRate, setQuoteRate] = useState('420');
  const [quoteDays, setQuoteDays] = useState('5');
  const [trfFromStore, setTrfFromStore] = useState('');
  const [trfToStore, setTrfToStore] = useState('');
  const [trfMatId, setTrfMatId] = useState('');
  const [trfQty, setTrfQty] = useState('10');
  const [invPoId, setInvPoId] = useState('');
  const [invNo, setInvNo] = useState('');
  const [invAmt, setInvAmt] = useState('');
  const [invGst, setInvGst] = useState('0');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab') as ProcTab | null;
      if (tab && ['dashboard', 'vendors', 'requisitions', 'rfqs', 'pos', 'grn', 'ledger', 'invoices', 'ai'].includes(tab)) {
        setActiveTab(tab);
      }
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [prj, st, str, mat, v, m, r, p, g, bal, l, inv, alerts, rec] = await Promise.all([
        apiFetch<typeof projects>('/projects', { token }),
        apiFetch<typeof sites>('/site/sites', { token }),
        apiFetch<typeof stores>('/procurement/stores', { token }),
        apiFetch<typeof materials>('/procurement/materials', { token }),
        apiFetch<typeof vendors>('/procurement/vendors', { token }),
        apiFetch<typeof mrs>('/procurement/requisitions', { token }),
        apiFetch<typeof rfqs>('/procurement/rfqs', { token }),
        apiFetch<typeof pos>('/procurement/pos', { token }),
        apiFetch<typeof grns>('/procurement/grns', { token }),
        apiFetch<typeof balances>('/procurement/stock/balances', { token }),
        apiFetch<typeof ledger>('/procurement/stock/ledger', { token }),
        apiFetch<typeof invoices>('/procurement/supplier-invoices', { token }),
        apiFetch<typeof reorderAlerts>('/procurement/materials/reorder-alerts', { token }),
        apiFetch<NonNullable<typeof reconciliation>>('/procurement/reconciliation', { token }).catch(() => null),
      ]);
      setProjects(prj);
      setSites(st);
      setStores(str);
      setMaterials(mat);
      setVendors(v);
      setMrs(m);
      setRfqs(r);
      setPos(p);
      setGrns(g);
      setBalances(bal);
      setLedger(l);
      setInvoices(inv);
      setReorderAlerts(alerts);
      if (rec) setReconciliation(rec);

      if (mat.length > 0 && !mrMatId) setMrMatId(mat[0].id);
      if (mat.length > 0 && !trfMatId) setTrfMatId(mat[0].id);
      if (v.length > 0 && !quoteVendorId) setQuoteVendorId(v[0].id);
      if (r.length > 0 && !quoteRfqId) setQuoteRfqId(r[0].id);
      if (str.length > 0 && !trfFromStore) setTrfFromStore(str[0].id);
      if (str.length > 1 && !trfToStore) setTrfToStore(str[1].id);
      if (p.length > 0 && !invPoId) setInvPoId(p[0].id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load procurement data');
    }
  }, [token, mrMatId, trfMatId, quoteVendorId, quoteRfqId, trfFromStore, trfToStore, invPoId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setErr('');
    setMsg('');
    try {
      await fn();
      setMsg(successMessage);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Operation failed');
    }
  };

  const tabs: { key: ProcTab; label: string }[] = [
    { key: 'dashboard', label: 'Overview' },
    { key: 'vendors', label: `Vendors (${vendors.length})` },
    { key: 'requisitions', label: `Requisitions (${mrs.length})` },
    { key: 'rfqs', label: `RFQs (${rfqs.length})` },
    { key: 'pos', label: `POs (${pos.length})` },
    { key: 'grn', label: `GRN & QC (${grns.length})` },
    { key: 'ledger', label: `Inventory & Ledger (${balances.length})` },
    { key: 'invoices', label: `3-Way Invoices (${invoices.length})` },
    { key: 'ai', label: 'AI Copilot' },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Procurement, Vendors &amp; Inventory</h1>
            <p className="text-sm text-slate-500">
              Enterprise vendor KYC, requisitions, RFQ comparison, POs, GRN inspection gate, stock ledger, and 3-way invoice matching.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">{msg}</div>}

        <div className="flex flex-wrap gap-3 border-b border-slate-200 pb-2 text-xs font-semibold">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={
                activeTab === t.key
                  ? 'border-b-2 border-blueprint-600 pb-1 text-blueprint-600'
                  : 'pb-1 text-slate-500 hover:text-slate-800'
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 1. OVERVIEW DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">Active Vendors</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {vendors.filter((v) => v.suspensionStatus === 'ACTIVE').length} / {vendors.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">Total PO Value</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  ₹{(reconciliation?.poTotalValue ?? 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">GRN vs Ledger Variance</div>
                <div className="mt-1 text-2xl font-bold text-emerald-700">
                  {reconciliation?.grnToLedgerVariance ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-slate-500">Reorder Alerts</div>
                <div className="mt-1 text-2xl font-bold text-amber-600">{reorderAlerts.length}</div>
              </div>
            </div>

            {reorderAlerts.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900">
                    <AlertTriangle className="h-4 w-4" /> Low Stock / Reorder Alerts ({reorderAlerts.length})
                  </h2>
                  {projects[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiFetch('/procurement/materials/reorder-auto-mr', {
                              method: 'POST',
                              token,
                              body: JSON.stringify({
                                projectId: projects[0].id,
                                siteId: sites[0]?.id ?? projects[0].id,
                              }),
                            }).then(() => undefined),
                          'Auto-generated Material Requisitions for below-reorder items.',
                        )
                      }
                      className="rounded bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800"
                    >
                      Auto-Generate MRs
                    </button>
                  )}
                </div>
                <div className="mt-2 space-y-1">
                  {reorderAlerts.map((a) => (
                    <div key={a.materialId} className="flex justify-between text-amber-900">
                      <span>{a.code} — {a.name} ({a.urgency})</span>
                      <span>Available: {a.availableQty} | Suggest Order: {a.suggestedOrderQty}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. VENDOR MANAGEMENT */}
        {activeTab === 'vendors' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () =>
                    apiFetch('/procurement/vendors', {
                      method: 'POST',
                      token,
                      body: JSON.stringify({ name: vendorName, category: vendorCat, gstin: vendorGstin || undefined, pan: vendorPan || undefined }),
                    }).then(() => setVendorName('')),
                  'Vendor registered.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} required placeholder="Vendor Name" className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <input value={vendorGstin} onChange={(e) => setVendorGstin(e.target.value)} placeholder="GSTIN" className="w-36 rounded-lg border border-slate-200 px-3 py-2" />
              <input value={vendorPan} onChange={(e) => setVendorPan(e.target.value)} placeholder="PAN" className="w-28 rounded-lg border border-slate-200 px-3 py-2" />
              <select value={vendorCat} onChange={(e) => setVendorCat(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                <option value="RAW_MATERIAL">Raw Material</option>
                <option value="STEEL">Steel</option>
                <option value="RMC">RMC</option>
                <option value="MEP">MEP</option>
                <option value="EQUIPMENT_RENTAL">Equipment Rental</option>
              </select>
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Add Vendor</button>
            </form>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="flex items-center gap-2 text-sm font-bold"><Building2 className="h-4 w-4 text-blueprint-600" /> Vendor Directory ({vendors.length})</h2>
                {vendors.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          void apiFetch<typeof selectedVendor>(`/procurement/vendors/${v.id}`, { token }).then(setSelectedVendor)
                        }
                        className="font-semibold text-blueprint-700 hover:underline"
                      >
                        {v.code} — {v.name}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        {v.category} | KYC: {v.kycStatus} | Status: {v.suspensionStatus} | Score: {v.performanceScore}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {v.kycStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              () => apiFetch(`/procurement/vendors/${v.id}/verify-kyc`, { method: 'POST', token, body: JSON.stringify({ kycStatus: 'VERIFIED' }) }).then(() => undefined),
                              `KYC verified for ${v.name}.`,
                            )
                          }
                          className="rounded bg-emerald-600 px-2 py-1 font-semibold text-white"
                        >
                          Verify KYC
                        </button>
                      )}
                      {v.suspensionStatus === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              () => apiFetch(`/procurement/vendors/${v.id}/status`, { method: 'POST', token, body: JSON.stringify({ suspensionStatus: 'SUSPENDED', reason: 'Manual review' }) }).then(() => undefined),
                              `${v.name} suspended.`,
                            )
                          }
                          className="rounded bg-rose-100 px-2 py-1 font-semibold text-rose-700"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              () => apiFetch(`/procurement/vendors/${v.id}/status`, { method: 'POST', token, body: JSON.stringify({ suspensionStatus: 'ACTIVE' }) }).then(() => undefined),
                              `${v.name} reactivated.`,
                            )
                          }
                          className="rounded bg-slate-100 px-2 py-1 font-semibold text-slate-700"
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900">Vendor Detail</h3>
                {selectedVendor ? (
                  <div className="mt-3 space-y-2 text-slate-700">
                    <div className="font-semibold text-slate-900">{selectedVendor.name} ({selectedVendor.code})</div>
                    <div>GSTIN: {selectedVendor.gstin || '—'} | PAN: {selectedVendor.pan || '—'}</div>
                    <div>KYC: {selectedVendor.kycStatus} | Status: {selectedVendor.suspensionStatus}</div>
                    <div>PO Count: {selectedVendor.summary?.totalPurchaseOrders ?? 0}</div>
                    <div>Purchase Value: ₹{(selectedVendor.summary?.totalPurchaseValue ?? 0).toLocaleString('en-IN')}</div>
                    <div>Authorized Payments: ₹{(selectedVendor.summary?.totalPaidValue ?? 0).toLocaleString('en-IN')}</div>
                  </div>
                ) : (
                  <p className="mt-2 text-slate-500">Click any vendor to inspect KYC, PO, and payment history.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. MATERIALS & PURCHASE REQUISITIONS */}
        {activeTab === 'requisitions' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () =>
                    apiFetch('/procurement/materials', {
                      method: 'POST',
                      token,
                      body: JSON.stringify({
                        name: matName,
                        category: 'CIVIL',
                        unit: matUnit,
                        minStockLevel: Number(matMin || 0),
                        reorderLevel: Number(matReorder || 0),
                      }),
                    }).then(() => setMatName('')),
                  'Material added to Master.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={matName} onChange={(e) => setMatName(e.target.value)} required placeholder="New Material (e.g. OPC 53 Cement)" className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <input value={matUnit} onChange={(e) => setMatUnit(e.target.value)} required placeholder="Unit" className="w-24 rounded-lg border border-slate-200 px-3 py-2" />
              <input type="number" value={matMin} onChange={(e) => setMatMin(e.target.value)} placeholder="Min" className="w-20 rounded-lg border border-slate-200 px-3 py-2" />
              <input type="number" value={matReorder} onChange={(e) => setMatReorder(e.target.value)} placeholder="Reorder" className="w-24 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Add Material</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!projects[0] || !mrMatId) { setErr('Create a Project and Material first.'); return; }
                void runAction(
                  () =>
                    apiFetch('/procurement/requisitions', {
                      method: 'POST',
                      token,
                      body: JSON.stringify({
                        projectId: projects[0].id,
                        siteId: sites[0]?.id ?? projects[0].id,
                        materialId: mrMatId,
                        quantity: Number(mrQty || 1),
                        requiredDate: new Date().toISOString(),
                        isEmergency: mrEmergency,
                      }),
                    }).then(() => undefined),
                  'Material Requisition created with stock check.',
                );
              }}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <select value={mrMatId} onChange={(e) => setMrMatId(e.target.value)} className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2">
                {materials.length === 0 ? <option value="">Add a Material above first</option> : materials.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name} ({m.unit})</option>)}
              </select>
              <input type="number" value={mrQty} onChange={(e) => setMrQty(e.target.value)} placeholder="Qty" className="w-24 rounded-lg border border-slate-200 px-3 py-2" />
              <label className="flex items-center gap-1.5 text-slate-700">
                <input type="checkbox" checked={mrEmergency} onChange={(e) => setMrEmergency(e.target.checked)} /> Emergency
              </label>
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Create Requisition</button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ClipboardList className="h-4 w-4 text-blueprint-600" /> Material Requisitions ({mrs.length})</h2>
              {mrs.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                  <div>
                    <span className="font-semibold">{m.mrNumber}</span> — {m.material?.name} ({Number(m.quantity)} {m.material?.unit}) [{m.status}]
                    {m.isEmergency && <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">EMERGENCY</span>}
                    {m.aiRecommendation && <div className="text-[11px] text-slate-500">{m.aiRecommendation}</div>}
                  </div>
                  {m.status !== 'APPROVED' && m.status !== 'PO_CREATED' && m.status !== 'REJECTED' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/procurement/requisitions/${m.id}/approve`, { method: 'POST', token, body: JSON.stringify({}) }).then(() => undefined), `Approved ${m.mrNumber}.`)}
                        className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/procurement/requisitions/${m.id}/reject`, { method: 'POST', token, body: JSON.stringify({ remarks: 'Rejected in review' }) }).then(() => undefined), `Rejected ${m.mrNumber}.`)}
                        className="rounded bg-rose-100 px-2.5 py-1 font-semibold text-rose-700"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. RFQ & QUOTATION COMPARISON */}
        {activeTab === 'rfqs' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiFetch('/procurement/rfqs', { method: 'POST', token, body: JSON.stringify({ title: rfqTitle, vendorIds: vendors.map((v) => v.id) }) }).then(() => setRfqTitle('')),
                  'RFQ created and queued to active vendors.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} required placeholder="RFQ Title (e.g. TMT Steel Fe500D Batch 2)" className="min-w-[240px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Create RFQ</button>
            </form>

            {rfqs.length > 0 && vendors.length > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    () =>
                      apiFetch(`/procurement/rfqs/${quoteRfqId}/quotations`, {
                        method: 'POST',
                        token,
                        body: JSON.stringify({
                          vendorId: quoteVendorId,
                          unitRate: Number(quoteRate),
                          deliveryDays: Number(quoteDays),
                          quantity: 100,
                        }),
                      }).then(() => undefined),
                    'Vendor quotation recorded.',
                  );
                }}
                className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <select value={quoteRfqId} onChange={(e) => setQuoteRfqId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {rfqs.map((r) => <option key={r.id} value={r.id}>{r.rfqNumber} — {r.title}</option>)}
                </select>
                <select value={quoteVendorId} onChange={(e) => setQuoteVendorId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <input type="number" value={quoteRate} onChange={(e) => setQuoteRate(e.target.value)} placeholder="Unit Rate" className="w-28 rounded-lg border border-slate-200 px-3 py-2" />
                <input type="number" value={quoteDays} onChange={(e) => setQuoteDays(e.target.value)} placeholder="Days" className="w-20 rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white">Record Quote</button>
              </form>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold"><Scale className="h-4 w-4 text-blueprint-600" /> RFQs &amp; Quotes ({rfqs.length})</h2>
              {rfqs.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-100 p-3">
                  <div className="font-semibold text-slate-900">{r.rfqNumber} — {r.title} [{r.status}]</div>
                  <div className="mt-2 space-y-1">
                    {r.quotations.map((q) => (
                      <div key={q.id} className="flex items-center justify-between text-slate-700">
                        <span>{q.vendor?.name}: Rate ₹{Number(q.unitRate)} | Landed ₹{Number(q.totalAmount).toLocaleString('en-IN')} | {q.deliveryDays}d {q.isSelected ? '★ AWARDED' : ''}</span>
                        {r.status !== 'AWARDED' && (
                          <button
                            type="button"
                            onClick={() => void runAction(() => apiFetch(`/procurement/rfqs/${r.id}/award`, { method: 'POST', token, body: JSON.stringify({ quotationId: q.id }) }).then(() => undefined), `Awarded ${r.rfqNumber} to ${q.vendor?.name}.`)}
                            className="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white"
                          >
                            Award
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. PURCHASE ORDERS */}
        {activeTab === 'pos' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold"><ShoppingCart className="h-4 w-4 text-blueprint-600" /> Purchase Orders ({pos.length})</h2>
              <button
                type="button"
                onClick={() => {
                  if (!projects[0] || !vendors[0] || !materials[0]) { setErr('Need at least 1 Project, Vendor, and Material.'); return; }
                  void runAction(
                    () =>
                      apiFetch('/procurement/pos', {
                        method: 'POST',
                        token,
                        body: JSON.stringify({
                          projectId: projects[0].id,
                          vendorId: vendors[0].id,
                          items: [{ materialId: materials[0].id, orderedQty: Number(mrQty || 50), unitRate: 450, taxPercent: 18 }],
                        }),
                      }).then(() => undefined),
                    'Purchase Order created.',
                  );
                }}
                className="rounded bg-blueprint-600 px-3 py-1.5 font-semibold text-white"
              >
                + Quick PO
              </button>
            </div>
            {pos.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div>
                  <span className="font-semibold">{p.poNumber} (Rev {p.revisionNumber ?? 1})</span> — {p.vendor?.name} — ₹{Number(p.totalAmount).toLocaleString('en-IN')} [{p.status}]
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!stores[0] || !p.items[0]) { setErr('Create a Store Warehouse first.'); return; }
                      void runAction(
                        () =>
                          apiFetch('/procurement/grns', {
                            method: 'POST',
                            token,
                            body: JSON.stringify({
                              poId: p.id,
                              storeId: stores[0].id,
                              receivedDate: new Date().toISOString(),
                              items: [{ poItemId: p.items[0].id, materialId: p.items[0].materialId, receivedQty: Number(p.items[0].orderedQty) }],
                            }),
                          }).then(() => undefined),
                        `GRN Draft created for ${p.poNumber}.`,
                      );
                    }}
                    className="rounded bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Create GRN
                  </button>
                  {p.status !== 'CANCELLED' && p.status !== 'RECEIVED' && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/procurement/pos/${p.id}/revise`, { method: 'POST', token, body: JSON.stringify({ revisionReason: 'Terms updated' }) }).then(() => undefined), `Revised ${p.poNumber}.`)}
                      className="rounded bg-amber-100 px-2.5 py-1 font-semibold text-amber-800"
                    >
                      Revise
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 6. GRN & INSPECTION GATE */}
        {activeTab === 'grn' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><PackageCheck className="h-4 w-4 text-blueprint-600" /> GRN &amp; Inspection Gate ({grns.length})</h2>
            <p className="text-slate-500">Mandatory Rule: Goods enter available warehouse inventory only after Inspection PASSED or PARTIAL_PASS.</p>
            {grns.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span>{g.grnNumber} — {g.inspectionStatus} ({g.status}) | Return: {g.supplierReturnStatus ?? 'NONE'}</span>
                <div className="flex gap-1.5">
                  {g.inspectionStatus === 'PENDING_INSPECTION' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiFetch(`/procurement/grns/${g.id}/inspect-and-post`, {
                                method: 'POST',
                                token,
                                body: JSON.stringify({
                                  inspectionStatus: 'PASSED',
                                  acceptedItems: g.items.map((i) => ({ grnItemId: i.id, acceptedQty: Number(i.receivedQty), rejectedQty: 0 })),
                                }),
                              }).then(() => undefined),
                            `${g.grnNumber} PASSED and posted to Stock Ledger.`,
                          )
                        }
                        className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Pass &amp; Post
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiFetch(`/procurement/grns/${g.id}/inspect-and-post`, {
                                method: 'POST',
                                token,
                                body: JSON.stringify({
                                  inspectionStatus: 'QUARANTINED',
                                  acceptedItems: g.items.map((i) => ({ grnItemId: i.id, acceptedQty: 0, rejectedQty: 0, quarantinedQty: Number(i.receivedQty) })),
                                }),
                              }).then(() => undefined),
                            `${g.grnNumber} placed in QUARANTINE (not posted to stock).`,
                          )
                        }
                        className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Quarantine
                      </button>
                    </>
                  )}
                  {(g.inspectionStatus === 'REJECTED' || g.inspectionStatus === 'QUARANTINED') && g.supplierReturnStatus === 'NONE' && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/procurement/grns/${g.id}/supplier-return`, { method: 'POST', token, body: JSON.stringify({ status: 'RETURN_INITIATED' }) }).then(() => undefined), `Supplier return initiated for ${g.grnNumber}.`)}
                      className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Initiate Return
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 7. INVENTORY, TRANSFERS & STOCK LEDGER */}
        {activeTab === 'ledger' && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiFetch('/procurement/stores', { method: 'POST', token, body: JSON.stringify({ name: storeName, location: 'Main Site' }) }).then(() => setStoreName('')),
                  'Store Warehouse created.',
                );
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input value={storeName} onChange={(e) => setStoreName(e.target.value)} required placeholder="New Store Warehouse Name" className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">Add Store</button>
            </form>

            {stores.length >= 2 && materials.length >= 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    () =>
                      apiFetch('/procurement/stock/transfer', {
                        method: 'POST',
                        token,
                        body: JSON.stringify({ fromStoreId: trfFromStore, toStoreId: trfToStore, materialId: trfMatId, qty: Number(trfQty) }),
                      }).then(() => undefined),
                    'Warehouse stock transfer posted.',
                  );
                }}
                className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <select value={trfFromStore} onChange={(e) => setTrfFromStore(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {stores.map((s) => <option key={s.id} value={s.id}>From: {s.name}</option>)}
                </select>
                <select value={trfToStore} onChange={(e) => setTrfToStore(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {stores.map((s) => <option key={s.id} value={s.id}>To: {s.name}</option>)}
                </select>
                <select value={trfMatId} onChange={(e) => setTrfMatId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <input type="number" value={trfQty} onChange={(e) => setTrfQty(e.target.value)} className="w-24 rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white">Transfer Stock</button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-slate-900">Warehouse Stock Balances ({balances.length})</h2>
                {balances.map((b) => (
                  <div key={b.id} className="flex justify-between border-b border-slate-100 py-1.5">
                    <span>{b.material?.name} @ {b.store?.name}</span>
                    <span className="font-mono font-semibold">{Number(b.currentQty)} {b.material?.unit} (Avg ₹{Number(b.averageUnitCost)})</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ArrowLeftRight className="h-4 w-4 text-blueprint-600" /> Immutable Stock Ledger ({ledger.length})</h2>
                {ledger.map((l) => (
                  <div key={l.id} className="flex items-center justify-between border-b border-slate-100 py-1.5 font-mono">
                    <span>{l.movementType}: {Number(l.qtyDelta)} ({l.material?.name} @ {l.store?.name})</span>
                    {!l.isReversal && (
                      <button
                        type="button"
                        onClick={() => void runAction(() => apiFetch(`/procurement/stock/reverse/${l.id}`, { method: 'POST', token, body: JSON.stringify({ remarks: 'Correction reversal' }) }).then(() => undefined), 'Reversal entry posted.')}
                        className="rounded bg-slate-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 8. SUPPLIER INVOICE MATCHING */}
        {activeTab === 'invoices' && (
          <div className="space-y-4 text-xs">
            {pos.length > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const po = pos.find((p) => p.id === invPoId);
                  if (!po) return;
                  void runAction(
                    () =>
                      apiFetch('/procurement/supplier-invoices', {
                        method: 'POST',
                        token,
                        body: JSON.stringify({
                          vendorId: po.vendorId,
                          poId: po.id,
                          supplierInvoiceNo: invNo,
                          invoiceDate: new Date().toISOString(),
                          invoiceAmount: Number(invAmt),
                          gstAmount: Number(invGst || 0),
                        }),
                      }).then(() => setInvNo('')),
                    'Supplier invoice registered & 3-way matched.',
                  );
                }}
                className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <select value={invPoId} onChange={(e) => setInvPoId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                  {pos.map((p) => <option key={p.id} value={p.id}>{p.poNumber} — {p.vendor?.name}</option>)}
                </select>
                <input value={invNo} onChange={(e) => setInvNo(e.target.value)} required placeholder="Supplier Invoice No." className="w-44 rounded-lg border border-slate-200 px-3 py-2" />
                <input type="number" value={invAmt} onChange={(e) => setInvAmt(e.target.value)} required placeholder="Invoice Amount" className="w-32 rounded-lg border border-slate-200 px-3 py-2" />
                <input type="number" value={invGst} onChange={(e) => setInvGst(e.target.value)} placeholder="GST Amount" className="w-28 rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 font-semibold text-white">3-Way Match Invoice</button>
              </form>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-bold"><FileCheck2 className="h-4 w-4 text-blueprint-600" /> Supplier Invoice Matches ({invoices.length})</h2>
              {invoices.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                  <div>
                    <span className="font-semibold">{m.supplierInvoiceNo}</span> — {m.vendor?.name} ({m.po?.poNumber}) — ₹{Number(m.invoiceAmount).toLocaleString('en-IN')} [{m.matchStatus}]
                    {m.discrepancyNotes && <div className="text-[11px] text-slate-500">{m.discrepancyNotes}</div>}
                  </div>
                  {m.matchStatus === 'MATCHED' && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => apiFetch(`/procurement/supplier-invoices/${m.id}/authorize-payment`, { method: 'POST', token }).then(() => undefined), `Authorized payment & synced to Finance for ${m.supplierInvoiceNo}.`)}
                      className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                    >
                      Authorize Payment
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 9. AI COPILOT */}
        {activeTab === 'ai' && <ProcurementAiPanel token={token} />}
      </div>
    </AppShell>
  );
}
