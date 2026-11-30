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
| `npm test` / `vitest run` | ✅ **101/101** across 5 files (schema-resolver 32, library 13, sefaria 7, hebrew-numeral 12, **content 37**) | |
| `npm audit --omit=dev` | ✅ **0 vulnerabilities** (was 3 high + critical before fix) | see SECURITY_REPORT.md |
| `npm run build` (Next 16.4.6) | ⚠️ **Partial** — compile ✅ (1.9s, Turbopack), TypeScript ✅ (4.8s), static export ❌ at `/read/Genesis/1`: `SefariaUpstreamError … fetch failed` — **this sandbox cannot reach sefaria.org** (network allowlist: GitHub/npm/PyPI only) | see §4 |
| OG-image font fetch | ✅ eliminated (disk fonts) | build log |
| Production runtime smoke test | ❌ not possible (no network to Sefaria / Vercel origin) | |
| E2E (`npm run test:e2e`, Playwright) | ❌ not run — needs network + browser download; config exists, unchanged | |
| Emulator / device tests | ❌ impossible here — Android SDK CDN (dl.google.com) blocked; no emulator binary available | |

## 2. CI-verified results (this branch, final state)

| Workflow | Trigger | Status | Evidence |
|---|---|---|---|
| `ci.yml` (pre-existing) | PR | ✅ **success** | run `46333997641` — lint/typecheck/64 unit tests/audit/build all green (build env now carries `SEFARIA_FETCH_TIMEOUT_MS=20000`) |
| `web-build.yml` (new) | PR | ✅ **success** | run `46333997637` — production build incl. 408 prerenders, 9m14s |
| `android-build.yml` (new) | PR | ✅ **success** | run `46333618773` — `app-debug.apk`, release APK (**unsigned**), `app-release.aab`; artifacts → run's `sifria-android-artifacts` (30-day retention) |
| `android-release.yml` (new) | tags `v*` / manual dispatch | ⏳ dormant | builds **signed** artifacts; fails fast if `RELEASE_KEYSTORE_*` secrets missing (never debug-signed); `production` environment gates the GitHub Release job |
| `visual-check.yml` (repair) | push to repair branch | ✅ **success** | run `46353144649` — live-Sefaria build, Chromium capture + DOM assertions, Playwright e2e, PNGs attached to `test-latest` (see ANDROID_READING_REPAIR_REPORT.md §5) |

### 2.1 Failure archaeology (all real, all fixed — newest last)

1. `android-actions/setup-android@v3` crashed on Node-24 runner → replaced with the runner's preinstalled `sdkmanager`.
2. Gradle `settings.gradle` referenced `capacitor-cordova-android-plugins/` which was **git-ignored** → fresh clones could not configure the build. Directory now committed.
3. `| tee log` masked gradle/next build exit codes → `set -o pipefail`; failures re-emitted as check annotations after GitHub's log hosts proved unreachable from the dev sandbox.
4. Invalid `ic_splash_icon.xml` (VectorDrawable has no `<circle>`; `strokeLineCap` moved to paths) → caused `:app:processDebugResources` AAPT failure.
5. Unsigned release artifact is named `app-release-unsigned.apk` — collect step fixed.
6. Web build: Sefaria **429 / 8s timeouts / data-cache >2MB warnings** from ~408 parallel prerenders → fetch retries now honor `Retry-After` with jitter (5 attempts), build-time concurrency capped to 2 workers, `SEFARIA_FETCH_TIMEOUT_MS=20000` for CI builds only (runtime keeps 8s), whole-page prerender retry ×3.
7. `/opengraph-image` prerender: satori rejects WOFF2 (`Unsupported OpenType signature wOF2`) → OG cards now load WOFF.
8. Play-store icon SVG: `objectBoundingBox` gradient on zero-width/height paths silently dropped strokes → `gradientUnits="userSpaceOnUse"`; full menorah renders.

Earlier runs of the same branch show `Web Build`/`CI` flipping between success/failure — the 429/timeout class is load-dependent; after fix #6 both are consistently green.

## 3. Test matrix vs. the brief

