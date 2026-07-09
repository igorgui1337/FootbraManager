'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { MatchResult, MatchEvent } from '../../../../../../../lib/matchEngine';
import { useRouter } from 'next/navigation';
import { finishMatch } from './actions';

export default function MatchSimulation({ match, result, teamId }: { match: any, result: MatchResult, teamId: number }) {
  const [minute, setMinute] = useState(0);
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [finished, setFinished] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (finished) return;

    const timer = setInterval(() => {
      setMinute(prev => {
        const nextMin = prev + 1;
        if (nextMin > 90) {
          clearInterval(timer);
          setFinished(true);
          return 90;
        }
        
        const newEvents = result.events.filter(e => e.minute === nextMin);
        if (newEvents.length > 0) {
          setEvents(curr => [...newEvents, ...curr]);
          newEvents.forEach(e => {
            if (e.type === 'GOAL') {
              if (e.teamId === match.homeTeamId) setHomeScore(s => s + 1);
              if (e.teamId === match.awayTeamId) setAwayScore(s => s + 1);
            }
          });
        }
        
        return nextMin;
      });
    }, 120); // 120ms por minuto = ~11 segundos por jogo

    return () => clearInterval(timer);
  }, [finished, result, match.homeTeamId, match.awayTeamId]);

  const handleFinish = async () => {
    setIsSaving(true);
    await finishMatch(match.id, homeScore, awayScore, teamId);
    router.push(`/team/${teamId}/calendar`);
  };

  return (
    <div className="glass-panel" style={{ padding: '40px', maxWidth: '800px', margin: '0 auto' }}>
      {/* Ticker / Placar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px' }}>
        <div style={{ textAlign: 'center', flex: 1 }}>
          {match.homeTeam.logo && <Image src={match.homeTeam.logo} width={100} height={100} alt="home" />}
          <div style={{ fontSize: '1.2rem', fontWeight: 'bold', marginTop: '16px' }}>{match.homeTeam.name}</div>
        </div>

        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', color: 'var(--color-primary)', fontWeight: 'bold', marginBottom: '8px' }}>
            {minute}'
          </div>
          <div style={{ fontSize: '3.5rem', fontWeight: 'bold', background: 'rgba(0,0,0,0.5)', borderRadius: '16px', padding: '16px' }}>
            {homeScore} - {awayScore}
          </div>
          {finished && (
            <div style={{ color: '#4ade80', fontWeight: 'bold', marginTop: '8px' }}>FIM DE JOGO</div>
          )}
        </div>

        <div style={{ textAlign: 'center', flex: 1 }}>
          {match.awayTeam.logo && <Image src={match.awayTeam.logo} width={100} height={100} alt="away" />}
          <div style={{ fontSize: '1.2rem', fontWeight: 'bold', marginTop: '16px' }}>{match.awayTeam.name}</div>
        </div>
      </div>

      {/* Lista de Eventos */}
      <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '12px', padding: '24px', minHeight: '200px', maxHeight: '300px', overflowY: 'auto' }}>
        <h4 style={{ marginBottom: '16px', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>Momentos da Partida</h4>
        {events.length === 0 && <div style={{ color: 'var(--color-text-muted)' }}>O jogo está rolando...</div>}
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {events.map((e, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '16px', alignItems: 'center', animation: 'fadeIn 0.3s ease-out' }}>
              <div style={{ fontWeight: 'bold', color: 'var(--color-primary)', width: '40px' }}>{e.minute}'</div>
              <div style={{ background: e.teamId === match.homeTeamId ? 'var(--color-primary)' : '#facc15', color: '#000', padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold' }}>
                GOL!
              </div>
              <div>
                <strong>{e.player}</strong> ({e.teamId === match.homeTeamId ? match.homeTeam.name : match.awayTeam.name})
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: '32px', textAlign: 'center' }}>
        <button 
          className="btn-primary" 
          onClick={handleFinish} 
          disabled={!finished || isSaving}
          style={{ padding: '16px 40px', fontSize: '1.2rem', opacity: (!finished || isSaving) ? 0.5 : 1 }}
        >
          {finished ? (isSaving ? 'Salvando...' : 'Voltar ao Calendário') : 'Simulando Partida...'}
        </button>
      </div>
    </div>
  );
}
