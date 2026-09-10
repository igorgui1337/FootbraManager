// Motor de negociação de transferências (estilo Football Manager).
// Etapa 1: proposta ao clube -> aceita / recusa / contraproposta (baseado no valor pedido)
// Etapa 2: contrato com o jogador -> salário + anos (recusa trava por 72h de jogo)

import { type Rng, DEFAULT_RNG } from './rng';

export const PLAYER_REJECTION_LOCK_HOURS = 72;

// Preço que o clube considera justo. "Boa fase" (moral alto) encarece o jogador.
export function getAskingPrice(baseValue: number, morale: number, age: number | null): number {
  let price = baseValue;

  // Boa fase: jogador radiante/motivado fica mais caro
  if (morale >= 90) price *= 1.35;
  else if (morale >= 80) price *= 1.2;
  else if (morale <= 40) price *= 0.85; // má fase: clube topa vender mais barato

  // Jovens promissores têm ágio
  if (age !== null && age < 23) price *= 1.15;
  // Veteranos são liquidados mais fácil
  if (age !== null && age >= 32) price *= 0.85;

  return Math.round(price);
}

export type ClubResponse =
  | { action: 'ACCEPT' }
  | { action: 'COUNTER'; counterValue: number }
  | { action: 'REJECT'; reason: string };

export function decideClubResponse(
  offerValue: number,
  baseValue: number,
  morale: number,
  age: number | null,
  rng: Rng = DEFAULT_RNG
): ClubResponse {
  const asking = getAskingPrice(baseValue, morale, age);
  const ratio = offerValue / asking;
  const roll = rng.next();

  if (ratio >= 1) {
    // Proposta cobre o valor pedido: quase sempre aceita
    if (roll < 0.9) return { action: 'ACCEPT' };
    // 10%: clube segura o jogador mesmo assim (fase excepcional)
    return {
      action: 'REJECT',
      reason: morale >= 80
        ? 'O clube considera o jogador peça-chave da temporada e decidiu não vender agora.'
        : 'A diretoria do clube mudou de ideia e retirou o jogador do mercado.'
    };
  }

  if (ratio >= 0.75) {
    // Proposta razoável: contraproposta pedindo o valor "justo"
    const counter = Math.round(asking * (1 + roll * 0.1)); // asking até +10%
    return { action: 'COUNTER', counterValue: counter };
  }

  // Proposta baixa demais
  return {
    action: 'REJECT',
    reason: morale >= 80
      ? 'O jogador vive grande fase e o clube considerou a proposta muito abaixo do valor de mercado.'
      : 'O clube considerou a proposta muito abaixo do valor de mercado.'
  };
}

export type PlayerResponse =
  | { accepted: true }
  | { accepted: false; reason: string };

// Salário que o jogador espera para trocar de clube
export function getExpectedWage(currentWage: number, morale: number, age: number | null): number {
  let factor = 1.15; // pede pelo menos 15% de aumento para se mudar

  // Feliz onde está: sai mais caro convencê-lo
  if (morale >= 85) factor = 1.4;
  else if (morale >= 75) factor = 1.25;
  // Infeliz: aceita até uma leve redução para sair
  else if (morale <= 40) factor = 0.95;

  // Fim de carreira: última chance de um bom contrato
  if (age !== null && age >= 32) factor += 0.1;

  return Math.round(currentWage * factor);
}

export function decidePlayerContract(
  proposedWage: number,
  contractYears: number,
  currentWage: number,
  morale: number,
  age: number | null,
  rng: Rng = DEFAULT_RNG
): PlayerResponse {
  const expected = getExpectedWage(currentWage, morale, age);

  // Preferência de duração: jovens aceitam qualquer coisa;
  // 30+ desconfiam de contratos longos, mas valorizam segurança de 2-3 anos.
  let durationPenalty = 0;
  if (age !== null && age >= 30 && contractYears > 3) durationPenalty = 0.1; // desconfia que não cumpre
  if (contractYears < 1) return { accepted: false, reason: 'O jogador exige um contrato de pelo menos 1 ano.' };

  const score = proposedWage / (expected * (1 + durationPenalty));

  if (score >= 1) return { accepted: true };

  if (score >= 0.9 && rng.next() < 0.35) {
    // Perto do esperado: às vezes aceita mesmo assim
    return { accepted: true };
  }

  const reason =
    morale >= 85
      ? `O jogador está feliz no clube atual e só sairia por um salário bem maior (espera cerca de ${formatMoney(expected)}).`
      : `O jogador recusou os termos. Ele espera um salário em torno de ${formatMoney(expected)}${durationPenalty > 0 ? ' e um contrato mais curto' : ''}.`;

  return { accepted: false, reason };
}

// Termos de renovação de contrato (determinístico: a UI mostra antes de confirmar)
export function getRenewalTerms(wage: number, morale: number, age: number | null): { newWage: number; signingBonus: number } {
  const newWage = Math.round(getExpectedWage(wage, morale, age) * 1.1);
  const signingBonus = newWage * 8; // luvas
  return { newWage, signingBonus };
}

function formatMoney(val: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
}
