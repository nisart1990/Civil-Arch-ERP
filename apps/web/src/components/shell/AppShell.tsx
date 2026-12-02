'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCircle2,
} from 'lucide-react';
import { SYSTEM_ROLES, type RoleCode } from '@erp/shared-types';
import { SIDEBAR_NAV_GROUPS } from '@/config/navigation';
import { apiFetch, useAuth } from '@/lib/api';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationDrawer, type NotificationItem } from './NotificationDrawer';

interface AppShellProps {
  children: ReactNode;
  activeRole?: RoleCode;
  onRoleChange?: (role: RoleCode) => void;
}

export function AppShell({
  children,
  activeRole = 'MANAGING_DIRECTOR',
  onRoleChange,
}: AppShellProps) {
  const pathname = usePathname();
  const { user, token, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!token) return;
    apiFetch<{ id: string; title: string; body: string; createdAt: string; readAt: string | null }[]>(
      '/platform/notifications',
      { token },
    )
      .then((rows) => {
        setNotifications(
          rows.map((r) => ({
            id: r.id,
            title: r.title,
            body: r.body,
            time: new Date(r.createdAt).toLocaleString(),
            unread: !r.readAt,
          })),
        );
      })
      .catch(() => {});
  }, [token]);

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (token) {
      await apiFetch('/platform/notifications/mark-all-read', { method: 'POST', token }).catch(() => {});
    }
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-slate-950 text-slate-200 transition-all duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-72'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blueprint-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-bold tracking-tight text-white">CivilArch ERP</p>
                <p className="text-[11px] text-slate-400">{user?.company?.name ?? 'Sign in to connect'}</p>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {SIDEBAR_NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.title}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href.split('?')[0]);
                  return (
                    <li key={item.moduleKey}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-blueprint-600/20 text-white ring-1 ring-inset ring-blueprint-500/40'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{collapsed ? item.label.slice(0, 2).toUpperCase() : item.label}</span>
                        {!collapsed && item.badge && (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-blueprint-100">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-3">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <Link href="/profile" className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-900">
                <UserCircle2 className="h-5 w-5 shrink-0 text-slate-400" />
                {!collapsed && (
                  <div className="truncate">
                    <p className="truncate font-medium text-white">{user.fullName}</p>
                    <p className="truncate text-[11px] text-slate-400">{user.company.slug}</p>
                  </div>
                )}
              </Link>
              {!collapsed && (
                <button onClick={logout} title="Sign Out" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <Link href="/login" className="flex items-center justify-center gap-2 rounded-lg bg-blueprint-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blueprint-700">
              <LogIn className="h-4 w-4" />
              {!collapsed && <span>Sign In / Register</span>}
            </Link>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <button onClick={() => setSearchOpen(true)} className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-white sm:w-72">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="truncate">Search projects, users, branches...</span>
              <kbd className="ml-auto hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline">Ctrl K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {onRoleChange && (
              <select
                value={activeRole}
                onChange={(e) => onRoleChange(e.target.value as RoleCode)}
                aria-label="Preview Role Dashboard"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-blueprint-500 focus:outline-none"
              >
                {SYSTEM_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>Role: {r.label}</option>
                ))}
              </select>
            )}

            <button onClick={() => setNotifOpen(true)} className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50" aria-label="Open notifications">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blueprint-600 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <Link href="/settings" className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50" aria-label="Settings">
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {!user && (
          <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 lg:px-6">
            <span>You are not signed in. Sign in or register a company workspace to load and save live database records.</span>
            <Link href="/login" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700">
              Sign In / Register
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <NotificationDrawer open={notifOpen} notifications={notifications} onClose={() => setNotifOpen(false)} onMarkAllRead={handleMarkAllRead} />
    </div>
  );
}
