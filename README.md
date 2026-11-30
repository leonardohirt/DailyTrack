# DailyTrack — Diário Musical 🎵

> Aplicativo mobile desenvolvido em React Native / Expo (Android/iOS) para registro diário de experiências musicais, formação de acervo pessoal e acompanhamento de consistência (*streaks*), integrado ao **Supabase** e com suporte offline local via AsyncStorage.

---

## Sumário

- [Visão Geral](#visão-geral)
- [Funcionalidades Principais](#funcionalidades-principais)
- [Modelagem de Dados e Regras de Negócio](#modelagem-de-dados-e-regras-de-negócio)
- [Regras de Negócio do Streak](#regras-de-negócio-do-streak)
- [Validações do Sistema](#validações-do-sistema)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Planejamento de Sprints](#planejamento-de-sprints)
- [Configuração do Banco no Supabase](#configuração-do-banco-no-supabase)
- [Instalação e Execução](#instalação-e-execução)
- [Geração do APK Release (EAS Build)](#geração-do-apk-release-eas-build)
- [Autores](#autores)

---

## Visão Geral

O **DailyTrack (Diário Musical)** é um aplicativo mobile focado no registro do hábito de escuta musical diária. O usuário seleciona uma música que marcou o seu dia, atribui um humor (*mood*), adiciona um comentário reflexivo e constrói um histórico afetivo e sonoro ao longo dos meses.

O aplicativo possui arquitetura híbrida: opera tanto com armazenamento offline local (AsyncStorage) com dados de exemplo iniciais (*seed*), quanto com sincronização em nuvem pelo **Supabase**.

---

## Funcionalidades Principais

- **Registro Diário:** Cadastro de exatamente uma música por dia por usuário com humor e anotações.
- **Cálculo de Sequência (*Streak*):** Algoritmo que calcula dias ininterruptos de registros ativos e mantém o recorde pessoal histórico.
- **Mural Mensal:** Visualização cronológica dos registros em grade (*Grid*) com as capas dos álbuns e humores.
- **CRUD Completo:** Listagem, detalhamento, edição de humor/comentário e exclusão de registros passados.
- **Filtragem e Busca:** Busca instantânea por nome de música, artista ou humor com estado amigável para busca vazia.
- **Perfil do Usuário:** Dados cadastrais, estatísticas consolidadas e métricas de consistência.

---

## Modelagem de Dados e Regras de Negócio

O aplicativo baseia-se em três entidades centrais estruturadas no banco relacional:

```
┌──────────────┐          1:N          ┌──────────────┐          N:1          ┌──────────────┐
│   Usuário    │ ───────────────────── │   Registro   │ ───────────────────── │    Música    │
└──────────────┘                       └──────────────┘                       └──────────────┘
```

### Entidades e Atributos

1. **Usuário (`users`)**
   - `id`: Chave primária (UUID).
   - `nome`: Nome completo ou de exibição do usuário (TEXT, NOT NULL).
   - `email`: Endereço de correio eletrônico único (TEXT, UNIQUE, NOT NULL).

2. **Música (`musics`)**
   - `id`: Chave primária (UUID).
   - `titulo`: Nome da faixa musical (TEXT, NOT NULL).
   - `artista`: Cantor(a) ou banda (TEXT, NOT NULL).
   - `genero`: Categoria musical (TEXT, opcional).
   - `capa_url`: Caminho local ou URL da imagem do álbum (TEXT, opcional com fallback padrão).

3. **Registro (`records`)**
   - `id`: Chave primária (UUID).
   - `usuario_id`: Chave estrangeira referenciando `users(id)` (UUID, NOT NULL).
   - `musica_id`: Chave estrangeira referenciando `musics(id)` (UUID, NOT NULL).
   - `data`: Data do registro no padrão ISO-8601 `YYYY-MM-DD` (DATE / TEXT, NOT NULL).
   - `humor`: Emoção/sentimento associado ao dia (TEXT, NOT NULL).
   - `comentario`: Reflexão ou nota pessoal sobre a música (TEXT, opcional).
   - *Restrição:* Paridade única `(usuario_id, data)` para impedir mais de um registro na mesma data.

---

## Regras de Negócio do Streak

O cálculo do *streak* segue diretrizes estritas de consistência temporal:

1. **Contagem Exclusiva por DIA ÚNICO:**
   - Um dia conta para o streak se houver pelo menos um registro válido naquela data.
   - Dias consecutivos somam; um dia sem registro quebra a sequência.
2. **Apenas UM Registro por Dia por Usuário:**
   - Ao tentar registrar uma segunda música no mesmo dia, o app bloqueia a operação e exibe mensagem clara: *"Você já registrou a música de hoje! É permitido apenas 1 registro por dia para manter o seu streak. Volte amanhã!"*.
3. **Múltiplas Músicas no Mesmo Dia NÃO Aumentam o Streak:**
   - O algoritmo de cálculo deduplica as datas antes de computar os dias (`new Set(records.map(r => r.data))`), garantindo que registros repetidos na mesma data somem exatamente 1 dia.
4. **Recorde Pessoal (*Best Streak*):**
   - O maior streak contínuo da história do usuário é computado e exibido no perfil e no badge do cabeçalho.
5. **Quebra Automática:**
   - Se o usuário passar um dia sem registrar, o contador de streak atual é zerado (`0 dias`) até que um novo registro seja feito, momento em que volta a `1 dia`.
6. **Data do Registro:**
   - Datas futuras são estritamente proibidas tanto no formulário quanto na persistência. Registros retroativos válidos contam para a continuidade da data correspondente.

---

## Validações do Sistema

O sistema implementa validações defensivas tanto na camada de interface (*UI/Form State*) quanto na camada de persistência:

| Cenário de Validação | Comportamento Esperado / Tratamento |
| :--- | :--- |
| **Música sem título ou artista** | O formulário bloqueia a submissão e exibe alerta de campo obrigatório (*"O título da música é obrigatório"* / *"O nome do artista é obrigatório"*). |
| **Segunda música no mesmo dia** | Bloqueio imediato na tela ao clicar em adicionar se o dia de hoje já estiver preenchido, e bloqueio no salvar com alerta: *"Você já registrou a música de hoje! É permitido apenas 1 registro por dia"*. |
| **Data no futuro** | Rejeição automática de datas posteriores a `DateTime.now()` com alerta impeditivo (*"Data no futuro não permitida!"*). |
| **Busca vazia** | Estado amigável com ícone e mensagem explicativa orientando o usuário a limpar ou alterar o termo quando não houver correspondências. |
| **Email inválido ou duplicado** | Validação por RegEx (`name@domain.com`) e rejeição de duplicidade no Supabase com mensagem amigável no modal de edição de perfil. |

---

## Tecnologias Utilizadas

- **Linguagem & Framework:** TypeScript, React Native & Expo SDK 58
- **Backend & Banco de Dados:** Supabase (PostgreSQL) com fallback local em AsyncStorage
- **Ícones & Estilização:** `@expo/vector-icons` (Ionicons) e StyleSheet nativo otimizado
- **Datas:** Manipulação UTC segura contra distorções de fuso horário

---

## Planejamento de Sprints

### Sprint 1 — Estrutura e Modelagem
- [x] Configuração inicial do projeto Expo com TypeScript e definição do `package.json`.
- [x] Criação da estrutura de pastas em arquitetura modular (`services`, `types`, `utils`).
- [x] Modelagem das entidades relacionais: `User`, `Music` e `DailyRecord`.
- [x] Configuração da persistência e cliente Supabase com isolamento de sessão.
- [x] Configuração da navegação principal por Bottom Navigation (`Diário`, `Mural`, `Perfil`).

### Sprint 2 — CRUD de Registros
- [x] Implementação do cadastro manual e persistência de músicas (`DataService.createMusic`).
- [x] Implementação do fluxo de salvamento do registro diário vinculando usuário, música, humor e nota.
- [x] Listagem cronológica dos registros realizados na tela principal (*Feed/Home*).
- [x] Modal de detalhe com edição de humor, comentário e música selecionada.
- [x] Exclusão de registro com diálogo de confirmação nativo e aviso sobre impacto no streak.
- [ ] Integração com API externa do Spotify/Deezer para busca automática de músicas.
  - *Justificativa:* Dependência externa complexa de credenciais OAuth2 e cotas; priorizou-se a autonomia do banco de dados relacional e cadastro direto.

### Sprint 3 — Diário e Visual
- [x] Implementação do mural visual em grade (*Grid*) exibindo as capas dos álbuns com overlay de data e humor.
- [x] Tela de Perfil do usuário com estatísticas gerais, dias gravados e avatar.
- [x] Aplicação de paleta de cores Dark Theme consistente.
- [x] Tarefa Nova: Componente de seleção visual de humor (*Mood Selector*) com emojis interativos.
- [ ] Filtro avançado e combinatório de múltiplos gêneros na mesma tela.
  - *Justificativa:* Escopo simplificado para filtro direto por termo e ordenação por data visando garantir estabilidade e prazo de entrega.

### Sprint 4 — Streak, Validações e Estatísticas
- [x] Implementação das Regras de Negócio do Streak: cálculo exclusivo por dia único via `calculateStreak`.
- [x] Exibição do contador de dias consecutivos em destaque (*badge* de fogo/sequência) no topo do app.
- [x] Implementação do recorde pessoal histórico (*Best Streak*).
- [x] Bloqueio e validação contra o registro de uma segunda música no mesmo dia.
- [x] Validação de bloqueio de datas futuras.
- [x] Validação de campos obrigatórios no cadastro de músicas (título e artista).
- [x] Validação de formato e unicidade de email no perfil do usuário.
- [x] Tarefa Nova: Status banner exibindo conexão ativa com Supabase Cloud ou Modo Local.
- [ ] Dashboard com gráficos avançados de pizza para distribuição de humor.
  - *Justificativa:* Tempo insuficiente de desenvolvimento durante a sprint; priorizou-se a precisão do algoritmo de consistência do streak e validações críticas do banco.

### Sprint 5 — Acabamento e Entrega
- [x] Dados de exemplo iniciais (*seed*) populando 5 dias de registros e 4 músicas clássicas no Supabase.
- [x] Testes de interface e validações de fluxos de erro.
- [x] Documentação completa no `README.md`.
- [x] Preparação para build do APK Release via EAS.
- [x] Publicação da *Release* oficial no GitHub.
- [x] Roteiro do vídeo demonstrativo de até 7 minutos com foco nas regras do streak.
- [x] Checklist para o Card de Destaques da disciplina.

---

## Configuração do Banco no Supabase

Para conectar seu próprio banco de dados, execute o seguinte script no **SQL Editor** do seu painel Supabase:

```sql
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text unique not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists musics (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  artista text not null,
  genero text,
  capa_url text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists records (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references users(id) on delete cascade,
  musica_id uuid not null references musics(id) on delete cascade,
  data date not null default current_date,
  humor text not null,
  comentario text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  constraint unique_user_daily_record unique (usuario_id, data)
);

alter table users enable row level security;
alter table musics enable row level security;
alter table records enable row level security;

create policy "Acesso público users" on users for all using (true) with check (true);
create policy "Acesso público musics" on musics for all using (true) with check (true);
create policy "Acesso público records" on records for all using (true) with check (true);
```

---

## Instalação e Execução

### Pré-requisitos
- Node.js instalado (v18+)
- Aplicativo **Expo Go** instalado no celular Android ou emulador configurado

### Passos

1. Clone o repositório:
```bash
git clone https://github.com/leonardohirt/DailyTrack.git
cd DailyTrack
```

2. Instale as dependências:
```bash
npm install
```

3. Inicie o servidor de desenvolvimento:
```bash
npx expo start
```
Escaneie o QR Code com o aplicativo **Expo Go** no seu celular ou pressione `a` para abrir no emulador Android.

---

## Geração do APK Release (EAS Build)

Para compilar o `.apk` direto para distribuição:

```bash
npx eas-cli build -p android --profile preview
```

---

## Autores

- **Leonardo Hirt Moraes** — Desenvolvedor do Projeto
- Projeto prático avaliativo da disciplina de Programação para Dispositivos Móveis (PDM).
