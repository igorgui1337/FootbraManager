import prisma from '../../../../../../lib/prisma';
import LiveMatch from './LiveMatch';
import { notFound } from 'next/navigation';
import type { SimPlayerInput } from '../../../../../../lib/liveMatch/engine';
import { type RawPlayer, toInput, autoLineup } from '../../../../../../lib/lineup';

export default async function PlayMatchPage({ params }: { params: Promise<{ id: string, matchId: string }> | { id: string, matchId: string } }) {
  const resolvedParams = await params;
  const matchId = parseInt(resolvedParams.matchId, 10);
  const teamId = parseInt(resolvedParams.id, 10);

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      homeTeam: { include: { contracts: { include: { player: { include: { attributes: true } } } } } },
      awayTeam: { include: { contracts: { include: { player: { include: { attributes: true } } } } } },
    }
  });

  if (!match || match.played) return notFound();

  const userSide: 'home' | 'away' = match.homeTeamId === teamId ? 'home' : 'away';

  const homeRaw: RawPlayer[] = match.homeTeam.contracts.map(c => c.player as RawPlayer);
  const awayRaw: RawPlayer[] = match.awayTeam.contracts.map(c => c.player as RawPlayer);

  // Escalação salva do usuário (se existir e válida)
  const savedTactics = await prisma.teamTactics.findUnique({ where: { teamId } });
  const buildUserLineup = (raw: RawPlayer[]): SimPlayerInput[] => {
    if (savedTactics) {
      try {
        const lineup: { playerId: number; x: number; y: number }[] = JSON.parse(savedTactics.lineupJson);
        if (lineup.length === 11 && lineup.every(s => raw.some(p => p.id === s.playerId))) {
          const slotById = new Map(lineup.map(s => [s.playerId, s]));
          return raw.map(p => {
            const slot = slotById.get(p.id);
            return slot ? toInput(p, true, slot.x, slot.y) : toInput(p, false);
          });
        }
      } catch { /* JSON inválido: cai no auto */ }
    }
    return autoLineup(raw);
  };

  const homePlayers = userSide === 'home' ? buildUserLineup(homeRaw) : autoLineup(homeRaw);
  const awayPlayers = userSide === 'away' ? buildUserLineup(awayRaw) : autoLineup(awayRaw);

  const matchInfo = {
    id: match.id,
    homeTeam: { id: match.homeTeam.id, name: match.homeTeam.name, logo: match.homeTeam.logo },
    awayTeam: { id: match.awayTeam.id, name: match.awayTeam.name, logo: match.awayTeam.logo },
  };

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <LiveMatch
        match={matchInfo}
        homePlayers={homePlayers}
        awayPlayers={awayPlayers}
        userSide={userSide}
        teamId={teamId}
      />
    </main>
  );
}
