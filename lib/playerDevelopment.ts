import prisma from './prisma';
import { clampMorale } from './morale';
import { type Rng, DEFAULT_RNG } from './rng';

// Atributos técnicos que podem evoluir/declinar (além do overall)
const TECH_ATTRIBUTES = ['finishing', 'shortPass', 'longPass', 'dribbling', 'pace', 'agility', 'mentality', 'heading'];

const clampAttr = (v: number) => Math.max(1, Math.min(99, v));

/**
 * Processa o pós-jogo do time do usuário:
 * 1. Moral: sobe com vitória, cai com derrota (titulares sentem mais).
 * 2. Evolução: jovens (<24) tendem a evoluir, veteranos (30+) a declinar.
 *    Titulares (top 11 de OVR, mesma regra da simulação) evoluem mais rápido;
 *    reservas estagnam.
 * Gera notícias de EVOLUTION quando o overall de alguém muda.
 */
export async function processPostMatch(teamId: number, result: 'WIN' | 'DRAW' | 'LOSS', rng: Rng = DEFAULT_RNG) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      contracts: {
        include: { player: { include: { attributes: true } } }
      }
    }
  });

  if (!team) return;

  const players = team.contracts
    .map((c: any) => c.player)
    .filter((p: any) => p.attributes);

  // Mesma regra do matchEngine: top 11 por OVR são os "titulares"
  const sorted = [...players].sort((a, b) => (b.attributes!.overall) - (a.attributes!.overall));
  const starterIds = new Set(sorted.slice(0, 11).map(p => p.id));

  const moraleBase = result === 'WIN' ? 6 : result === 'DRAW' ? 1 : -6;

  const risers: string[] = [];
  const decliners: string[] = [];

  for (const player of players) {
    const attrs = player.attributes!;
    const isStarter = starterIds.has(player.id);
    const age = player.age ?? 26;

    // --- Moral pós-resultado (titulares sentem mais o resultado) ---
    const moraleDelta = isStarter ? moraleBase : Math.round(moraleBase / 2);
    const data: Record<string, number> = {
      morale: clampMorale(attrs.morale + moraleDelta)
    };

    // --- Evolução por idade + desempenho ---
    // Chance de "tick" de evolução por partida:
    //   <21: 25% | 21-23: 18% | 24-29: 8% | 30-32: declínio 10% | 33+: declínio 18%
    // Titular: chance x1.5. Reserva: chance x0.5 (estagnação).
    let evolveChance = 0;
    let declineChance = 0;
    if (age < 21) evolveChance = 25;
    else if (age < 24) evolveChance = 18;
    else if (age < 30) evolveChance = 8;
    else if (age < 33) declineChance = 10;
    else declineChance = 18;

    const minutesFactor = isStarter ? 1.5 : 0.5;
    evolveChance = Math.round(evolveChance * minutesFactor);
    // Declínio não depende de minutos: a idade cobra de todos igualmente
    const roll = Math.floor(rng.next() * 100) + 1;

    if (evolveChance > 0 && roll <= evolveChance) {
      // Evolui overall +1 e um atributo técnico aleatório +1 ou +2
      data.overall = clampAttr(attrs.overall + 1);
      const attr = TECH_ATTRIBUTES[Math.floor(rng.next() * TECH_ATTRIBUTES.length)];
      const gain = rng.next() < 0.3 ? 2 : 1;
      data[attr] = clampAttr((attrs as any)[attr] + gain);
      risers.push(player.name);
    } else if (declineChance > 0 && roll <= declineChance) {
      data.overall = clampAttr(attrs.overall - 1);
      // Veteranos perdem principalmente físico
      const physAttr = rng.next() < 0.6 ? 'pace' : 'agility';
      data[physAttr] = clampAttr((attrs as any)[physAttr] - 1);
      decliners.push(player.name);
    }

    await prisma.playerAttributes.update({
      where: { id: attrs.id },
      data
    });
  }

  // Notícias agrupadas de evolução (só quando algo mudou)
  if (risers.length > 0) {
    await prisma.news.create({
      data: {
        teamId,
        type: 'EVOLUTION',
        title: `Relatório da comissão: evolução no elenco`,
        content: `Os treinos e a rodagem em campo estão dando resultado. Evoluíram nesta rodada: ${risers.join(', ')}. (+1 OVR)`
      }
    });
  }
  if (decliners.length > 0) {
    await prisma.news.create({
      data: {
        teamId,
        type: 'EVOLUTION',
        title: `Relatório físico: sinais de desgaste`,
        content: `A idade começa a pesar para alguns atletas. Queda de rendimento detectada em: ${decliners.join(', ')}. (-1 OVR)`
      }
    });
  }
}
