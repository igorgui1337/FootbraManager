'use server';

import prisma from '../../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { clampMorale } from '../../../../../lib/morale';
import { getRenewalTerms } from '../../../../../lib/transferEngine';

const fmt = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

export type TalkKind = 'PRAISE' | 'DEMAND' | 'PROMISE';

// ---------- Conversa individual (1x por 5 dias de jogo por jogador) ----------
export async function talkToPlayer(teamId: number, playerId: number, kind: TalkKind) {
  const player = await prisma.player.findUnique({
    where: { id: playerId },
    include: { attributes: true, contract: true },
  });
  if (!player?.attributes || player.contract?.teamId !== teamId) {
    return { success: false, message: 'Jogador não encontrado no seu elenco.' };
  }

  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  if (!save) return { success: false, message: 'Save não encontrado.' };

  // Cooldown: última conversa registrada no payload da notícia de log
  const lastTalk = await prisma.news.findFirst({
    where: { teamId, eventKey: `TALK:${playerId}` },
    orderBy: { id: 'desc' },
  });
  if (lastTalk?.payloadJson) {
    const lastDate = new Date(JSON.parse(lastTalk.payloadJson).gameDate);
    const diffDays = (save.gameDate.getTime() - lastDate.getTime()) / 86_400_000;
    if (diffDays < 5) {
      return { success: false, message: `${player.name} precisa de um tempo. Converse de novo em ${Math.ceil(5 - diffDays)} dia(s) de jogo.` };
    }
  }

  const morale = player.attributes.morale;
  let moraleDelta = 0;
  let mentalityDelta = 0;
  let message = '';

  if (kind === 'PRAISE') {
    if (morale >= 88 && Math.random() < 0.35) {
      moraleDelta = -2;
      message = `${player.name} já estava nas nuvens — o elogio soou como acomodação. (moral -2)`;
    } else {
      moraleDelta = 6;
      message = `${player.name} saiu da conversa motivado! (moral +6)`;
    }
  } else if (kind === 'DEMAND') {
    if (morale <= 50) {
      moraleDelta = -6;
      message = `Cobrar um jogador em baixa foi arriscado: ${player.name} se fechou ainda mais. (moral -6)`;
    } else {
      moraleDelta = -3;
      mentalityDelta = 1;
      message = `${player.name} engoliu seco, mas entendeu o recado. (moral -3, mentalidade +1)`;
    }
  } else {
    // PROMISE: prometer protagonismo
    moraleDelta = 9;
    message = `${player.name} se sentiu peça-chave do projeto! (moral +9) Cuidado: banco prolongado agora vai doer em dobro.`;
  }

  const data: Record<string, number> = { morale: clampMorale(morale + moraleDelta) };
  if (mentalityDelta) data.mentality = Math.min(95, player.attributes.mentality + mentalityDelta);
  await prisma.playerAttributes.update({ where: { id: player.attributes.id }, data });

  // Log da conversa (também serve de cooldown)
  await prisma.news.create({
    data: {
      teamId, type: 'DRAMA', playerId, isRead: true,
      eventKey: `TALK:${playerId}`,
      payloadJson: JSON.stringify({ gameDate: save.gameDate.toISOString(), kind }),
      title: `🗣️ Conversa com ${player.name}`,
      content: message,
    },
  });

  revalidatePath(`/team/${teamId}/player/${playerId}`);
  return { success: true, message };
}

// ---------- Renovação de contrato ----------
export async function renewContract(teamId: number, playerId: number) {
  const player = await prisma.player.findUnique({
    where: { id: playerId },
    include: { attributes: true, contract: true },
  });
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  if (!player?.contract || player.contract.teamId !== teamId || !team || !save) {
    return { success: false, message: 'Jogador não encontrado no seu elenco.' };
  }

  const morale = player.attributes?.morale ?? 70;
  if (morale < 40) {
    if (player.attributes) {
      await prisma.playerAttributes.update({
        where: { id: player.attributes.id },
        data: { morale: clampMorale(morale - 2) },
      });
    }
    revalidatePath(`/team/${teamId}/player/${playerId}`);
    return { success: false, message: `${player.name} está insatisfeito e recusou negociar a renovação agora. Melhore a moral dele primeiro.` };
  }

  const { newWage, signingBonus } = getRenewalTerms(player.contract.wage, morale, player.age ?? null);
  if (team.budget < signingBonus) {
    return { success: false, message: `Orçamento insuficiente para as luvas (${fmt(signingBonus)}).` };
  }

  const newEnd = new Date(save.gameDate);
  newEnd.setFullYear(newEnd.getFullYear() + 3);
  newEnd.setMonth(5, 30); // 30 de junho

  await prisma.$transaction([
    prisma.playerContract.update({
      where: { id: player.contract.id },
      data: { wage: newWage, endDate: newEnd.toISOString() },
    }),
    prisma.team.update({ where: { id: teamId }, data: { budget: { decrement: signingBonus } } }),
    prisma.transaction.create({
      data: { teamId, type: 'EXPENSE', amount: signingBonus, description: `Luvas de renovação: ${player.name}` },
    }),
    ...(player.attributes ? [prisma.playerAttributes.update({
      where: { id: player.attributes.id },
      data: { morale: clampMorale(morale + 6) },
    })] : []),
    prisma.news.create({
      data: {
        teamId, type: 'TRANSFER', playerId, isRead: true,
        title: `✍️ ${player.name} renovou até ${newEnd.getFullYear()}`,
        content: `Novo salário: ${fmt(newWage)}/mês + ${fmt(signingBonus)} de luvas. O jogador saiu da assinatura sorrindo (moral +6).`,
      },
    }),
  ]);

  revalidatePath(`/team/${teamId}/player/${playerId}`);
  revalidatePath(`/team/${teamId}/finances`);
  return { success: true, message: `${player.name} renovou até 30/06/${newEnd.getFullYear()}!` };
}
