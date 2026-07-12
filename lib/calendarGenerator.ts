import prisma from './prisma';

// Gera o calendário (turno e returno, método do círculo) para um save.
// Apenas times da MESMA LIGA do time do usuário entram no campeonato.
export async function generateCalendar(
  saveGameId: string,
  userTeamId: number,
  startDate: Date = new Date('2026-08-01T15:00:00Z')
) {
  const userTeam = await prisma.team.findUnique({
    where: { id: userTeamId },
    select: { leagueId: true },
  });

  const allTeams = await prisma.team.findMany({
    where: userTeam ? { leagueId: userTeam.leagueId } : undefined,
    select: { id: true },
  });
  const teamIds = allTeams.map(t => t.id);

  if (teamIds.length % 2 !== 0) teamIds.push(-1); // Dummy for bye

  const rounds = teamIds.length - 1;
  const matchesToInsert: any[] = [];

  // First half
  for (let round = 0; round < rounds; round++) {
    const matchDate = new Date(startDate);
    matchDate.setDate(matchDate.getDate() + (round * 7)); // 1 semana por rodada

    for (let i = 0; i < teamIds.length / 2; i++) {
      const home = teamIds[i];
      const away = teamIds[teamIds.length - 1 - i];
      if (home !== -1 && away !== -1) {
        matchesToInsert.push({
          saveGameId,
          homeTeamId: home,
          awayTeamId: away,
          round: round + 1,
          date: matchDate
        });
      }
    }
    // Rotate teamIds, keeping the first element fixed
    teamIds.splice(1, 0, teamIds.pop()!);
  }

  // Second half (swap home/away)
  const firstHalfMatches = [...matchesToInsert];
  for (const match of firstHalfMatches) {
    const secondHalfDate = new Date(match.date);
    secondHalfDate.setDate(secondHalfDate.getDate() + (rounds * 7)); // Segundo turno começa após o primeiro

    matchesToInsert.push({
      saveGameId,
      homeTeamId: match.awayTeamId,
      awayTeamId: match.homeTeamId,
      round: match.round + rounds,
      date: secondHalfDate
    });
  }

  await prisma.match.createMany({
    data: matchesToInsert
  });
}

export async function createSaveAndCalendar(userTeamId: number) {
  const existingSave = await prisma.saveGame.findFirst({
    where: { userTeamId },
  });

  if (existingSave) {
    // Auto-cura: save criado sem calendário (ex.: save manual antigo) ganha um agora
    const matchCount = await prisma.match.count({ where: { saveGameId: existingSave.id } });
    if (matchCount === 0) {
      await generateCalendar(existingSave.id, userTeamId);
    }
    return existingSave;
  }

  // Create SaveGame
  const save = await prisma.saveGame.create({
    data: {
      userTeamId,
    },
  });

  await generateCalendar(save.id, userTeamId);

  return save;
}
