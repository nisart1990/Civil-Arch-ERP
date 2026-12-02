'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { History } from 'lucide-react';
import { apiFetch, useAuth } from '@/lib/api';

export default function AuditLogsPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState<{ id: string; createdAt: string; actorId?: string | null; action: string; entityType: string; entityId: string; ipAddress?: string | null }[]>([]);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    apiFetch<typeof logs>('/platform/audit-logs?limit=50', { token }).then(setLogs).catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Immutable Audit Logs</h1>
          <p className="text-sm text-slate-500">Live security, permission, and configuration audit trail from PostgreSQL.</p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr><th className="px-4 py-3">Timestamp</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">Actor ID</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-slate-500">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3"><span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold"><History className="h-3 w-3 text-blueprint-600" /> {log.action}</span></td>
                  <td className="px-4 py-3">{log.entityType} ({log.entityId.slice(0, 8)})</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{log.actorId?.slice(0, 8) ?? 'system'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
