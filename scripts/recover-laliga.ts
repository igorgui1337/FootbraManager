import { PrismaClient } from '@prisma/client';

const prismaOld = new PrismaClient({
  datasources: {
    db: {
      url: "file:./dev.db.bak"
    }
  }
});

const prismaNew = new PrismaClient({
  datasources: {
    db: {
      url: "file:./dev.db"
    }
  }
});

async function main() {
  console.log('Iniciando recuperação da La Liga do backup...');

  // 1. Recuperar a Liga (La Liga = 140)
  const oldLeague = await prismaOld.league.findUnique({ where: { id: 140 } });
  if (!oldLeague) {
    console.log('La Liga não encontrada no backup.');
    return;
  }

  await prismaNew.league.upsert({
    where: { id: oldLeague.id },
    update: {},
    create: oldLeague
  });
  console.log(`✅ Liga recuperada: ${oldLeague.name}`);

  // 2. Recuperar Times
  const oldTeams = await prismaOld.team.findMany({ where: { leagueId: 140 } });
  for (const team of oldTeams) {
    await prismaNew.team.upsert({
      where: { id: team.id },
      update: {},
      create: team
    });
    console.log(`✅ Time recuperado: ${team.name}`);
  }

  // 3. Recuperar Jogadores (apenas dos times da La Liga)
  const teamIds = oldTeams.map(t => t.id);
  
  // Como a relação no Player não tem teamId direto (está em PlayerContract), 
  // precisamos pegar os contratos.
  const oldContracts = await prismaOld.playerContract.findMany({
    where: { teamId: { in: teamIds } }
  });

  const playerIds = oldContracts.map(c => c.playerId);

  const oldPlayers = await prismaOld.player.findMany({
    where: { id: { in: playerIds } },
    include: {
      attributes: true,
      contract: true
    }
  });

  console.log(`Recuperando ${oldPlayers.length} jogadores...`);

  for (const p of oldPlayers) {
    const { attributes, contract, ...playerData } = p;
    
    await prismaNew.player.upsert({
      where: { id: p.id },
      update: {},
      create: playerData
    });

    if (attributes) {
      const { id, ...attrData } = attributes;
      await prismaNew.playerAttributes.upsert({
        where: { playerId: attrData.playerId },
        update: {},
        create: attrData
      });
    }

    if (contract) {
      const { id, ...contractData } = contract;
      await prismaNew.playerContract.upsert({
        where: { playerId: contractData.playerId },
        update: {},
        create: contractData
      });
    }
  }

  console.log('Recuperação finalizada com sucesso!');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prismaOld.$disconnect();
    await prismaNew.$disconnect();
  });
