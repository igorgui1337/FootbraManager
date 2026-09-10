# Plano de Migração para Unity + Steam

Documento vivo. Objetivo: portar o Footbra Manager de **Next.js/React/Prisma/SQLite** (web) para **Unity + C#** com distribuição na **Steam**, mantendo toda a mecânica atual e ganhando margem pra evoluir a partida ao vivo (2D melhor → 3D no longo prazo).

---

## 1. Análise do projeto atual (o que vai ser portado)

### 1.1 Métricas
- **57 arquivos** TypeScript/TSX (`app/` + `lib/`).
- **11 modelos** Prisma (`League`, `Team`, `Player`, `PlayerAttributes`, `PlayerContract`, `Manager`, `SaveGame`, `Match`, `MatchPlayerStat`, `TeamTactics`, `Transaction`, `TransferOffer`, `News`).
- **~15 telas** (menu, novo/carregar/criar treinador, elenco, táticas, calendário, partida ao vivo, classificação, mercado, finanças, notícias, ficha do jogador, salvar, configurações).
- **~15 módulos** de lógica pura em `lib/` — o "motor" do jogo. Praticamente todo TS puro, sem dependência de React/Next → **portagem 1-para-1 pra C#**.
- Dados: `prisma/dev.db` já populado (SoccerWiki → CSV → SQLite).

### 1.2 O que é fácil migrar
- **Lógica pura** (`lib/*`): `liveMatch/engine.ts`, `calendarGenerator.ts`, `leagueSim.ts`, `transferEngine.ts`, `seasonEnd.ts`, `playerDevelopment.ts`, `stadium.ts`, `matchStats.ts`, `morale.ts`, `lineup.ts`, `decisionEvents.ts`, `eventGenerator.ts`. São funções deterministas — portam direto pra métodos estáticos C#. **Vale escrever testes unitários no Unity Test Framework** pra garantir paridade numérica com a versão TS.
- **Schema de dados**: 11 modelos pequenos. SQLite continua sendo o backend (via `sqlite-net-pcl` no Unity). Migration = script one-shot que lê o `dev.db` atual e regrava no formato Unity.
- **Dados importados**: os CSVs em `sheets/` (ligas, clubes, jogadores) viram `StreamingAssets/` no Unity. O importador Python continua sendo útil pra atualizar dados.

### 1.3 O que é trabalhoso
- **Toda a UI** (React → Unity UGUI ou UI Toolkit). ~15 telas com estilo glassmorphism a recriar.
- **Prancheta tática drag-and-drop** (`TacticsBoard.tsx`) — tem que ser refeita nativa em Unity (é o único componente React realmente complexo).
- **Partida ao vivo** — a oportunidade. Sair do `LiveMatch.tsx` (texto + posições estáticas) pra um viewer 2D animado com jogadores se movendo, bola quicando, câmera acompanhando. É *aqui* que Unity paga o próprio custo.
- **Server Actions** — não existem no Unity. Toda mutação vira chamada de método local (não tem mais cliente/servidor).

### 1.4 O que **não** precisa migrar
- Next.js, React, Prisma Client, App Router, `revalidatePath`, todas as `actions.ts`, `layout.tsx`, `globals.css`. Vai tudo pro lixo.
- `lib/prisma.ts` (o singleton) — substituído por um `DatabaseService` C#.

---

## 2. Decisões técnicas — CONFIRMADAS ✅

| Decisão | Escolha |
|---|---|
| Versão Unity | **Unity 6 LTS** ✅ |
| Render pipeline | **URP** |
| Sistema de UI | **UI Toolkit** ✅ |
| Persistência | **SQLite** via `sqlite-net-pcl` |
| Match viewer inicial | **2D top-down** (3D fica pra v2) |
| Steamworks | **Facepunch.Steamworks** |
| Idioma do código | **Inglês** no código, **português** nas strings de UI (i18n) |
| Repositório | **Novo repo** `footbra-manager-unity` — atual congelado como referência ✅ |

Fase 0 desbloqueada.

---

## 3. Plano em fases

