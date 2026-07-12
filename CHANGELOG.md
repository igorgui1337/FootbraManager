# 📖 Changelog e Histórico de Desenvolvimento do Footbra

Este documento registra tudo o que construímos juntos no **Footbra Manager** até o momento presente.

---

## 🏆 Fase 1: Fundação e Core Engine
- **Configuração do Next.js + SQLite**: Estruturação inicial do projeto usando Prisma ORM.
- **Banco de Dados Massivo**: Geração de mais de 1.000 jogadores com idades, nomes realistas, valores de contrato e estatísticas Iniciais. Criação de dezenas de ligas e times.
- **Criação de Times**: O usuário não controla uma conta solta, ele assume o comando (`userTeamId`) de um clube inteiro (Ex: Manchester City, Flamengo).

## 📊 Fase 2: O Campo e a Bola
- **Prancheta Tática (Drag & Drop)**: Uma interface interativa simulando o vestiário. Arrastar reservas para o campo para substituir titulares.
- **Sistema Dinâmico de OVR**: Jogadores sofrem penalidades severas se escalados fora de sua posição de origem (Ex: Um Atacante jogando na Zaga perde 25 pontos de OVR).
- **Match Engine Simulado**: Lógica matemática baseada no OVR médio da equipe titular com RNG (roletagem) de gols. O cálculo influencia o resultado final.
- **Live Ticker de Partidas**: Interface que narra eventos ("Gol", "Cartão", "Quase!") para construir tensão durante o avanço do cronômetro.

## 💰 Fase 3: Economia e Progressão
- **Motor de Campeonatos (Round-Robin)**: Scripts que montam todas as rodadas da liga (jogos de ida e volta) automaticamente no início da carreira.
- **Tabela de Classificação**: Matemática de tabela (Pontos, Vitórias, SG) com destaque visual (Zonas Verdes para classificados, Zonas Vermelhas para Rebaixamento).
- **Finanças do Clube**: Geração de renda através da venda de ingressos nos jogos em casa.
- **Mercado de Transferências Global**: Lista de todos os jogadores de outros times. Sistema transacional seguro que debita o dinheiro do caixa, atualiza o time do contrato e injeta o jogador direto no banco de reservas para a próxima partida.

## 👔 Fase 4: RPG e Imersão (A Era do Mister)
- **Criação do Treinador**: Fluxo obrigatório antes de assumir um clube. O usuário preenche Nacionalidade, Sexo, Nome, Idade e "Apelido" (Ex: Mister).
- **Avatares de IA**: Geração de fotos 3D realistas de treinadores usando a IA.
- **Sistema de "Save Game" Manual**: Adição de uma "Sala de Arquivo" no menu lateral. O jogo salva em tempo real invisivelmente, mas há um Botão Dedicado para carimbar o `SaveGame` virtual, permitindo que o usuário "Carregue o Jogo" na tela de início.
- **O Super Perfil (FM Style)**: Substituição das notas simples por 8 atributos de RPG (Velocidade, Finalização, Mentalidade, Agilidade, etc).
- **Dashboard Analítico**: Criação da tela de Perfil do Jogador detalhada com CSS Grid. Inclui um Mini-Campo desenhado para indicar a posição natural, informações de salário, contrato e a lupa (🔍) que funciona sobre peças arrastáveis da tática.

