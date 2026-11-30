# DailyTrack 🎵

## Sobre o app

O **DailyTrack** é um aplicativo mobile focado no registro do hábito de escuta musical diária, formação de um acervo afetivo pessoal e acompanhamento de consistência (*streaks*). O usuário seleciona a música que marcou o seu dia, atribui um humor (*mood*), adiciona um comentário reflexivo e constrói um histórico sonoro ao longo dos meses.

A proposta do aplicativo é transformar a relação diária com a música em um diário reflexivo e visual, incentivando a disciplina diária através do contador de dias consecutivos (*streak* com badge de fogo). O app possui arquitetura híbrida: opera tanto com sincronização em nuvem pelo **Supabase** (PostgreSQL) quanto com armazenamento offline local com fallback seguro (`SafeStorage`), garantindo funcionamento contínuo e responsivo.

### Funcionalidades essenciais

* [x] Registrar música do dia (vincular música, humor, comentário e data)
* [x] Listar e visualizar registros diários em feed cronológico
* [x] Marcar o dia como registrado e avançar o streak
* [x] Definir humor (*mood*) para o dia através de seletor visual com emojis
* [x] Cadastrar novas faixas musicais com título, artista, gênero e URL da capa
* [x] Visualizar o mural mensal em grade (*Grid 3x3*) com as capas dos álbuns
* [x] Cálculo automático de sequência diária (*Streak* atual e recorde histórico)
* [x] Quebra automática do streak ao pular um dia sem registrar
* [x] Bloqueio estrito de segunda música no mesmo dia (apenas 1 registro diário por usuário)
* [x] Persistir músicas, registros e dados de perfil no banco de dados (Supabase / Local)
* [x] Editar registro diário (alterar humor, comentário e música)
* [x] Excluir registro diário (com diálogo de confirmação)
* [x] Definir data do registro com bloqueio estrito de datas no futuro
* [x] Validar todos os campos dos formulários com alertas impeditivos claros
* [x] Busca instantânea com estado amigável para busca vazia

### Funcionalidades adicionais

* [x] Tela de Perfil com estatísticas detalhadas (dias gravados, streak atual e recorde)
* [x] Edição de perfil com validação de formato e unicidade de e-mail
* [x] Ícone do app e splash screen com a identidade visual do DailyTrack
* [x] Tema escuro refinado (Dark Velvet & Coral) baseado no design do ícone do calendário musical
* [x] Sincronização automática em nuvem via Supabase com isolamento de sessão
* [ ] Integração com API externa do Spotify/Deezer (ver justificativas)
* [ ] Filtros combinatórios avançados por múltiplos gêneros na mesma tela (ver justificativas)
* [ ] Notificações diárias para lembrar de registrar a música do dia
* [ ] Compartilhamento do card do dia em redes sociais (Instagram Stories)

## Download do APK

