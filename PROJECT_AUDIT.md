# PROJECT AUDIT — Sifria · Ánh Sáng Cổ Thư

**Date:** 2026-11-30 · **Base commit (protected):** `d7af4d06084f3150e7e0c98b157014949dae265d` (`master`)
**Feature branch:** `arena/d9f2906e-israeli-inspired-3d-book-websi` · **Auditor:** engineering agent
**Live site:** https://israeli-inspired-3d-book-website.vercel.app/ · **Repo:** minhtai0611/israeli-inspired-3d-book-website

> ⚠️ **Environment constraint (important):** this sandbox's outbound network is limited to
> `github.com`/`codeload.github.com`/`api.github.com`, `registry.npmjs.org` and PyPI.
> The Vercel origin, Sefaria, Google Fonts, dl.google.com, Gradle and Maven Central are
> **unreachable from here** (verified by direct probe). Nothing is fabricated around this:
> everything that needs the open internet is delegated to GitHub Actions CI (which has full
> network) and verified there; every locally-verifiable check was executed locally and its
> output is recorded in `QA_REPORT.md`.

---

## 1. Stack identification

| Question | Answer |
|---|---|
| Framework | **Next.js 16** (upgraded this branch 16.3.1 → **16.4.6**, see SECURITY_REPORT.md) — App Router, Turbopack |
| UI | React **19.2.6**, TypeScript **strict**, Tailwind CSS **v4** (`@tailwindcss/postcss`) |
| JavaScript/TypeScript | TypeScript everywhere, no JS sources |
| Routing | File-based App Router: `/`, `/about`, `/library`, `/library/[category]`, `/book/[book]`, `/read/[book]/[chapter]`, `/search`, `/privacy` (new), `/about` |
| State management | `useSyncExternalStore` + localStorage (`reader-storage.ts`, anonymous). No Redux/Zustand |
| Authentication | **None.** Anonymous client UUID in localStorage (`sifria:client-id`) for reading-progress sync |
| Backend | Next API routes (`/api/health`, `/api/progress/sync`, `/api/verse-links`, `/api/audio-cantillation(+/stream)`, `/api/cron/sync`) |
| Database | PostgreSQL (Neon, pooled `-pooler` endpoint) via **Drizzle ORM** + `pg` Pool. Tables: `categories`, `books`, `book_aliases`, `sync_runs`, `reading_history`, `reading_progress`, `bookmarks` (no writer yet), `chapter_text_cache`, `audio_cantillation_cache` |
| Payments | None |
| File upload/download | None. Audio **streams** via same-origin proxy with hard `ALLOWED_PREFIX` allowlist |
| External services | Sefaria Open API (server-side only), PocketTorah audio via GitHub raw (proxied), Vercel Cron (weekly metadata sync) |
| Environment variables | `DATABASE_URL` (required), `CRON_SECRET` (prod cron), `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL` (site origin) — all documented in README; `.env` git-ignored |
| Hosting | Vercel (SSR/ISR + serverless functions), `vercel.json` cron Mon 03:00, `.lighthouserc.json` present |
| Existing CI | `.github/workflows/ci.yml` — lint, typecheck, unit tests+cov, prod-dep audit (HIGH+), build |
| Responsive design | Yes — mobile-first Tailwind, mobile nav strip, clamped typography, `min-h-[44px]` touch targets in reader |

## 2. Architecture character

**Server-rendered Next.js with ISR** — *not* a static site, *not* a SPA, *not* a separate
backend service. Typical pages (`/read/Genesis/1`) are prerendered at build / on-demand with
`revalidate = 43200` and served from the Vercel Edge cache; chapter text is fetched
server-side from Sefaria, mirrored into `chapter_text_cache` (7-day SWR). API routes are
dynamic (`force-dynamic`). CSP is `default-src 'self'` with explicit inline exceptions.

**Consequence for Android:** a static export (`output: 'export'`) would silently drop ISR,
the API routes (Sefaria proxies, audio stream, progress sync) and the sitemap/robots
pipeline. This is explicitly avoided — see `ANDROID_ARCHITECTURE.md`.

## 3. Data flow summary

```
Browser ──► Vercel Edge (ISR cache) ──► Next.js server components ──► Sefaria Open API
   │                                                              ──► Neon Postgres (cache mirror + retention)
   └── client components ──► /api/* (same origin) ──► Sefaria / GitHub raw (audio) ──► Postgres (progress sync)
```

## 4. Baseline measurements (pre-change, partly dated)

From `docs/metrics-raw.BASELINE.txt` (2026-07-25, routes have since been renamed from
`/thu-vien`→`/library`, `/sach`→`/book`, `/doc`→`/read`):

