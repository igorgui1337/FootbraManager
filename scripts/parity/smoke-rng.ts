// Smoke test do RNG determinístico e da reprodutibilidade do motor.
//
// Rodar:
//   npx tsx scripts/parity/smoke-rng.ts
//
// Duas validações:
//   1. Mulberry32(42) produz sempre a mesma sequência (100 saídas).
//      Uma versão dessa sequência será replicada no C# no Unity — se lá
//      der outro array, o RNG divergiu (ver docs/MIGRATION_PARITY.md §3.3).
//   2. stepMinute rodado duas vezes com o MESMO seed produz placar e lista
//      de eventos IDÊNTICOS. Se falhar, alguma chamada a Math.random escapou
//      da refatoração de RNG injetado.

import { mulberry32 } from '../../lib/rng';
import { createTeam, createMatchState, stepMinute, type SimPlayerInput } from '../../lib/liveMatch/engine';

// -------- 1) Sequência do Mulberry32 --------
function firstN(seed: number, n: number): number[] {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => rng.next());
}

const seq1 = firstN(42, 100);
const seq2 = firstN(42, 100);
const same = seq1.every((v, i) => v === seq2[i]);
console.log('[1] Mulberry32(42) determinístico:', same ? 'OK' : 'FALHOU');
console.log('    primeiros 5:', seq1.slice(0, 5));

if (!same) {
  console.error('!! Duas chamadas ao mesmo seed produziram sequências diferentes — bug crítico.');
  process.exit(1);
}

// -------- 2) Reprodutibilidade do stepMinute --------
// Gera 11 titulares + 8 reservas com atributos determinísticos.
function makePlayers(prefix: string, baseOvr: number): SimPlayerInput[] {
  const players: SimPlayerInput[] = [];
  const positions = ['Goalkeeper', 'Defender', 'Defender', 'Fullback', 'Fullback', 'Midfielder', 'Midfielder', 'Midfielder', 'Winger', 'Winger', 'Attacker'];
  for (let i = 0; i < 11; i++) {
    const pos = positions[i];
    players.push({
      id: parseInt(`${prefix}${i}`, 10),
      name: `${prefix}${i}`,
      photo: null,
      position: pos,
      attrs: {
        overall: baseOvr - (i % 4),
        morale: 70,
        finishing: 60, shortPass: 60, longPass: 60, dribbling: 60,
        pace: 60, agility: 60, mentality: 60, heading: 60,
      },
      tacX: 50, tacY: 50,
      starter: true,
    });
  }
  for (let i = 0; i < 8; i++) {
    players.push({
      id: parseInt(`${prefix}9${i}`, 10),
      name: `${prefix}sub${i}`,
      photo: null,
      position: 'Midfielder',
      attrs: {
        overall: baseOvr - 8,
        morale: 70,
        finishing: 55, shortPass: 55, longPass: 55, dribbling: 55,
        pace: 55, agility: 55, mentality: 55, heading: 55,
      },
      starter: false,
    });
  }
  return players;
}

function playMatch(seed: number) {
  const homeTeam = createTeam(1, 'Home', null, 'home', '#3b82f6', makePlayers('10', 80));
  const awayTeam = createTeam(2, 'Away', null, 'away', '#ef4444', makePlayers('20', 78));
  const state = createMatchState(homeTeam, awayTeam, mulberry32(seed));
  let guard = 0;
  while (state.phase !== 'FULLTIME' && guard < 200) {
    stepMinute(state);
    guard++;
  }
  return {
    home: state.home.stats.goals,
    away: state.away.stats.goals,
    events: state.events.map(e => `${e.minute}:${e.type}:${(e as any).side ?? ''}`).join('|'),
  };
}

const run1 = playMatch(12345);
const run2 = playMatch(12345);

const scoreEqual = run1.home === run2.home && run1.away === run2.away;
const eventsEqual = run1.events === run2.events;

console.log(`[2] stepMinute seed=12345 -> placar ${run1.home}-${run1.away}`);
console.log('    placar reprodutível:', scoreEqual ? 'OK' : 'FALHOU');
console.log('    eventos reprodutíveis:', eventsEqual ? 'OK' : 'FALHOU');

if (!scoreEqual || !eventsEqual) {
  console.error('!! Reprodutibilidade quebrada — alguma call site ainda usa Math.random.');
  console.error('   Compare run1.events com run2.events (diff de eventos):');
  const evs1 = run1.events.split('|');
  const evs2 = run2.events.split('|');
  const maxLen = Math.max(evs1.length, evs2.length);
  for (let i = 0; i < maxLen; i++) {
    if (evs1[i] !== evs2[i]) console.error(`   idx ${i}: '${evs1[i]}' vs '${evs2[i]}'`);
  }
  process.exit(1);
}

// -------- 3) Outro seed = outro resultado (sanidade) --------
const runOther = playMatch(99999);
const differentFromSeed42 = run1.home !== runOther.home || run1.away !== runOther.away || run1.events !== runOther.events;
console.log(`[3] seed diferente -> resultado diferente:`, differentFromSeed42 ? 'OK' : 'FALHOU (seed inefetivo)');

if (!differentFromSeed42) {
  console.error('!! Dois seeds diferentes produziram o mesmo resultado — algo ainda usa Math.random.');
  process.exit(1);
}

console.log('\n✅ Smoke test passou. RNG determinístico funcionando end-to-end.');
