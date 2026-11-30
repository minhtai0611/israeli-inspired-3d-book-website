# ANDROID ARCHITECTURE — Sifria

**Status:** Implemented · **Target:** Android 7.0+ (minSdk 24) · compileSdk/targetSdk **36**
**Framework:** Capacitor **8.6.3** (`@capacitor/core|android|cli`) + branded native shell
**Package:** `com.sifria.app` · **Label:** `Sifria` · **Version:** 1.0.0 (versionCode 1)

---

## 1. Architecture decision matrix

| Option | Verdict | Why |
|---|---|---|
| **Static export** (`output: 'export'` + bundle into WebView) | ❌ Rejected | The app is **server-rendered with ISR** (`/read/*` revalidate=43200, on-demand prerender of 408 pages). Chapter text, library lists, search and audio all depend on server-side Sefaria access, Neon Postgres mirrors and `/api/*` routes. A static export would bake a broken/stale copy, leak the Sefaria dependency into the client, and drop ISR — a functional regression, not a port. |
| **Remote WebView (Capacitor `server.url`)** — *chosen* | ✅ | One codebase, one backend. The APK loads `https://israeli-inspired-3d-book-website.vercel.app` exactly as the browser does; SSR, ISR, CSP, sitemap and the Sefaria proxy all keep working untouched. |
| **Full Kotlin/Jetpack + thin WebView** | ❌ Rejected | Duplicates navigation/UI for zero user-facing gain; maintenance doubles. |
| **React Native / Expo rewrite** | ❌ Rejected | A rewrite of ~3,900 LOC with subtle Sefaria addressing logic and zero functional benefit — violates "do not rewrite the entire application unnecessarily." |

**"Sifria" as a bare package name** (as literally written in the brief) is rejected by
`applicationId`/Play constraints (needs a dotted reverse-domain form). The package is
**`com.sifria.app`**; the human-visible `app_name` and Play title remain **Sifria**.

## 2. Runtime diagram

```
┌─────────────────────────── Android device ───────────────────────────┐
│ MainActivity (BridgeActivity, singleTask)                            │
│  └─ WebView  ──HTTPS──► Vercel edge (ISR)                            │
│       │                    └─ Next.js 16 server components / /api/*   │
│       │                    └─ Sefaria Open API, Neon Postgres         │
│       ├─ onAppUrlOpen / deep link ──► NativeBridge → router          │
│       ├─ hardware back button ────────► NativeBridge (history/exit)   │
│       ├─ networkStatusChange ─────────► offline banner (Vietnamese)   │
│       ├─ status bar styled #06080f / light icons                      │
│       └─ SplashScreen (androidx core-splashscreen) → hidden on ready  │
│                                                                       │
│  Bundled assets (`offline-shell/`, copied to assets):                 │
│   index.html (launch fallback) · offline.html (Capacitor errorPath)   │
└──────────────────────────────────────────────────────────────────────┘
```

**Why the bundled shell still exists:** `capacitor.config.ts` sets `server.url` to production and
`server.errorPath = "offline.html"`. Capacitor renders the bundled `offline.html` automatically
when the remote origin cannot be reached (first launch offline, captive portals, tunnels).
The shell is on-brand (menorah, ink/gold palette, Vietnamese copy) and doubles as the
WebView's very first paint — no foreign "web page not available" screen.

## 3. `capacitor.config.ts` — what each setting is for

| Setting | Value | Purpose |
|---|---|---|
| `appId` | `com.sifria.app` | Unique Play application ID |
| `webDir` | `offline-shell` | Bundled launch/error surface |
| `server.url` | `https://israeli-inspired-3d-book-website.vercel.app` | Live SSR site — zero content fork |
| `server.androidScheme` | `https` | Avoids `http://localhost` mixed-content and CSP friction |
| `server.errorPath` | `offline.html` | Branded offline fallback |
| `server.cleartext` | `false` | Belt-and-braces; cleartext is also denied in `network_security_config.xml` |
| `plugins.SplashScreen` | bg `#06080f`, `launchAutoHide: false` | NativeBridge hides after first paint (no flash, no zombie splash) |
| `plugins.StatusBar` | overlaysWebView `false`, bg `#06080f`, style `LIGHT` | Dark chrome matching the site |

## 4. Native capabilities implemented (web-safe)

| Capability | Implementation |
|---|---|
| Branded splash screen | `androidx.core:core-splashscreen` theme + `@drawable/ic_splash_icon` (gold menorah vector) + density-matched `splash.png` set |
| Branded icons | Menorah from the site's own `public/icon.svg`, rasterized at all densities (`scripts/generate-android-assets.mjs`), adaptive icon (API 26+) with `#06080F` background |
| Back button | `@capacitor/app` `backButton` listener → `history.back()`; at `/` → `App.exitApp()`; sub-routes with no history → `router.push("/")` |
| Status bar / nav bar | Styled programmatically (NativeBridge) + `windowSplashScreen…`/`navigationBarColor` |
| Deep links | Intent filters for `https://israeli-inspired-3d-book-website.vercel.app/*` and custom scheme `sifria://…`; `appUrlOpen` → internal router, **allowlisted** (same-origin host or `sifria://` only) |
| Network detection | `@capacitor/network` → slim Vietnamese offline banner (`aria-live="polite"`), auto-clears on reconnect; initial state seeded via `getStatus()` |
| Share | Reader toolbar "📤 Chia sẻ" → `@capacitor/share` native sheet; web fallback: Web Share API → clipboard (`src/lib/share.ts`) |
| Native Android chrome | `src/components/android/NativeShell.tsx` — fixed 56dp top app bar (hamburger + wordmark + search), left drawer (site destinations, Escape/scrim close, focus mgmt), fixed 64dp bottom nav (`aria-current`), safe-area insets, website header/footer hidden via `html.native-android`; renders **null** on web |
| Hardware back in overlays | `NativeBridge` dispatches cancelable `sifria:back-button`; open overlays claim it (drawer; reader distraction-free mode); otherwise history → `/` → `exitApp()` |
| Reader Android-first | Progress bar, distraction-free full-screen mode (claims back/Escape), reading themes (parchment/sepia/night, persisted), A−/A+, HE/EN/HE+EN, prev/next chapters, `#v<n>` deep links, per-block `dir`/`lang` (RTL Hebrew), `content-visibility: auto` |
| Keyboard | `android:windowSoftInputMode="adjustResize"`, IME doesn't cover the commentary drawer input |
| Splash/status/back/deep-link/offline | All wired in `src/components/NativeBridge.tsx` — inert on the plain web |

