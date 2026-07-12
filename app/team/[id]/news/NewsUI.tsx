'use client';

import { markAllNewsAsRead, resolveDecision } from './actions';
import { respondCounterOffer } from '../market/actions';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ContractNegotiation from '../../../components/ContractNegotiation';
import { showToast } from '../../../components/Toast';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

const typeInfo: Record<string, { label: string; color: string }> = {
  INJURY: { label: '🏥 Lesão', color: '#ef4444' },
  TRAINING: { label: '💪 Treino', color: '#4ade80' },
  BOARD: { label: '💼 Diretoria', color: '#60a5fa' },
  DRAMA: { label: '🎭 Bastidores', color: '#f472b6' },
  DECISION: { label: '⚖️ Decisão', color: '#facc15' },
  EVOLUTION: { label: '📈 Evolução', color: '#a78bfa' },
  MORALE: { label: '😄 Vestiário', color: '#fb923c' },
  TRANSFER: { label: '🤝 Transferência', color: '#4ade80' },
};

// ---------- Card de evento RPG com decisão ----------
function DecisionCard({ item, teamId }: { item: any, teamId: number }) {
  const [resolving, setResolving] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const router = useRouter();

  const options: { label: string; description: string }[] = item.optionsJson ? JSON.parse(item.optionsJson) : [];
  const isPending = item.decisionTaken === null && !feedback;

  const handleChoice = async (index: number) => {
    setResolving(index);
    const res = await resolveDecision(item.id, index, teamId);
    if (res.success && res.resolutionText) {
      setFeedback(res.resolutionText);
    }
    setResolving(null);
    router.refresh();
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', borderLeft: isPending ? '4px solid #facc15' : '4px solid transparent', background: isPending ? 'rgba(250, 204, 21, 0.06)' : 'rgba(0,0,0,0.2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#facc15', border: '1px solid rgba(250, 204, 21, 0.4)', borderRadius: '6px', padding: '2px 8px' }}>
            {isPending ? '⚖️ DECISÃO PENDENTE' : '⚖️ Decisão tomada'}
          </span>
          <h4 style={{ fontSize: '1.2rem', margin: 0, color: '#fff' }}>{item.title}</h4>
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
          {new Date(item.date).toLocaleDateString('pt-BR')}
        </div>
      </div>

      <p style={{ color: 'var(--color-text-muted)', lineHeight: '1.5', marginBottom: '16px' }}>{item.content}</p>

      {isPending ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {options.map((opt, i) => (
            <button
              key={i}
              onClick={() => handleChoice(i)}
              disabled={resolving !== null}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '10px',
                border: '1px solid var(--color-border)',
                background: 'rgba(255,255,255,0.05)',
                color: '#fff',
                cursor: resolving !== null ? 'wait' : 'pointer',
                opacity: resolving !== null && resolving !== i ? 0.5 : 1,
                transition: 'background 0.2s, border-color 0.2s'
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#facc15'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border)'; }}
            >
              <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                {resolving === i ? '⏳ Resolvendo...' : opt.label}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>{opt.description}</div>
            </button>
          ))}
        </div>
      ) : (
        <div style={{ padding: '14px 16px', borderRadius: '10px', background: 'rgba(74, 222, 128, 0.08)', border: '1px solid rgba(74, 222, 128, 0.3)' }}>
          {item.decisionTaken !== null && options[item.decisionTaken] && (
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
              Sua escolha: <strong style={{ color: '#fff' }}>{options[item.decisionTaken].label}</strong>
            </div>
          )}
          <div style={{ color: '#d1fae5', lineHeight: '1.5' }}>
            {feedback || item.resolutionText}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Card de transferência com ações inline ----------
function TransferNewsCard({ item, offer, teamId, budget }: { item: any, offer: any, teamId: number, budget: number }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);

  const isActionable = offer && ['CLUB_ACCEPTED', 'COUNTER_OFFER'].includes(offer.status);

  const handleCounter = async (accept: boolean) => {
    setLoading(true);
    const res = await respondCounterOffer(offer.id, teamId, accept);
    showToast(res.message, res.success ? (accept ? 'success' : 'info') : 'error');
    setLoading(false);
    router.refresh();
  };

  const statusChip = () => {
    if (!offer) return null;
    const map: Record<string, { text: string; color: string }> = {
      COMPLETED: { text: '✅ Concluída', color: '#4ade80' },
      CLUB_REJECTED: { text: '❌ Recusada pelo clube', color: '#ef4444' },
      PLAYER_REJECTED: { text: '🔒 Jogador recusou (72h)', color: '#f87171' },
      WITHDRAWN: { text: '🚪 Você desistiu', color: '#94a3b8' },
      PENDING_CLUB: { text: '⏳ Aguardando clube', color: '#60a5fa' },
    };
    const s = map[offer.status];
    if (!s) return null;
    return (
      <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: s.color, border: `1px solid ${s.color}44`, borderRadius: '6px', padding: '2px 8px', whiteSpace: 'nowrap' }}>
        {s.text}
      </span>
    );
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', borderLeft: isActionable ? '4px solid #4ade80' : '4px solid transparent', background: isActionable ? 'rgba(74, 222, 128, 0.05)' : (!item.isRead ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.2)') }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {!item.isRead && !isActionable && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--color-primary)' }}></span>}
          <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#4ade80', border: '1px solid rgba(74, 222, 128, 0.4)', borderRadius: '6px', padding: '2px 8px', whiteSpace: 'nowrap' }}>
            🤝 Transferência
          </span>
          {!isActionable && statusChip()}
          <h4 style={{ fontSize: '1.2rem', margin: 0, color: '#fff' }}>{item.title}</h4>
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
          {new Date(item.date).toLocaleDateString('pt-BR')}
        </div>
      </div>

      <p style={{ color: 'var(--color-text-muted)', lineHeight: '1.5', marginBottom: isActionable ? '16px' : 0 }}>{item.content}</p>

      {/* Contraproposta: aceitar ou desistir aqui mesmo */}
      {offer?.status === 'COUNTER_OFFER' && offer.counterValue && (
        <div style={{ background: 'rgba(250, 204, 21, 0.08)', border: '1px solid rgba(250, 204, 21, 0.4)', padding: '14px 16px', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.9rem', color: '#fde047', marginBottom: '10px' }}>
            💰 O clube pede <strong>{formatCurrency(offer.counterValue)}</strong> por {offer.playerName}.
            {budget < offer.counterValue && <span style={{ color: '#f87171' }}> (Orçamento insuficiente: {formatCurrency(budget)})</span>}
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn-primary" onClick={() => handleCounter(true)} disabled={loading || budget < offer.counterValue}
              style={{ flex: 1, padding: '10px', background: budget >= offer.counterValue ? '#4ade80' : 'rgba(255,255,255,0.1)', color: '#000', fontWeight: 'bold', opacity: budget >= offer.counterValue ? 1 : 0.5 }}>
              {loading ? '...' : `Aceitar ${formatCurrency(offer.counterValue)}`}
            </button>
            <button className="btn-primary" onClick={() => handleCounter(false)} disabled={loading}
              style={{ flex: 1, padding: '10px', background: 'transparent', border: '1px solid var(--color-border)' }}>
              Desistir da negociação
            </button>
          </div>
        </div>
      )}

      {/* Clube aceitou: negociar contrato expandindo dentro da mensagem */}
      {offer?.status === 'CLUB_ACCEPTED' && (
        expanded ? (
          <ContractNegotiation
            offerId={offer.id}
            teamId={teamId}
            playerName={offer.playerName}
            currentWage={offer.currentWage}
            agreedValue={offer.agreedValue || 0}
            onDone={() => setExpanded(false)}
          />
        ) : (
          <button
            className="btn-primary"
            onClick={() => setExpanded(true)}
            style={{ width: '100%', padding: '12px', background: '#4ade80', color: '#000', fontWeight: 'bold' }}
          >
            🤝 Negociar Contrato com {offer.playerName}
          </button>
        )
      )}
    </div>
  );
}

// ---------- Lista principal ----------
export default function NewsUI({ newsList, teamId, transferData = {}, budget = 0 }: { newsList: any[], teamId: number, transferData?: Record<number, any>, budget?: number }) {
  const [loading, setLoading] = useState(false);

  const handleMarkAsRead = async () => {
    setLoading(true);
    await markAllNewsAsRead(teamId);
    setLoading(false);
  };

  const hasUnread = newsList.some(n => !n.isRead && !n.requiresDecision);
  const pendingDecisions = newsList.filter(n => n.requiresDecision && n.decisionTaken === null).length;

  const getOffer = (item: any) => {
    if (item.type !== 'TRANSFER' || !item.eventKey?.startsWith('offer:')) return null;
    return transferData[parseInt(item.eventKey.split(':')[1], 10)] || null;
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.2rem', color: 'var(--color-text-muted)' }}>
          Sua Caixa de Entrada
          {pendingDecisions > 0 && (
            <span style={{ marginLeft: '12px', fontSize: '0.85rem', color: '#facc15' }}>
              ⚠️ {pendingDecisions} decisão(ões) aguardando você
            </span>
          )}
        </h3>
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
          newsList.map(item => {
            if (item.requiresDecision) {
              return <DecisionCard key={item.id} item={item} teamId={teamId} />;
            }

            const offer = getOffer(item);
            if (item.type === 'TRANSFER') {
              return <TransferNewsCard key={item.id} item={item} offer={offer} teamId={teamId} budget={budget} />;
            }

            const info = typeInfo[item.type] || { label: item.type, color: 'var(--color-text-muted)' };

            return (
              <div key={item.id} className="glass-panel" style={{ padding: '24px', borderLeft: !item.isRead ? '4px solid var(--color-primary)' : '4px solid transparent', background: !item.isRead ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {!item.isRead && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--color-primary)' }}></span>}
                    <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: info.color, border: `1px solid ${info.color}44`, borderRadius: '6px', padding: '2px 8px', whiteSpace: 'nowrap' }}>{info.label}</span>
                    <h4 style={{ fontSize: '1.2rem', margin: 0, color: '#fff' }}>{item.title}</h4>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    {new Date(item.date).toLocaleDateString('pt-BR')}
                  </div>
                </div>
                <p style={{ color: 'var(--color-text-muted)', lineHeight: '1.5' }}>{item.content}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
