import prisma from '../../../../../lib/prisma';
import { moraleLabel } from '../../../../../lib/morale';
import { getRenewalTerms } from '../../../../../lib/transferEngine';
import Image from 'next/image';
import Link from 'next/link';
import PlayerActions from './PlayerActions';

export const dynamic = 'force-dynamic';

export default async function PlayerProfilePage({ params }: { params: Promise<{ id: string, playerId: string }> | { id: string, playerId: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);
  const playerId = parseInt(resolvedParams.playerId, 10);

  const player = await prisma.player.findUnique({
    where: { id: playerId },
    include: {
      attributes: true,
      contract: {
        include: { team: true }
      }
    }
  });

  if (!player) return null;

  const attr = player.attributes;
  const isMyPlayer = player.contract?.teamId === teamId;
  const team = isMyPlayer ? await prisma.team.findUnique({ where: { id: teamId }, select: { budget: true } }) : null;
  const renewal = isMyPlayer
    ? getRenewalTerms(player.contract?.wage ?? 1000, attr?.morale ?? 70, player.age ?? null)
    : null;
  const endDateText = player.contract?.endDate
    ? new Date(player.contract.endDate).toLocaleDateString('pt-BR')
    : 'sem data definida';

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  const getPositionText = (pos: string) => {
    switch (pos) {
      case 'Goalkeeper': return 'Goleiro (GOL)';
      case 'Defender': return 'Zagueiro (ZAG)';
      case 'Fullback': return 'Lateral (LAT)';
      case 'Midfielder': return 'Meia (MEI)';
      case 'Winger': return 'Ponta (PON)';
      case 'Attacker': return 'Atacante (ATA)';
      default: return pos;
    }
  };

  const getAttrColor = (val: number) => {
    if (val >= 80) return '#4ade80'; // Verde
    if (val >= 65) return '#facc15'; // Amarelo
    if (val >= 50) return '#fb923c'; // Laranja
    return '#ef4444'; // Vermelho
  };

  const AttrRow = ({ label, value }: { label: string, value: number }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'rgba(255,255,255,0.02)' }}>
      <span style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>{label}</span>
      <span style={{ fontWeight: 'bold', color: getAttrColor(value), fontSize: '1rem' }}>{value}</span>
    </div>
  );

  return (
    <main style={{ padding: '24px', background: '#0f172a', minHeight: '100vh', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
      <Link href={`/team/${teamId}`} style={{ textDecoration: 'none', display: 'inline-block', marginBottom: '16px' }}>
        <button style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer' }}>
          ← Voltar para Elenco
        </button>
      </Link>

      <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* CABEÇALHO (Overview) */}
        <div style={{ background: '#1e293b', borderRadius: '8px', padding: '24px', display: 'flex', gap: '32px', alignItems: 'center', boxShadow: '0 4px 6px rgba(0,0,0,0.3)' }}>
          {player.photo && (
            <Image src={player.photo} alt={player.name} width={120} height={120} style={{ borderRadius: '8px', border: '2px solid rgba(255,255,255,0.1)' }} />
          )}
          
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: '2.5rem', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '16px' }}>
              {player.name}
              <span style={{ fontSize: '1.2rem', padding: '4px 8px', background: 'var(--color-primary)', color: '#000', borderRadius: '4px', fontWeight: 'bold' }}>
                OVR {attr?.overall}
              </span>
              {attr && (() => {
                const m = moraleLabel(attr.morale ?? 70);
                return (
                  <span
                    title={`Moral: ${attr.morale ?? 70}/100 — influencia o OVR nas partidas`}
                    style={{ fontSize: '1rem', padding: '4px 10px', background: 'rgba(255,255,255,0.06)', border: `1px solid ${m.color}66`, color: m.color, borderRadius: '4px', fontWeight: 'bold' }}
                  >
                    {m.emoji} {m.text} ({attr.morale ?? 70})
                  </span>
                );
              })()}
            </h1>
            
            <div style={{ display: 'flex', gap: '40px', color: 'var(--color-text-muted)', fontSize: '1rem' }}>
              <div>
                <div style={{ color: '#fff', fontWeight: 'bold', marginBottom: '4px' }}>Nacionalidade</div>
                <div>{player.nationality ?? '—'}</div>
                <div style={{ marginTop: '8px', color: '#fff', fontWeight: 'bold', marginBottom: '4px' }}>Idade</div>
                <div>{player.age != null ? `${player.age} anos` : '—'}</div>
              </div>
              
              <div style={{ width: '1px', background: 'rgba(255,255,255,0.1)' }}></div>
              
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  {player.contract?.team?.logo && <Image src={player.contract.team.logo} width={24} height={24} alt="team" />}
                  <span style={{ color: '#fff', fontWeight: 'bold' }}>{player.contract?.team?.name}</span>
                </div>
                <div>Contratado até {endDateText}</div>
                <div style={{ color: '#4ade80', fontWeight: 'bold', marginTop: '4px' }}>Valor: {formatCurrency(player.contract?.value || 0)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* CORPO PRINCIPAL (Dashboard Grid) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '20px' }}>
          
          {/* LADO ESQUERDO: Posições e Informações */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ background: '#1e293b', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ color: '#60a5fa', fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '16px', letterSpacing: '1px' }}>Posições</h3>
              
              {/* Mini Campo */}
              <div style={{ width: '100%', height: '180px', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '4px', position: 'relative', background: '#224e2c' }}>
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '40px', height: '40px', border: '1px solid rgba(255,255,255,0.3)', borderRadius: '50%' }}></div>
                <div style={{ position: 'absolute', top: 0, left: '20%', width: '60%', height: '30px', border: '1px solid rgba(255,255,255,0.3)' }}></div>
                <div style={{ position: 'absolute', bottom: 0, left: '20%', width: '60%', height: '30px', border: '1px solid rgba(255,255,255,0.3)' }}></div>
                
                {/* Ponto do Jogador no mapa */}
                <div style={{
                  position: 'absolute',
                  width: '16px', height: '16px', borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 10px #4ade80',
                  top: (player.position === 'Attacker' || player.position === 'Winger') ? '20%'
                    : player.position === 'Midfielder' ? '50%'
                    : (player.position === 'Defender' || player.position === 'Fullback') ? '80%' : '90%',
                  left: (player.position === 'Fullback' || player.position === 'Winger') ? '22%' : '50%',
                  transform: 'translate(-50%, -50%)'
                }}></div>
              </div>
              <div style={{ textAlign: 'center', marginTop: '12px', fontWeight: 'bold' }}>
                {getPositionText(player.position ?? "")}
              </div>
            </div>

            <div style={{ background: '#1e293b', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ color: '#60a5fa', fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '16px', letterSpacing: '1px' }}>Estatísticas da Temporada</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px', marginBottom: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Jogos</span> <span>0</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px', marginBottom: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Gols</span> <span>0</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px', marginBottom: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Assistências</span> <span>0</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Média OVR</span> <span>{attr?.overall}</span>
              </div>
            </div>

            {/* Gestão do atleta: conversas + renovação (só p/ jogadores do seu elenco) */}
            {isMyPlayer && renewal && (
              <PlayerActions
                teamId={teamId}
                playerId={player.id}
                playerFirstName={player.name.split(' ')[0]}
                newWage={renewal.newWage}
                signingBonus={renewal.signingBonus}
                currentWage={player.contract?.wage ?? 0}
                endDateText={endDateText}
                canAffordRenewal={(team?.budget ?? 0) >= renewal.signingBonus}
              />
            )}
          </div>

          {/* LADO DIREITO: Atributos */}
          <div style={{ background: '#1e293b', borderRadius: '8px', padding: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '24px' }}>
              
              {/* Técnico */}
              <div>
                <h3 style={{ color: '#fff', fontSize: '1rem', marginBottom: '12px', borderBottom: '2px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>Técnico</h3>
                <AttrRow label="Finalização" value={attr?.finishing || 50} />
                <AttrRow label="Passe Curto" value={attr?.shortPass || 50} />
                <AttrRow label="Passe Longo" value={attr?.longPass || 50} />
                <AttrRow label="Drible" value={attr?.dribbling || 50} />
                {/* Preenchendo buracos p/ parecer FM */}
                <AttrRow label="Cruzamentos" value={Math.max(1, (attr?.shortPass || 50) - 10)} />
                <AttrRow label="Marcação" value={Math.max(1, (attr?.heading || 50) - 10)} />
                <AttrRow label="Desarme" value={Math.max(1, (attr?.heading || 50) - 5)} />
              </div>

              {/* Mental */}
              <div>
                <h3 style={{ color: '#fff', fontSize: '1rem', marginBottom: '12px', borderBottom: '2px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>Mental</h3>
                <AttrRow label="Posicionamento" value={attr?.mentality || 50} />
                <AttrRow label="Visão de Jogo" value={attr?.shortPass || 50} />
                <AttrRow label="Decisões" value={attr?.mentality || 50} />
                <AttrRow label="Bravura" value={Math.max(1, (attr?.mentality || 50) - 5)} />
                <AttrRow label="Concentração" value={Math.max(1, (attr?.mentality || 50) + 5)} />
                <AttrRow label="Liderança" value={50} />
                <AttrRow label="Trabalho em Equipe" value={attr?.mentality || 50} />
              </div>

              {/* Físico */}
              <div>
                <h3 style={{ color: '#fff', fontSize: '1rem', marginBottom: '12px', borderBottom: '2px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>Físico</h3>
                <AttrRow label="Aceleração" value={attr?.pace || 50} />
                <AttrRow label="Velocidade Final" value={attr?.pace || 50} />
                <AttrRow label="Agilidade" value={attr?.agility || 50} />
                <AttrRow label="Cabeceio / Impulsão" value={attr?.heading || 50} />
                <AttrRow label="Força" value={attr?.heading || 50} />
                <AttrRow label="Resistência (Stamina)" value={Math.max(1, (attr?.pace || 50) - 10)} />
                <AttrRow label="Equilíbrio" value={attr?.agility || 50} />
              </div>

            </div>
          </div>

        </div>
      </div>
    </main>
  );
}