# PostGameClarity

[![CI](https://github.com/Bilalm354/post-game-clarity/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Bilalm354/post-game-clarity/actions/workflows/ci.yml)

**▶ Live: [post-game-clarity-alpha.vercel.app](https://post-game-clarity-alpha.vercel.app)** (tap **Load Sample Football Data** to try it without a watch)

A mobile-first dashboard for amateur footballers. It turns the Garmin data from your 5-a-side, 8-a-side or 11-a-side matches into clear numbers: how far and how hard you ran, your sprints, your heart-rate zones, a GPS heat map of where you played on the pitch, and whether your training load is rising too fast. Your matches stay in your own browser: no account, no database.

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Dexie (IndexedDB) · Recharts · fit-file-parser · Vitest · Vercel

## What it does

- **Automatic Garmin sync.** Click **Connect Garmin** and paste a free, read-only Garmin Connect Personal API key once. The app pulls your football `.fit` activities from the last 90 days, then only new ones on later visits.
- **Manual upload.** Drag and drop (or tap to pick) Garmin `.fit` files or `.csv` exports.
- **Match detail** (`/matches/[id]`): distance, high-intensity running, sprint bursts, work rate, heart-rate zones, and a pitch canvas with an XY trace or heat map. Indoor matches without GPS show a clear notice instead of an empty pitch.
- **Trends.** Weekly volume and intensity, work rate against average heart rate, filters by match format, and a latest-match summary.
- **Training load.** 7-day acute vs 28-day chronic workload ratio (ACWR), shown as Low, Sweet Spot, Spike or High Risk.
- **Post-match check-in.** Effort (RPE 1–10), leg freshness (1–5) and notes.
- **AI Coach brief.** One tap builds a compact summary of your last four weeks (deltas, per-format averages, check-ins, ACWR) and copies it as a prompt for ChatGPT, Claude or Gemini. No API key and no cost: the work is in choosing and shaping the data so a general model gives useful advice.
- **Backups.** Export, restore or clear everything as JSON.

## How it works

```
 Garmin Connect Personal API ──► /api/garmin/* (Next.js route handlers)
   key kept in an AES-256-GCM        │  fetch new football activities, unzip .fit
   encrypted HttpOnly cookie          ▼
 manual .fit / .csv upload ──► lib/parsers ──► lib/metrics ──► MatchRecord
                                                   │
                     lib/dedup (start minute + duration + Garmin activity id)
                                                   ▼
                                  IndexedDB in the browser (Dexie)
                                                   │
               lib/insights, lib/acwr, lib/aiPrompt ──► dashboard, charts, AI brief
```

**Local-first.** Match data never leaves the device, except when the server fetches it from Garmin for you. There is no user database to secure or pay for.

**Deterministic deduplication.** A match is identified by its UTC start time (to the minute), its duration and its Garmin activity id, so syncing and re-uploading never create duplicates or overwrite your check-ins and format overrides.

**Sports-science defaults in pure, tested functions.**
- Max HR 190 bpm (raised to the highest HR seen) and resting HR 55 bpm.
- High-intensity running above 15 km/h; a sprint is above 18 km/h for at least 2 s; GPS spikes above 38 km/h are ignored.
- Banister TRIMP for training load, with a fallback when heart rate is missing.
- ACWR bands: Low < 0.8, Sweet Spot 0.8–1.3, Spike > 1.3, High Risk > 1.5.

**Tests.** Vitest covers the parsers, metrics, ACWR, insights, deduplication, the Garmin client and the AI prompt builder (`src/lib/__tests__`). A Playwright test (`e2e/`) loads the sample data and opens a match on a phone-sized screen. GitHub Actions runs lint, typecheck, unit tests, build and the phone test on every PR and on `main`.

## Garmin sync setup

1. In Garmin Connect on the web, create a free read-only **Personal API key** (up to one year expiry): <https://connect.garmin.com/app/settings/personalApiToken>.
2. Deploy to Vercel and set `APP_SESSION_SECRET` to a long random string (`openssl rand -base64 32`). It encrypts the Garmin cookie, and Connect Garmin refuses to run in production without it.
3. Open the app, click **Connect Garmin** and paste the key. It is kept only in an encrypted HttpOnly cookie on that device.
   - Optional: set `GARMIN_PERSONAL_API_KEY` on the server as a default key for every visitor (for a private deployment only).

## Develop

```bash
npm install
npm run dev    # http://localhost:3000
npm test       # Vitest unit tests
npm run lint
npm run typecheck
npm run build
npm run test:e2e  # Playwright phone test, needs a build and `npx playwright install chromium`
```

## Project layout

```
src/app/           pages (dashboard, /matches/[id]) and /api/garmin/* route handlers
src/components/    dashboard, match detail, charts, pitch canvas, modals
src/lib/           parsers, metrics, acwr, insights, dedup, aiPrompt, garmin client, Dexie db
src/lib/__tests__  Vitest unit tests
e2e/               Playwright phone test
```
