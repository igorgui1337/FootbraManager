import Link from 'next/link';
import Image from 'next/image';
import prisma from '../../lib/prisma';

export const dynamic = 'force-dynamic';

export default async function LoadGame() {
  const savedGames = await prisma.saveGame.findMany({
    include: { team: true },
    orderBy: { currentDate: 'desc' }
  });

  return (
    <div className="app-layout animate-fade-in">
      <main className="main-content" style={{ maxWidth: '800px', margin: '0 auto' }}>
        <header style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/">
            <button className="btn-primary" style={{ background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              ← Voltar
            </button>
          </Link>
          <div>
            <h2 style={{ fontSize: '1.8rem', marginBottom: '4px' }}>Carregar Jogo (Carreira)</h2>
            <p style={{ color: 'var(--color-text-muted)' }}>
              Seu progresso é salvo automaticamente após cada rodada.
            </p>
          </div>
        </header>

        <div className="glass-panel" style={{ padding: '32px', minHeight: '300px' }}>
          {savedGames.length === 0 ? (
            <div style={{ textAlign: 'center', marginTop: '60px' }}>
              <h3 style={{ fontSize: '1.4rem', marginBottom: '12px', color: 'var(--color-text-muted)' }}>Nenhuma carreira encontrada</h3>
              <p style={{ color: 'var(--color-text-muted)' }}>
                Você ainda não começou a jogar a Premier League.
              </p>
              <Link href="/new-game">
                <button className="btn-primary" style={{ marginTop: '24px' }}>
                  Iniciar Novo Jogo
                </button>
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {savedGames.map((save) => (
                <div key={save.id} className="glass-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    {save.team.logo && (
                      <Image src={save.team.logo} alt={save.team.name} width={50} height={50} />
                    )}
                    <div>
                      <h4 style={{ fontSize: '1.4rem', marginBottom: '4px' }}>{save.team.name}</h4>
                      <span style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
                        Última vez jogado: {new Date(save.currentDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                  <Link href={`/team/${save.team.id}`}>
                    <button className="btn-primary" style={{ padding: '12px 32px' }}>
                      Continuar
                    </button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
