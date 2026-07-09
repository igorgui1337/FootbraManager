import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const teams = await prisma.team.findMany({
    include: {
      _count: {
        select: { contracts: true }
      }
    }
  });
  
  for (const team of teams) {
    console.log(`${team.name}: ${team._count.contracts} jogadores`);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    prisma.$disconnect();
  });
