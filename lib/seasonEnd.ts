// ============================================================
// Fim de temporada: chamado após a última rodada ser jogada.
// - Classificação final + premiação por posição
// - Humor da torcida reage à campanha
// - Envelhecimento e evolução/declínio do elenco
// - Contratos vencidos: jogadores saem de graça
// - Categoria de base revela promessas
// - Novo calendário e nova temporada
// ============================================================

import prisma from './prisma';
import { generateCalendar } from './calendarGenerator';
import { clampFanMood } from './stadium';
import { type Rng, DEFAULT_RNG } from './rng';

const fmt = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

const YOUTH_FIRST = ['Juninho', 'Pedrinho', 'Cauã', 'Vitinho', 'Luquinha', 'Dudu', 'Matheuzinho', 'Kayke', 'Ryan', 'Enzo'];
const YOUTH_LAST = ['da Silva', 'Souza', 'Oliveira', 'Santos', 'Ferreira', 'Costa', 'Ribeiro', 'Almeida', 'Gomes', 'Martins'];
// Posições canônicas (6). Pesos aproximam a composição real de um elenco.
const POSITIONS = ['Goalkeeper', 'Defender', 'Defender', 'Fullback', 'Midfielder', 'Midfielder', 'Winger', 'Attacker'];

function prizeForPosition(pos: number, totalTeams: number): number {
  if (pos === 1) return 40_000_000;
  if (pos === 2) return 25_000_000;
  if (pos === 3) return 18_000_000;
  if (pos === 4) return 12_000_000;
  if (pos <= Math.ceil(totalTeams / 2)) return 8_000_000;
  return 4_000_000;
}

