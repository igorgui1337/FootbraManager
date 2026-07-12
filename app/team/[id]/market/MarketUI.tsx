'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { makeTransferOffer, respondCounterOffer, withdrawOffer } from './actions';
import { showToast } from '../../../components/Toast';
import ContractNegotiation from '../../../components/ContractNegotiation';
import { positionLabel } from '../../../../lib/liveMatch/engine';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

type Offer = {
  id: number;
  playerId: number;
  status: string;
  offerValue: number;
  counterValue: number | null;
  agreedValue: number | null;
  lockUntil: string | null;
};

export default function MarketUI({ players, offers, teamId, budget, gameDate }: { players: any[], offers: Offer[], teamId: number, budget: number, gameDate: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [offeringId, setOfferingId] = useState<number | null>(null);
  const [offerValue, setOfferValue] = useState<number | string>('');
  const [negotiatingContractId, setNegotiatingContractId] = useState<number | null>(null);

  const now = new Date(gameDate);
  const offerByPlayer = new Map<number, Offer>();
  for (const o of offers) {
    const existing = offerByPlayer.get(o.playerId);
    // Prioriza negociações ativas sobre travas antigas
    if (!existing || ['PENDING_CLUB', 'COUNTER_OFFER', 'CLUB_ACCEPTED'].includes(o.status)) {
      if (o.status === 'PLAYER_REJECTED' && o.lockUntil && new Date(o.lockUntil) <= now) continue; // trava expirada
      offerByPlayer.set(o.playerId, o);
    }
  }

  const handleSendOffer = async (playerId: number) => {
    const value = Number(offerValue);
    if (!value || value <= 0) { showToast('Insira um valor válido para a proposta.', 'warning'); return; }

    setLoadingId(playerId);
    const res = await makeTransferOffer(playerId, teamId, value);
    showToast(res.message, res.success ? 'info' : 'error');
    if (res.success) { setOfferingId(null); setOfferValue(''); router.refresh(); }
    setLoadingId(null);
  };

  const handleCounter = async (offerId: number, accept: boolean) => {
    setLoadingId(offerId);
    const res = await respondCounterOffer(offerId, teamId, accept);
    showToast(res.message, res.success ? (accept ? 'success' : 'info') : 'error');
    router.refresh();
    setLoadingId(null);
  };

  const handleWithdraw = async (offerId: number) => {
    setLoadingId(offerId);
    await withdrawOffer(offerId, teamId);
    showToast('Proposta retirada.', 'info');
    router.refresh();
    setLoadingId(null);
  };

  const filteredPlayers = players.filter(p => {
    if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    if (filter === 'ALL') return true;
    if (filter === 'ATK') return p.position === 'Attacker';
    if (filter === 'WNG') return p.position === 'Winger';
    if (filter === 'MID') return p.position === 'Midfielder';
    if (filter === 'FB') return p.position === 'Fullback';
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
        <button className="btn-primary" onClick={() => setFilter('GK')} style={{ opacity: filter === 'GK' ? 1 : 0.5 }}>Goleiros</button>
        <button className="btn-primary" onClick={() => setFilter('DEF')} style={{ opacity: filter === 'DEF' ? 1 : 0.5 }}>Zagueiros</button>
        <button className="btn-primary" onClick={() => setFilter('FB')} style={{ opacity: filter === 'FB' ? 1 : 0.5 }}>Laterais</button>
        <button className="btn-primary" onClick={() => setFilter('MID')} style={{ opacity: filter === 'MID' ? 1 : 0.5 }}>Meias</button>
        <button className="btn-primary" onClick={() => setFilter('WNG')} style={{ opacity: filter === 'WNG' ? 1 : 0.5 }}>Pontas</button>
        <button className="btn-primary" onClick={() => setFilter('ATK')} style={{ opacity: filter === 'ATK' ? 1 : 0.5 }}>Atacantes</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
        {filteredPlayers.slice(0, 100).map(p => {
          const offer = offerByPlayer.get(p.id);
          const isOffering = offeringId === p.id;
          const isAffordable = budget >= p.contract.value;

          let negotiationBlock = null;

          if (offer?.status === 'PENDING_CLUB') {
            negotiationBlock = (
              <div style={{ marginTop: 'auto', background: 'rgba(96, 165, 250, 0.1)', border: '1px solid rgba(96, 165, 250, 0.35)', padding: '12px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.85rem', color: '#93c5fd', marginBottom: '8px' }}>
                  📨 Proposta de {formatCurrency(offer.offerValue)} enviada. Avance o tempo para receber a resposta.
                </div>
                <button className="btn-primary" onClick={() => handleWithdraw(offer.id)} disabled={loadingId === offer.id}
                  style={{ width: '100%', padding: '6px', background: 'transparent', border: '1px solid var(--color-border)', fontSize: '0.8rem' }}>
                  Retirar proposta
                </button>
              </div>
            );
          } else if (offer?.status === 'COUNTER_OFFER' && offer.counterValue) {
            const canPay = budget >= offer.counterValue;
            negotiationBlock = (
              <div style={{ marginTop: 'auto', background: 'rgba(250, 204, 21, 0.08)', border: '1px solid rgba(250, 204, 21, 0.4)', padding: '12px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.85rem', color: '#fde047', marginBottom: '8px' }}>
                  💰 Contraproposta: o clube pede <strong>{formatCurrency(offer.counterValue)}</strong>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn-primary" onClick={() => handleCounter(offer.id, true)} disabled={loadingId === offer.id || !canPay}
                    style={{ flex: 1, padding: '8px', background: canPay ? '#4ade80' : 'rgba(255,255,255,0.1)', color: '#000', fontSize: '0.8rem', opacity: canPay ? 1 : 0.5 }}>
                    {canPay ? 'Aceitar' : 'Sem verba'}
                  </button>
                  <button className="btn-primary" onClick={() => handleCounter(offer.id, false)} disabled={loadingId === offer.id}
                    style={{ flex: 1, padding: '8px', background: 'transparent', border: '1px solid var(--color-border)', fontSize: '0.8rem' }}>
                    Desistir
                  </button>
                </div>
              </div>
            );
          } else if (offer?.status === 'CLUB_ACCEPTED') {
            negotiationBlock = (
              <div style={{ marginTop: 'auto', background: 'rgba(74, 222, 128, 0.08)', border: '1px solid rgba(74, 222, 128, 0.4)', padding: '12px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.85rem', color: '#86efac', marginBottom: '8px' }}>
                  ✅ Clube aceitou {formatCurrency(offer.agreedValue || 0)}! Falta o contrato do jogador.
                </div>
                {negotiatingContractId === offer.id ? (
                  <ContractNegotiation
                    offerId={offer.id}
                    teamId={teamId}
                    playerName={p.name}
                    currentWage={p.contract.wage}
                    agreedValue={offer.agreedValue || 0}
                    onDone={() => setNegotiatingContractId(null)}
                  />
                ) : (
                  <button className="btn-primary" onClick={() => setNegotiatingContractId(offer.id)}
                    style={{ width: '100%', padding: '10px', background: '#4ade80', color: '#000', fontWeight: 'bold' }}>
                    🤝 Negociar Contrato
                  </button>
                )}
              </div>
            );
          } else if (offer?.status === 'PLAYER_REJECTED' && offer.lockUntil && new Date(offer.lockUntil) > now) {
            negotiationBlock = (
              <div style={{ marginTop: 'auto', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '12px', borderRadius: '8px', fontSize: '0.85rem', color: '#fca5a5' }}>
                🔒 Jogador recusou o contrato. Nova negociação a partir de {new Date(offer.lockUntil).toLocaleDateString('pt-BR')}.
              </div>
            );
          } else if (isOffering) {
            negotiationBlock = (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: 'auto', background: 'rgba(0,0,0,0.4)', padding: '12px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Valor de mercado: {formatCurrency(p.contract.value)}</div>
                <input
                  type="number"
                  placeholder="Valor da proposta ao clube"
                  value={offerValue}
                  onChange={(e) => setOfferValue(e.target.value)}
                  style={{ padding: '8px', borderRadius: '6px', border: '1px solid var(--color-border)', background: 'transparent', color: '#fff' }}
                />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn-primary" onClick={() => handleSendOffer(p.id)} disabled={loadingId === p.id}
                    style={{ flex: 1, padding: '8px', background: '#4ade80', color: '#000' }}>
                    {loadingId === p.id ? '...' : 'Enviar ao Clube'}
                  </button>
                  <button className="btn-primary" onClick={() => { setOfferingId(null); setOfferValue(''); }} disabled={loadingId === p.id}
                    style={{ flex: 1, padding: '8px', background: 'transparent', border: '1px solid var(--color-border)' }}>
                    Cancelar
                  </button>
                </div>
              </div>
            );
          } else {
            negotiationBlock = (
              <button
                className="btn-primary"
                onClick={() => { setOfferingId(p.id); setOfferValue(p.contract.value); }}
                style={{ marginTop: 'auto', background: isAffordable ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)', opacity: isAffordable ? 1 : 0.6 }}
              >
                📨 Enviar Proposta
              </button>
            );
          }

          return (
            <div key={p.id} className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {p.photo && <Image src={p.photo} alt={p.name} width={50} height={50} style={{ borderRadius: '50%' }} />}
                <div>
                  <Link href={`/team/${teamId}/player/${p.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                    <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{p.name}</div>
                  </Link>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{positionLabel(p.position).long} • {p.contract.team.name}</div>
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

              {negotiationBlock}
            </div>
          );
        })}
      </div>
    </div>
  );
}
