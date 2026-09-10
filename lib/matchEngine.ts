// NOTA: motor legado (superseded pelo lib/liveMatch/engine.ts). Não é chamado
// em produção — só os tipos são referenciados. Mantido com RNG injetado apenas
// para consistência do contrato (ver docs/MIGRATION_PARITY.md).

import { type Rng, DEFAULT_RNG } from './rng';

export type MatchResult = {
  homeScore: number;
  awayScore: number;
  events: MatchEvent[];
};

export type MatchEvent = {
  minute: number;
  type: 'GOAL' | 'YELLOW_CARD' | 'RED_CARD';
  teamId: number;
  player: string;
};

export function simulateMatch(homeOvr: number, awayOvr: number, homePlayers: any[], awayPlayers: any[], rng: Rng = DEFAULT_RNG): MatchResult {
  const ovrDiff = homeOvr - awayOvr;

  // Vantagem de jogar em casa
  let homeExpected = 1.5 + (ovrDiff * 0.15);
  let awayExpected = 1.1 - (ovrDiff * 0.15);

  if (homeExpected < 0.1) homeExpected = 0.1;
  if (awayExpected < 0.1) awayExpected = 0.1;

  // Geração de gols com leve aleatoriedade (sorte)
  const homeScore = Math.round(homeExpected + (rng.next() * 1.5) - 0.5);
  const awayScore = Math.round(awayExpected + (rng.next() * 1.5) - 0.5);

  const finalHome = Math.max(0, homeScore);
  const finalAway = Math.max(0, awayScore);

  const events: MatchEvent[] = [];

  const getScorer = (players: any[]) => {
    // Escolhe aleatoriamente, mas dá preferência pros 5 melhores (atacantes/meias)
    const topPlayers = [...players].sort((a, b) => b.attributes.overall - a.attributes.overall).slice(0, 5);
    return topPlayers[Math.floor(rng.next() * topPlayers.length)];
  };

  for (let i = 0; i < finalHome; i++) {
    const scorer = getScorer(homePlayers);
    events.push({ minute: Math.floor(rng.next() * 90) + 1, type: 'GOAL', teamId: homePlayers[0].contract.teamId, player: scorer.name });
  }
  for (let i = 0; i < finalAway; i++) {
    const scorer = getScorer(awayPlayers);
    events.push({ minute: Math.floor(rng.next() * 90) + 1, type: 'GOAL', teamId: awayPlayers[0].contract.teamId, player: scorer.name });
  }

  return {
    homeScore: finalHome,
    awayScore: finalAway,
    events: events.sort((a, b) => a.minute - b.minute)
  };
}
