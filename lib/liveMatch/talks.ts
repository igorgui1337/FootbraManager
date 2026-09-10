// ============================================================
// PALESTRAS DO MISTER (pré-jogo, intervalo e final)
// O efeito é OCULTO: depende do contexto (moral, favoritismo,
// placar) + personalidade média do elenco (mentality).
// O usuário só descobre pela reação do vestiário.
// ============================================================

import { type Rng, DEFAULT_RNG } from '../rng';

export type TalkPhase = 'PRE' | 'HALF' | 'FINAL';

export type TalkOption = {
  id: string;
  label: string;
  emoji: string;
  speech: string; // fala do Mister exibida na UI
};

export type TalkContext = {
  avgMorale: number;      // moral média dos titulares (0-100)
  avgMentality: number;   // mentalidade média (0-100)
  isFavorite: boolean;    // OVR do time >= OVR adversário
  scoreDiff: number;      // gols pró - gols contra (0 no pré-jogo)
};

export type TalkResult = {
  perfMod: number;      // aplicado ao talkMod do time (-3..+4)
  moraleDelta: number;  // acumulado p/ aplicar na moral pós-jogo
  reaction: string;     // texto da reação do vestiário
  quality: 'great' | 'ok' | 'bad';
};

// ---------- Opções por fase ----------

export const TALK_OPTIONS: Record<TalkPhase, TalkOption[]> = {
  PRE: [
    { id: 'motivar',   label: 'Motivar',            emoji: '🔥', speech: '"Hoje é o nosso dia! Quero ver cada um deixando a alma em campo!"' },
    { id: 'pressionar', label: 'Exigir vitória',    emoji: '😤', speech: '"Não aceito outro resultado que não seja a vitória. Simples assim."' },
    { id: 'acalmar',   label: 'Tirar a pressão',    emoji: '🧘', speech: '"Joguem leve. Errou? Segue o jogo. Confiem no trabalho da semana."' },
    { id: 'confianca', label: 'Demonstrar confiança', emoji: '🤝', speech: '"Eu escalaria vocês de olhos fechados. Confio em cada um."' },
    { id: 'provocar',  label: 'Provocar o rival',   emoji: '🗯️', speech: '"Eles acham que vão passear aqui. Vamos mostrar quem manda!"' },
  ],
  HALF: [
    { id: 'motivar',   label: 'Inflamar o time',    emoji: '🔥', speech: '"São só mais 45 minutos! Quero intensidade máxima!"' },
    { id: 'cobrar',    label: 'Cobrar postura',     emoji: '😠', speech: '"Isso aí em campo está uma vergonha. Quero outra atitude AGORA."' },
    { id: 'acalmar',   label: 'Acalmar',            emoji: '🧘', speech: '"Respirem. O jogo está sob controle, mantenham o plano."' },
    { id: 'tatica',    label: 'Ajuste frio',        emoji: '📋', speech: '"Sem drama. Ajustem a marcação e explorem o lado esquerdo."' },
  ],
  FINAL: [
    { id: 'elogiar',   label: 'Elogiar',            emoji: '👏', speech: '"Orgulho de vocês. É esse espírito que quero ver sempre!"' },
    { id: 'cobrar',    label: 'Cobrar',             emoji: '😠', speech: '"Isso não pode se repetir. Espero MUITO mais de vocês."' },
    { id: 'consolar',  label: 'Levantar a cabeça',  emoji: '🫂', speech: '"Cabeça erguida. Perdemos juntos, vamos vencer juntos."' },
    { id: 'silencio',  label: 'Silêncio',           emoji: '🤐', speech: 'O Mister olha para o vestiário... e sai sem dizer uma palavra.' },
  ],
};

// ---------- Reações ----------

const REACTIONS = {
  great: [
    'O vestiário explode! Os jogadores batem no peito, prontos pra guerra! 🔥',
    'Olhos brilhando. A palestra tocou fundo no grupo! 💪',
    'O capitão puxa o grito do time. O elenco comprou a ideia! ⚡',
  ],
  ok: [
    'O grupo assente com a cabeça. Mensagem recebida.',
    'Reação discreta, mas o time parece focado.',
    'Alguns aplausos tímidos. O recado foi dado.',
  ],
  bad: [
    'Silêncio constrangedor... a palestra não colou. 😕',
    'Alguns jogadores trocam olhares de desaprovação. 😒',
    'Dá pra sentir o clima pesado no vestiário. Tiro no pé? 😬',
  ],
};

const pickText = (arr: string[], rng: Rng) => arr[Math.floor(rng.next() * arr.length)];

// ---------- Resolução (efeito oculto) ----------
// affinity: quão adequada é a opção ao contexto (-1..+1). O resultado
// final ainda tem um dado de sorte influenciado pela mentalidade média.

