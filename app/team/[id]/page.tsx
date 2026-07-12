import prisma from '../../../lib/prisma';
import Image from 'next/image';
import Link from 'next/link';
import TrainingPanel from './TrainingPanel';
import { moraleLabel } from '../../../lib/morale';

// ---------- Agrupamento por posição ----------
// O banco guarda 6 posições canônicas (Goalkeeper, Defender, Fullback,
// Midfielder, Winger, Attacker).
type GroupKey = 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'PON' | 'ATA';

const GROUPS: { key: GroupKey; title: string; emoji: string; color: string }[] = [
  { key: 'GOL', title: 'Goleiros', emoji: '🧤', color: '#facc15' },
  { key: 'ZAG', title: 'Zagueiros', emoji: '🛡️', color: '#60a5fa' },
  { key: 'LAT', title: 'Laterais', emoji: '🏃', color: '#38bdf8' },
  { key: 'MEI', title: 'Meias', emoji: '🎯', color: '#4ade80' },
  { key: 'PON', title: 'Pontas', emoji: '⚡', color: '#fb923c' },
  { key: 'ATA', title: 'Atacantes', emoji: '⚔️', color: '#f87171' },
];

function groupOf(position: string | null): GroupKey {
  switch (position) {
    case 'Goalkeeper': return 'GOL';
    case 'Defender': return 'ZAG';
    case 'Fullback': return 'LAT';
    case 'Winger': return 'PON';
    case 'Attacker': return 'ATA';
    default: return 'MEI'; // Midfielder e fallback
  }
}

