// Client-side push registration for the Capacitor Android app.
// Runs only inside the native app (Capacitor.isNativePlatform()); on the
// web it is a no-op. Every step is guarded: a denied permission, a missing
// plugin, or a failed register call must never crash the app or block
// launch — push is best-effort, the site works fully without it.
import { Capacitor } from '@capacitor/core';

async function registerToken(token: string): Promise<void> {
  try {
    await fetch('/api/push-tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, platform: Capacitor.getPlatform() }),
    });
  } catch {
    // Registration failure is non-fatal — the token is re-sent on the next
    // launch (FCM re-issues the registration event then).
  }
}

/** Request notification permission, register with FCM and store the device
 *  token server-side. Safe to call on every launch; resolves silently on
 *  web, on denial, or on any error. */
export async function initPushNotifications(): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    if (!Capacitor.isNativePlatform()) return;
    const { PushNotifications } = await import('@capacitor/push-notifications');
    // Android 13+ shows the system permission prompt here; a denial
    // resolves with receive !== 'granted' and we simply stop.
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return;
    PushNotifications.addListener('registration', (t) => {
      if (t?.value) void registerToken(t.value);
    });
    PushNotifications.addListener('registrationError', () => {
      // No retry here — registration is re-attempted on the next launch.
    });
    // Tapping a notification opens the page the admin targeted (the `url`
    // the send endpoint put in the message data). Only same-origin paths
    // are followed, never an arbitrary URL.
    PushNotifications.addListener('pushNotificationActionPerformed', (n) => {
      const url = n.notification?.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) {
        window.location.href = url;
      }
    });
    await PushNotifications.register();
  } catch {
    // Push must never break launch — swallow everything.
  }
}
