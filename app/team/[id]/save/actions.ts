'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

export async function manualSaveGame(teamId: number) {
  try {
    const save = await prisma.saveGame.findUnique({
      where: { teamId }
    });

    if (save) {
      await prisma.saveGame.update({
        where: { teamId },
        data: { currentDate: new Date() }
      });
    } else {
      await prisma.saveGame.create({
        data: {
          teamId,
          userTeamId: teamId
        }
      });
    }

    revalidatePath('/load-game');
    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
