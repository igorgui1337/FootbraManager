'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { buyPlayer } from './actions';

export default function MarketUI({ players, teamId, budget }: { players: any[], teamId: number, budget: number }) {
  const [filter, setFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [negotiatingId, setNegotiatingId] = useState<number | null>(null);
  const [proposedWage, setProposedWage] = useState<number | string>('');

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  const handleBuy = async (playerId: number) => {
    const wage = Number(proposedWage);
    if (!wage || wage <= 0) {
      alert("Insira um salário válido.");
      return;
    }

    setLoadingId(playerId);
    const res = await buyPlayer(playerId, teamId, wage);
    if (!res.success) {
      alert("Erro na negociação: " + res.message);
    } else {
      setNegotiatingId(null);
      setProposedWage('');
      alert("Jogador contratado com sucesso!");
    }
    setLoadingId(null);
  };

  const filteredPlayers = players.filter(p => {
    if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    if (filter === 'ALL') return true;
    if (filter === 'ATK') return p.position === 'Attacker';
    if (filter === 'MID') return p.position === 'Midfielder';
    if (filter === 'DEF') return p.position === 'Defender';
    if (filter === 'GK') return p.position === 'Goalkeeper';
    return true;
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input 
          type="text" 
          placeholder="Buscar jogador..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)', background: 'rgba(0,0,0,0.3)', color: '#fff', outline: 'none', flex: 1, minWidth: '200px' }}
        />
        <button className="btn-primary" onClick={() => setFilter('ALL')} style={{ opacity: filter === 'ALL' ? 1 : 0.5 }}>Todos</button>
        <button className="btn-primary" onClick={() => setFilter('ATK')} style={{ opacity: filter === 'ATK' ? 1 : 0.5 }}>Atacantes</button>
        <button className="btn-primary" onClick={() => setFilter('MID')} style={{ opacity: filter === 'MID' ? 1 : 0.5 }}>Meias</button>
        <button className="btn-primary" onClick={() => setFilter('DEF')} style={{ opacity: filter === 'DEF' ? 1 : 0.5 }}>Defensores</button>
        <button className="btn-primary" onClick={() => setFilter('GK')} style={{ opacity: filter === 'GK' ? 1 : 0.5 }}>Goleiros</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
        {filteredPlayers.slice(0, 100).map(p => {
          const isAffordable = budget >= p.contract.value;
          const isNegotiating = negotiatingId === p.id;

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

              {isNegotiating ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: 'auto', background: 'rgba(0,0,0,0.4)', padding: '12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Salário Atual: {formatCurrency(p.contract.wage)}</div>
                  <input 
                    type="number" 
                    placeholder="Sua proposta salarial" 
                    value={proposedWage}
                    onChange={(e) => setProposedWage(e.target.value)}
                    style={{ padding: '8px', borderRadius: '6px', border: '1px solid var(--color-border)', background: 'transparent', color: '#fff' }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      className="btn-primary" 
                      onClick={() => handleBuy(p.id)}
                      disabled={loadingId === p.id}
                      style={{ flex: 1, padding: '8px', background: '#4ade80', color: '#000' }}
                    >
                      {loadingId === p.id ? '...' : 'Enviar'}
                    </button>
                    <button 
                      className="btn-primary" 
                      onClick={() => { setNegotiatingId(null); setProposedWage(''); }}
                      disabled={loadingId === p.id}
                      style={{ flex: 1, padding: '8px', background: 'transparent', border: '1px solid var(--color-border)' }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button 
                  className="btn-primary" 
                  disabled={!isAffordable}
                  onClick={() => {
                    setNegotiatingId(p.id);
                    setProposedWage(p.contract.wage);
                  }}
                  style={{ 
                    marginTop: 'auto', 
                    background: isAffordable ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)',
                    opacity: (!isAffordable) ? 0.5 : 1
                  }}
                >
                  {isAffordable ? 'Negociar' : 'Sem Dinheiro'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
