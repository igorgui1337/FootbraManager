import prisma from '../../../../lib/prisma';
import SaveGameUI from './SaveGameUI';

export const dynamic = 'force-dynamic';

export default async function SavePage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { manager: true, saves: true }
  });

  if (!team) return null;

  return <SaveGameUI team={team} />;
}
