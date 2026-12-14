# Design — Ecrã inicial com intervalos (Hoje / Semana / 15 dias)

> Data: 2026-12-05 · Estado: aprovado e implementado (branch `feature/tasks-range`)

## Intenção

O ecrã inicial mostra hoje apenas tarefas com `dueDate <= hoje` (atrasadas + hoje). Queremos
poder planear a curto prazo sem sair da lista: ver as tarefas dos próximos 7 e 15 dias.

**Porquê:** reduzir a alternância entre o ecrã de tarefas e a Agenda para planeamento próximo.

## Objectivos

- Selector **Hoje · Semana · 15 dias** no ecrã inicial.
- "Hoje" mantém o comportamento actual (atrasadas + hoje).
- "Semana" = até hoje+6; "15 dias" = até hoje+14. Ambos **incluem atrasadas**, ordenadas primeiro.
- O toggle "mostrar concluídas" aplica-se aos três intervalos.
- Excluir tarefas de **listas de compras** destas listas (e da Agenda) — fecha o pendente §27.
- Persistir o intervalo escolhido entre sessões.
- Renomear a tab **"Hoje" → "Tarefas"** (`Tasks`), ícone `list-outline`.

## Não-objectivos

- Alterar a Agenda (continua a ser a vista de calendário + mês).
- Introduzir a opção "Mês" na lista (sobrepor-se-ia à Agenda).
- Agrupar por dia (fase 2, se necessário). O `TaskRow` já mostra a data.
- Alterar o parser, o Quick Add ou o modelo de dados.
- Sincronização/backend.

## Anti-objectivos

- Esconder tarefas atrasadas em algum intervalo.
- Duplicar dois sítios com a mesma lista de tarefas do mês.
- Tabs novas (a tab bar já tem 5 posições).

## Abordagens consideradas

- **A — Selector na mesma tab, renomeada (escolhida).** Sem tabs novas; a Agenda fica como
  vista de calendário.
- **B — Tab nova "Próximas".** 6 tabs no telemóvel, mais navegação. Rejeitada.
- **C — Timeline única sem selector.** Dilui o foco de "hoje" e alonga a lista. Rejeitada.

## Desenho

### UI (`src/app/(tabs)/index.tsx`)

- Header mantém: etiquetas (esquerda), título, olho (concluídas) + definições (direita).
- Título = `t('tab.tasks')` ("Tarefas") — **fixo** (opção A aprovada).
- Abaixo do header: 3 botões segmentados — **Hoje · Semana · 15 dias** — com o estilo
  `border-primary bg-primary/10` quando seleccionados (igual aos chips de data do Quick Add).

```
┌──────────────────────────────────────────┐
│  🏷️              Tarefas           👁  ⚙  │
│     [ Hoje ]   [ Semana ]   [ 15 dias ]  │  ← activo realçado
│  ○ Comprar leite                 Hoje    │
│  ○ Pagar contas                  Amanhã   │
└──────────────────────────────────────────┘
      [Tarefas]  [Agenda]  [+]  ...
```

- Lista plana ordenada por `dueDate asc, order asc` (atrasadas primeiro).
- Estado vazio específico por intervalo.

### Estado (`src/state/ui-prefs.context.tsx`)

- `TaskRange = 'today' | 'week' | 'fifteen'`.
- `taskRange` em `UIPrefs` (default `'today'`), com `setTaskRange`, persistido em AsyncStorage
  (mesmo mecanismo do `showCompleted`).

### Dados (`src/repositories/tasks.repo.ts`)

- Nova query `listNextDays(db, today = new Date(), days = 7, includeCompleted = false)`:
  - `status = todo` (ou `todo|done` se `includeCompleted`);
  - **sem limite inferior** (`dueDate` passada incluída) e `dueDate <= today + days`;
  - order `dueDate asc, order asc`.
  - `days = 0` é equivalente ao `listToday` actual.
- Filtro de compras partilhado:
  `NOT EXISTS (SELECT 1 FROM projects WHERE projects.id = tasks.project_id AND projects.type = 'shopping')`
  aplicado a `listToday`, `listNextDays`, `listByDate` e `listUpcoming`.

### Hooks (`src/hooks/use-tasks.ts`)

- `useTaskRangeTasks(range: TaskRange)`:
  - `days = today ? 0 : week ? 6 : 14`;
  - lê `showCompleted` de `useUIPrefs`;
  - `useQuery(fetcher, ['tasks:changed'], `${range}:${showCompleted}`)`.
- `useTodayTasks` mantém-se exportado (compatibilidade); o ecrã usa o novo hook.

### i18n (`pt.json` / `en.json`)

- `tab.tasks` = "Tarefas" / "Tasks" (substitui `tab.today`).
- `range.today` = "Hoje" / "Today".
- `range.week` = "Semana" / "Week".
- `range.fifteen` = "15 dias" / "15 days".
- `range.empty.today|week|fifteen` = mensagens de estado vazio.

### Testes (`src/repositories/tasks.repo.test.ts`)

- `listNextDays`: inclui atrasadas + hoje + dentro do intervalo; exclui além do intervalo;
  respeita `includeCompleted`; exclui projectos `shopping`.
- `listToday` e `listByDate`: excluem `shopping` (regressão §27).

## Decisões deixadas ao executor

- Label exacto da terceira opção: "15 dias" (mais claro que "Quinzenal").
- Sem agrupamento por dia nesta fase.
- Sem alterações ao ícone/ordem das restantes tabs.

## Riscos

- O filtro de compras altera o que a Agenda mostra no mês/dia (pretendido, §27).
- `listNextDays` com `days=0` deve reproduzir exactamente o `listToday` (coberto por teste).
