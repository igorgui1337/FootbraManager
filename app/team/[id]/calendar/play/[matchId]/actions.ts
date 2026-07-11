'use server';

import prisma from '../../../../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { generateRandomNews } from '../../../../../../../lib/eventGenerator';

export async function finishMatch(matchId: number, homeScore: number, awayScore: number, teamId: number) {
  await prisma.match.update({
    where: { id: matchId },
    data: {
      homeScore,
      awayScore,
      played: true
    }
  });

  // Gera eventos aleatórios e notícias após o jogo
  await generateRandomNews(teamId);

  revalidatePath(`/team/${teamId}/calendar`);
}
