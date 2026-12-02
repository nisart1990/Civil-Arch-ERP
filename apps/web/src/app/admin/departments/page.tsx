'use client';

import { AppShell } from '@/components/shell/AppShell';
import { Users } from 'lucide-react';

const DEPARTMENTS = [
  { code: 'ARCH', name: 'Architecture & Urban Design', head: 'Meera Kapoor', teams: ['Concept Studio', 'GFC Documentation', 'BIM Coordination'] },
  { code: 'CIVIL', name: 'Civil & Structural Engineering', head: 'Vikram Rao', teams: ['Substructure', 'Superstructure', 'QA/QC Lab'] },
  { code: 'QS-PROC', name: 'Quantity Surveying & Procurement', head: 'Sonal Desai', teams: ['Estimation & BOQ', 'Vendor Contracts'] },
  { code: 'FIN-HR', name: 'Finance, GST & HR', head: 'Rohan Iyer', teams: ['Accounts & GST', 'Payroll & Compliance'] },
];

export default function DepartmentsPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Department &amp; Team Management</h1>
          <p className="text-sm text-slate-500">Organizational hierarchy, department heads, and operational teams.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {DEPARTMENTS.map((dept) => (
            <div key={dept.code} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-blueprint-600">{dept.code}</span>
                <span className="text-xs text-slate-500">Head: {dept.head}</span>
              </div>
              <h2 className="mt-1.5 text-base font-semibold text-slate-900">{dept.name}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {dept.teams.map((team) => (
                  <span key={team} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    <Users className="h-3 w-3 text-slate-500" />
                    {team}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
