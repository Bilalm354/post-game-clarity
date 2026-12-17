# PostGameClarity v2 Roadmap

A focused 3-PR overhaul to turn PostGameClarity from a static Garmin skin into a portfolio-grade, football-specific performance & recovery tool.

## Core Principles
- **Portfolio showcase first, real personal utility second:** A first-time visitor or recruiter should see concrete football-specific insights within seconds, while Bilal gets genuine post-match utility that Garmin Connect does not surface.
- **Deterministic coaching at \$0:** Actionable "what to change next game" insights are produced by pure, unit-tested sports-science logic (always available, never rate-limited), complemented by the existing copy-paste AI Coach brief.
- **Protect local data:** The deterministic deduplication key (`UTC start minute + duration + Garmin activity id`) and user check-in/format overrides are never broken or overwritten.

---

## PR 1 — Match Pacing, Fade & Half-by-Half Pitch Analysis (`feat/match-pacing-and-fade`)
Unlocks the 1Hz `.fit` telemetry that was previously discarded after parsing:
- **5-minute pacing timeline (`src/lib/pacing.ts`):** Compact `pacing` profile on `MatchRecord` capturing 5-min work rate (m/min), fast running (>15 km/h), sprint bursts, and avg HR.
- **1st Half vs 2nd Half splits & Fade Detection:** Work rate delta %, cardiac drift (bpm), aerobic efficiency change, Peak 5-Min Spell ("worst-case scenario" demand), and sustained fade point detection (`≥15%` drop below 1st-half baseline).
- **Half-by-Half `PitchCanvas`:** Half-tagged GPS points (`half: 1 | 2`) with a `Full` / `1st Half` / `2nd Half` toggle inside a fixed full-match PCA pitch frame so halftime end-switches don't smear heatmaps.
- **Non-destructive Garmin refresh:** One-click pacing backfill for previously synced Garmin matches without overwriting check-ins or format overrides.

## PR 2 — Personal Benchmarks, Quick Match Diary & Deterministic Coaching
Answers *"Was that a good shift for me?"* and *"What should I change next game?"*:
- **Personal Benchmarks (`src/lib/benchmarks.ts`):** Same-format rolling average deltas (`+11% work rate`, `PB Top Speed`, rank in format) on the latest match spotlight and match detail page.
- **1-Tap Match Diary:** Extend `MatchCheckIn` with W/D/L + score, goals/assists steppers, position (`DEF` / `MID` / `WING` / `FWD` / `Mixed`), and pitch surface (`3G` / `Grass` / `Indoor`).
- **Deterministic Coaching Engine (`src/lib/coaching.ts`):** Pure, unit-tested rules emitting 2–3 concrete "Next Game Focus" callouts per match and across recent weeks.

## PR 3 — All-Sport Weekly Load & Demo-First Portfolio Polish
Fixes football-blind ACWR for players mixing 1–2×/wk football with runs and gym sessions, and removes empty-state friction for visitors:
- **Zero-extra-API cross-training load:** Retain lightweight summary metadata for non-football Garmin activities (runs, strength, cycling, etc.) returned by the same `listGarminActivities` call—no extra `.fit` downloads—so ACWR and pre-game fatigue context reflect total weekly workload.
- **Demo-first landing:** Auto-load upgraded sample matches (and matching cross-training sessions) on first visit with a non-intrusive demo banner and persistent opt-out when cleared.
- **Docs refresh:** Update `README.md` and `AGENTS.md` to highlight v2 football-specific telemetry capabilities.
