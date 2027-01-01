/**
 * True when this build targets a static host (`STATIC_EXPORT=1`, see
 * next.config.ts) instead of the Node server on Vercel.
 *
 * Evaluated at build time, so it can gate the per-route segment config that
 * only matters for `output: "export"` — e.g. `generateStaticParams` on the
 * per-chapter OG image, which must exist for an export but would otherwise
 * prerender 382 PNGs into every Vercel build.
 */
export const STATIC_EXPORT = process.env.STATIC_EXPORT === "1";

/**
 * Sub-path the site is served from, e.g. `/israeli-inspired-3d-book-website`
 * on a GitHub Pages project site. Empty on Vercel and Cloudflare Pages, which
 * serve from the domain root.
 *
 * `next/link`, `next/image` and Next's own assets are prefixed automatically
 * once `basePath` is set in next.config.ts; this constant is for the few places
 * that are raw HTML (form `action`, web manifest) or constructed by hand.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefix a root-relative path with BASE_PATH (no-op when BASE_PATH is empty). */
export function withBasePath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/")) return path;
  return `${BASE_PATH}${path === "/" ? "" : path}`;
}
