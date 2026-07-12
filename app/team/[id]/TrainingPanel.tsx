'use client';

// Painel de foco de treino semanal (página do Elenco)

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { setTrainingFocus } from './trainingActions';
import { showToast } from '../../components/Toast';

const FOCUS_OPTIONS = [
  { id: 'ataque', label: '⚔️ Ataque', desc: 'Finalização e drible' },
  { id: 'passe', label: '🎯 Passe', desc: 'Passe curto e longo' },
  { id: 'fisico', label: '🏃 Físico', desc: 'Velocidade e agilidade' },
  { id: 'defesa', label: '🛡️ Defesa', desc: 'Jogo aéreo e posicionamento' },
];

export default function TrainingPanel({ teamId, currentFocus }: { teamId: number; currentFocus: string | null }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const choose = async (focus: string | null) => {
    setLoading(true);
    const res = await setTrainingFocus(teamId, focus);
    showToast(res.message, res.success ? 'success' : 'error');
    setLoading(false);
    router.refresh();
  };

  return (
    <div className="glass-panel" style={{ padding: '20px 24px', marginBottom: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>🏋️ Foco de treino da semana</h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
            Aplicado a cada avanço de tempo. Jovens evoluem mais rápido — treino puxado tem risco de lesão.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {FOCUS_OPTIONS.map(opt => (
            <button
              key={opt.id}
              title={opt.desc}
              disabled={loading}
              onClick={() => choose(currentFocus === opt.id ? null : opt.id)}
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: currentFocus === opt.id ? 'bold' : 'normal',
                color: '#fff',
                background: currentFocus === opt.id ? 'rgba(74, 222, 128, 0.18)' : 'rgba(255,255,255,0.06)',
                border: currentFocus === opt.id ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                transition: 'all 0.15s',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
