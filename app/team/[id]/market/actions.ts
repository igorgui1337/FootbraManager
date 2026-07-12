'use server';
import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { decidePlayerContract, PLAYER_REJECTION_LOCK_HOURS } from '../../../../lib/transferEngine';

const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

async function getGameDate(teamId: number): Promise<Date | null> {
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  return save ? new Date(save.gameDate) : null;
}

// ETAPA 1: enviar proposta ao clube vendedor (resposta chega no avanço do tempo)
export async function makeTransferOffer(playerId: number, buyerTeamId: number, offerValue: number) {
  try {
    if (!offerValue || offerValue <= 0) throw new Error('Informe um valor de proposta válido.');

    const gameDate = await getGameDate(buyerTeamId);
    if (!gameDate) throw new Error('Save não encontrado.');

    const contract = await prisma.playerContract.findUnique({
      where: { playerId },
      include: { player: true }
    });
    if (!contract) throw new Error('Contrato do jogador não encontrado.');
    if (contract.teamId === buyerTeamId) throw new Error('Esse jogador já é seu.');

    const buyerTeam = await prisma.team.findUnique({ where: { id: buyerTeamId } });
    if (!buyerTeam) throw new Error('Time comprador não encontrado.');
    if (buyerTeam.budget < offerValue) throw new Error('Orçamento insuficiente para essa proposta.');

    // Já existe negociação ativa por esse jogador?
    const active = await prisma.transferOffer.findFirst({
      where: {
        buyerTeamId,
        playerId,
        status: { in: ['PENDING_CLUB', 'COUNTER_OFFER', 'CLUB_ACCEPTED'] }
      }
    });
    if (active) throw new Error('Você já tem uma negociação em andamento por esse jogador.');

    // Trava de 72h após recusa do jogador
    const locked = await prisma.transferOffer.findFirst({
      where: { buyerTeamId, playerId, status: 'PLAYER_REJECTED', lockUntil: { gt: gameDate } }
    });
    if (locked && locked.lockUntil) {
      throw new Error(`O jogador recusou sua última proposta. Nova negociação só após ${new Date(locked.lockUntil).toLocaleDateString('pt-BR')}.`);
    }

    await prisma.transferOffer.create({
      data: {
        buyerTeamId,
        playerId,
        sellerTeamId: contract.teamId,
        offerValue,
        status: 'PENDING_CLUB',
        createdAtGame: gameDate
      }
    });

    revalidatePath(`/team/${buyerTeamId}/market`);
    return { success: true, message: `Proposta de ${formatCurrency(offerValue)} enviada por ${contract.player.name}. Avance o tempo para receber a resposta do clube.` };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

// ETAPA 1b: responder a contraproposta do clube (aceitar valor pedido ou desistir)
export async function respondCounterOffer(offerId: number, teamId: number, accept: boolean) {
  try {
    const offer = await prisma.transferOffer.findUnique({ where: { id: offerId } });
    if (!offer || offer.buyerTeamId !== teamId || offer.status !== 'COUNTER_OFFER' || !offer.counterValue) {
      throw new Error('Contraproposta não encontrada ou já resolvida.');
    }

    if (!accept) {
      await prisma.transferOffer.update({ where: { id: offerId }, data: { status: 'WITHDRAWN' } });
      revalidatePath(`/team/${teamId}/market`);
      return { success: true, message: 'Negociação encerrada.' };
    }

    const buyerTeam = await prisma.team.findUnique({ where: { id: teamId } });
    if (!buyerTeam || buyerTeam.budget < offer.counterValue) {
      throw new Error('Orçamento insuficiente para cobrir a contraproposta.');
    }

    await prisma.transferOffer.update({
      where: { id: offerId },
      data: { status: 'CLUB_ACCEPTED', agreedValue: offer.counterValue }
    });

    const player = await prisma.player.findUnique({ where: { id: offer.playerId } });
    await prisma.news.create({
      data: {
        teamId,
        type: 'TRANSFER',
        playerId: offer.playerId,
        eventKey: `offer:${offer.id}`,
        title: `Acordo fechado com o clube por ${player?.name || 'jogador'}`,
        content: `Você aceitou pagar ${formatCurrency(offer.counterValue)}. Agora negocie salário e tempo de contrato diretamente com o jogador aqui mesmo.`
      }
    });

    revalidatePath(`/team/${teamId}/market`);
    revalidatePath(`/team/${teamId}/news`);
    return { success: true, message: 'Contraproposta aceita! Agora negocie o contrato com o jogador.' };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

// ETAPA 2: negociar contrato com o jogador (janela separada). Resposta imediata.
export async function negotiateContract(offerId: number, teamId: number, proposedWage: number, contractYears: number) {
  try {
    if (!proposedWage || proposedWage <= 0) throw new Error('Informe um salário válido.');
    if (!contractYears || contractYears < 1 || contractYears > 5) throw new Error('Duração do contrato deve ser de 1 a 5 anos.');

    const gameDate = await getGameDate(teamId);
    if (!gameDate) throw new Error('Save não encontrado.');

    const offer = await prisma.transferOffer.findUnique({ where: { id: offerId } });
    if (!offer || offer.buyerTeamId !== teamId || offer.status !== 'CLUB_ACCEPTED' || !offer.agreedValue) {
      throw new Error('Negociação não está na fase de contrato.');
    }

    const player = await prisma.player.findUnique({
      where: { id: offer.playerId },
      include: { attributes: true, contract: true }
    });
    if (!player || !player.contract) throw new Error('Jogador não encontrado.');

    const morale = player.attributes?.morale ?? 70;
    const response = decidePlayerContract(proposedWage, contractYears, player.contract.wage, morale, player.age);

    if (!response.accepted) {
      // Recusa: trava novas negociações por 72h de tempo de jogo
      const lockUntil = new Date(gameDate);
      lockUntil.setHours(lockUntil.getHours() + PLAYER_REJECTION_LOCK_HOURS);

      await prisma.transferOffer.update({
        where: { id: offerId },
        data: { status: 'PLAYER_REJECTED', wage: proposedWage, contractYears, lockUntil }
      });

      await prisma.news.create({
        data: {
          teamId,
          type: 'TRANSFER',
          playerId: player.id,
          title: `${player.name} recusou seu contrato`,
          content: `${response.reason} O empresário do jogador encerrou as conversas: nova rodada de negociação só a partir de ${lockUntil.toLocaleDateString('pt-BR')} (72h).`
        }
      });

      revalidatePath(`/team/${teamId}/market`);
      revalidatePath(`/team/${teamId}/news`);
      return { success: false, rejected: true, message: response.reason };
    }

    // Aceitou: executa a transferência completa
    const fee = offer.agreedValue;

    await prisma.$transaction(async (tx: any) => {
      const buyerTeam = await tx.team.findUnique({ where: { id: teamId } });
      if (!buyerTeam || buyerTeam.budget < fee) throw new Error('Orçamento insuficiente para concluir a transferência.');

      await tx.team.update({ where: { id: teamId }, data: { budget: { decrement: fee } } });
      await tx.team.update({ where: { id: offer.sellerTeamId }, data: { budget: { increment: fee } } });

      const endDate = new Date(gameDate);
      endDate.setFullYear(endDate.getFullYear() + contractYears);

      await tx.playerContract.update({
        where: { playerId: player.id },
        data: {
          teamId,
          wage: proposedWage,
          endDate: endDate.toISOString().split('T')[0]
        }
      });

      await tx.transaction.create({
        data: { teamId, type: 'EXPENSE', description: `Contratação de ${player.name}`, amount: fee }
      });
      await tx.transaction.create({
        data: { teamId: offer.sellerTeamId, type: 'INCOME', description: `Venda de ${player.name}`, amount: fee }
      });

      // Jogador chega motivado ao novo clube
      if (player.attributes) {
        await tx.playerAttributes.update({
          where: { id: player.attributes.id },
          data: { morale: Math.min(100, morale + 10) }
        });
      }

      await tx.transferOffer.update({
        where: { id: offerId },
        data: { status: 'COMPLETED', wage: proposedWage, contractYears }
      });

      await tx.news.create({
        data: {
          teamId,
          type: 'TRANSFER',
          playerId: player.id,
          title: `✅ ${player.name} é o novo reforço!`,
          content: `Transferência concluída: ${formatCurrency(fee)} pagos ao clube, salário de ${formatCurrency(proposedWage)} e contrato de ${contractYears} ano(s). O jogador já está disponível no elenco.`
        }
      });
    });

    revalidatePath(`/team/${teamId}/market`);
    revalidatePath(`/team/${teamId}/finances`);
    revalidatePath(`/team/${teamId}/tactics`);
    revalidatePath(`/team/${teamId}/news`);
    revalidatePath(`/team/${teamId}`);

    return { success: true, message: `${player.name} contratado com sucesso!` };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

// Desistir de uma negociação em andamento
export async function withdrawOffer(offerId: number, teamId: number) {
  try {
    const offer = await prisma.transferOffer.findUnique({ where: { id: offerId } });
    if (!offer || offer.buyerTeamId !== teamId) throw new Error('Proposta não encontrada.');
    if (!['PENDING_CLUB', 'COUNTER_OFFER', 'CLUB_ACCEPTED'].includes(offer.status)) {
      throw new Error('Essa negociação não pode mais ser cancelada.');
    }

    await prisma.transferOffer.update({ where: { id: offerId }, data: { status: 'WITHDRAWN' } });
    revalidatePath(`/team/${teamId}/market`);
    return { success: true, message: 'Negociação encerrada.' };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
