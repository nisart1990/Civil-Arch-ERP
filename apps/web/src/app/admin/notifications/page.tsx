'use client';

import { useState } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { BellRing } from 'lucide-react';

interface PrefRow {
  eventType: string;
  label: string;
  inApp: boolean;
  email: boolean;
  push: boolean;
}

const INITIAL_PREFS: PrefRow[] = [
  { eventType: 'WORKFLOW_APPROVAL', label: 'Approval Requests & Escalations', inApp: true, email: true, push: true },
  { eventType: 'DRAWING_GFC', label: 'GFC Drawing Releases & Revisions', inApp: true, email: true, push: false },
  { eventType: 'SECURITY_LOGIN', label: 'New Device Sign-in & MFA Alerts', inApp: true, email: true, push: true },
  { eventType: 'AI_ANOMALY', label: 'AI Cost & Schedule Anomaly Alerts', inApp: true, email: false, push: false },
];

export default function NotificationSettingsPage() {
  const [prefs, setPrefs] = useState(INITIAL_PREFS);

  const toggle = (idx: number, channel: 'inApp' | 'email' | 'push') => {
    setPrefs((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [channel]: !row[channel] } : row)),
    );
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Notification Settings</h1>
          <p className="text-sm text-slate-500">Configure In-App, Email Outbox, and Push delivery preferences per event type.</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BellRing className="h-4 w-4 text-blueprint-600" />
            Channel Matrix
          </h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="pb-2">Event Category</th>
                <th className="pb-2 text-center">In-App</th>
                <th className="pb-2 text-center">Email</th>
                <th className="pb-2 text-center">Push</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prefs.map((row, idx) => (
                <tr key={row.eventType}>
                  <td className="py-3 font-medium text-slate-800">{row.label}</td>
                  {(['inApp', 'email', 'push'] as const).map((ch) => (
                    <td key={ch} className="py-3 text-center">
                      <input
                        type="checkbox"
                        checked={row[ch]}
                        onChange={() => toggle(idx, ch)}
                        className="h-4 w-4 rounded border-slate-300 text-blueprint-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
