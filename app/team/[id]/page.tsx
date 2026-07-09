import prisma from '../../../lib/prisma';
import Image from 'next/image';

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

  const getOvrColor = (ovr: number) => {
    if (ovr >= 80) return 'badge-green';
    if (ovr >= 70) return 'badge-yellow';
    return 'badge-red';
  };

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Elenco</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          Visão geral de todos os jogadores do clube e seus atributos principais.
        </p>
      </header>

      <div className="glass-panel" style={{ overflowX: 'auto', padding: '1px' }}>
        <table className="premium-table">
          <thead>
            <tr>
              <th style={{ width: '50px' }}></th>
              <th>Jogador</th>
              <th>Posição</th>
              <th>Idade</th>
              <th>Nac.</th>
              <th>OVR</th>
            </tr>
          </thead>
          <tbody>
            {team.contracts.map((contract) => {
              const p = contract.player;
              const ovr = p.attributes?.overall || 50;

              return (
                <tr key={p.id}>
                  <td>
                    {p.photo && (
                      <Image src={p.photo} alt={p.name} width={40} height={40} style={{ borderRadius: '50%', objectFit: 'cover' }} />
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: '600', fontSize: '1.05rem' }}>{p.name}</div>
                  </td>
                  <td>
                    <span style={{ background: 'rgba(255,255,255,0.1)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold' }}>
                      {p.position}
                    </span>
                  </td>
                  <td>{p.age}</td>
                  <td>{p.nationality}</td>
                  <td>
                    <div className={`badge-ovr ${getOvrColor(ovr)}`}>
                      {ovr}
                    </div>
                  </td>
                </tr>
              );
            })}
            {team.contracts.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: 'var(--color-text-muted)' }}>
                  Nenhum jogador encontrado neste clube.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
