'use server';

import prisma from '../../../lib/prisma';
import { revalidatePath } from 'next/cache';

const VALID_FOCUS = ['ataque', 'passe', 'fisico', 'defesa'];

// Define (ou remove) o foco de treino semanal do elenco.
// O efeito é aplicado a cada avanço de tempo (timeActions.applyTraining).
export async function setTrainingFocus(teamId: number, focus: string | null) {
  if (focus !== null && !VALID_FOCUS.includes(focus)) {
    return { success: false, message: 'Foco de treino inválido.' };
  }

  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  if (!save) return { success: false, message: 'Save não encontrado.' };

  await prisma.saveGame.update({
    where: { id: save.id },
    data: { trainingFocus: focus },
  });

  revalidatePath(`/team/${teamId}`);
  return {
    success: true,
    message: focus ? `Semana de treinos focada em ${focus}!` : 'Treinos voltam ao padrão.',
  };
}
