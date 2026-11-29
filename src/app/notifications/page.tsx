'use client';
import { useEffect, useState } from 'react';
import { NOTIFICATIONS } from '@/lib/data';
import { store } from '@/lib/store';

export default function NotificationsPage() {
  const [readIds, setReadIds] = useState<string[]>([]);
  useEffect(() => { setReadIds(store.getReadNotifications()); }, []);
  const unreadCount = NOTIFICATIONS.filter((n) => n.unread && !readIds.includes(n.id)).length;
  const markAllRead = () => {
    const ids = NOTIFICATIONS.map((n) => n.id);
    store.markAllNotificationsRead(ids);
    setReadIds(ids);
  };
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Notifications</h1>
        <button onClick={markAllRead} disabled={unreadCount === 0} className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-40 hover:border-brand hover:text-brand">
          Mark all as read{unreadCount > 0 ? ` (${unreadCount})` : ''}
        </button>
      </div>
      <div className="mt-6 space-y-3">
        {NOTIFICATIONS.map((n) => {
          const isUnread = n.unread && !readIds.includes(n.id);
          return (
            <div key={n.id} className={`rounded-2xl border p-5 ${isUnread ? 'border-brand bg-coral/10' : 'border-line bg-white'}`}>
              <div className="flex items-start justify-between gap-3"><p className="font-semibold">{n.title}</p><span className="text-xs text-faint">{n.time}</span></div>
              <p className="mt-1 text-sm text-dim">{n.body}</p>
              {isUnread && <span className="mt-2 inline-block rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">New</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
