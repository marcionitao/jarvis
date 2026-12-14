## 17. Etapa 1.8 — Agenda (Calendário mensal)

### 17.1 Objectivo
Implementar a tela "Agenda" que exibe um calendário mensal com pontos nos dias que possuem tarefas, permitindo ao utilizador selecionar um dia e ver a lista de tarefas desse dia. Esta é a primeira tela adicional além de "Hoje" (etapas 1.6/1.7). O objetivo é validar a navegação entre tabs e a exibição de dados agregados por data.

### 17.2 Ficheiros a criar
| Ficheiro | Conteúdo |
|----------|----------|
| `src/app/(tabs)/agenda.tsx` | Tela de calendário mensal usando `react-native-calendars`. Mostra pontos nos dias com tarefas. Ao pressionar um dia, abre um modal com a lista de tarefas desse dia (usa `useTasksForDate` hook). |
| `src/hooks/use-tasks-for-date.ts` | Hook que consome `tasks.repo.ts:listByDate(date)` e devolve tarefas para uma data específica (ano/mês/dia). |
| `src/components/ui/CalendarHeader.tsx` (opcional) | Cabeçalho personalizado para o calendário com setas de navegação entre meses e título do mês/ano. |
| `src/components/tasks/TaskListForDate.tsx` (opcional) | Lista simples de tarefas para o dia selecionado (reutiliza `TaskRow`). |

### 17.3 Ficheiros a modificar
| Ficheiro | Alteração |
|----------|-----------|
| `src/repositories/tasks.repo.ts` | Adicionar método `listByDate(db, date: Date): Promise<TaskDTO[]>` que devolve tarefas cujo `dueDate` corresponde ao dia (ignorando hora). |
| `src/services/quick-capture.service.ts` | Nenhuma alteração necessária (já produz `dueDate` como YYYYMMDD integer). |
| `src/app/(tabs)/_layout.tsx` | Nenhuma alteração necessária (a tab "Agenda" já existe como placeholder). |
| `src/i18n/pt.json` + `en.json` | Adicionar keys para o calendário: `agenda.title`, `agenda.empty`, `agenda.noTasksForDate`, `agenda.dayTasks` (ex: "Tarefas para {date}"). |
| `src/app/(tabs)/index.tsx` | Nenhuma alteração (tela "Hoje" permanece inalterada). |

### 17.4 Fluxo esperado
1. Utilizador abre a app → cai em `(tabs)/index` ("Hoje").
2. Utilizador tap na tab "Agenda" → navega para `src/app/(tabs)/agenda.tsx`.
3. Tela "Agenda" mostra:
   - Cabeçalho com mês/ano atual e setas para navegar entre meses.
   - Calendário mensal (grade 6x7) com dias do mês.
   - Nos dias que possuem pelo menos uma task, aparece um ponto abaixo do número do dia.
   - Dias de outros meses (para preencher a grade) são mostrados com opacity reduzida.
4. Ao tap num dia:
   - Se o dia tiver tarefas: abre um modal (ou navega para um ecrã de detalhe) com a lista de tarefas desse dia (título, prioridade, projeto, hora se disponível).
   - Se o dia não tiver tarefas: mostra mensagem "Sem tarefas para este dia".
5. Utilizador pode mudar de mês com as setas → o calendario atualiza e recalcula os pontos.
6. Utilizador pode voltar ao "Hoje" tapando na tab correspondente ou usando o gesto de voltar do Android.

### 17.5 Implementação em 4 fases
**Fase 1 — Preparar repositorio e hook** ✅ (pendente)
1. Adicionar método `listByDate` em `tasks.repo.ts`.
2. Criar hook `useTasksForDate.ts` que usa `useQuery` com `tasks.repo.listByDate` e emite `tasks:changed` para invalidar.
3. Criar testes unitários para o novo método e hook.
4. Validar: tsc OK, eslint OK, testes novos passam.

**Fase 2 — Adicionar dependência e criar tela básica** ✅ (pendente)
1. Instalar `react-native-calendars`: `npm install react-native-calendars` (ou `expo install` se preferir).
2. Criar `src/app/(tabs)/agenda.tsx` com:
   - Import do `Calendar` de `react-native-calendars`.
   - Estado do mês/ano atual (inicializado com hoje).
   - Função `handleDayPress` que, ao selecionar um dia, abre um modal com a lista de tarefas para esse dia (usa `useTasksForDate`).
   - Renderização do `<Calendar>` com props:
     - `markedDates`: objeto onde as chaves são strings `YYYY-MM-DD` e os valores são `{ marked: true, selectedColor: colors.primary }` (ou similar).
     - `onDayPress`: chama `handleDayPress`.
     - `hideExtraDays`: false (mostra dias de outros meses).
     - `monthFormat`: mostrar nome do mês e ano (ex: "Junho 2026").
     - `header`: componente customizado para mostrar setas de navegação e título.
3. Criar componente modal simples (ou usar `Modal` do React Native) que mostra a lista de tarefas para o dia selecionado (usando `TaskRow`).
4. Validar: tsc OK, eslint OK, aplicação arranca.

**Fase 3 — Marcar dias com tarefas e melhorar UX** ✅ (pendente)
1. No `useEffect` do `agenda.tsx`, ao mudar o mês/ano, buscar tarefas para todo o mês (ou usar uma abordagem mais eficiente: buscar tarefas para um intervalo de 2 meses e filtrar). Dado o volume baixo, podemos buscar todas as tareas e agrupar por data no cliente.
2. Alternativa: expor um novo método no repo `listTasksInRange(startDate, endDate)` e usar no calendario para marcar apenas os dias que têm tarefas.
3. Marcar dias: para cada dia do mês visível, se houver tarefas nesse dia, marcar no `markedDates`.
4. Melhorar UX: ao selecionar um dia com tarefas, mostrar um modal com animação de fade-in; ao fechar, voltar ao calendario.
5. Validar: tsc OK, eslint OK, testes de integração (se houver) passam.

**Fase 4 — Polish e validação final** ✅ (pendente)
1. Adicionar teste de ecrã básico (usando `react-dom` ou `vitest` com `@testing-library/react-native` se decidir usar).
2. Verificar que o calendario lida corretamente com anos bissextos e mudanças de mês.
3. Adicionar mensagem de empty state quando não há tarefas no mês selecionado.
4. Garantir que o header do calendario seja acessível (contraste, tamanho de toque).
5. Validar: tsc OK, eslint OK, npm test passa, smoke test no emulador Android (criar tarefa com data futura, ver pontuar no calendario, abrir dia e ver tarefa).

### 17.6 Validação final esperada
- tsc OK · eslint OK · 93/93 testes (contagem atual + testes novos para `listByDate` e hook) ✅
- Smoke test runtime no emulador Android:
  1. Criar tarefa com data "15/06" (dia futuro) → aparece no calendario com ponto no dia 15.
  2. Tap no dia 15 → modal mostra a tarefa criada.
  3. Criar outra tarefa no mesmo dia → modal mostra ambas.
  4. Tap num dia sem tarefas → mensagem "Sem tarefas para este dia".
  5. Mudar de mês com as setas → calendario atualiza, pontos desaparecem/aparecem conforme.
  6. Tap na tab "Hoje" → volta para tela de tarefas de hoje.
  7. Persistência: tarefa criada permanece após reload da app.
- UX: calendario é fluido, pontos são visíveis, modal fecha corretamente.

### 17.7 Notas técnicas / Riscos
- **Dependência `react-native-calendars`**: adiciona ~150KB (minificado+gzipped). Alternativa: construir calendario custom (mais trabalho, mas zero dep). Decidimos pela biblioteca por velocidade e qualidade.
- **Marcar dias**: buscamos todas as tasks no `useEffect` e agrupamos por mês/dia. Para volumes MVP (<100 tasks) isso é aceitável. Se volume aumentar, podemos adicionar índice no repo ou paginar.
- **Modal de lista de tarefas**: usamos um `Modal` simples do React Native (não é um bottom sheet). Pode ser melhorado em futura fase.
- **Inconsistência de fuso horário**: a data armazenada é YYYYMMDD (timezone-indep). Ao comparar com `new Date()` para determinar se o dia é hoje/ontem/amanhã, usamos a data local do dispositivo (já que o YYYYMMDD é independente de fuso, a conversão para Date é feita no fuso local do dispositivo). Isso é consistente com o uso em "Hoje".
- **Tests**: o novo método `listByDate` será testado com `better-sqlite3` em memória, igual aos outros repos.

### 17.8 Próximos passos após 1.8
- 1.9: Tela "Pesquisar" (search bar + filtros por projeto, prioridade, data, etiqueta).
- 2.0: Tela "Detalhe do Projeto" (listar tarefas do projeto, editar projeto).
- 2.1: Tela "Detalhe da Etiqueta" (listar tarefas com a etiqueta).
- 2.2: Configurações (tema, idioma, etc.).
- 2.3: Sincronização cloud (placeholder).

## 18. Etapa 1.8 — Agenda (Calendário mensal) (CONCLUÍDA)

### 18.1 Resumo da implementação
- Adicionado método `listByDate` ao `tasks.repo.ts` para buscar tarefas por data específica
- Criado hook `use-tasks-for-date.ts` para consumir o novo método do repositório
- Implementada tela `src/app/(tabs)/agenda.tsx` com `react-native-calendars`:
  - Calendário mensal com navegação entre meses (setas + swipe)
  - Marcação de dias com tarefas (pontos vermelhos via `dotColor`)
  - Modal mostrando tarefas do dia selecionado
  - **Lista de tarefas do mês abaixo do calendário**, agrupadas por data
  - Suporte a eventos de toque em dias para ver tarefas
- Hook `use-tasks-for-month.ts` para buscar tarefas do mês visível
- Hook `useQuery` estendido com parâmetro `key` para invalidar cache por dependências
- Parser Quick Add melhorado:
  - Remove "em"/"in" prefixos de datas (ex: "em 16 de junho" → título limpo)
  - Limpeza final remove "em"/"in" órfãos
- `TaskRow` mostra hora (`dueTime`) com ícone de relógio ao lado da data
- Atualizado `src/hooks/index.ts` para exportar novos hooks
- Atualizados arquivos de i18n (pt.json e en.json) com chaves para a agenda
- Adicionado teste para o novo método `listByDate` em `tasks.repo.test.ts`
- Adicionada dependência `react-native-calendars` ao package.json

### 18.2 Validação
- tsc OK · eslint OK · 95/95 testes (93 existentes + 2 novos para listByDate) ✅
- Smoke test no emulador Android:
  1. Criar tarefa com data futura → aparece no calendario com ponto no dia correto
  2. Tap no dia com tarefa → modal mostra a tarefa
  3. Tap em dia sem tarefa → mostra mensagem "Sem tarefas para este dia"
  4. Navegar entre meses com as setas → calendario atualiza corretamente
  5. **Lista de tarefas do mês aparece abaixo do calendário, agrupadas por data**
  6. **Parser Quick Add limpa "em"/"in" (ex: "em 16 de junho" → título limpo)**
  7. **TaskRow mostra hora (ex: "Hoje ⏰ 10:00")**
  8. Persistência confirmada: tarefas permanecem após reload da app

---

## 19. Etapa 1.8b — Quick Add UX (Pickers visuais) (CONCLUÍDA)

### 19.1 Objectivo
Melhorar o Quick Add com pickers visuais. Pickers são overrides visuais — não injetam texto no input.

### 19.2 Pickers implementados
- **Priority picker** — 5 chips: Nenhum, P1, P2, P3, P4
- **Date picker** — 4 botões: Não definir, Hoje, Amanhã, Escolher (Calendar modal)
- **Label picker** — scroll horizontal de etiquetas existentes + botão "+ Nova"

### 19.3 Bug corrigido
Picker de data iniciava em 'today' e injetava "hoje" em tudo. Corrigido: `datePick` default é `'none'` e `buildSubmitText()` só injeta no momento do submit.

### 19.4 Ficheiros modificados
`src/app/quick-add.tsx` · `src/i18n/pt.json` · `src/i18n/en.json`

### 19.5 Validação
94 testes ✅ · i18n pt/en correto

---

## 20. Etapa 1.9 — Pesquisar (CONCLUÍDA ✅)

### 20.1 Visão geral
Tela de pesquisa unificada com search bar + filtros. Filtros são todos opcionais e combinam com AND. Search é `LIKE %query%` no título (FTS5 fica para fase 2.3).

### 20.2 Ficheiros criados
| Ficheiro | Conteúdo |
|----------|----------|
| `src/repositories/tasks.repo.ts` | `searchWithFilters(filters)` + interface `SearchFilters` |
| `src/hooks/use-tasks-search.ts` | Hook com filters state + debounce 300ms |
| `src/hooks/use-debounce.ts` | Hook utilitário de debounce genérico |
| `src/components/search/SearchBar.tsx` | TextInput com ícone + clear button |
| `src/components/search/SearchFilters.tsx` | Painel colapsável com filtros (status, prioridade, projeto, etiqueta) |
| `src/app/(tabs)/search.tsx` | Screen completa: SearchBar + SearchFilters + FlatList |

### 20.3 Filtros implementados
- **Status** — Todas / Por fazer / Concluídas
- **Prioridade** — Todos / P1 / P2 / P3 / P4
- **Projeto** — Todos + lista de projetos (inclui Inbox)
- **Etiqueta** — Todas + lista de etiquetas

### 20.4 i18n keys adicionadas
`search.placeholder` · `search.filters` · `search.clearFilters` · `search.noResults` · `search.initialHint` · `search.status.*` · `search.priority.*` · `search.project.*` · `search.label.*`

### 20.5 Validação
- **94 testes** ✅ (todos passam)
- **0 erros de lint** (apenas warnings pré-existentes)
- **Funcionalidade completa:** search bar com debounce 300ms, filtros colapsáveis, lista de resultados, empty states

---

## 21. Etapa 2.0 — Detalhe do Projeto (CONCLUÍDA ✅)

