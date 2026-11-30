import { SearchSkeleton } from '@/components/Skeletons';

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
      <SearchSkeleton />
    </div>
  );
}
