import prisma from '../../lib/prisma';
import Image from 'next/image';
import Link from 'next/link';

export default async function NewGame({ searchParams }: { searchParams: Promise<{ leagueId?: string }> | { leagueId?: string } }) {
  const resolvedSearchParams = await searchParams;
  const leagueIdParam = resolvedSearchParams?.leagueId;

  // Se leagueId não foi fornecido, lista todas as ligas
  if (!leagueIdParam) {
    const allLeagues = await prisma.league.findMany({
      include: {
        _count: {
          select: { teams: true }
        }
      }
    });

    return (
      <div className="app-layout animate-fade-in">
        <main className="main-content" style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <header style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
            <Link href="/">
              <button className="btn-primary" style={{ background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
                ← Voltar
              </button>
            </Link>
            <div>
              <h2 style={{ fontSize: '1.8rem', marginBottom: '4px' }}>Nova Carreira</h2>
              <p style={{ color: 'var(--color-text-muted)' }}>
                Selecione em qual campeonato você deseja iniciar a sua jornada.
              </p>
            </div>
          </header>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
            {allLeagues.map((league) => (
              <Link key={league.id} href={`/new-game?leagueId=${league.id}`} style={{ textDecoration: 'none' }}>
                <div className="glass-card hover-scale" style={{ padding: '32px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', transition: 'transform 0.2s', border: '1px solid var(--color-border)' }}>
                  {league.logo && (
                    <Image src={league.logo} alt={league.name} width={120} height={120} style={{ marginBottom: '24px', objectFit: 'contain' }} />
                  )}
                  <h3 style={{ fontSize: '1.4rem', textAlign: 'center', color: '#fff' }}>{league.name}</h3>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem', marginTop: '8px' }}>
                    {league.country} • {league._count.teams} times
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </main>
      </div>
    );
  }

  // Se leagueId FOI fornecido, lista os times daquela liga
  const leagueId = parseInt(leagueIdParam, 10);
  const selectedLeague = await prisma.league.findUnique({
    where: { id: leagueId },
    include: { teams: true }
  });

  if (!selectedLeague) {
    return (
      <div className="app-layout animate-fade-in" style={{ textAlign: 'center', marginTop: '100px' }}>
        Liga não encontrada. <Link href="/new-game">Voltar</Link>
      </div>
    );
  }

  return (
    <div className="app-layout animate-fade-in">
      <main className="main-content" style={{ maxWidth: '1200px', margin: '0 auto' }}>
        <header style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/new-game">
            <button className="btn-primary" style={{ background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              ← Escolher Outra Liga
            </button>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {selectedLeague.logo && <Image src={selectedLeague.logo} alt={selectedLeague.name} width={50} height={50} />}
            <div>
              <h2 style={{ fontSize: '1.8rem', marginBottom: '4px' }}>{selectedLeague.name}</h2>
              <p style={{ color: 'var(--color-text-muted)' }}>
                Selecione o seu clube para assumir o cargo de treinador.
              </p>
            </div>
          </div>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '20px' }}>
          {selectedLeague.teams.map((team) => (
            <div key={team.id} className="glass-card hover-scale" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', transition: 'transform 0.2s', border: '1px solid var(--color-border)' }}>
              {team.logo && (
                <Image src={team.logo} alt={team.name} width={80} height={80} style={{ marginBottom: '16px', objectFit: 'contain' }} />
              )}
              <h4 style={{ textAlign: 'center', fontSize: '1.1rem', marginBottom: '16px', color: '#fff' }}>{team.name}</h4>
              <Link href={`/create-manager?teamId=${team.id}`} style={{ textDecoration: 'none', width: '100%' }}>
                <button className="btn-primary" style={{ width: '100%', padding: '12px', fontSize: '1rem' }}>
                  Assumir Clube
                </button>
              </Link>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
