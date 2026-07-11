'use server';
import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';

const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

export async function buyPlayer(playerId: number, buyerTeamId: number, proposedWage: number) {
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

      // Regra de negociação de salário: exige 10% de aumento no mínimo
      const minWage = contract.wage * 1.1;
      if (proposedWage < minWage) {
        throw new Error("O jogador recusou sua oferta salarial. Ele exige pelo menos " + formatCurrency(minWage));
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

      // 3. Transferir o contrato e atualizar o salário
      await tx.playerContract.update({
        where: { playerId },
        data: { 
          teamId: buyerTeamId,
          wage: proposedWage
        }
      });

      // 4. Registrar Transações
      await tx.transaction.create({
        data: {
          teamId: buyerTeamId,
          type: "EXPENSE",
          description: `Contratação de ${contract.player.name}`,
          amount: price
        }
      });

      await tx.transaction.create({
        data: {
          teamId: sellerTeamId,
          type: "INCOME",
          description: `Venda de ${contract.player.name}`,
          amount: price
        }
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
