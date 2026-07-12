import prisma from '../../../../lib/prisma';
import Image from 'next/image';
import ClubPanel from './ClubPanel';
import { stadiumInfo, STADIUM_LEVELS, fanMoodLabel } from '../../../../lib/stadium';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
};

export default async function TeamFinancesPage({ params }: { params: Promise<{ id: string }> | { id: string } }) {
  const resolvedParams = await params;
  const teamId = parseInt(resolvedParams.id, 10);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      contracts: {
        include: { player: true }
      },
      transactions: {
        orderBy: { date: 'desc' },
        take: 10
      }
    }
  });

  if (!team) return null;

  // Estádio / torcida (dados do save)
  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  const stadium = stadiumInfo(save?.stadiumLevel ?? 1);
  const nextLevel = save && save.stadiumLevel < STADIUM_LEVELS.length ? STADIUM_LEVELS[save.stadiumLevel] : null;
  const mood = fanMoodLabel(save?.fanMood ?? 70);

  // Cálculos financeiros
  const totalValue = team.contracts.reduce((acc, curr) => acc + (curr.value || 0), 0);
  const totalWage = team.contracts.reduce((acc, curr) => acc + (curr.wage || 0), 0);
  const budget = team.budget || 50000000;

  // Ordenação para Top 3
  const topEarners = [...team.contracts].sort((a, b) => b.wage - a.wage).slice(0, 3);
  const mostValuable = [...team.contracts].sort((a, b) => b.value - a.value).slice(0, 3);

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Finanças do Clube</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          Visão geral do orçamento, folha salarial e valor de mercado do elenco.
        </p>
      </header>

      {/* Clube: estádio, ingresso e torcida */}
      {save && (
        <ClubPanel
          teamId={teamId}
          stadiumName={stadium.name}
          stadiumLevel={save.stadiumLevel}
          capacity={save.stadiumCapacity}
          ticketPrice={Math.round(save.ticketPrice)}
          upgradeCost={stadium.upgradeCost}
          nextCapacity={nextLevel?.capacity ?? null}
          budget={team.budget || 0}
          fanMood={save.fanMood}
          fanMoodText={mood.text}
          fanMoodEmoji={mood.emoji}
          fanMoodColor={mood.color}
          season={save.season}
        />
      )}

      {/* Cards de Resumo */}
      <div className="finance-grid">
        <div className="finance-card">
          <div className="finance-card-title">Orçamento Disponível</div>
          <div className="finance-card-value green">{formatCurrency(budget)}</div>
          <div style={{ marginTop: 'auto', paddingTop: '16px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            Livre para transferências e salários
          </div>
        </div>

        <div className="finance-card">
          <div className="finance-card-title">Folha Salarial (Mensal)</div>
          <div className="finance-card-value red">{formatCurrency(totalWage)}</div>
          <div style={{ marginTop: 'auto', paddingTop: '16px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            Gasto recorrente com {team.contracts.length} contratos
          </div>
        </div>

        <div className="finance-card">
          <div className="finance-card-title">Valor Total do Elenco</div>
          <div className="finance-card-value">{formatCurrency(totalValue)}</div>
          <div style={{ marginTop: 'auto', paddingTop: '16px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            Somatório de valor de mercado
          </div>
        </div>
      </div>

      {/* Tabelas de Análise Detalhada */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
        
        {/* Maiores Salários */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>Maiores Salários</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {topEarners.map((c, index) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '24px', height: '24px', background: 'rgba(255,255,255,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold' }}>
                  {index + 1}
                </div>
                {c.player.photo && <Image src={c.player.photo} alt={c.player.name} width={40} height={40} style={{ borderRadius: '50%' }} />}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold' }}>{c.player.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{c.player.position}</div>
                </div>
                <div style={{ fontWeight: 'bold', color: '#f87171' }}>{formatCurrency(c.wage)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Mais Valiosos */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>Jogadores Mais Valiosos</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {mostValuable.map((c, index) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '24px', height: '24px', background: 'rgba(255,255,255,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold' }}>
                  {index + 1}
                </div>
                {c.player.photo && <Image src={c.player.photo} alt={c.player.name} width={40} height={40} style={{ borderRadius: '50%' }} />}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold' }}>{c.player.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{c.player.position}</div>
                </div>
                <div style={{ fontWeight: 'bold', color: '#4ade80' }}>{formatCurrency(c.value)}</div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Histórico de Transações */}
      <div className="glass-panel" style={{ marginTop: '24px', padding: '24px' }}>
        <h3 style={{ marginBottom: '16px', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>Histórico de Transações (Últimas 10)</h3>
        {team.transactions.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)' }}>Nenhuma transação registrada.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {team.transactions.map((t) => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontWeight: 'bold' }}>{t.description}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{new Date(t.date).toLocaleDateString('pt-BR')}</div>
                </div>
                <div style={{ fontWeight: 'bold', color: t.type === 'INCOME' ? '#4ade80' : '#f87171' }}>
                  {t.type === 'INCOME' ? '+' : '-'}{formatCurrency(t.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </main>
  );
}
