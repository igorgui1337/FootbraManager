// ============================================================
// ENGINE DE PARTIDA AO VIVO (estilo jogo de botão 2D)
// Simulação tick-a-tick: 1 tick = 1 minuto de jogo.
// A 1x, 1 minuto de jogo = 1 segundo real => 90 min = 1:30.
// Puro TypeScript (roda no cliente), sem dependências.
// ============================================================

import { moraleOvrModifier } from '../morale';
import { type Rng, defaultRng, DEFAULT_RNG } from '../rng';

// ---------- Tipos ----------

export type Side = 'home' | 'away';

export type SimPlayerInput = {
  id: number;
  name: string;
  photo: string | null;
  position: string; // Goalkeeper | Defender | Midfielder | Attacker
  attrs: {
    overall: number; morale: number; finishing: number; shortPass: number;
    longPass: number; dribbling: number; pace: number; agility: number;
    mentality: number; heading: number;
  };
  // Posição tática (coords da Prancheta: x 0-100 largura, y 0=ataque ... 100=própria meta)
  tacX?: number;
  tacY?: number;
  starter: boolean;
};

export type PlayerMatchStats = {
  goals: number; assists: number; shots: number; shotsOnTarget: number;
  passes: number; passesMissed: number; crosses: number;
  tacklesWon: number; tacklesLost: number; fouls: number; saves: number;
};

export type SimPlayer = SimPlayerInput & {
  effOvr: number;        // OVR efetivo na posição escalada (com moral)
  stamina: number;       // 0-100
  yellow: number;
  sentOff: boolean;
  injured: boolean;
  onField: boolean;
  stats: PlayerMatchStats;
};

export type TeamMatchStats = {
  possessionMin: number; shots: number; shotsOnTarget: number; goals: number;
  passes: number; passesMissed: number; crosses: number; corners: number;
  fouls: number; yellowCards: number; redCards: number; tacklesWon: number; saves: number;
};

export type ShoutId = 'atacar' | 'defender' | 'tocar' | 'arriscar' | 'calma' | 'parabens';

export type SimTeam = {
  id: number;
  name: string;
  logo: string | null;
  side: Side;
  color: string;
  players: SimPlayer[];
  subsLeft: number;
  talkMod: number;          // modificador de desempenho vindo das palestras (-3..+4)
  shout: ShoutId | null;
  shoutUntil: number;       // minuto em que o grito expira
  shoutCooldownUntil: number;
  moraleDelta: number;      // acumulado p/ aplicar pós-jogo (só relevante p/ time do usuário)
  stats: TeamMatchStats;
};

export type MatchEventType =
  | 'GOAL' | 'SAVE' | 'SHOT_OFF' | 'SHOT_BLOCKED' | 'WOODWORK'
  | 'CROSS' | 'TACKLE' | 'FOUL' | 'YELLOW' | 'RED' | 'CORNER'
  | 'SUB' | 'INJURY' | 'KICKOFF' | 'HALFTIME' | 'FULLTIME' | 'CHANCE' | 'SHOUT' | 'TALK';

export type MatchEvent = {
  minute: number;
  type: MatchEventType;
  side: Side | null;
  text: string;
  playerId?: number;
  isKey?: boolean; // destaque no feed
};

// Segmento de animação da bola dentro de 1 minuto (durações somam 1)
export type BallSegment = {
  x0: number; y0: number; x1: number; y1: number; // coords do campo renderizado (0-100 x, 0-100 y)
  dur: number;   // fração do minuto
  kind: 'pass' | 'dribble' | 'cross' | 'shot' | 'reset' | 'idle' | 'clearance' | 'hold';
  lofted?: boolean;
  side?: Side;     // time envolvido no lance
  fromId?: number; // quem executa o lance (passa, chuta, dribla, afasta)
  toId?: number;   // quem recebe a bola no fim do segmento
};

export type MinuteResult = {
  minute: number;
  events: MatchEvent[];
  segments: BallSegment[];
  possession: Side;
  goalScored: Side | null;
  phase: 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'FULLTIME';
};

export type MatchState = {
  minute: number;
  phase: 'PRE' | 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'FULLTIME';
  home: SimTeam;
  away: SimTeam;
  ball: { x: number; y: number };
  lastPossession: Side;
  events: MatchEvent[];
  // RNG determinístico do próprio jogo. Em produção usa Math.random via
  // DEFAULT_RNG; em testes de paridade (ver docs/MIGRATION_PARITY.md) é
  // substituído por Mulberry32(seed) para reproduzir sequências exatas.
  rng: Rng;
};

// ---------- Utilidades ----------

// RNG "corrente" — apontado para state.rng no início de cada função pública
// que consome MatchState (stepMinute / applyShout / substitute / runAiForSide).
// Trocar aqui vira determinístico para toda a partida sem propagar rng em cada
// helper interno (o motor tem ~30 chamadas a rnd()).
let __currentRng: Rng = DEFAULT_RNG;
const rnd = () => __currentRng.next();
const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------- Posições (fonte única — a TacticsBoard importa daqui) ----------
// 6 posições canônicas (valor salvo em Player.position). Rótulos em PT na UI.
export type PosZone = 'GK' | 'DEF' | 'MID' | 'ATK'; // faixa vertical (Y)
export type PosFlank = 'C' | 'W';                    // central | aberto (largura X)

export const POSITIONS = [
  'Goalkeeper', 'Defender', 'Fullback', 'Midfielder', 'Winger', 'Attacker',
] as const;

// zona vertical + flanco natural de cada posição
const POS_META: Record<string, { zone: PosZone; flank: PosFlank }> = {
  Goalkeeper: { zone: 'GK', flank: 'C' },
  Defender: { zone: 'DEF', flank: 'C' }, // zagueiro (central)
  Fullback: { zone: 'DEF', flank: 'W' }, // lateral (aberto)
  Midfielder: { zone: 'MID', flank: 'C' }, // meia
  Winger: { zone: 'ATK', flank: 'W' }, // ponta (aberto)
  Attacker: { zone: 'ATK', flank: 'C' }, // centroavante
};

