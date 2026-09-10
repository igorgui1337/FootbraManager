// ============================================================
// RNG determinístico — pré-requisito da paridade TS ↔ C#.
//
// Motivo: o motor do jogo é estocástico. Para poder testar
// paridade (mesmo seed → mesma sequência) entre a versão TS
// atual e a futura versão C# na Unity, precisamos de um PRNG
// seedável cuja implementação é idêntica byte a byte nas duas
// linguagens. Escolhido: Mulberry32 (32 bits, saída uniforme
// em [0,1), simples de replicar em C#).
//
// Em PRODUÇÃO nada muda: cada função que usa RNG aceita um
// parâmetro `rng?: Rng` opcional cujo default é defaultRng(),
// e defaultRng() apenas embrulha Math.random(). O comportamento
// visível do jogo web permanece exatamente o mesmo.
//
// Ver docs/MIGRATION_PARITY.md para o protocolo completo.
// ============================================================

export interface Rng {
  next(): number; // valor uniforme em [0, 1)
}

// Mulberry32 — implementação de referência.
// Espelhada em C# no Unity (ver docs/MIGRATION_PARITY.md §3.1).
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next(): number {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

// RNG padrão usado em produção — só encapsula Math.random para
// atender à interface. NÃO é determinístico.
export function defaultRng(): Rng {
  return { next: () => Math.random() };
}

// Instância compartilhada — evita alocar um objeto novo em cada
// chamada default. Como defaultRng é stateless (só delega pra
// Math.random), reusar é seguro.
export const DEFAULT_RNG: Rng = defaultRng();