**Not present (and deliberately not faked):** camera, gallery, file upload, push
notifications, geolocation, biometrics. The product has no such flows today. Push *could* be
added later (FCM + `/api/push/register`) — documented, not stubbed.

## 5. Android platform configuration

- `minSdk 24` · `targetSdk 36` · `compileSdk 36` · build-tools 36.0.0
- **AGP 8.13.0** · **Gradle 8.14.3** (wrapper committed) · JDK **21**
- `namespace`/`applicationId` `com.sifria.app`, `versionCode 1`, `versionName "1.0.0"`
  (release workflow auto-stamps `versionCode` = `GITHUB_RUN_NUMBER` and `versionName` from the tag)
- `MainActivity` extends Capacitor's `BridgeActivity`; `launchMode="singleTask"`; **no other
  exported components** (only the launcher `<activity>` and the FileProvider with
  `grantUriPermissions`, strict `file_paths.xml` whitelist, `exported=false`)
- `allowBackup="false"` (reading UUID stays on-device), `usesCleartextTraffic="false"`,
  `network_security_config.xml` denies cleartext for **all** domains
- Release build: **R8** (`minifyEnabled true`) + **resource shrinking** (`shrinkResources true`)
  with keep rules for the WebView JS bridge
- Permissions: `INTERNET`, `ACCESS_NETWORK_STATE` — nothing dangerous

## 6. Build outputs & artifact flow

`npx cap sync android` → Gradle:

| Output | Path | Signing |
|---|---|---|
| `app-debug.apk` | `android/app/build/outputs/apk/debug/` | debug key (standard) |
| `app-release.apk` | `android/app/build/outputs/apk/release/` | **unsigned** unless `RELEASE_KEYSTORE_PATH`+passwords are provided |
| `app-release.aab` | `android/app/build/outputs/bundle/release/` | same rule; this is the Play artifact |

CI (`android-build.yml`) produces debug + release(+AAB) artifacts on every relevant push/PR.
`android-release.yml` (tags `v*` / manual, `production` environment = human approval) builds
signed artifacts and attaches them to a GitHub Release. Signing secrets:
`RELEASE_KEYSTORE_BASE64`, `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`
— stored only in GitHub encrypted secrets (and locally only via `RELEASE_KEYSTORE_PATH=…` env).

## 7. Preserving web and Android side-by-side

- **Web never imports `@capacitor/*` statically** — `NativeBridge`/`share.ts` touch
  `window.Capacitor.Plugins` at runtime and degrade silently. The web bundle gains ≤ 2 KB
  (one client component).
- **Android never forks content** — the WebView *is* the Vercel deployment.
- Upgrade discipline: bump `next`/deps → `npm run build` green → `npx cap sync android` → CI runs both web and android pipelines.
- `npx cap sync` is safe to re-run anytime; it regenerates `android/app/src/main/assets/public/` (git-ignored).

## 8. App Links vs deep links

`https://…vercel.app/…` opens in-app via intent-filter (no `autoVerify` yet — that requires
`/.well-known/assetlinks.json` served with the **release** signing certificate fingerprint).
After the upload key exists, add `public/.well-known/assetlinks.json` with its SHA-256 and
set `android:autoVerify="true"`; procedure in `BUILD_INSTRUCTIONS.md` §App Links. The
`sifria://` custom scheme works today without any server-side file.

## 9. Known limitations (honest list)

1. First-ever launch offline shows the branded shell + "Thử tải lại" — it cannot serve Torah text (text lives server-side).
2. In-app WebView inherits Vercel cold-start latency on uncached ISR pages (same as mobile Chrome today).
3. Push notifications / offline text caching are future work, not shimmed.
4. Play "App Links" auto-open requires the fingerprint step above — until then the system may show an app chooser for https links.
5. `/library`, `/search`, `/book/*` render their web layouts inside the native chrome (navigation-grade native affordances only — no native-list reimplementation).
6. Native chrome is exercised in CI via a **Chromium Capacitor-simulation** (`visual-check.yml` injects `window.Capacitor`), not on-device; pixel-fidelity and WebView quirks are unverified until the owner runs the §5 checklist on hardware.
7. Raw-HTML/bidi fixes live in the web app the shell loads (§ "Remote WebView" above) — they reach the APK only via a production deploy, not via APK rebuilds.
