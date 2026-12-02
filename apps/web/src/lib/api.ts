'use client';

import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export interface AuthUser {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  userType: string;
  mfaEnabled: boolean;
  roles: string[];
  permissions: string[];
  company: {
    id: string;
    name: string;
    slug: string;
    brandColor: string;
    gstin?: string | null;
  };
}

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (companySlug: string, email: string, password: string, totpCode?: string) => Promise<{ mfaRequired?: boolean }>;
  registerCompany: (payload: {
    companyName: string;
    slug: string;
    gstin?: string;
    adminName: string;
    adminEmail: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'civilarch_access_token';

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const token = options.token ?? (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    data?: T;
    message?: string;
    error?: { message?: string };
  };

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    throw new Error(json.error?.message || json.message || `API Error (${res.status})`);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null);
    if (!activeToken) {
      setToken(null);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<AuthUser>('/auth/me', { token: activeToken });
      setToken(activeToken);
      setUser(me);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = async (companySlug: string, email: string, password: string, totpCode?: string) => {
    const res = await apiFetch<{ accessToken?: string; mfaRequired?: boolean }>('/auth/login', {
      method: 'POST',
      token: null,
      body: JSON.stringify({ companySlug, email, password, totpCode }),
    });
    if (res.mfaRequired) {
      return { mfaRequired: true };
    }
    if (res.accessToken) {
      localStorage.setItem(TOKEN_KEY, res.accessToken);
      await refreshMe(res.accessToken);
    }
    return {};
  };

  const registerCompany = async (payload: {
    companyName: string;
    slug: string;
    gstin?: string;
    adminName: string;
    adminEmail: string;
    password: string;
  }) => {
    await apiFetch('/auth/register-company', {
      method: 'POST',
      token: null,
      body: JSON.stringify(payload),
    });
    await login(payload.slug, payload.adminEmail, payload.password);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    router.push('/login');
  };

  return createElement(
    AuthContext.Provider,
    { value: { token, user, loading, login, registerCompany, logout, refreshMe } },
    children,
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
