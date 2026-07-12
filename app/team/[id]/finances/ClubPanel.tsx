'use client';

// Painel do clube: estádio, ingresso e torcida (página de Finanças)

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { setTicketPrice, upgradeStadium } from './actions';
import { showToast } from '../../../components/Toast';

type Props = {
  teamId: number;
  stadiumName: string;
  stadiumLevel: number;
  capacity: number;
  ticketPrice: number;
  upgradeCost: number | null;
  nextCapacity: number | null;
  budget: number;
  fanMood: number;
  fanMoodText: string;
  fanMoodEmoji: string;
  fanMoodColor: string;
  season: number;
};

const fmt = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

export default function ClubPanel(props: Props) {
  const router = useRouter();
  const [price, setPrice] = useState(props.ticketPrice);
  const [loading, setLoading] = useState<'price' | 'upgrade' | null>(null);

  const savePrice = async () => {
    setLoading('price');
    const res = await setTicketPrice(props.teamId, price);
    showToast(res.message, res.success ? 'success' : 'error');
    setLoading(null);
    router.refresh();
  };

  const doUpgrade = async () => {
    setLoading('upgrade');
    const res = await upgradeStadium(props.teamId);
    showToast(res.message, res.success ? 'success' : 'error');
    setLoading(null);
    router.refresh();
  };

  const canUpgrade = props.upgradeCost !== null && props.budget >= (props.upgradeCost ?? 0);

  return (
    <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
      <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>
        🏟️ {props.stadiumName} <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>(nível {props.stadiumLevel} · temporada {props.season})</span>
      </h3>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
        {/* Capacidade + upgrade */}
        <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Capacidade</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 'bold' }}>{props.capacity.toLocaleString('pt-BR')}</div>
          {props.upgradeCost !== null ? (
            <>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: '10px 0 8px' }}>
                Ampliar para <strong style={{ color: '#fff' }}>{props.nextCapacity?.toLocaleString('pt-BR')}</strong> lugares: <strong style={{ color: canUpgrade ? '#4ade80' : '#f87171' }}>{fmt(props.upgradeCost)}</strong>
              </div>
              <button
                className="btn-primary"
                disabled={!canUpgrade || loading !== null}
                onClick={doUpgrade}
                style={{ width: '100%', padding: '10px', fontWeight: 'bold', opacity: canUpgrade ? 1 : 0.45 }}
              >
                {loading === 'upgrade' ? 'Contratando obras...' : '🏗️ Ampliar estádio'}
              </button>
            </>
          ) : (
            <div style={{ fontSize: '0.85rem', color: '#4ade80', marginTop: '10px' }}>Nível máximo alcançado! 🏆</div>
          )}
        </div>

        {/* Preço do ingresso */}
        <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Preço do ingresso</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 'bold', color: '#facc15' }}>${price}</div>
          <input
            type="range"
            min={5}
            max={80}
            value={price}
            onChange={e => setPrice(parseInt(e.target.value, 10))}
            style={{ width: '100%', margin: '10px 0', accentColor: 'var(--color-primary)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
            <span>$5 · casa cheia</span>
            <span>$80 · elitizado</span>
          </div>
          <button
            className="btn-primary"
            disabled={loading !== null || price === props.ticketPrice}
            onClick={savePrice}
            style={{ width: '100%', padding: '10px', fontWeight: 'bold', opacity: price === props.ticketPrice ? 0.45 : 1 }}
          >
            {loading === 'price' ? 'Ajustando...' : 'Aplicar novo preço'}
          </button>
        </div>

        {/* Torcida */}
        <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Humor da torcida</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 'bold', color: props.fanMoodColor }}>
            {props.fanMoodEmoji} {props.fanMoodText}
          </div>
          <div style={{ marginTop: '10px', height: '10px', borderRadius: '5px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ width: `${props.fanMood}%`, height: '100%', background: props.fanMoodColor, transition: 'width 0.4s' }} />
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '10px', lineHeight: 1.4 }}>
            Vitórias animam a torcida e enchem o estádio. Derrotas (e vender ídolos) esvaziam a arquibancada.
          </div>
        </div>
      </div>
    </div>
  );
}
