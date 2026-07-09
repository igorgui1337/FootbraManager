import prisma from '../../../lib/prisma';
import Image from 'next/image';
import Link from 'next/link';
import { ReactNode } from 'react';

export default async function TeamLayout({ 
  children, 
  params 
}: { 
  children: ReactNode; 
  params: Promise<{ id: string }> | { id: string } 
}) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      league: true,
      manager: true
    }
  });

  if (!team) {
    return <div style={{ textAlign: 'center', marginTop: '100px' }}>Clube não encontrado.</div>;
  }

  return (
    <div className="app-layout animate-fade-in">
      {/* Menu Lateral Fixo do Clube */}
      <aside className="sidebar glass-panel">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            {team.logo && <Image src={team.logo} alt={team.name} width={80} height={80} style={{ marginBottom: '16px' }} />}
            <h1 style={{ fontSize: '1.2rem', color: '#fff' }}>{team.name}</h1>
          </div>

          {team.manager && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px', background: 'rgba(0,0,0,0.3)', borderRadius: '12px', marginBottom: '32px', border: '1px solid rgba(255,255,255,0.05)' }}>
              {team.manager.avatarUrl && (
                <Image src={team.manager.avatarUrl} alt="Treinador" width={50} height={50} style={{ borderRadius: '50%', border: '2px solid var(--color-primary)', objectFit: 'cover' }} />
              )}
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Mister</div>
                <div style={{ fontWeight: 'bold', color: '#fff' }}>{team.manager.nickname}</div>
              </div>
            </div>
          )}
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>{team.league.name}</p>
        </div>

        <nav style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Link href={`/team/${team.id}`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              👥 Elenco Principal
            </button>
          </Link>
          <Link href={`/team/${team.id}/tactics`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              ⚽ Táticas
            </button>
          </Link>
          <Link href={`/team/${team.id}/calendar`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              📅 Calendário
            </button>
          </Link>
          <Link href={`/team/${team.id}/standings`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              🏆 Classificação
            </button>
          </Link>
          <Link href={`/team/${team.id}/finances`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              💰 Finanças
            </button>
          </Link>
          <Link href={`/team/${team.id}/market`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'left', background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              🛒 Mercado
            </button>
          </Link>
        </nav>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Link href={`/team/${team.id}/save`} style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'center', background: 'rgba(0, 255, 136, 0.2)', color: '#4ade80', border: '1px solid rgba(0, 255, 136, 0.4)', boxShadow: 'none' }}>
              💾 Salvar Jogo
            </button>
          </Link>
          <Link href="/" style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', textAlign: 'center', background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.4)', boxShadow: 'none' }}>
              🚪 Sair para o Menu
            </button>
          </Link>
        </div>
      </aside>

      {/* Conteúdo Dinâmico (Páginas) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {children}
      </div>
    </div>
  );
}
