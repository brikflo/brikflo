# Brikflo — Google Play Release Checklist

> Status: **PREPARED — NOT SUBMITTED.** The actual Play Console upload is Prince's sign-in step. Do not sign into any Play account and do not upload anything from here.
> App name: **Brikflo**. Live web app: https://brikflo-eight.vercel.app
> Worktree: `~/workspace/brikflo-app-android` (branch `feature/android-app`).

## 0. Preconditions (before opening Play Console)

- [ ] Worker B's Capacitor Android build is complete and the AAB exists (see §1).
- [ ] This checklist's listing assets (§2) and copy (§3) are final.
- [ ] Privacy Policy is live at https://brikflo-eight.vercel.app/privacy and matches §5.
- [ ] Prince HAS a Google Play developer account (confirmed 30 Nov 2026) and is signed in.
- [ ] Prince confirms the developer name to show on the store: **Brikflo Technologies Pvt. Ltd.** (as published in the site footer). No registration number or street address is published on the site — do not invent one; if Play requires an address for the developer account, Prince supplies it at sign-up.

## 1. App bundle (AAB) — built by Worker B

- [ ] AAB file built from the Capacitor Android project (release, signed with the Play upload key).
- [ ] Record the exact AAB path here before upload: `android/app/build/outputs/bundle/release/app-release.aab` — **NOT BUILT YET (30 Nov 2026):** the Gradle build is blocked in this VM because Java TCP-over-loopback is denied (Gradle's client↔daemon protocol needs it; see §1a). Build it with the steps in §1a, then tick this off.
- [ ] App version / version code recorded: versionCode **1**, versionName **1.0.0** (set in `android/app/build.gradle`).
- [ ] AAB installs and launches on a real device / emulator (smoke test: home loads, search works, a property opens).
- [ ] The AAB is the **Brikflo** app — check the launcher name and icon on the device.

### 1a. How to build the AAB (it is not built yet)

**Why not built:** in this VM, Java TCP-over-loopback is denied, and Gradle's client↔daemon protocol runs over loopback TCP — every Gradle invocation fails with `Could not receive a message from the daemon`. JDK 17 (`~/jdk-17`), the Android SDK (`~/android-sdk`, platform 36 + build-tools 36.0.0, licences accepted) and the release keystore (`~/workspace/brikflo-release.keystore`, alias `brikflo`) are all already set up. Signing is wired in `android/app/build.gradle` via environment variables only — no password is stored in the repo.

**Option 1 — one VM setting change (preferred):** in Muse settings → Permissions → Direct network protocols, switch `other_tcp` from Deny to Ask. Then run:
```bash
cd ~/workspace/brikflo-app-android/android
export JAVA_HOME=~/jdk-17 ANDROID_HOME=~/android-sdk ANDROID_SDK_ROOT=~/android-sdk GRADLE_USER_HOME=/home/hatch/.gradle
~/gradle-8.14.3/bin/gradle assembleDebug
set -a; source ~/workspace/brikflo-signing.properties; set +a
~/gradle-8.14.3/bin/gradle bundleRelease
```
Expected outputs: `android/app/build/outputs/apk/debug/app-debug.apk` and `android/app/build/outputs/bundle/release/app-release.aab`.

**Option 2 — Android Studio (no VM change needed):** open `~/workspace/brikflo-app-android/android` in Android Studio; set the SDK location to `/home/hatch/android-sdk` (already contains platform 36 + build-tools 36.0.0) or install those via SDK Manager; let Gradle sync (Android Studio's bundled JDK 17 works). Debug: Build → Build APK(s). Release: in a terminal, `set -a; source ~/workspace/brikflo-signing.properties; set +a`, then `./gradlew bundleRelease` from the `android/` directory. Do NOT commit the keystore or `brikflo-signing.properties`, and do not paste their passwords anywhere.

## 2. Listing assets (all in `public/play-store/`)

| Asset | File | Required size | Status |
|---|---|---|---|
| App icon | `icon-512.png` | 512 × 512 | ✅ verified |
| Feature graphic | `feature-graphic.png` | 1024 × 500 | ✅ verified |
| Phone screenshot — Home | `screenshot-home.png` | 1920 × 1080 | ✅ real screenshot (see §2a) |
| Phone screenshot — Property detail | `screenshot-property.png` | 1920 × 1080 | ✅ real screenshot |
| Phone screenshot — Marketplace | `screenshot-marketplace.png` | 1920 × 1080 | ✅ real screenshot |
| Phone screenshot — Stay | `screenshot-stay.png` | 1920 × 1080 | ✅ real screenshot |

### 2a. Screenshot notes

- Screenshots are real renders of the app (same code, commit `33dff53`, and the same live Neon database as the production site), captured with Playwright headless Chromium at 1920 × 1080 from a local dev server. They were captured locally rather than from the public URL because headless Chromium in this VM cannot reach the public internet — the VM's egress proxy rejects its CONNECT tunnels (verified: even example.com fails the same way, while curl/Node through the proxy succeed). The pages, data and photos are the real app's, not mock frames.
- Play requires at least 2 phone screenshots; 4 are supplied. They may be re-taken from the live site at any time with the script in `/tmp/playshots/` (not part of the repo).
- Check before upload that no screenshot shows demo/test data that looks like a real person's private information (seed data is fictional).

## 3. Store listing (copy in `docs/PLAY_STORE_LISTING.md`)

- [ ] App name: **Brikflo**
- [ ] Short description pasted (60 chars, limit 80): "Buy, rent & sell homes, shop finds & book stays in India."
- [ ] Full description pasted (mentions demo status honestly — no real payments, sample listings).
- [ ] Category: **House & Home** (primary function is property search).
- [ ] Contact email: hello@brikflo.in (published on the site's Contact page).
- [ ] Privacy policy URL: https://brikflo-eight.vercel.app/privacy
- [ ] No invented company registration number, address or phone number anywhere in the listing.

## 4. Content rating questionnaire

- [ ] Complete the IARC questionnaire in Play Console.
- [ ] Expected outcome: **Everyone** (PEGI 3 equivalent).
- [ ] Answer honestly on these points:
  - User-generated content: **Yes** — users post marketplace ads and property listings, reviews, and chat messages. Mitigations to state: listings are admin-reviewed before going live; any listing can be reported from its page; chat is local-only in this build.
  - Users can interact / share info: **Yes** (in-app chat with sellers/hosts).
  - Violence / sexual content / profanity / gambling / alcohol / drugs: **No** in each case.
  - Ads: **No**. In-app purchases: **No**. Real-money transactions: **No** (demo checkout only).

## 5. Data safety section — what to declare

Declare exactly the following, based on the actual app (see Privacy Policy §1–§4):

**Data collected**
- Personal info: name, email address, phone number — collected when the user signs in or submits a form (listing, booking, offer, enquiry, review, contact). Purpose: app functionality / account management. Required, not optional, for those actions.
- User content: listings, bookings, offers, enquiries, reviews, messages. Purpose: app functionality.
- Location: approximate location — only when the user taps "Use my current location" (device geolocation + OpenStreetMap Nominatim lookup). Optional.
- Photos: only photos the user uploads with a listing. Purpose: app functionality.
- Device / identifiers: none collected by the app itself beyond what the store/OS provides. No advertising ID use.

**Data sharing**
- Shared with: Vercel (hosting) and Neon (database) as service providers; OpenStreetMap Nominatim receives coordinates only for a user-requested location lookup.
- Data is **not** sold, and **not** shared for advertising.
- No third-party analytics or advertising SDKs in this build.

**Security practices**
- Data encrypted in transit (HTTPS).
- Admin access protected by a server-side passcode; listing deletes are admin-only.
- Users can request deletion of their data: hello@brikflo.in or the in-app Contact page.

**Notes**
- Saved items and chat threads are stored only on the user's device (localStorage) — declare as "stored on device, not collected" if the form asks.
- Demo sign-in creates no server-side account and stores no password.

## 6. Target audience & Families declaration

- [ ] Target age group: **18 and over only**.
- [ ] "Is your app primarily directed at children?" — **No**.
- [ ] Do **not** enrol in Designed for Families. The app is not directed at children under 18 (Privacy Policy §7, Terms).

## 7. App access / login credentials for reviewers

Play reviewers must be able to get past sign-in. The app's sign-in is a **demo OTP**:

- Sign-in method: Phone OTP on the /auth page.
- **Demo OTP code: `123456`** — enter any phone number, tap "Send OTP", then enter `123456`.
- Provide these exact instructions in Play Console under "App access" → "All or some functionality is restricted" → add the demo instructions above.
- Note: demo sign-in is local-only; no real account is created. Most of the app (browse properties, marketplace, stays, tools, guides) works without signing in — say so in the instructions.
- Do **not** provide any real password or personal account. There is no real account to provide.

## 8. Play Console steps, in order

1. Play Console → Create app → name **Brikflo**, default language **English (United States)** (add English (India) if desired), app type **App**, category **House & Home**, tick the declarations.
2. Set up the app: Dashboard → "Set up your app" — complete in this order:
   a. Privacy policy → paste https://brikflo-eight.vercel.app/privacy
   b. App access → restricted → demo OTP instructions from §7
   c. Ads → No ads
   d. Content rating → complete questionnaire (§4)
   e. Target audience → 18+, not directed at children (§6)
   f. News app → No
   g. COVID-19 contact tracing → No
   h. Data safety → declarations from §5
   i. Government apps → No
   j. Financial features → No (no real payments, lending or banking in this build; demo checkout only)
   k. Health apps → No
3. Store listing: upload icon, feature graphic and screenshots (§2); paste short + full description, category, contact email (§3).
4. Release → Production → Create new release → upload the signed AAB (§1) → review the pre-launch report.
5. Fix anything the pre-launch report flags (crashes, permissions, SDK warnings), rebuild, re-upload.
6. Roll out to production. Review typically takes a few days; watch the Play Console inbox and the support email (hello@brikflo.in) for reviewer questions.

## 9. Things NOT done here (Prince's steps)

- No Play Console sign-in, no account creation, no upload — all need Prince.
- No AAB built by Worker C (Worker B owns the Capacitor build).
- No developer-account address/registration details filled in — none are published on the site; Prince supplies them if Play requires them.
