'use server';

import prisma from '../../../lib/prisma';
import { generateRandomNews } from '../../../lib/eventGenerator';
import { createSaveAndCalendar } from '../../../lib/calendarGenerator';
import { resolvePendingOffers } from '../../../lib/transferResolver';
import { maybeGenerateIncomingOffer } from '../../../lib/incomingOffers';
import { clampMorale, MORALE_NEUTRAL } from '../../../lib/morale';
import { revalidatePath } from 'next/cache';

export async function advanceTime(teamId: number) {
  // Bloqueio: decisão pendente na caixa de entrada trava o tempo (estilo Football Manager)
  const pendingDecision = await prisma.news.findFirst({
    where: { teamId, requiresDecision: true, decisionTaken: null }
  });

  if (pendingDecision) {
    return {
      status: 'PENDING_DECISION',
      message: 'Você tem uma decisão pendente na caixa de entrada. Resolva-a antes de avançar o tempo.',
      daysAdvanced: 0,
      newDate: null as string | null
    };
  }

  // Encontra o Save (ou cria save + calendário na primeira vez,
  // caso o usuário avance o tempo antes de abrir a página do Calendário)
  const save = await createSaveAndCalendar(teamId);

  if (!save) return { status: 'ERROR', message: 'Save não encontrado', daysAdvanced: 0, newDate: null as string | null };

  let currentDate = new Date(save.gameDate);
  let daysAdvanced = 0;
  let status = 'ADVANCED';
  let message = '';

  // Busca os jogos não jogados do time
  const upcomingMatches = await prisma.match.findMany({
    where: {
      saveGameId: save.id,
      OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }],
      played: false
    },
    orderBy: { date: 'asc' }
  });

  const nextMatchDate = upcomingMatches.length > 0 && upcomingMatches[0].date
    ? new Date(upcomingMatches[0].date)
    : null;

  // Bloqueio: se o próximo jogo é HOJE (ou ficou para trás sem ser disputado),
  // o tempo trava até a partida ser jogada.
  if (nextMatchDate && nextMatchDate.toISOString().split('T')[0] <= currentDate.toISOString().split('T')[0]) {
    return {
      status: 'MATCH_DAY',
      message: 'Hoje é dia de jogo! Você precisa disputar a partida antes de avançar o tempo.',
      daysAdvanced: 0,
      newDate: null as string | null
    };
  }

  // Loop de até 7 dias para evitar travar. O jogo avança de semana em semana no máximo.
  while (daysAdvanced < 7) {
    currentDate.setDate(currentDate.getDate() + 1);
    daysAdvanced++;

    // Verifica se hoje é dia de jogo
    if (nextMatchDate && currentDate.toISOString().split('T')[0] === nextMatchDate.toISOString().split('T')[0]) {
      status = 'MATCH_DAY';
      message = 'Hoje é dia de jogo! Prepare sua equipe.';
      break;
    }

    // Respostas de clubes a propostas de transferência pendentes
    const offerResolved = await resolvePendingOffers(teamId, currentDate);
    if (offerResolved) {
      status = 'NEWS';
      message = 'Resposta de proposta de transferência na caixa de entrada!';
      break;
    }

    // Mercado vivo: um clube pode fazer proposta por um jogador SEU
    const incomingOffer = await maybeGenerateIncomingOffer(teamId, currentDate);
    if (incomingOffer) {
      status = 'PENDING_DECISION';
      message = '💰 Um clube fez uma proposta oficial por um dos seus jogadores! Responda na caixa de entrada.';
      break;
    }

    // Gera eventos aleatórios (chance reduzida por ser diário)
    const generated = await generateRandomNews(teamId, true); // true = daily chance

    if (generated === 'DECISION') {
      status = 'PENDING_DECISION';
      message = 'Um acontecimento exige sua decisão! Confira a caixa de entrada.';
      break;
    }
    if (generated === 'NEWS') {
      status = 'NEWS';
      message = 'Você tem uma nova mensagem na caixa de entrada.';
      break;
    }
  }

  // Treino semanal: aplica o foco escolhido pelo Mister
  await applyTraining(teamId, save.trainingFocus, daysAdvanced);

  // Drift diário de moral: tende lentamente de volta ao neutro (70).
  // Assim, brigas e euforias não duram a temporada inteira.
  await driftSquadMorale(teamId, daysAdvanced);

  // Atualiza o save com a nova data
  await prisma.saveGame.update({
    where: { id: save.id },
    data: { gameDate: currentDate }
  });

  revalidatePath(`/team/${teamId}`);

  return { status, message, daysAdvanced, newDate: currentDate.toISOString() };
}

