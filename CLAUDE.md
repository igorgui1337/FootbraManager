# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Footbra Manager is a web-based football (soccer) management sim (in the spirit of Football Manager / Brasfoot). The user plays a coach ("Mister") who takes command of an entire club (`userTeamId`), managing tactics, finances, transfers, and the season calendar. UI copy and code comments are in **Brazilian Portuguese** — match that language when editing user-facing strings.

See `FOOTBRA_PROJECT.md` (architecture + roadmap) and `CHANGELOG.md` (development history) for game-design context.

## Commands

```bash
npm run dev      # Next.js dev server (App Router)
npm run build    # production build
npm run start    # serve production build
npm run seed     # tsx scripts/seed-database.ts — populate SQLite from API-Sports
npx prisma migrate dev     # apply schema changes / create migration
npx prisma generate        # regenerate Prisma client after schema edits
npx prisma studio          # inspect the DB
npx tsx scripts/check_db.ts   # ad-hoc DB inspection
```

There is no test suite or configured lint script (ESLint is installed; run `npx eslint .` if needed).

## Environment

`.env` requires:
- `DATABASE_URL` — SQLite connection (points at `dev.db`).
- `API_SPORTS_KEY` — key for `v3.football.api-sports.io`, used **only** by the seed script to import real leagues/teams/players. The running app does not call the API.

## Stack & Architecture

- **Next.js 16 (App Router) + React 19**, TypeScript, SQLite via **Prisma 5**.
- Styling is inline "glassmorphism" / dark-mode styles and `app/globals.css` — no CSS framework.
- The database is the single source of truth for game state (auto-save via Prisma writes on every action).

### Data model (`prisma/schema.prisma`)
`League → Team → PlayerContract → Player → PlayerAttributes`. A `Team` has one optional `Manager` (the user's coach). A career is a `SaveGame` (has `userTeamId`, and a `gameDate` that the player advances). `Match` rows belong to a SaveGame and drive both the calendar and the standings table. `Transaction` (INCOME/EXPENSE) records finances; `News` is the inbox (types: INJURY, TRAINING, BOARD, DRAMA). Multiple concurrent SaveGames are supported. Note: `Team.id` and `Player.id` use API-Sports IDs (not autoincrement).

### Routing
- Top-level flows: `app/page.tsx` (start), `new-game`, `load-game`, `create-manager`, `settings`.
- The main game lives under `app/team/[id]/` with sub-routes: `tactics`, `calendar` (and `calendar/play/[matchId]`), `standings`, `market`, `finances`, `news`, `save`, `player/[playerId]`. `layout.tsx` renders the persistent sidebar.

### Server logic
- **Server Actions** (`'use server'`) hold all mutations, colocated as `actions.ts` next to their route (e.g. `market/actions.ts` validates budget and executes a Prisma transaction on purchase). Client UI components (`*UI.tsx`, `TacticsBoard.tsx`) call these actions. After a mutation, call `revalidatePath` to refresh server components.
- `lib/prisma.ts` — the shared PrismaClient singleton; **always import this**, don't instantiate `new PrismaClient()` in app code (the seed script is the exception).
- `lib/matchEngine.ts` — pure `simulateMatch(homeOvr, awayOvr, ...)`; team strength is the average OVR of the starting XI plus RNG. Returns score + timed events (goals/cards) for the live ticker.
- `lib/calendarGenerator.ts` — `createSaveAndCalendar(userTeamId)`; builds a round-robin (home/away) schedule (circle method) at career start, one round per week.
- `lib/eventGenerator.ts` — `generateRandomNews(teamId, isDaily)`; random inbox events (injuries reduce a player's `overall`, etc.).
- `app/team/[id]/timeActions.ts` — `advanceTime()`; steps `SaveGame.gameDate` day-by-day (max 7), stopping on a match day or a generated news event.

### Tactics / OVR
Players have 8 attributes (not just an overall). Effective OVR is computed **dynamically per position** — playing a player out of position applies a large penalty, which is what makes the drag-and-drop lineup meaningful. Preserve this when touching lineup or match-strength code.
