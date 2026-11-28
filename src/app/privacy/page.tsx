export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-gray-500">Last updated: November 2026 · Demo version</p>
      <div className="mt-6 space-y-4 leading-relaxed text-gray-700">
        <p><strong>1. What we collect.</strong> In this demo build, saved items are stored only in your browser (localStorage). Forms you fill in are not sent to any server.</p>
        <p><strong>2. No tracking.</strong> This build uses no analytics, no advertising trackers and no third-party cookies.</p>
        <p><strong>3. Your choices.</strong> Clearing your browser storage removes your saved items. Signing in is a demo — no account or password is stored.</p>
        <p><strong>4. Children.</strong> The service is not directed at children under 18.</p>
        <p><strong>5. Contact.</strong> Questions about privacy can be sent via the Contact page.</p>
      </div>
    </div>
  );
}
