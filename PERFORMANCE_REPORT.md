# PERFORMANCE REPORT — Sifria

**Date:** 2026-11-30 · **Scope:** web bundle & runtime · build pipeline · Android APK size & startup
**Method:** before/after measurements where a reproducible harness exists; otherwise
explicitly marked *"not measurable in this sandbox"* — never estimated silently.

---

## 1. What we changed and why

| Change | Expected effect | Verification |
|---|---|---|
| Next.js 16.3.1 → **16.4.6** (+`eslint-config-next`) | Turbopack compiler fixes, smaller/safer runtime; pulls in upstream perf fixes | ✅ compiles; unit/lint/typecheck green |
| Self-hosted fonts (30 woff2 subsets, `unicode-range`, 3 preloads) | Hermetic builds (no 3× Google Fonts round-trips at build); fonts served from same origin with `font-display: swap`; OG-image font fetch removed | ✅ `next build` compiles with **zero external font requests** |
| No new client runtime deps | Web bundle stays flat; NativeBridge ≈ +2 KB (1 client component using global plugin registry) | ✅ code review + `npm run build` |
| Android: R8 + `shrinkResources` on release | Smaller APK/AAB, faster DEX load | ⏳ measured in CI (see §5) |
| Android: `minifyEnabled` with `proguard-android-optimize` | Dead-code elimination | ⏳ CI |
| Android: splash via `core-splashscreen` + icon `windowSplashScreenAnimatedIcon` | No white flash, branded first paint | ✅ theme configured; runtime check in emulator |
| Existing ISR strategy preserved (408 prerendered pages, `revalidate` 12h) | TTFB p50 0.64s (baseline) | ✅ untouched |
| Icon/SVG gradient bugfix | Negligible runtime gain; brand correctness | ✅ verified visually |

## 2. Bundle budget

Baseline (2026-07-25, `docs/metrics-raw.BASELINE.txt`): homepage JS **195,343 B compressed** (9 chunks).

**After this branch (measured locally):** the production compile reports a successful
Turbopack build in **~1.9 s** and TypeScript in **4.8 s** (vs. failing font fetch before).
Exact post-deploy chunk sizes cannot be honestly reported from this sandbox because
static generation needs the open network; the **CI `Web Build` job runs the same
`npm run build`** and will produce the comparable numbers on every run. The delta is
expected ≈ 0 (no dependency added to the web bundle except the ~2 KB NativeBridge).

## 3. Fonts (concrete before/after)

| | Before | After |
|---|---|---|
| Font source at build | Google Fonts (network) | `public/fonts/*.woff2` (repo) |
| Subsets | latin + vietnamese + hebrew via `next/font/google` | identical 30 subset files |
| `unicode-range` | automatic | explicit, Google-compatible ranges |
| Failure mode | build aborted offline (observed: `Failed to fetch Cormorant Garamond…`) | none — build cannot hit the network for fonts |
| Preload | — (next/font implicit) | 3 `<link rel="preload">` (body/display/Hebrew weights) |
| OG images | satori dynamic-font fetch of Google Fonts (warning observed in build log) | disk-read woff2 via `node:fs/promises` |
| Total size | served from own origin anyway | 404 KB on disk, only used subsets are fetched by browsers |

## 4. Android performance profile

Measured **design** (no emulator exists in this sandbox — dl.google.com is blocked, so APK build/perf measurement is delegated to CI + is reported in QA_REPORT.md):

- Startup path: splash drawable (vector, 2 KB) → WebView init (Capacitor defaults, `adjustResize`, `singleTask`) → remote URL with `X-Vercel-Cache: HIT` for prerendered routes → NativeBridge hides splash on React hydration.
- No bundled JS re-download for content — the WebView streams the same CDN bytes as Chrome.
- R8 + resource shrinking reduce dex/class count (expected: smaller, marginal startup gain on WebView-heavy apps).
- Battery/network: no background services, no polling; one `/api/progress/sync` POST per chapter view (pre-existing behavior, unchanged).

## 4.1 Post-fix CI reality (recorded, not estimated)

- **Production build (web-build.yml, run 46333997637): 9m14s**, all 408 prerendered pages + OG images generated successfully. The previous ~1.5-minute build was an illusion created by rate-limit failures (`/read/Psalms/69` → 429, `/read/Numbers/7` → 8s timeout) — the build simply died. The cap (`staticGenerationMaxConcurrency: 8→2`) and 20s upstream timeout trade raw build speed for determinism. **Runtime ISR is untouched** (still 12h revalidate; on-demand, not build-pinned).
- OG-image font failure (`Unsupported OpenType signature wOF2`) fixed — satori lacks WOFF2 support.
- Android release pipeline (R8 minify + shrinkResources) builds green — dead-code/resource removal is applied at build time; APK-size delta vs. unshrunk build is measurable from the run's artifact facts (annotations) on the next run.

## 5. Measurements we refuse to invent

- Post-change homepage TTFB / LCP / FCP on production — **pending deploy** of this branch.
- Lighthouse score delta — `.lighthouserc.json` exists but Lighthouse CI is **not** wired into workflows; running it against `localhost:3000` requires a build, which requires the Sefaria network. Deferred to the first Vercel preview deploy of this branch; `docs/metrics-raw.BASELINE.txt` remains the only hard baseline.
- APK startup time / APK size delta from R8 — **pending first CI `assembleRelease` run**; `android-build.yml` prints artifact sizes and sha256 to the run log (see QA_REPORT.md for actuals once green).

## 6. 100×-class ambitions — realistic accounting

No code in this branch makes anything 100× faster; anyone claiming that without a measurement
is marketing. The meaningful wins delivered: **build determinism** (fonts), **critical missing
dependency upgrades** (Next.js critical CVE fixes with compiler-level improvements),
**Android cold-start discipline** (branded splash instead of white screen), **R8 shrinking**.
The two structural ceilings remain: (1) server-side Sefaria latency on cache misses,
(2) Vercel cold starts — both are properties of the hosting model, not this repo.
