# ⚽ Footbra Manager

Simulador de gerenciamento de futebol web (no estilo **Football Manager / Brasfoot**).
Você é o **Mister** (treinador) e assume o comando de um clube: monta o time, define a
tática, cuida das finanças, negocia no mercado da bola e conduz o elenco ao longo da
temporada — partida a partida, num motor de jogo ao vivo 2D.

> Toda a interface e os textos do jogo estão em **português do Brasil**.

---

## 🚀 Como rodar o jogo

### Pré-requisitos
- **Node.js 18.18+** (recomendado LTS ou superior) e **npm**.
- Windows, macOS ou Linux.

### 1. Instalar as dependências
```bash
npm install
```

### 2. Configurar o `.env`
Crie um arquivo **`.env`** na raiz do projeto:
```env
# Banco SQLite local (o arquivo já vem versionado em prisma/dev.db, com dados)
DATABASE_URL="file:./dev.db"

# Chave da API-Sports — necessária APENAS para a Opção B de importação (npm run seed).
# O jogo rodando NÃO usa a API, e a Opção A (SoccerWiki) não precisa de chave.
API_SPORTS_KEY="COLOQUE_SUA_CHAVE_AQUI"
```

### 3. Gerar o cliente do Prisma
```bash
npx prisma generate
```

> O banco `prisma/dev.db` já acompanha o repositório **com ligas, times e jogadores
> importados**, então dá para jogar direto — sem precisar rodar o seed.

### 4. Iniciar em desenvolvimento
```bash
npm run dev
```
Abra **http://localhost:3000** no navegador.

### Build de produção
```bash
npm run build   # gera o build otimizado
npm run start   # serve o build de produção
```

---

## 🗂️ Como atualizar as informações (ligas, times e jogadores)

**Só a importação de dados usa a internet** — o jogo em si funciona 100% offline sobre o
SQLite. Há **dois caminhos** para popular/atualizar o banco:

### Opção A — SoccerWiki (scraping, sem chave de API) — método atual

