'use server';

import prisma from '../../../lib/prisma';
import { generateRandomNews } from '../../../lib/eventGenerator';
import { revalidatePath } from 'next/cache';

export async function advanceTime(teamId: number) {
  // Encontra o Save
  const save = await prisma.saveGame.findFirst({
    where: { userTeamId: teamId }
  });

  if (!save) return { status: 'ERROR', message: 'Save não encontrado' };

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

    // Gera eventos aleatórios (chance reduzida por ser diário)
    // eventGenerator estava 40% por evento. Vamos diminuir para 5% diário
    const newsGenerated = await generateRandomNews(teamId, true); // true = daily chance

    if (newsGenerated) {
      status = 'NEWS';
      message = 'Você tem uma nova mensagem na caixa de entrada.';
      break;
    }
  }

  // Atualiza o save com a nova data
  await prisma.saveGame.update({
    where: { id: save.id },
    data: { gameDate: currentDate }
  });

  revalidatePath(`/team/${teamId}`);
  
  return { status, message, daysAdvanced, newDate: currentDate.toISOString() };
}
