// Single source of truth for canonical URLs, robots/sitemap entries, and JSON-LD.
// Set NEXT_PUBLIC_SITE_URL to the stable production origin; Netlify's URL is a
// fallback for local previews and initial setup, while Vercel vars preserve
// compatibility during the hosting transition.
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");

  const netlifyUrl = process.env.URL;
  if (netlifyUrl) return netlifyUrl.replace(/\/+$/, "");

  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelUrl) return `https://${vercelUrl}`;

  return "http://localhost:3000";
}

export const SITE_URL = resolveSiteUrl();
