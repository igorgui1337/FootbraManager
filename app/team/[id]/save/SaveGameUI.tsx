'use client';

import { useState } from 'react';
import Image from 'next/image';
import { manualSaveGame } from './actions';
import Link from 'next/link';

export default function SaveGameUI({ team }: { team: any }) {
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setLoading(true);
    await manualSaveGame(team.id);
    setTimeout(() => {
      setLoading(false);
      setSaved(true);
    }, 1200); // Dramatic pause para dar imersão
  };

  return (
    <div className="main-content animate-fade-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '600px', padding: '40px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem', marginBottom: '16px' }}>Arquivo do Clube</h1>
        <p style={{ color: 'var(--color-text-muted)', marginBottom: '40px', lineHeight: '1.6' }}>
          O seu progresso é sincronizado em tempo real no banco de dados.
          No entanto, você pode gravar um ponto de restauração manual agora mesmo.
        </p>

        <div style={{ background: 'rgba(0,0,0,0.3)', padding: '24px', borderRadius: '12px', marginBottom: '40px', display: 'flex', alignItems: 'center', gap: '24px', justifyContent: 'center' }}>
          {team.manager?.avatarUrl && (
            <Image src={team.manager.avatarUrl} width={80} height={80} alt="Manager" style={{ borderRadius: '50%', border: '2px solid var(--color-primary)' }} />
          )}
          <div style={{ textAlign: 'left' }}>
            <h3 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>Carreira: {team.name}</h3>
            <div style={{ color: 'var(--color-text-muted)' }}>Treinador: {team.manager?.firstName} "{team.manager?.nickname}"</div>
            <div style={{ color: 'var(--color-text-muted)' }}>Caixa: {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(team.budget)}</div>
          </div>
        </div>

        {saved ? (
          <div className="animate-fade-in" style={{ background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', padding: '32px', borderRadius: '12px', border: '1px solid rgba(74, 222, 128, 0.3)' }}>
            <h2 style={{ fontSize: '1.8rem', marginBottom: '16px' }}>✅ Progresso Salvo!</h2>
            <p style={{ marginBottom: '24px' }}>Seu jogo foi gravado com sucesso. Sua carreira está segura.</p>
            <Link href="/" style={{ textDecoration: 'none' }}>
              <button className="btn-primary" style={{ padding: '12px 24px', background: 'var(--color-bg-card)', color: '#fff' }}>
                Voltar ao Menu Principal
              </button>
            </Link>
          </div>
        ) : (
          <button 
            onClick={handleSave}
            disabled={loading}
            className="btn-primary" 
            style={{ padding: '16px 40px', fontSize: '1.2rem', boxShadow: loading ? 'none' : '0 0 20px rgba(0,255,136,0.3)', opacity: loading ? 0.7 : 1, width: '100%' }}
          >
            {loading ? 'Gravando no disco...' : '💾 Gravar Progresso Atual'}
          </button>
        )}
      </div>
    </div>
  );
}
