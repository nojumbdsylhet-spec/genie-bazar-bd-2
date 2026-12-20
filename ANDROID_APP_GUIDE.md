# GENIE BAZAR — Android App (APK & AAB) Build Guide

This project is now ready to package the **exact existing GENIE BAZAR website** into a real installable Android application using **Capacitor** — keeping 100% of the existing design, branding, new logo, customer features, Admin Dashboard, Supabase database, authentication, storage, and live `/api/*` backend completely untouched.

---

## What Was Fixed & Configured

1. **Why the logo was not changing before**
   - The Supabase `store_settings.site_logo` value was pointing to a corrupted legacy upload (`/api/media/5cf07749-9a4c-4b32-9401-a751e513434e.png`) that served an HTML `Cookie check` page labeled `Content-Type: image/png` with `Cache-Control: immutable`.
   - Because the image failed to decode, `Header.tsx` and `Footer.tsx` triggered `onError` and stayed stuck on the old green `G` box fallback.
   - Now:
     - `/api/media/:id` validates real image bytes (PNG/JPEG/GIF/WebP) and returns `404` with `no-store` if invalid.
     - Both server (`server/supabaseStore.ts`, `server/db.ts`) and client (`src/lib/brand.ts`, `Header.tsx`, `Footer.tsx`, `AdminAuthView.tsx`, `AdminDashboard.tsx`) automatically use the **new official GENIE BAZAR logo** (`/brand/genie-bazar-logo.png`).
     - Favicons, PWA manifest icons, and Android app icon / splash screen masters are generated from the new logo inside `/public/icons/` and `/public/brand/`.

2. **Android App Configuration**
   - **App Name:** `GENIE BAZAR`
   - **Package ID:** `com.geniebazar.app`
   - **Config File:** `capacitor.config.ts`
   - **Native Bridge:** `src/lib/nativeAndroid.ts` (strict no-op on normal web browsers)
     - Android hardware back-button support (closes open modals/drawers first, then navigates history)
     - Status bar color synced to `#003B24` with light icons
     - Splash screen auto-hide after first paint
     - Live online/offline detection (`src/components/OfflineBanner.tsx`)
   - **PWA Support:** `public/manifest.json` + lightweight `public/sw.js` (caches static brand assets only; never caches `/api/*` or Supabase requests).

---

## Project Logo & Icon Files Ready for Both Web & Android

- Website & Admin Logo: `public/brand/genie-bazar-logo.png`
- Splash Screen Master (2732×2732): `public/brand/android-splash-2732.png`
- Android App Icon Master (1024×1024): `public/icons/android-icon-1024.png`
- PWA / Favicon Icons:
  - `public/icons/favicon-32x32.png`
  - `public/icons/favicon-64x64.png`
  - `public/icons/apple-touch-icon.png` (180×180)
  - `public/icons/pwa-192x192.png`
  - `public/icons/pwa-512x512.png`
  - `public/icons/pwa-maskable-512x512.png`

---

## Prerequisites (On Your Computer)

1. **Node.js 24+** (required by Capacitor CLI 9)
2. **Android Studio** (latest stable, with Android SDK & Platform Tools)
3. **JDK 21** (bundled with Android Studio)

---

## Step-by-Step: Generate Android Project & Real APK / AAB

### 1. Install dependencies and add Android platform (one-time)

```bash
npm install
npm run build
npx cap add android
```

### 2. Sync the app pointing to your live GENIE BAZAR backend

Using `CAPACITOR_SERVER_URL` ensures **Customer Login, Checkout, Orders, Search Analytics, Storage, Supabase, and Admin Dashboard** all talk directly to your live HTTPS server with zero CORS errors, while your browser website remains 100% independent.

```bash
# macOS / Linux
CAPACITOR_SERVER_URL=https://genie-bazar-bd.vercel.app npm run build
CAPACITOR_SERVER_URL=https://genie-bazar-bd.vercel.app npx cap sync android

# Windows (PowerShell)
$env:CAPACITOR_SERVER_URL="https://genie-bazar-bd.vercel.app"
npm run build
npx cap sync android
```

*(Shortcut on macOS/Linux: `npm run cap:build`)*

### 3. Apply the new GENIE BAZAR App Icon & Splash Screen

In **Android Studio** (or via `@capacitor/assets`):

