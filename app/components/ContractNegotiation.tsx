'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { negotiateContract } from '../team/[id]/market/actions';
import { showToast } from './Toast';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

// Painel inline de negociação de contrato com o jogador (salário + duração).
// Usado dentro do card do Mercado e expandido dentro da notícia na inbox.
export default function ContractNegotiation({
  offerId,
  teamId,
  playerName,
  currentWage,
  agreedValue,
  onDone
}: {
  offerId: number;
  teamId: number;
  playerName: string;
  currentWage: number;
  agreedValue: number;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [wage, setWage] = useState<number>(Math.round(currentWage * 1.2));
  const [years, setYears] = useState<number>(3);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSubmit = async () => {
    setLoading(true);
    const res = await negotiateContract(offerId, teamId, wage, years);
    setResult({ ok: res.success, msg: res.message });
    showToast(res.message, res.success ? 'success' : 'error');
    setLoading(false);

    setTimeout(() => {
      onDone?.();
      router.refresh();
    }, res.success ? 1500 : 2800);
  };

  if (result) {
    return (
      <div style={{
        padding: '14px 16px', borderRadius: '10px', lineHeight: 1.5, fontSize: '0.9rem',
        background: result.ok ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)',
        border: `1px solid ${result.ok ? 'rgba(74, 222, 128, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
        color: result.ok ? '#d1fae5' : '#fecaca'
      }}>
        {result.ok ? '✅ ' : '❌ '}{result.msg}
      </div>
    );
  }

  const wageDiff = currentWage > 0 ? Math.round(((wage - currentWage) / currentWage) * 100) : 0;

  return (
    <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', fontSize: '0.85rem' }}>
        <span style={{ color: 'var(--color-text-muted)' }}>
          💼 Contrato de <strong style={{ color: '#fff' }}>{playerName}</strong>
        </span>
        <span style={{ color: 'var(--color-text-muted)' }}>
          Taxa acordada: <strong style={{ color: '#4ade80' }}>{formatCurrency(agreedValue)}</strong>
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '14px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
            Salário oferecido <span style={{ color: wageDiff >= 0 ? '#4ade80' : '#f87171' }}>({wageDiff >= 0 ? '+' : ''}{wageDiff}%)</span>
          </label>
          <input
            type="number"
            value={wage}
            onChange={(e) => setWage(Number(e.target.value))}
            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', background: 'rgba(0,0,0,0.4)', color: '#fff', boxSizing: 'border-box' }}
          />
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            Salário atual: {formatCurrency(currentWage)}
          </div>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
            Duração: <strong style={{ color: '#fff' }}>{years} ano(s)</strong>
          </label>
          <input
            type="range"
            min={1}
            max={5}
            value={years}
            onChange={(e) => setYears(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#4ade80', marginTop: '12px' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
            <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>
          </div>
        </div>
      </div>

      <button
        className="btn-primary"
        onClick={handleSubmit}
        disabled={loading}
        style={{ width: '100%', padding: '12px', background: '#4ade80', color: '#000', fontWeight: 'bold', opacity: loading ? 0.7 : 1 }}
      >
        {loading ? '🤝 Conversando com o empresário...' : '🤝 Apresentar Proposta de Contrato'}
      </button>
      <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '10px', marginBottom: 0, textAlign: 'center' }}>
        ⚠️ Se o jogador recusar, o empresário trava novas conversas por 72 horas.
      </p>
    </div>
  );
}
