'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { buyPlayer } from './actions';

export default function MarketUI({ players, teamId, budget }: { players: any[], teamId: number, budget: number }) {
  const [filter, setFilter] = useState('ALL');
  const [loadingId, setLoadingId] = useState<number | null>(null);

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  const handleBuy = async (playerId: number) => {
    setLoadingId(playerId);
    const res = await buyPlayer(playerId, teamId);
    if (!res.success) {
      alert("Erro na contratação: " + res.message);
    }
    setLoadingId(null);
  };

  const filteredPlayers = players.filter(p => {
    if (filter === 'ALL') return true;
    if (filter === 'ATK') return p.position === 'Attacker';
    if (filter === 'MID') return p.position === 'Midfielder';
    if (filter === 'DEF') return p.position === 'Defender';
    if (filter === 'GK') return p.position === 'Goalkeeper';
    return true;
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button className="btn-primary" onClick={() => setFilter('ALL')} style={{ opacity: filter === 'ALL' ? 1 : 0.5 }}>Todos</button>
        <button className="btn-primary" onClick={() => setFilter('ATK')} style={{ opacity: filter === 'ATK' ? 1 : 0.5 }}>Atacantes</button>
        <button className="btn-primary" onClick={() => setFilter('MID')} style={{ opacity: filter === 'MID' ? 1 : 0.5 }}>Meias</button>
        <button className="btn-primary" onClick={() => setFilter('DEF')} style={{ opacity: filter === 'DEF' ? 1 : 0.5 }}>Defensores</button>
        <button className="btn-primary" onClick={() => setFilter('GK')} style={{ opacity: filter === 'GK' ? 1 : 0.5 }}>Goleiros</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
        {filteredPlayers.slice(0, 100).map(p => {
          const isAffordable = budget >= p.contract.value;
          return (
            <div key={p.id} className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {p.photo && <Image src={p.photo} alt={p.name} width={50} height={50} style={{ borderRadius: '50%' }} />}
                <div>
                  <Link href={`/team/${teamId}/player/${p.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                    <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{p.name}</div>
                  </Link>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{p.position} • {p.contract.team.name}</div>
                </div>
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.3)', padding: '12px', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>OVR</div>
                  <div style={{ fontWeight: 'bold', color: '#4ade80' }}>{p.attributes?.overall || 50}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Valor</div>
                  <div style={{ fontWeight: 'bold', color: '#fff' }}>{formatCurrency(p.contract.value)}</div>
                </div>
              </div>

              <button 
                className="btn-primary" 
                disabled={!isAffordable || loadingId === p.id}
                onClick={() => handleBuy(p.id)}
                style={{ 
                  marginTop: 'auto', 
                  background: isAffordable ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)',
                  opacity: (!isAffordable || loadingId === p.id) ? 0.5 : 1
                }}
              >
                {loadingId === p.id ? 'Contratando...' : (isAffordable ? 'Comprar' : 'Sem Dinheiro')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
