'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CHATS } from '@/lib/data';
import { store } from '@/lib/store';

const SEED: Record<string, { from: string; text: string }[]> = {
  c1: [{ from: 'them', text: 'Yes, bill and box both available.' }, { from: 'me', text: 'Great — can I see it tomorrow evening?' }],
  c2: [{ from: 'them', text: 'Visit possible this Saturday at 11 AM.' }, { from: 'me', text: 'Saturday 11 AM works for me.' }],
  c3: [{ from: 'them', text: 'Early check-in is confirmed.' }],
};

export default function ChatPage() {
  return (
    <Suspense>
      <ChatInner />
    </Suspense>
  );
}

function ChatInner() {
  const searchParams = useSearchParams();
  const seller = searchParams.get('seller') || '';
  const initial = (seller && CHATS.find((c) => c.name.toLowerCase().includes(seller.toLowerCase()) || c.item.toLowerCase().includes(seller.toLowerCase()))) || CHATS[0];
  const [active, setActive] = useState(initial);
  const [msgs, setMsgs] = useState<Record<string, { from: string; text: string }[]>>({});
  useEffect(() => {
    const out: Record<string, { from: string; text: string }[]> = {};
    for (const c of CHATS) {
      const saved = store.getChat(c.id);
      out[c.id] = saved.length > 0 ? saved : SEED[c.id];
    }
    setMsgs(out);
  }, []);
  const [draft, setDraft] = useState('');
  const send = () => {
    if (!draft.trim()) return;
    setMsgs((m) => {
      const next = { ...m, [active.id]: [...(m[active.id] || []), { from: 'me', text: draft.trim() }] };
      store.setChat(active.id, next[active.id]);
      return next;
    });
    setDraft('');
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Messages</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          {CHATS.map((c) => (
            <button key={c.id} onClick={() => setActive(c)} className={`w-full rounded-2xl border p-4 text-left ${active.id === c.id ? 'border-brand bg-coral/10' : 'border-line bg-white'}`}>
              <p className="font-semibold">{c.name} {c.unread > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-xs text-white">{c.unread}</span>}</p>
              <p className="text-sm text-faint">{c.item}</p>
              <p className="mt-1 truncate text-sm text-dim">{c.last}</p>
            </button>
          ))}
        </div>
        <div className="flex flex-col rounded-2xl border border-line bg-white p-5 md:col-span-2">
          <p className="font-semibold">{active.name}</p>
          <p className="text-sm text-faint">{active.item}</p>
          <div className="mt-4 flex-1 space-y-3">
            {(msgs[active.id] || []).map((m, i) => (
              <p key={i} className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.from === 'me' ? 'ml-auto bg-brand text-white' : 'bg-surface2'}`}>{m.text}</p>
            ))}
          </div>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type a message…" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Message" />
            <button className="rounded-xl bg-coral px-5 py-2 font-semibold text-white">Send</button>
          </form>
          <p className="mt-2 text-xs text-faint">Demo chat — messages are saved on this device.</p>
        </div>
      </div>
    </div>
  );
}
