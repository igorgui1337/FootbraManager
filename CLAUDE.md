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
npm run import:soccerwiki  # tsx scripts/import-soccerwiki.ts — import CSVs scraped from SoccerWiki
npm run seed               # tsx scripts/seed-database.ts — populate SQLite from API-Sports (alternate path)
npx prisma migrate dev     # apply schema changes / create migration
npx prisma generate        # regenerate Prisma client after schema edits
npx prisma studio          # inspect the DB
npx tsx scripts/check_db.ts   # ad-hoc DB inspection
```

Node 18.18+ required. There is no test suite or configured lint script (ESLint is installed; run `npx eslint .` if needed).

`prisma/dev.db` is **committed to the repo already populated with leagues/teams/players** — the app is playable straight after `npm install && npx prisma generate`. Don't re-run the importer unless you specifically want to refresh the source data.

## Environment

`.env` requires:
- `DATABASE_URL` — SQLite connection (points at `dev.db`).
- `API_SPORTS_KEY` — key for `v3.football.api-sports.io`, used **only** by `npm run seed`. The SoccerWiki importer and the running app do not call any API.

## Data import (two paths)

There are two ways to populate the DB. The shipped `prisma/dev.db` was built with path (A):

- **(A) SoccerWiki scrape → CSV → import** (current). `python scripts/scrape_soccerwiki.py` writes `sheets/ligas.csv`, `sheets/clubes.csv`, `sheets/jogadores.csv`; then `npm run import:soccerwiki` loads them. **Destructive** — the importer deletes every `League`/`Team`/`Player` row *and all game state* (`SaveGame`, `Match`, `News`, ...) before inserting. Back up `dev.db` first if any career matters. SoccerWiki doesn't expose the 8 technical attributes, so they're **derived** from overall + position at import time (`scripts/generateAttributes.ts` can also backfill existing players).
- **(B) API-Sports seed** (`npm run seed`). Alternate path. Edit `TOP_LEAGUES_IDS` / `SEASON` in `scripts/seed-database.ts`; consumes API quota.

## Stack & Architecture

- **Next.js 16 (App Router) + React 19**, TypeScript, SQLite via **Prisma 5**.
- Styling is inline "glassmorphism" / dark-mode styles and `app/globals.css` — no CSS framework.
- The database is the single source of truth for game state (auto-save via Prisma writes on every action).

### Data model (`prisma/schema.prisma`)
`League → Team → PlayerContract → Player → PlayerAttributes`. A `Team` has one optional `Manager` (the user's coach). A career is a `SaveGame` (has `userTeamId`, and a `gameDate` that the player advances). `Match` rows belong to a SaveGame and drive both the calendar and the standings table. `Transaction` (INCOME/EXPENSE) records finances. Multiple concurrent SaveGames are supported. Note: `Team.id` and `Player.id` use API-Sports IDs (not autoincrement).

Other models:
- `PlayerAttributes` — the 8 technical attributes + `overall`, plus `morale` (0-100, neutral 70).
- `TeamTactics` — the user team's persisted lineup: `formation` + `lineupJson` (`[{playerId, x, y}]`, positions in % of the tactical board). Read by both the tactics board and the live match.
- `TransferOffer` — a transfer negotiation with a `status` state machine: `PENDING_CLUB → COUNTER_OFFER / CLUB_ACCEPTED / CLUB_REJECTED → PLAYER_REJECTED / COMPLETED / WITHDRAWN`.
- `News` — the inbox. Types: INJURY, TRAINING, BOARD, DRAMA, TRANSFER, DECISION, EVOLUTION. Decision events set `requiresDecision` and carry `eventKey`, `optionsJson`, `decisionTaken`, `resolutionText`.
- `MatchPlayerStat` — per-player `goals`/`assists` for a `Match` (one row per player who took the field). Child of `Match` with `onDelete: Cascade`, so it self-resets when `seasonEnd.ts` wipes the season's matches. Aggregated on read for the championship top-scorers / assists tables.

`SaveGame` also carries season/club-economy state: `season` (career year, incremented at season rollover), `stadiumLevel`/`stadiumCapacity`, `ticketPrice`, `fanMood`, `trainingFocus`.

### Routing
- Top-level flows: `app/page.tsx` (start), `new-game`, `load-game`, `create-manager`, `settings`.
- The main game lives under `app/team/[id]/` with sub-routes: `tactics`, `calendar` (and `calendar/play/[matchId]`), `standings`, `market`, `finances`, `news`, `save`, `player/[playerId]`. `layout.tsx` renders the persistent sidebar. `market` drives the two-stage transfer flow; `tactics` is the drag-and-drop board (`TacticsBoard.tsx`); `standings` is a client tab view (`StandingsTabs.tsx`) with Tabela / Artilharia / Assistências. Shared components live in `app/components/` (`TacticsBoard`, `ContractNegotiation`, `Toast`).

### Server logic
- **Server Actions** (`'use server'`) hold all mutations, colocated as `actions.ts` next to their route (e.g. `market/actions.ts` validates budget and executes a Prisma transaction on purchase). Client UI components (`*UI.tsx`, `TacticsBoard.tsx`) call these actions. After a mutation, call `revalidatePath` to refresh server components.
- `lib/prisma.ts` — the shared PrismaClient singleton; **always import this**, don't instantiate `new PrismaClient()` in app code (the seed script is the exception).
- `lib/liveMatch/engine.ts` — the **live match engine**: pure TS, tick-per-minute sim (`createTeam` / `createMatchState` / `stepMinute`). Computes effective OVR via `dynamicOvr` + `moraleOvrModifier`, and models shouts (`applyShout`), substitutions, stamina, cards, and injuries. Reads the user's saved `TeamTactics` positions (wired in `calendar/play/[matchId]/page.tsx` → `LiveMatch.tsx`). `lib/liveMatch/talks.ts` — pre/half/full-time team talks that feed a post-match morale delta.
- `lib/leagueSim.ts` — `simulateLeagueMatches(saveGameId, uptoRound, userTeamId)`: runs the **other** (non-user) league matches through the live engine headless (`lib/lineup.ts` `autoLineup` builds each side), persisting scores. Called from `finishMatch`. `lib/matchStats.ts` — `persistMatchPlayerStats(matchId, lines)` saves the per-player goals/assists; the pure collector is `collectPlayerStatLines` in `liveMatch/engine.ts`, used by both the headless sim and the user's `LiveMatch` (via `finishMatch` extras).
- `lib/matchEngine.ts` — legacy quick-sim (`simulateMatch`, avg OVR + RNG). Largely unused; the live engine superseded it (only its types are still referenced).
- `lib/seasonEnd.ts` — `processSeasonEndIfOver(saveGameId, teamId)`: once every match is played, awards prize money by final position, ages/evolves the league, expires contracts, reveals youth, then wipes matches and generates the next season's calendar (`season++`). `lib/stadium.ts` — attendance/ticket income + fan-mood helpers used by `finishMatch`.
- `lib/playerDevelopment.ts` — `processPostMatch(teamId, result)`: applies post-match morale (starters swing more) and age/minutes-based attribute evolution/decline, writing `EVOLUTION` news. Called from `calendar/play/[matchId]/actions.ts` `finishMatch`.
- `lib/morale.ts` — morale constants/helpers: `MORALE_NEUTRAL`, `clampMorale`, `moraleOvrModifier`, `moraleLabel`.
- `lib/transferEngine.ts` — pure decision functions for the transfer flow: `getAskingPrice`, `decideClubResponse`, `getExpectedWage`, `decidePlayerContract`. `lib/transferResolver.ts` — `resolvePendingOffers` turns `PENDING_CLUB` offers into inbox news on time-advance.
- `lib/decisionEvents.ts` — catalog of RPG decision events (`decisionEvents`, `pickRandomEvent`) with weighted risk/reward effects.
- `lib/calendarGenerator.ts` — `createSaveAndCalendar(userTeamId)`; builds a round-robin (home/away) schedule (circle method) at career start, one round per week.
- `lib/eventGenerator.ts` — `generateRandomNews(teamId, isDaily)`; random inbox events (injuries reduce a player's `overall`, etc.), may return a `DECISION`.
- `app/team/[id]/timeActions.ts` — `advanceTime()`; steps `SaveGame.gameDate` day-by-day (max 7). **Blocks up front if a decision is pending.** Per day it resolves pending transfer offers and generates random news/decisions, stopping on a match day, a news event, or a decision. Also drifts squad morale back toward neutral.

### Tactics / OVR
Players have 8 attributes (not just an overall). Effective OVR is computed **dynamically per position** — playing a player out of position applies a large penalty, which is what makes the drag-and-drop lineup meaningful. The penalty lives in `dynamicOvr` (`lib/liveMatch/engine.ts`), mirrored in `TacticsBoard.tsx` — keep the two in sync. In a match, **effective OVR = `dynamicOvr(position)` + `moraleOvrModifier(morale)`**. Preserve this when touching lineup or match-strength code.
