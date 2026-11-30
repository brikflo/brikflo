export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-faint">Last updated: November 2026 · Demo version</p>
      <div className="bf-card mt-6 space-y-4 rounded-2xl p-6 leading-relaxed text-dim">
        <p><strong>1. What we collect.</strong> This is a demo, but forms you fill in — bookings, offers, enquiries, reviews, listings and contact messages — are sent to Brikflo&apos;s demo API and stored in its demo database. Saved items stay in your browser (localStorage). Demo sign-in is local-only: no real account or password is created or stored on a server.</p>
        <p><strong>2. No tracking.</strong> This build uses no analytics, no advertising trackers and no third-party cookies. No real payments are processed.</p>
        <p><strong>3. Your choices.</strong> Clearing your browser storage removes your saved items. Signing in is a demo — no account or password is stored.</p>
        <p><strong>4. Children.</strong> The service is not directed at children under 18.</p>
        <p><strong>5. Contact.</strong> Questions about privacy can be sent via the Contact page.</p>
      </div>
    </div>
  );
}
