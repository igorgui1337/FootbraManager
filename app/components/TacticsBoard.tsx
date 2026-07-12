"use client";

import { useState, DragEvent, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { moraleLabel } from '../../lib/morale';
import { dynamicOvr, positionZone, positionLabel } from '../../lib/liveMatch/engine';
import { saveTactics } from '../team/[id]/tactics/actions';

type Player = {
  id: number;
  name: string;
  position: string;
  baseOvr: number;
  currentOvr: number;
  morale: number;
  photo: string | null;
  x?: number; // porcentagem no campo
  y?: number; // porcentagem no campo
  inPitch: boolean;
};

// Formações pré-definidas (valores em porcentagem X, Y). `role` guia o auto-fill.
// Laterais (Fullback) nas pontas da defesa, zagueiros (Defender) no miolo;
// pontas (Winger) abertos no ataque, centroavante (Attacker) no meio.
const formations: Record<string, { x: number, y: number, role: string }[]> = {
  "4-4-2": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 18, y: 70, role: 'Fullback' }, { x: 40, y: 75, role: 'Defender' }, { x: 60, y: 75, role: 'Defender' }, { x: 82, y: 70, role: 'Fullback' },
    { x: 18, y: 40, role: 'Winger' }, { x: 42, y: 45, role: 'Midfielder' }, { x: 58, y: 45, role: 'Midfielder' }, { x: 82, y: 40, role: 'Winger' },
    { x: 38, y: 20, role: 'Attacker' }, { x: 62, y: 20, role: 'Attacker' }
  ],
  "4-3-3": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 18, y: 70, role: 'Fullback' }, { x: 40, y: 75, role: 'Defender' }, { x: 60, y: 75, role: 'Defender' }, { x: 82, y: 70, role: 'Fullback' },
    { x: 32, y: 45, role: 'Midfielder' }, { x: 50, y: 48, role: 'Midfielder' }, { x: 68, y: 45, role: 'Midfielder' },
    { x: 18, y: 22, role: 'Winger' }, { x: 50, y: 15, role: 'Attacker' }, { x: 82, y: 22, role: 'Winger' }
  ],
  "3-5-2": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 32, y: 75, role: 'Defender' }, { x: 50, y: 75, role: 'Defender' }, { x: 68, y: 75, role: 'Defender' },
    { x: 12, y: 48, role: 'Fullback' }, { x: 38, y: 45, role: 'Midfielder' }, { x: 50, y: 52, role: 'Midfielder' }, { x: 62, y: 45, role: 'Midfielder' }, { x: 88, y: 48, role: 'Fullback' },
    { x: 38, y: 20, role: 'Attacker' }, { x: 62, y: 20, role: 'Attacker' }
  ]
};

// Punição por sair da posição: importada do engine (fonte única, mesma fórmula
// usada na simulação da partida). 2D — considera zona (Y) e flanco (X).
const calculateDynamicOvr = (baseOvr: number, position: string, x?: number, y?: number) =>
  dynamicOvr(baseOvr, position, x, y);

