// ============================================================
// Estádio, bilheteria e torcida
// Funções puras — usadas pelo pós-jogo (renda) e pela página
// de Finanças (preço do ingresso e ampliação do estádio).
// ============================================================

import { type Rng, DEFAULT_RNG } from './rng';

export type StadiumLevel = {
  level: number;
  capacity: number;
  name: string;
  upgradeCost: number | null; // custo para chegar ao PRÓXIMO nível (null = máximo)
};

export const STADIUM_LEVELS: StadiumLevel[] = [
  { level: 1, capacity: 18000, name: 'Estádio Municipal', upgradeCost: 15_000_000 },
  { level: 2, capacity: 26000, name: 'Arena Regional', upgradeCost: 30_000_000 },
  { level: 3, capacity: 36000, name: 'Arena Nacional', upgradeCost: 55_000_000 },
  { level: 4, capacity: 48000, name: 'Grande Arena', upgradeCost: 90_000_000 },
  { level: 5, capacity: 62000, name: 'Templo do Futebol', upgradeCost: null },
];

export function stadiumInfo(level: number): StadiumLevel {
  return STADIUM_LEVELS[Math.min(Math.max(level, 1), STADIUM_LEVELS.length) - 1];
}

export const TICKET_MIN = 5;
export const TICKET_MAX = 80;

// Público do jogo: função do humor da torcida, do preço do ingresso e do acaso.
// Ingresso barato lota o estádio; caro esvazia (e o humor amplifica tudo).
export function computeAttendance(
  capacity: number,
  ticketPrice: number,
  fanMood: number,
  rng: Rng = DEFAULT_RNG
): { attendance: number; income: number } {
  const moodFactor = 0.30 + fanMood / 160;                       // 30..100 => 0.49..0.925
  const priceFactor = Math.min(1.1, Math.max(0.25, 1.25 - ticketPrice / 55));
  const variance = 0.92 + rng.next() * 0.16;
  const attendance = Math.min(capacity, Math.round(capacity * moodFactor * priceFactor * variance));
  return { attendance, income: Math.round(attendance * ticketPrice) };
}

// Humor da torcida após um resultado
export function fanMoodDelta(result: 'WIN' | 'DRAW' | 'LOSS'): number {
  return result === 'WIN' ? 4 : result === 'DRAW' ? 1 : -5;
}

export function clampFanMood(v: number): number {
  return Math.max(5, Math.min(100, Math.round(v)));
}

export function fanMoodLabel(v: number): { text: string; emoji: string; color: string } {
  if (v >= 85) return { text: 'Em êxtase', emoji: '🔥', color: '#4ade80' };
  if (v >= 70) return { text: 'Empolgada', emoji: '😄', color: '#a3e635' };
  if (v >= 50) return { text: 'Neutra', emoji: '😐', color: '#facc15' };
  if (v >= 30) return { text: 'Impaciente', emoji: '😤', color: '#fb923c' };
  return { text: 'Revoltada', emoji: '😡', color: '#ef4444' };
}
