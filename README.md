# DailyTrack — Diário Musical 🎵

> Aplicativo mobile desenvolvido em Flutter/Android para registro diário de experiências musicais, formação de acervo pessoal e acompanhamento de consistência (*streaks*).

---

## Sumário

- [Visão Geral](#visão-geral)
- [Funcionalidades Principais](#funcionalidades-principais)
- [Modelagem de Dados e Regras de Negócio](#modelagem-de-dados-e-regras-de-negócio)
- [Validações do Sistema](#validações-do-sistema)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Planejamento de Sprints](#planejamento-de-sprints)
- [Instalação e Execução](#instalação-e-execução)
- [Geração do APK Release](#geração-do-apk-release)
- [Autores](#autores)

---

## Visão Geral

O **DailyTrack (Diário Musical)** é um aplicativo mobile focado no registro do hábito de escuta musical diária. O usuário seleciona uma música que marcou o seu dia, atribui um humor (*mood*), adiciona um comentário reflexivo e constrói um histórico afetivo e sonoro ao longo dos meses.

O aplicativo opera prioritariamente com armazenamento offline em banco de dados SQLite local, garantindo privacidade, agilidade e disponibilidade sem necessidade mandatória de conexão contínua.

---

## Funcionalidades Principais

- **Registro Diário:** Cadastro de exatamente uma música por dia por usuário com humor e anotações.
- **Cálculo de Sequência (*Streak*):** Algoritmo que calcula dias ininterruptos de registros ativos e mantém o recorde pessoal histórico.
- **Mural Mensal:** Visualização cronológica dos registros em grade com as capas dos álbuns.
- **CRUD Completo:** Listagem, detalhamento, edição de humor/comentário e exclusão de registros passados.
- **Filtragem e Busca:** Busca local por nome de música, artista ou filtragem por gênero.
- **Perfil do Usuário:** Dados cadastrais, estatísticas consolidadas e métricas de consistência.

---

## Modelagem de Dados e Regras de Negócio

O aplicativo baseia-se em três entidades centrais estruturadas no banco relacional local:

```
┌──────────────┐          1:N          ┌──────────────┐          N:1          ┌──────────────┐
│   Usuário    │ ───────────────────── │   Registro   │ ───────────────────── │    Música    │
└──────────────┘                       └──────────────┘                       └──────────────┘
```

### Entidades e Atributos

1. **Usuário (`users`)**
   - `id`: Chave primária (INTEGER / AUTOINCREMENT).
   - `nome`: Nome completo ou de exibição do usuário (TEXT, NOT NULL).
   - `email`: Endereço de correio eletrônico único (TEXT, UNIQUE, NOT NULL).

2. **Música (`musics`)**
   - `id`: Chave primária (INTEGER / AUTOINCREMENT).
   - `titulo`: Nome da faixa musical (TEXT, NOT NULL).
   - `artista`: Cantor(a) ou banda (TEXT, NOT NULL).
   - `genero`: Categoria musical (TEXT, opcional).
   - `capa_url`: Caminho local ou URL da imagem do álbum (TEXT, opcional com fallback padrão).

3. **Registro (`records`)**
   - `id`: Chave primária (INTEGER / AUTOINCREMENT).
   - `usuario_id`: Chave estrangeira referenciando `users(id)` (INTEGER, NOT NULL).
   - `musica_id`: Chave estrangeira referenciando `musics(id)` (INTEGER, NOT NULL).
   - `data`: Data do registro no padrão ISO-8601 `YYYY-MM-DD` (TEXT, NOT NULL).
   - `humor`: Emoção/sentimento associado ao dia (TEXT, NOT NULL).
   - `comentario`: Reflexão ou nota pessoal sobre a música (TEXT, opcional).
   - *Restrição:* Paridade única `(usuario_id, data)` para impedir mais de um registro na mesma data.

### Regra do *Streak* (Dias Consecutivos)
O *streak* não é um campo estático no banco; ele é derivado a partir do histórico de datas ordenadas:
- **Streak Atual:** Contagem regressiva a partir do dia atual (ou dia anterior, caso o registro de hoje ainda não tenha sido feito). Se houver quebra de continuidade superior a 1 dia, o contador reinicia em 1.
- **Maior Streak (Recorde):** Maior intervalo ininterrupto de dias já alcançado na conta.

---

## Validações do Sistema

O sistema implementa validações defensivas tanto na camada de interface (*UI/Form State*) quanto na camada de persistência (*Repository/Database Constraints*):

| Cenário de Validação | Comportamento Esperado / Tratamento |
| :--- | :--- |
| **Música sem título ou artista** | O formulário bloqueia a submissão e exibe mensagem de campo obrigatório logo abaixo do respectivo *Input*. |
| **Registro duplicado no mesmo dia** | Bloqueio na interface ao selecionar data já preenchida e restrição `UNIQUE(usuario_id, data)` no banco, apresentando aviso ao usuário. |
| **Data no futuro** | O *DatePicker* é limitado com `lastDate: DateTime.now()`. Caso digitada manualmente, a validação rejeita datas posteriores ao dia corrente. |
| **Busca vazia** | Campo de busca desabilita o botão de consulta ou exibe *snack alert* orientando a digitação de ao menos 1 caractere válido. |
| **Email inválido ou duplicado** | Validação por expressão regular (RegEx) de formato RFC 5322 e captura de erro de unicidade (`UNIQUE constraint failed`) com feedback claro ao usuário. |

---

## Tecnologias Utilizadas

- **Linguagem & Framework:** Dart & Flutter (Android SDK)
- **Persistência Local:** SQLite via `sqflite` e `path_provider`
- **Gerenciamento de Estado:** `ChangeNotifier` / `Provider` ou `StatefulWidget` com Services modulares
- **Estilização e Ícones:** Material Design 3 (`Icons`, `GoogleFonts`)
- **Imagens e Cache:** `cached_network_image` com imagens locais de *fallback*
- **Formatação de Datas:** `intl`

---

## Planejamento de Sprints

### Sprint 1 — Estrutura e Modelagem
- [x] Configuração inicial do projeto Flutter e definição das dependências do `pubspec.yaml`.
- [x] Criação da estrutura de pastas em arquitetura em camadas (`models`, `views`, `controllers`/`services`, `database`).
- [x] Modelagem das entidades: `Usuario`, `Musica` e `Registro`.
- [x] Implementação do helper SQLite (`DatabaseHelper`) com criação das tabelas e chaves estrangeiras.
- [x] Configuração da navegação principal por rotas nomeadas / *BottomNavigationBar*.

### Sprint 2 — CRUD de Registros
- [x] Implementação do cadastro manual e persistência de músicas (`MusicaRepository`).
- [x] Implementação do fluxo de salvamento do registro diário vinculando usuário, música, humor e nota.
- [x] Listagem cronológica dos registros realizados na tela principal (*Feed/Home*).
- [x] Tela de detalhe do registro com exibição de capa, letra/comentário e humor.
- [x] Exclusão de registro com diálogo de confirmação.
- [x] Edição de registros existentes (alteração de humor, comentário e música selecionada).
- [ ] Integração com API externa do Spotify/Deezer para busca automática de músicas.
  - *Justificativa:* Dependência externa complexa de autenticação OAuth2 e limites de requisição; priorizou-se a autonomia do banco de dados local com cadastro direto de metadados e capas.

### Sprint 3 — Diário e Visual
- [x] Implementação do mural visual em grade (*Grid*) exibindo as capas dos álbuns por mês.
- [x] Tela de Perfil do usuário com estatísticas gerais e foto/avatar.
- [x] Aplicação de paleta de cores temática consistente (Dark Mode / Material Design 3).
- [x] Tarefa Nova: Componente de seleção visual de humor (*Mood Selector*) com chips/ícones personalizados.
- [ ] Filtro avançado e combinatório de registros por múltiplos artistas e múltiplos gêneros na mesma tela.
  - *Justificativa:* Escopo simplificado para filtro direto por termo e ordenação por data visando garantir estabilidade e prazo de entrega.

### Sprint 4 — Streak, Validações e Estatísticas
- [x] Implementação do algoritmo de cálculo de *streak* atual e recorde histórico com base nas datas dos registros.
- [x] Exibição do contador de dias consecutivos em destaque (*badge* de fogo/sequência) na tela inicial.
- [x] Validação de duplicidade de registros para o mesmo dia e usuário.
- [x] Validação de bloqueio de datas futuras no seletor de calendário.
- [x] Validação de campos obrigatórios no cadastro de músicas e usuários (email único e formato).
- [x] Tarefa Nova: Widget de calendário mensal destacando visualmente os dias com registro concluído.
- [ ] Dashboard com gráficos avançados de distribuição de humor e gêneros mais ouvidos.
  - *Justificativa:* Tempo insuficiente de desenvolvimento durante a sprint; optou-se por consolidar a confiabilidade das regras de negócio do *streak* e validações essenciais.

### Sprint 5 — Acabamento e Entrega
- [x] Criação de script/método de semente (*seed*) com dados de exemplo (usuários, músicas e histórico de dias preenchidos).
- [x] Testes de interface e validações de fluxos de erro (rejeição de dados inválidos).
- [x] Documentação completa no `README.md`.
- [x] Geração do APK Release assinado e validado em dispositivo Android físico/emulador.
- [x] Publicação da *Release* oficial no GitHub contendo o `.apk` anexado.
- [x] Gravação do vídeo demonstrativo de até 7 minutos com a defesa do projeto.
- [x] Elaboração do Card de Destaques para submissão na disciplina.

---

## Instalação e Execução

### Pré-requisitos
- Flutter SDK (versão estável >= 3.19.0)
- Android Studio ou VS Code configurado com extensão Flutter/Dart
- Dispositivo Android com Depuração USB ativada ou Emulador Android (API 26+)

### Passos

1. Clone o repositório:
```bash
git clone https://github.com/leonardohirt/DailyTrack.git
cd DailyTrack
```

2. Obtenha as dependências:
```bash
flutter pub get
```

3. Execute no emulador ou dispositivo conectado:
```bash
flutter run
```

---

## Geração do APK Release

Para gerar o pacote de instalação para Android:

```bash
flutter build apk --release
```

O arquivo compilado estará disponível em:
`build/app/outputs/flutter-apk/app-release.apk`

---

## Autores

- **Leonardo Hirt Moraes** — Desenvolvedor do Projeto
- Projeto prático avaliativo da disciplina de Programação para Dispositivos Móveis (PDM).
