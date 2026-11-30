# Push notifications — what Prince must supply (FCM / Firebase)

Push is fully built, but it cannot send anything until a Firebase project
exists — creating one needs Prince's Google account, so that part is his.
Everything else (app code, token API, admin composer, dry-run send) is done.

**Cost: ₹0.** Firebase's free Spark plan covers this; FCM itself has no
per-message charge. No card, no billing, no paid service is involved.

## 1. Create the Firebase project

1. Go to [Firebase console](https://console.firebase.google.com/) and sign in
   with your Google account.
2. **Add project** → name it `Brikflo` (any name works; this one matches the app).
3. Google Analytics: leave it off (the app does not use it).
4. Plan stays on the free **Spark** plan — do not add billing.

## 2. Add the Android app and download `google-services.json`

1. In the Firebase project, **Add app → Android**.
2. **Android package name: `com.brikflo.app`** — exactly this; it must match
   the app id in `capacitor.config.ts`. (App nickname: `Brikflo`, optional.)
3. Download **`google-services.json`** and place it here:

   ```
   brikflo-app-android/android/app/google-services.json
   ```

   That file is gitignored (see `.gitignore`) — never commit it, never paste
   its contents into chat. It contains project keys, not passwords, but it
   still stays out of git.
4. No Gradle edits are needed: `android/build.gradle` already has the
   `google-services` classpath, and `android/app/build.gradle` already applies
   the plugin automatically when `google-services.json` is present. Without
   the file the Android build still works — push just stays off.

## 3. Get the FCM server key

1. In Firebase console → **Project settings → Cloud Messaging**.
2. Under **Cloud Messaging API (Legacy)**, copy the **Server key**.
3. If no server key is shown: open
   [Google Cloud Console → APIs & Services → Library](https://console.cloud.google.com/apis/library),
   select the same project, search **Cloud Messaging API (Legacy)** and enable
   it, then return to Firebase — the server key appears there.
4. If Google no longer issues a server key for the project at all, tell Muse:
   the fallback is the FCM HTTP v1 API with a service-account credential,
   which needs a small change to `src/lib/fcm.ts` (the send-endpoint contract
   stays the same). Do not invent a key — a made-up value fails exactly like
   no key at all, only later.

## 4. Set the `FCM_SERVER_KEY` env var

The server reads the key **only** from the `FCM_SERVER_KEY` environment
variable. It is never committed to git and never appears in any log or report.

- **Vercel (production):** project `brikflo-eight` → Settings →
  Environment Variables → add `FCM_SERVER_KEY` = the server key from step 3,
  ticking **Production** and **Preview**. Redeploy after adding it.
- **Local testing:** add the same line to `.env.local` (gitignored):

  ```
  FCM_SERVER_KEY=<paste the server key here>
  ```

## 5. Rebuild the app and test end to end

1. `npx cap sync android` (wires the push plugin into the Android project),
   then rebuild the AAB/APK and install it on a phone.
2. Launch the app and **allow** notifications when Android asks (Android 13+).
   Denying is fine too — the app keeps working, it just never registers.
3. Check registration: sign in to `/admin` → **Notifications** tab — the push
   card shows how many devices are registered (or `GET /api/push-tokens`
   with the admin header).
4. Send a test: same card → title + message → **Send push notification**.
   The phone should show it in the system tray; tapping it opens the app
   (or the listing page, if you targeted one).
5. If the card says "Dry run — FCM is not configured yet", the key is missing
   or the deployment predates step 4 — re-check the env var and redeploy.

## What is already built (no Prince step needed)

- `src/lib/push.ts` + `src/components/PushNotificationsRegister.tsx` —
  permission request on launch (graceful on denial), FCM token capture,
  registration via `POST /api/push-tokens`, tap-to-open the targeted page.
- `POST /api/push-tokens` (+ admin `GET` count) and the `push_tokens` table
  in `src/lib/schema.sql` (token, platform, created_at, last_seen).
- `src/components/admin/PushNotificationComposer.tsx` in the `/admin`
  Notifications tab (title, body, target: all devices / a specific listing
  page, send now) → `POST /api/admin/push/send` (admin-guarded) →
  `src/lib/fcm.ts` dispatches via FCM. Without the key the endpoint
  validates the request and reports how many tokens would receive it
  (dry-run); dead tokens are pruned automatically after a live send.
- `AndroidManifest.xml`: `POST_NOTIFICATIONS` permission + default
  notification icon/channel (launcher icon as the fallback).
