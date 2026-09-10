// ============================================================
// Mercado vivo: clubes de IA fazem propostas pelos SEUS jogadores.
// Gerado no avanço do tempo; chega como decisão na caixa de entrada.
// A resolução (aceitar / recusar / pedir mais) vive em news/actions.ts.
// ============================================================

import prisma from './prisma';
import { getAskingPrice } from './transferEngine';
import { type Rng, DEFAULT_RNG } from './rng';

export type IncomingOfferPayload = {
  buyerTeamId: number;
  buyerName: string;
  offer: number;   // valor oferecido
  asking: number;  // valor "justo" calculado (referência p/ recusa e contraproposta)
};

const fmt = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

// Janela de transferências: julho, agosto e janeiro são quentes.
function offerChance(gameDate: Date): number {
  const month = gameDate.getMonth(); // 0-based
  return month === 6 || month === 7 || month === 0 ? 0.08 : 0.02;
}

// Retorna true se criou uma proposta (que exige decisão do usuário).
export async function maybeGenerateIncomingOffer(teamId: number, gameDate: Date, rng: Rng = DEFAULT_RNG): Promise<boolean> {
  if (rng.next() > offerChance(gameDate)) return false;

  // Não empilha decisões
  const pending = await prisma.news.findFirst({
    where: { teamId, requiresDecision: true, decisionTaken: null },
  });
  if (pending) return false;

  const contracts = await prisma.playerContract.findMany({
    where: { teamId },
    include: { player: { include: { attributes: true } } },
  });
  if (!contracts.length) return false;

  // Jogadores melhores atraem mais interesse (peso = overall²)
  const weights = contracts.map(c => Math.pow(c.player.attributes?.overall ?? 50, 2));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng.next() * total;
  let chosen = contracts[0];
  for (let i = 0; i < contracts.length; i++) {
    r -= weights[i];
    if (r <= 0) { chosen = contracts[i]; break; }
  }

  const player = chosen.player;
  const attrs = player.attributes;
  const asking = getAskingPrice(chosen.value ?? 1_000_000, attrs?.morale ?? 70, player.age ?? null);

  // Clube comprador: qualquer time que não seja o do usuário
  const buyers = await prisma.team.findMany({
    where: { id: { not: teamId } },
    select: { id: true, name: true },
    take: 200,
  });
  if (!buyers.length) return false;
  const buyer = buyers[Math.floor(rng.next() * buyers.length)];

  // Proposta entre 85% e 130% do valor justo
  const offer = Math.round(asking * (0.85 + rng.next() * 0.45));

  const payload: IncomingOfferPayload = { buyerTeamId: buyer.id, buyerName: buyer.name, offer, asking };

  await prisma.news.create({
    data: {
      teamId,
      type: 'DECISION',
      title: `💰 ${buyer.name} quer contratar ${player.name}!`,
      content: `O ${buyer.name} enviou uma proposta oficial de ${fmt(offer)} por ${player.name}. O jogador já sabe do interesse. O que você responde, Mister?`,
      requiresDecision: true,
      eventKey: 'INCOMING_OFFER',
      playerId: player.id,
      payloadJson: JSON.stringify(payload),
      optionsJson: JSON.stringify([
        { label: `✅ Aceitar ${fmt(offer)}`, description: 'Vende o jogador e o dinheiro entra no orçamento imediatamente.' },
        { label: '❌ Recusar', description: 'O jogador fica. Cuidado: se a proposta era boa, ele pode se ressentir.' },
        { label: `📈 Pedir mais (${fmt(Math.round(offer * 1.25))})`, description: 'Contraproposta 25% acima. O clube pode aceitar ou desistir de vez.' },
      ]),
    },
  });

  return true;
}