## 🎲 Fase 5: Vida no Vestiário (Eventos, Moral e Evolução)
- **Eventos RPG com Tomada de Decisão**: Catálogo de 8 eventos narrativos (`lib/decisionEvents.ts`) — jogador pedindo minutos, escândalo em balada, briga no treino, provocação da imprensa, propostas da diretoria, etc. Cada um oferece 2-3 escolhas com efeitos em moral, atributos e orçamento, incluindo mecânica de risco (a escolha pode dar errado, com desfecho alternativo).
- **Caixa de Entrada Interativa**: Notícias do tipo `DECISION` renderizam botões de escolha diretamente na inbox. Após decidir, o desfecho fica registrado no card. Decisões pendentes **bloqueiam o avanço do tempo** (estilo Football Manager).
- **Sistema de Moral (0-100)**: Novo campo `morale` em `PlayerAttributes`. Sobe com vitórias/elogios, cai com derrotas/lesões/atritos, e sofre "drift" diário de volta ao neutro (70). Moral alto dá até +3 de OVR efetivo na simulação; moral baixo penaliza até -4. Exibido com emoji na prancheta tática e badge no perfil do jogador.
- **Evolução por Idade + Desempenho** (`lib/playerDevelopment.ts`): Após cada partida, jovens (<24) têm chance de evoluir (+1 OVR e +1/+2 num atributo técnico), veteranos (30+) declinam gradualmente (principalmente físico). Titulares evoluem 3x mais rápido que reservas. Relatórios de evolução/desgaste chegam na inbox.
- **Correção**: Imports relativos com um `../` a mais nos arquivos de `calendar/play/[matchId]`.

## 🤝 Fase 6: Mercado da Bola Profissional (Negociação em 2 Etapas)
- **Proposta ao Clube (Etapa 1)**: Fim da compra em 1 clique. Agora você envia um valor ao clube vendedor (`TransferOffer`) e a resposta chega **no avanço do tempo**, como notícia na inbox: aceita, recusada ou **contraproposta** pedindo mais dinheiro (aceitar ou desistir).
- **Variável de Fase na Venda**: O preço pedido pelo clube (`lib/transferEngine.ts`) depende da fase do jogador — moral alto (boa fase) encarece até +35%, jovens têm ágio, má fase e veteranos barateiam. Clubes podem até recusar vender uma peça-chave em grande fase.
- **Contrato com o Jogador (Etapa 2)**: Com o clube acordado, abre-se uma **janela separada** de negociação: salário + duração (1-5 anos, slider). O jogador avalia com base em salário esperado (influenciado por moral e idade) e preferência de duração.
- **Trava de 72h**: Se o jogador recusar o contrato, o empresário encerra as conversas — nova rodada de negociação só após 72 horas de tempo de jogo (`lockUntil`).
- **Mercado com Estado**: Cada card do mercado mostra o estágio da negociação (proposta enviada 📨, contraproposta 💰, contrato pendente ✅, travado 🔒), com ações contextuais. Notícias de transferência (🤝) na inbox acompanham cada passo.

---
*Estamos agora no ponto ideal para continuarmos: Venda de Jogadores (propostas da IA pelos seus atletas) e Copas!*

## ⚽ Fase 7: Sistema Completo de Partidas ao Vivo (2D)
- **Partida 2D estilo jogo de botão**: Visão de cima em canvas com os 22 jogadores e a bola animados em tempo real. Duração de 1:30 real = 90 minutos de jogo (1s = 1min), com velocidades 1x/2x/4x e pausa.
- **Engine tick-a-tick (`lib/liveMatch/engine.ts`)**: Simulação minuto a minuto com posse, passes, cruzamentos, dribles, finalizações, defesas, divididas, escanteios, faltas, cartões (2º amarelo = expulsão), lesões e stamina. Estatísticas completas por time e por jogador.
- **Palestras do Mister (`lib/liveMatch/talks.ts`)**: Antes do jogo, no intervalo e após o apito final. Efeito OCULTO que depende do contexto (moral, favoritismo, placar, mentalidade do elenco) — o vestiário reage e a moral pós-jogo é afetada.
- **Gritos do treinador**: Atacar, Defender, Toca a bola, Arriscar, Calma e Parabéns — modificadores táticos em tempo real com cooldown.
- **Substituições (até 5)**: Painel com stamina, cartões e aviso de OVR fora de posição. A IA adversária também substitui jogadores cansados.
- **Efeito de GOL**: Overlay animado "GOOOOL!" com pausa automática.
- **Escalação persistida (`TeamTactics`)**: Botão "Salvar Escalação" na Prancheta Tática; a partida usa exatamente o time salvo (com penalidades de posição). Sem escalação salva, auto-escala os melhores no 4-3-3.
- **Resumo pós-jogo**: Estatísticas completas + goleadores; palestra final aplica delta de moral em todo o elenco via `finishMatch`.
