'use server';

import prisma from '../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { decisionEvents, EventEffect } from '../../../../lib/decisionEvents';
import { clampMorale } from '../../../../lib/morale';

export async function markAllNewsAsRead(teamId: number) {
  await prisma.news.updateMany({
    where: { teamId, isRead: false, requiresDecision: false },
    data: { isRead: true }
  });
  revalidatePath(`/team/${teamId}/news`);
  revalidatePath(`/team/${teamId}`); // Atualiza o layout também para sumir a bolinha (se houver)
}

// Aplica os efeitos de uma opção escolhida em um evento de decisão.
export async function resolveDecision(newsId: number, optionIndex: number, teamId: number) {
  const news = await prisma.news.findUnique({ where: { id: newsId } });

  if (!news || !news.requiresDecision || news.decisionTaken !== null) {
    return { success: false, message: 'Decisão inválida ou já resolvida.' };
  }

  // Proposta recebida de outro clube por um jogador SEU (mercado vivo)
  if (news.eventKey === 'INCOMING_OFFER') {
    return resolveIncomingOffer(news, optionIndex, teamId);
  }

  const event = decisionEvents.find(e => e.key === news.eventKey);
  const option = event?.options[optionIndex];
  if (!event || !option) {
    return { success: false, message: 'Evento não encontrado no catálogo.' };
  }

  // Nome do jogador envolvido (para preencher o texto de desfecho)
  let playerName = '';
  if (news.playerId) {
    const player = await prisma.player.findUnique({ where: { id: news.playerId } });
    playerName = player?.name || '';
  }
  const fill = (text: string) => text.replace(/\{player\}/g, playerName);

  // Rolagem de risco: a opção pode dar errado
  const effect: EventEffect = option.effect;
  let resolutionText = fill(option.resolutionText);
  let applied: { moraleChange?: number; squadMoraleChange?: number; overallChange?: number; budgetChange?: number } = {
    moraleChange: effect.moraleChange,
    squadMoraleChange: effect.squadMoraleChange,
    overallChange: effect.overallChange,
    budgetChange: effect.budgetChange
  };

  if (effect.riskChance && effect.risk) {
    const roll = Math.floor(Math.random() * 100) + 1;
    if (roll <= effect.riskChance) {
      applied = {
        moraleChange: effect.risk.moraleChange,
        squadMoraleChange: effect.risk.squadMoraleChange,
        overallChange: effect.risk.overallChange,
        budgetChange: effect.risk.budgetChange
      };
      resolutionText = fill(effect.risk.resolutionText);
    }
  }

  await prisma.$transaction(async (tx: any) => {
    // Moral / OVR / atributo do jogador envolvido
    if (news.playerId) {
      const attrs = await tx.playerAttributes.findUnique({ where: { playerId: news.playerId } });
      if (attrs) {
        const data: Record<string, number> = {};
        if (applied.moraleChange) data.morale = clampMorale(attrs.morale + applied.moraleChange);
        if (applied.overallChange) data.overall = Math.max(1, Math.min(99, attrs.overall + applied.overallChange));
        if (effect.attributeChange && (attrs as any)[effect.attributeChange.attribute] !== undefined) {
          const current = (attrs as any)[effect.attributeChange.attribute] as number;
          data[effect.attributeChange.attribute] = Math.max(1, Math.min(99, current + effect.attributeChange.amount));
        }
        if (Object.keys(data).length > 0) {
          await tx.playerAttributes.update({ where: { id: attrs.id }, data });
        }
      }
    }

    // Moral do elenco inteiro
    if (applied.squadMoraleChange) {
      const contracts = await tx.playerContract.findMany({
        where: { teamId: news.teamId },
        include: { player: { include: { attributes: true } } }
      });
      for (const c of contracts) {
        if (c.player.attributes) {
          await tx.playerAttributes.update({
            where: { id: c.player.attributes.id },
            data: { morale: clampMorale(c.player.attributes.morale + applied.squadMoraleChange!) }
          });
        }
      }
    }

    // Orçamento
    if (applied.budgetChange) {
      await tx.team.update({
        where: { id: news.teamId },
        data: { budget: { increment: applied.budgetChange } }
      });
      await tx.transaction.create({
        data: {
          teamId: news.teamId,
          type: applied.budgetChange > 0 ? 'INCOME' : 'EXPENSE',
          amount: Math.abs(applied.budgetChange),
          description: `Evento: ${news.title}`
        }
      });
    }

    // Marca a decisão como resolvida e grava o desfecho
    await tx.news.update({
      where: { id: newsId },
      data: { decisionTaken: optionIndex, resolutionText, isRead: true }
    });
  });

  revalidatePath(`/team/${teamId}/news`);
  revalidatePath(`/team/${teamId}`);

  return { success: true, resolutionText };
}

