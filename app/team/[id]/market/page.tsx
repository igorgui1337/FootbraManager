import prisma from '../../../../lib/prisma';
import MarketUI from './MarketUI';

export const dynamic = 'force-dynamic';

export default async function MarketPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId }
  });

  if (!team) return null;

  // Busca jogadores que NÃO estão no time do usuário
  const players = await prisma.player.findMany({
    where: {
      contract: {
        teamId: { not: teamId }
      }
    },
    include: {
      contract: { include: { team: true } },
      attributes: true
    },
    orderBy: {
      attributes: { overall: 'desc' } // Mostra os melhores primeiro
    }
  });

  // Negociações do usuário (ativas + travas de recusa do jogador)
  const offers = await prisma.transferOffer.findMany({
    where: {
      buyerTeamId: teamId,
      status: { in: ['PENDING_CLUB', 'COUNTER_OFFER', 'CLUB_ACCEPTED', 'PLAYER_REJECTED'] }
    },
    orderBy: { updatedAt: 'desc' }
  });

  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  const gameDate = save ? save.gameDate.toISOString() : new Date().toISOString();

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Mercado de Transferências</h2>
          <p style={{ color: 'var(--color-text-muted)' }}>Envie propostas aos clubes e depois negocie o contrato com o jogador — como um verdadeiro Mister.</p>
        </div>
        <div style={{ textAlign: 'right', background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
          <div style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Orçamento Disponível</div>
          <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#4ade80' }}>
            {formatCurrency(team.budget)}
          </div>
        </div>
      </header>

      <MarketUI
        players={JSON.parse(JSON.stringify(players))}
        offers={JSON.parse(JSON.stringify(offers))}
        teamId={teamId}
        budget={team.budget}
        gameDate={gameDate}
      />
    </main>
  );
}
