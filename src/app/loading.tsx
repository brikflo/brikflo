import { HomeSkeleton } from '@/components/Skeletons';

/** Shown instantly on navigation while the route's JS streams in. */
export default function Loading() {
  return <HomeSkeleton />;
}
