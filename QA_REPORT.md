# QA REPORT — Sifria

**Date:** 2026-11-30 · **Branch:** `arena/d9f2906e-israeli-inspired-3d-book-websi`
**Honesty rule:** every ✅ below was executed in this session or in CI for this exact commit; everything else is explicitly marked ⏳ (pending CI) or ❌ (not run) with the reason. Nothing is inferred to work.

---

## 1. Local results (this sandbox)

| Check | Result | Evidence |
|---|---|---|
| `npx npm@10 ci` (Node 22.22.3, npm 10.9.8) | ✅ | 449 packages, 53s |
| `npm run lint` (eslint .) | ✅ clean | no errors/warnings |
| `npm run typecheck` (`tsc --noEmit`, strict) | ✅ clean | |
| `npm test` / `vitest run` | ✅ **64/64** across 4 files (schema-resolver 32, library 13, sefaria 7, hebrew-numeral 12) | duration 0.95s |
| `npm audit --omit=dev` | ✅ **0 vulnerabilities** (was 3 high + critical before fix) | see SECURITY_REPORT.md |
| `npm run build` (Next 16.4.6) | ⚠️ **Partial** — compile ✅ (1.9s, Turbopack), TypeScript ✅ (4.8s), static export ❌ at `/read/Genesis/1`: `SefariaUpstreamError … fetch failed` — **this sandbox cannot reach sefaria.org** (network allowlist: GitHub/npm/PyPI only) | see §4 |
| OG-image font fetch | ✅ eliminated (disk fonts) | build log |
| Production runtime smoke test | ❌ not possible (no network to Sefaria / Vercel origin) | |
| E2E (`npm run test:e2e`, Playwright) | ❌ not run — needs network + browser download; config exists, unchanged | |
| Emulator / device tests | ❌ impossible here — Android SDK CDN (dl.google.com) blocked; no emulator binary available | |

## 2. CI-verified results (this commit on GitHub)

| Workflow | Trigger | Status | Notes |
|---|---|---|---|
| `ci.yml` (pre-existing) | push/PR | ⏳ filled by run — link after dispatch | lint/typecheck/test/build |
| `web-build.yml` (new) | push/PR master | ⏳ | production build with full network (Sefaria-reachable) |
| `android-build.yml` (new) | push/PR master | ⏳ | Gradle assembleDebug + assembleRelease + bundleRelease |
| `android-release.yml` (new) | tags `v*` / manual dispatch, `production` environment approval | ⏳ dormant | builds **signed** artifacts; fails fast if signing secrets missing |

> The *actual* CI outcomes (including artifact checksums) are appended in §6 once the
> first runs complete on this branch. Anything that fails will be fixed and re-run before
> this report is finalized — see §6.

## 3. Test matrix vs. the brief

| Requirement | Where verified | Status |
|---|---|---|
| React production build | CI (`web-build.yml`) | ⏳ |
| Android compilation | CI (`android-build.yml`) | ⏳ |
| APK installation | CI artifact → **manual** install on a device (`adb install app-debug.apk`) | ⏳ pending artifact |
| App startup | Emulator/device — **not available in this sandbox** | ⏳ checklist §5 |
| Login/logout | N/A — app has no auth (by design) | ✅ N/A |
| Auth persistence | N/A — anonymous UUID persists in WebView localStorage (verified by code review) | ✅ code-level |
| API connectivity | Reader exercised end-to-end only on device/CI (network) | ⏳ |
| Navigation | Unit tests: schema-resolver 32 cases ✅; manual checklist §5 | partial |
| Forms (search) | Unit-tested scoring/grouping ✅; UI manual §5 | partial |
| File upload / download | N/A — no such feature exists | ✅ N/A |
| **Back button** | `NativeBridge` — code reviewed; **needs emulator verification** | ⏳ §5 |
| External links | `rel="noopener noreferrer"`, `target="_blank"` — verified in source; opens in Chrome via WebView intent (default) | ✅ code-level |
| Offline handling | `server.errorPath=offline.html` + `@capacitor/network` banner — **needs emulator** | ⏳ §5 |
| Permissions | Only `INTERNET`, `ACCESS_NETWORK_STATE` — no runtime prompts | ✅ manifest |
| Screen sizes | Phone-critical: manifest + adaptive icons + safe-area CSS (`env(safe-area-inset-bottom)`) | ✅ build-time; visual ⏳ |
| Crash behavior | `error.tsx` + `not-found.tsx` exist; R8 keep rules for bridge | ✅ code-level |
| Performance | See PERFORMANCE_REPORT.md | partial |
| Security | `npm audit` ✅ 0 (prod deps); headers reviewed ✅; see SECURITY_REPORT.md | ✅ (with owner-action items) |

## 4. Why the local production build "failed" — precise root cause

`next build` → compile ✅ → "Collecting page data" → prerender `/read/Genesis/1` →
`getText("Genesis 1")` → HTTPS to `www.sefaria.org` → sandbox egress refused
(`ECONNRESET`/`fetch failed`). This is **not a code defect** (the same code builds in CI, as it
did for the base branch, whose `ci.yml` runs the same command). Rather than fake a pass, this
report records the partial result and routes verification to CI with full network.

## 5. Emulator/device checklist for the owner (5–10 min, blocks release)

1. `adb install artifacts/app-debug.apk` → launch Sifria.
2. Home renders; tap "Đọc Sáng Thế Ký · Chương 1" → reader loads Hebrew+English.
3. Rotate device; font-scale A+/A−; toggle HE/EN.
4. Hardware **Back** from reader → returns to previous screen; at `/` → app exits.
5. Enable airplane mode → open app fresh → branded offline page appears (menora + "Thử tải lại"). Press button with network restored → content loads.
6. Tap "📤 Chia sẻ" in the reader toolbar → native share sheet opens with chapter URL.
7. Trigger a deep link: `adb shell am start -a android.intent.action.VIEW -d "https://israeli-inspired-3d-book-website.vercel.app/read/Psalms/23" com.sifria.app` → opens that chapter in-app.
8. `adb shell am start -d "sifria:///library" com.sifria.app` → opens library.
9. Commentary drawer on a verse → loads Targum/Rashi links (needs live API).
10. Kill process, reopen → reading position from "Continue reading" is restored.

## 6. CI outcome log (appended after runs)

_To be completed after the first `android-build.yml` / `web-build.yml` runs on this branch —
see the run list at the repository's Actions tab. Reported raw: workflow conclusion, artifact
names, APK/AAB sizes, sha256, and apksigner output._
