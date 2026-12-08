# PostGameClarity

Mobile-first dark-mode football telemetry & workload dashboard built for zero-config Garmin `.fit` and `.csv` match exports. Everything runs locally in your browser via IndexedDB (Dexie) with 1-tap JSON backup/restore and AI Coach prompt export.

## Features

- **Zero-Config Ingestion**: Drag-and-drop or mobile-tap upload for Garmin `.fit` binary files and `.csv` exports (both Garmin Connect activity summaries and per-record telemetry streams), plus a **Load Sample Football Data** dataset (8 matches across 4 weeks: 4 Tuesday 5-a-side & 4 Thursday 8-a-side — 7 outdoor GPS + 1 indoor no-GPS).
- **Deterministic Deduplication**: Matches are hashed by UTC start time (minute resolution) + duration so re-uploading the same `.fit` or `.csv` never duplicates.
- **Physiological Defaults**:
  - Baseline Max HR `190 bpm` (auto-lifts to observed peak HR if higher) & Resting HR `55 bpm`
  - High-Intensity running threshold `> 15 km/h`
  - Sprint burst detection `> 18 km/h` sustained `>= 2s` with `> 38 km/h` GPS spike filtering
  - Banister TRIMP (`HR × Duration`, with safe fallback when HR is missing)
  - 7-day Acute vs 28-day Chronic Workload Ratio (`ACWR`: Low `< 0.8`, Sweet Spot `0.8–1.3`, Spike `> 1.3`, High Risk `> 1.5`)
- **Analytics & Visualizations**:
  - 4-card Overview KPI strip & format filter pills (`All`, `5-a-side`, `8-a-side`, `11-a-side`)
  - Weekly Volume & Intensity stacked bars (steady vs `> 15 km/h`)
  - 100% Heart Rate Zone Distribution (`Z1–Z5`) per match
  - Work Rate (`m/min` vs `Avg HR`) scatter plot filterable by format
- **Match Detail (`/matches/[id]`)**:
  - High-DPI Relative Pitch Canvas with percentile normalization and `XY Trace` / `Heat` toggle (auto-hidden with an Indoor / No-GPS notice when GPS is absent)
  - HR zone and speed-zone split bars
  - Editable post-match check-in persisted to IndexedDB: `RPE (1–10)`, `Leg Freshness (1–5)`, and `Notes`
- **1-Tap AI Coach & Backups**:
  - AI Coach brief modal exporting the last 4 weeks of deltas, format averages, RPE/leg freshness, and lean JSON (omitting `gpsTrack`) with clipboard copy
  - 1-tap JSON Backup Export, Restore, and Clear All (with confirmation)

## Local Development

```bash
npm install
npm run dev
```

## Verification

```bash
npm test       # Vitest unit tests (dedup, TRIMP fallback, sprint detection, ACWR, FIT/CSV, AI prompt)
npm run lint   # ESLint
npm run build  # Production Next.js build
```

## Deploy on Vercel

Import the repository directly into Vercel — zero environment variables or backend setup required.