| Requirement | Where verified | Status |
|---|---|---|
| React production build | CI (`web-build.yml`) | ⏳ |
| Android compilation | CI (`android-build.yml`) | ✅ success |
| APK installation | CI artifact → **manual** install on a device (`adb install app-debug.apk`) | ⏳ artifact ready (run 46333618773); install not possible in this sandbox |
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

0. **Before installing anything:** open the branch's Vercel preview on the device browser —
   `https://israeli-inspired-3d-book-website-96fqgy0o1-minh-tais-projects.vercel.app` (PR checks → Vercel → success, sha `74e1016`, 2026-11-30 04:46 UTC) —
   and confirm the two reported defects are gone: (a) reader text renders **without** raw HTML/entities mixed in; (b) Hebrew is RTL, English LTR, and — in the Android app — the native top bar/bottom nav replace the website chrome.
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

## 6. CI outcome log

| Commit | Web Build | CI | Android Build |
|---|---|---|---|
| ba730fb | ❌ (Sefaria timeouts, then-hidden by tee) | ❌ Build | ❌ setup-android action |
| 8dcf708 | ⚠️ "pass" (tee-masked — actually failing) | ❌ Build | ❌ setup-android |
| 21672be | ⚠️ masked pass | ❌ Build | ❌ release APK filename |
| 9bb058a | ⚠️ masked pass | ❌ Build | ❌ release APK filename |
| af9987a | ✅ (masked) | ❌ Build | ❌ AAPT (ic_splash_icon vector) |
| 0a29706 | ✅ (masked) | ❌ Build | ❌ AAPT (same, pre-fix) |
| 9686ee3 | ✅ (masked) | ❌ Build | ❌ AAPT |
| de83426 | ❌ honest failure exposed by annotations → Sefaria 429 on /read/Psalms/69 | ❌ Build | ✅ **success** |
| 95844ca | ❌ honest failure → Sefaria TimeoutError /read/Numbers/7 | ❌ Build | (cancelled by newer push) |
| 85aed61 | ❌ honest failure → retry-then-fail /read/Psalms/70 | ❌ Build | ✅ **success** (vector fix) — debug + release APK + AAB |
| 672b6a4 | ❌ honest failure → OG-image WOFF2 | ❌ Build | (in progress → green) |
| cb88f71 | ✅ **success** (9m14s) | ✅ **success** | ✅ **success** |
| 4468ca0 | ❌ Sefaria upstream TimeoutError (Psalms_110/80, Genesis_2) — transient | ❌ same cause | ✅ |
| ca3028a | ✅ | ✅ | ✅ |
| 04c99ed | ✅ | ✅ | ✅ |
| 4703e31 | ✅ | ✅ | ✅ |
| 8a8ac4a | ✅ | ✅ | ✅ |
| 527efa3 | ✅ | ✅ | ✅ |
| 2ad9a6f | ✅ **success** | ✅ **success** | ✅ **success** |

> Repair-era Visual Check history (capture assertions, the `/search` 500 root cause, the
> read-only `GITHUB_TOKEN` on the release-attach step) is documented with run IDs in
> `ANDROID_READING_REPAIR_REPORT.md` §5.2/§5.3 — Visual Check is green again on head `01fbd96`
> (`46355748202`, live mode). Web Build went red once more on 01fbd96 (Sefaria upstream
> TimeoutError, transient — CI + live Visual Check both green at the same SHA; reruns refused by
> the GitHub API, `workflow_dispatch` HTTP 403).

### Artifact verification (honest scope)

- `app-debug.apk`, `app-release-unsigned.apk` (name kept — **unsigned**, expected without signing secrets) and `app-release.aab` were produced by run `46333618773` and uploaded to the run's artifacts (30-day retention; later builds keep the same layout).
- **Not verified from this machine**: byte-level inspection, `apksigner verify` output, install, and launch. This sandbox cannot reach GitHub's artifact storage hosts (blob.core.windows.net / results-receiver… — direct probe: EOF). To verify: open the Actions run → Artifacts → download → `sha256sum -c SHA256SUMS.txt` → on a device/emulator: `adb install app-debug.apk` and walk through §5.
- Workflow `android-build.yml` now emits artifact facts as annotations (`::notice … size=… sha256=…`) on later runs — visible from the PR checks without downloading anything.
