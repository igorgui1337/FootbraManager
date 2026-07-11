'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

export async function markAllNewsAsRead(teamId: number) {
  await prisma.news.updateMany({
    where: { teamId, isRead: false },
    data: { isRead: true }
  });
  revalidatePath(`/team/${teamId}/news`);
  revalidatePath(`/team/${teamId}`); // Atualiza o layout também para sumir a bolinha (se houver)
}
