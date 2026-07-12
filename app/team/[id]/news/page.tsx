import prisma from '../../../../lib/prisma';
import NewsUI from './NewsUI';

export const dynamic = 'force-dynamic';

export default async function NewsPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      news: {
        orderBy: { date: 'desc' }
      }
    }
  });

  if (!team) return null;

  // Notícias de transferência apontam para negociações (eventKey = "offer:<id>").
  // Carrega o estado atual dessas negociações para permitir ação inline no card.
  const offerIds = team.news
    .map((n: any) => n.eventKey)
    .filter((k: any): k is string => typeof k === 'string' && k.startsWith('offer:'))
    .map((k: string) => parseInt(k.split(':')[1], 10));

  let transferData: Record<number, any> = {};
  if (offerIds.length > 0) {
    const offers = await prisma.transferOffer.findMany({
      where: { id: { in: offerIds } }
    });

    const playerIds = offers.map((o: any) => o.playerId);
    const players = await prisma.player.findMany({
      where: { id: { in: playerIds } },
      include: { contract: true }
    });
    const playerById = new Map(players.map((p: any) => [p.id, p]));

    for (const offer of offers) {
      const player = playerById.get(offer.playerId);
      transferData[offer.id] = {
        id: offer.id,
        status: offer.status,
        counterValue: offer.counterValue,
        agreedValue: offer.agreedValue,
        playerName: player?.name || 'Jogador',
        currentWage: player?.contract?.wage || 1000
      };
    }
  }

  const budget = team.budget;

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Painel de Notícias</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>Mantenha-se informado sobre os eventos do clube, comunicados da diretoria e atualizações da comissão técnica.</p>
      </header>

      <NewsUI
        newsList={JSON.parse(JSON.stringify(team.news))}
        teamId={teamId}
        transferData={transferData}
        budget={budget}
      />
    </main>
  );
}
