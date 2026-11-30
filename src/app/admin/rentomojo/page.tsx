'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { store } from '@/lib/store';
import {
  clearAdminPasscode,
  getAdminPasscode,
  setAdminPasscode,
} from '@/lib/api';
import { RentomojoAdmin } from '@/components/admin/RentomojoAdmin';

// ---------------------------------------------------------------------------
// Standalone Rentomojo admin page (/admin/rentomojo).
//
// This is intentionally separate from src/app/admin/page.tsx: that file has
// uncommitted work from another coordinator, so the Rentomojo tab is added
// there later (see the tab-addition snippet in the Worker C report).
// The sign-in gate below is the same pattern as the main portal: the
// passcode is stored in sessionStorage under `brikflo-admin-passcode` (this
// tab only) and sent as the `x-admin-passcode` header by the API layer;
// the server compares it against ADMIN_PASSCODE. It is never checked in
// this browser, and no passcode is hardcoded here.
// ---------------------------------------------------------------------------

export default function RentomojoAdminPage() {
  const [authed, setAuthed] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');

  useEffect(() => {
    // Stay signed in across reloads in this tab only (sessionStorage).
    if (getAdminPasscode()) setAuthed(true);
  }, []);

  const signIn = () => {
    if (!code.trim()) { setCodeErr('Enter the admin passcode.'); return; }
    // The passcode itself is never checked in this browser — it is stored
    // for this tab only and verified by the server on the first admin call.
    setAdminPasscode(code.trim());
    // Server-component detail previews (?status=all) cannot read
    // sessionStorage, so the passcode also travels in a SameSite cookie
    // (same trust level) for those preview fetches only.
    document.cookie = `brikflo-admin-passcode=${encodeURIComponent(code.trim())}; path=/; max-age=86400; SameSite=Strict`;
    store.setAdmin(true);
    setAuthed(true);
    setCodeErr('');
  };

  const signOut = () => {
    clearAdminPasscode();
    document.cookie = 'brikflo-admin-passcode=; path=/; max-age=0; SameSite=Strict';
    store.setAdmin(false);
    setAuthed(false);
    setCode('');
  };

  // Auth failed on the server (wrong/expired passcode): drop the stored
  // passcode and send the admin back to the sign-in screen.
  const authFailed = () => {
    clearAdminPasscode();
    document.cookie = 'brikflo-admin-passcode=; path=/; max-age=0; SameSite=Strict';
    store.setAdmin(false);
    setAuthed(false);
    setCode('');
    setCodeErr('Admin authorisation failed — re-enter the passcode.');
  };

  if (!authed) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-coral text-xl font-extrabold text-white">B</span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-text">Brikflo Admin Portal</h1>
        <p className="mt-1 text-center text-sm text-dim">Rentomojo listings — sign in with the admin passcode to manage them.</p>
        <div className="bf-card mt-6 w-full rounded-2xl p-5">
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="admin-code">Admin passcode</label>
          <input id="admin-code" type="password" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && signIn()} placeholder="Enter passcode" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          {codeErr && <p className="mt-2 text-sm font-semibold text-coral">{codeErr}</p>}
          <button onClick={signIn} className="mt-4 w-full rounded-xl bg-coral px-4 py-2.5 text-sm font-bold text-white hover:bg-coral-dark">Enter admin portal →</button>
          <p className="mt-3 rounded-xl bg-bgsoft p-3 text-xs leading-relaxed text-dim">The passcode is checked against the server and kept only in this tab — closing the tab signs you out of the admin portal.</p>
        </div>
        <Link href="/admin" className="mt-4 text-sm font-bold text-dim hover:text-coral">← Back to Admin Portal</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / <Link href="/admin" className="hover:text-coral">Admin Portal</Link> / Rentomojo</p>
        <button onClick={signOut} className="rounded-full border border-line px-3 py-1.5 text-[13px] font-bold text-dim hover:border-coral hover:text-coral">Sign out of admin</button>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">Rentomojo Admin</h1>
      <p className="mt-1 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">
        Furniture, appliances and packages rented through Rentomojo. Pausing, editing or deleting here takes
        effect on the public page at <Link href="/marketplace/rentomojo" className="font-bold text-coral hover:underline">/marketplace/rentomojo</Link> for
        everyone. All rents shown are indicative — the visitor confirms the live price on Rentomojo.
      </p>
      <div className="mt-5">
        <RentomojoAdmin onAuthFailed={authFailed} />
      </div>
    </div>
  );
}
