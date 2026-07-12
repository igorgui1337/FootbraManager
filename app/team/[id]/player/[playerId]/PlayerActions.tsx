'use client';

// Ações do Mister no perfil do jogador: conversas individuais + renovação

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { talkToPlayer, renewContract, type TalkKind } from './actions';
import { showToast } from '../../../../components/Toast';

type Props = {
  teamId: number;
  playerId: number;
  playerFirstName: string;
  newWage: number;
  signingBonus: number;
  currentWage: number;
  endDateText: string;
  canAffordRenewal: boolean;
};

const fmt = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

const TALKS: { kind: TalkKind; label: string; desc: string }[] = [
  { kind: 'PRAISE', label: '👏 Elogiar', desc: 'Moral sobe — mas elogiar demais acomoda.' },
  { kind: 'DEMAND', label: '📢 Cobrar', desc: 'Moral cai um pouco, mentalidade sobe. Arriscado com jogador em baixa.' },
  { kind: 'PROMISE', label: '🤝 Prometer protagonismo', desc: 'Grande injeção de moral.' },
];

export default function PlayerActions(props: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);

  const talk = async (kind: TalkKind) => {
    setLoading(kind);
    const res = await talkToPlayer(props.teamId, props.playerId, kind);
    showToast(res.message, res.success ? 'success' : 'warning');
    setLoading(null);
    router.refresh();
  };

  const renew = async () => {
    setLoading('RENEW');
    const res = await renewContract(props.teamId, props.playerId);
    showToast(res.message, res.success ? 'success' : 'error');
    setLoading(null);
    router.refresh();
  };

  return (
    <div style={{ background: '#1e293b', borderRadius: '8px', padding: '20px' }}>
      <h3 style={{ color: '#60a5fa', fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '16px', letterSpacing: '1px' }}>
        Gestão do Atleta
      </h3>

      {/* Conversas */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
        {TALKS.map(t => (
          <button
            key={t.kind}
            disabled={loading !== null}
            onClick={() => talk(t.kind)}
            title={t.desc}
            style={{
              textAlign: 'left', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer',
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff',
              opacity: loading !== null && loading !== t.kind ? 0.5 : 1,
            }}
          >
            <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{loading === t.kind ? '⏳ Conversando...' : t.label}</div>
            <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.55)', marginTop: '2px' }}>{t.desc}</div>
          </button>
        ))}
      </div>

      {/* Renovação */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '16px' }}>
        <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.7)', marginBottom: '10px', lineHeight: 1.5 }}>
          Contrato atual: <strong style={{ color: '#fff' }}>{fmt(props.currentWage)}/mês</strong> até <strong style={{ color: '#fff' }}>{props.endDateText}</strong>
          <br />
          Pedida para renovar (3 anos): <strong style={{ color: '#facc15' }}>{fmt(props.newWage)}/mês</strong> + luvas de <strong style={{ color: props.canAffordRenewal ? '#4ade80' : '#f87171' }}>{fmt(props.signingBonus)}</strong>
        </div>
        <button
          disabled={loading !== null || !props.canAffordRenewal}
          onClick={renew}
          style={{
            width: '100%', padding: '12px', borderRadius: '8px', border: 'none', cursor: 'pointer',
            fontWeight: 'bold', background: props.canAffordRenewal ? '#4ade80' : 'rgba(255,255,255,0.1)',
            color: props.canAffordRenewal ? '#000' : 'rgba(255,255,255,0.4)',
          }}
        >
          {loading === 'RENEW' ? '✍️ Assinando...' : `✍️ Renovar contrato de ${props.playerFirstName}`}
        </button>
        {!props.canAffordRenewal && (
          <div style={{ fontSize: '0.75rem', color: '#f87171', marginTop: '6px' }}>Orçamento insuficiente para as luvas.</div>
        )}
      </div>
    </div>
  );
}