- Homepage JS bundle: **195,343 B compressed** (9 chunks)
- TTFB `/doc/Genesis/1`: p50 **0.640 s**, p95 **0.692 s**
- Home HTML compressed: 15,377 B; ISR pages served from Vercel CDN (`X-Vercel-Cache: HIT`)
- `npm audit` at baseline: **21 vulnerabilities (14 moderate, 6 high, 1 critical)**

## 5. Issues found (status after this branch)

| # | Finding | Severity | Status |
|---|---|---|---|
| A1 | Critical: Next.js ≤16.4.4 "use cache" cache-leak/poisoning advisories + HTTP smuggling class (GHSA-h694-7cp9-m8p3, GHSA-rhh4-g77r-r9qj, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385, GHSA-7qx7-33qx-rqx2) | **Critical/High** | ✅ **Fixed** — next & eslint-config-next → 16.4.6 |
| A2 | `sharp` ≤0.35.5-rc.1 libheif/librsvg CVEs (GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w) via override | High | ✅ **Fixed** — override → 0.35.6 |
| A3 | `source-map-js` 1.0.0–1.2.1 event-loop DoS (GHSA-68fv-2mgg-jv7q) | High | ✅ **Fixed** — override → 1.3.0 |
| A4 | `brace-expansion`, `js-yaml` high-severity dev-chain issues, `minimatch`/`esbuild` moderates | High/Moderate | ✅ **Fixed** — `npm audit fix` pass, prod deps now **0 vulnerabilities** |
| A5 | Brand SVG (`public/icon.svg`): `objectBoundingBox` gradient on zero-width/height stroke paths → vertical branches and base **never rendered** (spec-correct behavior; Chrome/Firefox/librsvg all drop those paths) | Medium (brand) | ✅ **Fixed** — `gradientUnits="userSpaceOnUse"`; icon now renders a complete menorah (used for launcher icons + Play 512px listing icon) |
| A6 | Build-time dependency on `fonts.googleapis.com` (build fails offline) | Low/Medium (robustness) | ✅ **Fixed** — 30 self-hosted woff2 subsets with proper `unicode-range`; OG images read fonts from disk; build is now hermetic w.r.t. fonts |
| A7 | No `/privacy` page — Google Play "Data safety" requires a reachable privacy policy URL | High (store) | ✅ **Fixed** — `/privacy` added (accurate, data-verified statements) + footer link |
| A8 | Missing release signing / keystore management | High (store) | ⏳ **Pending user** — pipeline prepared (env/CI-secrets based); no keystore is committed or invented |
| A9 | `X-Frame-Options: DENY` + `frame-ancestors 'none'`, HSTS, `nosniff`, Referrer-Policy, Permissions-Policy — all present and correct | — | ✅ Preserved (unchanged) |
| A10 | CSP `script-src 'unsafe-inline'` (required by JSON-LD + Next hydration) | Low (documented) | Kept — eliminating it needs nonce middleware; risk assessed low, see SECURITY_REPORT.md |
| A11 | `/api/progress/sync` accepts unauthenticated writes (anonymous by design) with no rate limit | Medium | ⏳ **Report only** — needs Vercel WAF / rate-limit rule or bot protection; cannot be fixed safely in-repo |
| A12 | `bookmarks` table exists but has no writer — dead schema | Info | Kept (documented); not removed to avoid destructive DB change |
| A13 | `.lighthouserc.json` present but Lighthouse CI not wired into workflows | Info | See PERFORMANCE_REPORT.md |
| A14 | Android app did not exist | — | ✅ **Implemented** — Capacitor 8, native splash/statusbar/back/share/offline/deep links |

## 6. What is NOT in the repository (verified)

- No hardcoded secrets/keys/passwords anywhere in tracked files (pattern scan performed).
- No payment, upload, OAuth, email, or analytics SDKs.
- No tracking beyond the anonymous UUID described above.
- `.env*` fully git-ignored; `android/.gitignore` ignores keystores via new root rule (`*.keystore`, `*.jks`).

## 7. Rollback plan

1. `git revert` commits on this branch — web behavior reverts cleanly (fonts are additive; no data migrations).
2. Android: delete `android/`, `offline-shell/`, `capacitor.config.ts` and the `@capacitor/*` deps — the website is untouched (Capacitor reads, never writes, `src/`).
3. Vercel: promote previous deployment (instant rollback) — no infrastructure changes were made by this branch.
4. Database: **no schema changes** in this branch; nothing to roll back in Postgres.