// Rótulos em português (curto e longo) para exibição.
const POS_LABEL: Record<string, { short: string; long: string }> = {
  Goalkeeper: { short: 'GOL', long: 'Goleiro' },
  Defender: { short: 'ZAG', long: 'Zagueiro' },
  Fullback: { short: 'LAT', long: 'Lateral' },
  Midfielder: { short: 'MEI', long: 'Meia' },
  Winger: { short: 'PON', long: 'Ponta' },
  Attacker: { short: 'ATA', long: 'Atacante' },
};
export function positionZone(position: string): PosZone {
  return (POS_META[position] ?? POS_META.Midfielder).zone;
}
export function positionLabel(position: string): { short: string; long: string } {
  return POS_LABEL[position] ?? { short: (position || '?').slice(0, 3).toUpperCase(), long: position || '?' };
}

// Zona pela coord Y da Prancheta (y 0=ataque, 100=própria meta)
export function zoneFromTacY(y: number | undefined): PosZone {
  if (y === undefined) return 'MID';
  if (y >= 80) return 'GK';
  if (y >= 60) return 'DEF';
  if (y >= 35) return 'MID';
  return 'ATK';
}

// Flanco pela coord X da Prancheta (x 0=esquerda .. 100=direita).
// Bordas = aberto (lateral/ponta); meio = central (zagueiro/meia/centroavante).
export function flankFromTacX(x: number | undefined): PosFlank {
  if (x === undefined) return 'C';
  return (x < 28 || x > 72) ? 'W' : 'C';
}

// Penalidade 2D por sair da posição natural:
//   vertical (zona): GK envolvido -40; 1 zona -5; 2 zonas -15
//   horizontal (flanco): jogar central quem é de flanco (ou vice-versa) -6
// Efetivo = dynamicOvr(...) + moraleOvrModifier(morale) — preservar essa fórmula.
export function dynamicOvr(baseOvr: number, position: string, tacX?: number, tacY?: number): number {
  if (tacY === undefined) return baseOvr; // no banco: OVR cheio
  const meta = POS_META[position] ?? POS_META.Midfielder;
  const zone = zoneFromTacY(tacY);
  let ovr = baseOvr;

  // --- vertical ---
  if (zone !== meta.zone) {
    if (meta.zone === 'GK' || zone === 'GK') return Math.max(1, baseOvr - 40);
    const idx = { DEF: 1, MID: 2, ATK: 3 } as const;
    const diff = Math.abs(idx[zone as 'DEF'] - idx[meta.zone as 'DEF']);
    if (diff === 1) ovr -= 5;
    else if (diff === 2) ovr -= 15;
  }

  // --- horizontal (só jogadores de linha) ---
  if (meta.zone !== 'GK' && flankFromTacX(tacX) !== meta.flank) {
    ovr -= 6;
  }

  return Math.max(1, ovr);
}

// Converte coords da Prancheta para coords do campo renderizado (horizontal).
// Casa defende x=0 e ataca x=100; visitante espelhado.
export function anchorFor(side: Side, tacX: number, tacY: number): { x: number; y: number } {
  const depth = (100 - tacY) * 0.5; // 0 (própria meta) .. 50 (meio-campo)
  const x = side === 'home' ? depth : 100 - depth;
  const y = tacX;
  return { x, y };
}

// Posição aproximada do jogador no campo renderizado (usada para ancorar
// a bola nos pés dos atletas durante a animação)
function playerFieldPos(team: SimTeam, p: SimPlayer, possessing: boolean): { x: number; y: number } {
  const a = anchorFor(team.side, p.tacX ?? 50, p.tacY ?? 50);
  const isGK = zoneFromTacY(p.tacY) === 'GK';
  const dirT = team.side === 'home' ? 1 : -1;
  const shift = isGK ? 0 : (possessing ? 5 : -3) * dirT;
  return { x: clamp(a.x + shift, 2, 98), y: clamp(a.y, 4, 96) };
}

const emptyPlayerStats = (): PlayerMatchStats => ({
  goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, passes: 0, passesMissed: 0,
  crosses: 0, tacklesWon: 0, tacklesLost: 0, fouls: 0, saves: 0,
});

const emptyTeamStats = (): TeamMatchStats => ({
  possessionMin: 0, shots: 0, shotsOnTarget: 0, goals: 0, passes: 0, passesMissed: 0,
  crosses: 0, corners: 0, fouls: 0, yellowCards: 0, redCards: 0, tacklesWon: 0, saves: 0,
});

// ---------- Setup ----------

export function createTeam(
  id: number, name: string, logo: string | null, side: Side, color: string,
  playersInput: SimPlayerInput[]
): SimTeam {
  const players: SimPlayer[] = playersInput.map(p => ({
    ...p,
    effOvr: p.starter
      ? dynamicOvr(p.attrs.overall, p.position, p.tacX, p.tacY) + moraleOvrModifier(p.attrs.morale)
      : p.attrs.overall + moraleOvrModifier(p.attrs.morale),
    stamina: 100,
    yellow: 0,
    sentOff: false,
    injured: false,
    onField: p.starter,
    stats: emptyPlayerStats(),
  }));
  return {
    id, name, logo, side, color, players,
    subsLeft: 5,
    talkMod: 0,
    shout: null, shoutUntil: 0, shoutCooldownUntil: 0,
    moraleDelta: 0,
    stats: emptyTeamStats(),
  };
}

export function createMatchState(home: SimTeam, away: SimTeam, rng: Rng = defaultRng()): MatchState {
  return {
    minute: 0,
    phase: 'PRE',
    home, away,
    ball: { x: 50, y: 50 },
    lastPossession: 'home',
    events: [],
    rng,
  };
}

// ---------- Gritos do treinador ----------

