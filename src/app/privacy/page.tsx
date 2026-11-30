export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-faint">Last updated: 30 November 2026 · Demo version</p>
      <div className="bf-card mt-6 space-y-4 rounded-2xl p-6 leading-relaxed text-dim">
        <p><strong>1. What we collect.</strong> Brikflo is a demo super-app, and the information you give it is the information you type into its forms: property, marketplace and stay listings you post; booking, offer, enquiry, review and contact messages; and the name, email and phone number you enter when you sign in or contact us. If you use &ldquo;Use my current location&rdquo;, your device&apos;s location is used once to suggest your city and locality — it is only stored if you choose to attach it to a listing you post. Saved items and chat threads stay in your browser (localStorage) on your own device and are never sent to our servers. Demo sign-in is local-only: no real account or password is created or stored on a server.</p>
        <p><strong>2. How we use it.</strong> What you submit is used only to run the service: to show your listings to other visitors, to process bookings, offers and enquiries, to reply to your messages, and to moderate content (listings are reviewed by an admin before they go live). We do not sell your personal information, and we do not use it for advertising.</p>
        <p><strong>3. Third-party services.</strong> The app is hosted on Vercel and its demo data is stored in a Neon (Postgres) database. Maps use OpenStreetMap tiles (Leaflet) and, only when you tap &ldquo;Use my current location&rdquo;, OpenStreetMap&apos;s Nominatim service to turn your coordinates into a place name. Links that open Google Maps or OpenStreetMap in your browser are governed by those services&apos; own privacy policies. This build uses no analytics, no advertising trackers and no third-party cookies. No real payments are processed.</p>
        <p><strong>4. Retention and deletion.</strong> Listings, bookings, offers, enquiries and messages you submit are kept in the demo database while the demo runs, so the service can show them and respond to them. You can ask us to delete anything you posted, or any personal information we hold about you, by writing to hello@brikflo.in or via the Contact page — include the listing title or the email address you used so we can find it. Clearing your browser storage removes your saved items and chat threads from your device. Demo sign-in creates no server-side account, so there is no account to delete.</p>
        <p><strong>5. Security.</strong> The site is served over HTTPS. Admin access is protected by a server-side passcode, and listing deletions are restricted to admins. Because this is a demo, do not submit sensitive documents, government IDs or payment details anywhere in the app.</p>
        <p><strong>6. Your choices.</strong> You can browse most of the app without signing in. You can decline location access and pick your city and locality manually instead. Clearing your browser storage removes your saved items and chat threads.</p>
        <p><strong>7. Children.</strong> The service is not directed at children under 18. If you are under 18, please do not use the app or submit personal information.</p>
        <p><strong>8. Changes.</strong> If this policy changes as the product moves from demo to a live service, the updated version will be posted here with a new &ldquo;Last updated&rdquo; date.</p>
        <p><strong>9. Contact.</strong> Questions about privacy, or requests to access or delete your data, can be sent to hello@brikflo.in or via the Contact page. Brikflo Technologies Pvt. Ltd., India.</p>
      </div>
    </div>
  );
}
