# ⚽ Footbra Manager - Documento do Projeto

Bem-vindo ao documento de arquitetura e progresso do **Footbra Manager**, um jogo de simulação e gerenciamento de futebol de alto desempenho construído para a Web.

## 🌟 O Conceito
Footbra é inspirado nas lendas do gênero (Football Manager, Modo Carreira do FIFA e Brasfoot). O objetivo é colocar o usuário no papel de um Treinador ("Mister"), gerindo táticas, finanças e contratações para levar o seu clube à glória, tudo isso através de uma interface web rápida, moderna e imersiva ("Dark Mode", componentes de vidro, drag-and-drop).

## 🛠️ Stack Tecnológica
- **Framework Front-end / Back-end:** Next.js (App Router) com React.
- **Banco de Dados:** SQLite (leve e portátil, perfeito para prototipação e salvamento de estado do jogo local).
- **ORM:** Prisma (Gerencia o esquema do banco de dados de jogadores, atributos, times, contratos e salves de forma segura).
- **Estilização:** Vanilla CSS modular e estilos em linha focados em "Glassmorphism", garantindo um design premium.

---

## ✅ Funcionalidades Já Implementadas

### 1. Motor de Jogo (Match Engine) e Calendário
- **Geração de Campeonato (Round-Robin):** Um sistema matemático que cria o calendário perfeitinho do campeonato no início do Save (jogos de ida e volta) garantindo que nenhum time jogue duas vezes na mesma rodada.
- **Simulador de Partidas:** Uma engine que lê os 11 jogadores titulares, calcula uma média de força ("Overall") da escalação inteira e roda uma rolagem de dados (RNG) para determinar a probabilidade de gols.
- **Live Ticker:** Durante a partida, a interface mostra comentários de texto em "tempo real" (Ex: "Ataque perigoso...", "GOL!") para gerar tensão.

### 2. A Prancheta Tática
- Um sistema visual usando HTML5 Drag-and-Drop.
- O Treinador pode arrastar jogadores do banco de reservas e soltá-los em posições no campo.
- **Substituições Inteligentes:** Só é permitido trocar jogadores soltando-os exatamente em cima de um titular.
- **OVR Dinâmico:** Se o Treinador colocar um Atacante para jogar na Zaga, a nota (OVR) do jogador sofre uma penalidade dramática, forçando escolhas táticas lógicas. Diferentes formações alteram os mapas de calor do campo.

### 3. Tabela de Classificação
- Sistema automático que pega todos os jogos gerados na tabela `Match` do banco de dados e calcula Pontos, Vitórias, Empates, Derrotas, Gols Pró e Saldo de Gols.
- Cores dinâmicas na interface para indicar **Zona de Classificação (Verde)** e **Zona de Rebaixamento (Vermelho)**.

### 4. RPG: Criação do Treinador e Save Games
- **Avatares IA:** Criação do próprio Treinador com nome, gênero e fotos 3D renderizadas. A foto acompanha o usuário por toda a interface (Sidebar).
- **Auto-Save:** O banco de dados salva contratações, partidas e estado financeiro em tempo real usando Prisma Transactions.
- **Ponto de Restauração:** Um botão clássico de "Salvar Jogo" onde o usuário carimba a data exata em seu `SaveGame` virtual e recebe a confirmação na tela. O sistema de carregamento (`/load-game`) permite manter múltiplas carreiras ativas simultaneamente.

### 5. Mercado de Transferências
- Listagem global de mais de 1.000 jogadores simulados no banco de dados.
- O treinador tem um orçamento (Budget) que não pode ser ultrapassado.
- Os perfis dos jogadores possuem 8 Atributos Detalhados (Velocidade, Finalização, Passe, Cabeceio, etc.), não sendo apenas uma nota "OVR" genérica.
- Ao clicar em "Comprar", o servidor valida a grana, debita o valor, tira o contrato do time antigo e anexa o jogador imediatamente ao seu banco de reservas.

---

## 🚀 Próximos Passos (Roadmap)

1. **Venda de Jogadores (Dispensas):**
   - Permitir ao treinador olhar o seu próprio elenco e vender jogadores por dinheiro ou simplesmente demiti-los, para liberar espaço na folha salarial e aumentar o orçamento para o Mercado.

2. **Sistema de Treinamento e Evolução:**
   - Adicionar uma aba "Treinos". O jogador treina e, dependendo de fatores, os atributos dele (Pace, Finishing) aumentam gradativamente ao longo da temporada, tornando garotos da base futuros craques.

3. **Copas e Dinâmica de Temporadas:**
   - Atualmente, ao finalizar as rodadas, o jogo pausa. O próximo passo lógico do Match Engine é iniciar uma nova Temporada e misturar times para torneios mata-mata (Copas).

---
*Este documento é uma representação viva do trabalho desenvolvido com o assistente inteligente, consolidando a arquitetura técnica e o direcionamento de game design do Footbra Manager.*