export const SHOUTS: Record<ShoutId, { label: string; emoji: string; desc: string }> = {
  atacar:   { label: 'Atacar!',          emoji: '⚔️', desc: 'Empurra o time pra frente. Mais chances, defesa exposta.' },
  defender: { label: 'Defender!',        emoji: '🛡️', desc: 'Fecha a casinha. Menos sofrimento, menos ataque.' },
  tocar:    { label: 'Toca a bola!',     emoji: '🔄', desc: 'Valoriza a posse e cadencia o jogo.' },
  arriscar: { label: 'Arrisca mais!',    emoji: '🎲', desc: 'Chutes de longe e jogadas ousadas. Pode sair caro.' },
  calma:    { label: 'Calma!',           emoji: '🧘', desc: 'Esfria os ânimos. Menos faltas e cartões.' },
  parabens: { label: 'Parabéns!',        emoji: '👏', desc: 'Elogia o time. Ótimo vencendo... arriscado perdendo.' },
};

const SHOUT_DURATION = 8;   // minutos de jogo
const SHOUT_COOLDOWN = 5;   // minutos entre gritos

export function applyShout(state: MatchState, side: Side, shout: ShoutId): { ok: boolean; msg: string } {
  __currentRng = state.rng;
  const team = side === 'home' ? state.home : state.away;
  if (state.minute < team.shoutCooldownUntil) {
    return { ok: false, msg: `Aguarde ${team.shoutCooldownUntil - state.minute} min para gritar de novo.` };
  }
  team.shout = shout;
  team.shoutUntil = state.minute + SHOUT_DURATION;
  team.shoutCooldownUntil = state.minute + SHOUT_COOLDOWN;

  let msg = `${SHOUTS[shout].emoji} "${SHOUTS[shout].label}"`;
  if (shout === 'parabens') {
    const diff = teamGoals(state, side) - teamGoals(state, side === 'home' ? 'away' : 'home');
    if (diff > 0) {
      team.talkMod = clamp(team.talkMod + 1, -4, 5);
      team.moraleDelta += 1;
      msg += ' — O time sente a confiança do Mister! 💪';
    } else if (diff < 0) {
      if (rnd() < 0.6) {
        team.talkMod = clamp(team.talkMod - 1, -4, 5);
        msg += ' — Elogio perdendo?! Os jogadores acharam ironia... 😒';
      } else {
        msg += ' — O time entendeu o apoio.';
      }
    } else {
      msg += ' — O time agradece o incentivo.';
    }
    team.shout = null; // parabéns é efeito instantâneo
  }
  state.events.push({ minute: state.minute, type: 'SHOUT', side, text: msg });
  return { ok: true, msg };
}

function teamGoals(state: MatchState, side: Side): number {
  return (side === 'home' ? state.home : state.away).stats.goals;
}

type ShoutMods = {
  atk: number; def: number; poss: number; chance: number; cardRisk: number; drain: number;
};

function shoutMods(team: SimTeam, minute: number): ShoutMods {
  const none: ShoutMods = { atk: 0, def: 0, poss: 0, chance: 0, cardRisk: 0, drain: 0 };
  if (!team.shout || minute > team.shoutUntil) return none;
  switch (team.shout) {
    case 'atacar':   return { atk: 3,  def: -2, poss: 0.03,  chance: 0.07,  cardRisk: 0,     drain: 0.15 };
    case 'defender': return { atk: -3, def: 3,  poss: -0.06, chance: -0.05, cardRisk: 0,     drain: 0 };
    case 'tocar':    return { atk: 0,  def: 0,  poss: 0.08,  chance: -0.02, cardRisk: -0.1,  drain: -0.05 };
    case 'arriscar': return { atk: 4,  def: -3, poss: -0.02, chance: 0.09,  cardRisk: 0.35,  drain: 0.1 };
    case 'calma':    return { atk: -1, def: 1,  poss: 0,     chance: -0.02, cardRisk: -0.5,  drain: -0.1 };
    default: return none;
  }
}

// ---------- Forças ----------

function staminaFactor(st: number): number {
  return 0.82 + 0.18 * (st / 100);
}

function fieldPlayers(team: SimTeam): SimPlayer[] {
  return team.players.filter(p => p.onField && !p.sentOff);
}

function contribution(p: SimPlayer): number {
  const injuryPen = p.injured ? 7 : 0;
  return (p.effOvr - injuryPen) * staminaFactor(p.stamina);
}

type Strengths = { atk: number; mid: number; def: number; gk: number; n: number };

function strengths(team: SimTeam, minute: number): Strengths {
  const fps = fieldPlayers(team);
  const sm = shoutMods(team, minute);
  const byZone = { GK: [] as number[], DEF: [] as number[], MID: [] as number[], ATK: [] as number[] };
  for (const p of fps) {
    byZone[zoneFromTacY(p.tacY)].push(contribution(p));
  }
  const avg = (arr: number[], fallback: number) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;
  const manPenalty = Math.pow(fps.length / 11, 1.2);
  const base = avg([...byZone.DEF, ...byZone.MID, ...byZone.ATK], 55);
  return {
    atk: (avg(byZone.ATK, avg(byZone.MID, base)) + team.talkMod + sm.atk) * manPenalty,
    mid: (avg(byZone.MID, base) + team.talkMod) * manPenalty,
    def: (avg(byZone.DEF, base) + team.talkMod + sm.def) * manPenalty,
    gk: avg(byZone.GK, 50) + team.talkMod * 0.5,
    n: fps.length,
  };
}

// Sorteia jogador de campo ponderado por um atributo
function weightedPick(players: SimPlayer[], attr: (p: SimPlayer) => number): SimPlayer {
  const weights = players.map(p => Math.pow(Math.max(1, attr(p)), 2.2));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[players.length - 1];
}

function pickByZone(team: SimTeam, zones: ('GK' | 'DEF' | 'MID' | 'ATK')[], attr: (p: SimPlayer) => number): SimPlayer {
  const fps = fieldPlayers(team);
  const zoned = fps.filter(p => zones.includes(zoneFromTacY(p.tacY)));
  return weightedPick(zoned.length ? zoned : fps, attr);
}

function goalkeeper(team: SimTeam): SimPlayer | null {
  return fieldPlayers(team).find(p => zoneFromTacY(p.tacY) === 'GK') ?? null;
}

