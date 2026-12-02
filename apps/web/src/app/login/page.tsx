'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Lock, Mail, UserPlus } from 'lucide-react';
import { useAuth } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { login, registerCompany } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Login fields
  const [companySlug, setCompanySlug] = useState('apex-infra');
  const [email, setEmail] = useState('admin@apexinfra.in');
  const [password, setPassword] = useState('Admin@1234');
  const [totpCode, setTotpCode] = useState('');
  const [mfaNeeded, setMfaNeeded] = useState(false);

  // Register fields
  const [companyName, setCompanyName] = useState('');
  const [regSlug, setRegSlug] = useState('');
  const [gstin, setGstin] = useState('');
  const [adminName, setAdminName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await login(companySlug, email, password, totpCode || undefined);
      if (res.mfaRequired) {
        setMfaNeeded(true);
        setBusy(false);
        return;
      }
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await registerCompany({
        companyName,
        slug: regSlug,
        gstin: gstin || undefined,
        adminName,
        adminEmail: regEmail,
        password: regPassword,
      });
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-white p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blueprint-600 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">CivilArch ERP</h1>
            <p className="text-xs text-slate-500">Multi-Tenant Civil &amp; Architecture Platform</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`rounded-md py-2 ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`rounded-md py-2 ${mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Register Company
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-3.5 text-xs">
            <div>
              <label className="font-semibold text-slate-700">Company Workspace Slug</label>
              <input value={companySlug} onChange={(e) => setCompanySlug(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="flex items-center gap-1 font-semibold text-slate-700"><Mail className="h-3.5 w-3.5" /> Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="flex items-center gap-1 font-semibold text-slate-700"><Lock className="h-3.5 w-3.5" /> Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            {mfaNeeded && (
              <div>
                <label className="font-semibold text-amber-700">TOTP Authenticator Code (6 digits)</label>
                <input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} required placeholder="123456" className="mt-1 w-full rounded-lg border border-amber-300 px-3 py-2 font-mono text-sm" />
              </div>
            )}
            <button disabled={busy} type="submit" className="w-full rounded-lg bg-blueprint-600 py-2.5 text-xs font-bold text-white hover:bg-blueprint-700 disabled:opacity-60">
              {busy ? 'Signing in...' : 'Sign In to Workspace'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700">Company Name</label>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required placeholder="Hubli Infra & Design Pvt Ltd" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-700">Workspace Slug</label>
                <input value={regSlug} onChange={(e) => setRegSlug(e.target.value)} required placeholder="hubli-infra" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">GSTIN (Optional)</label>
                <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29AABCH1234E1Z5" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm" />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Admin Full Name</label>
              <input value={adminName} onChange={(e) => setAdminName(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Admin Email</label>
              <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Password (min 8 chars)</label>
              <input type="password" minLength={8} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <button disabled={busy} type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blueprint-600 py-2.5 text-xs font-bold text-white hover:bg-blueprint-700 disabled:opacity-60">
              <UserPlus className="h-4 w-4" />
              {busy ? 'Provisioning Tenant...' : 'Create Company & Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
