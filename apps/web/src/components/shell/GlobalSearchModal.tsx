'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, X, FolderKanban, Layers, ArrowRight, Users, MapPin } from 'lucide-react';
import { SIDEBAR_NAV_GROUPS } from '@/config/navigation';
import { apiFetch, useAuth } from '@/lib/api';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchResults {
  projects: { id: string; code: string; name: string; status: string }[];
  users: { id: string; fullName: string; email: string }[];
  branches: { id: string; code: string; name: string }[];
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const { token } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>({ projects: [], users: [], branches: [] });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !token || !query.trim()) {
      setResults({ projects: [], users: [], branches: [] });
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<SearchResults>(`/platform/search?q=${encodeURIComponent(query.trim())}`, { token })
        .then(setResults)
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [open, query, token]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedModules = SIDEBAR_NAV_GROUPS.flatMap((g) => g.items).filter((item) =>
    item.label.toLowerCase().includes(q),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-20 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-5 w-5 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search live projects, users, branches, or ERP modules..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close search">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 space-y-3 overflow-y-auto p-3">
          {results.projects.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Projects</p>
              {results.projects.map((p) => (
                <Link key={p.id} href={`/projects?id=${p.id}`} onClick={onClose} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-slate-50">
                  <span className="flex items-center gap-2.5 font-medium text-slate-800">
                    <FolderKanban className="h-4 w-4 text-blueprint-600" />
                    {p.name} <span className="text-xs text-slate-400">{p.code}</span>
                  </span>
                  <span className="text-xs text-slate-500">{p.status}</span>
                </Link>
              ))}
            </div>
          )}

          {results.users.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Users</p>
              {results.users.map((u) => (
                <Link key={u.id} href="/admin/users" onClick={onClose} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  <Users className="h-4 w-4 text-slate-400" /> {u.fullName} ({u.email})
                </Link>
              ))}
            </div>
          )}

          {results.branches.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Branches</p>
              {results.branches.map((b) => (
                <Link key={b.id} href="/admin/branches" onClick={onClose} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  <MapPin className="h-4 w-4 text-slate-400" /> {b.name} ({b.code})
                </Link>
              ))}
            </div>
          )}

          <div>
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">ERP Modules</p>
            {matchedModules.slice(0, 6).map((mod) => (
              <Link key={mod.moduleKey} href={mod.href} onClick={onClose} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                <span className="flex items-center gap-2.5"><Layers className="h-4 w-4 text-slate-400" />{mod.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
