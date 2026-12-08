# PostGameClarity

Mobile-first dark-mode football telemetry & workload dashboard built for zero-config Garmin `.fit` and `.csv` match data. Matches live locally in your browser via IndexedDB (Dexie), with zero-env-var automatic sync directly from Garmin Connect's official Personal API.

## Features

- **Direct Automatic Garmin Sync (v2)**: Connects directly to Garmin Connect's free official Personal API (`personal.connectapi.garmin.com`) right inside the app — click **Connect Garmin** and paste your Personal API key once (stored in an AES-256-GCM encrypted `HttpOnly` cookie on your browser/phone). Automatically pulls new football/soccer `.fit` matches on open (90-day initial backfill, incremental thereafter) while deduplicating against manual uploads.
- **Zero-Config Manual Upload**: Drag-and-drop or mobile-tap upload for Garmin `.fit` binary files and `.csv` exports (Garmin Connect activity summaries and per-record telemetry streams), plus **Load Sample Football Data** (8 matches across 4 weeks: 4 Tuesday 5-a-side & 4 Thursday 8-a-side — 7 outdoor GPS + 1 indoor no-GPS).
- **Deterministic Deduplication**: Matches are hashed by UTC start time (minute resolution) + duration (plus `garminActivityId`) so syncing or re-uploading never duplicates and preserves post-match check-ins and format overrides.
- **Physiological Defaults**:
  - Baseline Max HR `190 bpm` (auto-lifts to observed peak HR if higher) & Resting HR `55 bpm`
  - High-Intensity running threshold `> 15 km/h`
  - Sprint burst detection `> 18 km/h` sustained `>= 2s` with `> 38 km/h` GPS spike filtering
  - Banister TRIMP (`HR × Duration`, with safe fallback when HR is missing)
  - 7-day Acute vs 28-day Chronic Workload Ratio (`ACWR`: Low `< 0.8`, Sweet Spot `0.8–1.3`, Spike `> 1.3`, High Risk `> 1.5`)
- **Analytics & Match Detail (`/matches/[id]`)**:
  - Overview KPI strip & format filter pills (`All`, `5-a-side`, `8-a-side`, `11-a-side`)
  - Weekly Volume & Intensity stacked bars, 100% HR Zone Distribution (`Z1–Z5`), and Work Rate (`m/min` vs `Avg HR`) scatter plot
  - High-DPI Relative Pitch Canvas (`XY Trace` + `Heat` toggle, auto-hidden with an Indoor / No-GPS notice when GPS is absent)
  - Editable post-match check-in persisted to IndexedDB (`RPE 1–10`, `Leg Freshness 1–5`, `Notes`)
- **1-Tap AI Coach & Backups**:
  - AI Coach brief modal exporting the last 4 weeks of deltas, format averages, RPE/leg freshness, and lean JSON (omitting `gpsTrack`)
  - 1-tap JSON Backup Export, Restore, and Clear All (with confirmation)

## Automatic Garmin Sync Setup (Zero Env Vars Needed)

1. Sign in to Garmin Connect Web and generate a free read-only **Personal API Key** (pick up to 1-year expiry):
   https://connect.garmin.com/app/settings/personalApiToken
2. Deploy PostGameClarity to Vercel (no environment variables required) and open the app.
3. Click **Connect Garmin** in the header and paste your Garmin Personal API key once. It is encrypted into an `HttpOnly` cookie on that device, pulls your last 90 days of football `.fit` matches, and auto-syncs new matches on future visits.
   - *(Optional)* You can also set `GARMIN_PERSONAL_API_KEY` as a server environment variable if you want a server-wide default key.

## Local Development & Verification

```bash
npm install
npm run dev    # Start local dev server
npm test       # Vitest unit tests
npm run lint   # ESLint
npm run build  # Production Next.js build
```
