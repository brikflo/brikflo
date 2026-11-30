/**
 * Skeleton loaders (Worker C — speed + animated design). Server-safe: no
 * hooks, no client JS. The shimmer is a single ::after gradient sliding on
 * transform only (see .bf-shimmer in globals.css), so skeletons cost almost
 * nothing to paint. Shapes mirror the real cards (4:3 image + 3 text lines)
 * so the swap from skeleton to content does not shift layout.
 */

export function CardSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`bf-card overflow-hidden ${className}`} aria-hidden>
      <div className="bf-shimmer aspect-[4/3]" />
      <div className="space-y-2.5 p-4">
        <div className="bf-shimmer h-4 w-2/3 rounded" />
        <div className="bf-shimmer h-3.5 w-full rounded" />
        <div className="bf-shimmer h-3.5 w-1/2 rounded" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${className}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => <CardSkeleton key={i} />)}
    </div>
  );
}

export function RailSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="flex gap-4 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} className="w-[272px] shrink-0 sm:w-[320px]" />
      ))}
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <div role="status" aria-label="Searching…">
      <div className="bf-shimmer mt-8 h-5 w-64 rounded" />
      <div className="mt-8 space-y-10">
        <div>
          <div className="bf-shimmer h-6 w-48 rounded" />
          <div className="mt-4"><CardGridSkeleton count={3} /></div>
        </div>
        <div>
          <div className="bf-shimmer h-6 w-48 rounded" />
          <div className="mt-4"><CardGridSkeleton count={3} /></div>
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton({ title = 'Loading…' }: { title?: string }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10" role="status" aria-label={title}>
      <div className="bf-shimmer h-4 w-24 rounded" />
      <div className="bf-shimmer mt-2 h-8 w-72 max-w-full rounded" />
      <div className="bf-shimmer mt-2 h-4 w-96 max-w-full rounded" />
      <div className="mt-8"><CardGridSkeleton count={6} /></div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading Brikflo…">
      <div className="bg-navy px-4 pb-8 pt-6 sm:pb-20 sm:pt-16">
        <div className="mx-auto max-w-7xl">
          <div className="bf-shimmer h-9 w-2/3 max-w-xl rounded-xl" />
          <div className="bf-shimmer mt-3 h-5 w-1/2 max-w-lg rounded" />
          <div className="bf-shimmer mt-6 h-14 w-full max-w-2xl rounded-3xl" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:pt-12">
        <div className="bf-shimmer h-6 w-56 rounded" />
        <div className="mt-5"><RailSkeleton /></div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:pt-14">
        <div className="bf-shimmer h-6 w-56 rounded" />
        <div className="mt-5"><CardGridSkeleton count={6} /></div>
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10" role="status" aria-label="Loading…">
      <div className="bf-shimmer h-4 w-32 rounded" />
      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <div className="bf-shimmer aspect-[4/3] rounded-3xl" />
        <div className="space-y-3">
          <div className="bf-shimmer h-8 w-3/4 rounded" />
          <div className="bf-shimmer h-4 w-1/2 rounded" />
          <div className="bf-shimmer h-4 w-full rounded" />
          <div className="bf-shimmer h-4 w-5/6 rounded" />
          <div className="bf-shimmer mt-4 h-11 w-48 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
