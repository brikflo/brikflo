import { NOTIFICATIONS } from '@/lib/data';

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">Notifications</h1>
      <div className="mt-6 space-y-3">
        {NOTIFICATIONS.map((n) => (
          <div key={n.id} className={`rounded-2xl border p-5 ${n.unread ? 'border-brand bg-brand-light' : 'border-gray-100 bg-white'}`}>
            <div className="flex items-start justify-between gap-3"><p className="font-semibold">{n.title}</p><span className="text-xs text-gray-500">{n.time}</span></div>
            <p className="mt-1 text-sm text-gray-600">{n.body}</p>
            {n.unread && <span className="mt-2 inline-block rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">New</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
