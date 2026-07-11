import prisma from '../../../../lib/prisma';
import { createSaveAndCalendar } from '../../../../lib/calendarGenerator';
import Link from 'next/link';
import Image from 'next/image';

export default async function CalendarPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const save = await createSaveAndCalendar(teamId);

  const matches = await prisma.match.findMany({
    where: { 
      saveGameId: save.id,
      OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }]
    },
    orderBy: { round: 'asc' },
    include: {
      homeTeam: true,
      awayTeam: true
    }
  });

  const nextMatch = matches.find(m => !m.played);

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Calendário (Premier League)</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>Temporada 2026/2027</p>
      </header>

      {nextMatch && (
        <div className="glass-panel" style={{ padding: '32px', marginBottom: '40px', textAlign: 'center', border: '1px solid var(--color-primary)' }}>
          <h3 style={{ marginBottom: '16px', color: 'var(--color-primary)' }}>PRÓXIMA PARTIDA - RODADA {nextMatch.round}</h3>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '32px', marginBottom: '24px' }}>
            <div style={{ textAlign: 'center' }}>
               {nextMatch.homeTeam.logo && <Image src={nextMatch.homeTeam.logo} width={80} height={80} alt="home" />}
               <div style={{ marginTop: '8px', fontWeight: 'bold' }}>{nextMatch.homeTeam.name}</div>
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--color-text-muted)' }}>X</div>
            <div style={{ textAlign: 'center' }}>
               {nextMatch.awayTeam.logo && <Image src={nextMatch.awayTeam.logo} width={80} height={80} alt="away" />}
               <div style={{ marginTop: '8px', fontWeight: 'bold' }}>{nextMatch.awayTeam.name}</div>
            </div>
          </div>
          <Link href={`/team/${teamId}/calendar/play/${nextMatch.id}`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ padding: '16px 48px', fontSize: '1.2rem', boxShadow: '0 0 20px var(--color-primary)' }}>
              ENTRAR EM CAMPO
            </button>
          </Link>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {matches.map(match => (
          <div key={match.id} className="glass-panel" style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: match.played ? 0.6 : 1 }}>
            <div style={{ width: '120px', color: 'var(--color-text-muted)', fontWeight: 'bold' }}>
              <div>Rodada {match.round}</div>
              {match.date && <div style={{ fontSize: '0.8rem', fontWeight: 'normal' }}>{new Date(match.date).toLocaleDateString('pt-BR')}</div>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, justifyContent: 'center' }}>
              <div style={{ width: '200px', textAlign: 'right', fontWeight: match.homeTeamId === teamId ? 'bold' : 'normal', color: match.homeTeamId === teamId ? '#fff' : 'var(--color-text-muted)' }}>
                {match.homeTeam.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(0,0,0,0.3)', padding: '6px 20px', borderRadius: '20px', minWidth: '90px', justifyContent: 'center' }}>
                {match.played ? (
                  <span style={{ fontWeight: 'bold', fontSize: '1.2rem' }}>{match.homeScore} - {match.awayScore}</span>
                ) : (
                  <span style={{ color: 'var(--color-text-muted)' }}>vs</span>
                )}
              </div>
              <div style={{ width: '200px', textAlign: 'left', fontWeight: match.awayTeamId === teamId ? 'bold' : 'normal', color: match.awayTeamId === teamId ? '#fff' : 'var(--color-text-muted)' }}>
                {match.awayTeam.name}
              </div>
            </div>
            <div style={{ width: '80px', textAlign: 'right' }}>
              {match.played ? <span style={{ color: '#4ade80' }}>Final</span> : <span style={{ color: 'var(--color-text-muted)' }}>Em Breve</span>}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
