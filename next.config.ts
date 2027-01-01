import type { NextConfig } from "next";

// Reasonable baseline hardening without a nonce-based CSP (which would require
// middleware to thread a per-request nonce into every inline script/style —
// out of scope for what this app actually needs). 'unsafe-inline' is required
// for the JSON-LD <script> tags in layout.tsx/sach/doc pages and Next's own
// inline hydration data; there is no user-controlled content reflected into
// those scripts, so the injection risk that CSP is meant to reduce here is low.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  // AudioCantillationBar's <audio> plays through /api/audio-cantillation/stream (same origin),
  // not raw.githubusercontent.com directly — that host serves every file with
  // `Content-Disposition: attachment`, which silently prevents browsers from ever playing it
  // as a media source regardless of CSP (verified live 2026-08-02). media-src falling back to
  // default-src 'self' is exactly right for the proxied same-origin src.
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export const SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy", value: CSP },
];

/**
 * `STATIC_EXPORT=1` builds the site as plain HTML/JS for a static host
 * (Cloudflare Pages / GitHub Pages) instead of the Node server on Vercel.
 *
 * What that changes:
 * - `output: "export"` — no server at runtime, every page is rendered at build time.
 * - `pageExtensions: ["tsx"]` — a static host has no functions, so every
 *   `route.ts` handler (the six under `src/app/api/`) is excluded from the
 *   route graph without deleting it: pages, layouts, metadata routes
 *   (sitemap/robots/manifest) and OG images are all `.tsx` in this repo.
 * - `headers()` cannot run without a server, so the identical security headers
 *   ship as `public/_headers` (Cloudflare Pages) — see scripts/gen-static-headers.ts.
 * - `trailingSlash` makes `/read/Genesis/1` resolve to `read/Genesis/1/index.html`
 *   on hosts that only serve files.
 *
 * Unset (the default), the config is exactly the Vercel one.
 */
const STATIC_EXPORT = process.env.STATIC_EXPORT === "1";

/**
 * `BUILD_STANDALONE=1` emits `.next/standalone` — the minimal server bundle used
 * by deploy/Dockerfile for self-hosting (Oracle Always Free, any VPS, home
 * server). Default (Vercel) build output is unchanged.
 */
const BUILD_STANDALONE = process.env.BUILD_STANDALONE === "1";

// ~400-800 pages prerender in parallel at build time and every one of them
// calls Sefaria; two workers (times src/lib/sefaria.ts's per-process in-flight
// cap) stays under Sefaria's rate limit. Three workers earned HTTP 429 and
// failed the whole build, on both the static export and the Vercel build.
const BUILD_WORKERS = 2;

// GitHub Pages serves a project site under /<repo>, so the static export has to
// be built with a basePath; Cloudflare Pages and Vercel serve from the root and
// leave this unset.
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = STATIC_EXPORT
  ? {
      experimental: { cpus: BUILD_WORKERS },
      output: "export",
      trailingSlash: true,
      ...(BASE_PATH ? { basePath: BASE_PATH } : {}),
      images: { unoptimized: true },
      pageExtensions: ["tsx"],
      // No `headers()`: static hosts serve files, not responses we control here.
    }
  : {
      ...(BUILD_STANDALONE ? { output: "standalone" as const } : {}),
      experimental: { cpus: BUILD_WORKERS },
      async headers() {
        return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
      },
    };

export default nextConfig;
