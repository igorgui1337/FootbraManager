'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

export type LineupSlot = { playerId: number; x: number; y: number };

export async function saveTactics(teamId: number, formation: string, lineup: LineupSlot[]) {
  if (lineup.length !== 11) {
    return { ok: false, error: 'A escalação precisa ter exatamente 11 jogadores em campo.' };
  }

  await prisma.teamTactics.upsert({
    where: { teamId },
    update: { formation, lineupJson: JSON.stringify(lineup) },
    create: { teamId, formation, lineupJson: JSON.stringify(lineup) },
  });

  revalidatePath(`/team/${teamId}/tactics`);
  return { ok: true };
}