### Fase 0 — Fundação (1-2 semanas)
Objetivo: projeto Unity vazio rodando, com CI, e um "hello world" que já lê o `dev.db` atual.
- Criar projeto Unity 6 LTS com URP.
- Estrutura de pastas: `Assets/Scripts/{Core,Data,Domain,UI,Match}`, `Assets/Art`, `Assets/UI`, `StreamingAssets/`.
- Instalar pacotes: `sqlite-net-pcl`, `Facepunch.Steamworks`, `Newtonsoft.Json`, Unity Test Framework.
- Setup Git + `.gitignore` Unity + LFS pra assets binários.
- Script one-shot que copia o `prisma/dev.db` atual pro formato Unity e valida leitura.
- CI mínimo (GitHub Actions rodando `Unity - Builder` pra Windows).

### Fase 1 — Camada de dados + domínio (2-3 semanas)
Objetivo: todos os modelos e regras de negócio disponíveis em C#, com testes.
- Portar os 11 modelos Prisma pra classes POCO C# + repositories.
- Portar `lib/morale.ts`, `lib/lineup.ts`, `lib/stadium.ts` (pequenos, ótimos pra "aquecer").
- Portar `lib/liveMatch/engine.ts` e `talks.ts` — **o coração do jogo**. Testes de paridade contra a versão TS (rodar mesmos seeds, comparar placar/eventos).
- Portar `lib/calendarGenerator.ts`, `lib/leagueSim.ts`, `lib/seasonEnd.ts`.
- Portar `lib/transferEngine.ts`, `lib/transferResolver.ts`, `lib/decisionEvents.ts`, `lib/eventGenerator.ts`, `lib/playerDevelopment.ts`, `lib/matchStats.ts`.
- **Sem UI ainda** — tudo consumido via testes unitários e uma cena de debug.

### Fase 2 — Shell da UI (2-3 semanas)
Objetivo: navegar por todas as telas com dados reais, sem gameplay ainda.
- Menu inicial + fluxo Novo Jogo / Carregar / Criar Treinador.
- Layout persistente (sidebar) + navegação.
- Telas estáticas: elenco, ficha do jogador, finanças, classificação (Tabela/Artilharia/Assistências), notícias (sem decisões ainda), save/load.
- Sistema de localização (i18n) desde o dia 1 — cadastrar todas as strings em pt-BR já na tabela.

### Fase 3 — Prancheta tática + partida ao vivo 2D (3-4 semanas)
Objetivo: o diferencial visual que justifica a migração.
- Prancheta tática drag-and-drop em UI Toolkit (com penalidade de OVR por posição — regra idêntica ao `dynamicOvr`).
- Cena de partida 2D top-down: campo, 22 jogadores + bola, câmera, placar, cronômetro.
- Bridge: motor tick-a-minuto (Fase 1) → animações contínuas na cena (interpolação entre ticks).
- Palestras (pré / intervalo / fim de jogo), gritos do treinador, substituições — tudo com UI própria.
- HUD de estatísticas pós-jogo.

### Fase 4 — Loop de temporada completo (2-3 semanas)
Objetivo: campanha jogável de ponta a ponta.
- Avanço de tempo (`advanceTime`) — decisões travando o tempo, geração de notícias.
- Mercado da bola (fluxo 2 etapas: proposta ao clube → contrato com jogador).
- Eventos RPG (decisões com risco/recompensa).
- Fim de temporada: premiação, envelhecimento, contratos, revelação da base, novo calendário.
- Persistência de múltiplos saves + auto-save.

### Fase 5 — Steam + polimento + lançamento (2-4 semanas)
- Integração Steamworks: conquistas, Steam Cloud (sync de saves), rich presence.
- Configurações: resolução, volume, atalhos.
- Polimento audiovisual: SFX (gol, apito, torcida), música de menu, transições.
- Build pipeline: Windows / macOS / Linux.
- Página da Steam, trailer, screenshots, demo.

**Timeline agregado**: **~12-18 semanas** trabalhando com foco (não considera arte/áudio profissionais).

---

## 4. Planner (visão em uma tela)

