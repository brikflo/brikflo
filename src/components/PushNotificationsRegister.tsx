'use client';

import { useEffect } from 'react';
import { initPushNotifications } from '@/lib/push';

/**
 * Mounted once in the root layout. Registers the device for FCM push
 * notifications when running inside the Capacitor Android app; renders
 * nothing and does nothing on the web. Never throws — see src/lib/push.ts.
 */
export default function PushNotificationsRegister() {
  useEffect(() => {
    void initPushNotifications();
  }, []);

  return null;
}
