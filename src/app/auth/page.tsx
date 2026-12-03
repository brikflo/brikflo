'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ROLES } from '@/lib/data';
import { store, type AuthState } from '@/lib/store';

export default function AuthPage() {
  const [tab, setTab] = useState<'phone' | 'email' | 'google'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [role, setRole] = useState<string>(ROLES[0]);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [forgot, setForgot] = useState(false);
  const [kycFile, setKycFile] = useState<string | null>(null);
  useEffect(() => { const a = store.getAuth(); setAuth(a); setKycFile(a?.kycFile || null); }, []);

  const signIn = (method: AuthState['method']) => {
    const a: AuthState = { role, method, kycFile: kycFile || undefined };
    store.setAuth(a);
    setAuth(a);
  };
  const signOut = () => { store.clearAuth(); setAuth(null); setOtpSent(false); setOtp(''); };
  // (f) Agents belong on the Seller / Agent dashboard, not the Builder one.
  const dashboardFor = (r: string) => r === 'Admin' ? 'admin' : r === 'Seller / Owner' || r === 'Agent / Broker' ? 'seller' : r === 'Builder' ? 'builder' : r === 'Hotel Host' ? 'host' : 'user';

  if (auth) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">👋</p>
        <h1 className="mt-4 text-3xl font-bold">Welcome to Brikflo</h1>
        <p className="mt-2 text-dim">Signed in as <strong>{auth.role}</strong> via {auth.method === 'phone' ? 'phone OTP' : auth.method} (demo account — saved on this device). Your profile is 60% complete (demo) — add KYC documents to unlock full features.</p>
        <div className="mx-auto mt-6 h-3 max-w-md overflow-hidden rounded-full bg-surface2"><div className="h-full w-[60%] bg-brand" /></div>
        <p className="mt-2 text-sm text-faint">Profile completion: 60% (demo)</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/dashboard/${dashboardFor(auth.role)}`} className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Go to my dashboard</Link>
          <Link href="/" className="rounded-full border border-line px-5 py-2.5 font-semibold">Browse Brikflo</Link>
          <button onClick={signOut} className="rounded-full border border-line px-5 py-2.5 font-semibold text-dim">Sign out</button>
        </div>
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-line p-5 text-left">
          <h2 className="font-semibold">KYC documents (demo upload — demo only, not a real verification)</h2>
          <input type="file" className="mt-3 w-full text-sm" aria-label="Upload KYC document" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { setKycFile(f.name); store.setAuth({ ...auth, kycFile: f.name }); }
          }} />
          {kycFile ? <p className="mt-2 rounded-lg bg-green-50 p-3 text-sm text-green-800">✓ {kycFile} attached (demo — kept on this device).</p> : <p className="mt-2 text-xs text-faint">Accepted: Aadhaar, PAN, or GST certificate. Files stay on your device in this demo.</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="bf-card rounded-2xl p-6 sm:p-8">
      <h1 className="font-display text-3xl font-extrabold text-text">Demo sign-in</h1>
      <p className="mt-1 text-dim">Demo sign-in — no real account is created. Your sign-in is saved on this device only.</p>
      <div className="mt-6 flex gap-2">
        {([['phone', 'Phone OTP'], ['email', 'Email'], ['google', 'Google']] as const).map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-full py-2 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'bg-surface2'}`}>{l}</button>
        ))}
      </div>

      {tab === 'phone' && (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); if (!otpSent) setOtpSent(true); else if (otp === '123456') signIn('phone'); else setOtpError('Wrong code — please try again.'); }}>
          <div><label className="text-sm font-medium" htmlFor="phone">Mobile number</label><input id="phone" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98100 12345" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          {otpSent && <div><label className="text-sm font-medium" htmlFor="otp">OTP — demo code is 123456</label><input id="otp" required value={otp} onChange={(e) => { setOtp(e.target.value); setOtpError(''); }} placeholder="123456" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>}
          {otpError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{otpError}</p>}
          <button className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white">{otpSent ? 'Verify & sign in' : 'Send OTP'}</button>
        </form>
      )}
      {tab === 'email' && (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); signIn('email'); }}>
          <div><label className="text-sm font-medium" htmlFor="email">Email</label><input id="email" required type="email" placeholder="you@example.com" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="password">Password</label><input id="password" required type="password" placeholder="••••••••" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <button className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white">Sign in with email</button>
          <button type="button" onClick={() => setForgot(!forgot)} className="w-full text-sm font-medium text-brand">Forgot password?</button>
          {forgot && <p className="rounded-xl bg-coral/10 p-3 text-sm">Demo reset: a reset link would be emailed to you. In this demo, just sign in with any password.</p>}
        </form>
      )}
      {tab === 'google' && (
        <div className="mt-6">
          <button onClick={() => signIn('google')} className="w-full rounded-lg border border-line py-3 font-semibold hover:border-brand">Continue with Google (demo)</button>
          <p className="mt-3 text-center text-xs text-faint">Demo only — no Google account is connected.</p>
        </div>
      )}

      <div className="mt-8">
        <label className="text-sm font-medium" htmlFor="role">I am a…</label>
        <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2">
          {ROLES.filter((r) => r !== 'Admin').map((r) => <option key={r}>{r}</option>)}
        </select>
        <p className="mt-2 text-xs text-faint">Your role decides which dashboard you land on after sign-in.</p>
      </div>
      </div>
    </div>
  );
}