// ---------- Textos (pt-BR) ----------

const T = {
  goal: (p: string, t: string) => pick([
    `⚽ GOOOOOL! ${p} balança as redes para o ${t}!`,
    `⚽ É GOL! ${p} não perdoa e marca para o ${t}!`,
    `⚽ GOLAÇO de ${p}! O ${t} comemora!`,
    `⚽ ${p} finaliza com categoria. GOL do ${t}!`,
  ]),
  headerGoal: (p: string, t: string) => `⚽ GOL DE CABEÇA! ${p} sobe mais que todo mundo e marca para o ${t}!`,
  save: (gk: string, p: string) => pick([
    `🧤 Defesaça de ${gk}! ${p} chutou forte, mas o goleiro voou.`,
    `🧤 ${p} finaliza e ${gk} faz uma grande defesa!`,
    `🧤 Que defesa de ${gk}! Escapou o gol.`,
  ]),
  off: (p: string) => pick([
    `😬 ${p} chuta pra fora! Passou perto...`,
    `😬 ${p} manda por cima do gol!`,
    `😬 ${p} finaliza mal e desperdiça a chance.`,
  ]),
  blocked: (p: string) => `🚧 Finalização de ${p} bloqueada pela zaga!`,
  woodwork: (p: string) => `😱 NA TRAVE! ${p} acerta o poste! Inacreditável!`,
  cross: (p: string) => `📤 ${p} cruza na área...`,
  tackle: (p: string) => pick([
    `💪 ${p} vence a dividida e recupera a bola!`,
    `💪 Desarme limpo de ${p}!`,
    `💪 ${p} chega firme e fica com a bola.`,
  ]),
  foul: (p: string) => pick([
    `⚠️ Falta dura de ${p}.`,
    `⚠️ ${p} chega atrasado e comete a falta.`,
    `⚠️ ${p} derruba o adversário. Falta marcada.`,
  ]),
  yellow: (p: string) => `🟨 Cartão amarelo para ${p}.`,
  secondYellow: (p: string) => `🟥 SEGUNDO AMARELO! ${p} está EXPULSO!`,
  red: (p: string) => `🟥 CARTÃO VERMELHO DIRETO! ${p} está expulso!`,
  corner: (t: string) => `🚩 Escanteio para o ${t}.`,
  injury: (p: string) => `🚑 ${p} sente uma lesão e está no sacrifício em campo!`,
  sub: (out: string, inn: string, t: string) => `🔁 Substituição no ${t}: SAI ${out}, ENTRA ${inn}.`,
  chance: (t: string) => pick([
    `🔥 O ${t} chega com perigo!`,
    `🔥 Boa trama ofensiva do ${t}!`,
    `🔥 O ${t} pressiona a saída de bola!`,
  ]),
};

// ---------- Substituições ----------

export function substitute(state: MatchState, side: Side, outId: number, inId: number): { ok: boolean; msg: string } {
  __currentRng = state.rng;
  const team = side === 'home' ? state.home : state.away;
  if (team.subsLeft <= 0) return { ok: false, msg: 'Limite de 5 substituições atingido.' };
  const out = team.players.find(p => p.id === outId);
  const inn = team.players.find(p => p.id === inId);
  if (!out || !inn) return { ok: false, msg: 'Jogador não encontrado.' };
  if (!out.onField || out.sentOff) return { ok: false, msg: `${out.name} não está em campo.` };
  if (inn.onField || inn.sentOff) return { ok: false, msg: `${inn.name} não pode entrar.` };

  inn.tacX = out.tacX;
  inn.tacY = out.tacY;
  inn.onField = true;
  inn.effOvr = dynamicOvr(inn.attrs.overall, inn.position, inn.tacX, inn.tacY) + moraleOvrModifier(inn.attrs.morale);
  out.onField = false;
  team.subsLeft--;

  state.events.push({
    minute: state.minute, type: 'SUB', side,
    text: T.sub(out.name, inn.name, team.name), playerId: inn.id,
  });
  return { ok: true, msg: `SAI ${out.name}, ENTRA ${inn.name}` };
}

// IA do adversário: substituições automáticas
function aiSubs(state: MatchState, side: Side) {
  const team = side === 'home' ? state.home : state.away;
  if (team.subsLeft <= 0) return;
  const fps = fieldPlayers(team).filter(p => zoneFromTacY(p.tacY) !== 'GK');
  const tired = fps.filter(p => p.stamina < 45 || p.injured).sort((a, b) => a.stamina - b.stamina);
  if (!tired.length) return;
  const out = tired[0];
  const bench = team.players
    .filter(p => !p.onField && !p.sentOff && p.position === out.position)
    .sort((a, b) => b.attrs.overall - a.attrs.overall);
  if (!bench.length) return;
  substitute(state, side, out.id, bench[0].id);
}

// ---------- Lesões / Cartões ----------

function handleDiscipline(state: MatchState, offTeam: SimTeam, events: MatchEvent[], cardRisk: number) {
  const fouler = pickByZone(offTeam, ['DEF', 'MID'], p => 110 - p.attrs.mentality);
  fouler.stats.fouls++;
  offTeam.stats.fouls++;
  events.push({ minute: state.minute, type: 'FOUL', side: offTeam.side, text: T.foul(fouler.name), playerId: fouler.id });

  const yellowP = clamp(0.16 * (1 + cardRisk), 0.03, 0.5);
  const redP = 0.007 * (1 + cardRisk);
  if (rnd() < redP) {
    fouler.sentOff = true;
    offTeam.stats.redCards++;
    events.push({ minute: state.minute, type: 'RED', side: offTeam.side, text: T.red(fouler.name), playerId: fouler.id, isKey: true });
  } else if (rnd() < yellowP) {
    fouler.yellow++;
    offTeam.stats.yellowCards++;
    if (fouler.yellow >= 2) {
      fouler.sentOff = true;
      offTeam.stats.redCards++;
      events.push({ minute: state.minute, type: 'RED', side: offTeam.side, text: T.secondYellow(fouler.name), playerId: fouler.id, isKey: true });
    } else {
      events.push({ minute: state.minute, type: 'YELLOW', side: offTeam.side, text: T.yellow(fouler.name), playerId: fouler.id });
    }
  }
}