export default function TacticsBoard({ squad, teamId, savedLineup, savedFormation }: { squad: any[], teamId: number, savedLineup?: { playerId: number, x: number, y: number }[] | null, savedFormation?: string | null }) {
  const router = useRouter();
  const [formation, setFormation] = useState<string>(savedFormation || "4-3-3");
  const [players, setPlayers] = useState<Player[]>([]);
  const [draggingPlayer, setDraggingPlayer] = useState<Player | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Inicializa com a escalação salva (se válida) ou auto-escala os melhores no 4-3-3
  useEffect(() => {
    if (savedLineup && savedLineup.length === 11) {
      const byId = new Map(savedLineup.map(s => [s.playerId, s]));
      const validIds = savedLineup.filter(s => squad.some(p => p.id === s.playerId));
      if (validIds.length === 11) {
        setPlayers(squad.map(p => {
          const baseOvr = p.attributes?.overall || 50;
          const slot = byId.get(p.id);
          return {
            id: p.id,
            name: p.name,
            position: p.position || 'N/A',
            baseOvr,
            currentOvr: calculateDynamicOvr(baseOvr, p.position || 'N/A', slot?.x, slot?.y),
            morale: p.attributes?.morale ?? 70,
            photo: p.photo,
            x: slot?.x,
            y: slot?.y,
            inPitch: !!slot,
          };
        }));
        return;
      }
    }
    // Auto-fill guiado pelos slots do 4-3-3: para cada vaga, escolhe o melhor
    // jogador livre com a posição exata do slot; senão da mesma zona; senão
    // qualquer um. Assim laterais vão pras laterais, pontas pras pontas, etc.
    const pool = [...squad].sort((a, b) => (b.attributes?.overall || 0) - (a.attributes?.overall || 0));
    const used = new Set<number>();
    const slotById = new Map<number, { x: number; y: number }>();
    for (const spot of formations["4-3-3"]) {
      let pick = pool.find(p => !used.has(p.id) && p.position === spot.role);
      if (!pick) pick = pool.find(p => !used.has(p.id) && positionZone(p.position || 'Midfielder') === positionZone(spot.role));
      if (!pick) pick = pool.find(p => !used.has(p.id));
      if (pick) { used.add(pick.id); slotById.set(pick.id, { x: spot.x, y: spot.y }); }
    }

    const initialPlayers: Player[] = squad.map(p => {
      const baseOvr = p.attributes?.overall || 50;
      const slot = slotById.get(p.id);
      return {
        id: p.id,
        name: p.name,
        position: p.position || 'N/A',
        baseOvr,
        currentOvr: calculateDynamicOvr(baseOvr, p.position || 'N/A', slot?.x, slot?.y),
        morale: p.attributes?.morale ?? 70,
        photo: p.photo,
        x: slot?.x,
        y: slot?.y,
        inPitch: !!slot,
      };
    });

    setPlayers(initialPlayers);
  }, [squad]);

  const handleDragStart = (e: DragEvent<HTMLDivElement>, playerId: number) => {
    e.dataTransfer.setData("playerId", playerId.toString());
    setDraggingPlayer(players.find(p => p.id === playerId) || null);
  };

  const handleDragEnd = () => {
    setDraggingPlayer(null);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); 
  };

  const handleDropOnPitch = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const playerId = parseInt(e.dataTransfer.getData("playerId"), 10);
    const draggedPlayer = players.find(p => p.id === playerId);
    
    // Bloquear 12º jogador no campo vazio
    if (draggedPlayer && !draggedPlayer.inPitch && players.filter(p => p.inPitch).length >= 11) {
      return; 
    }

    const rect = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - rect.left) / rect.width) * 100;
    let y = ((e.clientY - rect.top) / rect.height) * 100;

    if (formation !== "Livre") {
      setFormation("Livre"); 
    }

    setPlayers(prev => prev.map(p => {
      if (p.id === playerId) {
        return { ...p, x, y, inPitch: true, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, x, y) };
      }
      return p;
    }));
  };

  const handleDropOnBench = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const playerId = parseInt(e.dataTransfer.getData("playerId"), 10);
    setPlayers(prev => prev.map(p => {
      if (p.id === playerId) {
        return { ...p, x: undefined, y: undefined, inPitch: false, currentOvr: p.baseOvr };
      }
      return p;
    }));
  };

  const handleDropOnPlayer = (e: DragEvent<HTMLDivElement>, targetPlayerId: number) => {
    e.preventDefault();
    e.stopPropagation(); 
    
    const draggedId = parseInt(e.dataTransfer.getData("playerId"), 10);
    if (draggedId === targetPlayerId) return;

    setPlayers(prev => {
      const dragged = prev.find(p => p.id === draggedId);
      const target = prev.find(p => p.id === targetPlayerId);

      if (!dragged || !target) return prev;

      return prev.map(p => {
        if (p.id === draggedId) {
          return { ...p, inPitch: true, x: target.x, y: target.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, target.x, target.y) };
        }
        if (p.id === targetPlayerId) {
          if (dragged.inPitch) {
            return { ...p, inPitch: true, x: dragged.x, y: dragged.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, dragged.x, dragged.y) };
          } else {
            return { ...p, inPitch: false, x: undefined, y: undefined, currentOvr: p.baseOvr };
          }
        }
        return p;
      });
    });
  };

  const applyFormation = (formName: string) => {
    setFormation(formName);
    if (formName === "Livre") return;

    const spots = formations[formName];
    let spotIndex = 0;

    // Reposiciona os jogadores que já estão no campo nas novas posições disponíveis
    const updated = players.map(p => {
      if (p.inPitch && spotIndex < spots.length) {
        const spot = spots[spotIndex++];
        return { ...p, x: spot.x, y: spot.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, spot.x, spot.y) };
      }
      return p;
    });

    setPlayers(updated);
  };

  // Limpa o campo: todos os jogadores voltam para a reserva
  const clearFormation = () => {
    setFormation('Livre');
    setPlayers(prev => prev.map(p => ({ ...p, inPitch: false, x: undefined, y: undefined, currentOvr: p.baseOvr })));
    setSaveMsg('🧹 Campo limpo! Monte a escalação do zero.');
    setTimeout(() => setSaveMsg(null), 3000);
  };

  const handleSave = async () => {
    const lineup = players.filter(p => p.inPitch).map(p => ({ playerId: p.id, x: p.x!, y: p.y! }));
    if (lineup.length !== 11) {
      setSaveMsg('⚠️ Escale exatamente 11 jogadores antes de salvar.');
      return;
    }
    setSaving(true);
    setSaveMsg(null);
    const res = await saveTactics(teamId, formation, lineup);
    setSaving(false);
    setSaveMsg(res.ok ? '✅ Escalação salva! Será usada nas próximas partidas.' : `⚠️ ${res.error}`);
    setTimeout(() => setSaveMsg(null), 4000);
  };

  const pitchPlayers = players.filter(p => p.inPitch);
  
  const renderBenchGroup = (title: string, role: string) => {
    const group = players.filter(p => !p.inPitch && p.position === role).sort((a,b) => b.baseOvr - a.baseOvr);
    if (group.length === 0) return null;

    return (
      <div style={{ marginBottom: '16px' }}>
        <h4 style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-border)', paddingBottom: '4px', marginBottom: '8px' }}>{title}</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '8px' }}>
          {group.map(p => (
            <div 
              key={p.id}
              draggable
              onDragStart={(e) => handleDragStart(e, p.id)}
              className="glass-card"
              style={{ padding: '8px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'grab', background: 'rgba(0,0,0,0.3)' }}
            >
              {p.photo && <Image src={p.photo} alt={p.name} width={24} height={24} style={{ borderRadius: '50%' }} />}
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>{p.name.split(' ')[0]}</span>
                  <span 
                    onPointerDown={(e) => { e.stopPropagation(); router.push(`/team/${teamId}/player/${p.id}`); }}
                    style={{ cursor: 'pointer', fontSize: '1rem' }}
                    title="Ver Perfil"
                  >
                    🔍
                  </span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                  {positionLabel(p.position).short} • <span style={{ color: '#4ade80' }}>{p.baseOvr}</span>
                  {' '}<span title={`Moral: ${moraleLabel(p.morale).text} (${p.morale}/100)`}>{moraleLabel(p.morale).emoji}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', gap: '32px', height: '100%', alignItems: 'flex-start' }}>
      
      {/* Banco Dividido por Posições */}
      <div 
        className="glass-panel" 
        style={{ flex: 1, padding: '20px', minHeight: '500px', display: 'flex', flexDirection: 'column' }}
        onDragOver={handleDragOver}
        onDrop={handleDropOnBench}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h3 style={{ margin: 0 }}>Elenco (Reserva)</h3>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '0.9rem' }}>Tática:</label>
            <select 
              value={formation} 
              onChange={(e) => applyFormation(e.target.value)}
              style={{ padding: '6px', background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: '0.9rem' }}
            >
              <option value="Livre">Livre / Customizada</option>
              <option value="4-3-3">4-3-3 Ofensivo</option>
              <option value="4-4-2">4-4-2 Clássico</option>
              <option value="3-5-2">3-5-2</option>
            </select>

            <button
              className="btn-primary"
              onClick={clearFormation}
              title="Tira todos os jogadores do campo"
              style={{ padding: '6px 12px', fontSize: '0.9rem', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.4)', boxShadow: 'none' }}
            >
              🧹 Limpar
            </button>

            <button
              className="btn-primary"
              onClick={handleSave}
              disabled={saving}
              style={{ padding: '6px 16px', fontSize: '0.9rem', opacity: saving ? 0.6 : 1 }}
            >
              {saving ? 'Salvando...' : '💾 Salvar Escalação'}
            </button>
          </div>
        </div>

        {saveMsg && (
          <div style={{ marginBottom: '12px', padding: '8px 12px', borderRadius: '8px', background: 'rgba(0,0,0,0.3)', fontSize: '0.85rem' }}>
            {saveMsg}
          </div>
        )}

        <div style={{ overflowY: 'auto', paddingRight: '8px' }}>
          {renderBenchGroup("Goleiros", "Goalkeeper")}
          {renderBenchGroup("Zagueiros", "Defender")}
          {renderBenchGroup("Laterais", "Fullback")}
          {renderBenchGroup("Meias", "Midfielder")}
          {renderBenchGroup("Pontas", "Winger")}
          {renderBenchGroup("Atacantes", "Attacker")}
          {players.filter(p => !p.inPitch).length === 0 && (
            <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', marginTop: '40px' }}>
              Todos os jogadores estão no campo.
            </div>
          )}
        </div>
      </div>

      {/* O Campo */}
      <div className="pitch-container glass-panel" style={{ flexShrink: 0 }}>
        <div 
          className="pitch" 
          onDragOver={handleDragOver}
          onDrop={handleDropOnPitch}
        >
          <div className="pitch-line-center"></div>
          <div className="pitch-circle"></div>
          <div className="pitch-box-top"></div>
          <div className="pitch-box-bottom"></div>

          {pitchPlayers.map(p => {
            const isOvrReduced = p.currentOvr < p.baseOvr;
            
            let ovrColor = '#ef4444';
            if (p.currentOvr >= 80) ovrColor = '#4ade80';
            else if (p.currentOvr >= 70) ovrColor = '#facc15';

            const badgeBorder = isOvrReduced ? '2px solid rgba(239, 68, 68, 0.8)' : '2px solid rgba(255,255,255,0.1)';
            const badgeShadow = isOvrReduced ? '0 0 15px rgba(239, 68, 68, 0.6)' : '0 8px 16px rgba(0,0,0,0.4)';

            const isHighlighted = draggingPlayer && draggingPlayer.id !== p.id && draggingPlayer.position === p.position;

            return (
              <div 
                key={p.id}
                draggable
                onDragStart={(e) => handleDragStart(e, p.id)}
                onDragEnd={handleDragEnd}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDropOnPlayer(e, p.id)}
                className={`pitch-player ${isHighlighted ? 'highlight-position' : ''}`}
                style={{ 
                  left: `${p.x}%`, 
                  top: `${p.y}%`,
                  border: badgeBorder,
                  boxShadow: badgeShadow
                }}
                title={`${p.name} - ${positionLabel(p.position).long} | OVR Original: ${p.baseOvr} | Atual: ${p.currentOvr} | Moral: ${moraleLabel(p.morale).text} (${p.morale}/100)`}
              >
                <span style={{ color: ovrColor, textShadow: '0 2px 4px rgba(0,0,0,0.8)' }}>
                  {p.currentOvr}
                </span>
                <div className="player-name-label" style={{ color: isOvrReduced ? '#fca5a5' : '#fff', display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
                  <span>{moraleLabel(p.morale).emoji}</span>
                  <span>{p.name.split(' ')[0]}</span>
                  <span 
                    onPointerDown={(e) => { e.stopPropagation(); router.push(`/team/${teamId}/player/${p.id}`); }}
                    style={{ cursor: 'pointer', fontSize: '0.9rem' }}
                    title="Ver Perfil"
                  >
                    🔍
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
