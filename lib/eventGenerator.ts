import prisma from './prisma';

export async function generateRandomNews(teamId: number, isDaily: boolean = false): Promise<boolean> {
  // Sorteia um número de 1 a 1000 se for diário (para diminuir a chance), ou 1 a 100 normal
  const maxChance = isDaily ? 1000 : 100;
  const chance = Math.floor(Math.random() * maxChance) + 1;

  // Se for maior que 40, nada acontece
  if (chance > 40) return false;

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      contracts: {
        include: { player: { include: { attributes: true } } }
      }
    }
  });

  if (!team || team.contracts.length === 0) return false;

  // Seleciona um jogador aleatório do elenco
  const randomContractIndex = Math.floor(Math.random() * team.contracts.length);
  const randomPlayer = team.contracts[randomContractIndex].player;

  if (chance <= 15) {
    // 1 a 15: Lesão (-2 OVR)
    await prisma.news.create({
      data: {
        teamId,
        type: 'INJURY',
        title: `Preocupação: ${randomPlayer.name} lesionado!`,
        content: `Durante um treinamento tático, ${randomPlayer.name} sofreu uma torção e ficará fora de ritmo. O departamento médico relata que seu rendimento geral caiu.`
      }
    });

    if (randomPlayer.attributes) {
      await prisma.playerAttributes.update({
        where: { id: randomPlayer.attributes.id },
        data: { overall: { decrement: 2 } }
      });
    }
  } else if (chance > 15 && chance <= 30) {
    // 16 a 30: Treino Excelente (+1 OVR)
    await prisma.news.create({
      data: {
        teamId,
        type: 'TRAINING',
        title: `${randomPlayer.name} impressiona nos treinos`,
        content: `A comissão técnica está maravilhada com o empenho de ${randomPlayer.name} nesta semana. O jogador tem mostrado evolução técnica visível.`
      }
    });

    if (randomPlayer.attributes) {
      await prisma.playerAttributes.update({
        where: { id: randomPlayer.attributes.id },
        data: { overall: { increment: 1 } }
      });
    }
  } else if (chance > 30 && chance <= 40) {
    // 31 a 40: Ação da Diretoria (Patrocínio / Bônus)
    const bonus = Math.floor(Math.random() * 5000000) + 1000000; // Entre 1 e 6 milhões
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
  }

  return true;
}