// ---------- Finalização ----------

function resolveShot(
  state: MatchState, att: SimTeam, def: SimTeam, events: MatchEvent[], segments: BallSegment[],
  shooter: SimPlayer, quality: number, isHeader: boolean, assister: SimPlayer | null
): Side | null {
  const gk = goalkeeper(def);
  const gkSkill = gk ? contribution(gk) : 30;
  const skill = isHeader ? shooter.attrs.heading : shooter.attrs.finishing;

  shooter.stats.shots++;
  att.stats.shots++;

  const attackX = att.side === 'home' ? 96 : 4;
  const goalY = 50 + (rnd() * 16 - 8);
  // O chute sai de onde a bola está (pé do finalizador)
  const shotFrom = { x: state.ball.x, y: state.ball.y };
  segments.push({ x0: shotFrom.x, y0: shotFrom.y, x1: attackX, y1: goalY, dur: 0.15, kind: 'shot', side: att.side, fromId: shooter.id });

  const pGoal = clamp(0.135 + (skill - gkSkill) * 0.004 + quality, 0.03, 0.45);
  const roll = rnd();

  if (roll < pGoal) {
    shooter.stats.goals++;
    shooter.stats.shotsOnTarget++;
    att.stats.shotsOnTarget++;
    att.stats.goals++;
    if (assister) assister.stats.assists++;
    const text = isHeader ? T.headerGoal(shooter.name, att.name) : T.goal(shooter.name, att.name);
    events.push({ minute: state.minute, type: 'GOAL', side: att.side, text, playerId: shooter.id, isKey: true });
    // Recomeço do meio com o time que sofreu o gol
    const kicker = pickByZone(def, ['MID'], p => p.attrs.shortPass);
    segments.push({ x0: attackX, y0: goalY, x1: 50, y1: 50, dur: 0.2, kind: 'reset', side: def.side, toId: kicker.id });
    state.ball = { x: 50, y: 50 };
    return att.side;
  }

  const rest = rnd();
  if (rest < 0.36) {
    // Defesa do goleiro → reposição para um defensor
    shooter.stats.shotsOnTarget++;
    att.stats.shotsOnTarget++;
    def.stats.saves++;
    if (gk) gk.stats.saves++;
    events.push({ minute: state.minute, type: 'SAVE', side: def.side, text: T.save(gk?.name ?? 'o goleiro', shooter.name), playerId: gk?.id });
    const outMan = pickByZone(def, ['DEF', 'MID'], p => p.attrs.shortPass);
    const opos = playerFieldPos(def, outMan, false);
    segments.push({ x0: attackX, y0: goalY, x1: opos.x, y1: opos.y, dur: 0.12, kind: 'clearance', side: def.side, fromId: gk?.id, toId: outMan.id });
    state.ball = opos;
    if (rnd() < 0.35) {
      att.stats.corners++;
      events.push({ minute: state.minute, type: 'CORNER', side: att.side, text: T.corner(att.name) });
    }
  } else if (rest < 0.72) {
    // Pra fora → tiro de meta (bola volta com o goleiro)
    events.push({ minute: state.minute, type: 'SHOT_OFF', side: att.side, text: T.off(shooter.name), playerId: shooter.id });
    const gkPos = gk ? playerFieldPos(def, gk, false) : { x: def.side === 'home' ? 4 : 96, y: 50 };
    segments.push({ x0: attackX, y0: goalY, x1: gkPos.x, y1: gkPos.y, dur: 0.15, kind: 'reset', side: def.side, toId: gk?.id });
    state.ball = gkPos;
  } else if (rest < 0.94) {
    // Bloqueado pela zaga → bola fica com o zagueiro
    events.push({ minute: state.minute, type: 'SHOT_BLOCKED', side: att.side, text: T.blocked(shooter.name), playerId: shooter.id });
    const blocker = pickByZone(def, ['DEF'], p => p.attrs.agility);
    const bpos = playerFieldPos(def, blocker, false);
    segments.push({ x0: shotFrom.x, y0: shotFrom.y, x1: bpos.x, y1: bpos.y, dur: 0.1, kind: 'clearance', side: def.side, fromId: blocker.id, toId: blocker.id });
    state.ball = bpos;
    if (rnd() < 0.45) {
      att.stats.corners++;
      events.push({ minute: state.minute, type: 'CORNER', side: att.side, text: T.corner(att.name) });
    }
  } else {
    // Na trave → rebote com um defensor
    events.push({ minute: state.minute, type: 'WOODWORK', side: att.side, text: T.woodwork(shooter.name), playerId: shooter.id, isKey: true });
    const rebounder = pickByZone(def, ['DEF', 'MID'], p => p.attrs.pace);
    const rpos = playerFieldPos(def, rebounder, false);
    segments.push({ x0: attackX, y0: goalY, x1: rpos.x, y1: rpos.y, dur: 0.12, kind: 'clearance', side: def.side, toId: rebounder.id });
    state.ball = rpos;
  }
  return null;
}

// ---------- Ataque ----------