É como o `prisma/dev.db` que acompanha o repositório foi montado. Um scraper em Python
([`scrapling`](https://pypi.org/project/scrapling/)) raspa o
[SoccerWiki (pt-br)](https://pt-br.soccerwiki.org) e grava CSVs, que depois são
importados para o banco.

**1. Instalar o Python e o scrapling** (recomendado usar um `.venv`):
```bash
pip install scrapling
```

**2. Raspar os dados** → gera `sheets/ligas.csv`, `sheets/clubes.csv`, `sheets/jogadores.csv`:
```bash
python scripts/scrape_soccerwiki.py --debug   # testa só a 1ª liga, com logs
python scripts/scrape_soccerwiki.py           # raspa todas as ligas-alvo
```
As ligas raspadas ficam no dicionário `LIGAS_ALVO` em
[`scripts/scrape_soccerwiki.py`](scripts/scrape_soccerwiki.py) (Premier League,
Championship, Bundesliga, La Liga, Serie A, Ligue 1, Brasileirão A/B, etc.). Rode
primeiro com `--debug` e confira o CSV antes de escalar — os seletores CSS do site podem
mudar. Há uma pausa entre requisições (`PAUSA`) para não sobrecarregar o servidor;
respeite o `robots.txt` e os termos de uso do SoccerWiki.

**3. Importar os CSVs para o banco:**
```bash
npm run import:soccerwiki
```
> ⚠️ **Modo SUBSTITUIR TUDO:** apaga `League`/`Team`/`Player` **e todo o estado de jogo**
> (saves, partidas, notícias) antes de importar. Faça backup do `dev.db` se quiser
> preservar carreiras em andamento.

Como o SoccerWiki público não expõe os 8 atributos técnicos, eles são **derivados** do
overall (Class) + posição na importação (variação determinística por jogador).
[`scripts/generateAttributes.ts`](scripts/generateAttributes.ts) faz o mesmo como
backfill em jogadores já existentes.

### Opção B — API-Sports (com chave de API)

Alternativa oficial via [**API-Sports (Football)**](https://www.api-sports.io/):

1. Crie uma conta em [dashboard.api-football.com](https://dashboard.api-football.com/) e
   ponha a chave no `.env` (`API_SPORTS_KEY`).
2. Escolha as ligas no array `TOP_LEAGUES_IDS` em
   [`scripts/seed-database.ts`](scripts/seed-database.ts) (`SEASON` define a temporada base).
3. Rode o seed:
   ```bash
   npm run seed
   ```
Cada liga consome várias requisições da sua cota — use com parcimônia.

### Alterar a estrutura do banco (schema)
Ao mexer em [`prisma/schema.prisma`](prisma/schema.prisma):
```bash
npx prisma migrate dev     # cria/aplica uma migração
npx prisma generate        # regenera o cliente do Prisma
```

### Inspecionar o banco
```bash
npx prisma studio             # UI web para navegar/editar o banco
npx tsx scripts/check_db.ts   # inspeção rápida via terminal
```

---

## ✨ Recursos do jogo

- **Carreira de treinador (Mister):** assuma um clube e gerencie tudo. Suporta
  **vários saves** simultâneos.
- **Elenco detalhado:** cada jogador tem **8 atributos técnicos** + `overall` + **moral**
  (0–100), que influencia o rendimento em campo.
- **Prancheta tática (drag-and-drop):** monte a formação arrastando os jogadores; a
  escalação é salva e usada na partida. **OVR é dinâmico por posição** — escalar fora
  de posição aplica penalidade real.
- **Partida ao vivo 2D:** motor tick-a-tick (1 minuto por tick) com **palestras**
  (pré-jogo, intervalo e fim), **gritos do treinador**, **substituições**, cansaço,
  cartões, lesões, efeito de gol e **resumo pós-jogo com estatísticas**.
- **Campeonato completo:** os **outros jogos da rodada** também são simulados pelo motor
  (headless), então a tabela evolui de forma coerente.
- **Classificação com abas:** **Tabela**, **🥅 Artilharia** e **🎯 Assistências** do
  campeonato (gols/assistências + jogos por jogador).
- **Calendário e temporada:** rodadas geradas automaticamente; avance o tempo dia a dia
  até o próximo jogo ou acontecimento. No fim da temporada: **premiação por colocação**,
  envelhecimento do elenco, fim de contratos, **promessas da base** e novo calendário.
- **Mercado da bola (2 etapas, estilo FM):** proposta ao clube → aceitar / recusar /
  contraproposta → **negociação de contrato** (salário + duração) com o jogador.
- **Finanças e estádio:** orçamento, extrato de transações, **bilheteria** conforme
  público, preço do ingresso, humor da torcida e melhorias de estádio.
- **Caixa de entrada (notícias):** lesões, treinos, diretoria, dramas de vestiário,
  transferências, evolução — e **eventos de decisão (RPG)** que **travam o tempo** até
  você escolher, com consequências de risco/recompensa.
- **Desenvolvimento dos jogadores:** moral pós-jogo e evolução/declínio de atributos por
  idade e minutagem.

---

## 🧱 Stack & arquitetura

- **Next.js 16 (App Router) + React 19**, **TypeScript**.
- **SQLite** via **Prisma 5** — o banco é a única fonte de verdade do estado do jogo
  (auto-save a cada ação).
- Estilo **glassmorphism** / dark mode com estilos inline e `app/globals.css` (sem
  framework de CSS).
- Toda a lógica de mutação vive em **Server Actions** (`actions.ts`) ao lado de cada rota.
  O motor de partida é TypeScript puro em `lib/liveMatch/engine.ts`.

Para detalhes de arquitetura e histórico de desenvolvimento, veja
[`CLAUDE.md`](CLAUDE.md), [`FOOTBRA_PROJECT.md`](FOOTBRA_PROJECT.md) e
[`CHANGELOG.md`](CHANGELOG.md).

---

## 📁 Estrutura resumida

```
app/                     # rotas (App Router)
  page.tsx               # menu inicial (novo jogo / carregar / etc.)
  team/[id]/             # o jogo em si: elenco, táticas, calendário,
                         # classificação, mercado, finanças, notícias
  components/            # componentes compartilhados (TacticsBoard, Toast, ...)
lib/                     # regras de negócio (motor de partida, mercado,
                         # calendário, moral, fim de temporada, ...)
prisma/                  # schema.prisma, migrações e o banco dev.db
scripts/                 # seed-database.ts (importa da API) e utilitários
```

---

## 📌 Observações

- **`prisma/dev.db` está versionado** para o jogo rodar imediatamente após clonar. Se
  isso gerar ruído no `git status` (ou conflitos de lock em pastas sincronizadas, como o
  OneDrive), remova-o do controle com `git rm --cached prisma/dev.db` (ele continua no
  `.gitignore`).
- Não há suíte de testes configurada. O ESLint está instalado — rode `npx eslint .` se
  quiser lintar.