// ---------- Mercado vivo: resolve a proposta recebida ----------
const fmtMoney = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

async function resolveIncomingOffer(news: any, optionIndex: number, teamId: number) {
  const payload = news.payloadJson ? JSON.parse(news.payloadJson) : null;
  if (!payload || !news.playerId) {
    return { success: false, message: 'Proposta corrompida.' };
  }

  const player = await prisma.player.findUnique({
    where: { id: news.playerId },
    include: { attributes: true, contract: true },
  });
  if (!player || !player.contract || player.contract.teamId !== teamId) {
    // Jogador já saiu do clube nesse meio-tempo
    await prisma.news.update({
      where: { id: news.id },
      data: { decisionTaken: optionIndex, resolutionText: 'A negociação caducou: o jogador não está mais no elenco.', isRead: true },
    });
    return { success: true, resolutionText: 'A negociação caducou: o jogador não está mais no elenco.' };
  }

  const { buyerName, offer, asking } = payload as { buyerName: string; offer: number; asking: number };
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  let resolutionText = '';

  const executeSale = async (amount: number) => {
    await prisma.$transaction([
      prisma.playerContract.delete({ where: { id: player.contract!.id } }),
      prisma.team.update({ where: { id: teamId }, data: { budget: { increment: amount } } }),
      prisma.transaction.create({
        data: { teamId, type: 'INCOME', amount, description: `Venda de ${player.name} ao ${buyerName}` },
      }),
    ]);
    // Torcida sente a saída de um craque
    if (save && (player.attributes?.overall ?? 0) >= 78) {
      await prisma.saveGame.update({
        where: { id: save.id },
        data: { fanMood: Math.max(5, save.fanMood - 6) },
      });
    }
  };

  if (optionIndex === 0) {
    // Aceitar
    await executeSale(offer);
    resolutionText = `Negócio fechado! ${player.name} foi vendido ao ${buyerName} por ${fmtMoney(offer)}. O valor já está no orçamento.`;
  } else if (optionIndex === 1) {
    // Recusar
    if (offer >= asking * 1.15 && player.attributes) {
      await prisma.playerAttributes.update({
        where: { id: player.attributes.id },
        data: { morale: clampMorale(player.attributes.morale - 8) },
      });
      resolutionText = `Você recusou. ${player.name} soube que a proposta era generosa e ficou ressentido por ter a saída barrada (moral caiu).`;
    } else if (player.attributes) {
      await prisma.playerAttributes.update({
        where: { id: player.attributes.id },
        data: { morale: clampMorale(player.attributes.morale + 3) },
      });
      resolutionText = `Você recusou a proposta. ${player.name} se sentiu valorizado pela confiança do Mister.`;
    }
  } else {
    // Pedir mais (+25%)
    const counter = Math.round(offer * 1.25);
    const generosity = counter / Math.max(1, asking); // quão acima do justo estamos pedindo
    const acceptChance = generosity <= 1.1 ? 0.7 : generosity <= 1.35 ? 0.45 : 0.2;
    if (Math.random() < acceptChance) {
      await executeSale(counter);
      resolutionText = `O ${buyerName} topou a contraproposta! ${player.name} vendido por ${fmtMoney(counter)} — ${fmtMoney(counter - offer)} a mais que a oferta original. Golaço de gestão!`;
    } else {
      if (player.attributes) {
        await prisma.playerAttributes.update({
          where: { id: player.attributes.id },
          data: { morale: clampMorale(player.attributes.morale - 4) },
        });
      }
      resolutionText = `O ${buyerName} achou a pedida alta demais e desistiu da contratação. ${player.name} fica — mas saiu um pouco frustrado com o vai-e-vem.`;
    }
  }

  await prisma.news.update({
    where: { id: news.id },
    data: { decisionTaken: optionIndex, resolutionText, isRead: true },
  });

  revalidatePath(`/team/${teamId}/news`);
  revalidatePath(`/team/${teamId}`);

  return { success: true, resolutionText };
}