function resolveAttack(
  state: MatchState, att: SimTeam, def: SimTeam, events: MatchEvent[], segments: BallSegment[], smAtt: ShoutMods
): Side | null {
  const roll = rnd();
  const attackDir = att.side === 'home' ? 1 : -1;
  const boxX = att.side === 'home' ? 85 : 15;

  // Dividida da defesa pode matar o lance antes da conclusão
  const defStr = strengths(def, state.minute).def;
  const atkStr = strengths(att, state.minute).atk;
  const tackleP = clamp(0.30 + (defStr - atkStr) * 0.008, 0.12, 0.55);

  if (rnd() < tackleP) {
    const tackler = pickByZone(def, ['DEF', 'MID'], p => p.attrs.agility + p.attrs.pace);
    tackler.stats.tacklesWon++;
    def.stats.tacklesWon++;
    const dribbler = pickByZone(att, ['ATK', 'MID'], p => p.attrs.dribbling);
    dribbler.stats.tacklesLost++;
    events.push({ minute: state.minute, type: 'TACKLE', side: def.side, text: T.tackle(tackler.name), playerId: tackler.id });
    // Tackler rouba e toca para um companheiro
    const mate = pickByZone(def, ['MID', 'DEF'], p => p.attrs.shortPass);
    const mpos = playerFieldPos(def, mate, true);
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: mpos.x, y1: mpos.y, dur: 0.2, kind: 'clearance', side: def.side, fromId: tackler.id, toId: mate.id });
    state.ball = mpos;
    // Falta na dividida?
    if (rnd() < 0.25) handleDiscipline(state, def, events, shoutMods(def, state.minute).cardRisk);
    return null;
  }

  events.push({ minute: state.minute, type: 'CHANCE', side: att.side, text: T.chance(att.name) });

  if (roll < 0.20) {
    // ---- Cruzamento ----
    const crosser = pickByZone(att, ['MID', 'DEF'], p => p.attrs.longPass);
    crosser.stats.crosses++;
    att.stats.crosses++;
    events.push({ minute: state.minute, type: 'CROSS', side: att.side, text: T.cross(crosser.name), playerId: crosser.id });
    // O cruzador abre pela ponta do seu lado do campo
    const cbase = playerFieldPos(att, crosser, true);
    const wingPos = { x: clamp(boxX - attackDir * 8, 5, 95), y: cbase.y < 50 ? 12 : 88 };
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: wingPos.x, y1: wingPos.y, dur: 0.25, kind: 'pass', side: att.side, toId: crosser.id });
    const header = pickByZone(att, ['ATK'], p => p.attrs.heading);
    const hpos = { x: boxX, y: clamp(playerFieldPos(att, header, true).y, 38, 62) };
    segments.push({ x0: wingPos.x, y0: wingPos.y, x1: hpos.x, y1: hpos.y, dur: 0.15, kind: 'cross', lofted: true, side: att.side, fromId: crosser.id, toId: header.id });
    state.ball = hpos;

    const crossSuccess = rnd() < clamp(0.35 + (crosser.attrs.longPass - 60) * 0.005, 0.2, 0.6);
    if (crossSuccess) {
      return resolveShot(state, att, def, events, segments, header, 0.02 + (smAtt.chance * 0.3), true, crosser);
    }
    // Zaga afasta → possível escanteio
    if (rnd() < 0.4) {
      att.stats.corners++;
      events.push({ minute: state.minute, type: 'CORNER', side: att.side, text: T.corner(att.name) });
      const taker = pickByZone(att, ['MID'], p => p.attrs.longPass);
      const flag = { x: att.side === 'home' ? 99 : 1, y: hpos.y < 50 ? 2 : 98 };
      segments.push({ x0: state.ball.x, y0: state.ball.y, x1: flag.x, y1: flag.y, dur: 0.1, kind: 'reset', side: att.side, toId: taker.id });
      // Cobrança de escanteio → cabeceio
      const header2 = pickByZone(att, ['ATK', 'DEF'], p => p.attrs.heading);
      const h2pos = { x: boxX, y: 45 + rnd() * 10 };
      segments.push({ x0: flag.x, y0: flag.y, x1: h2pos.x, y1: h2pos.y, dur: 0.15, kind: 'cross', lofted: true, side: att.side, fromId: taker.id, toId: header2.id });
      state.ball = h2pos;
      if (rnd() < 0.45) {
        return resolveShot(state, att, def, events, segments, header2, -0.02, true, taker);
      }
    }
    // Afastada pela defesa
    const clearMan = pickByZone(def, ['DEF'], p => p.attrs.heading);
    const clpos = playerFieldPos(def, clearMan, false);
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: clpos.x, y1: clpos.y, dur: 0.15, kind: 'clearance', side: def.side, fromId: clearMan.id, toId: clearMan.id });
    state.ball = clpos;
    return null;
  }

  if (roll < 0.34) {
    // ---- Jogada individual (drible) ----
    const dribbler = pickByZone(att, ['ATK', 'MID'], p => p.attrs.dribbling);
    const dpos = playerFieldPos(att, dribbler, true);
    // Recebe no pé...
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: dpos.x, y1: dpos.y, dur: 0.1, kind: 'pass', side: att.side, toId: dribbler.id });
    // ...e conduz em direção à área (o jogador acompanha a bola)
    const target = { x: clamp(boxX - attackDir * 5, 5, 95), y: clamp(dpos.y + (rnd() * 24 - 12), 15, 85) };
    segments.push({ x0: dpos.x, y0: dpos.y, x1: target.x, y1: target.y, dur: 0.3, kind: 'dribble', side: att.side, fromId: dribbler.id });
    state.ball = target;
    const beat = rnd() < clamp(0.4 + (dribbler.attrs.dribbling - 60) * 0.006, 0.25, 0.65);
    if (beat) {
      return resolveShot(state, att, def, events, segments, dribbler, 0.05 + smAtt.chance * 0.3, false, null);
    }
    const tackler = pickByZone(def, ['DEF'], p => p.attrs.agility);
    tackler.stats.tacklesWon++;
    def.stats.tacklesWon++;
    dribbler.stats.tacklesLost++;
    events.push({ minute: state.minute, type: 'TACKLE', side: def.side, text: T.tackle(tackler.name), playerId: tackler.id });
    const mate = pickByZone(def, ['MID', 'DEF'], p => p.attrs.shortPass);
    const mpos = playerFieldPos(def, mate, true);
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: mpos.x, y1: mpos.y, dur: 0.15, kind: 'clearance', side: def.side, fromId: tackler.id, toId: mate.id });
    state.ball = mpos;
    return null;
  }

  // ---- Trama coletiva → finalização ----
  const passer = pickByZone(att, ['MID'], p => p.attrs.shortPass);
  const shooter = pickByZone(att, ['ATK'], p => p.attrs.finishing);
  passer.stats.passes++;
  att.stats.passes++;
  const ppos = playerFieldPos(att, passer, true);
  segments.push({ x0: state.ball.x, y0: state.ball.y, x1: ppos.x, y1: ppos.y, dur: 0.2, kind: 'pass', side: att.side, toId: passer.id });
  state.ball = ppos;
  const longShot = rnd() < (att.shout === 'arriscar' && state.minute <= att.shoutUntil ? 0.4 : 0.12);
  if (longShot) {
    // Chute de longe do próprio meia
    return resolveShot(state, att, def, events, segments, passer, -0.05, false, null);
  }
  // Enfiada para o atacante finalizar
  const spos = { x: clamp(boxX - attackDir * 3, 5, 95), y: clamp(playerFieldPos(att, shooter, true).y, 30, 70) };
  segments.push({ x0: ppos.x, y0: ppos.y, x1: spos.x, y1: spos.y, dur: 0.15, kind: 'pass', side: att.side, fromId: passer.id, toId: shooter.id });
  state.ball = spos;
  return resolveShot(state, att, def, events, segments, shooter, 0.03 + smAtt.chance * 0.3, false, passer);
}

