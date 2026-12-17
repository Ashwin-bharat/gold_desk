# BullionDesk

Next.js App Router, TypeScript, Tailwind 4, a locally maintained shadcn/ui Button using Radix Slot and CVA, Lightweight Charts 5 and Supabase PostgreSQL. For physical bullion only. Prices exclude retail premiums, taxes and making charges. No futures data is consumed.

## Local setup

Use Node 24 and npm. Run these commands from the extracted project.

```sh
npm ci
cp .env.example .env.local
npm test
npm run dev
```

Visit http://localhost:3000. DATA_MODE=demo generates deterministic synthetic AM and PM weekday observations in memory. The demo calendar omits weekends but does not model exchange holidays. The optional supabase/seed.sql contains separate marked database examples. Neither source enters live results. To check production locally, stop dev and run npm run build followed by npm start.

## Live setup

1. Obtain authorization for IBJA physical benchmark retrieval **and public display and CSV redistribution**. No feed credentials or market data are included. Configure an authorized vendor endpoint or your own licensed gateway implementing [API.md](API.md). Map vendor-specific fields there. Never point this at an MCX feed.
2. In Supabase SQL Editor run supabase/migrations/001_prices.sql once. RLS blocks anonymous access. Use a dedicated server database login with schema usage and SELECT, INSERT, UPDATE on public.bullion. Set DATABASE_URL to the Supabase pooler URI with encoded credentials, without SSL query parameters. TLS verification is on. Set DB_CA to the root certificate PEM if necessary (literal backslash-n supported).
3. Set DATA_MODE=live, FEED_URL, FEED_KEY and a random CRON_SECRET (openssl rand -hex 32) in .env.local or Vercel production secrets. Never use NEXT_PUBLIC_ for credentials. Empty history returns 503. Run the authenticated job once for initial history. With CRON_SECRET also exported in your shell run
```sh
curl --fail -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron
curl --fail http://localhost:3000/api/prices
```
4. Import the project into Vercel as Next.js using Node 24. Use a plan supporting subdaily cron (Pro or higher). Deploy with the production variables. Vercel sends the cron secret automatically. Schedule is UTC, every half hour 11:30–20:00 IST Monday–Friday. Confirm vendor publication times and quotas before enabling it. Monitor job responses, stale dates and missing sessions against the licensed holiday calendar. Run manually for special weekend sessions. Verify a sample of values against the authorized feed before public use.

## Operations and calculations

The collector retries transient or invalid batches up to three attempts. It requests a 14-day overlap from the latest observation for corrections and catch-up. Older gaps require a separate historical import using the same contract and upsert key. Each batch is one atomic insert. There is no imputation. Holidays and missing sessions leave gaps in the table and chart connects available points. A warning appears after 24 hours. The API serves full history, appropriate for two observations per business day. Client refreshes every five minutes.

1D starts at the preceding available close, then includes today's available sessions. Other windows start at the first observation on or after the calendar boundary and end at the latest observation. The displayed dates show actual coverage. Change is end minus start. Percentage change divides that difference by start and multiplies by 100. Compare indexes each metal independently to 0%. Stats weight observations equally. Sparklines show up to 46 observations. Calculator buys fractional units at the last available session on or before the chosen date and marks to the latest quote. CSV includes all sessions in selected units.

lib contains analytics, synthetic generation, database connection and tests. app contains the UI, charts and API routes. Tests run against embedded PostgreSQL via PGlite and do not touch production. TradingView attribution remains visible on the chart and in the footer.
