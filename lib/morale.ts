// Utilitários do sistema de moral (0-100, neutro = 70).

export const MORALE_NEUTRAL = 70;

export function clampMorale(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

// Modificador de OVR em partida: moral 100 => +3, moral 70 => 0, moral 0 => -4 (aprox.)
export function moraleOvrModifier(morale: number): number {
  if (morale >= 90) return 3;
  if (morale >= 80) return 2;
  if (morale >= 75) return 1;
  if (morale >= 55) return 0;
  if (morale >= 40) return -1;
  if (morale >= 25) return -2;
  if (morale >= 10) return -3;
  return -4;
}

export function moraleLabel(morale: number): { text: string; emoji: string; color: string } {
  if (morale >= 90) return { text: 'Radiante', emoji: '🔥', color: '#4ade80' };
  if (morale >= 75) return { text: 'Motivado', emoji: '😄', color: '#86efac' };
  if (morale >= 55) return { text: 'Estável', emoji: '🙂', color: '#facc15' };
  if (morale >= 40) return { text: 'Insatisfeito', emoji: '😕', color: '#fb923c' };
  if (morale >= 25) return { text: 'Abatido', emoji: '😞', color: '#f87171' };
  return { text: 'Revoltado', emoji: '😡', color: '#ef4444' };
}
