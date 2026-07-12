'use client';

import { useEffect, useState } from 'react';

// Sistema de notificações in-game (substitui os alert() do navegador).
// Uso em qualquer componente client: import { showToast } from '.../Toast';
// showToast('Mensagem', 'success' | 'error' | 'info' | 'warning')

export type ToastType = 'success' | 'error' | 'info' | 'warning';

type ToastItem = {
  id: number;
  message: string;
  type: ToastType;
  leaving?: boolean;
};

export function showToast(message: string, type: ToastType = 'info') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('game-toast', { detail: { message, type } }));
}

const typeStyles: Record<ToastType, { border: string; icon: string; glow: string }> = {
  success: { border: '#4ade80', icon: '✅', glow: 'rgba(74, 222, 128, 0.25)' },
  error:   { border: '#ef4444', icon: '❌', glow: 'rgba(239, 68, 68, 0.25)' },
  warning: { border: '#facc15', icon: '⚠️', glow: 'rgba(250, 204, 21, 0.25)' },
  info:    { border: '#60a5fa', icon: '📨', glow: 'rgba(96, 165, 250, 0.25)' },
};

const DURATION = 4500;

export default function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let counter = 0;

    const handler = (e: Event) => {
      const { message, type } = (e as CustomEvent).detail as { message: string; type: ToastType };
      const id = ++counter + Date.now();

      setToasts(prev => [...prev, { id, message, type }]);

      // Inicia animação de saída um pouco antes de remover
      setTimeout(() => {
        setToasts(prev => prev.map(t => (t.id === id ? { ...t, leaving: true } : t)));
      }, DURATION - 350);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, DURATION);
    };

    window.addEventListener('game-toast', handler);
    return () => window.removeEventListener('game-toast', handler);
  }, []);

  const dismiss = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

  return (
    <>
      <style>{`
        @keyframes toastIn {
          from { transform: translateX(120%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes toastOut {
          from { transform: translateX(0);    opacity: 1; }
          to   { transform: translateX(120%); opacity: 0; }
        }
      `}</style>
      <div style={{
        position: 'fixed', top: '24px', right: '24px', zIndex: 2000,
        display: 'flex', flexDirection: 'column', gap: '12px', width: '360px', maxWidth: 'calc(100vw - 48px)',
        pointerEvents: 'none'
      }}>
        {toasts.map(t => {
          const s = typeStyles[t.type];
          return (
            <div
              key={t.id}
              onClick={() => dismiss(t.id)}
              style={{
                pointerEvents: 'auto',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px',
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.92)',
                backdropFilter: 'blur(12px)',
                border: `1px solid ${s.border}55`,
                borderLeft: `4px solid ${s.border}`,
                boxShadow: `0 8px 24px rgba(0,0,0,0.5), 0 0 20px ${s.glow}`,
                color: '#fff',
                fontSize: '0.9rem',
                lineHeight: 1.45,
                animation: `${t.leaving ? 'toastOut' : 'toastIn'} 0.35s ease-out forwards`,
              }}
              title="Clique para fechar"
            >
              <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{s.icon}</span>
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
