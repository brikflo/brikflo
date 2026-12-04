'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CHATS } from '@/lib/data';
import { store } from '@/lib/store';

const SEED: Record<string, { from: string; text: string }[]> = {};

type Thread = { id: string; name: string; item: string; unread?: number };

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
  const [threads, setThreads] = useState<Thread[]>(CHATS);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msgs, setMsgs] = useState<Record<string, { from: string; text: string }[]>>({});
  const [draft, setDraft] = useState('');

  // Threads are keyed by seller name. A seller with no thread gets a new
  // thread created for them — never silently fall back to another seller's
  // thread (the old code defaulted to CHATS[0]).
  useEffect(() => {
    const custom = store.getCustomChats();
    const all: Thread[] = [...CHATS, ...custom.map((c) => ({ ...c, unread: 0 }))];
    setThreads(all);
    const out: Record<string, { from: string; text: string }[]> = {};
    for (const c of all) {
      const saved = store.getChat(c.id);
      out[c.id] = saved.length > 0 ? saved : (SEED[c.id] || []);
    }
    setMsgs(out);
    if (seller) {
      const needle = seller.toLowerCase();
      const match = all.find((c) => c.name.toLowerCase().includes(needle) || c.item.toLowerCase().includes(needle));
      if (match) {
        setActiveId(match.id);
      } else {
        const created = store.addCustomChat(seller);
        setThreads((t) => (t.find((x) => x.id === created.id) ? t : [...t, { ...created, unread: 0 }]));
        setMsgs((m) => ({ ...m, [created.id]: [] }));
        setActiveId(created.id);
      }
    } else {
      setActiveId(all[0]?.id ?? null);
    }
    setLoaded(true);
    // Resolve the seller thread once per seller value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seller]);

  const active = threads.find((t) => t.id === activeId) || null;
  const send = () => {
    if (!draft.trim() || !active) return;
    setMsgs((m) => {
      const next = { ...m, [active.id]: [...(m[active.id] || []), { from: 'me', text: draft.trim() }] };
      store.setChat(active.id, next[active.id]);
      return next;
    });
    setDraft('');
  };
  const activeMsgs = active ? (msgs[active.id] || []) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Messages</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          {threads.length === 0 && loaded && (
            <p className="rounded-2xl bg-white p-4 text-sm text-dim">No conversations yet.</p>
          )}
          {threads.map((c) => (
            <button key={c.id} onClick={() => setActiveId(c.id)} className={`bf-card bf-lift w-full rounded-2xl p-4 text-left ${activeId === c.id ? 'border-brand bg-coral/10' : 'bg-white'}`}>
              <p className="font-semibold">{c.name} {(c.unread ?? 0) > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-xs text-white">{c.unread}</span>}</p>
              <p className="text-sm text-faint">{c.item || 'New conversation'}</p>
              <p className="mt-1 truncate text-sm text-dim">{(msgs[c.id] || []).length > 0 ? (msgs[c.id][msgs[c.id].length - 1].text) : 'No messages yet — say hello.'}</p>
            </button>
          ))}
        </div>
        <div className="bf-card bf-lift flex flex-col rounded-2xl bg-white p-5 md:col-span-2">
          {active ? (
            <>
              <p className="font-semibold">{active.name}</p>
              <p className="text-sm text-faint">{active.item || 'New conversation'}</p>
              <div className="mt-4 flex-1 space-y-3">
                {activeMsgs.length === 0 ? (
                  <p className="rounded-2xl bg-bgsoft p-4 text-sm text-dim">Start a conversation with {active.name} — introduce yourself and ask about the listing. Messages are saved on this device.</p>
                ) : (
                  activeMsgs.map((m, i) => (
                    <p key={i} className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.from === 'me' ? 'ml-auto bg-brand text-white' : 'bg-surface2'}`}>{m.text}</p>
                  ))
                )}
              </div>
              <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type a message…" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Message" />
                <button className="rounded-xl bg-coral px-5 py-2 font-semibold text-white">Send</button>
              </form>
              <p className="mt-2 text-xs text-faint">Demo chat — messages are saved on this device.</p>
            </>
          ) : !loaded ? (
            <p className="text-dim">Loading messages…</p>
          ) : (
            <div>
              <p className="font-semibold">No conversations yet</p>
              <p className="mt-2 text-sm text-dim">Browse a listing and tap Chat with seller to start a conversation. Messages are saved on this device.</p>
              <a href="/properties" className="mt-4 inline-block rounded-xl bg-coral px-5 py-2 font-semibold text-white">Browse properties</a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
