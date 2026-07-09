'use server';

import prisma from '../../../../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

export async function finishMatch(matchId: number, homeScore: number, awayScore: number, teamId: number) {
  await prisma.match.update({
    where: { id: matchId },
    data: {
      homeScore,
      awayScore,
      played: true
    }
  });

  revalidatePath(`/team/${teamId}/calendar`);
}
