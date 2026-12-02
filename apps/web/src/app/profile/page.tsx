'use client';

import { AppShell } from '@/components/shell/AppShell';
import { Shield, UserCheck } from 'lucide-react';

export default function ProfilePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blueprint-100 text-lg font-bold text-blueprint-700">
              AM
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Arjun Mehta</h1>
              <p className="text-xs text-slate-500">arjun.mehta@apexinfra.in • Managing Director</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <Shield className="mt-0.5 h-4 w-4 text-blueprint-600" />
              <div>
                <p className="text-xs font-semibold text-slate-800">Session Security</p>
                <p className="text-xs text-slate-500">JWT + Rotating Refresh Token • MFA Recommended</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 text-emerald-600" />
              <div>
                <p className="text-xs font-semibold text-slate-800">Tenant Scope</p>
                <p className="text-xs text-slate-500">APEX-IN-01 (All Branches &amp; Projects)</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
