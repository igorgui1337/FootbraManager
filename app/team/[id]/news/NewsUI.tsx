'use client';

import { markAllNewsAsRead } from './actions';
import { useState } from 'react';

export default function NewsUI({ newsList, teamId }: { newsList: any[], teamId: number }) {
  const [loading, setLoading] = useState(false);

  const handleMarkAsRead = async () => {
    setLoading(true);
    await markAllNewsAsRead(teamId);
    setLoading(false);
  };

  const hasUnread = newsList.some(n => !n.isRead);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.2rem', color: 'var(--color-text-muted)' }}>Sua Caixa de Entrada</h3>
        {hasUnread && (
          <button 
            className="btn-primary" 
            onClick={handleMarkAsRead} 
            disabled={loading}
            style={{ padding: '8px 16px', background: 'transparent', border: '1px solid var(--color-border)', color: '#fff' }}
          >
            {loading ? 'Marcando...' : 'Marcar todas como lidas'}
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {newsList.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', background: 'rgba(0,0,0,0.2)', borderRadius: '12px' }}>
            Nenhuma notícia recebida ainda. Jogue partidas para avançar o tempo e receber novidades.
          </div>
        ) : (
          newsList.map(item => (
            <div key={item.id} className="glass-panel" style={{ padding: '24px', borderLeft: !item.isRead ? '4px solid var(--color-primary)' : '4px solid transparent', background: !item.isRead ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {!item.isRead && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--color-primary)' }}></span>}
                  <h4 style={{ fontSize: '1.2rem', margin: 0, color: '#fff' }}>{item.title}</h4>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  {new Date(item.date).toLocaleDateString('pt-BR')}
                </div>
              </div>
              <p style={{ color: 'var(--color-text-muted)', lineHeight: '1.5' }}>{item.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
