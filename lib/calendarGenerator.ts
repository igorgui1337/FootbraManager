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
    for (let i = 0; i < teamIds.length / 2; i++) {
      const home = teamIds[i];
      const away = teamIds[teamIds.length - 1 - i];
      if (home !== -1 && away !== -1) {
        matchesToInsert.push({
          saveGameId: save.id,
          homeTeamId: home,
          awayTeamId: away,
          round: round + 1,
        });
      }
    }
    // Rotate teamIds, keeping the first element fixed
    teamIds.splice(1, 0, teamIds.pop()!);
  }

  // Second half (swap home/away)
  const firstHalfMatches = [...matchesToInsert];
  for (const match of firstHalfMatches) {
    matchesToInsert.push({
      saveGameId: save.id,
      homeTeamId: match.awayTeamId,
      awayTeamId: match.homeTeamId,
      round: match.round + rounds,
    });
  }

  // Insert all
  await prisma.match.createMany({
    data: matchesToInsert
  });

  return save;
}
