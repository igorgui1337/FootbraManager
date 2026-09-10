import prisma from './prisma';
import { decideClubResponse } from './transferEngine';
import { type Rng, DEFAULT_RNG } from './rng';

const formatMoney = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

/**
 * Resolve propostas de transferência aguardando resposta do clube vendedor.
 * Chamado a cada dia do avanço de tempo: propostas feitas em dias anteriores
 * recebem resposta (aceita / recusa / contraproposta) como notícia na inbox.
 * Retorna true se alguma proposta foi respondida (para interromper o avanço).
 */
export async function resolvePendingOffers(teamId: number, currentGameDate: Date, rng: Rng = DEFAULT_RNG): Promise<boolean> {
  const dayStart = new Date(currentGameDate);
  dayStart.setHours(0, 0, 0, 0);

  const pendingOffers = await prisma.transferOffer.findMany({
    where: {
      buyerTeamId: teamId,
      status: 'PENDING_CLUB',
      createdAtGame: { lt: dayStart } // proposta feita antes de hoje -> responde hoje
    }
  });

  if (pendingOffers.length === 0) return false;

  let anyResolved = false;

  for (const offer of pendingOffers) {
    const player = await prisma.player.findUnique({
      where: { id: offer.playerId },
      include: { attributes: true, contract: { include: { team: true } } }
    });

    // Jogador sumiu ou trocou de clube nesse meio tempo: encerra a proposta
    if (!player || !player.contract || player.contract.teamId !== offer.sellerTeamId) {
      await prisma.transferOffer.update({
        where: { id: offer.id },
        data: { status: 'CLUB_REJECTED' }
      });
      continue;
    }

    const morale = player.attributes?.morale ?? 70;
    const response = decideClubResponse(offer.offerValue, player.contract.value, morale, player.age, rng);
    const sellerName = player.contract.team.name;

    if (response.action === 'ACCEPT') {
      await prisma.transferOffer.update({
        where: { id: offer.id },
        data: { status: 'CLUB_ACCEPTED', agreedValue: offer.offerValue }
      });
      await prisma.news.create({
        data: {
          teamId,
          type: 'TRANSFER',
          playerId: player.id,
          eventKey: `offer:${offer.id}`,
          title: `${sellerName} aceitou sua proposta por ${player.name}!`,
          content: `O ${sellerName} aceitou os ${formatMoney(offer.offerValue)} oferecidos por ${player.name}. Agora é com você, Mister: negocie salário e tempo de contrato diretamente com o jogador aqui mesmo.`
        }
      });
    } else if (response.action === 'COUNTER') {
      await prisma.transferOffer.update({
        where: { id: offer.id },
        data: { status: 'COUNTER_OFFER', counterValue: response.counterValue }
      });
      await prisma.news.create({
        data: {
          teamId,
          type: 'TRANSFER',
          playerId: player.id,
          eventKey: `offer:${offer.id}`,
          title: `${sellerName} fez contraproposta por ${player.name}`,
          content: `O ${sellerName} recusou os ${formatMoney(offer.offerValue)}, mas topa negociar: eles pedem ${formatMoney(response.counterValue)} pelo jogador. Decida aqui mesmo: aceitar o valor ou desistir da negociação.`
        }
      });
    } else {
      await prisma.transferOffer.update({
        where: { id: offer.id },
        data: { status: 'CLUB_REJECTED' }
      });
      await prisma.news.create({
        data: {
          teamId,
          type: 'TRANSFER',
          playerId: player.id,
          title: `${sellerName} recusou sua proposta por ${player.name}`,
          content: `Proposta de ${formatMoney(offer.offerValue)} rejeitada. ${response.reason}`
        }
      });
    }

    anyResolved = true;
  }

  return anyResolved;
}