- **Option A — Android Studio (recommended, zero extra tools):**
  1. Run `npm run cap:android` (opens `android/` in Android Studio).
  2. Right-click `app/res` → **New → Image Asset** → choose `public/icons/android-icon-1024.png` → set background color `#FFFFFF` → **Finish**.
  3. Replace `android/app/src/main/res/drawable/splash.png` (and density folders) with `public/brand/android-splash-2732.png`.

- **Option B — Automated CLI:**
  ```bash
  npx @capacitor/assets generate --android --iconPath public/icons/android-icon-1024.png --splashPath public/brand/android-splash-2732.png
  npx cap sync android
  ```

### 4. Generate Installable Debug APK (for testing on any Android phone)

From **Android Studio**:
- **Build → Build Bundle(s) / APK(s) → Build APK(s)**
- Output: `android/app/build/outputs/apk/debug/app-debug.apk`

From **Terminal**:
```bash
cd android
./gradlew assembleDebug
```
*(On Windows: `.\gradlew.bat assembleDebug`)*

### 5. Generate Signed Release APK or Play Store AAB

From **Android Studio**:
1. **Build → Generate Signed Bundle / APK...**
2. Choose **Android App Bundle (AAB)** for Google Play Store, or **APK** for direct sharing.
3. Create/select your release keystore (keep this `.jks` file and password safely backed up).
4. Select **release** build variant → **Create**.
   - Signed AAB output: `android/app/build/outputs/bundle/release/app-release.aab`
   - Signed APK output: `android/app/build/outputs/apk/release/app-release.apk`

From **Terminal** (after configuring signing in `android/app/build.gradle`):
```bash
cd android
./gradlew bundleRelease   # Generates Play Store AAB
./gradlew assembleRelease # Generates Release APK
```

---

## Publishing Official APKs via GitHub Releases (Website Download App Page)

The website now includes an **Official Download App** page (`?view=download`, accessible from the Header, Mobile Menu, and Footer) powered directly by **GitHub Releases**.

1. **Create or use your GitHub repository** (e.g. `hakim404bd/genie-bazar-app`).
2. **Sign your release APK with the SAME keystore every time** and keep the same package ID:
   - Package ID: `com.geniebazar.app`
   - Bump `versionName` (e.g. `1.0.0` → `1.1.0`) and `versionCode` (e.g. `1` → `2`) in `android/app/build.gradle` before each update.
   - **Never lose your `.jks` signing key** — Android will only install updates over an older version if both `applicationId` and the signing certificate match.
3. **Upload the signed APK to GitHub Releases**:
   - Open your repo → **Releases → Draft a new release**.
   - Tag: e.g. `v1.0.0` (must match `versionName` in `build.gradle` so in-app update notifications work accurately!).
   - Attach your signed file, e.g. `genie-bazar-v1.0.0-release.apk`.
   - Write short release notes ("What's New") — optionally include `SHA-256: <hash>` (GitHub also auto-provides checksums on new releases).
   - Click **Publish release**.
4. **Connect the repository to GENIE BAZAR**:
   - Either open **Admin Dashboard → Site & WhatsApp**, enter `owner/repo` under **Official Android App — GitHub Releases Repository**, and click **Save All Settings**,
   - **OR** set `GITHUB_RELEASES_REPO=owner/repo` in your Vercel/server Environment Variables (and optional `GITHUB_TOKEN` only if the repo is private or hits rate limits).
5. **What happens automatically**:
   - The **Download APK** button activates immediately once a real `.apk` asset exists in the latest release (until then, it stays safely **disabled** — zero fake/demo links).
   - Customers click **Download APK** directly on GENIE BAZAR — the server streams the APK securely from GitHub Releases over HTTPS with a live progress bar, so customers never leave your website.
   - When you publish a newer release (e.g. `v1.1.0`), the website immediately shows the new version, file size, release date, and release notes, and installed Android apps automatically show an **in-app Update Notification Banner**!

---

## Important Note About the Live Website

- Your existing browser website (`https://genie-bazar-bd.vercel.app`) is **NOT overwritten** and continues running independently.
- Deploy the updated web build (with the new logo files in `/public/brand/` and `/public/icons/`) to Vercel first so both the browser website and the Android app display the new logo immediately.
- Optional Admin cleanup: Open **Admin Dashboard → Site & WhatsApp**, click **"Use Official New GENIE BAZAR Logo"**, and click **Save Settings** to permanently replace the old URL in Supabase `store_settings`.