// Foco de treino → atributos afetados
const TRAINING_MAP: Record<string, string[]> = {
  ataque: ['finishing', 'dribbling'],
  passe: ['shortPass', 'longPass'],
  fisico: ['pace', 'agility'],
  defesa: ['heading', 'mentality'],
};

// Aplica o treino da semana: jovens evoluem mais rápido; risco pequeno de lesão.
async function applyTraining(teamId: number, focus: string | null, days: number) {
  if (!focus || days <= 0) return;
  const attrs = TRAINING_MAP[focus];
  if (!attrs) return;

  const contracts = await prisma.playerContract.findMany({
    where: { teamId },
    include: { player: { include: { attributes: true } } },
  });
  if (!contracts.length) return;

  // 2-3 jogadores se destacam no treino da semana
  const shuffled = [...contracts].sort(() => Math.random() - 0.5);
  const trainees = shuffled.slice(0, 2 + Math.floor(Math.random() * 2));

  for (const c of trainees) {
    const a = c.player.attributes;
    if (!a) continue;
    const age = c.player.age ?? 27;
    const gainChance = age <= 23 ? 0.6 : age <= 29 ? 0.4 : 0.2;
    if (Math.random() > gainChance) continue;

    const attr = attrs[Math.floor(Math.random() * attrs.length)];
    const current = (a as any)[attr] as number;
    const data: Record<string, number> = { [attr]: Math.min(95, current + 1) };
    // Jovem pode converter treino em OVR
    if (age <= 23 && Math.random() < 0.3) data.overall = Math.min(95, a.overall + 1);
    await prisma.playerAttributes.update({ where: { id: a.id }, data });
  }

  // Risco de lesão em treino puxado (3%)
  if (Math.random() < 0.03) {
    const victim = shuffled[0];
    if (victim.player.attributes) {
      await prisma.playerAttributes.update({
        where: { id: victim.player.attributes.id },
        data: {
          overall: Math.max(30, victim.player.attributes.overall - 2),
          morale: clampMorale(victim.player.attributes.morale - 8),
        },
      });
      await prisma.news.create({
        data: {
          teamId, type: 'INJURY', playerId: victim.playerId,
          title: `🚑 ${victim.player.name} se lesiona no treino`,
          content: `O treino com foco em ${focus} cobrou seu preço: ${victim.player.name} sentiu e ficará fora de ritmo por um tempo.`,
        },
      });
    }
  }
}

async function driftSquadMorale(teamId: number, days: number) {
  if (days <= 0) return;

  const contracts = await prisma.playerContract.findMany({
    where: { teamId },
    include: { player: { include: { attributes: true } } }
  });

  // ~1 ponto de aproximação ao neutro a cada 2 dias
  const step = Math.max(1, Math.floor(days / 2));

  for (const c of contracts) {
    const attrs = c.player.attributes;
    if (!attrs || attrs.morale === MORALE_NEUTRAL) continue;

    const direction = attrs.morale > MORALE_NEUTRAL ? -1 : 1;
    const distance = Math.abs(attrs.morale - MORALE_NEUTRAL);
    const delta = direction * Math.min(step, distance);

    await prisma.playerAttributes.update({
      where: { id: attrs.id },
      data: { morale: clampMorale(attrs.morale + delta) }
    });
  }
}
