# Protocolo de Paridade TS ↔ C#

Documento normativo. Todo módulo portado de `lib/*.ts` para C# **precisa** passar no teste de paridade descrito aqui antes de ser considerado "concluído".

**Objetivo**: garantir que o motor C# produz **exatamente** os mesmos resultados que a versão TypeScript, tick a tick, para os mesmos inputs. Sem paridade, bugs futuros ficam impossíveis de rastrear (você nunca sabe se é regressão da portagem ou do gameplay).

---

## 1. Por que paridade importa

O motor atual (`lib/liveMatch/engine.ts`) é **estocástico** — usa `Math.random()` para decidir gols, cartões, lesões, movimento da bola. Sem controlar o RNG, dois runs com os mesmos times produzem placares diferentes, e comparar TS vs C# vira estatística (frouxa, ruim pra detectar bug sutil).

A solução é fazer **ambas as versões deterministas** substituindo `Math.random()` por um PRNG seedável **idêntico byte a byte** em TS e C#. A partir disso: mesmo seed + mesmos inputs = mesma sequência de eventos. Aí paridade é `assertEqual`.

---

## 2. Categorias de módulo

| Categoria | Exemplos | Estratégia de paridade |
|---|---|---|
| **A. Puras determinísticas** | `morale`, `stadium`, `lineup` (parte), `dynamicOvr`, `positionZone`, `TransferEngine.getAskingPrice/decideClubResponse/…`, `resolveTalk` | **Fixtures diretos**: tabela de entradas/saídas. Se muda o output, muda o fixture (revisão manual). |
| **B. Puras estocásticas** | `pickRandomEvent`, `simulateMatch` (legado), `stepMinute`, `runAiForSide`, `simulateLeagueMatches`, `applyShout` (parte), `EventGenerator.generateRandomNews` (parte pura) | **Fixtures gravados com seed fixo**: rodar N vezes o gerador na versão TS, gravar output em JSON, C# roda com mesmo seed e diffa. |
| **C. Efeitos colaterais (DB)** | `persistMatchPlayerStats`, `resolvePendingOffers`, `processSeasonEndIfOver`, `advanceTime` | **Extrair núcleo puro** (funções de decisão) → testar como A/B. As gravações no DB testam-se em separado com DB in-memory. |

---

## 3. RNG determinístico: contrato compartilhado

**Regra dura**: nem TS nem C# podem usar `Math.random()` / `System.Random` no motor. Só um único RNG seedável, com implementação idêntica nas duas linguagens.

### 3.1 Escolha do algoritmo: **Mulberry32**

Simples (12 linhas), rápido, seed de 32 bits, saída uniforme em `[0, 1)`. Suficiente para gameplay (não é criptografia).

**Referência de implementação** (JavaScript):
```js
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

**Equivalente C# — deve produzir a mesma sequência**:
```csharp
public sealed class Mulberry32 : IRng {
    private uint _a;
    public Mulberry32(uint seed) { _a = seed; }
    public double NextDouble() {
        _a = unchecked(_a + 0x6D2B79F5u);
        uint t = _a;
        t = unchecked((t ^ (t >> 15)) * (t | 1u));
        t ^= unchecked(t + (t ^ (t >> 7)) * (t | 61u));
        return unchecked(((t ^ (t >> 14))) & 0xFFFFFFFFu) / 4294967296.0;
    }
    public int NextInt(int maxExclusive) => (int)(NextDouble() * maxExclusive);
}
```

### 3.2 Refatoração prévia da versão TS

**Antes** de portar qualquer módulo estocástico, é necessário fazer um PR no repo web legado que:
1. Cria `lib/rng.ts` com `mulberry32` e uma interface `Rng = { next: () => number }`.
2. Adiciona parâmetro opcional `rng?: Rng` em toda função que hoje chama `Math.random()` — default cai num `Rng` global que usa `Math.random()` (preserva comportamento em produção).
3. Testes de paridade passam `rng` explícito com seed fixo.

Sem isso, não há como gerar fixtures reproduzíveis. **Este é o pré-requisito da task #6 em diante para módulos da categoria B.**

### 3.3 Teste smoke do PRNG

Primeiro teste a criar (em C#): gera as primeiras 100 saídas do Mulberry32 com seed `42` e compara com um array gravado que foi produzido pela versão JS. Se não bater, todo o resto colapsa — trava tudo até resolver.

**Sequência de referência** (5 primeiros valores, produzidos por `scripts/parity/smoke-rng.ts` no repo web):

```
seed=42, primeiras 5 saídas de Mulberry32.next():
  0.6011037519201636
  0.44829055899754167
  0.8524657934904099
  0.6697340414393693
  0.17481389874592423
