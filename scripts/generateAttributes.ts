const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando backfill de atributos dos jogadores...");
  const attributes = await prisma.playerAttributes.findMany({
    include: { player: true }
  });

  for (const attr of attributes) {
    const ovr = attr.overall;
    const pos = attr.player.position;

    let finishing, shortPass, longPass, dribbling, pace, agility, mentality, heading;

    // Helper para randomizar ao redor do OVR
    const r = (base: number, minModifier = -10, maxModifier = 10) => {
      const val = base + Math.floor(Math.random() * (maxModifier - minModifier + 1)) + minModifier;
      return Math.min(99, Math.max(1, val));
    };

    if (pos.includes('Attacker') || pos.includes('Striker') || pos.includes('Forward') || pos.includes('Winger')) {
      finishing = r(ovr, +5, +15);
      shortPass = r(ovr, -10, +5);
      longPass = r(ovr, -15, 0);
      dribbling = r(ovr, 0, +10);
      pace = r(ovr, +5, +15);
      agility = r(ovr, 0, +10);
      mentality = r(ovr, -5, +5);
      heading = r(ovr, -10, +10);
    } else if (pos.includes('Midfielder')) {
      finishing = r(ovr, -10, +5);
      shortPass = r(ovr, +5, +15);
      longPass = r(ovr, +5, +15);
      dribbling = r(ovr, 0, +10);
      pace = r(ovr, -5, +10);
      agility = r(ovr, -5, +10);
      mentality = r(ovr, 0, +15);
      heading = r(ovr, -15, +5);
    } else if (pos.includes('Defender') || pos.includes('Back')) {
      finishing = r(ovr, -25, -10);
      shortPass = r(ovr, -5, +5);
      longPass = r(ovr, -5, +10);
      dribbling = r(ovr, -15, -5);
      pace = r(ovr, -10, +5);
      agility = r(ovr, -10, +5);
      mentality = r(ovr, +5, +15);
      heading = r(ovr, +5, +20);
    } else {
      // Goalkeeper
      finishing = r(ovr, -40, -20);
      shortPass = r(ovr, -10, +10);
      longPass = r(ovr, -5, +15);
      dribbling = r(ovr, -30, -10);
      pace = r(ovr, -20, 0);
      agility = r(ovr, +5, +15); // Reflexes
      mentality = r(ovr, +5, +15); // Positioning
      heading = r(ovr, -30, -10);
    }

    await prisma.playerAttributes.update({
      where: { id: attr.id },
      data: {
        finishing, shortPass, longPass, dribbling, pace, agility, mentality, heading
      }
    });
  }

  console.log(`Backfill concluído! Atualizados ${attributes.length} jogadores.`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