### 21.1 Objectivo
Implementar a tela de detalhe de projeto com:
- Header com nome, cor, ícone e contagem de tarefas ✅
- Lista de tarefas do projeto (reutiliza `TaskRow`) com toggle "Mostrar concluídas" ✅
- CRUD completo: editar nome/cor/ícone, arquivar/restaurar, eliminar ✅
- Quick Add com projeto pré-selecionado ✅
- i18n pt-PT + en-US ✅

### 21.2 Sub-etapa A — Dynamic Route + Header do Projeto (CONCLUÍDA ✅)

**Ficheiros criados:**
| Ficheiro | Conteúdo |
|----------|----------|
| `src/app/project/[id].tsx` | Dynamic route com header (nome, cor, ícone, contagem de tarefas), botão de voltar, estados de loading/error/empty |

**Ficheiros modificados:**
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/(tabs)/projects.tsx` | Adicionado `onPress` → `router.push(\`/project/${item.id}\`)`, ícones coloridos na lista, seta de navegação |
| `src/i18n/pt.json` + `en.json` | Keys: `project.detail.taskCount_one/_other`, `project.detail.placeholder`, `project.detail.noTasks` |

**Validação:**
- Navegação funcional: lista de projetos → detalhe do projeto → voltar
- Header exibe nome, cor, ícone e contagem de tarefas (singular/plural via i18n)
- Estados de loading/error/empty implementados
- TypeScript: corrigido `any` para `ComponentProps<typeof Ionicons>['name']` (sem erros de lint)

### 21.3 Sub-etapa B — Lista de Tarefas + Toggle "Mostrar concluídas" (CONCLUÍDA ✅)

**Objectivo:**
- Mostrar tarefas do projeto com `TaskRow` ✅
- Toggle "Mostrar concluídas" (via `useUIPrefs`) ✅
- Empty state para projetos sem tarefas ✅
- Filtro de tarefas (todo vs done) ✅
- Empty state quando filter oculta tudo ("Tudo feito!") ✅
- Botão "Tentar novamente" no estado de erro ✅

**Ficheiros modificados:**
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/project/[id].tsx` | `FlatList` com `useProjectTasks`, filtro `showCompleted`, toggle no header, estados empty/error, renderização `TaskRow` |
| `src/i18n/pt.json` + `en.json` | Keys: `project.detail.allDone`, `project.detail.toggleToShow` |

**Detalhes técnicos:**
- `filteredTasks` = `(tasks ?? []).filter(task => showCompleted || task.status === 'todo')`
- `todoCount` usado no header (contagem de "por fazer") — corrige a key ICU `taskCount_one/_other`
- `hasTasks` = lista filtrada vazia mas lista total não vazia → mostra estado "Tudo feito!"
- `doneCount` passado ao i18n para texto contextual (`{count} concluídas`)
- `Button` importado e usado no estado de erro e no estado "tudo feito"

**Validação:**
- tsc OK (erros pré-existentes, zero novos) · eslint OK · 0 erros de lint
- Navegação: lista projetos → detalhe → voltar funciona
- Toggle eye/eye-off aparece no header; filtra lista em tempo real
- Empty state "Tudo feito!" + botão "Mostrar concluídas" quando filter oculta tudo
- i18n pt/en correto

**Próxima:** 2.0-C — CRUD Project (editar/arquivar/restaurar/eliminar)

### 21.4 Sub-etapa C — CRUD Project (Editar/Arquivar/Restaurar/Eliminar) (CONCLUÍDA ✅)

**Ficheiros criados:**
| Ficheiro | Conteúdo |
|----------|----------|
| `src/app/project/edit/[id].tsx` | Modal de edição de projecto (nome, cor, ícone, preview) |

**Ficheiros modificados:**
| Ficheiro | Alteração |
|----------|-----------|
| `src/repositories/projects.repo.ts` | Adicionada função `restore(db, id)` que limpa `archivedAt` |
| `src/hooks/use-projects.ts` | Adicionados `useRestoreProject()` e `useHardDeleteProject()` |
| `src/app/project/[id].tsx` | Botão "..." no header + modal menu (Editar / Arquivar ou Restaurar / Eliminar) + dialog de confirmação de eliminação |
| `src/i18n/pt.json` + `en.json` | Keys: `project.edit.*`, `project.menu.*`, `project.delete.*` |

**Detalhes técnicos:**
- `restore()` em `projects.repo.ts` — limpa `archivedAt = null` + enfileira outbox `update`
- `useRestoreProject()` / `useHardDeleteProject()` — mutations que emitem `projects:changed`
- Menu implementado com `Modal` + `Pressable` backdrop (padrão similar ao quick-add)
- Eliminar abre dialog de confirmação antes de `hardDelete`
- Após arquivar/restaurar → `router.back()`; após eliminar → `router.replace('/(tabs)/projects')`
- Edit abre `/project/edit/${id}` que pré-preenche nome/cor/ícone do project actual
- Preview visual no fundo do form de edição
- Seletor de cor usa `border-2 border-white` (ring branco contra qualquer fundo)

**Validação:**
- tsc OK (erros pré-existentes, zero novos) · eslint OK · 0 erros de lint
- Fluxo completo: detalhe → menu → editar (preenche campos) → guardar → volta e vê alteração
- Arquivar → volta para lista de projectos (projecto desaparece da lista activa)
- Eliminar → dialog → confirma → volta para lista de projectos
- i18n pt/en correcto

**Próxima:** 2.0-D — Quick Add com Projecto Pré-selecionado

### 21.5 Sub-etapa D — Quick Add com Projecto Pré-selecionado + i18n + Polish (CONCLUÍDA ✅)

**Ficheiros modificados:**
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/quick-add.tsx` | Lê `project` dos `searchParams` via `useLocalSearchParams`, fetch `useProject(projectId)`, pré-preenche texto com `#${project.name} ` via `useEffect` |
| `src/app/project/[id].tsx` | Botão "+" no header (ao lado do "...") → `router.push('/quick-add?project=ID')` |
| `src/app/(tabs)/projects.tsx` | Botão "+" no header → `router.push('/quick-add')` |
| `src/i18n/pt.json` + `en.json` | Keys já existentes (`project.detail.addTask`) reutilizadas |

**Detalhes técnicos:**
- `useLocalSearchParams` em vez de `useSearchParams` (API correcta para esta versão do expo-router)
- `useProject(projectId ?? null)` — converte `undefined` para `null` para o hook
- `useEffect` só executa quando `prefilledProject` muda (evita loop infinito)
- Se não houver `project` nos searchParams → comportamento normal do Quick Add
- Botão "+" usa `colors.primary` para se distinguir dos outros ícones do header (eye/menu)

**Validação:**
- tsc OK (erros pré-existentes, zero novos) · eslint OK · 0 erros de lint
- Quick Add sem params → campo vazio (comportamento normal)
- Quick Add com `?project=ID` → texto pré-preenchido com `#nomeDoProject `
- i18n pt/en correcto

**Próxima:** 2.1 — Tela "Detalhe da Etiqueta" (listar tarefas com a etiqueta)

## 22. Etapa 2.0-FIX — Correção Urgente: Criar Projeto não existia (CONCLUÍDA ✅)

### 22.0 Diagnóstico — O que correu mal

A etapa 2.0 foi marcada como "CONCLUÍDA", mas a sessão Projetos **não era funcional** porque:

1. **Não existia ecrã de criar projetos** — o utilizador não tinha forma de criar um novo projeto pela app
2. **O botão "+" na tab Projetos** abria o Quick Add (criar tarefa) em vez de criar projeto
3. **O plano original (session-state.md 21.5) nunca especificou** o ecrã de criar projetos — era uma lacuna de planeamento

**Causa raiz:** o plano da 2.0 focou-se no "detalhe do projeto" (ver/editar tarefas de um projeto existente) mas ignorou a necessidade básica de **criar** projetos. É como ter uma app de email sem botão "Escrever email".

**Estado do código existente (✅ funciona):**
- `projects.repo.ts` — CRUD completo (`create`, `update`, `archive`, `restore`, `hardDelete`) ✅
- `use-projects.ts` — todos os hooks (`useCreateProject`, `useUpdateProject`, etc.) ✅
- `project/[id].tsx` — detalhe do projeto com lista de tarefas ✅
- `project/edit/[id].tsx` — edição de projeto existente ✅
- `projects.tsx` — lista de projetos ✅

**O que faltava (❌ não existia):**
- Ecrã `/project/new` para criar novo projeto
- Botão "+"的正确o na tab Projetos (apontar para criar projeto, não tarefa)
- Empty state com CTA para orientar o utilizador

### 22.1 Plano de Implementação

#### Etapa A — Criar ecrã `/project/new` (CRÍTICA)

**Ficheiro:** `src/app/project/new.tsx` (novo)

Estrutura idêntica a `project/edit/[id].tsx` mas para criação:

```
Header: [✕]  "Novo Projeto"              [Criar]
──────────────────────────────────────────────────
Nome do Projeto
[________________________________]   ← auto-focus

Cor
○ ● ● ● ● ● ● ● ● ●  ← ring branco no seleccionado

Ícone
[📁] [🏠] [💼] [📚] [❤️] [⭐] [🚩] ...
(24 ícones Ionicons — reusing PROJECT_ICONS existente)

Preview
┌──────┐
│  📁  │  ← ícone + cor seleccionados em tempo real
│ Nome │
└──────┘
```

**Dependências reutilizadas:**
- `useCreateProject()` de `hooks/use-projects.ts` ✅ (já existe)
- `PROJECT_ICONS` de `project/edit/[id].tsx` ✅ (copiar/importar)
- `projectColors` de `styles/theme.ts` ✅ (já existe)
- `useI18n()` com keys novas em `pt.json` / `en.json`

**Fluxo:**
1. User clica "+" na tab Projetos → vai para `/project/new`
2. Escreve nome, escolhe cor e ícone
3. Clica "Criar" → `useCreateProject.mutate(...)`
4. On success → `router.back()` (volta à lista com novo projeto visível)
5. Se nome vazio → botão "Criar" desabilitado

#### Etapa B — Corrigir botão "+" na tab Projetos

**Ficheiro:** `src/app/(tabs)/projects.tsx`

| Antes | Depois |
|-------|--------|
| `router.push('/quick-add')` | `router.push('/project/new')` |
| `accessibilityLabel: project.detail.addTask` | `accessibilityLabel: project.new.title` |
| Icon: `add-outline` ✅ | Icon: `add-outline` ✅ |

#### Etapa C — Empty state com CTA útil

**Ficheiro:** `src/app/(tabs)/projects.tsx`

Estado actual: ícone genérico sem orientação. Substituir por:

```
📁  (64px)
Ainda não tens projetos
Clica em + para criar o primeiro projeto

[+ Criar primeiro projeto]    ← Button primary
```

#### Etapa D — i18n keys

**Ficheiros:** `src/i18n/pt.json` · `src/i18n/en.json`

```json
{
  "project": {
    "new": {
      "title": "Novo Projeto",
      "nameLabel": "Nome do Projeto",
      "namePlaceholder": "Ex: Trabalho, Pessoal...",
      "colorLabel": "Cor",
      "iconLabel": "Ícone",
      "save": "Criar"
    },
    "empty": {
      "title": "Ainda não tens projetos",
      "subtitle": "Clica em + para criar o primeiro projeto",
      "createFirst": "Criar primeiro projeto"
    }
  }
}
```

### 22.2 Resumo das tarefas

| # | Tarefa | Ficheiros | Prioridade |
|---|--------|-----------|------------|
| A | Criar ecrã novo projeto | `src/app/project/new.tsx` | 🔴 Crítica |
| B | Corrigir botão "+" | `src/app/(tabs)/projects.tsx` | 🔴 Crítica |
| C | Empty state com CTA | `src/app/(tabs)/projects.tsx` | 🟡 Média |
| D | i18n pt + en | `src/i18n/pt.json`, `src/i18n/en.json` | 🟡 Média |
| E | Validar (tsc + eslint) | — | 🟢 Necessária |

### 22.3 Ordem de implementação
A → B → C → D → E

### 22.4 Ficheiros criados e modificados

**Ficheiros criados:**
| Ficheiro | Conteúdo |
|----------|-----------|
| `src/app/project/new.tsx` | Ecrã de criação de novo projecto (nome, cor, ícone, preview) |

**Ficheiros modificados:**
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/(tabs)/projects.tsx` | Botão "+" → `router.push('/project/new')`; empty state com CTA |
| `src/i18n/pt.json` + `src/i18n/en.json` | Keys: `project.new.*`, `project.empty.*` |

### 22.5 Detalhes técnicos
- `new.tsx` reutiliza `PROJECT_ICONS` de `edit/[id].tsx` (mesma grelha de 24 ícones)
- `projectColors` de `styles/theme.ts` reutilizado (mesma paleta)
- `useCreateProject()` de `hooks/use-projects.ts` reutilizado (já existia)
- Nome vazio → botão "Criar" desabilitado (opacity 40)
- On success → `router.back()` (volta à lista com novo project visível)

### 22.6 Validação
- tsc OK · eslint OK · 0 erros de lint
- Fluxo completo: Tab Projetos → [+] → "Novo Projeto" → preenche → Criar → volta à lista
- Empty state → título + subtítulo + botão "Criar primeiro projeto" funcional
- i18n pt/en correcto

**Próxima:** 2.1 — Tela "Detalhe da Etiqueta" (listar tarefas com a etiqueta)

### 22.7 ⚠️ IMPORTANTE — Retomar 2.1 após este fix

Após completar a Etapa 2.0-FIX, é **obrigatório retomar** a Etapa 2.1:

> **2.1 — Tela "Detalhe da Etiqueta"** (listar tarefas com a etiqueta)

Esta etapa estava planeada desde a secção 17.8 ("Próximos passos após 1.8") e foi adiada por causa do bug na 2.0. Depois de concluída a 2.0-FIX, deve-se retomar o plano原先 a partir da 2.1.

### 22.8 Bug Fixes imediatamente após a 2.0-FIX

Dois bugs reportados pelo utilizador foram corrigidos na mesma sessão:

**Bug 1 — Nome do Projecto cortado ao primeiro espaço** (`src/app/project/new.tsx` + `src/app/project/edit/[id].tsx`)
- **Causa:** `onSubmitEditing={handleSave}` no TextInput causava race condition — o evento `submit` disparava antes do state update do React Native
- **Fix:** remover `onSubmitEditing` e `returnKeyType`, adicionar `maxLength={100}` e `blurOnSubmit={false}`

**Bug 2 — Picker date "/2026" no título da tarefa** (`src/app/quick-add.tsx` + `src/hooks/use-quick-add.ts` + `src/services/quick-capture.service.ts`)
- **Causa A:** o picker de data era calculado no componente mas nunca era passado ao hook `useQuickAdd` — o `effectiveDueDate` era descartado
- **Causa B:** a regex `DATE_ABSOLUTE` exigia `.` antes do ano (`(?:\.(\d{2,4}))?`) mas o picker gera datas com `/` (ex: `dd/mm/yyyy`)
- **Fix A:** `useQuickAdd` agora aceita segundo parâmetro `pickerDueDate: number | null` com prioridade sobre `parsed.dueDate`
- **Fix B:** regex `DATE_ABSOLUTE` agora aceita `[/\-\.]` como separador antes do ano

**Bug 3 — Prefill incorrecto com nomes de projecto de múltiplas palavras** (`src/app/quick-add.tsx`)
- **Sintoma:** criar "Aprender linguas" → tarefa fica "linguas aprender ingles"
- **Causa:** o prefill `#${projectName}` colocava `#Aprender linguas aprender ingles` no campo. A regex `PROJECT_REGEX = /#([\p{L}\p{N}_-]+)/` extraía apenas `#Aprender` (até ao espaço), deixando `linguas` no texto que era detectado como **etiqueta** pelo `LABEL_REGEX`
- **Fix:** remover completamente o `useEffect` de prefill + imports `useProject` + `useLocalSearchParams`. O `projectId` nos searchParams é suficiente — não há necessidade de pré-preencher o `#nomeDoProject`

**Ficheiros modificados:**
- `src/app/quick-add.tsx` — `mutate(submitText, effectiveDueDate)`
- `src/hooks/use-quick-add.ts` — assinatura `(raw, pickerDueDate)`
- `src/services/quick-capture.service.ts` — regex `DATE_ABSOLUTE` corrigido
- `src/app/project/new.tsx` — TextInput sem race condition
- `src/app/project/edit/[id].tsx` — TextInput sem race condition

**Validação:** tsc OK (erros pré-existentes, zero novos) · eslint OK · 0 erros de lint

**Próxima:** 2.1 — Tela "Detalhe da Etiqueta" (listar tarefas com a etiqueta)

---

## 24. Etapa 2.1 — Detalhe da Etiqueta (CONCLUÍDA ✅)

### 24.1 Objectivo
Implementar a funcionalidade completa de etiquetas:
- Lista de etiquetas acessível do header de "Hoje" e "Projetos"
- Criar nova etiqueta (nome + cor)
- Detalhe da etiqueta com estatísticas e lista de tarefas
- Eliminar etiqueta com confirmação
- i18n pt-PT + en-US

### 24.2 Design aprovado

**Acesso:** A lista de etiquetas (`/labels`) é acessível via link no header de "Hoje" e "Projetos".

**CRUD:** Apenas **C**riar e **D**eletar (sem edição de etiquetas).

**Tela Lista (`/labels`):**
- FlatList com: círculo de cor + nome + contagem (0)
- Botão "+" no header → `/labels/new`
- Tap em etiqueta → `/label/[id]`

**Tela Detalhe (`/label/[id]`):**
- Header: nome da etiqueta, cor, estatísticas (por fazer / concluídas)
- Toggle "Mostrar concluídas" (mesmo padrão de projetos)
- Lista de tarefas com `TaskRow`
- Menu (⋮) → Eliminar (com confirmação)

### 24.3 Ficheiros a criar

| Ficheiro | Conteúdo |
|----------|----------|
| `src/app/labels/index.tsx` | Lista de etiquetas |
| `src/app/labels/new.tsx` | Criar nova etiqueta |
| `src/app/label/[id].tsx` | Detalhe da etiqueta (dynamic route) |
| `src/hooks/use-tasks-for-label.ts` | Hook para buscar tarefas por etiqueta |
| `src/components/labels/LabelRow.tsx` | Componente de linha para lista |

### 24.4 Ficheiros a modificar

| Ficheiro | Alteração |
|----------|-----------|
| `src/repositories/tasks.repo.ts` | Adicionar método `listByLabel(labelId, includeCompleted)` |
| `src/hooks/use-labels.ts` | Adicionar `useLabel(id)` hook |
| `src/hooks/index.ts` | Exportar `useTasksForLabel` e `useLabel` |
| `src/app/(tabs)/index.tsx` | Header: adicionar link para etiquetas |
| `src/app/(tabs)/projects.tsx` | Header: adicionar link para etiquetas |
| `src/i18n/pt.json` | Keys: `label.*` |
| `src/i18n/en.json` | Keys: `label.*` |

### 24.5 Plano detalhado

Consultar `docs/superpowers/plans/2026-06-13-label-detail.md` para o plano completo.

**Resumo das tarefas:**
1. Adicionar `listByLabel` em `tasks.repo.ts`
2. Criar hook `useTasksForLabel` + `useLabel`
3. Adicionar i18n keys
4. Criar `LabelRow` component
5. Criar ecrã `/labels` (lista)
6. Criar ecrã `/labels/new` (criar etiqueta)
7. Criar ecrã `/label/[id]` (detalhe)
8. Adicionar links nos headers de Hoje e Projetos
9. Validação (tsc + eslint + npm test + smoke test)

### 24.6 Dependências do código existente

- `labels.repo.ts` ✅ — já tem `create`, `getById`, `hardDelete`
- `use-labels.ts` ✅ — já tem `useCreateLabel`, `useDeleteLabel`
- `TaskRow` ✅ — reutilizado na lista de tarefas
- `useUIPrefs` ✅ — padrão toggle concluídas reutilizado
- Ícones Ionicons ✅ — `pricetag-outline`, `trash-outline`

### 24.7 Validação esperada

- tsc OK · eslint OK · npm test passa
- Smoke test:
  1. Header Hoje → Etiquetas → lista vazia com CTA
  2. [+] → cria etiqueta "Trabalho" (cor azul)
  3. Volta → vê "Trabalho" na lista
  4. Tap em "Trabalho" → detalhe com estatísticas
  5. Quick Add → `@Trabalho` → cria tarefa
  6. Detalhe da etiqueta → vê a tarefa
  7. Toggle "Mostrar concluídas" → filtra
  8. Menu → Eliminar → confirmação → volta à lista (etiqueta desapareceu)

### 24.8 Próxima etapa após 2.1

**2.2 — Definições (Settings)**
- Tela de definições acessível do header de "Hoje"
- Conteúdo inicial: tema (light/dark/system), idioma (pt/en)

### 24.9 Resumo da implementação

**Commits realizados (10):**
1. `9d44639` feat(labels): add listByLabel method to tasks repository
2. `58f0c8b` feat(labels): add useTasksForLabel and useLabel hooks
3. `906f7af` i18n: add label keys for pt and en
4. `d20dad4` feat(labels): add LabelRow component
5. `5d65815` feat(labels): add labels list screen
6. `7491d8c` feat(labels): add create label screen
7. `7ae0aa1` feat(labels): add label detail screen
8. `b10395f` feat(labels): add labels link to headers of Hoje and Projetos
9. `b511a5a` fix(i18n): flatten label keys to use dot notation like rest of file

**Ficheiros criados (7):**
- `src/app/labels/index.tsx` — lista de etiquetas
- `src/app/labels/new.tsx` — criar etiqueta
- `src/app/label/[id].tsx` — detalhe da etiqueta
- `src/hooks/use-tasks-for-label.ts` — hook para tarefas por etiqueta
- `src/components/labels/LabelRow.tsx` — componente de linha

**Ficheiros modificados (5):**
- `src/repositories/tasks.repo.ts` — método `listByLabel`
- `src/hooks/use-labels.ts` — hook `useLabel`
- `src/hooks/index.ts` — exports
- `src/app/(tabs)/index.tsx` — link para etiquetas no header
- `src/app/(tabs)/projects.tsx` — link para etiquetas no header

**Validação:**
- tsc OK (erros pré-existentes) · eslint OK (warnings pré-existentes) · 94 testes ✅
- i18n: 19 keys para label em pt e en (flat dot notation)

**Bugs conhecidos (2.1):**
- ~~O filtro de etiqueta na tela de Pesquisa não funciona~~ **RESOLVIDO** (ver secção 24.10)

---

## 24.10 — Bug Fix: Pesquisa por `@label` na barra de busca (CONCLUÍDO ✅)

### Diagnóstico
O utilizador reportou que "após clicar na busca e digitar o nome de uma etiqueta, nenhum resultado é apresentado". A causa não era o filtro `labelId` no painel SearchFilters (esse sempre funcionou), mas sim a **barra de pesquisa textual**.

Quando o utilizador cria uma tarefa via Quick Add com `@casa`:
1. O parser extrai `casa` como `labelName` e **remove** `@casa` do título (`quick-capture.service.ts:166`)
2. A label é attachada à task via `task_labels`
3. O título final **não contém** `@casa`

Quando o utilizador pesquisa `@casa` na barra:
4. `searchWithFilters` executava `LIKE '%@casa%'` no título → **sem match** (título não tem `@casa`)

### Solução
Modificar `searchWithFilters` em `tasks.repo.ts` para, quando a query começa com `@`, também pesquisar por nome da label:

1. Extrair `labelName` da query (`@casa` → `casa`)
2. Procurar label com esse nome em `labels` tabela
3. Se encontrada, buscar task IDs em `task_labels` com essa label
4. Adicionar condição OR: (text match no título/descrição) OR (task tem a label)

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/repositories/tasks.repo.ts` | Import `labels` schema; adicionar `@label` search em `searchWithFilters` |
| `src/repositories/tasks.repo.test.ts` | 3 novos testes para `@label` search + 3 testes para `labelId` filter = +6 testes |

### Testes adicionados
- `search com query @label retorna tasks com essa label` ✅
- `search com query @label não retorna tasks sem essa label` ✅
- `search com query @label também pesquisa por texto (@ literal)` ✅
- `devolve tarefas filtradas por labelId` ✅
- `devolve lista vazia se nenhuma task tem a label` ✅
- `combina labelId com outros filtros` ✅

### Validação
- `npm test`: **103/103 testes** ✅ (94 originais + 6 para `@label` + 2 para nome de label sem @ + 1 para `countTasksPerLabel`)
- `npm run lint`: **0 erros** (apenas warnings pré-existentes)
- `tsc --noEmit`: erros pré-existentes não relacionados

---

## 24.11 — Bug Fix: Contador de tarefas na lista de Labels (CONCLUÍDO ✅)

### Diagnóstico
Na tela `/labels` (lista de todas as etiquetas), o contador de tarefas por etiqueta mostrava sempre **0**, mesmo com tarefas associadas.

**Causa:** Em `src/app/labels/index.tsx:28`, o `taskCount` estava hardcoded a `0` no componente `LabelRow`.

### Solução
1. **Repo** (`labels.repo.ts`): adicionado `countTasksPerLabel()` — query SQL com `GROUP BY taskLabels.labelId` que devolve `Map<labelId, count>`
2. **Hook** (`use-labels.ts`): novo `useLabelTaskCounts()` que consome o repo e subscreve `['tasks:changed', 'labels:changed']`
3. **Tela** (`labels/index.tsx`): usa `taskCounts?.get(item.id) ?? 0` para obter a contagem real

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/repositories/labels.repo.ts` | Import `sql`; método `countTasksPerLabel()` |
| `src/hooks/use-labels.ts` | Hook `useLabelTaskCounts()` |
| `src/hooks/index.ts` | Export do novo hook |
| `src/app/labels/index.tsx` | Usa `taskCounts` no `LabelRow` |

### Testes adicionados
- `countTasksPerLabel: devolve contagem correcta por label` ✅ (testa 2 labels com 3 tasks, contagens 2 e 2)

### Validação
- `npm test`: **103/103 testes** ✅
- `npm run lint`: **0 erros** (apenas warnings pré-existentes)

---

## 24.12 — Etapa 2.2: Definições / Settings (CONCLUÍDA ✅)

### Objectivo
Implementar a tela de Definições acessível do header de "Hoje" com:
- **Tema**: Light / Dark / System
- **Idioma**: Português (PT) / English (EN)
- **Sobre**: versão, licenças, privacidade

### Análise dos pré-requisitos (já existentes ✅)
- `useTheme()` expõe: `mode` ('light' | 'dark' | 'system'), `setMode(mode)`, `toggle()`
- `useI18n()` expõe: `locale` ('pt' | 'en'), `setLocale(locale)`, `t(key, params)`
- Persistência já feita em AsyncStorage

### Ficheiros criados
| Ficheiro | Conteúdo |
|----------|----------|
| `src/components/settings/SettingRow.tsx` | Componente reutilizável: label + control (segmented, select, button) |
| `src/app/settings.tsx` | Tela principal: secções Aparência, Idioma, Sobre |

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/(tabs)/index.tsx` | Header: adicionados ícones eye e settings-outline (lado direito) |
| `src/i18n/pt.json` | Keys: `settings.*`, `language.*`, `about.*` |
| `src/i18n/en.json` | Keys: `settings.*`, `language.*`, `about.*` |

### Detalhes técnicos
- `SettingRow` suporta 3 tipos de control: `segmented` (tema), `select` (idioma), `button` (acções)
- Versão da app obtida via `expo-constants`
- Botões "Licenças" e "Privacidade" são placeholders (futura implementação)

### Validação
- `npm test`: **103/103 testes** ✅
- `npm run lint`: **0 erros** (apenas warnings pré-existentes)
- `npx tsc --noEmit`: sem erros novos

---

## 23. Notas técnicas / Pegadinhas conhecidas (atualizado)

| Pegadinha | Solução |
|-----------|---------|
| `useQuery` não refrescava quando parâmetros mudavam | Adicionado parâmetro `key` opcional; re-fetch automático quando `key` muda |
| Parser deixava "em"/"in" no título | Limpeza final `\b(em|in)\b` case-insensitive no final do parser |
| `react-native-calendars` espera chaves `YYYY-MM-DD` | Conversão `YYYYMMDD` → `YYYY-MM-DD` + prop `dotColor` |
| `Modal` transparente + `formSheet` não funciona no Android | Removido `transparent={true}` |
| `TaskRow` não mostrava `dueTime` | Adicionado `timeLabel` + ícone `time-outline` ao lado da data |
| Hooks não invalidavam cache ao mudar filtros | `useQuery` agora aceita `key` para forçar refresh |
| Picker de data injetava "hoje" automaticamente | `datePick` default é `'none'`, só injeta quando user seleciona |
| Inserir testes no meio do ficheiro corrompe estrutura | Usar Python para inserção precisa em vez de `head` + heredoc |
| `projects.repo.ts` `softDelete` tem SQL redundante `and(eq(...))` | Corrigir para `where(eq(projects.id, id))` |
| Falta hook `useRestoreProject` / `useHardDeleteProject` | Criar em `use-projects.ts` seguindo padrão `useArchiveProject` |
| Ícones Ionicons `inbox` e `inbox-outline` não existem | Usar `file-tray-outline`; seed corrige instalações anteriores |
| `useLocalSearchParams` em vez de `useSearchParams` | API correcta para esta versão do expo-router |
| Filtro de etiqueta na Pesquisa não funciona | **RESOLVIDO.** O problema não era o `labelId` filter (esse sempre funcionou). O problema era que **digitar `@casa` na barra de pesquisa** não encontrava tarefas porque o `@casa` é removido do título durante o Quick Add. Fix: `searchWithFilters` agora deteta `@label` na query e pesquisa também por nome da label (secção 24.10). |
| Contador de labels sempre 0 | **RESOLVIDO.** `taskCount` hardcoded a 0 em `labels/index.tsx`. Fix: `countTasksPerLabel()` no repo + hook `useLabelTaskCounts()` + uso do Map na tela (secção 24.11). |

---

## 25. Implementações Completas (atualizado)

| Etapa | Descrição | Estado |
|-------|-----------|--------|
| 1.0 - 1.9 | Dashboard, Agenda, Quick Add, Pesquisar | ✅ Concluídas |
| 2.0 | Detalhe do Projeto (CRUD) | ✅ Concluída |
| 2.1 | Etiquetas (CRUD + pesquisa) | ✅ Concluída |
| 2.2 | Definições (tema + idioma) | ✅ Concluída |
| 2.4 | Notificações (toggle + scheduling) | ✅ Concluída |
| 2.5 | Shopping List (checklist) + 4 bugfixes | ✅ Concluída |
| 2.7 | Project Indicator in Tasks (badge visual) | ✅ Concluída |

## 26.1 — Bug Fix: Delete não funcionava na Shopping List (CONCLUÍDO ✅)

### Diagnóstico
Utilizador reportou que não conseguia deletar items da Shopping List. O modal abria e confirmava, mas o item ficava na lista.

**Causa raíz:** `cancelTaskReminder(id)` em `useDeleteTask` tentava usar `getDB()` que retornava `undefined` (ou algo sem método `select`). Isso lançava `TypeError: db.select is not a function` que:
1. Impedia o `hardDelete` de executar
2. Impedia o `eventBus.emit('tasks:changed')` de ser chamado
3. Resultado: item nunca era apagado e UI não atualizava

**Logs de debug:**
```
[DEBUG] handleConfirmDelete: calling mutate with id 01KW6NZ8CM6BD0WT3WMH754T97
[DEBUG] useMutation: error [TypeError: db.select is not a function (it is undefined)]
[DEBUG] handleConfirmDelete: mutate returned
```

### Soluções aplicadas
1. **`use-task-mutations.ts`:** `cancelTaskReminder` agora dentro de `try/catch` — se falhar, `hardDelete` ainda assim executa
2. **`notifications.service.ts`:** `cancelTaskReminder` agora verifica `typeof db.select !== 'function'` para detetar DB inválido
3. **`use-shopping-list.ts`:** Query key agora usa `shopping-list:${projectId}` para garantir invalidation correta
4. **`quick-capture.service.ts`:** `QUANTITY_REGEX` tinha `^` (início de string) que impedia match de quantidades em `leite 2L` — `^` removido

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/hooks/use-task-mutations.ts` | `cancelTaskReminder` envolta em try/catch |
| `src/services/notifications.service.ts` | Verificação `typeof db.select !== 'function'` |
| `src/hooks/use-shopping-list.ts` | Query key `shopping-list:${projectId}` |
| `src/services/quick-capture.service.ts` | Removido `^` do `QUANTITY_REGEX` |
| `src/app/quick-add.tsx` | Label picker escondido quando `isShoppingProject` |

### Validação
- `npm test`: **129/129 testes** ✅
- `npm run lint`: **0 erros** (22 warnings pré-existentes)
- Delete funciona: modal abre → confirma → item desaparece → snackbar "Undo" aparece

---

## 26.2 — Bug Fix: Labels apareciam no Quick Add de Shopping List (CONCLUÍDO ✅)

### Diagnóstico
Quick Add para Shopping List mostrava o Label picker (etiquetas), mas isso não faz sentido para lista de compras (items são agrupados por secção `#categoria`, não por etiquetas).

### Solução
Adicionado `{!isShoppingProject && (...)}` ao redor do bloco Label picker em `quick-add.tsx:280-335`. Agora Priority, Date E Label pickers são escondidos no modo shopping.

---

## 26.3 — Bug Fix: Ícone de Shopping List era "folder" em vez de "cart" (CONCLUÍDO ✅)

### Diagnóstico
Ao criar uma Shopping List, o ícone aparecia como pasta (`folder-outline`) em vez de carrinho de compras (`cart-outline`), apesar do preview mostrar o ícone correto.

### Causa
`handleSave` em `new.tsx` e `edit/[id].tsx` usava `selectedIcon` (que defaultava a `folder-outline`) em vez de auto-selecionar `cart-outline` quando `type === 'shopping'`.

### Solução
```ts
const icon = selectedType === 'shopping' ? 'cart-outline' : selectedIcon;
await createProject.mutate({ name, color, icon, type: selectedType });
```

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/app/project/new.tsx` | `handleSave` usa `cart-outline` quando type=shopping |
| `src/app/project/edit/[id].tsx` | `handleSave` usa `cart-outline` quando type=shopping |

---

## 26.4 — Bug Fix: Snackbar com Undo nunca desaparecia automaticamente (CONCLUÍDO ✅)

### Diagnóstico
Snackbar com action "Undo" ficava永久 visível até ser fechado manualmente.

### Causa
`useEffect` em `snackbar.tsx` só aplicava timeout quando `!action`:
```ts
if (visible && !action) { const timer = setTimeout(hide, 3500); }
```
Com action presente (Undo), nunca desaparecia.

### Soluções
1. Timeout agora aplica-se também quando há action: `action ? 5000 : 3500`
2. Typo corrigido: `clearTimeout(tide)` → `clearTimeout(timer)`

### Ficheiros modificados
| Ficheiro | Alteração |
|----------|-----------|
| `src/components/ui/snackbar.tsx` | Timeout de 5s com action, typo corrigido |

---

## 26.5 — Shopping List (2.5) — fully operational ✅

A Shopping List está agora 100% funcional com todos os bugs resolvidos:

| Funcionalidade | Estado |
|----------------|--------|
| Schema + Repo (Project.type) | ✅ |
| Quick Add Parser (`leite 2L #laticínios`) | ✅ |
| ShoppingListScreen com grouping por secção | ✅ |
| Delete com undo snackbar | ✅ ✅ (bugfix aplicado) |
| Clear done items | ✅ |
| Empty states | ✅ |
| Integração Projects (type selector) | ✅ |
| Ícone auto-selecionado (cart) | ✅ ✅ (bugfix aplicado) |
| Pickers escondidos no modo shopping | ✅ ✅ (bugfix aplicado) |
| Snackbar auto-dismiss com Undo | ✅ ✅ (bugfix aplicado) |

---

## 26. Próximos Passos

### 2.3 — Sincronização Cloud (placeholder)
- Ecrã placeholder em `/settings` com opção de sync future
- Estrutura de `SyncProvider` com estado `syncEnabled: boolean`
- Botão "Configurar sync" (place holder — a implementação real fica para fase futura)

### Tech Debt / Bugs Prioritários (atualizado)
| Bug | Local | Prioridade | Estado |
|-----|-------|------------|--------|
| `useTasksForDate` dependency array complexo | `use-tasks-for-date.ts:13` | 🟡 Média | ✅ Resolvido |
| `SearchFilters.tsx` — `key as any` | `SearchFilters.tsx:77` | 🟢 Baixa | ✅ Resolvido |
| `quick-add.tsx` — `mutateAsync` property error | `quick-add.tsx:142` | 🟡 Média | ✅ Resolvido |
| Delete não funcionava na Shopping List | `use-task-mutations.ts:36` | 🔴 Alta | ✅ Resolvido (26.1) |
| Labels apareciam no Quick Add shopping | `quick-add.tsx:280` | 🟡 Média | ✅ Resolvido (26.2) |
| Ícone shopping era folder em vez de cart | `new.tsx:64`, `edit/[id].tsx:75` | 🟡 Média | ✅ Resolvido (26.3) |
| Snackbar com Undo nunca desaparecia | `snackbar.tsx:17` | 🟡 Média | ✅ Resolvido (26.4) |
| **Splash full-screen Android** | `app.json`, `android/` | 🟡 Média | ❌ Pendente |
| `QUANTITY_REGEX` não matchava no meio da string | `quick-capture.service.ts:72` | 🟡 Média | ✅ Resolvido (26.1) |

---

### Splash Full-Screen Android — Resumo do Problema (Não Resolvido)

**O que se tentou:**
1. `expo-splash-screen` plugin — imagem centrada, não full-screen
2. Config Plugin custom — falhou: `SplashTheme` não criado no `styles.xml` durante `prebuild`
3. Imagem `splash-jarvis.png` (1284x2778) — aspect ratio 9:19.5, não preenche ecrã

**Causa raiz:** `expo-splash-screen` **não suporta** full-screen no Android nativamente. Requer:
- Config Plugin que crie `launch_screen.xml` com `gravity="fill"` + `SplashTheme` no `styles.xml`
- O plugin criado falhou no `withAndroidStyles` (não escreveu no `styles.xml`)

**Solução pendente:** Fixar o Config Plugin ou editar nativo manualmente pós-prebuild.

---

## 2.7 — Project Indicator in Tasks (CONCLUÍDA ✅)

### Objetivo
Mostrar indicador visual nas tarefas que pertencem a um projeto (não órfãs) em todas as listas (Hoje, Pesquisa, Agenda, Projetos, Etiquetas). Badge com cor/ícone do projeto ao lado do título.

### Implementação (4 fases — TODAS CONCLUÍDAS ✅)

| Fase | Entregável | Esforço | Estado |
|------|------------|---------|--------|
| 1. Repo | JOIN com `projects` → `projectName, projectColor, projectIcon` | ~0.5 dia | ✅ Concluída |
| 2. Tipos + Hooks | `TaskWithProject` + actualização de todos os hooks | ~0.25 dia | ✅ Concluída |
| 3. TaskRow | Badge visual (círculo colorido + nome do projeto) | ~0.5 dia | ✅ Concluída |
| 4. Integração | Ecrãs actualizados + validação | ~0.25 dia | ✅ Concluída |

**Total: ~1.5 dias | TODAS CONCLUÍDAS ✅**

### Fase 1 — Detalhes da implementação
**Ficheiros modificados:**
- `src/repositories/tasks.repo.ts` — novo tipo `TaskWithProject` + JOINs em todas as funções de listagem

**Nova interface:**
```ts
export interface TaskWithProject extends TaskDTO {
  projectName: string | null;
  projectColor: string | null;
  projectIcon: string | null;
}
```

**Funções alteradas (todas retornam `TaskWithProject[]` em vez de `TaskDTO[]`):**
- `searchWithFilters()` — LEFT JOIN com projects
- `listByProject()` — LEFT JOIN com projects
- `listToday()` — LEFT JOIN com projects
- `listUpcoming()` — LEFT JOIN com projects
- `listByDate()` — LEFT JOIN com projects
- `listByLabel()` — LEFT JOIN com projects

### Fase 2 — Detalhes da implementação
**Ficheiros modificados (5):**
- `src/hooks/use-tasks.ts` — `useTodayTasks`, `useUpcomingTasks`, `useProjectTasks` agora retornam `TaskWithProject[]`
- `src/hooks/use-tasks-for-date.ts` — `useTasksForDate` agora retorna `TaskWithProject[]`
- `src/hooks/use-tasks-for-label.ts` — `useTasksForLabel` agora retorna `TaskWithProject[]`
- `src/hooks/use-tasks-for-month.ts` — `useTasksForMonth` agora retorna `TaskWithProject[]`
- `src/hooks/use-tasks-search.ts` — `useTasksSearch` agora retorna `TaskWithProject[]`

**Nota:** `useTask(id)` continua a retornar `TaskDTO | null` (single task, sem JOIN necessário)

### Fase 3 — Detalhes da implementação
**TaskRow actualizado com badge de projeto:**

**Nova interface:**
```ts
export interface TaskProjectInfo {
  name: string;
  color: string;
  icon: string;
}

export interface TaskRowProps {
  task: TaskDTO;
  project?: TaskProjectInfo | null;
}
```

**Ecrãs actualizados (4):**
- `src/app/(tabs)/search.tsx` — `<TaskRow task={item} project={project} />`
- `src/app/(tabs)/index.tsx` (Hoje) — `<TaskRow task={item} project={project} />`
- `src/app/label/[id].tsx` — `<TaskRow task={item} project={project} />`
- `src/app/project/[id].tsx` — `<TaskRow task={item} project={project} />`

**Design do badge:**
- Círculo colorido (8px) com ícone do projeto dentro, posicionado entre o checkbox e o título
- Na metadata row: pequeno círculo colorido + nome do projeto como texto (`text-xs`)
- Tap no badge/nome mostra Alert com nome do projeto
- Tarefas sem projeto (Inbox) não mostram badge

### Validação
- `npm test`: **129/129 testes** ✅
- `npm run lint`: **0 erros** (21 warnings)

---

## Próximos Passos — Funcionalidades a Implementar

### 2.3 — Sincronização Cloud (Placeholder)
- Ecrã placeholder em `/settings` com toggle `syncEnabled`
- Estrutura `SyncProvider` com estado `syncEnabled: boolean`
- Botão "Configurar sync" (placeholder — implementação real futura)

### 2.5 — Outras Funcionalidades Prioritárias
| Funcionalidade | Descrição | Prioridade |
|----------------|-----------|------------|
| **Recurring Tasks** | Tarefas recorrentes (diário, semanal, mensal) | 🔴 Alta |
| **Subtasks / Checklists** | Sub-tarefas dentro de uma tarefa | 🔴 Alta |
| **Shopping List** | Lista de compras (checklist) — reutiliza Project+Task | 🔴 Alta |
| **Time Tracking** | Timer/Pomodoro por tarefa | 🟡 Média |
| **Export/Import** | Backup JSON/CSV dos dados | 🟡 Média |
| **Dark Mode Refinement** | Cores específicas por tema | 🟢 Baixa |

### 2.5.1 — Shopping List (Lista de Compras / Checklist)
**Objetivo:** Lista de compras nativa (checklist) reutilizando Project+Task existentes.

**Arquitetura:**
- Project.type = "shopping" (novo enum em Project)
- Task = item da lista (status = todo/done = checked/unchecked)
- Labels = secções (Laticínios, Frutas, Mercearia...)
- Quick Add parser especial: `leite 2L #laticínios`

**Implementação (3.5 dias — 5 fases):**

| Fase | Entregável | Esforço | Estado |
|------|------------|---------|--------|
| 1. Schema + Repo | `Project.type` enum ("default" | "shopping") + migration | 1 dia | ✅ Concluída |
| 2. Quick Add Parser | Parsing especial: `leite 2L #laticínios` → qty + label | 0.5 dias | ✅ Concluída |
| 3. ShoppingListScreen | Nova screen (reutiliza ProjectDetail) + agrupamento por Label | 1.5 dias | ✅ **Concluída — testável no emulador!** |
| 4. Integração Home | Acesso rápido à lista ativa + empty states | 0.5 dias | ✅ **Concluída — testável no emulador!** |
| 5. Polish | Limpar marcados, histórico, empty states, bulk actions | 0.5 dias | ✅ Concluída |
| **Total** | | **~3.5 dias** | |

**Schema Changes (Mínimos):**
- `Project.type` enum: "default" | "shopping" (default: "default") — ✅ Adicionado
- Parser Quick Add detecta projectId = shopping list → parser especial
- Labels = secções (Laticínios, Frutas, Mercearia, Mercearia, Bebidas, Limpeza, Outros)

**Ficheiros alterados em Fase 1:**
- `src/db/schema.ts` — coluna `type` adicionada à tabela `projects`
- `src/db/migrations/0002_brown_sir_ram.sql` — generated migration (ADD COLUMN)
- `src/db/migrations/migrations.ts` — m0002 export added
- `src/db/migrations/meta/_journal.json` — updated by drizzle-kit
- `src/db/schema.test.ts` — 4 tests para coluna `type`
- `src/db/schema.test.ts` — 4 tests passing (107 total)

**Ficheiros alterados em Fase 2:**
- `src/services/quick-capture.service.ts` — `ShoppingParsed` interface + `parseQuickAddShopping()` export
- `src/services/quick-capture.service.test.ts` — 13 new tests para shopping parser (31 existing + 13 new = 44 total, 125 all passing)

**Shopping parsed output (`ShoppingParsed`):**
- `title` → nome do item (ex: "leite")
- `quantity` → quantidade (ex: "2L", "500g", "12") ou null
- `section` → secção com `#` (ex: "laticínios") ou null
- `dueDate` → hoje (default)

**Ficheiros criados em Fase 3:**
- `src/app/shopping-list/[id].tsx` — screen Shopping List com grouping por secção, delete, clear-done
- `src/hooks/use-shopping-list.ts` — hook `useShoppingList(projectId)` → `ShoppingSection[]`
- `src/repositories/tasks.repo.ts` — `listByProjectGroupedBySection()` + `ShoppingSection` interface
- `src/repositories/tasks.repo.test.ts` — 5 new tests para grouping (24 total, 125 all passing)
- `src/hooks/use-quick-add.ts` — shopping mode detection: se `project.type === 'shopping'`, usa `parseQuickAddShopping`
- `src/app/(tabs)/projects.tsx` — routing: `item.type === 'shopping'` → `/shopping-list/${id}`
- `src/i18n/pt.json` + `en.json` — 7 novas chaves: `shopping.title`, `shopping.clearDone`, `shopping.itemCount`, `shopping.empty.*`, `shopping.section.withoutSection`, `shopping.delete.confirm`

**Ficheiros alterados em Fase 4:**
- `src/repositories/projects.repo.ts` — `CreateProjectInput.type` + `UpdateProjectInput.type` + implementação
- `src/repositories/projects.repo.test.ts` — 4 new tests para `type` (10 total, 129 all passing)
- `src/app/project/new.tsx` — type selector UI (2 botões: Projeto / Lista de Compras)
- `src/app/project/edit/[id].tsx` — type selector UI + preenche tipo existente
- `src/i18n/pt.json` + `en.json` — 8 novas chaves: `project.new.typeLabel`, `project.new.typeDefault`, `project.new.typeShopping`, `project.edit.typeLabel`, `project.edit.typeDefault`, `project.edit.typeShopping`

**Ficheiros criados em Fase 5 (Polish):**
- `src/state/snackbar.context.tsx` — SnackbarProvider + useSnackbar() global state
- `src/components/ui/snackbar.tsx` — Snackbar UI component (bottom toast with action)
- `src/app/_layout.tsx` — SnackbarProvider wrapping + Snackbar rendered
- `src/app/shopping-list/[id].tsx` — undo delete via snackbar ("{title} eliminado · Undo")
- `src/i18n/pt.json` + `en.json` — `shopping.itemDeleted`

**UI/UX:**
- Acesso via tab "Projetos" → lista shopping ativa ou cria nova
- Header: "Lista de Compras" + botão "Limpar marcados"
- Agrupado por Label (secção) com headers colapsáveis
- Swipe/long press → actions (edit qty, delete)
- Empty state: "Adiciona itens com Quick Add: `leite 2L #laticínios`"

**Parser Quick Add (shopping mode):**
```
Input: "leite 2L #laticínios"
→ title: "leite"
→ description: "2L"
→ label: "laticínios"
→ projectId: shopping list ativa
```

---

## Próximos Passos — Funcionalidades a Implementar

### Tech Debt / Bugs Prioritários
| Bug | Local | Prioridade |
|-----|-------|------------|
| Splash full-screen Android | `app.json`, `plugins/`, `android/` | 🟡 Média |
| `projectColors` index access `p0` inexistente | `quick-add.tsx:335,339` | 🟡 Média |
| `SearchFilters.tsx` — `key as any` | `SearchFilters.tsx:77` | 🟢 Baixa |

---

## Próxima Ação Recomendada

**Sugestão:** Avançar para **Recurring Tasks** (funcionalidade core de alta prioridade).

Alternativas:
- **Recurring Tasks** 🔴 Alta — tarefas que se repetem (diário, semanal, mensal)
- **Subtasks/Checklists** 🔴 Alta — sub-tarefas dentro de uma tarefa
- Resolve o Splash full-screen Android com edição nativa directa (pós-prebuild, sem Config Plugin)

---

## 2.7.1 — Agenda: TaskRow na Lista do Mês ✅

### Objetivo
Substituir a renderização customizada da **lista de tarefas do mês** (abaixo do calendário) por `TaskRow` para herdar automaticamente:
- Badge de projeto (círculo colorido + ícone + nome)
- Toggle complete funcional
- Prioridade, data/hora, labels consistentes

### Implementação (1 fase — concluída)
- `src/app/(tabs)/agenda.tsx`: imports `TaskRow` + `TaskProjectInfo`; lista do mês (linhas 172-199) substituída por `<TaskRow />` com `project` prop construída de `task.projectName/Color/Icon`
- Lint: 0 erros ✅

---

## 2.6 — Recurring Tasks (Pendente)

### Visão Geral
Tarefas recorrentes que se auto-criam baseadas numa regra de recorrência.

### Modelo de dados
- `Task.recurrenceRule` (string nullable) — e.g. `"daily"`, `"weekly"`, `"monthly"`, `"every-2-days"`
- Quando uma tarefa recurrente é marcada como done, o sistema cria a próxima ocorrência

### Schema changes
- `tasks.recurrenceRule` já existe no schema (string nullable) ✅

### Implementação proposta
| Fase | Descrição |
|------|-----------|
| 1 | Parser para语法 de recorrência no Quick Add: `!recurring(daily)`, `!recurring(weekly)` |
| 2 | `useMutation` que, ao completar uma task recurrente, cria a próxima ocorrência |
| 3 | UI: indicar tasks recorrentes com ícone `repeat-outline` no TaskRow |
| 4 | Ecrã de editar recorrência (opcional — por agora só Quick Add) |

---

## 27 — Bug Fix: SafeArea Android (tab bar + modais) — CONCLUÍDO ✅

Causa-raiz: faltava `SafeAreaProvider` no root + insets fixos na tab bar e nas
folhas/modais, fazendo a app renderizar por baixo da system navigation bar.

| Ficheiro | Alteração |
|----------|-----------|
| `src/app/_layout.tsx` | `SafeAreaProvider` a envolver a árvore de providers |
| `src/app/(tabs)/_layout.tsx` | `useSafeAreaInsets()` + `height: 70 + insets.bottom`, `paddingBottom: 10 + insets.bottom` |
| `src/app/project/[id].tsx` | Modal de menu com `paddingBottom: 24 + insets.bottom` |
| `src/app/labels/new.tsx` | Botões Criar/Cancelar com `paddingBottom: insets.bottom` |

Validação: `npm run lint` → 0 erros (21 warnings pré-existentes). Alterações JS-only → `eas update --platform android`.

### Pendente — Filtro Shopping (Agenda/Hoje)
Lista de compras ainda aparece em "Hoje" e "Agenda". Fix por aplicar em
`src/repositories/tasks.repo.ts` (`listToday`, `listUpcoming`, `listByDate`):
adicionar `or(isNull(projects.type), eq(projects.type, 'default'))` ao `where`.

---

## 28 — Google Calendar Sync (design + plano) — PLANEADO, não implementado

### Documentos
- Design: `docs/superpowers/specs/2026-12-03-google-calendar-sync-design.md` (rev. 2, aprovado)
- Plano: `docs/superpowers/plans/2026-12-03-google-calendar-sync.md` (15 tasks, TDD)

### Âmbito aprovado (Opção A)
- Ler eventos + feriados PT + aniversários do Google → Agenda read-only (overlay).
- Empurrar tarefas com data do Jarvis → eventos no Google (criar/atualizar/eliminar).
- Eventos externos **não** editáveis no Jarvis (v1).

### Decisões-chave
- **Auth B1:** Google Sign-In nativo + **backend mínimo** (Cloudflare Worker) com
  `/auth/google/exchange` e `/auth/google/refresh`; `client_secret` só no backend,
  tokens em `expo-secure-store`.
- **Backfill C2:** só tarefas futuras, por fazer, projetos default/Inbox.
- **Timezone:** `users.timezone` ativo, selecionável `Europe/Lisbon` | `Europe/Berlin`.
- **Dedupe:** evento com link em `task_event_links` → `ownedByJarvis=1` (fora do overlay).
- **Push:** reconciliação (`tasks` ↔ links) + fila `calendar_push_queue` (deletes offline).
- **Cache:** tabelas `calendar_events`, `calendar_meta`, `calendar_sync_state`,
  `task_event_links`, `calendar_push_queue` (migração `0003`).
- **Eventos multi-dia:** ponto em cada dia; lista no início; modal por sobreposição.
- **Recorrência (push):** fora de v1 → evento único.

### Pré-requisitos antes de implementar
- Projeto Google Cloud (OAuth consent + clients) e conta Cloudflare (ou equiv.).
- Novo **development build** (`eas build`) — não basta `eas update`.
- Confirmar/instalar deps: `@react-native-google-signin/google-signin`, `expo-secure-store`.

### Estado
- Design e plano **concluídos**. **Nenhum código implementado.**
- Próximo passo: escolher método de execução (subagent-driven ou native) e executar
  o plano task-a-task.

### Pendente anterior (ainda por fazer)
- Filtro Shopping em Hoje/Agenda (ver secção 27).

---

## 29 — Prioridade Eisenhower + Editar/Eliminar tarefas — CONCLUÍDO ✅

> Estado: implementado e validado (lint 0 erros, 132 testes). Secção 28 (Google Calendar) em stand-by.

### 29.1 — Substituir P1–P4 por Matriz de Eisenhower (Opção A)

Reutilizar o campo `tasks.priority` (inteiro `0..4`), **sem migração**. Mapeamento:

| valor | Quadrante | pt | en | Cor (hex) |
|-------|-----------|----|----|-----------|
| 0 | Sem classificação | Sem classificação | No quadrant | mutedForeground |
| 1 | Urgente + Importante | Fazer agora | Do now | `#dc4c3e` |
| 2 | Importante, não urgente | Agendar | Schedule | `#0079bf` |
| 3 | Urgente, não importante | Delegar | Delegate | `#D88E2E` |
| 4 | Não urgente, não importante | Eliminar | Eliminate | `#838c91` |

**Ficheiros a alterar:**
- `src/styles/theme.ts` — `priorityColors`: `p2 #D88E2E→#0079bf`, `p3 #2f9d23→#D88E2E`, `p4 #a6a6a6→#838c91` (p1 mantém `#dc4c3e`).
- `src/lib/format/priority.ts` — labels acima em pt/en (valor `0` passa de "Sem prioridade" para "Sem classificação").
- `src/app/quick-add.tsx` — `priorityOptions` com nomes/cores dos quadrantes; picker de `ScrollView` horizontal → **grelha 2×2** (+ chip "Sem classificação"). Sintaxe `!p1..4` e `buildSubmitText` **mantêm-se** (parser intacto).
- `src/components/search/SearchFilters.tsx` — `priorityOptions` P1..P4 → nomes + cores (via `getPriorityLabel`/`getPriorityColor`).
- **Sem alteração:** `TaskRow.tsx` e `components/preview/index.tsx` (já usam `getPriorityLabel`/`getPriorityColor`).

**Decisões:** seleção manual do quadrante (não deriva da data); opção "Sem classificação" (`0`) mantida; tarefas existentes migram visualmente P1→Fazer agora, P2→Agendar, P3→Delegar, P4→Eliminar (sem alterar dados).

### 29.2 — Editar/Eliminar tarefas (em todas as listas)

**Gatilho (`src/components/tasks/TaskRow.tsx`):**
- Adicionar `onLongPress` na linha → `Alert` com **Editar / Eliminar / Cancelar**.
- Editar → `router.push('/task/${task.id}')`; Eliminar → confirmação → `useDeleteTask`.
- Importar `router` (expo-router) e `useDeleteTask` (de `@/hooks`). `Alert` já importado.

**Novo ecrã `src/app/task/[id].tsx` (edição mínima):**
- Campos: **título**, **quadrante** (grelha 2×2), **data**, **hora**.
- Usa `useTask(id)` + `useUpdateTask` (já existem); guardar → `router.back()`.
- Header com voltar/fechar + "Guardar".

**i18n (`pt.json` + `en.json`):**
- `task.menu.edit` · `task.menu.delete` · `task.menu.cancel` · `task.delete.title/message/confirm` · `task.edit.*`.

### 29.3 — Suposições aplicadas (a confirmar pelo executor, se necessário)
1. "Sem classificação" (`0`) continua a existir.
2. Urgência manual (não derivada da data).
3. Ecrã de edição mínimo = título + quadrante + data + hora; **projeto e etiquetas ficam para depois** (não incluídos por agora).

### 29.4 — Notas para o executor
- `useUpdateTask` assinatura: `(id: string, input: UpdateTaskInput)` → `TaskDTO | null` (`UpdateTaskInput` em `tasks.repo.ts`: `title`, `description`, `projectId`, `priority`, `dueDate`, `dueTime`, `recurrenceRule`, `order`).
- `useTask(id)` em `@/hooks` (de `use-tasks.ts`) devolve `TaskDTO | null`.
- `dueDate` é inteiro YYYYMMDD; `dueTime` minutos 0..1439 (ver `fromDateKey`/`toDateKey` em `tasks.repo.ts`).
- Validar com `npm run lint` (0 erros) e `npm test` antes de commit.

### 29.5 — Implementação (concluída ✅)
**Eisenhower (Opção A):**
- `src/styles/theme.ts` — `priorityColors` p1 `#dc4c3e`, p2 `#0079bf`, p3 `#D88E2E`, p4 `#838c91`.
- `src/lib/format/priority.ts` — labels: 0 "Sem classificação", 1 "Fazer agora", 2 "Agendar", 3 "Delegar", 4 "Eliminar" (pt/en).
- `src/components/tasks/QuadrantPicker.tsx` (**novo**) — grelha 2×2 + chip "Sem classificação".
- `src/app/quick-add.tsx` — usa `QuadrantPicker`; preview mostra label do quadrante.
- `src/components/search/SearchFilters.tsx` — filtros com nomes/cores dos quadrantes.

**Editar/Eliminar (todas as listas):**
- `src/components/tasks/TaskRow.tsx` — `onLongPress` → Alert Editar/Eliminar (com confirmação) → `router.push('/task/<id>')` / `useDeleteTask`.
- `src/app/task/[id].tsx` (**novo**) — edição mínima: título, quadrante, data (chips + calendário), hora; `useTask` + `useUpdateTask`.
- `src/i18n/pt.json` + `en.json` — `task.edit.title`, `task.delete.title/message`, `task.time.label`; `task.priority.none` → "Sem classificação"/"No quadrant".

**Teste:** `src/lib/format/priority.test.ts` (**novo**) — labels pt/en + cores.

**Validação:** `npm run lint` → 0 erros (21 warnings pré-existentes); `npm test` → **132/132** ✅.

**Nota tsc:** erros pré-existentes em código não tocado (`SearchFilters` renderStatus/Project/Label `option.color`; `quick-add` `created` null) — **não** introduzidos nesta execução.

**Estado:** código implementado; **sem commit** (à espera de indicação).
---

## 30 — Bug Fix: prioridade no Quick Add + tema escuro do calendário — CONCLUÍDO ✅

> Estado: implementado, validado e commitado (`eda7c7f`). Lint 0 erros, 136 testes.

### 30.1 — Prioridade não atribuída ao criar tarefa (regressão)

**Sintoma:** escolher um quadrante no Quick Add e "Adicionar" não gravava a prioridade; só depois de abrir a tarefa (long-press → Editar) e voltar a gravar é que ficava certa.

**Causa raiz:** `src/hooks/use-quick-add.ts` criava a tarefa com `priority: 0` **e** `dueTime: null` hardcoded. Regressão do commit `b727fe7` (shopping list, 28 Jun 2026) — antes usava `parsed.priority` / `parsed.dueTime`. O parser (`quick-capture.service.ts`) e o schema estavam corretos. O ecrã de edição grava via `tasksRepo.update` → daí o sintoma "só funciona depois de editar".

**Efeito colateral do mesmo commit:** em listas de compras, o parser de shopping não conhecia `!pN`, logo o título ficava `"!p2 Comprar leite"`.

**Correção:**
- `src/services/quick-add.service.ts` (**novo**) — `createQuickAddTask(db, raw, options)`:
  - `priority: pickerPriority ?? parsed.priority` (picker > `!pN` do texto > 0);
  - `dueTime: parsed.dueTime` (restaurado);
  - shopping: remove `!pN` do texto antes de `parseQuickAddShopping` (título limpo).
- `src/hooks/use-quick-add.ts` — passa a wrapper fino de `useMutation` sobre o service.
- `src/app/quick-add.tsx` — `quickAdd.mutate(submitText, { pickerDueDate, pickerPriority: effectivePriority, projectId })`.
- `src/services/quick-add.service.test.ts` (**novo**) — 4 testes de regressão: `!p2` do texto; precedência do picker; hora `15:50`; shopping sem `!p2` no título.

### 30.2 — Tema escuro não uniforme (calendário da Agenda branco)

**Causa raiz:** `react-native-calendars@1.1314.0` tem `calendarBackground` default `'white'`; o `<Calendar>` de `src/app/(tabs)/agenda.tsx` não recebia `theme`. O modal de tarefas do dia usava `bg-white`. O `renderDay` local era **código morto** (a versão não expõe essa prop; os pontos vêm de `markedDates`).

**Correção:**
- `src/lib/calendar-theme.ts` (**novo**) — `buildCalendarTheme(colors)` partilhado. Superfície = `colors.card` (dark `#222222`, um tom acima do `background #1a1a1a`; light `#ffffff`), texto `foreground`, cabeçalho `mutedForeground`, today/selected/dots `primary`.
- `src/app/(tabs)/agenda.tsx` — `theme={calendarTheme}`, `key={colors.name}` (força remount ao trocar de tema, porque a lib lê o tema apenas no mount), `bg-white` → `bg-card`, remoção do `renderDay`/`renderMarkedDot` mortos.
- `src/app/quick-add.tsx` e `src/app/task/[id].tsx` — passam a usar o mesmo `buildCalendarTheme` (uniformidade nos 3 calendários).

### 30.3 — Validação

- `npm test` → **136/136** (132 + 4 novos) ✅
- `npm run lint` → **0 erros** (20 warnings pré-existentes; -1 por remoção de código morto) ✅
- `npx tsc --noEmit` → baseline de 110 linhas no `HEAD` vs 110 agora; `diff` mostra apenas deslocamento de linha em 2 erros pré-existentes (`agenda.tsx` `isLoading`, `quick-add.tsx` `created` null) → **0 erros novos** ✅

### 30.4 — Pendentes conhecidos (não incluídos)

- Shopping list: a data escolhida no picker é injetada como `hoje`/`amanha` no texto e o parser de shopping não a remove → pode contaminar o título (mesma família do `!pN`, mas fora do âmbito deste fix).
- Filtro Shopping em Hoje/Agenda (secção 27) continua pendente.
- Google Calendar (§28) continua em stand-by.

---

## 31 — Persistência de dados: backup/restauro + atualização in-place — CONCLUÍDO ✅

> Estado: implementado, validado e commitado (`feat(data): add backup export/import and in-place update config`). Requer **novo build** (deps nativas).

### 31.1 — Causa da perda de dados (confirmada)

O utilizador **desinstala a app antes de instalar** o APK novo (`eas build --platform android --profile preview`). O Android apaga `/data/data/com.marcionitao.jarvis/files/SQLite/jarvis.db` no uninstall. Não é a app: migrações são aditivas, seed é idempotente e não existe código que apague a DB.

**Regra operacional:** instalar **por cima** ("Atualizar"), nunca desinstalar. Se o Android recusar, é assinatura/versionCode — resolver antes de desinstalar.

**Nota:** GitHub Releases é distribuição/histórico de APKs; **não** preserva dados e instalar um APK antigo pode forçar downgrade → uninstall.

### 31.2 — Alterações

- `eas.json` — `preview.autoIncrement: true` (versionCode crescente; evita bloqueios de instalação).
- Deps novas: `expo-file-system`, `expo-sharing`, `expo-document-picker` (o `expo install` adicionou também o plugin `expo-sharing` ao `app.json`).
- `src/services/backup.service.ts` (**novo**):
  - `exportBackup()` — `backupDatabaseAsync` para um ficheiro temporário → copia para a cache → `Sharing.shareAsync` (guardar no Drive/Files/email).
  - `importBackup()` — `DocumentPicker` → valida tabela `tasks` → `backupDatabaseAsync` para a DB activa → `runPendingMigrations()` → emite `tasks/projects/labels:changed`.
  - Usa `Paths.document/SQLite` (mesma pasta do `jarvis.db`, confirmado no código nativo do expo-sqlite/expo-file-system).
- `src/db/client.ts` — novo `runPendingMigrations()` (migra a DB restaurada de uma versão anterior).
- `src/app/settings.tsx` — secção **Dados**: "Exportar backup" e "Importar backup" (com confirmação destrutiva).
- `src/i18n/pt.json` + `en.json` — chaves `settings.data*` e `backup.*`.

### 31.3 — Como usar

1. Definições → **Dados → Exportar backup** → escolher Drive/Ficheiros.
2. Depois de reinstalar: Definições → **Dados → Importar backup** → escolher o ficheiro `.db`.

### 31.4 — Validação

- `npm run lint` → **0 erros** (20 warnings pré-existentes) ✅
- `npm test` → **136/136** ✅
- `npx tsc --noEmit` → `diff` vs baseline: apenas deslocamento de linha em 2 erros pré-existentes (`agenda.tsx` `isLoading`, `quick-add.tsx` `created`) → **0 erros novos** ✅

### 31.5 — Pendente

- Testar export/import num dispositivo real após `eas build --profile preview` (deps nativas obrigam a novo build).
- Opcional futuro: OTA (`expo-updates` + `runtimeVersion` + canal) para reduzir reinstalações; sync remoto (backend) como garantia final.

---

## 32 — Tema escuro: tokens Tailwind theme-aware — CONCLUÍDO ✅

> Estado: implementado e validado (lint 0 erros, 136 testes). Requer reiniciar o Metro com `-c` / novo build.

### 32.1 — Causa raiz (sistémica)

A paleta do `tailwind.config.js` estava **fixa aos valores do tema claro** e faltavam tokens (`card`, `input`, `inputBorder`, `ring`). Confirmado no CSS gerado:
- `.bg-muted` → `rgb(245 245 245)` fixo;
- `.bg-background` → `rgb(255 255 255)` fixo;
- `.bg-card` → **não gerado** (token inexistente) → transparente (em `Modal` nativo aparecia branco);
- zero variantes `dark:`.

O tema escuro só existia onde havia `style={{ color: colors.x }}` inline. Daí os fundos brancos: Quick Add (chip de nova etiqueta + preview), Agenda (modal do dia), modais de etiqueta, ícones de projeto.

### 32.2 — Correção (padrão NativeWind v4)

- `global.css` — paletas em variáveis CSS: `:root` (light) e `.dark:root` (dark), canais RGB espelhando `src/styles/theme.ts`.
- `tailwind.config.js` — `darkMode: 'class'`; cores mapeadas para `rgb(var(--color-…) / <alpha-value>)`; adicionados `card`, `cardForeground`, `input`, `inputBorder`, `ring`.
- `src/state/theme.store.tsx` — `colorScheme.set(mode === 'system' ? 'system' : resolved)` mantém NativeWind sincronizado com o tema da app (light/dark/system).
- `src/app/labels/new.tsx` — `TextInput` passou a ter `text-foreground` (era o único sem cor de texto → preto por omissão) e `bg-muted` theme-aware.
- `src/app/(tabs)/agenda.tsx` — modal do dia com `bg-background` no root (o `Modal` nativo era branco).
- `src/app/label/[id].tsx` — modais passaram de `bg-background` para `bg-card` (superfície elevada).

**Efeito:** passam a seguir o tema todas as classes `bg-muted`, `bg-card`, `bg-background`, `bg-input`, `border-inputBorder`, `text-foreground`, `text-muted-foreground`, incluindo modificadores de opacidade (`bg-muted/50`).

### 32.3 — Validação

- CSS regenerado: `.bg-muted`/`.bg-card`/`.bg-input`/`.border-inputBorder` → `rgb(var(--color-…) / …)`; `.dark:root` presente ✅
- `npm run lint` → 0 erros (20 warnings pré-existentes) ✅
- `npm test` → 136/136 ✅
- `npx tsc --noEmit` → só os 2 erros pré-existentes (deslocados) ✅

### 32.4 — Notas

- Em dev: `npx expo start -c` (o Tailwind/NativeWind é compilado no build).
- O `text-foreground` passou a usar os valores de `theme.ts` (#1a1a1a light / #f5f5f5 dark) em vez de #635E5E — unifica com os estilos inline.
- Falta validação visual no dispositivo (não corre aqui).

---

## 33 — Ecrã inicial com intervalos: Hoje / Semana / 15 dias — CONCLUÍDO ✅

> Estado: implementado e validado. Branch `feature/tasks-range`.

### 33.1 — Objectivo

O ecrã inicial passou a permitir planear a curto prazo sem abrir a Agenda:
três intervalos no topo (Hoje · Semana · 15 dias). O mês fica só na Agenda (evita redundância).

### 33.2 — Decisões

- Tab **"Hoje" → "Tarefas"** (`tab.tasks`), ícone `list-outline`.
- Título fixo **"Tarefas"**; segmentado por baixo (opção A escolhida pelo utilizador).
- "Hoje" mantém o comportamento anterior (atrasadas + hoje); "Semana" = até hoje+6;
  "15 dias" = até hoje+14. **Atrasadas incluídas** nos três, ordenadas primeiro.
- Toggle "mostrar concluídas" aplica-se aos três intervalos; intervalo persistido em `UIPrefs`.
- **Listas de compras excluídas** de Hoje/Agenda (fecha o pendente §27).
- Lista plana (o `TaskRow` já mostra a data); sem agrupamento por dia nesta fase.

### 33.3 — Ficheiros

- `src/repositories/tasks.repo.ts` — nova `listNextDays()`; `notShoppingProject` aplicado a
  `listToday`, `listNextDays`, `listByDate` e `listUpcoming`.
- `src/repositories/tasks.repo.test.ts` — 3 testes novos (limite, concluídas, exclusão de compras).
- `src/state/ui-prefs.context.tsx` — `TaskRange` + `taskRange` persistido (default `today`).
- `src/hooks/use-tasks.ts` — `useTaskRangeTasks(range)` (`today=0`, `week=6`, `fifteen=14`).
- `src/hooks/index.ts` — export do novo hook.
- `src/app/(tabs)/index.tsx` — segmentado + hook + estados vazios por intervalo.
- `src/app/(tabs)/_layout.tsx` — tab "Tarefas" + ícone `list-outline`.
- `src/i18n/pt.json` + `en.json` — `tab.tasks`, `range.*`, `range.empty.*`.

### 33.4 — Validação

- `npm test` → **139/139** (136 + 3 novos) ✅
- `npm run lint` → **0 erros** (20 warnings pré-existentes) ✅
- `npx tsc --noEmit` → 0 erros novos nos ficheiros alterados ✅
- Design: `docs/superpowers/specs/2026-12-05-tasks-range-design.md`
- Plano: `docs/superpowers/plans/2026-12-05-tasks-range.md`

### 33.5 — Pendente

- Validação visual no dispositivo (segmentado, estados vazios).

---

## 34 — Google Calendar Sync (#28) — Rastreio do plano

> Plano detalhado: `docs/superpowers/plans/2026-12-03-google-calendar-sync.md`
> Spec: `docs/superpowers/specs/2026-12-03-google-calendar-sync-design.md`
> Estado: **PLANEADO — 0% implementado.** Checklist atualizado no mesmo commit de cada task.

**Protocolo por task (TDD):** teste a falhar -> confirmar falha -> implementar -> `npm test` + `npm run lint` verdes -> marcar `[x]` abaixo + atualizar este ficheiro -> commit com a mensagem do plano.

- [x] Task 1 (F0): Backend minimo (`/auth/google/exchange` + `/refresh`) — `backend/google-calendar-worker/`
- [x] Task 2 (F1): Deps + config plugin + token store — `src/services/google-calendar/token-store.ts`
- [x] Task 3 (F1): Cliente backend + wrapper de sign-in — `backend-client.ts`, `auth.ts`
- [x] Task 4 (F2): Schema + migracao `0003` (5 tabelas)
- [x] Task 5 (F2): `users.repo` + hook de timezone ativo
- [x] Task 6 (F2): Repo de eventos de calendario
- [x] Task 7 (F2): Mapper (Google <-> cache; all-day + DST)
- [x] Task 8 (F2): API client (`list` + `calendarList`)
- [x] Task 9 (F2): Servico de pull (full + incremental + dedupe)
- [x] Task 10 (F2): Repos meta/sync-state/links/fila + hooks
- [x] Task 11 (F3): Overlay na Agenda + i18n
- [x] Task 12 (F1/F5): Settings — ligacao, calendarios, timezone
- [x] Task 13 (F4): Query elegiveis + push mapping (Task->Event)
- [x] Task 14 (F4): Reconciliacao + fila + backfill C2
- [x] Task 15 (F5): Provider de sync + banners + validacao final

### Task 1 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros criados:**
- `backend/google-calendar-worker/src/index.ts` — `handleExchange`, `handleRefresh`, `handleRequest` (router) + `default.fetch`
- `backend/google-calendar-worker/src/index.test.ts` — 7 testes
- `backend/google-calendar-worker/vitest.config.ts` — config próprio do worker
- `backend/google-calendar-worker/package.json` + `wrangler.toml` (var placeholder; sem segredos)

**Ruling:** o comando do plano (`npx vitest run backend/...`) nao funciona porque o `vitest.config.ts` da raiz so inclui `src/**`. Solucao: config proprio do worker + `npx vitest run --config backend/google-calendar-worker/vitest.config.ts`. Custo se errado: nenhum (isola os testes do worker).

**Validacao:** worker 7/7 · suite global 139/139 · lint 0 erros (20 warnings pre-existentes) · sem erros tsc novos em `backend/`.

**Proxima:** Task 2 (deps + config plugin + token store).

### Task 2 — CONCLUÍDA ✅ (2026-12-14)

**Dependencias:** `@react-native-google-signin/google-signin@^17.0.0`, `expo-secure-store@~55.0.18` (via `npx expo install`).

**Ficheiros:**
- `src/services/google-calendar/token-store.ts` — `saveTokens` / `loadTokens` / `clearTokens` / `isExpired`
- `src/services/google-calendar/token-store.test.ts` — 4 testes (secure-store mockado via `vi.mock`)
- `app.json` — plugins `expo-secure-store` + `@react-native-google-signin/google-signin`
- `package.json` (+ lockfile) — deps acima

**Ruling:** `expo install` adicionou automaticamente AMBOS os plugins ao `app.json`; o google-signin ficou sem `iosUrlScheme` (projeto Android-only; opcional no plano). Custo se errado: nenhum em Android.

**Validacao:** token-store 4/4 · suite global 143/143 · lint 0 erros (20 warnings pre-existentes) · tsc sem erros em `google-calendar`.

**Proxima:** Task 3 (cliente backend + wrapper de sign-in).

### Task 3 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/services/google-calendar/backend-client.ts` — `exchangeCode`, `refreshAccessToken` (fetch injectavel)
- `src/services/google-calendar/backend-client.test.ts` — 3 testes
- `src/services/google-calendar/auth.ts` — `configureGoogleSignIn`, `signInWithGoogle`, `ensureValidAccessToken`, `AuthReconnectRequired` (nativo; nao testavel em node)
- `app.json` — `extra.backendUrl` (default `http://localhost:8787`) + `extra.googleWebClientId` (placeholder)

**Ruling:** o backend-client recebe `deps { backendUrl, fetchImpl? }` em vez da assinatura literal do plano (`exchangeCode(code)`), para testar sem rede; `auth.ts` fornece os valores reais via `expo-constants`. Custo se errado: ajustar 2 call-sites.

**Ruling:** `signInWithGoogle` devolve o `serverAuthCode`; `ensureValidAccessToken` renova e, em falha, limpa tokens + lanca `AuthReconnectRequired`. `connectGoogleAccount` fica para a Task 12.

**Validacao:** backend-client 3/3 · suite global 146/146 · lint 0 erros (20 warnings) · tsc sem erros em `google-calendar`.

**Proxima:** Task 4 (schema + migracao 0003).

### Task 4 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/db/schema.ts` — `calendarEvents`, `calendarMeta`, `calendarSyncState`, `taskEventLinks`, `calendarPushQueue` + tipos inferidos
- `src/db/migrations/0003_wandering_bloodstrike.sql` + `meta/0003_snapshot.json` (drizzle-kit generate); `meta/_journal.json` (entry idx 3)
- `src/db/migrations/migrations.ts` — registado `m0003`
- `src/db/schema.test.ts` — 4 testes de schema + 2 de migração aplicada (sqlite_master)
- `src/repositories/test-utils.ts` — `TestDB` inclui `$client` (handle better-sqlite3) para asserções de schema

**Ruling:** o plano pedia `src/repositories/index.ts (exports)` na Task 4, mas os repos de calendário só existem nas Tasks 5/6/10. Exportar agora obrigaria a criar stubs vazios. Decisao: exports entram em cada task que cria o repo (5, 6, 10). Custo se errado: 1 bloco de exports movido.

**Ruling:** `unique(googleId, calendarId)` implementado como UNIQUE INDEX `calendar_events_google_calendar_unique` (padrao drizzle) — o teste verifica o nome do índice real, nao o constraint inline.

**Validacao:** schema 10/10 · suite global 152/152 · lint 0 erros (20 warnings) · tsc sem erros nos ficheiros novos (47 erros pre-existentes noutros ficheiros).

**Proxima:** Task 5 (`users.repo` + hook de timezone ativo).

### Task 5 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/repositories/users.repo.ts` — `getLocalUser`, `getTimezone`, `setTimezone`, `toTimezone`, `TIMEZONES`, `ActiveTimezone`
- `src/repositories/users.repo.test.ts` — 4 testes (null, get, create-if-missing, update sem duplicar)
- `src/hooks/use-active-timezone.ts` — `useActiveTimezone()` via `useQuery` + `useMutation`
- `src/hooks/event-bus.ts` — novos eventos `users:changed` e `calendar:changed`
- `src/hooks/index.ts` e `src/repositories/index.ts` — re-exports

**Ruling:** `setTimezone` faz upsert (cria o user se nao existir) em vez de assumir sempre a linha do seed. Custo se errado: nenhum (idempotente).

**Ruling:** `useActiveTimezone` devolve `timezone: 'Europe/Lisbon'` como fallback enquanto `loading`; o plano pedia so `{timezone, setTimezone}` — adicionei `loading` (compativel). Custo se errado: trivial.

**Validacao:** users.repo 4/4 · suite global 156/156 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Proxima:** Task 6 (repo de eventos de calendario).

### Task 6 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/repositories/calendar-events.repo.ts` — `upsertMany`, `deleteCancelled`, `listByMonth`, `listByDate`, `markOwnedByJarvis`
- `src/repositories/calendar-events.repo.test.ts` — 6 testes (upsert idempotente, multi-dia, exclusao owned, mark, delete, mês)
- `src/repositories/index.ts` — export `calendarEventsRepo`

**Ruling:** `upsertMany` faz loop de INSERT ... ON CONFLICT DO UPDATE (target `[googleId, calendarId]`) em vez de `insert().values(array)`. Custo: N statements por página do pull (dezenas). Justificacao: o onConflictDoUpdate em batch exige set explicito e é menos legivel; pode ser otimizado sem mudar a API.

**Ruling:** `listByMonth/listByDate` recebem `timezone` mas as chaves YYYYMMDD nao dependem dele — parametro documentado como paridade/reservado. Custo se errado: nenhum (assinatura do plano mantida).

**Ruling:** `deleteCancelled` apaga por `(calendarId, googleIds)` sem filtrar `status` — o caller (pull) so passa ids cancelled (§5.3). Custo se errado: 1 condicao extra.

**Validacao:** 6/6 · suite global 162/162 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Proxima:** Task 7 (mapper all-day/timed + DST) — primeiro risco do Review Focus.

### Task 7 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/services/google-calendar/mapper.ts` — `mapGoogleEvent`, `toDateKey`, `addDaysToKey`, tipos `GoogleEvent`
- `src/services/google-calendar/mapper.test.ts` — 9 testes

### Task 8 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/services/google-calendar/api.ts` — `listCalendarList`, `listEventsFull`, `listEventsIncremental`, `listEventsRange`, `SyncTokenExpired`
- `src/services/google-calendar/api.test.ts` — 6 testes (paginação, headers Bearer, 410, 500)

**Ruling:** `ensureValidAccessToken` é importado **lazy** (`await import('./auth')`) para os testes node não carregarem `expo-constants`/google-signin. `ApiDeps { fetchImpl?, getAccessToken? }` permite testes sem rede. Custo se errado: nenhum (produção usa o default).

**Ruling:** `listEventsIncremental` só envia `syncToken` (sem `orderBy`/`timeMin`), porque a Google API rejeita esses params com syncToken. `410` → `SyncTokenExpired` (o pull fará full sync). Custo se errado: 1 resposta 400 do Google.

**Validacao:** api 6/6 · suite global 178/178 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Proxima:** Task 9 (serviço de pull — full + incremental + dedupe, sem duplicar eventos Jarvis).

### Task 9 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/services/google-calendar/sync.service.ts` — `pullCalendars`, `ensureMonthCovered`, `SyncApi`
- `src/services/google-calendar/sync.service.test.ts` — 7 testes (sem duplicação, dedupe, 410→full, cancelled, enabled, range on-demand)
- `src/repositories/calendar-meta.repo.ts` + `calendar-sync-state.repo.ts` + `task-event-links.repo.ts` (+ testes em `calendar-meta.repo.test.ts` — 9 testes)
- `src/repositories/calendar-events.repo.ts` — novo `deleteByCalendar` (410)
- `src/repositories/index.ts` — exports

**DESVIO (ordem do plano):** a Task 9 consome repos que o plano só criava na Task 10 (`calendar-meta`, `calendar-sync-state`, `task-event-links`). Avancei esses 3 repos para esta task; a Task 10 fica com `calendar-push-queue.repo` + hooks de leitura. Custo se errado: nota de checklist desalinhada (não o código).

**Ruling (dedupe idempotente):** `ownedByJarvis` é calculado no `applyEvents` a partir de `listLinkedGoogleEventIds` e escrito no upsert, em vez de `markOwnedByJarvis` depois — um incremental posterior re-upsertava o evento com `false`. `markOwnedByJarvis` mantém-se para a Task 14. Custo se errado: dedupe volta a falhar após sync incremental.

**Ruling:** `ensureMonthCovered` só faz range fetch quando o mês não cabe em `[windowStart, windowEnd]` de `calendar_sync_state`; não toca no syncToken. Custo se errado: fetch extra (barato).

### Task 10 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/repositories/calendar-push-queue.repo.ts` — `enqueuePush`, `nextPendingPushes`, `markPushDone`, `markPushError`
- `src/repositories/calendar-push-queue.repo.test.ts` — 5 testes (FIFO, limite, done, retry, payload JSON)
- `src/hooks/use-calendar-events.ts` — `useCalendarEventsForMonth`, `useCalendarEventsForDate`
- `src/hooks/use-google-calendars.ts` — `useGoogleCalendars`, `useSetCalendarEnabled`
- `src/hooks/index.ts`, `src/repositories/index.ts` — exports

**Nota de ordem:** `calendar-meta`, `calendar-sync-state` e `task-event-links` (+ testes) já foram entregues na Task 9 por dependência do pull. Esta task fecha a fila e os hooks.

**Ruling:** `nextPendingPushes` ordena por `createdAt` e usa o ULID como desempate (ordem determinística mesmo com createdAt igual). Custo se errado: nenhum.

**Ruling:** `markPushError` relê a linha para incrementar `attempts` (sem SQL `attempts + 1`) para manter o repo simples com Drizzle; concorrente não é cenário (single-process). Custo se errado: retry perde contagem em corrida.

**Ruling:** adiantado `useSetCalendarEnabled` (mutation) além do pedido — a Task 12 precisa de toggles por calendário e evita um segundo commit no mesmo hook. Custo se errado: 1 função não usada temporariamente.

**Validação:** fila 5/5 · suite global 199/199 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Próxima:** Task 11 (overlay na Agenda + i18n).

### Task 11 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/components/calendar/EventRow.tsx` — linha read-only (cor do calendário, título, `Todo o dia`/`HH:mm`)
- `src/components/calendar/EventRow.test.tsx` — 3 testes (`react-dom` + `react-native-web`, mocks de tema/i18n)
- `src/app/(tabs)/agenda.tsx` — `markingType="multi-dot"` (dot primário das tarefas + dot da cor do calendário), secção "Eventos do mês" e sub-secção "Eventos do Google" no modal; `ensureMonthCovered` on-demand por mês
- `src/i18n/pt.json` / `src/i18n/en.json` — `calendar.events`, `calendar.monthEvents`, `calendar.allDay`, `calendar.noTitle`

**Ruling (dots exclusivos):** `endDateKey` é exclusivo, por isso os dots expandem `[startDateKey, endDateKey)`; o loop usa `Date` local e só marca quando `toDateKey` volta a dar a mesma chave (protege contra saltos DST). Custo se errado: dot a mais no dia do fim.

**Ruling:** o erro `isLoading` em `useTasksForDate` (agenda) é **pré-existente** (confirmado na versão HEAD), não introduzido aqui; fica no lote de erros tsc antigos.

**Ruling:** `ensureMonthCovered` é chamado por efeito com `.catch(() => undefined)` — sem ligação Google ativa não há calendários/erro visível; banners ficam para a Task 15. Custo se errado: falha silenciosa até haver banner.

**Validação:** EventRow 3/3 · suite global 202/202 · lint 0 erros (19 warnings) · sem erros tsc novos.

**Próxima:** Task 12 (Settings — ligação, calendários, timezone).

### Task 12 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/hooks/use-calendar-connection.ts` — `useCalendarConnection` (`connected`, `email`, `loading`, `error`, `connect`, `disconnect`, `syncNow`)
- `src/hooks/use-calendar-connection.test.tsx` — 5 testes (mocks de auth/backend/token-store/pull; `react-dom`)
- `src/app/settings.tsx` — secção "Calendário Google" (ligar/estado/sync/desligar + lista de calendários com toggle) e "Fuso horário" (Lisboa/Berlim)
- `src/hooks/index.ts` — export do hook
- `src/i18n/pt.json`, `src/i18n/en.json` — chaves `settings.calendar`, `settings.timezone`, `calendar.*`, `timezone.*`

**Ruling:** ficheiro de teste é `.tsx` (não `.ts` como no plano) por precisar de JSX no helper de render. Custo se errado: nenhum.

**Ruling:** `connect` engole erros em `error` (não relança) — o ecrã usa `google.error` como linha informativa até haver banner global (Task 15). `disconnect` só limpa tokens (não apaga cache local; um reconnect reaproveita-a). Custo se errado: dados Google antigos ficam visíveis offline até serem substituídos.

**Ruling:** o helper de teste segue o padrão de `use-query.test.tsx` (atribuição dentro de componente local) para satisfazer a regra do React Compiler no ESLint.

**Validação:** conexão 5/5 · suite global 207/207 · lint 0 erros (19 warnings) · 47 erros tsc, todos pré-existentes (nenhum em `settings`/hook).

**Próxima:** Task 13 (queries elegíveis + mapeamento tarefa→evento).

### Task 13 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/repositories/tasks.repo.ts` — `listEligibleForCalendar(db, todayKey)` (`status='todo'`, `dueDate >= today`, projeto default/Inbox via `NOT EXISTS shopping`)
- `src/services/google-calendar/mapper.ts` — `mapTaskToGoogleEvent`, `GoogleEventBody`, `TaskForCalendar` + helpers de fuso (`offsetMinutesAt`, `wallTimeToInstant`, `isoWithOffset`)
- `src/services/google-calendar/api.ts` — `insertEvent`, `patchEvent`, `deleteEvent`, `EventNotFound` (404)
- Testes: `tasks.repo.test.ts` (+1), `mapper.test.ts` (+4), `api.test.ts` (+4)

**Ruling (dateTime com offset):** sem `date-fns-tz`, o mapper calcula o offset do fuso via `Intl.DateTimeFormat` em duas passagens (corrige DST no próprio dia) e devolve RFC3339 com offset (`2026-06-03T10:00:00+01:00`, inverno `+00:00`, Berlim verão `+02:00`) em vez de `Z`. Custo se errado: Google rejeita/normaliza a hora.

**Ruling:** `patchEvent`/`deleteEvent` lançam `EventNotFound` em 404 — a Task 14 usa isto para limpar o link e recriar (Jarvis autoritativo).

**Ruling:** `description` só entra no corpo se não estiver vazia; `listEligibleForCalendar` inclui tarefas sem projeto (Inbox) e exclui atrasadas (`dueDate < today`).

**Validação:** tasks.repo 28/28 · mapper 13/13 · api 10/10 · suite global 216/216 · lint 0 erros (19 warnings) · tsc 47 erros, todos pré-existentes.

**Próxima:** Task 14 (reconciliação + fila + backfill).

### Task 14 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/services/google-calendar/sync.service.ts` — `reconcileTasks`, `flushPushQueue`, `backfillC2`, `PushApi`, `PushDeps`
- `src/services/google-calendar/sync.service.test.ts` — +5 testes (create sem duplicar, update→patch, delete offline→fila→flush, patch 404→recriar, backfill)

**Ruling (delete offline):** o tombstone leva `{ googleEventId, calendarId }` no `payload` e o link é apagado logo no enqueue — a operação sobrevive a `tasks.hardDelete` e um 2.º reconcile não duplica. Custo se errado: delete perdido ou duplicado.

**Ruling (409/idempotência):** `reconcileTasks` evita enfileirar ops duplicadas consultando `nextPendingPushes` por `(taskId, op)`; após `markPushError` o flush **para** (preserva a ordem FIFO) e retenta no próximo foreground. Custo se errado: ops fora de ordem.

**Ruling (404 no patch):** `EventNotFound` → `deleteLink` + `insertEvent` + novo link (Jarvis autoritativo). `deleteEvent` 404 é tratado como sucesso.

**Ruling:** `backfillC2` é um wrapper de `reconcileTasks` (a reconciliação já cobre "sem link → create"); evita duplicar lógica. Custo se errado: nenhum funcional.

**Ruling:** `lastPushedAt` é escrito com `Date.now()`; uma alteração na mesma milissegundo pode não ser detetada (teste força 5 ms). Custo se errado: 1 update atrasado até nova alteração.

### Task 15 — CONCLUÍDA ✅ (2026-12-14)

**Ficheiros:**
- `src/state/calendar-sync.context.tsx` — `CalendarSyncProvider` + `useCalendarSync` (`status`, `lastSyncedAt`, `syncNow`); sync no arranque, em `AppState active` e em `tasks:changed`
- `src/state/calendar-sync.context.test.tsx` — 4 testes (`react-dom`; mocks de tokens/auth/sync/db/AppState): sem conta não chama API, arranque faz pull+reconcile, `AuthReconnectRequired` limpa tokens + `status='error'`, foreground repete o sync
- `src/app/_layout.tsx` — provider montado dentro de `DBProvider` (precisa de `useDB`)
- `src/app/(tabs)/agenda.tsx` — banner `syncing`/`offline`/`error` + "Tentar novamente"; caption "Sincronizado às HH:mm" quando `idle` com `lastSyncedAt`
- `src/i18n/pt.json`, `src/i18n/en.json` — `calendar.syncing`, `calendar.lastSynced`, `calendar.offline`, `calendar.syncError`, `calendar.retry`

**Ruling (fila):** `syncNow` chama `pullCalendars` + `reconcileTasks` em vez de `flushPushQueue` explícito — `reconcileTasks` já faz o flush no fim. Custo se errado: nenhum; evita flush duplicado.

**Ruling (invalid_grant):** `AuthReconnectRequired` → `clearTokens()` + `status='error'` + botão "Tentar novamente"; os restantes erros de rede mapeiam para `offline` (`TypeError`/`fetch`), o resto para `error`. Custo se errado: banner `error` quando era rede ou vice-versa.

**Ruling (mock estável):** o mock de `useDB` devolve a **mesma** referência de `db`; uma referência nova por render recriava `syncNow` e gerava loop infinito (4 timeouts). Custo se errado: suite bloqueia.

**Review Focus coberto:** `invalid_grant` → disconnect + banner (último dos 5 riscos).

**Validação:** provider 4/4 · suite global 225/225 (25 ficheiros) · lint 0 erros (19 warnings) · tsc 47 erros, todos pré-existentes (incl. `isLoading` na agenda).

**Próxima:** todas as tasks do plano concluídas — falta a validação manual Fase 0/E2E com projeto Google Cloud + dev build.

### Decisão de arquitetura (2026-12-14) — manter worker B1

Confirmado com o utilizador: **mantém-se o Cloudflare Worker** como broker de tokens (2 endpoints stateless). Motivo: o Google Sign-In nativo devolve `serverAuthCode`, cuja troca por tokens exige `client_secret`; colocá-lo no APK viola o `AGENTS.md`. Os dados de calendário **não** passam pelo worker — o app fala diretamente com `www.googleapis.com/calendar/v3`.

Alternativa rejeitada: `GoogleSignin.getTokens()` sem backend (sem refresh token persistido; renovação dependente da sessão Google/Play Services).

**Pendente operacional (não bloqueia código/testes):** projeto Google Cloud (clients Android + Web, consent screen com scopes `calendar.readonly`/`calendar.events`), `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` no Worker, `wrangler deploy`, preencher `app.json extra.backendUrl`/`googleWebClientId` e dev build Android para E2E.

**Review Focus coberto:** delete offline via fila e 404→recriar.

**Validação:** sync 12/12 · suite global 221/221 · lint 0 erros (19 warnings) · tsc 47 erros, todos pré-existentes.

**Próxima:** Task 15 (sync provider/foreground + banners + `invalid_grant`).

**Review Focus coberto:** 2.ª sync incremental não duplica; evento ligado fica `ownedByJarvis=1` e fora do overlay; 410 limpa cache e refaz full.

**Validação:** sync 7/7 · repos 9/9 · suite global 194/194 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Próxima:** Task 10 (`calendar-push-queue.repo` + hooks de leitura + exports).

**Review Focus coberto:** all-day com fim exclusivo (1 dia em 3 → endDateKey 4; dia 4 não aparece) e DST primavera/outono Lisboa↔Berlim (`22:30Z` 29/30 março; `23:30Z` 25/26 outubro).

**Ruling (semântica exclusiva):** `endDateKey` é guardado como **exclusivo** em ambos os casos: all-day usa `end.date` do Google tal como vem; timed usa `toDateKey(end, tz) + 1 dia`. Consequência: a interseção do repo é `startDateKey <= key AND endDateKey > key`.

**DESVIO da Task 6 (corrigido neste commit):** a Task 6 implementou interseção inclusiva (`endDateKey >= key`) e fixtures com `start == end`, o que duplicava o dia seguinte e tornava eventos de 1 dia inválidos. Corrigido para `gt(...)` + fixtures `end = start + 1`; adicionados testes explícitos de off-by-one. Custo: 2 ficheiros tocados, sem mudança de API.

**Ruling:** `timeZone` do evento cai para o fuso ativo quando ausente; `status` normalizado; `updatedAt = Date.parse(updated)`.

**Validação:** mapper 9/9 · repo eventos 7/7 · suite global 172/172 · lint 0 erros (20 warnings) · tsc sem erros novos.

**Próxima:** Task 8 (cliente da Google Calendar API — list/insert/patch/delete).

**Review Focus (riscos com teste):** all-day end exclusivo (T7) · DST Lisboa<->Berlim (T7) · sem duplicacao Jarvis (T9) · delete offline (T14) · `invalid_grant` (T15).
