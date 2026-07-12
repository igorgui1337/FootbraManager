'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { STADIUM_LEVELS, stadiumInfo, TICKET_MIN, TICKET_MAX } from '../../../../lib/stadium';

// Define o preço do ingresso (afeta o público dos jogos em casa)
export async function setTicketPrice(teamId: number, price: number) {
  const clamped = Math.max(TICKET_MIN, Math.min(TICKET_MAX, Math.round(price)));
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  if (!save) return { success: false, message: 'Save não encontrado.' };

  await prisma.saveGame.update({
    where: { id: save.id },
    data: { ticketPrice: clamped },
  });

  revalidatePath(`/team/${teamId}/finances`);
  return { success: true, message: `Ingresso ajustado para $${clamped}.` };
}

// Amplia o estádio para o próximo nível (custa orçamento)
export async function upgradeStadium(teamId: number) {
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!save || !team) return { success: false, message: 'Save não encontrado.' };

  const current = stadiumInfo(save.stadiumLevel);
  if (current.upgradeCost === null) {
    return { success: false, message: 'O estádio já está no nível máximo!' };
  }
  if (team.budget < current.upgradeCost) {
    return { success: false, message: 'Orçamento insuficiente para a obra.' };
  }

  const next = STADIUM_LEVELS[save.stadiumLevel]; // próximo nível (index = level atual)

  await prisma.$transaction([
    prisma.team.update({ where: { id: teamId }, data: { budget: { decrement: current.upgradeCost } } }),
    prisma.transaction.create({
      data: { teamId, type: 'EXPENSE', amount: current.upgradeCost, description: `Ampliação do estádio: ${next.name}` },
    }),
    prisma.saveGame.update({
      where: { id: save.id },
      data: { stadiumLevel: next.level, stadiumCapacity: next.capacity },
    }),
    prisma.news.create({
      data: {
        teamId, type: 'BOARD',
        title: `🏗️ Obras concluídas: bem-vindos à ${next.name}!`,
        content: `O estádio foi ampliado para ${next.capacity.toLocaleString('pt-BR')} lugares. Mais torcida, mais renda — e mais pressão por resultados, Mister.`,
      },
    }),
  ]);

  revalidatePath(`/team/${teamId}/finances`);
  return { success: true, message: `Estádio ampliado para ${next.capacity.toLocaleString('pt-BR')} lugares!` };
}
