'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ROLES } from '@/lib/data';

export default function AuthPage() {
  const [tab, setTab] = useState<'phone' | 'email' | 'google'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [role, setRole] = useState<string>(ROLES[0]);
  const [signedIn, setSignedIn] = useState(false);
  const [forgot, setForgot] = useState(false);

  if (signedIn) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">👋</p>
        <h1 className="mt-4 text-3xl font-bold">Welcome to Brikflo</h1>
        <p className="mt-2 text-gray-600">Signed in as <strong>{role}</strong> (demo account). Your profile is 60% complete — add KYC documents to unlock full features.</p>
        <div className="mx-auto mt-6 h-3 max-w-md overflow-hidden rounded-full bg-gray-100"><div className="h-full w-[60%] bg-brand" /></div>
        <p className="mt-2 text-sm text-gray-500">Profile completion: 60%</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/dashboard/${role === 'Admin' ? 'admin' : role === 'Seller / Owner' || role === 'Agent / Broker' ? 'seller' : role === 'Hotel Host' ? 'host' : role === 'Builder' ? 'builder' : 'user'}`} className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Go to my dashboard</Link>
          <Link href="/" className="rounded-full border border-gray-200 px-5 py-2.5 font-semibold">Browse Brikflo</Link>
        </div>
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-gray-100 p-5 text-left">
          <h2 className="font-semibold">KYC documents (demo upload)</h2>
          <input type="file" className="mt-3 w-full text-sm" aria-label="Upload KYC document" />
          <p className="mt-2 text-xs text-gray-500">Accepted: Aadhaar, PAN, or GST certificate. Files stay on your device in this demo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-3xl font-bold">Sign in to Brikflo</h1>
      <p className="mt-1 text-gray-600">Demo auth — no real account is created.</p>
      <div className="mt-6 flex gap-2">
        {([['phone', 'Phone OTP'], ['email', 'Email'], ['google', 'Google']] as const).map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-full py-2 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'bg-gray-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'phone' && (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); if (!otpSent) setOtpSent(true); else if (otp === '123456') setSignedIn(true); else alert('Demo OTP is 123456.'); }}>
          <div><label className="text-sm font-medium" htmlFor="phone">Mobile number</label><input id="phone" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
          {otpSent && <div><label className="text-sm font-medium" htmlFor="otp">OTP — demo code is 123456</label><input id="otp" required value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>}
          <button className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">{otpSent ? 'Verify & sign in' : 'Send OTP'}</button>
        </form>
      )}
      {tab === 'email' && (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); setSignedIn(true); }}>
          <div><label className="text-sm font-medium" htmlFor="email">Email</label><input id="email" required type="email" placeholder="you@example.com" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="password">Password</label><input id="password" required type="password" placeholder="••••••••" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
          <button className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Sign in with email</button>
          <button type="button" onClick={() => setForgot(!forgot)} className="w-full text-sm font-medium text-brand">Forgot password?</button>
          {forgot && <p className="rounded-lg bg-brand-light p-3 text-sm">Demo reset: a reset link would be emailed to you. In this demo, just sign in with any password.</p>}
        </form>
      )}
      {tab === 'google' && (
        <div className="mt-6">
          <button onClick={() => setSignedIn(true)} className="w-full rounded-lg border border-gray-200 py-3 font-semibold hover:border-brand">Continue with Google (demo)</button>
          <p className="mt-3 text-center text-xs text-gray-500">Demo only — no Google account is connected.</p>
        </div>
      )}

      <div className="mt-8">
        <label className="text-sm font-medium" htmlFor="role">I am a…</label>
        <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
        <p className="mt-2 text-xs text-gray-500">Your role decides which dashboard you land on after sign-in.</p>
      </div>
    </div>
  );
}
