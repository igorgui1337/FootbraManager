import prisma from '../../../../../../../lib/prisma';
import MatchSimulation from './MatchSimulation';
import { simulateMatch } from '../../../../../../../lib/matchEngine';
import { notFound } from 'next/navigation';

export default async function PlayMatchPage({ params }: { params: Promise<{ id: string, matchId: string }> | { id: string, matchId: string } }) {
  const resolvedParams = await params;
  const matchId = parseInt(resolvedParams.matchId, 10);
  const teamId = parseInt(resolvedParams.id, 10);

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      homeTeam: {
        include: {
          contracts: {
            include: { player: { include: { attributes: true } } }
          }
        }
      },
      awayTeam: {
        include: {
          contracts: {
            include: { player: { include: { attributes: true } } }
          }
        }
      }
    }
  });

  if (!match || match.played) return notFound();

  // Para escalar os times, pegaremos os 11 jogadores com maior OVR de cada equipe
  const getTop11 = (contracts: any[]) => {
    return [...contracts]
      .filter(c => c.player.attributes)
      .sort((a, b) => b.player.attributes.overall - a.player.attributes.overall)
      .slice(0, 11)
      .map(c => ({
        ...c.player,
        contract: { teamId: c.teamId }
      }));
  };

  const homeTop11 = getTop11(match.homeTeam.contracts);
  const awayTop11 = getTop11(match.awayTeam.contracts);

  const homeOvrAvg = homeTop11.reduce((acc, p) => acc + p.attributes.overall, 0) / 11;
  const awayOvrAvg = awayTop11.reduce((acc, p) => acc + p.attributes.overall, 0) / 11;

  // O servidor "pré-simula" a partida. O cliente apenas renderizará a animação (Ticker).
  const result = simulateMatch(homeOvrAvg, awayOvrAvg, homeTop11, awayTop11);

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out', minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <MatchSimulation match={match} result={result} teamId={teamId} />
    </main>
  );
}
