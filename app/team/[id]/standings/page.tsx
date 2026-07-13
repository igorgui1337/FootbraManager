import prisma from '../../../../lib/prisma';
import StandingsTabs, { type StatRow, type StandingRow } from './StandingsTabs';

export const dynamic = 'force-dynamic';

export default async function StandingsPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  // Todos os jogos do save (jogados e futuros) definem QUEM disputa o campeonato
  const save = await prisma.saveGame.findFirst({
    where: { userTeamId: teamId },
    include: {
      matches: true
    }
  });

  if (!save || save.matches.length === 0) {
    return (
      <main className="main-content" style={{ padding: '40px', textAlign: 'center' }}>
        <h2 style={{ marginBottom: '16px' }}>Temporada não iniciada</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>Você precisa acessar a aba Calendário para gerar a tabela do campeonato.</p>
      </main>
    );
  }

  // Apenas os clubes que participam do campeonato deste save
  const participantIds = new Set<number>();
  for (const m of save.matches) {
    participantIds.add(m.homeTeamId);
    participantIds.add(m.awayTeamId);
  }

  const allTeams = await prisma.team.findMany({
    where: { id: { in: [...participantIds] } },
    include: { league: { select: { name: true } } },
  });

  const playedMatches = save.matches.filter(m => m.played);
  const userTeam = allTeams.find(t => t.id === teamId);
  const seasonYear = new Date(save.gameDate).getFullYear();

  const standings: StandingRow[] = allTeams.map(team => {
    let p = 0, j = 0, v = 0, e = 0, d = 0, gp = 0, gc = 0;

    playedMatches.forEach(match => {
      if (match.homeTeamId === team.id) {
        j++;
        gp += match.homeScore!;
        gc += match.awayScore!;
        if (match.homeScore! > match.awayScore!) { p += 3; v++; }
        else if (match.homeScore! === match.awayScore!) { p += 1; e++; }
        else { d++; }
      } else if (match.awayTeamId === team.id) {
        j++;
        gp += match.awayScore!;
        gc += match.homeScore!;
        if (match.awayScore! > match.homeScore!) { p += 3; v++; }
        else if (match.awayScore! === match.homeScore!) { p += 1; e++; }
        else { d++; }
      }
    });

    return {
      id: team.id, name: team.name, logo: team.logo,
      p, j, v, e, d, gp, gc, sg: gp - gc
    };
  });

  // Regra de desempate
  standings.sort((a, b) => {
    if (b.p !== a.p) return b.p - a.p;
    if (b.sg !== a.sg) return b.sg - a.sg;
    if (b.gp !== a.gp) return b.gp - a.gp;
    return b.v - a.v;
  });

  // ---------- Artilharia / Assistências ----------
  // Agrega os MatchPlayerStat de todas as partidas do save (temporada atual).
  const agg = await prisma.matchPlayerStat.groupBy({
    by: ['playerId'],
    where: { match: { saveGameId: save.id } },
    _sum: { goals: true, assists: true },
    _count: { _all: true },
  });

  const statPlayerIds = agg.map(s => s.playerId);
  const players = statPlayerIds.length
    ? await prisma.player.findMany({
        where: { id: { in: statPlayerIds } },
        include: { contract: { include: { team: { select: { id: true, name: true, logo: true } } } } },
      })
    : [];
  const playerById = new Map(players.map(p => [p.id, p]));

  const rows: StatRow[] = agg.map(s => {
    const pl = playerById.get(s.playerId);
    return {
      playerId: s.playerId,
      name: pl?.name ?? '—',
      photo: pl?.photo ?? null,
      clubId: pl?.contract?.team?.id ?? null,
      clubName: pl?.contract?.team?.name ?? '—',
      clubLogo: pl?.contract?.team?.logo ?? null,
      goals: s._sum.goals ?? 0,
      assists: s._sum.assists ?? 0,
      apps: s._count._all,
    };
  });

  const scorers = rows
    .filter(r => r.goals > 0)
    .sort((a, b) => b.goals - a.goals || a.apps - b.apps || b.assists - a.assists)
    .slice(0, 30);
  const assisters = rows
    .filter(r => r.assists > 0)
    .sort((a, b) => b.assists - a.assists || a.apps - b.apps || b.goals - a.goals)
    .slice(0, 30);

  return (
    <StandingsTabs
      standings={standings}
      scorers={scorers}
      assisters={assisters}
      userTeamId={teamId}
      leagueName={userTeam?.league?.name ?? 'Campeonato'}
      season={save.season}
      seasonYear={seasonYear}
    />
  );
}
