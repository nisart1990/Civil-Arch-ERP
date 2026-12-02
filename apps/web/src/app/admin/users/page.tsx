'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { Laptop, LogOut, ShieldCheck } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  employeeId?: string | null;
  isActive: boolean;
  mfaEnabled: boolean;
  roles: { role: { name: string } }[];
}

export default function UsersAdminPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [sessions, setSessions] = useState<{ id: string; ipAddress?: string | null; userAgent?: string | null; lastActiveAt: string }[]>([]);

  const loadData = useCallback(async () => {
    if (!token) return;
    const [u, s] = await Promise.all([
      apiFetch<UserRow[]>('/users', { token }).catch(() => []),
      apiFetch<typeof sessions>('/auth/sessions', { token }).catch(() => []),
    ]);
    setUsers(u);
    setSessions(s);
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleActive = async (u: UserRow) => {
    await apiFetch(`/users/${u.id}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    await loadData();
  };

  const revokeSession = async (sessionId: string) => {
    await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE', token });
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">User Management &amp; Sessions</h1>
          <p className="text-sm text-slate-500">Live user directory, activation control, MFA status, and session revocation.</p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">MFA</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-slate-900">{u.fullName}</p><p className="text-slate-500">{u.email}</p></td>
                  <td className="px-4 py-3">{u.roles.map((r) => r.role.name).join(', ') || 'Member'}</td>
                  <td className="px-4 py-3">{u.mfaEnabled ? <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold"><ShieldCheck className="h-3 w-3" /> Enabled</span> : 'Off'}</td>
                  <td className="px-4 py-3">{u.isActive ? 'Active' : 'Deactivated'}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleActive(u)} className="font-semibold text-blueprint-600 hover:underline">
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Laptop className="h-4 w-4 text-blueprint-600" /> Active Sessions ({sessions.length})</h2>
          {sessions.map((s) => (
            <div key={s.id} className="mt-2 flex items-center justify-between border-b border-slate-100 pb-2">
              <span>{s.ipAddress ?? 'Unknown IP'} • {s.userAgent?.slice(0, 60)}</span>
              <button onClick={() => revokeSession(s.id)} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-red-600"><LogOut className="h-3 w-3" /> Revoke</button>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
