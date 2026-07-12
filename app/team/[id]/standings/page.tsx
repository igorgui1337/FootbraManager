import prisma from '../../../../lib/prisma';
import Image from 'next/image';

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

  const standings = allTeams.map(team => {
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
      ...team,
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

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Tabela de Classificação</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          {userTeam?.league?.name ?? 'Campeonato'} · Temporada {save.season} ({seasonYear}) — {standings.length} clubes. Posições definidas por Pontos, Saldo de Gols e Gols Pró.
        </p>
      </header>

      <div className="glass-panel" style={{ padding: '0', overflowX: 'auto' }}>
        <table className="standings-table">
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.4)' }}>
              <th style={{ width: '40px' }}>#</th>
              <th style={{ textAlign: 'left' }}>Clube</th>
              <th style={{ color: '#fff', fontSize: '0.9rem' }}>P</th>
              <th>J</th>
              <th>V</th>
              <th>E</th>
              <th>D</th>
              <th>GP</th>
              <th>GC</th>
              <th>SG</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((team, index) => {
              const pos = index + 1;
              let zoneClass = '';
              if (pos <= 4) zoneClass = 'zone-champions';
              else if (pos > standings.length - 3) zoneClass = 'zone-relegation';

              const isUserTeam = team.id === teamId;

              return (
                <tr key={team.id} className={`standings-row ${zoneClass}`} style={{ background: isUserTeam ? 'rgba(255,255,255,0.05)' : 'transparent' }}>
                  <td style={{ fontWeight: 'bold' }}>{pos}</td>
                  <td className="team-name">
                    {team.logo && <Image src={team.logo} alt={team.name} width={24} height={24} />}
                    <span style={{ color: isUserTeam ? '#fff' : 'inherit' }}>{team.name}</span>
                  </td>
                  <td style={{ fontWeight: 'bold', color: '#fff', fontSize: '1.1rem' }}>{team.p}</td>
                  <td>{team.j}</td>
                  <td>{team.v}</td>
                  <td>{team.e}</td>
                  <td>{team.d}</td>
                  <td>{team.gp}</td>
                  <td>{team.gc}</td>
                  <td style={{ fontWeight: team.sg > 0 ? 'bold' : 'normal', color: team.sg > 0 ? '#4ade80' : team.sg < 0 ? '#f87171' : 'inherit' }}>
                    {team.sg > 0 ? `+${team.sg}` : team.sg}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      
      <div style={{ display: 'flex', gap: '24px', marginTop: '16px', fontSize: '0.85rem', color: 'var(--color-text-muted)', padding: '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '12px', height: '12px', background: '#4ade80', borderRadius: '2px' }}></div>
          Classificação para Champions League
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '12px', height: '12px', background: '#f87171', borderRadius: '2px' }}></div>
          Rebaixamento
        </div>
      </div>

    </main>
  );
}