export function resolveTalk(phase: TalkPhase, optionId: string, ctx: TalkContext, rng: Rng = DEFAULT_RNG): TalkResult {
  let affinity = 0;

  if (phase === 'PRE' || phase === 'HALF') {
    const losing = ctx.scoreDiff < 0;
    const winning = ctx.scoreDiff > 0;

    switch (optionId) {
      case 'motivar':
        // Ótimo com moral baixa ou como azarão; redundante com time já confiante
        affinity = ctx.avgMorale < 65 ? 0.8 : ctx.isFavorite ? 0.1 : 0.5;
        if (phase === 'HALF' && losing) affinity += 0.3;
        break;
      case 'pressionar':
        // Funciona com elenco mentalmente forte e favorito; desastre com moral baixa
        affinity = ctx.avgMentality > 65 && ctx.isFavorite ? 0.7 : ctx.avgMorale < 55 ? -0.6 : 0.1;
        break;
      case 'cobrar':
        affinity = losing && ctx.avgMentality > 60 ? 0.7 : winning ? -0.5 : ctx.avgMorale < 50 ? -0.4 : 0.1;
        break;
      case 'acalmar':
        // Bom sob pressão (azarão ou vencendo por pouco); ruim se o time precisa reagir
        affinity = !ctx.isFavorite || winning ? 0.6 : losing ? -0.3 : 0.2;
        break;
      case 'confianca':
        affinity = ctx.avgMorale >= 55 ? 0.5 : 0.3; // seguro
        break;
      case 'provocar':
        // Alto risco: inflama mentalidade forte, desespera elenco frágil
        affinity = ctx.avgMentality > 70 ? 0.8 : -0.5;
        break;
      case 'tatica':
        affinity = 0.4; // seguro e profissional
        if (Math.abs(ctx.scoreDiff) <= 1) affinity += 0.2;
        break;
    }

    // Dado de sorte temperado pela mentalidade
    const luck = (rng.next() - 0.5) * (1.2 - ctx.avgMentality * 0.006);
    const score = affinity + luck;

    if (score > 0.45) {
      return { perfMod: phase === 'PRE' ? 2 : 3, moraleDelta: 2, reaction: pickText(REACTIONS.great, rng), quality: 'great' };
    }
    if (score > -0.05) {
      return { perfMod: 1, moraleDelta: 0, reaction: pickText(REACTIONS.ok, rng), quality: 'ok' };
    }
    return { perfMod: -2, moraleDelta: -2, reaction: pickText(REACTIONS.bad, rng), quality: 'bad' };
  }

  // ---- FINAL: só mexe na moral pós-jogo ----
  const won = ctx.scoreDiff > 0;
  const lost = ctx.scoreDiff < 0;

  switch (optionId) {
    case 'elogiar':
      if (won) return { perfMod: 0, moraleDelta: 4, reaction: pickText(REACTIONS.great, rng), quality: 'great' };
      if (lost) return rng.next() < 0.5
        ? { perfMod: 0, moraleDelta: 1, reaction: 'O grupo agradece o apoio mesmo na derrota.', quality: 'ok' }
        : { perfMod: 0, moraleDelta: -1, reaction: 'Elogio após derrota? Alguns acharam deboche... 😒', quality: 'bad' };
      return { perfMod: 0, moraleDelta: 2, reaction: pickText(REACTIONS.ok, rng), quality: 'ok' };
    case 'cobrar':
      if (lost && ctx.avgMentality > 60) return { perfMod: 0, moraleDelta: 1, reaction: 'Cobrança dura, mas o grupo maduro absorveu o recado.', quality: 'ok' };
      if (lost) return { perfMod: 0, moraleDelta: -3, reaction: 'A bronca pesou. O vestiário saiu de cabeça baixa. 😞', quality: 'bad' };
      if (won) return { perfMod: 0, moraleDelta: -2, reaction: 'Cobrar depois de uma vitória? O time não entendeu nada... 😕', quality: 'bad' };
      return { perfMod: 0, moraleDelta: -1, reaction: pickText(REACTIONS.bad, rng), quality: 'bad' };
    case 'consolar':
      if (lost) return { perfMod: 0, moraleDelta: 2, reaction: 'O gesto do Mister blindou o grupo. Cabeças erguidas. 🫂', quality: 'great' };
      return { perfMod: 0, moraleDelta: 0, reaction: pickText(REACTIONS.ok, rng), quality: 'ok' };
    case 'silencio':
      if (lost && ctx.avgMentality > 65) return { perfMod: 0, moraleDelta: 1, reaction: 'O silêncio disse tudo. O grupo entendeu a mensagem.', quality: 'ok' };
      if (lost) return { perfMod: 0, moraleDelta: -2, reaction: 'O silêncio gelou o vestiário. Clima péssimo. 🥶', quality: 'bad' };
      return { perfMod: 0, moraleDelta: 0, reaction: 'Jogo encerrado sem discurso. Segue a vida.', quality: 'ok' };
  }

  return { perfMod: 0, moraleDelta: 0, reaction: pickText(REACTIONS.ok, rng), quality: 'ok' };
}
