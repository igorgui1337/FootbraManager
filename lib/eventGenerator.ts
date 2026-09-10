import prisma from './prisma';
import { pickRandomEvent } from './decisionEvents';
import { clampMorale } from './morale';
import { type Rng, DEFAULT_RNG } from './rng';

// Gera eventos aleatórios para o time do usuário.
// Retorna 'NONE' (nada), 'NEWS' (notícia simples) ou 'DECISION' (evento RPG que exige escolha).
export type GeneratedEvent = 'NONE' | 'NEWS' | 'DECISION';

export async function generateRandomNews(teamId: number, isDaily: boolean = false, rng: Rng = DEFAULT_RNG): Promise<GeneratedEvent> {
  // Diário: rola 1-1000 (eventos raros no dia a dia). Pós-jogo: 1-100.
  const maxChance = isDaily ? 1000 : 100;
  const chance = Math.floor(rng.next() * maxChance) + 1;

  if (chance > 40) return 'NONE';

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      contracts: {
        include: { player: { include: { attributes: true } } }
      }
    }
  });

  if (!team || team.contracts.length === 0) return 'NONE';

  const randomContractIndex = Math.floor(rng.next() * team.contracts.length);
  const randomPlayer = team.contracts[randomContractIndex].player;

  if (chance <= 12) {
    // Lesão (-2 OVR, moral cai)
    await prisma.news.create({
      data: {
        teamId,
        type: 'INJURY',
        playerId: randomPlayer.id,
        title: `Preocupação: ${randomPlayer.name} lesionado!`,
        content: `Durante um treinamento tático, ${randomPlayer.name} sofreu uma torção e ficará fora de ritmo. O departamento médico relata que seu rendimento geral caiu.`
      }
    });

    if (randomPlayer.attributes) {
      await prisma.playerAttributes.update({
        where: { id: randomPlayer.attributes.id },
        data: {
          overall: { decrement: 2 },
          morale: clampMorale(randomPlayer.attributes.morale - 10)
        }
      });
    }
  } else if (chance <= 22) {
    // Treino excelente (+1 OVR, moral sobe)
    await prisma.news.create({
      data: {
        teamId,
        type: 'TRAINING',
        playerId: randomPlayer.id,
        title: `${randomPlayer.name} impressiona nos treinos`,
        content: `A comissão técnica está maravilhada com o empenho de ${randomPlayer.name} nesta semana. O jogador tem mostrado evolução técnica visível.`
      }
    });

    if (randomPlayer.attributes) {
      await prisma.playerAttributes.update({
        where: { id: randomPlayer.attributes.id },
        data: {
          overall: { increment: 1 },
          morale: clampMorale(randomPlayer.attributes.morale + 8)
        }
      });
    }
  } else if (chance <= 28) {
    // Ação da Diretoria (Patrocínio / Bônus)
    const bonus = Math.floor(rng.next() * 5000000) + 1000000;
    const formattedBonus = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(bonus);

    await prisma.news.create({
      data: {
        teamId,
        type: 'BOARD',
        title: `Diretoria injeta verba de patrocínio`,
        content: `O presidente anunciou a assinatura de um novo patrocínio pontual. O clube recebeu ${formattedBonus} que já foram adicionados ao orçamento de transferências.`
      }
    });

    await prisma.team.update({
      where: { id: teamId },
      data: { budget: { increment: bonus } }
    });

    await prisma.transaction.create({
      data: {
        teamId,
        type: 'INCOME',
        amount: bonus,
        description: 'Patrocínio Pontual Extra'
      }
    });
  } else {
    // 29 a 40: Evento RPG com tomada de decisão
    // Não empilha decisões: se já existe uma pendente, não cria outra.
    const pending = await prisma.news.findFirst({
      where: { teamId, requiresDecision: true, decisionTaken: null }
    });
    if (pending) return 'NONE';

    const event = pickRandomEvent(rng);
    const playerName = event.needsPlayer ? randomPlayer.name : '';
    const fill = (text: string) => text.replace(/\{player\}/g, playerName);

    await prisma.news.create({
      data: {
        teamId,
        type: 'DECISION',
        title: fill(event.title),
        content: fill(event.content),
        requiresDecision: true,
        eventKey: event.key,
        playerId: event.needsPlayer ? randomPlayer.id : null,
        optionsJson: JSON.stringify(event.options.map(o => ({ label: o.label, description: o.description })))
      }
    });

    return 'DECISION';
  }

  return 'NEWS';
}
