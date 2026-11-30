'use client';

import { useEffect, useState } from 'react';
import { getPushTokenCount, sendPushNotification, type PushSendResult, type PushTarget } from '@/lib/api';

/**
 * Admin "Send notification" (push via FCM) — rendered in the Notifications
 * tab of /admin. Separate from the in-app "Broadcast a notice" card above
 * it: this one reaches the Android app as a system push notification.
 *
 * Target is the page the notification opens on tap: all devices always
 * receive it; a listing target only changes where the tap lands.
 * Until FCM_SERVER_KEY is set (docs/PUSH_SETUP.md), sends are dry-runs:
 * the request is validated and the composer reports how many devices
 * would receive it — nothing is actually sent.
 */
const btnPrimary = 'bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
const inputCls = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim';

export default function PushNotificationComposer() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetType, setTargetType] = useState<'all' | 'listing'>('all');
  const [kind, setKind] = useState<'property' | 'product' | 'stay'>('property');
  const [listingId, setListingId] = useState('');
  const [deviceCount, setDeviceCount] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<PushSendResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getPushTokenCount()
      .then((n) => setDeviceCount(n))
      .catch(() => setDeviceCount(null));
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a title.');
      setResult(null);
      return;
    }
    if (targetType === 'listing' && !listingId.trim()) {
      setError('Enter the listing id the notification should open (e.g. p1, m1, s1).');
      setResult(null);
      return;
    }
    const target: PushTarget =
      targetType === 'all'
        ? { type: 'all' }
        : { type: 'listing', kind, id: listingId.trim() };
    setSending(true);
    setError('');
    setResult(null);
    try {
      const res = await sendPushNotification({ title: title.trim(), body: body.trim(), target });
      setResult(res);
      if (!res.dryRun) {
        setTitle('');
        setBody('');
        setListingId('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
      <h2 className="font-semibold text-text">Send push notification (Android app)</h2>
      <p className="mt-1 text-[13px] text-dim">
        Sent as a system push notification to the Android app via FCM.{' '}
        {deviceCount === null
          ? 'Device count is unavailable right now.'
          : deviceCount === 0
            ? 'No devices are registered for push yet — the app registers its token on launch once push is set up.'
            : `${deviceCount} device${deviceCount === 1 ? '' : 's'} registered for push.`}
      </p>
      <form className="mt-3 space-y-3" onSubmit={send}>
        <div>
          <label className={labelCls} htmlFor="push-title">Title</label>
          <input id="push-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. New 3 BHK in Andheri West — ₹2.1 Cr" maxLength={200} className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="push-body">Message</label>
          <textarea id="push-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="What should users know?" rows={3} maxLength={2000} className={inputCls} />
        </div>
        <fieldset>
          <legend className={labelCls}>Opens on tap</legend>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium text-text">
              <input type="radio" name="push-target" checked={targetType === 'all'} onChange={() => setTargetType('all')} />
              All devices — opens the home screen
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-text">
              <input type="radio" name="push-target" checked={targetType === 'listing'} onChange={() => setTargetType('listing')} />
              A specific listing page
            </label>
          </div>
          {targetType === 'listing' && (
            <div className="mt-3 flex flex-wrap gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value as 'property' | 'product' | 'stay')} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral" aria-label="Listing type">
                <option value="property">Property</option>
                <option value="product">Marketplace</option>
                <option value="stay">Stay</option>
              </select>
              <input value={listingId} onChange={(e) => setListingId(e.target.value)} placeholder="Listing id (e.g. p1)" className="min-w-[220px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Listing id" />
            </div>
          )}
        </fieldset>
        <button type="submit" className={btnPrimary} disabled={sending}>
          {sending ? 'Sending…' : 'Send push notification'}
        </button>
      </form>
      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}
      {result && result.dryRun && (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900">
          Dry run — FCM is not configured yet, so nothing was sent. {result.wouldReceive ?? 0} device{(result.wouldReceive ?? 0) === 1 ? '' : 's'} would receive this notification once FCM_SERVER_KEY is set (see docs/PUSH_SETUP.md).
        </p>
      )}
      {result && !result.dryRun && (
        <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm font-medium text-green-800">
          Sent to {result.sent} of {result.total} device{(result.total ?? 0) === 1 ? '' : 's'}
          {(result.failed ?? 0) > 0 ? ` (${result.failed} failed)` : ''}.
          {(result.invalidTokensRemoved ?? 0) > 0 ? ` ${result.invalidTokensRemoved} dead token${(result.invalidTokensRemoved ?? 0) === 1 ? '' : 's'} removed.` : ''}
          {result.total === 0 ? ' No devices are registered for push yet.' : ''}
        </p>
      )}
    </div>
  );
}
