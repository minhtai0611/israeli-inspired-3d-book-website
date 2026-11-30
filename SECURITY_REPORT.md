# SECURITY REPORT — Sifria

**Date:** 2026-11-30 · **Method:** dependency audit (npm), manual review of all API routes,
headers, Android config, supply chain (Gradle/npm), secrets scan (git history + working tree).

---

## 1. Dependency vulnerabilities (fixed this branch)

| Advisory | Package | Severity | Fix |
|---|---|---|---|
| GHSA-h694-7cp9-m8p3 (cache leak across root params in nested `use cache`) | next | **Critical** | 16.3.1 → 16.4.6 |
| GHSA-rhh4-g77r-r9qj (cross-user cache disclosure, binary args) | next | High | ↑ |
| GHSA-f3mh-rxg3-f5g2 (HttpOnly cookie exposure, Edge runtime) | next | High | ↑ |
| GHSA-pc58-hwjq-p385 (cross-client response injection, self-hosted) | next | High | ↑ |
| GHSA-7qx7-33qx-rqx2 (SVG rejection bypass, image optimizer) | next | High | ↑ |
| GHSA-rgj7-g3m4-5g8c / GHSA-wq5f-xc86-pv6w (libheif, librsvg CVE-2026-96889) | sharp | High | override 0.35.3 → **0.35.6** |
| GHSA-68fv-2mgg-jv7q (indexed source-map offsets DoS) | source-map-js | High | override → **1.3.0** |
| GHSA-q2hr-2g5m-vwhr / GHSA-qhr7-859c-m2p7 / GHSA-6j4f-fj2g-mc7p | brace-expansion | High | `npm audit fix` |
| GHSA-2883-xcg3-v3hh (merge-key CPU limit) | js-yaml | High | `npm audit fix` |
| Moderates: esbuild (dev, GHSA-67mh-4wv8-2f99), minimatch, @vitest/mocker | dev chain | Moderate | accepted (dev-only, no prod impact) |

**Result: `npm audit --omit=dev` → 0 vulnerabilities.** CI enforces `--audit-level=high` on every run.

## 2. Web application surface (reviewed, unchanged where safe)

| Area | Assessment |
|---|---|
| **CSP** | `default-src 'self'`; `script-src 'self' 'unsafe-inline'` — required by JSON-LD + Next hydration; no user input is reflected into those scripts. `connect-src 'self'` correctly blocks exfiltration to third parties. Removing `'unsafe-inline'` via nonce middleware is a follow-up; assessed low risk, not silently "fixed". |
| **Headers** | HSTS (2y, includeSubDomains), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, Referrer-Policy `strict-origin-when-cross-origin`, restrictive Permissions-Policy (`camera=(), microphone=(), geolocation=()`). ✅ All present |
| **XSS** | React escapes by default; `GlossaryTooltip`/`GlossaryText` operate on build-time constants; `dangerouslySetInnerHTML` only for static JSON-LD (`JSON.stringify` of server objects) |
| **SSRF** | `/api/audio-cantillation/stream` enforces a literal `ALLOWED_PREFIX` (`raw.githubusercontent.com/rneiss/PocketTorah/master/data/audio/`) — good design, pre-existing; kept |
| **Cron auth** | `/api/cron/sync` requires `Authorization: Bearer $CRON_SECRET`, 401 otherwise ✅ |
| **Write endpoint** | `/api/progress/sync` — unauthenticated by design (anonymous retention). Payload strictly validated (UUID v4 clientId, string lengths, enum-free). **No rate limit** — a bot can inflate Postgres storage. Owner action: Vercel WAF rate-limit rule or bot-protection challenge (cannot be safely added in-repo without a shared secret/DB — flagged, not faked) |
| **DB injection** | Drizzle parameterised queries throughout ✅ |
| **Sefaria fetch** | 8s timeouts + bounded retries; errors mapped to 502/500 without internals leakage ✅ |
| **Cache poisoning** | `chapter_text_cache` only ever stores validated upstream payloads (Sefaria `{error}` bodies are rejected pre-cache) ✅ |

## 3. Android hardening (this branch)

| Control | Value |
|---|---|
| Cleartext traffic | **Denied** (`usesCleartextTraffic="false"` + `network_security_config.xml` `base-config cleartextTrafficPermitted="false"`) |
| `allowBackup` | **`false`** (reading UUID not extractable via `adb backup` on rooted devices) |
| Exported components | Only the `MAIN` launcher activity (`launchMode=singleTask`) + internal FileProvider (`exported=false`, `grantUriPermissions`, strict paths) |
| Deep links | `https` host allowlist via intent-filter; **router side allowlist** (`internalPathFor`) accepts only same-origin URLs or `sifria://` — arbitrary intents cannot navigate the WebView to attacker pages |
| JS bridge | No custom `@JavascriptInterface` classes; Capacitor bridge only; R8 keeps scoped |
| Permissions | `INTERNET`, `ACCESS_NETWORK_STATE` — no dangerous permissions |
| WebView file access | Default Capacitor hardening (no file:// access to app files; CSP on the loaded origin is `default-src 'self'`) |
| Keystores | **Never** in git (`*.keystore`, `*.jks` git-ignored); CI uses `RELEASE_KEYSTORE_BASE64` secret; unsigned release if absent (never debug-signed) |
| R8 + shrinkResources | Reduces attack surface and package size |

## 4. Secrets & supply chain

- Scanned tracked files for `SECRET|PASSWORD|TOKEN|PRIVATE KEY|AIza|sk_` — **no live credentials found**. `.env*` ignored; `android/keystore.properties` ignored.
- Gradle/AGP served from `google()`/`mavenCentral()` over TLS in CI; npm lockfile (`package-lock.json`) pinned + `engine-strict=true` (npm 10.x enforced — protects CI reproducibility).
- GitHub Actions: minimal `permissions` blocks (`contents: read` for builds; `contents: write` only in the gated release job), `cancel-in-progress` concurrency, no `pull_request_target` footguns, artifacts via `upload-artifact@v7`.
- Android signing keys: **owner-managed**. See BUILD_INSTRUCTIONS.md §Signing. Never requested from, or sent through, chat.

## 5. Findings requiring owner action (not fixable in-repo)

1. **`/api/progress/sync` abuse** — Vercel WAF rule or Turnstile/hCaptcha on the endpoint; or strip the endpoint if retention analytics are unwanted.
2. **Vercel deployment protection / WAF** — confirm WAF is enabled for the production domain; rotate `CRON_SECRET` if it was ever exposed in logs.
3. **Play App Signing** — enroll at first upload; Google holds the app-signing key, you keep the upload key (in a password manager + `RELEASE_KEYSTORE_BASE64` repo secret).
4. **App Links fingerprint** — after release signing, publish `public/.well-known/assetlinks.json` and switch intent-filter to `autoVerify="true"` (removes the app-chooser UX).
5. **CSP nonce migration** — when prioritized, replace `'unsafe-inline'` with per-request nonces.
6. **Dependency freshness** — keep Dependabot/Renovate on; `next`/`sharp` advisories arrive monthly.

## 6. Data classification (what the app actually touches)

Anonymous UUID · book titles · chapter refs · timestamps. **No PII, no credentials, no payment
data, no health/location/contacts.** This drives the Play Data Safety answers (see
GOOGLE_PLAY_CHECKLIST.md) and the claims in `/privacy` — which were written against this
inventory, not invented.
