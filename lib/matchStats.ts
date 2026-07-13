// Persistência das estatísticas por jogador de uma partida (gols/assistências).
// A coleta é pura (lib/liveMatch/engine.ts `collectPlayerStatLines`); aqui só
// gravamos. Idempotente por partida: regrava do zero se a partida for reprocessada.

import prisma from './prisma';
import type { PlayerStatLine } from './liveMatch/engine';

export async function persistMatchPlayerStats(matchId: number, lines: PlayerStatLine[]) {
  if (!lines.length) return;
  await prisma.matchPlayerStat.deleteMany({ where: { matchId } });
  await prisma.matchPlayerStat.createMany({
    data: lines.map(l => ({
      matchId,
      playerId: l.playerId,
      teamId: l.teamId,
      goals: l.goals,
      assists: l.assists,
    })),
  });
}