```
┌──────────────────────────────────────────────────────────────────┐
│                       FOOTBRA UNITY MIGRATION                    │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  [Fase 0] Fundação          ██░░░░░░░░  1-2 sem                  │
│           projeto + CI + leitura do dev.db                       │
│                                                                  │
│  [Fase 1] Domínio           ░░████░░░░  2-3 sem                  │
│           port de lib/* + testes de paridade                     │
│                                                                  │
│  [Fase 2] UI Shell          ░░░░██░░░░  2-3 sem                  │
│           navegação + telas estáticas                            │
│                                                                  │
│  [Fase 3] Táticas + Match   ░░░░░░███░  3-4 sem     ⭐ diferencial│
│           prancheta + partida 2D animada                         │
│                                                                  │
│  [Fase 4] Season loop       ░░░░░░░░██  2-3 sem                  │
│           tempo + mercado + eventos + fim de temporada           │
│                                                                  │
│  [Fase 5] Steam + release   ░░░░░░░░░█  2-4 sem                  │
│           Steamworks + polimento + build                         │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘

Bloqueadores atuais:
  • Nenhum — Fase 0 liberada, pronta pra começar pela task #3
```

---

## 5. Estratégia de convivência com o projeto atual

Duas opções:

- **(A) Mesmo repo, pastas separadas** (`/web` legacy + `/unity` novo). Fácil de comparar código lado a lado durante a portagem, mas o repo cresce muito com assets binários da Unity.
- **(B) Repo novo pro Unity, web fica congelado**. Mais limpo. Recomendado se você não pretende continuar evoluindo a versão web.

**Recomendação**: (B) — repo novo `footbra-manager-unity`, e o repo atual vira arquivo de referência.

---

## 6. Riscos

| Risco | Mitigação |
|---|---|
| Paridade de motor de partida quebrar (bug sutil ao portar) | Testes unitários de paridade com seeds fixos comparando TS vs C# tick a tick |
| Escopo da UI explodir (glassmorphism em UI Toolkit dá trabalho) | Aceitar visual "funcional" na Fase 2, polimento visual só na Fase 5 |
| Match viewer 2D consumir mais tempo que o esperado | Timebox estrito de 4 semanas; se estourar, entregar versão mais simples e melhorar depois |
| Curva de aprendizado Unity/C# | Primeiras semanas serão lentas — está previsto na estimativa |
| Steam approval (Steamworks setup, review de conteúdo) | Começar processo em paralelo à Fase 4 (leva semanas) |

---

## 7. Próximos passos imediatos (o que fazer amanhã)

1. **Você**: confirmar as decisões da seção 2 (versão Unity, UI Toolkit vs UGUI, etc.).
2. **Você**: decidir estratégia de repo (mono vs novo).
3. **Agente**: criar as micro-tarefas da Fase 0 (ver seção 8).
4. **Agente**: escrever documento de mapeamento `lib/*.ts ↔ Assets/Scripts/Domain/*.cs` (cada função TS ganha uma linha listando o equivalente C# a criar).

---

## 8. Micro-tarefas (Fase 0 — prontas pra despachar)

As tarefas abaixo são o primeiro lote — pequenas, isoladas, agente-friendly. Ficam trackeadas no Task List do Claude Code.

1. Confirmar stack técnico (seção 2) — decisão humana, não delegável.
2. Criar projeto Unity 6 LTS com URP + estrutura de pastas + `.gitignore` + LFS.
3. Instalar pacotes: `sqlite-net-pcl`, `Facepunch.Steamworks`, `Newtonsoft.Json`, Unity Test Framework.
4. Escrever documento de mapeamento `lib/*.ts ↔ Scripts/Domain/*.cs` (pré-portagem).
5. Portar `lib/morale.ts` pra C# + teste unitário (pilot — valida workflow de portagem).
6. Portar `lib/stadium.ts` pra C# + teste unitário.
7. Portar `lib/lineup.ts` pra C# + teste unitário.
8. Criar `DatabaseService` C# que abre o `dev.db` atual e lista os times da Premier League (smoke test).
9. Setup CI GitHub Actions rodando `Unity - Builder` pra Windows + rodando os testes unitários.
10. Escrever `MIGRATION_PARITY.md` descrevendo o protocolo de testes de paridade TS↔C# (seeds fixos, comparação de outputs).

Fase 1+ terão suas próprias micro-tarefas geradas quando a Fase 0 estiver perto do fim.
