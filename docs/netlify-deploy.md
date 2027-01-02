# Deploy Sifria on Netlify

Sifria uses Next.js App Router server rendering, route handlers, and PostgreSQL. Deploy it with Netlify's current Next.js integration (OpenNext), not as a static export. The repository's `netlify.toml` sets Node.js 22, npm 10.9.2, and `npm run build`.

## Connect the repository

1. In Netlify, import this GitHub repository and select `master` as the production branch.
2. Let Netlify detect the Next.js framework integration. Do not set a static publish directory or enable Next.js static export.
3. Add the environment variables below under the Netlify site's environment variable settings. `DATABASE_URL` must be available to the build because the app imports the database module during server rendering/build analysis.
4. Deploy. Verify the home page, `/library`, `/search`, a book/reader route, and `/api/health` after the database schema has been provisioned.

## Netlify environment variables

- `DATABASE_URL` — Neon PostgreSQL **pooled** connection string. Use Neon's pooled hostname (usually includes `-pooler`, port 6543); do not expose this value in source control or the Android app.
- `NEXT_PUBLIC_SITE_URL` — stable public HTTPS origin (for example, the Netlify site URL or a custom domain). This is used to generate canonical URLs, robots metadata, and sitemaps.
- `CRON_SECRET` — a long random value used to authorize the metadata-sync endpoint.

The same `CRON_SECRET` must be configured in GitHub Actions (below). Keep the value private and never commit it.

## Weekly catalog sync

`.github/workflows/catalog-sync.yml` calls `GET /api/cron/sync` every Monday at 03:00 UTC. GitHub scheduled workflows run from the repository's default branch; merge this workflow to that branch before expecting the schedule to run. To enable it, configure:

- GitHub repository **Settings → Secrets and variables → Actions → Secrets**: `CRON_SECRET`, matching the value in Netlify.
- GitHub repository **Settings → Secrets and variables → Actions → Variables**: `SITE_URL`, set to the production HTTPS origin without a trailing slash.

The workflow can also be started manually from the Actions tab. GitHub schedules are best-effort and may be delayed. If the old Vercel deployment remains active, disable its cron to avoid duplicate syncs; the retained `vercel.json` is only used by Vercel.

## Database initialization

From a trusted local environment with `DATABASE_URL` configured to the Neon pooled connection string, run `npm run db:push` to apply the Drizzle schema. If the catalog has not yet been populated, run `npm run sync:sefaria` locally once; its full readability verification is a long-running CLI task and is not part of the serverless deployment.

## Android client

The current uncommitted Capacitor configuration still points to the previous Vercel site URL. After the Netlify production URL is established, update `capacitor.config.ts` and `docs/android-app.md` to use that URL before building a new Android package.
