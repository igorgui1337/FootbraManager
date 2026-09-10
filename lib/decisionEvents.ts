// Catálogo de eventos RPG com tomada de decisão.
// Cada evento tem 2-3 opções; cada opção tem efeitos (moral, atributos, orçamento)
// e um texto de desfecho. Alguns efeitos são probabilísticos (risco/recompensa).

export type EventEffect = {
  moraleChange?: number;        // moral do jogador envolvido
  squadMoraleChange?: number;   // moral de todo o elenco
  overallChange?: number;       // OVR do jogador envolvido
  attributeChange?: { attribute: string; amount: number }; // atributo específico
  budgetChange?: number;        // orçamento do clube
  // Risco: se definido, rola 1-100; <= riskChance aplica os efeitos de "risk"
  riskChance?: number;
  risk?: {
    moraleChange?: number;
    squadMoraleChange?: number;
    overallChange?: number;
    budgetChange?: number;
    resolutionText: string;
  };
};

export type EventOption = {
  label: string;
  description: string;
  effect: EventEffect;
  resolutionText: string; // texto do desfecho (use {player} como placeholder)
};

export type DecisionEvent = {
  key: string;
  needsPlayer: boolean; // se true, sorteia um jogador do elenco
  title: string;        // {player} será substituído
  content: string;
  options: EventOption[];
};

