import prisma from './prisma';

export async function createSaveAndCalendar(userTeamId: number) {
  // Check if save already exists
  const existingSave = await prisma.saveGame.findFirst({
    where: { userTeamId },
  });

  if (existingSave) return existingSave;

  // Create SaveGame
  const save = await prisma.saveGame.create({
    data: {
      userTeamId,
    },
  });

  // Fetch all 20 teams
  const allTeams = await prisma.team.findMany({ select: { id: true } });
  const teamIds = allTeams.map(t => t.id);

  // Generate simple Round-Robin Schedule
  // For 20 teams, there are 19 rounds per half-season.
  // We'll use the circle method.
  if (teamIds.length % 2 !== 0) teamIds.push(-1); // Dummy for bye

  const rounds = teamIds.length - 1;
  const matchesToInsert: any[] = [];

  // First half
  for (let round = 0; round < rounds; round++) {
    const matchDate = new Date("2026-08-01T15:00:00Z");
    matchDate.setDate(matchDate.getDate() + (round * 7)); // 1 semana por rodada

    for (let i = 0; i < teamIds.length / 2; i++) {
      const home = teamIds[i];
      const away = teamIds[teamIds.length - 1 - i];
      if (home !== -1 && away !== -1) {
        matchesToInsert.push({
          saveGameId: save.id,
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
      saveGameId: save.id,
      homeTeamId: match.awayTeamId,
      awayTeamId: match.homeTeamId,
      round: match.round + rounds,
      date: secondHalfDate
    });
  }

  // Insert all
  await prisma.match.createMany({
    data: matchesToInsert
  });

  return save;
}
