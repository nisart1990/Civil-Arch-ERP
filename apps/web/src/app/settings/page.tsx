'use client';

import { useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Building2, CalendarDays, Hash, Landmark, Palette } from 'lucide-react';

const TABS = ['Company & Branding', 'Tax & Financial Years', 'Cost Centres', 'Numbering Series'] as const;

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Company & Branding');
  const [companyName, setCompanyName] = useState('Apex Infra & Design Ltd.');
  const [legalName, setLegalName] = useState('Apex Infrastructure & Architecture Private Limited');
  const [gstin, setGstin] = useState('27AABCA1234E1Z5');
  const [brandColor, setBrandColor] = useState('#1d4ed8');
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('Company configuration saved.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Company Settings</h1>
            <p className="text-sm text-slate-500">
              Multi-company profile, branding, GSTIN/taxation, cost centres, financial years, and numbering series.
            </p>
          </div>
          {savedMsg && (
            <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              {savedMsg}
            </span>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === tab
                  ? 'border-blueprint-600 text-blueprint-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === 'Company & Branding' && (
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Building2 className="h-3.5 w-3.5 text-blueprint-600" />
                Display Name
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Registered Legal Name</label>
              <input
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Registered Address</label>
              <input
                defaultValue="14th Floor, Maker Chambers, Nariman Point, Mumbai, MH 400021"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Palette className="h-3.5 w-3.5 text-blueprint-600" />
                Primary Brand Color
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input type="color" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="h-9 w-12 rounded border border-slate-200" />
                <span className="font-mono text-xs text-slate-600">{brandColor}</span>
              </div>
            </div>
            <div className="flex items-end justify-end">
              <button type="submit" className="rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
                Save Company Profile
              </button>
            </div>
          </form>
        )}

        {activeTab === 'Tax & Financial Years' && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Landmark className="h-4 w-4 text-blueprint-600" />
                GSTIN &amp; Statutory Identifiers
              </h2>
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="font-medium text-slate-600">Primary GSTIN</label>
                  <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-slate-600">PAN</label>
                    <input defaultValue="AABCA1234E" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="font-medium text-slate-600">TAN</label>
                    <input defaultValue="MUMA12345B" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CalendarDays className="h-4 w-4 text-blueprint-600" />
                Financial Years
              </h2>
              <ul className="mt-4 divide-y divide-slate-100 text-xs">
                <li className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-slate-900">FY 2026–27</p>
                    <p className="text-slate-500">01 Apr 2026 — 31 Mar 2027</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">Active</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-slate-900">FY 2025–26</p>
                    <p className="text-slate-500">01 Apr 2025 — 31 Mar 2026</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">Locked</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'Cost Centres' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Configured Cost Centres</h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="pb-2">Code</th>
                  <th className="pb-2">Cost Centre Name</th>
                  <th className="pb-2">Branch</th>
                  <th className="pb-2">Annual Budget</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 font-mono font-semibold">CC-CIV-01</td>
                  <td className="py-2.5">Civil &amp; Structural Execution</td>
                  <td className="py-2.5">Mumbai HQ</td>
                  <td className="py-2.5">₹42.0 Cr</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-mono font-semibold">CC-ARC-02</td>
                  <td className="py-2.5">Architecture &amp; BIM Studio</td>
                  <td className="py-2.5">Bengaluru Studio</td>
                  <td className="py-2.5">₹8.5 Cr</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'Numbering Series' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Hash className="h-4 w-4 text-blueprint-600" />
              Company Document Numbering Series
            </h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="pb-2">Entity</th>
                  <th className="pb-2">Prefix</th>
                  <th className="pb-2">Next Seq</th>
                  <th className="pb-2">Preview</th>
                  <th className="pb-2">Reset Policy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { entity: 'PROJECT', prefix: 'PRJ-26-', next: 7, preview: 'PRJ-26-0007', policy: 'FINANCIAL_YEAR' },
                  { entity: 'PURCHASE_ORDER', prefix: 'PO-26-', next: 85, preview: 'PO-26-0085', policy: 'FINANCIAL_YEAR' },
                  { entity: 'RA_BILL', prefix: 'RA-26-', next: 20, preview: 'RA-26-0020', policy: 'FINANCIAL_YEAR' },
                ].map((row) => (
                  <tr key={row.entity}>
                    <td className="py-2.5 font-semibold text-slate-800">{row.entity}</td>
                    <td className="py-2.5 font-mono">{row.prefix}</td>
                    <td className="py-2.5">{row.next}</td>
                    <td className="py-2.5 font-mono text-blueprint-600">{row.preview}</td>
                    <td className="py-2.5 text-slate-500">{row.policy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
