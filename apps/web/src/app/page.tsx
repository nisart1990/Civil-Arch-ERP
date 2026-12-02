'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { RoleCode } from '@erp/shared-types';
import { AppShell } from '@/components/shell/AppShell';
import { ROLE_DASHBOARD_DATA } from '@/config/navigation';
import { apiFetch, useAuth } from '@/lib/api';

interface DashboardSummary {
  activeProjectsCount: number;
  delayedCount: number;
  totalContractValue: number;
  leadsCount: number;
  proposalsCount: number;
  overdueInvoices: number;
  openNcrs: number;
}

interface LiveProject {
  id: string;
  code: string;
  name: string;
  status: string;
  progressPercent: number;
  budget?: string | number | null;
}

export default function DashboardPage() {
  const { token } = useAuth();
  const [activeRole, setActiveRole] = useState<RoleCode>('MANAGING_DIRECTOR');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [projects, setProjects] = useState<LiveProject[]>([]);

  useEffect(() => {
    if (!token) return;
    apiFetch<DashboardSummary>('/projects/dashboard/summary', { token }).then(setSummary).catch(() => {});
    apiFetch<LiveProject[]>('/projects', { token }).then(setProjects).catch(() => {});
  }, [token]);

  const roleTemplate = ROLE_DASHBOARD_DATA[activeRole] ?? ROLE_DASHBOARD_DATA.MANAGING_DIRECTOR!;

  const metrics = summary
    ? [
        { label: 'Active Projects', value: String(summary.activeProjectsCount), delta: `${summary.delayedCount} delayed`, tone: summary.delayedCount > 0 ? 'warning' : 'positive' },
        { label: 'Portfolio Contract Value', value: `₹${(summary.totalContractValue / 1e7).toFixed(2)} Cr`, delta: 'Live from Projects', tone: 'positive' },
        { label: 'CRM Leads / Proposals', value: `${summary.leadsCount} / ${summary.proposalsCount}`, delta: 'Active pipeline', tone: 'neutral' },
        { label: 'Open Invoices / NCRs', value: `${summary.overdueInvoices} / ${summary.openNcrs}`, delta: 'Pending closure', tone: summary.openNcrs > 0 ? 'warning' : 'positive' },
      ]
    : roleTemplate.metrics;

  return (
    <AppShell activeRole={activeRole} onRoleChange={setActiveRole}>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blueprint-50 px-2.5 py-0.5 text-[11px] font-semibold text-blueprint-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {token ? 'Connected to Live API' : 'Preview Mode (Sign in for live DB)'}
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">{roleTemplate.headline}</h1>
            <p className="mt-0.5 text-sm text-slate-500">{roleTemplate.subtitle}</p>
          </div>
          <Link href="/projects" className="inline-flex items-center gap-1.5 rounded-lg bg-blueprint-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blueprint-700">
            Open Project Workspace
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">{metric.label}</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{metric.value}</p>
              <p className={`mt-1 text-xs font-medium ${metric.tone === 'positive' ? 'text-emerald-600' : metric.tone === 'warning' ? 'text-amber-600' : 'text-slate-500'}`}>
                {metric.delta}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">Active Projects</h2>
              <Link href="/projects" className="text-xs font-semibold text-blueprint-600 hover:underline">View All →</Link>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {projects.length === 0 ? (
                <p className="py-6 text-center text-slate-400">
                  {token ? 'No projects created yet. Convert a proposal or create a project in /projects.' : 'Sign in to view live projects.'}
                </p>
              ) : (
                projects.slice(0, 5).map((prj) => (
                  <div key={prj.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">{prj.code} — {prj.name}</p>
                      <p className="text-slate-500">Budget ₹{Number(prj.budget ?? 0).toLocaleString('en-IN')}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-slate-700">{prj.progressPercent}%</span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{prj.status}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">Platform Status</h2>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Multi-Tenant Prisma &amp; RBAC</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Live REST API (`/api/v1`)</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Double-Entry Accounting &amp; GST</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Offline Field Sync &amp; 3D BIM</li>
            </ul>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