// ---------- Suavização da animação da bola ----------
// Velocidade da bola por tipo de lance (unidades do campo por tick).
// Ações são rápidas; a sobra do tick vira "domínio" no pé de quem recebe.
const SEG_SPEED: Record<BallSegment['kind'], number> = {
  shot: 330, clearance: 250, cross: 210, reset: 230, pass: 175, dribble: 60, idle: 45, hold: 1,
};

// Emenda os segmentos (fim de um = início do próximo), dá duração real a
// cada lance pela distância/velocidade e preenche o resto do tick com a
// bola dominada no pé do jogador que recebeu (kind 'hold').
function smoothSegments(start: { x: number; y: number }, raw: BallSegment[]): BallSegment[] {
  const chained: BallSegment[] = [];
  let cur = { ...start };
  for (const seg of raw) {
    const gap = Math.hypot(seg.x0 - cur.x, seg.y0 - cur.y);
    if (gap > 2) {
      // Teleporte vira um passe visível até o ponto do lance
      chained.push({ x0: cur.x, y0: cur.y, x1: seg.x0, y1: seg.y0, dur: 0.1, kind: 'pass', side: seg.side, toId: seg.fromId ?? seg.toId });
      chained.push({ ...seg });
    } else {
      chained.push({ ...seg, x0: cur.x, y0: cur.y });
    }
    cur = { x: seg.x1, y: seg.y1 };
  }
  if (!chained.length) {
    chained.push({ x0: start.x, y0: start.y, x1: clamp(start.x + (rnd() * 16 - 8), 8, 92), y1: clamp(start.y + (rnd() * 16 - 8), 10, 90), dur: 1, kind: 'idle' });
  }
  // Duração de cada lance pela distância percorrida
  let total = 0;
  for (const s of chained) {
    s.dur = Math.max(0.05, Math.hypot(s.x1 - s.x0, s.y1 - s.y0) / SEG_SPEED[s.kind]);
    total += s.dur;
  }
  if (total >= 1) {
    // Minuto muito movimentado: comprime proporcionalmente
    for (const s of chained) s.dur /= total;
    return chained;
  }
  // Sobra do tick distribuída como pausas de domínio após cada recepção
  const receivers = chained.filter(s => s.toId !== undefined).length;
  if (!receivers) {
    chained[chained.length - 1].dur += 1 - total;
    return chained;
  }
  const each = (1 - total) / receivers;
  const out: BallSegment[] = [];
  for (const s of chained) {
    out.push(s);
    if (s.toId !== undefined) {
      out.push({ x0: s.x1, y0: s.y1, x1: s.x1, y1: s.y1, dur: each, kind: 'hold', side: s.side, toId: s.toId });
    }
  }
  return out;
}

// ---------- Tick principal: 1 minuto ----------