// Retorna true se a temporada terminou e a virada foi processada.
export async function processSeasonEndIfOver(saveGameId: string, teamId: number, rng: Rng = DEFAULT_RNG): Promise<boolean> {
  const remaining = await prisma.match.count({
    where: { saveGameId, played: false },
  });
  if (remaining > 0) return false;

  const save = await prisma.saveGame.findUnique({ where: { id: saveGameId } });
  if (!save) return false;

  // ---------- Classificação final ----------
  const matches = await prisma.match.findMany({
    where: { saveGameId, played: true },
    include: { homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } },
  });
  if (!matches.length) return false;

  const table = new Map<number, { name: string; pts: number; gd: number; gf: number }>();
  const ensure = (id: number, name: string) => {
    if (!table.has(id)) table.set(id, { name, pts: 0, gd: 0, gf: 0 });
    return table.get(id)!;
  };
  for (const m of matches) {
    if (m.homeScore === null || m.awayScore === null) continue;
    const h = ensure(m.homeTeamId, m.homeTeam.name);
    const a = ensure(m.awayTeamId, m.awayTeam.name);
    h.gf += m.homeScore; h.gd += m.homeScore - m.awayScore;
    a.gf += m.awayScore; a.gd += m.awayScore - m.homeScore;
    if (m.homeScore > m.awayScore) h.pts += 3;
    else if (m.homeScore < m.awayScore) a.pts += 3;
    else { h.pts += 1; a.pts += 1; }
  }

  const ranking = [...table.entries()]
    .sort((x, y) => y[1].pts - x[1].pts || y[1].gd - x[1].gd || y[1].gf - x[1].gf);
  const totalTeams = ranking.length;
  const userPos = ranking.findIndex(([id]) => id === teamId) + 1;
  const champion = ranking[0]?.[1].name ?? '—';
  const isChampion = ranking[0]?.[0] === teamId;

  // ---------- Premiação ----------
  const prize = prizeForPosition(userPos, totalTeams);
  await prisma.team.update({ where: { id: teamId }, data: { budget: { increment: prize } } });
  await prisma.transaction.create({
    data: {
      teamId, type: 'INCOME', amount: prize,
      description: `Premiação da temporada ${save.season} (${userPos}º lugar)`,
    },
  });

  // ---------- Torcida reage à campanha ----------
  const moodShift = isChampion ? 20 : userPos <= 4 ? 10 : userPos > totalTeams - 3 ? -15 : 0;

  // ---------- Envelhecimento (liga inteira) + evolução do elenco do usuário ----------
  await prisma.player.updateMany({
    where: { age: { not: null } },
    data: { age: { increment: 1 } },
  });

  const contracts = await prisma.playerContract.findMany({
    where: { teamId },
    include: { player: { include: { attributes: true } } },
  });

  for (const c of contracts) {
    const attrs = c.player.attributes;
    const age = c.player.age ?? 27; // já incrementado acima? (findMany após updateMany: sim)
    if (!attrs) continue;
    const data: Record<string, number> = {};
    if (age <= 23) {
      data.overall = Math.min(95, attrs.overall + 2);
      data.pace = Math.min(95, attrs.pace + 1);
    } else if (age <= 29) {
      if (rng.next() < 0.5) data.overall = Math.min(95, attrs.overall + 1);
    } else if (age >= 31) {
      data.overall = Math.max(30, attrs.overall - 2);
      data.pace = Math.max(30, attrs.pace - 2);
    }
    if (Object.keys(data).length) {
      await prisma.playerAttributes.update({ where: { id: attrs.id }, data });
    }
  }

  // ---------- Contratos vencidos ----------
  const newSeasonStart = new Date(save.gameDate);
  newSeasonStart.setMonth(6, 1); // 1º de julho
  if (newSeasonStart <= save.gameDate) newSeasonStart.setFullYear(newSeasonStart.getFullYear() + 1);

  const leavers: string[] = [];
  for (const c of contracts) {
    if (c.endDate && new Date(c.endDate) <= newSeasonStart) {
      leavers.push(c.player.name);
      await prisma.playerContract.delete({ where: { id: c.id } });
    }
  }
  if (leavers.length) {
    await prisma.news.create({
      data: {
        teamId, type: 'TRANSFER',
        title: '📄 Contratos encerrados',
        content: `Fim de vínculo: ${leavers.join(', ')} ${leavers.length > 1 ? 'deixaram' : 'deixou'} o clube de graça. Renove contratos com antecedência na página do jogador!`,
      },
    });
  }

  // ---------- Base revela promessas ----------
  const youthCount = 1 + Math.floor(rng.next() * 2);
  const revealed: string[] = [];
  for (let i = 0; i < youthCount; i++) {
    const id = 90_000_000 + Math.floor(rng.next() * 9_999_999);
    const name = `${YOUTH_FIRST[Math.floor(rng.next() * YOUTH_FIRST.length)]} ${YOUTH_LAST[Math.floor(rng.next() * YOUTH_LAST.length)]}`;
    const position = POSITIONS[Math.floor(rng.next() * POSITIONS.length)];
    const rand = (lo: number, hi: number) => lo + Math.floor(rng.next() * (hi - lo + 1));
    const overall = rand(54, 68);
    try {
      await prisma.player.create({
        data: {
          id, name, age: rand(17, 18), nationality: 'Brazil', position,
          attributes: {
            create: {
              overall, morale: 80,
              finishing: rand(45, overall + 5), shortPass: rand(45, overall + 5),
              longPass: rand(45, overall + 5), dribbling: rand(45, overall + 8),
              pace: rand(55, 80), agility: rand(50, 78),
              mentality: rand(40, 65), heading: rand(40, overall),
            },
          },
          contract: {
            create: { teamId, wage: 2000, value: overall * 60_000 },
          },
        },
      });
      revealed.push(`${name} (${overall} OVR)`);
    } catch { /* colisão de id: ignora */ }
  }
  if (revealed.length) {
    await prisma.news.create({
      data: {
        teamId, type: 'EVOLUTION',
        title: '🌱 A base revelou novas promessas!',
        content: `Subiram para o elenco profissional: ${revealed.join(' e ')}. Lapide-os nos treinos e veja-os evoluir a cada temporada.`,
      },
    });
  }

  // ---------- Nova temporada ----------
  await prisma.match.deleteMany({ where: { saveGameId } });
  const matchesStart = new Date(newSeasonStart);
  matchesStart.setMonth(7, 1); // 1º de agosto
  matchesStart.setUTCHours(15, 0, 0, 0);
  await generateCalendar(saveGameId, teamId, matchesStart);

  await prisma.saveGame.update({
    where: { id: saveGameId },
    data: {
      season: save.season + 1,
      gameDate: newSeasonStart,
      fanMood: clampFanMood(save.fanMood + moodShift),
    },
  });

  await prisma.news.create({
    data: {
      teamId, type: 'BOARD',
      title: `🏆 Fim da temporada ${save.season}! ${isChampion ? 'SOMOS CAMPEÕES!' : `Campeão: ${champion}`}`,
      content: `Você terminou em ${userPos}º lugar entre ${totalTeams} clubes e o clube recebeu ${fmt(prize)} de premiação. ${isChampion ? 'A torcida está em festa e a diretoria, orgulhosa. ' : ''}A temporada ${save.season + 1} começa em ${newSeasonStart.toLocaleDateString('pt-BR')} — o novo calendário já está disponível. Boa sorte, Mister!`,
    },
  });

  return true;
}
