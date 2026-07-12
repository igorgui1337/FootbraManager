'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { advanceTime } from './timeActions';
import { showToast } from '../../components/Toast';

export default function AdvanceTimeButton({ teamId, gameDate }: { teamId: number, gameDate: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleAdvance = async () => {
    setLoading(true);
    const res = await advanceTime(teamId);
    
    if (res.status === 'MATCH_DAY') {
      showToast(res.message, 'warning');
      router.push(`/team/${teamId}/calendar`);
    } else if (res.status === 'PENDING_DECISION') {
      showToast(res.message, 'warning');
      router.push(`/team/${teamId}/news`);
    } else if (res.status === 'NEWS') {
      showToast(res.message, 'info');
      router.push(`/team/${teamId}/news`);
    } else if (res.status === 'ADVANCED') {
      showToast(`Uma semana se passou sem grandes acontecimentos.`, 'info');
    } else {
      showToast(res.message || 'Erro ao avançar o tempo', 'error');
    }
    
    setLoading(false);
  };

  const formattedDate = new Date(gameDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div style={{ marginTop: '24px', background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--color-border)', textAlign: 'center' }}>
      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Data Atual</div>
      <div style={{ fontWeight: 'bold', color: '#fff', marginBottom: '16px' }}>{formattedDate}</div>
      <button 
        className="btn-primary" 
        onClick={handleAdvance}
        disabled={loading}
        style={{ 
          width: '100%', 
          background: 'linear-gradient(90deg, var(--color-primary) 0%, #22c55e 100%)', 
          color: '#000', 
          fontWeight: 'bold',
          boxShadow: '0 4px 14px 0 rgba(74, 222, 128, 0.39)',
          opacity: loading ? 0.7 : 1
        }}
      >
        {loading ? 'Simulando Dias...' : '⏭️ Avançar Tempo'}
      </button>
    </div>
  );
}
