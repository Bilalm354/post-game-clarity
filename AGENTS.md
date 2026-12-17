# AGENTS.md

**PostGameClarity**: a mobile-first, local-first football performance dashboard for amateur players. Syncs Garmin football matches (or `.fit`/`.csv` uploads) into distance, sprints, HR zones, a pitch heat map and training load. Match data lives in the browser (Dexie/IndexedDB); there is no user database. README.md is the user/recruiter-facing overview.

**Keep this file current.** When a change makes anything here wrong or incomplete, update it in the same commit. Plans and tickets go in `docs/`.

## Commands

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # Vitest (src/lib/__tests__)
npm run lint
npm run build
```

Run test, lint and build before every push.

## Layout

- `docs/`: roadmap and planning docs (including `docs/v2-roadmap.md`)
- `src/app/`: pages (dashboard, `/matches/[id]`) and `/api/garmin/*` route handlers (connect, sync, status, lock)
- `src/components/`: dashboard, match detail, charts, pitch canvas, modals
- `src/lib/`: parsers (`fit`, `csv`), metrics, pacing, benchmarks, coaching, acwr, insights, dedup, aiPrompt, backup, Dexie `db`, `garmin/` client
- `src/lib/__tests__/`: unit tests. New behaviour needs a test; a bug fix needs a test that fails without it.

## Rules

- Sports-science defaults (max/resting HR, sprint and HIR thresholds, pacing/fade thresholds, ACWR bands) live in `src/lib/constants.ts` and are used by the tested functions in `src/lib/metrics.ts`, `src/lib/pacing.ts`, and `src/lib/acwr.ts`. Run the tests after changing them.
- Dedup key is UTC start minute + duration + Garmin activity id. Do not change it without a migration: it protects user check-ins and overrides.
- Secrets: `APP_SESSION_SECRET` (required in production; encrypts the Garmin key cookie, AES-256-GCM) and optional `GARMIN_PERSONAL_API_KEY`. Never log, commit or echo values. Garmin keys stay in the encrypted HttpOnly cookie only.
- Keep personal match data, `.fit` files and exports out of git.

## Deploy

Vercel builds `main` to production at https://post-game-clarity-alpha.vercel.app; other branches get preview URLs. Squash-merge via PR once test, lint and build pass and the preview has been checked. End finished work with the preview or production link.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