export default async function TeamSquadPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      contracts: {
        include: {
          player: {
            include: {
              attributes: true,
            }
          }
        }
      }
    }
  });

  if (!team) return null;

  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });

  const getOvrColor = (ovr: number) => {
    if (ovr >= 80) return '#4ade80';
    if (ovr >= 70) return '#facc15';
    return '#f87171';
  };

  // Categoria de base: menores de 20 anos ficam separados do profissional
  const proContracts = team.contracts.filter(c => (c.player.age ?? 99) >= 20);
  const baseContracts = team.contracts
    .filter(c => (c.player.age ?? 99) < 20)
    .sort((a, b) => (b.player.attributes?.overall ?? 0) - (a.player.attributes?.overall ?? 0));

  // Agrupa e ordena por OVR dentro de cada grupo
  const grouped = new Map<GroupKey, typeof team.contracts>();
  for (const g of GROUPS) grouped.set(g.key, []);
  for (const c of proContracts) {
    const key = groupOf(c.player.position);
    grouped.get(key)!.push(c);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => (b.player.attributes?.overall ?? 0) - (a.player.attributes?.overall ?? 0));
  }

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <style>{`
        .player-card {
          background: rgba(255,255,255,0.04);
          border: 1px solid var(--color-border);
          border-radius: 14px;
          padding: 16px 14px 14px;
          text-align: center;
          transition: transform 0.15s, border-color 0.15s, background 0.15s;
          position: relative;
          display: block;
          text-decoration: none;
          color: #fff;
        }
        .player-card:hover {
          transform: translateY(-4px);
          border-color: var(--color-primary);
          background: rgba(255,255,255,0.08);
        }
        .squad-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
          gap: 14px;
        }
      `}</style>

      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Elenco</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          {proContracts.length} no elenco profissional · {baseContracts.length} na categoria de base — clique em um card para conversar, treinar e renovar.
        </p>
      </header>

      <TrainingPanel teamId={teamId} currentFocus={save?.trainingFocus ?? null} />

      {GROUPS.map(group => {
        const players = grouped.get(group.key)!;
        if (players.length === 0) return null;
        return (
          <section key={group.key} style={{ marginBottom: '32px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', borderBottom: `2px solid ${group.color}33`, paddingBottom: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: group.color }}>
                {group.emoji} {group.title}
              </h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', background: 'rgba(255,255,255,0.06)', borderRadius: '10px', padding: '2px 10px' }}>
                {players.length}
              </span>
            </div>

            <div className="squad-grid">
              {players.map(contract => {
                const p = contract.player;
                const ovr = p.attributes?.overall ?? 50;
                const mood = moraleLabel(p.attributes?.morale ?? 70);
                return (
                  <Link key={p.id} href={`/team/${teamId}/player/${p.id}`} className="player-card">
                    {/* OVR + moral */}
                    <div style={{
                      position: 'absolute', top: '10px', left: '10px',
                      fontWeight: 900, fontSize: '1.05rem', color: getOvrColor(ovr),
                      background: 'rgba(0,0,0,0.35)', borderRadius: '8px', padding: '2px 8px',
                    }}>
                      {ovr}
                    </div>
                    <div title={`Moral: ${p.attributes?.morale ?? 70}/100`} style={{ position: 'absolute', top: '10px', right: '10px', fontSize: '1rem' }}>
                      {mood.emoji}
                    </div>

                    {/* Foto */}
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                      {p.photo ? (
                        <Image
                          src={p.photo}
                          alt={p.name}
                          width={72}
                          height={72}
                          style={{ borderRadius: '50%', objectFit: 'cover', border: `2px solid ${group.color}55`, background: 'rgba(0,0,0,0.3)' }}
                        />
                      ) : (
                        <div style={{
                          width: '72px', height: '72px', borderRadius: '50%',
                          background: 'rgba(255,255,255,0.08)', border: `2px solid ${group.color}55`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem',
                        }}>
                          {group.emoji}
                        </div>
                      )}
                    </div>

                    {/* Nome + info */}
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.25, minHeight: '2.4em', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {p.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '6px' }}>
                      {p.age != null ? `${p.age} anos` : '—'}{p.nationality ? ` · ${p.nationality}` : ''}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* ===== Categoria de Base (Sub-20) ===== */}
      {baseContracts.length > 0 && (
        <section style={{ marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', borderBottom: '2px solid #a78bfa33', paddingBottom: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#a78bfa' }}>
              🌱 Categoria de Base <span style={{ fontSize: '0.85rem', fontWeight: 'normal' }}>(Sub-20)</span>
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', background: 'rgba(255,255,255,0.06)', borderRadius: '10px', padding: '2px 10px' }}>
              {baseContracts.length}
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginLeft: 'auto' }}>
              Sobem ao profissional automaticamente aos 20 anos — lapide-os nos treinos.
            </span>
          </div>

          <div className="squad-grid">
            {baseContracts.map(contract => {
              const p = contract.player;
              const ovr = p.attributes?.overall ?? 50;
              const mood = moraleLabel(p.attributes?.morale ?? 70);
              const posMeta = GROUPS.find(g => g.key === groupOf(p.position))!;
              return (
                <Link key={p.id} href={`/team/${teamId}/player/${p.id}`} className="player-card" style={{ borderColor: '#a78bfa44' }}>
                  <div style={{
                    position: 'absolute', top: '10px', left: '10px',
                    fontWeight: 900, fontSize: '1.05rem', color: getOvrColor(ovr),
                    background: 'rgba(0,0,0,0.35)', borderRadius: '8px', padding: '2px 8px',
                  }}>
                    {ovr}
                  </div>
                  <div title={`Moral: ${p.attributes?.morale ?? 70}/100`} style={{ position: 'absolute', top: '10px', right: '10px', fontSize: '1rem' }}>
                    {mood.emoji}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                    {p.photo ? (
                      <Image
                        src={p.photo}
                        alt={p.name}
                        width={72}
                        height={72}
                        style={{ borderRadius: '50%', objectFit: 'cover', border: '2px solid #a78bfa55', background: 'rgba(0,0,0,0.3)' }}
                      />
                    ) : (
                      <div style={{
                        width: '72px', height: '72px', borderRadius: '50%',
                        background: 'rgba(167, 139, 250, 0.1)', border: '2px solid #a78bfa55',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem',
                      }}>
                        🌱
                      </div>
                    )}
                  </div>

                  <div style={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.25, minHeight: '2.4em', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {p.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '6px' }}>
                    <span style={{ color: posMeta.color }}>{posMeta.emoji} {posMeta.title}</span>
                    {' · '}{p.age != null ? `${p.age} anos` : '—'}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {team.contracts.length === 0 && (
        <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          Nenhum jogador encontrado neste clube.
        </div>
      )}
    </main>
  );
}
