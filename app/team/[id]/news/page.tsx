import prisma from '../../../../lib/prisma';
import NewsUI from './NewsUI';

export const dynamic = 'force-dynamic';

export default async function NewsPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      news: {
        orderBy: { date: 'desc' }
      }
    }
  });

  if (!team) return null;

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Painel de Notícias</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>Mantenha-se informado sobre os eventos do clube, comunicados da diretoria e atualizações da comissão técnica.</p>
      </header>

      <NewsUI newsList={team.news} teamId={teamId} />
    </main>
  );
}
