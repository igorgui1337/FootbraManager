# Mapeamento TS → C# (Portagem para Unity)

Índice de portagem: cada arquivo/função da versão Next.js (TypeScript) mapeado para o equivalente na versão Unity (C#).

**Convenções**:
- Namespace raiz: `Footbra`.
- Estrutura de pastas (dentro de `Assets/Scripts/`):
  - `Core/` — infraestrutura (RNG determinístico, tempo, helpers).
  - `Data/` — POCOs de modelos + `DatabaseService` (SQLite).
  - `Domain/` — regras de negócio puras (o "motor" do jogo).
  - `Match/` — engine de partida ao vivo + cena de visualização.
  - `UI/` — telas em UI Toolkit.
- Estilo C#: `PascalCase` em métodos/propriedades públicas, `_camelCase` em campos privados, `PascalCase` em tipos.
- Regras determinísticas → funções `static`. Regras que precisam de estado (partida) → classes normais.

---

## 1. Modelos de dados (`prisma/schema.prisma` → `Footbra.Data.Models`)

Cada `model` do Prisma vira uma classe POCO com atributos de `sqlite-net-pcl` (`[Table]`, `[PrimaryKey]`, `[Indexed]`).

| Prisma model | Arquivo C# | Notas |
|---|---|---|
| `League` | `Assets/Scripts/Data/Models/League.cs` | |
| `Team` | `Assets/Scripts/Data/Models/Team.cs` | |
| `Manager` | `Assets/Scripts/Data/Models/Manager.cs` | UUID → `string` |
| `Player` | `Assets/Scripts/Data/Models/Player.cs` | |
| `PlayerAttributes` | `Assets/Scripts/Data/Models/PlayerAttributes.cs` | |
| `PlayerContract` | `Assets/Scripts/Data/Models/PlayerContract.cs` | |
| `SaveGame` | `Assets/Scripts/Data/Models/SaveGame.cs` | |
| `Match` | `Assets/Scripts/Data/Models/Match.cs` | Renomear pra `MatchRecord` — evita conflito com `System.Match` |
| `MatchPlayerStat` | `Assets/Scripts/Data/Models/MatchPlayerStat.cs` | |
| `TeamTactics` | `Assets/Scripts/Data/Models/TeamTactics.cs` | `lineupJson` continua string JSON |
| `Transaction` | `Assets/Scripts/Data/Models/Transaction.cs` | Renomear pra `FinanceTransaction` — evita conflito com `System.Transactions` |
| `TransferOffer` | `Assets/Scripts/Data/Models/TransferOffer.cs` | `status` vira `enum TransferOfferStatus` |
| `News` | `Assets/Scripts/Data/Models/News.cs` | `type` vira `enum NewsType` |

Repositórios (`Footbra.Data.Repositories`) — um por modelo, expondo os queries usados hoje: `TeamRepository`, `PlayerRepository`, `MatchRepository`, etc.

Serviço central: `Assets/Scripts/Data/DatabaseService.cs` — singleton que abre a `SQLiteConnection` (equivalente ao `lib/prisma.ts`). Todo repositório recebe a conexão via construtor.

---

## 2. Módulos `lib/` → `Footbra.Domain`

| Arquivo TS | Exports | Arquivo C# | Classe/namespace |
|---|---|---|---|
| `lib/morale.ts` | `MORALE_NEUTRAL`, `clampMorale`, `moraleOvrModifier`, `moraleLabel` | `Domain/Morale.cs` | `static class Morale` |
| `lib/stadium.ts` | `STADIUM_LEVELS`, `stadiumInfo`, `TICKET_MIN/MAX`, `computeAttendance`, `fanMoodDelta`, `clampFanMood`, `fanMoodLabel` | `Domain/Stadium.cs` | `static class Stadium` + `struct StadiumLevel` |
| `lib/lineup.ts` | `DEFAULT_433`, `RawPlayer`, `toInput`, `autoLineup` | `Domain/Lineup.cs` | `static class Lineup` |
| `lib/matchStats.ts` | `persistMatchPlayerStats` | `Domain/MatchStatsService.cs` | Não é pura — depende do DB. Vira classe injetada com `DatabaseService`. |
| `lib/calendarGenerator.ts` | `generateCalendar`, `createSaveAndCalendar` | `Domain/CalendarGenerator.cs` | `class CalendarGenerator` (depende de repos). Algoritmo círculo é puro → método `static IEnumerable<(int home, int away)> RoundRobinRound(...)`. |
| `lib/seasonEnd.ts` | `processSeasonEndIfOver` | `Domain/SeasonEnd.cs` | `class SeasonEndService` (depende de repos). |
| `lib/eventGenerator.ts` | `GeneratedEvent`, `generateRandomNews` | `Domain/EventGenerator.cs` | `class EventGenerator` (depende de repos + RNG). |
| `lib/decisionEvents.ts` | `EventEffect`, `EventOption`, `DecisionEvent`, `decisionEvents`, `pickRandomEvent` | `Domain/DecisionEvents.cs` | `static class DecisionEventCatalog` + records `EventEffect`, `EventOption`, `DecisionEvent`. |
| `lib/playerDevelopment.ts` | `processPostMatch` | `Domain/PlayerDevelopment.cs` | `class PlayerDevelopmentService`. |
| `lib/transferEngine.ts` | `PLAYER_REJECTION_LOCK_HOURS`, `getAskingPrice`, `ClubResponse`, `decideClubResponse`, `PlayerResponse`, `getExpectedWage`, `decidePlayerContract`, `getRenewalTerms` | `Domain/TransferEngine.cs` | `static class TransferEngine` — 100% puras. `ClubResponse` e `PlayerResponse` viram `enum` (ou record discriminated union). |
| `lib/transferResolver.ts` | `resolvePendingOffers` | `Domain/TransferResolver.cs` | `class TransferResolver` (depende de repos). |
| `lib/incomingOffers.ts` | `IncomingOfferPayload`, `maybeGenerateIncomingOffer` | `Domain/IncomingOffers.cs` | `class IncomingOffersService`. |
| `lib/leagueSim.ts` | `SimulatedResult`, `simulateLeagueMatches` | `Domain/LeagueSim.cs` | `class LeagueSim` (usa `LiveMatchEngine` headless). |
| `lib/matchEngine.ts` | `MatchResult`, `MatchEvent`, `simulateMatch` | **NÃO PORTAR** | Motor legado, superseded. Só os `types` são referenciados hoje — no C# a gente parte direto do `LiveMatchEngine`. |

---

## 3. Motor de partida ao vivo (`lib/liveMatch/` → `Footbra.Match`)

Este é o coração do jogo e o módulo mais importante do teste de paridade.

### `lib/liveMatch/engine.ts`

Arquivo grande (~930 linhas). Divide em vários arquivos C# por responsabilidade:

| Grupo | Exports TS | Arquivo C# |
|---|---|---|
| **Tipos base** | `Side`, `SimPlayerInput`, `PlayerMatchStats`, `SimPlayer`, `TeamMatchStats`, `ShoutId`, `SimTeam`, `MatchEventType`, `MatchEvent`, `BallSegment`, `MinuteResult`, `MatchState`, `PosZone`, `PosFlank`, `PlayerStatLine` | `Match/Types/*.cs` — um arquivo por tipo público principal |
| **Posições** | `POSITIONS`, `positionZone`, `positionLabel`, `zoneFromTacY`, `flankFromTacX` | `Match/Positions.cs` — `static class Positions` |
| **OVR dinâmico** | `dynamicOvr`, `anchorFor` | `Match/OvrCalculator.cs` — `static class OvrCalculator`. **⚠️ Manter EXATAMENTE em sincronia com a versão TS** (regra crítica de gameplay). |
| **Setup** | `createTeam`, `createMatchState` | `Match/MatchFactory.cs` |
| **Gritos (shouts)** | `SHOUTS`, `applyShout` | `Match/Shouts.cs` |
| **Substituições** | `substitute` | `Match/Substitutions.cs` |
| **Simulação tick** | `stepMinute`, `runAiForSide` | `Match/LiveMatchEngine.cs` — classe principal, mantém `MatchState` interno |
| **Estatísticas** | `collectPlayerStatLines`, `possessionPct` | `Match/MatchStatsCollector.cs` |

### `lib/liveMatch/talks.ts`

| Exports TS | Arquivo C# |
|---|---|
| `TalkPhase`, `TalkOption`, `TalkContext`, `TalkResult`, `TALK_OPTIONS`, `resolveTalk` | `Match/Talks.cs` — `static class Talks` + records/enums |

---

## 4. Server Actions (`app/team/[id]/**/actions.ts`) → serviços de aplicação

Toda `actions.ts` de rota vira um **service** consumido diretamente pelas telas UI Toolkit (sem HTTP/RPC — é tudo local).

| Rota Next.js | Ação | Serviço C# |
|---|---|---|
| `create-manager/actions.ts` | `createManager` | `Application/Services/ManagerService.CreateManager` |
| `team/[id]/tactics/actions.ts` | `saveLineup`, `resetLineup` | `Application/Services/TacticsService` |
| `team/[id]/market/actions.ts` | `submitClubOffer`, `acceptCounterOffer`, etc. | `Application/Services/MarketService` |
| `team/[id]/calendar/play/[matchId]/actions.ts` | `finishMatch` | `Application/Services/MatchFinishService` |
| `team/[id]/finances/actions.ts` | `setTicketPrice`, `upgradeStadium` | `Application/Services/FinancesService` |
| `team/[id]/news/actions.ts` | `markAsRead`, `takeDecision` | `Application/Services/NewsService` |
| `team/[id]/player/[playerId]/actions.ts` | `sellPlayer`, `releasePlayer` | `Application/Services/PlayerService` |
| `team/[id]/save/actions.ts` | `saveGame`, `deleteSave` | `Application/Services/SaveGameService` |
| `team/[id]/timeActions.ts` | `advanceTime` | `Application/Services/TimeService` |
| `team/[id]/trainingActions.ts` | `setTrainingFocus` | `Application/Services/TrainingService` |

---

## 5. Telas (`app/**` → `Assets/UI/`)

UI Toolkit usa pares `.uxml` (layout) + `.uss` (estilo) + `MonoBehaviour` controller. Um par por tela.

| Rota Next.js | UXML | Controller C# |
|---|---|---|
| `app/page.tsx` (menu inicial) | `UI/MainMenu.uxml` | `UI/Controllers/MainMenuController.cs` |
| `new-game/page.tsx` | `UI/NewGame.uxml` | `NewGameController.cs` |
| `load-game/page.tsx` | `UI/LoadGame.uxml` | `LoadGameController.cs` |
| `create-manager/page.tsx` | `UI/CreateManager.uxml` | `CreateManagerController.cs` |
| `team/[id]/page.tsx` (elenco) | `UI/TeamDashboard.uxml` | `TeamDashboardController.cs` |
| `team/[id]/layout.tsx` (sidebar) | `UI/Sidebar.uxml` | `SidebarController.cs` |
| `team/[id]/tactics/page.tsx` + `TacticsBoard.tsx` | `UI/TacticsBoard.uxml` | `TacticsBoardController.cs` — **componente mais complexo da UI** |
| `team/[id]/calendar/page.tsx` | `UI/Calendar.uxml` | `CalendarController.cs` |
| `team/[id]/calendar/play/[matchId]/LiveMatch.tsx` | `UI/LiveMatchHud.uxml` | `LiveMatchHudController.cs` (HUD sobre a cena 2D) |
| `team/[id]/standings/page.tsx` + `StandingsTabs.tsx` | `UI/Standings.uxml` | `StandingsController.cs` (3 abas: Tabela / Artilharia / Assistências) |
| `team/[id]/market/page.tsx` + `MarketUI.tsx` | `UI/Market.uxml` | `MarketController.cs` |
| `team/[id]/finances/page.tsx` + `ClubPanel.tsx` | `UI/Finances.uxml` | `FinancesController.cs` |
| `team/[id]/news/page.tsx` + `NewsUI.tsx` | `UI/News.uxml` | `NewsController.cs` |
| `team/[id]/player/[playerId]/page.tsx` + `PlayerActions.tsx` | `UI/PlayerDetail.uxml` | `PlayerDetailController.cs` |
| `team/[id]/save/page.tsx` + `SaveGameUI.tsx` | `UI/SaveGame.uxml` | `SaveGameController.cs` |
| `settings/page.tsx` | `UI/Settings.uxml` | `SettingsController.cs` |
| `app/components/Toast.tsx` | `UI/Components/Toast.uxml` | `ToastController.cs` (singleton) |
| `app/components/ContractNegotiation.tsx` | `UI/Components/ContractNegotiation.uxml` | `ContractNegotiationController.cs` (modal) |

---

## 6. Cena de partida (novo — não existe em web)

Cena Unity dedicada: `Assets/Scenes/LiveMatch.unity`.

| GameObject | Componente C# | Função |
|---|---|---|
| `Pitch` | `PitchRenderer.cs` | Campo top-down, linhas, círculo central |
| `PlayerAgent` (x22) | `PlayerAgent.cs` | Interpola posição minuto a minuto do `MatchState` → animação suave |
| `Ball` | `BallAgent.cs` | Segue `BallSegment` |
| `MatchCamera` | `MatchCamera.cs` | Follow bola / cinematic em gols |
| `LiveMatchDirector` | `LiveMatchDirector.cs` | Roda `LiveMatchEngine.StepMinute` no ritmo configurado, empurra state pros agents |

---

## 7. Scripts utilitários (`scripts/` → repo web legado)

O importador SoccerWiki e o gerador de atributos **continuam no repo web legado** (Python + tsx) — são pipelines de dados que rodam uma vez e cospem CSVs / DB. O projeto Unity só consome o `dev.db` resultante (copiado pra `StreamingAssets/`).

Se um dia essa etapa quiser sair do Node, dá pra reescrever como script Editor Unity — mas não é prioridade da migração.

---

## 8. Ordem sugerida de portagem (Fase 1)

1. Modelos de dados + `DatabaseService` (task #9).
2. `Morale`, `Stadium`, `Lineup` (tasks #6, #7, #8 — piloto).
3. `Positions`, `OvrCalculator` — pequenos e centrais.
4. `LiveMatchEngine` (`createTeam`, `createMatchState`, `stepMinute`, `applyShout`, `substitute`) — **o motor**. Aqui entra o teste de paridade ([MIGRATION_PARITY.md](MIGRATION_PARITY.md)).
5. `Talks`, `MatchStatsCollector`.
6. `CalendarGenerator`, `LeagueSim`.
7. `TransferEngine`, `TransferResolver`, `IncomingOffers`.
8. `DecisionEventCatalog`, `EventGenerator`, `PlayerDevelopment`.
9. `SeasonEnd` (usa quase todo mundo).

---

## 9. Convenções de portagem

- **Assinaturas**: manter o nome semântico da função TS na versão C#. Ex.: `dynamicOvr(baseOvr, position, tacX?, tacY?)` → `OvrCalculator.Dynamic(int baseOvr, string position, float? tacX, float? tacY)`.
- **Números**: TS usa `number` (double). Em C# use `double` para cálculos internos do motor e `int` só onde o Prisma já grava `Int`. **Não usar `float`** — arredondamentos divergentes quebram paridade.
- **RNG**: nunca `System.Random` direto. Sempre injetar `IRng` (ver [MIGRATION_PARITY.md](MIGRATION_PARITY.md)).
- **JSON**: `Newtonsoft.Json` (`JsonConvert.SerializeObject/DeserializeObject`) — combina com `lineupJson`, `optionsJson`, `payloadJson`.
- **Data/hora**: `DateTime` em UTC. `SaveGame.gameDate` é o relógio do jogo, `DateTime.Now` só pra logs.
- **Async**: quase tudo em `lib/*` é `async` só porque usa Prisma. No C#, repositórios `sqlite-net-pcl` são síncronos — os serviços de domínio ficam **síncronos** também. Só a UI Toolkit precisa de `async` (via `Task` ou coroutines) pra não travar o frame.
