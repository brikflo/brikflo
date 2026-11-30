'use client';
import { useState } from 'react';
import { store, type Report } from '@/lib/store';

const REPORT_REASONS = ['Spam', 'Misleading photos', 'Wrong price', 'Offensive content', 'Fake listing', 'Other'];

/** "Report this listing" — reuses the existing /api/reports pattern.
 *  `itemType` is 'property' or 'stay' (products keep their own UI). */
export default function ReportButton({ itemId, itemType, title }: {
  itemId: string;
  itemType: 'property' | 'stay';
  title: string;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [reported, setReported] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const send = async () => {
    setError('');
    setNote('');
    const payload: Report = { productId: itemId, itemType, title, reason, date: new Date().toISOString().slice(0, 10) };
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error((data as { error?: string } | null)?.error ?? 'Could not send the report.');
      }
      store.addReport(payload);
      setReported(true);
    } catch (err) {
      if (err instanceof TypeError) {
        // Network failure only: mirror locally like the marketplace flow.
        store.addReport(payload);
        setReported(true);
        setNote('Saved on this device (offline).');
      } else {
        setError(err instanceof Error ? err.message : 'Could not send the report.');
      }
    }
  };

  return (
    <div className="bf-card rounded-2xl p-5">
      <h3 className="font-semibold">Report this listing</h3>
      <p className="mt-1 text-sm text-dim">Something wrong with this listing? Our team reviews every report.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium" htmlFor={`report-reason-${itemId}`}>Reason:</label>
        <select
          id={`report-reason-${itemId}`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="rounded-lg border border-line px-3 py-2 text-sm"
        >
          {REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        {reported ? (
          <span className="bf-fade-up rounded-lg bg-green-50 px-4 py-2 text-sm font-semibold text-green-800">✓ Reported — our team will review it.{note ? ` ${note}` : ''}</span>
        ) : (
          <button onClick={send} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-coral hover:text-coral">Report listing</button>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
