import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const API_KEY = process.env.API_SPORTS_KEY;
const API_URL = 'https://v3.football.api-sports.io';
const SEASON = 2023; // Temporada base para extração

if (!API_KEY || API_KEY === 'COLOQUE_SUA_CHAVE_AQUI') {
  console.error("ERRO: Configure a sua API_SPORTS_KEY no arquivo .env");
  process.exit(1);
}

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'x-apisports-key': API_KEY
  }
});

// Helper para delay e não estourar o limite de requests/segundo
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Ligas principais para extrair (Top 50 podem ser configuradas aqui. Aqui algumas de exemplo para começar)
const TOP_LEAGUES_IDS = [
  140,  // La Liga (Espanha)
];

async function seedLeagues() {
  console.log("Iniciando extração de dados...");

  for (const leagueId of TOP_LEAGUES_IDS) {
    try {
      console.log(`Buscando liga ID: ${leagueId}`);
      const leagueRes = await api.get(`/leagues?id=${leagueId}`);
      
      if (!leagueRes.data.response || leagueRes.data.response.length === 0) {
        console.log(`Liga ${leagueId} não encontrada. Pulo.`);
        continue;
      }

      const leagueData = leagueRes.data.response[0].league;
      const countryData = leagueRes.data.response[0].country;

      // Upsert Liga
      const league = await prisma.league.upsert({
        where: { id: leagueData.id },
        update: {},
        create: {
          id: leagueData.id,
          name: leagueData.name,
          country: countryData.name,
          logo: leagueData.logo
        }
      });

      console.log(`✅ Liga salva: ${league.name}`);

      // Buscar times da liga
      await seedTeamsAndPlayers(league.id);

    } catch (err: any) {
      console.error(`Erro na liga ${leagueId}:`, err.message);
    }
  }

  console.log("Extração finalizada!");
}

async function seedTeamsAndPlayers(leagueId: number) {
  console.log(`Buscando times da liga ${leagueId}...`);
  const teamsRes = await api.get(`/teams?league=${leagueId}&season=${SEASON}`);
  
  const teams = teamsRes.data.response;
  console.log(`Encontrados ${teams.length} times.`);

  for (const item of teams) {
    const teamData = item.team;

    const team = await prisma.team.upsert({
      where: { id: teamData.id },
      update: {},
      create: {
        id: teamData.id,
        name: teamData.name,
        logo: teamData.logo,
        leagueId: leagueId
      }
    });

    console.log(`✅ Time salvo: ${team.name}`);

    // Fetch Players for this team
    await seedPlayersForTeam(team.id);

    // Rate Limit Protection
    await delay(6500); 
  }
}

async function seedPlayersForTeam(teamId: number, page: number = 1) {
  console.log(`Buscando jogadores do time ${teamId} (Página ${page})...`);
  try {
    const playersRes = await api.get(`/players?team=${teamId}&season=${SEASON}&page=${page}`);
    const players = playersRes.data.response;
    const paging = playersRes.data.paging;

    for (const item of players) {
      const p = item.player;
      const stats = item.statistics[0];

      // Ignora jogadores sem nome
      if (!p.name) continue;

      const ratingFloat = stats?.games?.rating ? parseFloat(stats.games.rating) : 6.0;
      const overallCalc = Math.min(100, Math.round((ratingFloat * 10)));

      // Upsert Player
      const playerRecord = await prisma.player.upsert({
        where: { id: p.id },
        update: {},
        create: {
          id: p.id,
          name: p.name,
          fullName: `${p.firstname} ${p.lastname}`,
          age: p.age,
          nationality: p.nationality,
          position: stats?.games?.position || "Unknown",
          photo: p.photo
        }
      });

      // Upsert Attributes
      await prisma.playerAttributes.upsert({
        where: { playerId: p.id },
        update: {},
        create: {
          playerId: p.id,
          overall: overallCalc,
          pace: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          finishing: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          shortPass: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          longPass: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          dribbling: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          agility: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          mentality: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
          heading: Math.min(100, overallCalc + Math.floor(Math.random() * 10 - 5)),
        }
      });

      // Upsert Contract
      await prisma.playerContract.upsert({
        where: { playerId: p.id },
        update: {},
        create: {
          playerId: p.id,
          teamId: teamId,
          wage: overallCalc * 100,
          value: overallCalc * 10000,
          endDate: "2027-06-30"
        }
      });
    }

    if (paging && paging.current < paging.total) {
      await delay(6500); // Evitar rate limit da API
      await seedPlayersForTeam(teamId, paging.current + 1);
    }
  } catch (err: any) {
    console.error(`Erro ao buscar jogadores do time ${teamId}:`, err.response?.data || err.message);
  }
}

seedLeagues()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