export const decisionEvents: DecisionEvent[] = [
  {
    key: 'WANTS_MORE_MINUTES',
    needsPlayer: true,
    title: '{player} quer mais minutos em campo',
    content: '{player} bateu na porta da sua sala. Ele sente que merece mais oportunidades e quer saber qual é o plano para ele. O vestiário está de olho em como você vai lidar com isso.',
    options: [
      {
        label: 'Prometer chances',
        description: 'Garanta que ele terá oportunidades nas próximas partidas.',
        effect: { moraleChange: 12, riskChance: 30, risk: { moraleChange: -18, resolutionText: '{player} saiu animado da conversa, mas parte do elenco achou que você cedeu fácil demais. Semanas depois, ele cobrou a promessa publicamente.' } },
        resolutionText: '{player} saiu motivado da conversa e tem treinado com intensidade extra.'
      },
      {
        label: 'Ser franco: precisa merecer',
        description: 'Diga que o lugar no time se conquista nos treinos.',
        effect: { moraleChange: -6, attributeChange: { attribute: 'mentality', amount: 1 } },
        resolutionText: '{player} não gostou da resposta, mas o recado foi dado: aqui ninguém tem lugar garantido. Ele amadureceu com a bronca.'
      },
      {
        label: 'Ignorar o pedido',
        description: 'Você é o Mister. Ele que espere a vez dele.',
        effect: { moraleChange: -15, squadMoraleChange: -2 },
        resolutionText: 'Você despachou {player} sem conversa. Ele saiu revoltado e o assunto virou fofoca no vestiário.'
      }
    ]
  },
  {
    key: 'NIGHTCLUB_SCANDAL',
    needsPlayer: true,
    title: '{player} foi flagrado em balada às vésperas do jogo',
    content: 'Fotos de {player} numa festa de madrugada viralizaram nas redes. A torcida está furiosa e a imprensa quer uma resposta sua.',
    options: [
      {
        label: 'Multar o jogador',
        description: 'Aplicar multa salarial e cobrar postura profissional.',
        effect: { moraleChange: -10, squadMoraleChange: 3, budgetChange: 200000 },
        resolutionText: 'A multa pegou mal com {player}, mas o elenco entendeu que indisciplina tem preço. O clube embolsou o valor.'
      },
      {
        label: 'Resolver internamente',
        description: 'Conversa reservada, sem punição pública.',
        effect: { moraleChange: 4, riskChance: 35, risk: { squadMoraleChange: -4, resolutionText: 'A conversa foi boa, mas vazou que não houve punição. Parte do grupo achou que existe protegido no elenco.' } },
        resolutionText: 'A conversa reservada funcionou: {player} pediu desculpas ao grupo e prometeu foco total.'
      },
      {
        label: 'Defender publicamente',
        description: 'Bancar o jogador na coletiva: "vida pessoal é dele".',
        effect: { moraleChange: 10, riskChance: 40, risk: { moraleChange: -5, budgetChange: -500000, resolutionText: 'Você bancou {player}, mas a torcida virou contra o clube e um patrocinador pontual recuou. Custou caro.' } },
        resolutionText: '{player} ficou extremamente grato pela blindagem e prometeu retribuir dentro de campo.'
      }
    ]
  },
  {
    key: 'TRAINING_FIGHT',
    needsPlayer: true,
    title: 'Briga no treino envolvendo {player}',
    content: 'Os ânimos esquentaram no coletivo e {player} trocou empurrões com um companheiro. A comissão separou, mas o clima ficou pesado.',
    options: [
      {
        label: 'Suspender do próximo treino',
        description: 'Punição exemplar para esfriar a cabeça.',
        effect: { moraleChange: -8, squadMoraleChange: 4 },
        resolutionText: 'A suspensão de {player} mostrou ao grupo que ninguém está acima do coletivo. O clima melhorou.'
      },
      {
        label: 'Canalizar a raiva',
        description: '"Guarda essa intensidade pro jogo." Sem punição.',
        effect: { moraleChange: 6, attributeChange: { attribute: 'mentality', amount: 1 }, riskChance: 25, risk: { squadMoraleChange: -5, resolutionText: 'Sem punição, {player} se sentiu empoderado — e arrumou outra confusão dias depois. O grupo reclamou da sua leniência.' } },
        resolutionText: '{player} entendeu o recado e virou um leão nos treinos, do jeito certo.'
      }
    ]
  },
  {
    key: 'PERSONAL_TRAINER_REQUEST',
    needsPlayer: true,
    title: '{player} pede investimento em treinador pessoal',
    content: '{player} quer contratar um preparador particular para evoluir fisicamente e pede que o clube banque metade do custo.',
    options: [
      {
        label: 'Bancar o investimento',
        description: 'Custa $300.000, mas pode acelerar a evolução dele.',
        effect: { budgetChange: -300000, moraleChange: 8, overallChange: 1, riskChance: 20, risk: { budgetChange: -300000, moraleChange: 5, overallChange: 0, resolutionText: 'O clube pagou, {player} ficou feliz... mas o trabalho não trouxe evolução visível. Dinheiro que não volta.' } },
        resolutionText: 'O investimento valeu: {player} voltou visivelmente mais forte e agradecido com o clube.'
      },
      {
        label: 'Recusar educadamente',
        description: 'O clube já oferece estrutura suficiente.',
        effect: { moraleChange: -5 },
        resolutionText: '{player} aceitou a recusa, mas ficou com a sensação de que o clube não investe nele.'
      }
    ]
  },
  {
    key: 'CAPTAIN_MEETING',
    needsPlayer: false,
    title: 'Líderes do elenco pedem reunião',
    content: 'Os jogadores mais experientes pediram uma reunião com você. Querem discutir a intensidade dos treinos e o clima no vestiário.',
    options: [
      {
        label: 'Ouvir e ajustar',
        description: 'Acatar parte das sugestões dos líderes.',
        effect: { squadMoraleChange: 6, riskChance: 25, risk: { squadMoraleChange: -3, resolutionText: 'Você cedeu, mas alguns jovens interpretaram como fraqueza da comissão. O treino perdeu um pouco de pegada.' } },
        resolutionText: 'A reunião foi produtiva. O grupo se sentiu ouvido e o ambiente melhorou visivelmente.'
      },
      {
        label: 'Manter a linha dura',
        description: '"Quem manda no treino sou eu."',
        effect: { squadMoraleChange: -5 },
        resolutionText: 'Você não cedeu um milímetro. O grupo saiu calado da sala — respeito ou medo, o tempo dirá.'
      }
    ]
  },
  {
    key: 'BOARD_FRIENDLY_OFFER',
    needsPlayer: false,
    title: 'Diretoria propõe amistoso lucrativo no exterior',
    content: 'O presidente conseguiu um convite para um amistoso milionário fora do país — mas a viagem cai no meio da semana e vai desgastar o elenco.',
    options: [
      {
        label: 'Aceitar o amistoso',
        description: 'O clube ganha $2.000.000, mas o elenco viaja e se desgasta.',
        effect: { budgetChange: 2000000, squadMoraleChange: -4 },
        resolutionText: 'O amistoso rendeu bem aos cofres, mas o elenco voltou reclamando do desgaste da viagem.'
      },
      {
        label: 'Recusar e preservar o grupo',
        description: 'Foco total no campeonato.',
        effect: { squadMoraleChange: 4, riskChance: 30, risk: { squadMoraleChange: 4, budgetChange: -400000, resolutionText: 'O grupo agradeceu o descanso, mas a diretoria ficou irritada com a receita perdida e cortou verba de logística.' } },
        resolutionText: 'O elenco agradeceu a semana cheia de preparação. A diretoria engoliu a decisão.'
      }
    ]
  },
  {
    key: 'YOUTH_PROMOTION',
    needsPlayer: true,
    title: 'Joia da base quer treinar com os profissionais',
    content: 'A comissão da base garante que há um garoto pronto para o próximo nível. Integrá-lo aos treinos pode motivar — ou criar ciúmes. {player}, do elenco atual, já reclamou da concorrência.',
    options: [
      {
        label: 'Integrar o garoto',
        description: 'Sobe para treinar com o profissional.',
        effect: { moraleChange: -6, squadMoraleChange: 3 },
        resolutionText: 'O garoto chegou voando nos treinos e animou o grupo — menos {player}, que sentiu a cadeira balançar.'
      },
      {
        label: 'Deixar na base mais um tempo',
        description: 'Sem pressa com o menino.',
        effect: { moraleChange: 5 },
        resolutionText: 'Você segurou a promoção. {player} respirou aliviado e agradeceu a confiança.'
      }
    ]
  },
  {
    key: 'MEDIA_BAIT',
    needsPlayer: true,
    title: 'Jornalista provoca: "{player} está acima do peso?"',
    content: 'Na coletiva, um jornalista insinuou que {player} está fora de forma e "carregado" pelo time. A resposta é sua.',
    options: [
      {
        label: 'Defender o jogador',
        description: 'Comprar a briga publicamente.',
        effect: { moraleChange: 10, squadMoraleChange: 2 },
        resolutionText: 'Sua defesa enfática virou manchete. {player} postou agradecimento e o vestiário fechou com você.'
      },
      {
        label: 'Alfinetar: "quem sabe ele responda em campo"',
        description: 'Usar a provocação para motivar (ou pressionar).',
        effect: { moraleChange: -8, attributeChange: { attribute: 'mentality', amount: 2 }, riskChance: 40, risk: { moraleChange: -14, resolutionText: 'A alfinetada pesou. {player} se fechou, rendeu abaixo nos treinos e o empresário dele já ligou reclamando.' } },
        resolutionText: 'A provocação acendeu {player}: ele treinou a semana inteira com sangue nos olhos.'
      }
    ]
  }
];

import { type Rng, DEFAULT_RNG } from './rng';

export function pickRandomEvent(rng: Rng = DEFAULT_RNG): DecisionEvent {
  return decisionEvents[Math.floor(rng.next() * decisionEvents.length)];
}
