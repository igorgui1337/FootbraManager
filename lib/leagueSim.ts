// Simulação das OUTRAS partidas da liga (as que não envolvem o time do usuário).
// Roda o mesmo motor ao vivo (lib/liveMatch/engine.ts) de forma headless:
// monta escalação automática de cada time, joga os 90 minutos tick-a-tick e
// grava o placar. Sem isso, só o jogo do usuário conta e a tabela fica furada.

import prisma from './prisma';
import { createTeam, createMatchState, stepMinute, collectPlayerStatLines, type SimTeam } from './liveMatch/engine';
import { autoLineup, type RawPlayer } from './lineup';
import { persistMatchPlayerStats } from './matchStats';
import { type Rng, DEFAULT_RNG } from './rng';

export type SimulatedResult = {
  matchId: number; round: number;
  homeId: number; awayId: number;
  homeName: string; awayName: string;
  homeScore: number; awayScore: number;
};

// Joga uma partida headless e devolve o placar final + os times simulados
// (para extrair gols/assistências por jogador).
function playHeadless(
  home: { id: number; name: string; logo: string | null; players: RawPlayer[] },
  away: { id: number; name: string; logo: string | null; players: RawPlayer[] },
  rng: Rng,
): { homeScore: number; awayScore: number; home: SimTeam; away: SimTeam } {
  const homeTeam = createTeam(home.id, home.name, home.logo, 'home', '#3b82f6', autoLineup(home.players));
  const awayTeam = createTeam(away.id, away.name, away.logo, 'away', '#ef4444', autoLineup(away.players));
  const state = createMatchState(homeTeam, awayTeam, rng);

  let guard = 0;
  while (state.phase !== 'FULLTIME' && guard < 200) {
    stepMinute(state);
    guard++;
  }
  return { homeScore: state.home.stats.goals, awayScore: state.away.stats.goals, home: state.home, away: state.away };
}

// Simula todas as partidas pendentes até a rodada `uptoRound`, exceto as do
// próprio usuário (que ele joga manualmente). Idempotente: só pega played=false.
// Faz catch-up de rodadas anteriores não simuladas (ex.: rodada com bye do user).
export async function simulateLeagueMatches(
  saveGameId: string,
  uptoRound: number,
  userTeamId: number,
  rng: Rng = DEFAULT_RNG,
): Promise<SimulatedResult[]> {
  const pending = await prisma.match.findMany({
    where: {
      saveGameId,
      played: false,
      round: { lte: uptoRound },
      NOT: { OR: [{ homeTeamId: userTeamId }, { awayTeamId: userTeamId }] },
    },
    orderBy: { round: 'asc' },
    include: {
      homeTeam: { select: { id: true, name: true, logo: true } },
      awayTeam: { select: { id: true, name: true, logo: true } },
    },
  });
  if (pending.length === 0) return [];

  // Carrega os elencos de todos os times envolvidos numa query só.
  const teamIds = new Set<number>();
  for (const m of pending) { teamIds.add(m.homeTeamId); teamIds.add(m.awayTeamId); }

  const contracts = await prisma.playerContract.findMany({
    where: { teamId: { in: [...teamIds] } },
    include: { player: { include: { attributes: true } } },
  });
  const squadByTeam = new Map<number, RawPlayer[]>();
  for (const c of contracts) {
    if (!squadByTeam.has(c.teamId)) squadByTeam.set(c.teamId, []);
    squadByTeam.get(c.teamId)!.push(c.player as RawPlayer);
  }

  const results: SimulatedResult[] = [];
  const updates: Promise<unknown>[] = [];

  for (const m of pending) {
    const homeSquad = squadByTeam.get(m.homeTeamId) ?? [];
    const awaySquad = squadByTeam.get(m.awayTeamId) ?? [];

    // Time sem elenco (dado incompleto): placar neutro 0-0, mas marca como jogado.
    const sim = (homeSquad.length && awaySquad.length)
      ? playHeadless(
          { id: m.homeTeamId, name: m.homeTeam.name, logo: m.homeTeam.logo, players: homeSquad },
          { id: m.awayTeamId, name: m.awayTeam.name, logo: m.awayTeam.logo, players: awaySquad },
          rng,
        )
      : null;
    const homeScore = sim?.homeScore ?? 0;
    const awayScore = sim?.awayScore ?? 0;

    updates.push(prisma.match.update({
      where: { id: m.id },
      data: { homeScore, awayScore, played: true },
    }));

    // Gols/assistências dos jogadores desta partida (só quando de fato jogou).
    if (sim) {
      updates.push(persistMatchPlayerStats(m.id, collectPlayerStatLines(sim.home, sim.away)));
    }

    results.push({
      matchId: m.id, round: m.round,
      homeId: m.homeTeamId, awayId: m.awayTeamId,
      homeName: m.homeTeam.name, awayName: m.awayTeam.name,
      homeScore, awayScore,
    });
  }

  await Promise.all(updates);
  return results;
}
