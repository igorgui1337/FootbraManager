"use client";

import { useState, DragEvent, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Player = {
  id: number;
  name: string;
  position: string;
  baseOvr: number;
  currentOvr: number;
  photo: string | null;
  x?: number; // porcentagem no campo
  y?: number; // porcentagem no campo
  inPitch: boolean;
};

// Formações pré-definidas (valores em porcentagem X, Y)
// A ordem importa para o auto-fill: GK, DEF, DEF, DEF, DEF, MID, MID, MID, ATK, ATK, ATK
const formations: Record<string, { x: number, y: number, role: string }[]> = {
  "4-4-2": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 20, y: 70, role: 'Defender' }, { x: 40, y: 75, role: 'Defender' }, { x: 60, y: 75, role: 'Defender' }, { x: 80, y: 70, role: 'Defender' },
    { x: 20, y: 40, role: 'Midfielder' }, { x: 40, y: 45, role: 'Midfielder' }, { x: 60, y: 45, role: 'Midfielder' }, { x: 80, y: 40, role: 'Midfielder' },
    { x: 35, y: 20, role: 'Attacker' }, { x: 65, y: 20, role: 'Attacker' }
  ],
  "4-3-3": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 20, y: 70, role: 'Defender' }, { x: 40, y: 75, role: 'Defender' }, { x: 60, y: 75, role: 'Defender' }, { x: 80, y: 70, role: 'Defender' },
    { x: 30, y: 45, role: 'Midfielder' }, { x: 50, y: 45, role: 'Midfielder' }, { x: 70, y: 45, role: 'Midfielder' },
    { x: 25, y: 20, role: 'Attacker' }, { x: 50, y: 15, role: 'Attacker' }, { x: 75, y: 20, role: 'Attacker' }
  ],
  "3-5-2": [
    { x: 50, y: 90, role: 'Goalkeeper' },
    { x: 30, y: 75, role: 'Defender' }, { x: 50, y: 75, role: 'Defender' }, { x: 70, y: 75, role: 'Defender' },
    { x: 15, y: 50, role: 'Midfielder' }, { x: 35, y: 45, role: 'Midfielder' }, { x: 50, y: 55, role: 'Midfielder' }, { x: 65, y: 45, role: 'Midfielder' }, { x: 85, y: 50, role: 'Midfielder' },
    { x: 35, y: 20, role: 'Attacker' }, { x: 65, y: 20, role: 'Attacker' }
  ]
};

// Cálculo de punição por sair da posição baseada no eixo Y
const calculateDynamicOvr = (baseOvr: number, position: string, y?: number) => {
  if (y === undefined) return baseOvr; // No banco, OVR normal

  let zone = '';
  if (y >= 80) zone = 'Goalkeeper';
  else if (y >= 60) zone = 'Defender';
  else if (y >= 35) zone = 'Midfielder';
  else zone = 'Attacker';

  if (zone === position) return baseOvr; // Posição perfeita

  if (position === 'Goalkeeper') return Math.max(1, baseOvr - 40); // Goleiro jogando na linha
  if (zone === 'Goalkeeper') return Math.max(1, baseOvr - 40); // Jogador de linha no gol

  const zoneIndex = { 'Defender': 1, 'Midfielder': 2, 'Attacker': 3 };
  const diff = Math.abs((zoneIndex[zone as keyof typeof zoneIndex] || 0) - (zoneIndex[position as keyof typeof zoneIndex] || 0));
  
  if (diff === 1) return Math.max(1, baseOvr - 5);  // Uma zona de diferença
  if (diff === 2) return Math.max(1, baseOvr - 15); // Duas zonas de diferença

  return baseOvr;
};

export default function TacticsBoard({ squad, teamId }: { squad: any[], teamId: number }) {
  const router = useRouter();
  const [formation, setFormation] = useState<string>("4-3-3");
  const [players, setPlayers] = useState<Player[]>([]);
  const [draggingPlayer, setDraggingPlayer] = useState<Player | null>(null);

  // Inicializa o time auto-escalando os melhores para o 4-3-3
  useEffect(() => {
    const gks = squad.filter(p => p.position === 'Goalkeeper').sort((a,b) => (b.attributes?.overall||0) - (a.attributes?.overall||0));
    const defs = squad.filter(p => p.position === 'Defender').sort((a,b) => (b.attributes?.overall||0) - (a.attributes?.overall||0));
    const mids = squad.filter(p => p.position === 'Midfielder').sort((a,b) => (b.attributes?.overall||0) - (a.attributes?.overall||0));
    const atks = squad.filter(p => p.position === 'Attacker').sort((a,b) => (b.attributes?.overall||0) - (a.attributes?.overall||0));

    const startingGKs = gks.slice(0, 1);
    const startingDEFs = defs.slice(0, 4);
    const startingMIDs = mids.slice(0, 3);
    const startingATKs = atks.slice(0, 3);

    const starters = [...startingGKs, ...startingDEFs, ...startingMIDs, ...startingATKs];

    const initialPlayers: Player[] = squad.map(p => {
      const baseOvr = p.attributes?.overall || 50;
      const starterIndex = starters.findIndex(s => s.id === p.id);
      
      let x = undefined;
      let y = undefined;
      
      if (starterIndex !== -1 && formations["4-3-3"][starterIndex]) {
        x = formations["4-3-3"][starterIndex].x;
        y = formations["4-3-3"][starterIndex].y;
      }

      return {
        id: p.id,
        name: p.name,
        position: p.position || 'N/A',
        baseOvr,
        currentOvr: calculateDynamicOvr(baseOvr, p.position || 'N/A', y),
        photo: p.photo,
        x,
        y,
        inPitch: starterIndex !== -1,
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
        return { ...p, x, y, inPitch: true, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, y) };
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
          return { ...p, inPitch: true, x: target.x, y: target.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, target.y) };
        }
        if (p.id === targetPlayerId) {
          if (dragged.inPitch) {
            return { ...p, inPitch: true, x: dragged.x, y: dragged.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, dragged.y) };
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
        return { ...p, x: spot.x, y: spot.y, currentOvr: calculateDynamicOvr(p.baseOvr, p.position, spot.y) };
      }
      return p;
    });

    setPlayers(updated);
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
                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>{p.position.slice(0,3)} • <span style={{ color: '#4ade80' }}>{p.baseOvr}</span></div>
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
          </div>
        </div>

        <div style={{ overflowY: 'auto', paddingRight: '8px' }}>
          {renderBenchGroup("Goleiros", "Goalkeeper")}
          {renderBenchGroup("Defensores", "Defender")}
          {renderBenchGroup("Meio-Campistas", "Midfielder")}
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
                title={`${p.name} - ${p.position} | OVR Original: ${p.baseOvr} | Atual: ${p.currentOvr}`}
              >
                <span style={{ color: ovrColor, textShadow: '0 2px 4px rgba(0,0,0,0.8)' }}>
                  {p.currentOvr}
                </span>
                <div className="player-name-label" style={{ color: isOvrReduced ? '#fca5a5' : '#fff', display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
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
