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

---
*Estamos agora no ponto ideal para começarmos a Fase 5: Venda de Jogadores, Evolução e Copas!*
