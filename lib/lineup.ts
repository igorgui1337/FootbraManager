// Montagem de escalação a partir de um elenco cru (Player + attributes).
// Compartilhado entre a página da partida do usuário e a simulação headless
// das outras partidas da liga (lib/leagueSim.ts).

import { positionZone, type SimPlayerInput } from './liveMatch/engine';

// Formação padrão 4-3-3 (coords da Prancheta Tática) para times sem escalação
// salva / IA. Papéis das 6 posições: laterais abertos, zagueiros no miolo,
// pontas nas beiradas.
export const DEFAULT_433: { x: number; y: number; role: string }[] = [
  { x: 50, y: 90, role: 'Goalkeeper' },
  { x: 18, y: 70, role: 'Fullback' }, { x: 40, y: 75, role: 'Defender' }, { x: 60, y: 75, role: 'Defender' }, { x: 82, y: 70, role: 'Fullback' },
  { x: 32, y: 45, role: 'Midfielder' }, { x: 50, y: 48, role: 'Midfielder' }, { x: 68, y: 45, role: 'Midfielder' },
  { x: 18, y: 22, role: 'Winger' }, { x: 50, y: 15, role: 'Attacker' }, { x: 82, y: 22, role: 'Winger' },
];

export type RawPlayer = {
  id: number; name: string; photo: string | null; position: string | null;
  attributes: {
    overall: number; morale: number; finishing: number; shortPass: number; longPass: number;
    dribbling: number; pace: number; agility: number; mentality: number; heading: number;
  } | null;
};

export function toInput(p: RawPlayer, starter: boolean, tacX?: number, tacY?: number): SimPlayerInput {
  const a = p.attributes;
  return {
    id: p.id,
    name: p.name,
    photo: p.photo,
    position: p.position || 'Midfielder',
    attrs: {
      overall: a?.overall ?? 50, morale: a?.morale ?? 70, finishing: a?.finishing ?? 50,
      shortPass: a?.shortPass ?? 50, longPass: a?.longPass ?? 50, dribbling: a?.dribbling ?? 50,
      pace: a?.pace ?? 50, agility: a?.agility ?? 50, mentality: a?.mentality ?? 50, heading: a?.heading ?? 50,
    },
    tacX, tacY, starter,
  };
}

// Auto-escala guiado pelos slots do 4-3-3: cada vaga recebe o melhor jogador
// livre com a posição exata do slot; senão da mesma zona; senão qualquer um.
export function autoLineup(players: RawPlayer[]): SimPlayerInput[] {
  const pool = players
    .filter(p => p.attributes)
    .sort((a, b) => (b.attributes!.overall) - (a.attributes!.overall));

  const starters: { player: RawPlayer; spot: { x: number; y: number } }[] = [];
  const used = new Set<number>();

  for (const spot of DEFAULT_433) {
    let pick = pool.find(p => !used.has(p.id) && p.position === spot.role);
    if (!pick) pick = pool.find(p => !used.has(p.id) && positionZone(p.position || 'Midfielder') === positionZone(spot.role));
    if (!pick) pick = pool.find(p => !used.has(p.id));
    if (pick) { used.add(pick.id); starters.push({ player: pick, spot: { x: spot.x, y: spot.y } }); }
  }

  const result: SimPlayerInput[] = starters.map(s => toInput(s.player, true, s.spot.x, s.spot.y));
  for (const p of players) {
    if (!used.has(p.id)) result.push(toInput(p, false));
  }
  return result;
}
