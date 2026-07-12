/**
 * Importa os CSVs raspados do SoccerWiki (sheets/) para o banco do jogo.
 *
 * Fonte:
 *   sheets/ligas.csv      -> id_liga, nome_liga
 *   sheets/clubes.csv     -> id_clube, nome_clube, id_liga, nome_liga
 *   sheets/jogadores.csv  -> id_jogador, jogador, id_clube, clube, liga, posicao, idade, avaliacao
 *
 * ATENÇÃO: roda em modo SUBSTITUIR TUDO — apaga League/Team/Player e todo o
 * estado de jogo (saves, partidas, notícias, etc.) antes de importar.
 *
 * Os 8 atributos técnicos não existem no SoccerWiki público, então são
 * DERIVADOS do overall (Class) + posição, com variação determinística pelo pid.
 *
 * Rode:  npm run import:soccerwiki
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const SHEETS = path.join(process.cwd(), 'sheets');

// ---------------------------------------------------------------------------
// CSV: parser mínimo que respeita campos entre aspas (ex.: posição "MD,M(C)").
// ---------------------------------------------------------------------------
function parseCsv(texto: string): string[][] {
  const linhas: string[][] = [];
  let campo = '';
  let linha: string[] = [];
  let dentroAspas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (dentroAspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } // aspas escapadas ""
        else dentroAspas = false;
      } else campo += c;
    } else if (c === '"') {
      dentroAspas = true;
    } else if (c === ',') {
      linha.push(campo); campo = '';
    } else if (c === '\n') {
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else if (c === '\r') {
      // ignora
    } else campo += c;
  }
  if (campo.length > 0 || linha.length > 0) { linha.push(campo); linhas.push(linha); }
  return linhas.filter(l => l.length > 1 || (l.length === 1 && l[0] !== ''));
}

function lerCsv(nome: string): Record<string, string>[] {
  const caminho = path.join(SHEETS, nome);
  if (!fs.existsSync(caminho)) {
    console.error(`Arquivo não encontrado: ${caminho}. Rode o scraper primeiro.`);
    return [];
  }
  const linhas = parseCsv(fs.readFileSync(caminho, 'utf-8'));
  if (linhas.length === 0) return [];
  const cab = linhas[0];
  return linhas.slice(1).map(l => {
    const obj: Record<string, string> = {};
    cab.forEach((h, i) => { obj[h] = (l[i] ?? '').trim(); });
    return obj;
  });
}

// ---------------------------------------------------------------------------
// Posição: SoccerWiki ("A(C)", "MD,M(C)", "G", "D(D)") -> as 4 do jogo.
// ---------------------------------------------------------------------------
// Códigos do SoccerWiki (faixa vertical + lado entre parênteses C/D/E):
//   G=Goleiro  D=Defensor  MD=Médio Defensivo  M=Médio
//   MA=Médio Atacante  A=Atacante ; lado: C=central, D/E=aberto (lateral/ponta)
// Colapsamos nas 6 posições do jogo (valores canônicos em inglês):
//   Goalkeeper, Defender(zagueiro), Fullback(lateral),
//   Midfielder(meia), Winger(ponta), Attacker(centroavante)
// Usa o token PRIMÁRIO (primeiro da lista). Ordem dos testes importa.
type Pos = 'Goalkeeper' | 'Defender' | 'Fullback' | 'Midfielder' | 'Winger' | 'Attacker';
function mapearPosicao(raw: string): Pos {
  const p = (raw || '').split(',')[0].trim().toUpperCase(); // "MA,A(C)" -> "MA"
  const lado = /\(([^)]*)\)/.exec(p)?.[1] ?? '';
  const aberto = lado.includes('D') || lado.includes('E'); // joga na faixa/lado
  if (p.startsWith('G')) return 'Goalkeeper';
  if (p.startsWith('D')) return aberto ? 'Fullback' : 'Defender';
  if (p.startsWith('MD')) return 'Midfielder';
  if (p.startsWith('MA')) {
    if (aberto) return 'Winger';
    return lado.includes('C') ? 'Midfielder' : 'Winger'; // MA puro = 2º avançado/ponta
  }
  if (p.startsWith('M')) return 'Midfielder';
  if (p.startsWith('A')) return aberto ? 'Winger' : 'Attacker';
  return 'Midfielder';
}

const PAIS_POR_LIGA: Record<string, string> = {
  'premier league': 'Inglaterra',
  'championship': 'Inglaterra',
  'bundesliga': 'Alemanha',
  '2. bundesliga': 'Alemanha',
  'la liga': 'Espanha',
  'la liga 2': 'Espanha',
  'serie a': 'Itália',
  'serie b': 'Itália',
  'ligue 1': 'França',
  'ligue 2': 'França',
  'serie a brasil': 'Brasil',
  'serie b brasil': 'Brasil',
};
function paisDaLiga(nome: string): string | null {
  return PAIS_POR_LIGA[(nome || '').toLowerCase().trim()] ?? null;
}

// URLs de imagem no CDN do SoccerWiki (derivadas só pelo ID).
const logoLiga = (id: number) => `https://cdn.soccerwiki.org/images/logos/leagues/${id}.png`;
const escudoTime = (id: number) => `https://cdn.soccerwiki.org/images/logos/clubs/${id}.png`;

// ---------------------------------------------------------------------------
// Atributos derivados: offset por posição + jitter determinístico pelo pid.
// ---------------------------------------------------------------------------
type Attrs = {
  pace: number; finishing: number; shortPass: number; longPass: number;
  dribbling: number; agility: number; mentality: number; heading: number;
};

const PERFIL: Record<string, Attrs> = {
  Goalkeeper:  { pace: -25, finishing: -40, shortPass: -8, longPass: -10, dribbling: -25, agility: 2,  mentality: 6,  heading: -20 },
  Defender:    { pace: -2,  finishing: -15, shortPass: -3, longPass: -2,  dribbling: -8,  agility: -3, mentality: 6,  heading: 7 },  // zagueiro
  Fullback:    { pace: 6,   finishing: -10, shortPass: 2,  longPass: 0,   dribbling: 2,   agility: 5,  mentality: 3,  heading: -2 },  // lateral: veloz, cruza
  Midfielder:  { pace: 0,   finishing: -4,  shortPass: 6,  longPass: 5,   dribbling: 4,   agility: 2,  mentality: 4,  heading: -5 },  // meia
  Winger:      { pace: 8,   finishing: 4,   shortPass: 0,  longPass: -4,  dribbling: 8,   agility: 7,  mentality: -2, heading: -6 },  // ponta: drible/velocidade
  Attacker:    { pace: 6,   finishing: 8,   shortPass: -2, longPass: -6,  dribbling: 6,   agility: 4,  mentality: -2, heading: 3 },  // centroavante
};

const clamp = (n: number) => Math.max(1, Math.min(99, Math.round(n)));

// Hash determinístico (pid + nome do atributo) -> jitter em [-3, 3].
function jitter(pid: number, attr: string): number {
  let h = pid >>> 0;
  for (let i = 0; i < attr.length; i++) h = (h * 31 + attr.charCodeAt(i)) >>> 0;
  return (h % 7) - 3;
}

function derivarAtributos(overall: number, posicao: string, pid: number): Attrs {
  const p = PERFIL[posicao] ?? PERFIL.Midfielder;
  const calc = (attr: keyof Attrs) => clamp(overall + p[attr] + jitter(pid, attr));
  return {
    pace: calc('pace'), finishing: calc('finishing'), shortPass: calc('shortPass'),
    longPass: calc('longPass'), dribbling: calc('dribbling'), agility: calc('agility'),
    mentality: calc('mentality'), heading: calc('heading'),
  };
}

// ---------------------------------------------------------------------------
// Limpeza total (ordem segura de FK).
// ---------------------------------------------------------------------------
async function limparBanco() {
  console.log('🧹 Limpando banco (substituir tudo)...');
  await prisma.news.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.transferOffer.deleteMany();
  await prisma.teamTactics.deleteMany();
  await prisma.match.deleteMany();
  await prisma.saveGame.deleteMany();
  await prisma.manager.deleteMany();
  await prisma.playerContract.deleteMany();
  await prisma.playerAttributes.deleteMany();
  await prisma.player.deleteMany();
  await prisma.team.deleteMany();
  await prisma.league.deleteMany();
}

async function main() {
  const ligas = lerCsv('ligas.csv');
  const clubes = lerCsv('clubes.csv');
  const jogadores = lerCsv('jogadores.csv');

  if (jogadores.length === 0) {
    console.error('Nenhum jogador em sheets/jogadores.csv. Abortando.');
    return;
  }
  console.log(`Lidos: ${ligas.length} ligas, ${clubes.length} clubes, ${jogadores.length} jogadores.`);

  await limparBanco();

  // ---- Ligas ----
  const nomeLigaParaId = new Map<string, number>();
  for (const l of ligas) {
    const id = parseInt(l.id_liga, 10);
    if (!Number.isFinite(id)) continue;
    nomeLigaParaId.set((l.nome_liga || '').toLowerCase().trim(), id);
    await prisma.league.upsert({
      where: { id },
      update: { name: l.nome_liga, country: paisDaLiga(l.nome_liga), logo: logoLiga(id) },
      create: { id, name: l.nome_liga, country: paisDaLiga(l.nome_liga), logo: logoLiga(id) },
    });
  }
  console.log(`✅ ${nomeLigaParaId.size} ligas.`);

  // ---- Clubes/Times ----
  const clubeParaLiga = new Map<number, number>();
  for (const c of clubes) {
    const id = parseInt(c.id_clube, 10);
    const ligaId = parseInt(c.id_liga, 10);
    if (!Number.isFinite(id) || !Number.isFinite(ligaId)) continue;
    clubeParaLiga.set(id, ligaId);
    await prisma.team.upsert({
      where: { id },
      update: { name: c.nome_clube, leagueId: ligaId, logo: escudoTime(id) },
      create: { id, name: c.nome_clube, leagueId: ligaId, logo: escudoTime(id) },
    });
  }
  console.log(`✅ ${clubeParaLiga.size} times.`);

  // ---- Jogadores (+ atributos + contrato) ----
  let ok = 0, pulados = 0;
  const vistos = new Set<number>();
  for (const j of jogadores) {
    const pid = parseInt(j.id_jogador, 10);
    const clubeId = parseInt(j.id_clube, 10);
    if (!Number.isFinite(pid) || !j.jogador) { pulados++; continue; }
    if (vistos.has(pid)) continue; // dedupe
    vistos.add(pid);

    // Garante que o time existe (caso não estivesse em clubes.csv).
    if (Number.isFinite(clubeId) && !clubeParaLiga.has(clubeId)) {
      const ligaId = nomeLigaParaId.get((j.liga || '').toLowerCase().trim());
      if (ligaId) {
        await prisma.team.upsert({
          where: { id: clubeId },
          update: {},
          create: { id: clubeId, name: j.clube || 'Desconhecido', leagueId: ligaId, logo: escudoTime(clubeId) },
        });
        clubeParaLiga.set(clubeId, ligaId);
      }
    }

    const posicao = mapearPosicao(j.posicao);
    const overall = clamp(parseInt(j.avaliacao, 10) || 50);
    const idade = parseInt(j.idade, 10);
    const attrs = derivarAtributos(overall, posicao, pid);

    await prisma.player.create({
      data: {
        id: pid,
        name: j.jogador,
        age: Number.isFinite(idade) ? idade : null,
        position: posicao,
        photo: `https://cdn.soccerwiki.org/images/player/${pid}.png`,
        attributes: { create: { overall, ...attrs } },
        ...(Number.isFinite(clubeId) && clubeParaLiga.has(clubeId)
          ? {
              contract: {
                create: {
                  teamId: clubeId,
                  wage: overall * 100,
                  value: overall * 10000,
                  endDate: '2027-06-30',
                },
              },
            }
          : {}),
      },
    });
    ok++;
    if (ok % 250 === 0) console.log(`  ...${ok} jogadores`);
  }

  console.log(`✅ ${ok} jogadores importados (${pulados} pulados por dados faltando).`);
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
