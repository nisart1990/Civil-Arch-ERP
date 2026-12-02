'use client';

import { Bell, CheckCheck, X } from 'lucide-react';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
}

interface NotificationDrawerProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
}

export function NotificationDrawer({
  open,
  notifications,
  onClose,
  onMarkAllRead,
}: NotificationDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-blueprint-600" />
            <h2 className="text-sm font-semibold text-slate-900">Notification Centre</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blueprint-600 hover:bg-blueprint-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`px-5 py-4 transition-colors ${item.unread ? 'bg-blueprint-50/40' : 'bg-white'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">{item.title}</p>
                {item.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blueprint-600" />}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.body}</p>
              <p className="mt-2 text-[11px] font-medium text-slate-400">{item.time}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
