import prisma from '../../../../lib/prisma';
import TacticsBoard from '../../../components/TacticsBoard';

export default async function TeamTacticsPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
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

  // Extrair os dados simples para enviar ao Client Component
  const squad = team.contracts.map(c => c.player);

  // Escalação salva (se existir)
  const savedTactics = await prisma.teamTactics.findUnique({ where: { teamId } });
  const savedLineup = savedTactics ? JSON.parse(savedTactics.lineupJson) : null;
  const savedFormation = savedTactics?.formation ?? null;

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out', display: 'flex', flexDirection: 'column' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Prancheta Tática</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          Arraste os jogadores para o campo para montar sua equipe titular.
        </p>
      </header>

      <div style={{ flex: 1 }}>
        <TacticsBoard squad={squad} teamId={teamId} savedLineup={savedLineup} savedFormation={savedFormation} />
      </div>
    </main>
  );
}