```

Os 100 primeiros valores devem ser gerados via `npx tsx scripts/parity/smoke-rng.ts` e salvos como `tests/fixtures/rng/mulberry32_seed42.json` na primeira portagem. O teste C# roda `new Mulberry32(42)` 100 vezes e assertaEquals com o JSON.

**Já validado neste repo** (task #12): `scripts/parity/smoke-rng.ts` roda 3 checagens automáticas:
1. Duas execuções do Mulberry32(42) produzem a mesma sequência.
2. `stepMinute(state)` com o mesmo seed dá placar e eventos idênticos entre runs.
3. Seeds diferentes produzem resultados diferentes (sanidade — se falhar, algum call site escapou da refatoração).

---

## 4. Fluxo de trabalho por módulo

Para cada módulo `lib/foo.ts` sendo portado:

1. **Categorizar** (A/B/C) — determina estratégia.
2. **Se B ou usa RNG**: garantir que a versão TS já aceita `rng` injetado (item 3.2).
3. **Gerar fixtures** rodando um script Node dedicado:
   - `scripts/parity/gen-foo-fixtures.ts` — chama a função com casos representativos + seed fixo, escreve JSON em `tests/fixtures/foo/*.json`.
   - Rodar via `npx tsx scripts/parity/gen-foo-fixtures.ts` e commitar os JSONs.
4. **Portar** `foo.ts` → `Foo.cs`.
5. **Escrever teste C#** (`Assets/Tests/Domain/FooTests.cs`) que carrega os fixtures e roda a versão C# com os mesmos inputs, assertando `Equal` (nunca `Approximately` — o motor é determinístico).
6. **Verde** = módulo portado.
7. **Se um dia** o comportamento precisa mudar intencionalmente: alterar TS + regenerar fixtures + alterar C#, tudo num PR só. A divergência fixture-antigo vs fixture-novo entra no code review.

---

## 5. Formato dos fixtures

Um fixture = um caso de teste. JSON com três campos:

```json
{
  "seed": 42,
  "input": { "...": "..." },
  "expected": { "...": "..." }
}
```

Exemplo real (categoria A — `dynamicOvr`):
```json
{
  "cases": [
    { "input": { "baseOvr": 85, "position": "ST",  "tacX": 50, "tacY": 90 }, "expected": 85 },
    { "input": { "baseOvr": 85, "position": "ST",  "tacX": 50, "tacY": 10 }, "expected": 55 },
    { "input": { "baseOvr": 85, "position": "GK",  "tacX": 50, "tacY": 90 }, "expected": 50 }
  ]
}
```

Exemplo real (categoria B — `stepMinute` num único jogo):
```json
{
  "seed": 12345,
  "input": {
    "home": { "id": 42, "roster": "@fixtures/rosters/liverpool.json" },
    "away": { "id": 33, "roster": "@fixtures/rosters/manutd.json" },
    "minutes": 90
  },
  "expected": {
    "finalScore": [2, 1],
    "eventsMinuteByMinute": [
      { "minute": 1,  "type": "possession", "side": "home" },
      { "minute": 14, "type": "shot",       "side": "home", "playerId": 12345, "onTarget": true, "goal": false },
      { "minute": 27, "type": "goal",       "side": "home", "playerId": 12345, "assistId": 54321 }
    ],
    "playerStats": [
      { "playerId": 12345, "goals": 2, "assists": 0, "yellowCards": 0 }
    ]
  }
}
```

Fixtures grandes referenciam sub-arquivos com `@fixtures/...` (o loader resolve o caminho relativo).

---

## 6. Módulos-chave e seus fixtures mínimos

Para cada módulo abaixo, gerar **pelo menos** os fixtures listados antes de considerar a portagem completa:

### `morale` (A)
- Todos os limites: -10, 0, 30, 70, 100, 150.
- `moraleOvrModifier` em 0/50/70/100.

### `stadium` (A)
- `computeAttendance` combinando capacidade × preço × humor (mín 3 casos: lotação, meio, quase vazio).
- `fanMoodDelta` para WIN/DRAW/LOSS.

### `lineup` (A na parte pura)
- `autoLineup` com um roster fixo de 20 jogadores → validar 11 titulares esperados + posições.

### `dynamicOvr` (A) — **crítico**
- Cada posição (GK, CB, LB, RB, CM, LM, RM, CAM, CDM, ST, LW, RW) em posição correta e fora de posição. Cobrir todo o mapa (`positions × faixas de tac(x,y)`).

### `applyShout` (B — modifica MatchState)
- Cada shout aplicado num state limpo → snapshot do state depois.

### `stepMinute` (B) — **o mais importante**
- Um jogo completo (90 min) com seed fixo, dois rosters realistas, expected = lista completa de eventos + placar final + playerStats.
- Repetir para 5 seeds diferentes (`1, 42, 12345, 999999, 2^31-1`).

### `simulateLeagueMatches` (B)
- Uma rodada completa da Premier League (10 jogos, seed fixo) → resultados esperados.

### `pickRandomEvent` (B)
- Sequência de 1000 chamadas com seed fixo → array de eventos esperados (valida distribuição por peso).

### `TransferEngine.*` (A)
- `getAskingPrice` × 6 combinações de (baseValue, morale, age).
- `decideClubResponse` × 5 (aceita direto, contraproposta pequena, contraproposta grande, recusa).
- `getExpectedWage`, `decidePlayerContract`, `getRenewalTerms` — mesma coisa.

### `resolveTalk` (A)
- Cada `TalkPhase × TalkOption × TalkContext` representativos.

### `DecisionEventCatalog.pickRandom` (B)
- 100 chamadas com seed fixo → sequência esperada.

---

## 7. Ferramenta: `scripts/parity/`

Convenção do repo web legado (**a criar**):

```
scripts/parity/
  _lib/
    seededRng.ts        # exporta mulberry32() e um helper newRng(seed)
    writeFixture.ts     # helper de escrita JSON com ordering estável
  gen-morale-fixtures.ts
  gen-stadium-fixtures.ts
  gen-dynamicOvr-fixtures.ts
  gen-stepMinute-fixtures.ts
  ...
```

Cada `gen-*.ts` é standalone (`npx tsx scripts/parity/gen-X-fixtures.ts`), escreve em `tests/fixtures/<modulo>/` e é idempotente (mesma execução, mesmo output).

CI do repo Unity roda os testes de paridade em cada PR. CI do repo web legado, quando alterado um `lib/*.ts`, roda os `gen-*` e falha se algum fixture mudou sem update explícito (`--update-fixtures` opt-in) — força a percepção da mudança de comportamento.

---

## 8. Regras de ouro

- **Zero tolerância numérica**: `assertEqual`, não `assertApproximatelyEqual`. Se um teste passa com tolerância, é sinal de que o RNG divergiu — investigar, não afrouxar.
- **Um fixture, um caso**: fixture não deve ter loop grande no C# — se precisar, gere N fixtures.
- **Fixtures são código**: commitar, revisar no PR, versionar. Mudança de fixture = mudança de comportamento.
- **Ordem de portagem respeita o RNG**: se módulo B chama módulo A internamente, portar A primeiro (com paridade) — senão os fixtures de B não fecham.
- **Async não conta**: no C# a maioria dos serviços é síncrona (ver [MIGRATION_MAPPING.md §9](MIGRATION_MAPPING.md#9-convenções-de-portagem)). Comparar valores, não `Promise`s.
- **Data/hora**: fixar `DateTime` em UTC nos testes. Nunca `DateTime.Now` dentro do motor.

---

## 9. Checklist de aceite (por módulo portado)

Antes de marcar uma task de portagem como `completed`:

- [ ] Módulo TS refatorado para aceitar RNG injetado (se aplicável).
- [ ] Script `scripts/parity/gen-<modulo>-fixtures.ts` criado e commitado.
- [ ] Fixtures JSON gerados e commitados em `tests/fixtures/<modulo>/`.
- [ ] Arquivo C# `Assets/Scripts/Domain/<Modulo>.cs` (ou equivalente) implementado.
- [ ] Testes `Assets/Tests/Domain/<Modulo>Tests.cs` passam em modo Editor.
- [ ] CI verde (build + testes).
- [ ] Diff de comportamento (se houve mudança intencional) documentado no PR.
