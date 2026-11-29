'use client';
import { useEffect, useState } from 'react';

/** True only after the component has mounted in the browser.
 * Use it to gate localStorage reads so the server render and the first
 * client render match (no hydration mismatch), then load real data. */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  return mounted;
}
