import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <p className="text-6xl font-bold text-brand">404</p>
      <h1 className="mt-4 text-3xl font-bold">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-gray-600">The link may be broken, or the page may have moved.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href="/" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Go home</Link>
        <Link href="/properties" className="rounded-full border border-gray-200 px-5 py-2.5 font-semibold">Browse properties</Link>
      </div>
    </div>
  );
}
