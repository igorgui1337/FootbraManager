'use server';
import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

export async function buyPlayer(playerId: number, buyerTeamId: number) {
  try {
    return await prisma.$transaction(async (tx) => {
      const contract = await tx.playerContract.findUnique({
        where: { playerId },
        include: { player: true }
      });
      if (!contract) throw new Error("Contrato não encontrado");
      
      const buyerTeam = await tx.team.findUnique({ where: { id: buyerTeamId } });
      if (!buyerTeam) throw new Error("Time comprador não encontrado");

      const price = contract.value;
      if (buyerTeam.budget < price) {
        throw new Error("Orçamento insuficiente");
      }

      const sellerTeamId = contract.teamId;

      // 1. Deduzir orçamento do comprador
      await tx.team.update({
        where: { id: buyerTeamId },
        data: { budget: { decrement: price } }
      });

      // 2. Adicionar orçamento ao vendedor
      await tx.team.update({
        where: { id: sellerTeamId },
        data: { budget: { increment: price } }
      });

      // 3. Transferir o contrato
      await tx.playerContract.update({
        where: { playerId },
        data: { teamId: buyerTeamId }
      });

      revalidatePath(`/team/${buyerTeamId}/market`);
      revalidatePath(`/team/${buyerTeamId}/finances`);
      revalidatePath(`/team/${buyerTeamId}/tactics`);
      revalidatePath(`/team/${buyerTeamId}`);

      return { success: true, message: "Transferência concluída com sucesso!" };
    });
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
