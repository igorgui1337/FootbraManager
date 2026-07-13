'use server';

import prisma from '../../../../../../lib/prisma';
import { revalidatePath } from 'next/cache';
import { generateRandomNews } from '../../../../../../lib/eventGenerator';
import { processPostMatch } from '../../../../../../lib/playerDevelopment';
import { clampMorale } from '../../../../../../lib/morale';
import { computeAttendance, fanMoodDelta, clampFanMood } from '../../../../../../lib/stadium';
import { processSeasonEndIfOver } from '../../../../../../lib/seasonEnd';
import { simulateLeagueMatches } from '../../../../../../lib/leagueSim';
import { persistMatchPlayerStats } from '../../../../../../lib/matchStats';
import type { PlayerStatLine } from '../../../../../../lib/liveMatch/engine';

export type MatchExtras = {
  // Efeito acumulado das palestras (pré, intervalo e final) na moral do elenco
  moraleDelta?: number;
  // Gols/assistências por jogador da partida (para artilharia/assistências)
  playerStats?: PlayerStatLine[];
};

export async function finishMatch(matchId: number, homeScore: number, awayScore: number, teamId: number, extras?: MatchExtras) {
  const match = await prisma.match.update({
    where: { id: matchId },
    data: {
      homeScore,
      awayScore,
      played: true
    }
  });

  // Gols/assistências dos jogadores do jogo do usuário (mesma base da artilharia)
  if (extras?.playerStats?.length) {
    await persistMatchPlayerStats(matchId, extras.playerStats);
  }

  // Simula as OUTRAS partidas da rodada (motor headless) para a tabela e o
  // fim de temporada baterem. Faz catch-up de rodadas anteriores pendentes.
  const otherResults = await simulateLeagueMatches(match.saveGameId, match.round, teamId);
  const roundResults = otherResults.filter(r => r.round === match.round);
  if (roundResults.length) {
    const linhas = roundResults
      .map(r => `${r.homeName} ${r.homeScore}-${r.awayScore} ${r.awayName}`)
      .join('  ·  ');
    await prisma.news.create({
      data: {
        teamId, type: 'BOARD', isRead: true,
        title: `📋 Resultados da rodada ${match.round}`,
        content: `Outros jogos da rodada ${match.round}: ${linhas}`,
      },
    });
  }

  // Resultado do ponto de vista do time do usuário
  const isHome = match.homeTeamId === teamId;
  const goalsFor = isHome ? homeScore : awayScore;
  const goalsAgainst = isHome ? awayScore : homeScore;
  const result = goalsFor > goalsAgainst ? 'WIN' : goalsFor < goalsAgainst ? 'LOSS' : 'DRAW';

  // Moral pós-jogo + evolução de atributos (idade + minutos)
  await processPostMatch(teamId, result);

  // Efeito das palestras do Mister na moral do elenco
  const moraleDelta = Math.max(-6, Math.min(8, Math.round(extras?.moraleDelta ?? 0)));
  if (moraleDelta !== 0) {
    const contracts = await prisma.playerContract.findMany({
      where: { teamId },
      include: { player: { include: { attributes: true } } },
    });
    for (const c of contracts) {
      if (!c.player.attributes) continue;
      await prisma.playerAttributes.update({
        where: { playerId: c.playerId },
        data: { morale: clampMorale(c.player.attributes.morale + moraleDelta) },
      });
    }
  }

  // Gera eventos aleatórios e notícias após o jogo
  await generateRandomNews(teamId);

  const save = await prisma.saveGame.findFirst({ where: { userTeamId: teamId } });
  if (save) {
    // Bilheteria: jogo em casa gera renda conforme público
    if (isHome) {
      const { attendance, income } = computeAttendance(save.stadiumCapacity, save.ticketPrice, save.fanMood);
      const fmtMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(income);
      await prisma.team.update({ where: { id: teamId }, data: { budget: { increment: income } } });
      await prisma.transaction.create({
        data: { teamId, type: 'INCOME', amount: income, description: `Bilheteria: ${attendance.toLocaleString('pt-BR')} pagantes` },
      });
      await prisma.news.create({
        data: {
          teamId, type: 'BOARD', isRead: true,
          title: `🎟️ Bilheteria: ${attendance.toLocaleString('pt-BR')} torcedores no estádio`,
          content: `A partida em casa rendeu ${fmtMoney} de bilheteria (ingresso a $${save.ticketPrice}). ${attendance >= save.stadiumCapacity * 0.95 ? 'Casa cheia! Considere ampliar o estádio na página de Finanças.' : ''}`,
        },
      });
    }

    // Torcida reage ao resultado + auto-save
    await prisma.saveGame.update({
      where: { id: save.id },
      data: { currentDate: new Date(), fanMood: clampFanMood(save.fanMood + fanMoodDelta(result)) },
    });

    // Última rodada? Processa a virada de temporada
    await processSeasonEndIfOver(save.id, teamId);
  }

  revalidatePath(`/team/${teamId}/calendar`);
  revalidatePath('/load-game');
}
