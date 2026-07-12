'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { createSaveAndCalendar } from '../../../../lib/calendarGenerator';

export async function manualSaveGame(teamId: number) {
  try {
    // Garante que o save exista COM calendário (nunca cria save vazio)
    const save = await createSaveAndCalendar(teamId);

    await prisma.saveGame.update({
      where: { id: save.id },
      data: { currentDate: new Date() }
    });

    revalidatePath('/load-game');
    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
