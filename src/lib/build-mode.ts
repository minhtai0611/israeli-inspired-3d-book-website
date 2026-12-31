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