O APK de instalação para Android (versão 1.0.0) está disponível na página de [Releases do repositório](https://github.com/leonardohirt/DailyTrack/releases).

Para instalar: baixe o arquivo `.apk` no celular, abra-o e autorize a instalação de fontes desconhecidas.

## Protótipos de tela

Os protótipos do **DailyTrack** foram desenvolvidos seguindo um Design System próprio, com definição de paleta temática (Dark Velvet & Coral Vibrante), tipografia clara, espaçamentos consistentes, componentes reutilizáveis e estados de interface.

### Telas essenciais

Telas necessárias para o funcionamento do app (cadastrar, visualizar, editar e acompanhar consistência):

* [x] Diário / Feed (`App.tsx` - Tab Diário)
* [x] Diário: estado vazio (componente `emptyContainer` com ação para cadastrar primeira música)
* [x] Registrar Música do Dia (`Modal` de novo registro com seletor de músicas e humor)
* [x] Cadastrar Música no Catálogo (`Modal` de nova música com título, artista, gênero e capa)
* [x] Editar Registro Diário (`Modal` reaproveitado em modo edição)

### Telas não essenciais

Telas que complementam a experiência do usuário:

* [x] Splash Screen (configurada no `app.json` com o novo ícone do app)
* [x] Mural Visual de Capas (`App.tsx` - Tab Mural em grid com badges de data e humor)
* [x] Perfil do Usuário (`App.tsx` - Tab Perfil com métricas de streak e dados cadastrais)
* [x] Editar Perfil e Email (`Modal` de edição de usuário com validação RegEx)

### Fluxo principal

```text
Diário (Feed)
   ↓
Botão "+" (Registrar Música do Dia)
   ↓
Verificação de regra: Dia de hoje já possui registro?
   ├─ Sim → Bloqueio com alerta explicativo ("Volte amanhã!")
   └─ Não → Abre modal de registro
       ↓
Selecionar música cadastrada (ou tocar em "+ Nova Música" para inserir no catálogo)
       ↓
Escolher humor (Feliz, Eufórico, Reflexivo, Nostálgico, Triste, Relaxado)
       ↓
Escrever comentário / reflexão do dia
       ↓
Salvar Registro
       ↓
Card aparece no Feed e no Mural Visual
       ↓
Streak diário é recalculado e atualizado no Badge do Topo (🔥)
```

## Modelagem do banco de dados

O aplicativo utiliza modelagem relacional persistida no **Supabase (PostgreSQL)** com suporte a fallback local offline seguro (`SafeStorage` / AsyncStorage).

```mermaid
erDiagram
    users ||--o{ records : realiza
    musics ||--o{ records : associada
    users {
        UUID id PK
        TEXT nome
        TEXT email UK
        TIMESTAMP created_at
    }
    musics {
        UUID id PK
        TEXT titulo
        TEXT artista
        TEXT genero
        TEXT capa_url
        TIMESTAMP created_at
    }
    records {
        UUID id PK
        UUID usuario_id FK
        UUID musica_id FK
        DATE data
        TEXT humor
        TEXT comentario
        TIMESTAMP created_at
    }
```

> **Restrição de Unicidade:** A tabela `records` possui a restrição `UNIQUE (usuario_id, data)` para assegurar matematicamente no banco que cada usuário só pode ter exatamente **1 música por dia**.

> **Regra do Streak:** O streak não é salvo como campo fixo no banco; ele é computado dinamicamente em `src/utils/streak.ts` por datas únicas ordenadas, evitando redundâncias caso houvesse múltiplas inserções na mesma data.

## Estrutura do projeto

```text
DailyTrack/
├── assets/             ícone do app, splash screen e ícones adaptativos do Android
├── src/
│   ├── services/       acesso ao Supabase (supabase.ts), regras de CRUD (dataService.ts) e storage seguro (storage.ts)
│   ├── types/          interfaces TypeScript (User, Music, DailyRecord, StreakStats)
│   └── utils/          lógica de cálculo de consistência e streak diário (streak.ts)
├── App.tsx             aplicação principal, telas (Diário, Mural, Perfil), modais e tema visual
├── app.json            metadados do Expo, nome do app, ícones e splash screen
├── package.json        dependências e scripts do projeto
├── tsconfig.json       configurações do TypeScript
└── README.md           documentação completa do projeto
```

## Atualizações desde o último checkpoint

O DailyTrack evoluiu de um protótipo inicial para um aplicativo mobile robusto, completo e em produção:
* **Conexão Real com Supabase Cloud:** Integração ativa com PostgreSQL na nuvem sem necessidade de servidores intermediários.
* **Isolamento de Sessão:** Desativação de listeners pesados do GoTrue para garantir execução limpa no Expo Go sem erros de módulos legados nativos.
* **Nova Identidade Visual:** Adaptação completa da paleta de cores (Dark Velvet & Coral Vibrante) e aplicação do novo ícone de calendário musical 3D.
* **Regras de Negócio do Streak Blindadas:** Cálculo por datas únicas com detecção automática de quebra e manutenção do recorde histórico.
* **Validações Completas:** Bloqueio de datas futuras, restrição de 1 música por dia, validação de campos obrigatórios e validação de e-mail por RegEx.

### Recursos aplicados

* **React Native & Expo SDK 58:** arquitetura moderna com TypeScript tipado.
* **Supabase Client (`@supabase/supabase-js`):** consultas relacionais com joins automáticos (`records` com `musics` e `users`).
* **SafeStorage:** wrapper de armazenamento com fallback automático em memória para evitar quebras de bridge no Expo Go.
* **Expo Vector Icons (Ionicons):** iconografia coesa para abas, botões de ação e status.
* **Theme / Design Tokens:** cores `#0e0b10`, `#1c1520`, `#241a2a` e `#e63946` aplicadas de forma unificada no `App.tsx`.
* **APIs Nativas:** `Alert` (diálogos de confirmação de exclusão e validação) e `Modal` nativo animado com `KeyboardAvoidingView`.

### Boas práticas de desenvolvimento

* **Separação de Responsabilidades:** camada de dados e banco isolada em `dataService.ts`, regras de consistência em `streak.ts` e tipos em `types/index.ts`.
* **Segurança de Datas:** normalização de strings `AAAA-MM-DD` para UTC meia-noite, evitando que fusos horários alterem o cálculo do streak do usuário.
* **Validação em Camadas:** validação visual antes de submeter o formulário e validação lógica no serviço antes de gravar no banco de dados.

## Planejamento de sprints

O desenvolvimento do **DailyTrack** foi organizado em 8 sprints:

| Sprint | Período | Duração | Foco |
|---|---|---|---|
| 1 | 02/11 a 08/11 | 1 semana | Planejamento, prototipação e modelagem (concluída) |
| 2 | 09/11 a 15/11 | 1 semana | Estrutura inicial, Expo e TypeScript (concluída) |
| 3 | 16/11 a 20/11 | 5 dias | Telas de Diário, Mural e Modais (concluída) |
| 4 | 20/11 a 23/11 | 3 dias | Integração com Supabase e persistência (concluída) |
| 5 | 23/11 a 25/11 | 2 dias | Regras de negócio do Streak e validações (concluída) |
| 6 | 25/11 a 27/11 | 2 dias | Identidade visual, novo ícone e tema dark (concluída) |
| 7 | 27/11 a 28/11 | 1 dia | Testes do fluxo completo e estabilização (concluída) |
| 8 | 28/11 a 29/11 | 1 dia | Documentação, card de destaques e entrega |

### Sprint 1: Planejamento e modelagem (concluída)
* [x] Definir as funcionalidades essenciais do aplicativo
* [x] Modelar as entidades: Usuário, Música e Registro
* [x] Definir o fluxo de navegação entre as telas
* [x] Especificar a regra do streak e o bloqueio de 1 música por dia

### Sprint 2: Estrutura inicial e tipagem (concluída)
* [x] Criar o projeto utilizando Expo e TypeScript
* [x] Configurar o repositório GitHub com branch main e fluxo de commits
* [x] Organizar a estrutura de pastas (`src/services`, `src/types`, `src/utils`)
* [x] Definir interfaces TypeScript para `User`, `Music`, `DailyRecord` e `StreakStats`

### Sprint 3: Composição de telas e CRUD (concluída)
* [x] Desenvolver a tela principal **Diário** (`feed`) com cards de música
* [x] Desenvolver a tela **Mural Visual** (`mural`) com grade de capas
* [x] Desenvolver a tela **Perfil** (`profile`) com estatísticas de registros
* [x] Implementar modal de cadastro de registros diários com seletor de humor
* [x] Implementar modal de cadastro de novas músicas no catálogo
* [x] Implementar edição e exclusão de registros com diálogo de confirmação

### Sprint 4: Persistência com Supabase e armazenamento local (concluída)
* [x] Criar tabelas relacionais no Supabase (`users`, `musics`, `records`)
* [x] Configurar cliente `@supabase/supabase-js` com credenciais de projeto
* [x] Implementar camada `SafeStorage` para garantir funcionamento offline
* [x] Conectar telas ao Supabase para leitura e gravação em tempo real

### Sprint 5: Regras do Streak e validações (concluída)
* [x] Implementar algoritmo de streak com deduplicação de datas em `src/utils/streak.ts`
* [x] Implementar detecção de quebra automática de sequência e manutenção do recorde histórico
* [x] Implementar bloqueio contra segundo registro na mesma data
* [x] Validar bloqueio de datas futuras no calendário
* [x] Validar campos obrigatórios no cadastro de músicas (título e artista)
* [x] Validar formato de e-mail por expressão regular (RegEx) na edição de perfil
* [x] Implementar estado amigável para busca vazia com botão de ação

### Sprint 6: Identidade visual e novo ícone (concluída)
* [x] Configurar o novo ícone do app no `assets/icon.png` e splash screen
* [x] Aplicar nova paleta de cores (Dark Velvet `#0e0b10` e Coral `#e63946`)
* [x] Ajustar contrastes e tipografia para garantir legibilidade
* [x] Padronizar badges visuais com feedback interativo (🔥 para ativo e ❄️ para quebrado)

### Sprint 7: Testes e estabilização (concluída)
* [x] Testar o fluxo completo de cadastro, edição e exclusão de músicas e registros
* [x] Testar a persistência com banco zerado e criação de novos dados
* [x] Testar a integridade dos cálculos do streak com dias alternados
* [x] Validar ausência de erros de bridge nativa no Expo Go

### Sprint 8: Finalização e entrega (concluída)
* [x] Atualizar documentação completa do repositório no `README.md`
* [x] Preparação de instruções para build do APK Release via EAS
* [x] Elaboração do checklist para o card de destaques da disciplina
* [x] Estruturação do roteiro para o vídeo de apresentação de até 7 minutos

## Tarefas não implementadas e justificativas

* **Integração com API externa do Spotify/Deezer:** Foi priorizada a autonomia do banco de dados relacional (Supabase) e cadastro direto de títulos, artistas e capas, evitando dependências de autenticação OAuth2 complexas e limites de cota de requisições.
* **Filtros combinatórios avançados por múltiplos gêneros na mesma tela:** O app conta com busca instantânea por texto e agrupamento visual no mural, mantendo a experiência ágil sem sobrecarregar a interface móvel.
* **Notificações diárias e lembretes:** Ficaram planejadas como melhoria para uma versão futura (v1.1), para manter o foco na estabilidade do CRUD e do algoritmo de consistência do streak.

## Como executar o projeto

### Pré-requisitos
* Node.js (v18 ou superior)
* npm ou yarn
* Aplicativo **Expo Go** instalado no celular Android

### Instalação e execução
```bash
# 1. Clone o repositório
git clone https://github.com/leonardohirt/DailyTrack.git

# 2. Acesse a pasta do projeto
cd DailyTrack

# 3. Instale as dependências
npm install

# 4. Inicie o servidor Expo
npx expo start
```
* Leia o QR Code com o aplicativo **Expo Go** no celular (ou pressione `a` para executar no emulador Android conectado).
