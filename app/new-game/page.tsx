import prisma from '../../lib/prisma';
import Image from 'next/image';
import Link from 'next/link';

export default async function NewGame() {
  // Busca ligas e times do banco de dados (que foram preenchidos pelo seed)
  // Focando na Inglaterra / Premier League
  const leagues = await prisma.league.findMany({
    where: {
      name: 'Premier League'
    },
    include: {
      teams: true,
    },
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
              Selecione o seu clube para iniciar a jornada.
            </p>
          </div>
        </header>

        {leagues.length === 0 ? (
          <div className="glass-card" style={{ padding: '32px', textAlign: 'center' }}>
            <h3 style={{ marginBottom: '16px' }}>Nenhum dado encontrado</h3>
            <p style={{ color: 'var(--color-text-muted)' }}>
              Execute o script de seed para popular o banco de dados com a Premier League.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
            {leagues.map((league) => (
              <section key={league.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                  {league.logo && (
                    <Image src={league.logo} alt={league.name} width={40} height={40} />
                  )}
                  <h3 style={{ fontSize: '1.4rem' }}>{league.name}</h3>
                  <span style={{ marginLeft: 'auto', color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
                    {league.country}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '20px' }}>
                  {league.teams.map((team) => (
                    <div key={team.id} className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' }}>
                      {team.logo && (
                        <Image src={team.logo} alt={team.name} width={80} height={80} style={{ marginBottom: '16px' }} />
                      )}
                      <h4 style={{ textAlign: 'center', fontSize: '1.1rem', marginBottom: '12px' }}>{team.name}</h4>
                      <Link href={`/create-manager?teamId=${team.id}`} style={{ textDecoration: 'none' }}>
                        <button className="btn-primary" style={{ width: '100%', padding: '12px', fontSize: '1rem' }}>
                          Assumir Clube
                        </button>
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