export function stepMinute(state: MatchState): MinuteResult {
  __currentRng = state.rng;
  state.minute++;
  const minute = state.minute;
  const events: MatchEvent[] = [];
  const segments: BallSegment[] = [];
  let goalScored: Side | null = null;

  if (minute === 1) {
    state.phase = 'FIRST_HALF';
    events.push({ minute, type: 'KICKOFF', side: null, text: '🏁 Bola rolando! Começa a partida!' });
  }
  if (minute === 46) {
    state.phase = 'SECOND_HALF';
    events.push({ minute, type: 'KICKOFF', side: null, text: '🏁 Bola rolando para o segundo tempo!' });
    state.ball = { x: 50, y: 50 };
  }

  const ballStart = { x: state.ball.x, y: state.ball.y };

  const H = strengths(state.home, minute);
  const A = strengths(state.away, minute);
  const smH = shoutMods(state.home, minute);
  const smA = shoutMods(state.away, minute);

  // ---- Posse do minuto ----
  const hMid = Math.pow(Math.max(20, H.mid), 1.35);
  const aMid = Math.pow(Math.max(20, A.mid), 1.35);
  let pHome = hMid / (hMid + aMid) + 0.03 + smH.poss - smA.poss;
  pHome = clamp(pHome, 0.15, 0.85);
  const possession: Side = rnd() < pHome ? 'home' : 'away';
  const att = possession === 'home' ? state.home : state.away;
  const def = possession === 'home' ? state.away : state.home;
  const smAtt = possession === 'home' ? smH : smA;
  const smDef = possession === 'home' ? smA : smH;
  att.stats.possessionMin++;
  state.lastPossession = possession;

  // ---- Passes de construção ----
  const passAvg = fieldPlayers(att).reduce((a, p) => a + p.attrs.shortPass, 0) / Math.max(1, fieldPlayers(att).length);
  const passCount = 3 + Math.floor(rnd() * 5);
  const passAcc = clamp(0.72 + (passAvg - 55) * 0.004, 0.65, 0.94);
  for (let i = 0; i < passCount; i++) {
    const passer = pickByZone(att, ['DEF', 'MID', 'ATK'], p => p.attrs.shortPass);
    if (rnd() < passAcc) { passer.stats.passes++; att.stats.passes++; }
    else { passer.stats.passesMissed++; att.stats.passesMissed++; }
  }

  // Construção: a bola circula entre jogadores reais do time com a posse
  const dir = possession === 'home' ? 1 : -1;
  const outfield = fieldPlayers(att).filter(p => zoneFromTacY(p.tacY) !== 'GK');
  if (outfield.length) {
    let holder = weightedPick(outfield, p => p.attrs.shortPass);
    let from = playerFieldPos(att, holder, true);
    // A bola chega ao primeiro homem
    segments.push({ x0: state.ball.x, y0: state.ball.y, x1: from.x, y1: from.y, dur: 0.1, kind: 'pass', side: possession, toId: holder.id });
    const touches = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < touches; i++) {
      const candidates = outfield.filter(p => p.id !== holder.id);
      if (!candidates.length) break;
      const hx = from.x;
      // Prefere companheiros mais adiantados no campo
      const next = weightedPick(candidates, p => {
        const pos = playerFieldPos(att, p, true);
        return 30 + Math.max(0, (pos.x - hx) * dir) * 2 + p.attrs.shortPass * 0.2;
      });
      const to = playerFieldPos(att, next, true);
      segments.push({ x0: from.x, y0: from.y, x1: to.x, y1: to.y, dur: 0.1, kind: 'pass', side: possession, fromId: holder.id, toId: next.id });
      holder = next;
      from = to;
    }
    state.ball = { x: from.x, y: from.y };
  }

  // ---- Chance de ataque ----
  const ratio = Math.max(20, possession === 'home' ? H.atk : A.atk) / Math.max(20, possession === 'home' ? A.def : H.def);
  let chanceP = 0.30 * Math.pow(ratio, 1.15) + smAtt.chance + smDef.chance * 0.5;
  chanceP = clamp(chanceP, 0.08, 0.55);

  if (rnd() < chanceP) {
    goalScored = resolveAttack(state, att, def, events, segments, smAtt);
  }

  // ---- Faltas fora de lances de ataque ----
  if (rnd() < 0.10) {
    const side: Side = rnd() < 0.5 ? 'home' : 'away';
    const team = side === 'home' ? state.home : state.away;
    handleDiscipline(state, team, events, shoutMods(team, minute).cardRisk);
  }

  // ---- Lesões ----
  if (rnd() < 0.0045) {
    const side: Side = rnd() < 0.5 ? 'home' : 'away';
    const team = side === 'home' ? state.home : state.away;
    const victims = fieldPlayers(team).filter(p => !p.injured);
    if (victims.length) {
      const victim = pick(victims);
      victim.injured = true;
      events.push({ minute, type: 'INJURY', side, text: T.injury(victim.name), playerId: victim.id, isKey: true });
    }
  }

  // ---- Stamina ----
  for (const team of [state.home, state.away]) {
    const sm = shoutMods(team, minute);
    for (const p of fieldPlayers(team)) {
      const isGK = zoneFromTacY(p.tacY) === 'GK';
      const base = isGK ? 0.15 : 0.62;
      const fitness = (p.attrs.pace + p.attrs.agility) / 2;
      const drain = base * (1.15 - fitness * 0.003) + (isGK ? 0 : sm.drain);
      p.stamina = clamp(p.stamina - drain, 0, 100);
    }
  }

  // ---- Fases ----
  let phase: MinuteResult['phase'] = state.phase as MinuteResult['phase'];
  if (minute === 45) {
    state.phase = 'HALFTIME';
    phase = 'HALFTIME';
    events.push({ minute, type: 'HALFTIME', side: null, text: '⏸️ Fim do primeiro tempo!' });
    // Recuperação parcial no intervalo
    for (const team of [state.home, state.away]) {
      for (const p of team.players) p.stamina = clamp(p.stamina + 12, 0, 100);
      team.shout = null;
    }
  } else if (minute >= 90) {
    state.phase = 'FULLTIME';
    phase = 'FULLTIME';
    events.push({ minute, type: 'FULLTIME', side: null, text: '🏁 FIM DE JOGO!' });
  }

  state.events.push(...events);

  // Suaviza a animação: segmentos emendados, sem congelar nem teleportar
  const smoothed = smoothSegments(ballStart, segments);
  const lastSeg = smoothed[smoothed.length - 1];
  state.ball = { x: lastSeg.x1, y: lastSeg.y1 };

  return { minute, events, segments: smoothed, possession, goalScored, phase };
}

// IA de substituição para o lado controlado pelo computador (chamada pela UI)
export function runAiForSide(state: MatchState, side: Side) {
  __currentRng = state.rng;
  if ([58, 62, 68, 74, 80].includes(state.minute)) {
    aiSubs(state, side);
  }
}


// Linha de estatística por jogador para persistência (artilharia/assistências).
// Puro (sem dependências de servidor) para poder rodar no cliente e no headless.
export type PlayerStatLine = { playerId: number; teamId: number; goals: number; assists: number };

// Coleta gols/assistências de quem entrou em campo (titular ou que estava em campo
// ao fim). Reservas que nunca jogaram são ignorados => não contam como "jogo".
export function collectPlayerStatLines(home: SimTeam, away: SimTeam): PlayerStatLine[] {
  const rows: PlayerStatLine[] = [];
  for (const team of [home, away]) {
    for (const p of team.players) {
      if (!p.starter && !p.onField) continue;
      rows.push({ playerId: p.id, teamId: team.id, goals: p.stats.goals, assists: p.stats.assists });
    }
  }
  return rows;
}

// Posse (%) para exibição
export function possessionPct(state: MatchState): { home: number; away: number } {
  const h = state.home.stats.possessionMin;
  const a = state.away.stats.possessionMin;
  const total = Math.max(1, h + a);
  const hp = Math.round((h / total) * 100);
  return { home: hp, away: 100 - hp };
}
