'use client';

import { useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  SYSTEM_ROLES,
  type AccessScopeType,
  type RoleCode,
} from '@erp/shared-types';
import { Shield } from 'lucide-react';

export default function RolesPermissionsPage() {
  const [selectedRole, setSelectedRole] = useState<RoleCode>('PROJECT_MANAGER');
  const [scope, setScope] = useState<AccessScopeType>('PROJECT');
  const [matrix, setMatrix] = useState<Record<string, boolean>>({
    'PROJECT:VIEW': true,
    'PROJECT:EDIT': true,
    'BOQ:VIEW': true,
    'BOQ:APPROVE': true,
    'DRAWING:VIEW': true,
    'SITE:VIEW': true,
    'SITE:APPROVE': true,
  });

  const togglePerm = (mod: string, action: string) => {
    const key = `${mod}:${action}`;
    setMatrix((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeRoleObj = SYSTEM_ROLES.find((r) => r.code === selectedRole);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Roles &amp; Permissions Matrix</h1>
            <p className="text-sm text-slate-500">
              21 configurable enterprise roles with 11 granular actions and multi-level access scoping.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Access Scope:</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as AccessScopeType)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="COMPANY">Company-wide</option>
              <option value="BRANCH">Branch-scoped</option>
              <option value="DEPARTMENT">Department-scoped</option>
              <option value="PROJECT">Project-scoped</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          {/* 21 Roles List */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Roles ({SYSTEM_ROLES.length})
            </p>
            <div className="max-h-[540px] space-y-1 overflow-y-auto">
              {SYSTEM_ROLES.map((role) => (
                <button
                  key={role.code}
                  onClick={() => setSelectedRole(role.code)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                    selectedRole === role.code
                      ? 'bg-blueprint-50 font-semibold text-blueprint-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{role.label}</span>
                  {role.isPrivileged && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                      MFA
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Permission Grid */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Shield className="h-4 w-4 text-blueprint-600" />
                  {activeRoleObj?.label}
                </h2>
                <p className="text-xs text-slate-500">{activeRoleObj?.description}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                Scope: {scope}
              </span>
            </div>

            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Module</th>
                  {PERMISSION_ACTIONS.map((action) => (
                    <th key={action} className="px-1.5 py-2 text-center font-semibold">
                      {action.replace('_', ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PERMISSION_MODULES.map((mod) => (
                  <tr key={mod} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3 font-semibold text-slate-800">{mod}</td>
                    {PERMISSION_ACTIONS.map((action) => {
                      const key = `${mod}:${action}`;
                      return (
                        <td key={action} className="px-1.5 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(matrix[key])}
                            onChange={() => togglePerm(mod, action)}
                            aria-label={`${mod} ${action}`}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blueprint-600 focus:ring-blueprint-500"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
