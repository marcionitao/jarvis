# Ecrã Tarefas com intervalos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir ver as tarefas de hoje, da semana (7 dias) e dos próximos 15 dias no ecrã inicial, sem abrir a Agenda.

**Architecture:** Uma query de repositório (`listNextDays`) devolve tarefas até N dias à frente, incluindo atrasadas, com filtro opcional de concluídas e exclusão de listas de compras. Um hook lê o intervalo persistido em `UIPrefs` e um controlo segmentado no ecrã troca a lista.

**Tech Stack:** React Native + Expo, Drizzle/SQLite, expo-router, NativeWind, vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-tasks-range-design.md`

## Global Constraints

- TypeScript strict; interfaces para objectos.
- i18n obrigatório pt-PT + en-US.
- `dueDate` é inteiro `YYYYMMDD` (ver `toDateKey`).
- Excluir tarefas de projectos `type = 'shopping'` das listas Hoje/Agenda.
- Tarefas com `projectId = null` **não** são excluídas.
- Sem novas dependências; sem alterações ao schema/migrações.
- `npm run lint` 0 erros e `npm test` verde antes de cada commit.
- A Agenda (calendário) e o Quick Add não mudam.

## Review Focus

- Tarefa exactamente no limite (`hoje+6` / `hoje+14`) tem de aparecer.
- Tarefa sem projecto (`projectId = null`) tem de aparecer (NOT EXISTS é verdadeiro).
- Tarefa de lista de compras não pode aparecer em Hoje/Semana/15 dias nem na Agenda.
- Atrasadas aparecem em primeiro lugar nos três intervalos.
- O toggle de concluídas aplica-se aos três intervalos.

---

### Task 1: Query `listNextDays` + exclusão de compras

**Files:**
- Modify: `src/repositories/tasks.repo.ts` (adicionar `listNextDays`; aplicar filtro de compras a `listToday`, `listByDate`, `listUpcoming`)
- Test: `src/repositories/tasks.repo.test.ts`

**Interfaces:**
- Produces: `listNextDays(db: JarvisDB, today?: Date, days?: number, includeCompleted?: boolean): Promise<TaskWithProject[]>` — devolve `dueDate <= today+days` (sem limite inferior), ordenado por `dueDate asc, order asc`. `days = 0` é equivalente ao `listToday`.

- [ ] **Step 1: Escrever os testes que falham**

Adicionar a `tasks.repo.test.ts` (importar `* as projectsRepo from './projects.repo'`):

```ts
it('listNextDays: inclui atrasadas, hoje e o limite; exclui além', async () => {
  ({ db, close } = createTestDB());
  const today = new Date();
  const yesterday = tasksRepo.toDateKey(addDays(today, -1));
  const todayKey = tasksRepo.toDateKey(today);
  const in6 = tasksRepo.toDateKey(addDays(today, 6));
  const in7 = tasksRepo.toDateKey(addDays(today, 7));
  await tasksRepo.create(db, { title: 'Atrasada', dueDate: yesterday });
  await tasksRepo.create(db, { title: 'Hoje', dueDate: todayKey });
  await tasksRepo.create(db, { title: 'Limite', dueDate: in6 });
  await tasksRepo.create(db, { title: 'Fora', dueDate: in7 });
  const list = await tasksRepo.listNextDays(db, today, 6);
  expect(list.map((t) => t.title)).toEqual(['Atrasada', 'Hoje', 'Limite']);
});

it('listNextDays: respeita includeCompleted', async () => {
  ({ db, close } = createTestDB());
  const today = new Date();
  const todayKey = tasksRepo.toDateKey(today);
  await tasksRepo.create(db, { title: 'Aberta', dueDate: todayKey });
  const feita = await tasksRepo.create(db, { title: 'Feita', dueDate: todayKey });
  await tasksRepo.toggleComplete(db, feita.id, true);
  const open = await tasksRepo.listNextDays(db, today, 6, false);
  expect(open.map((t) => t.title)).toEqual(['Aberta']);
  const all = await tasksRepo.listNextDays(db, today, 6, true);
  expect(all.map((t) => t.title).sort()).toEqual(['Aberta', 'Feita']);
});

it('listNextDays/listToday/listByDate: excluem compras e mantêm sem projeto', async () => {
  ({ db, close } = createTestDB());
  const today = new Date();
  const todayKey = tasksRepo.toDateKey(today);
  const shopping = await projectsRepo.create(db, {
    name: 'Mercado', color: '#000000', icon: 'cart-outline', type: 'shopping',
  });
  const normal = await projectsRepo.create(db, {
    name: 'Casa', color: '#000000', icon: 'home-outline',
  });
  await tasksRepo.create(db, { title: 'Comprar leite', projectId: shopping.id, dueDate: todayKey });
  await tasksRepo.create(db, { title: 'Sem projeto', dueDate: todayKey });
  await tasksRepo.create(db, { title: 'Casa', projectId: normal.id, dueDate: todayKey });

  const next = await tasksRepo.listNextDays(db, today, 6);
  expect(next.map((t) => t.title).sort()).toEqual(['Casa', 'Sem projeto']);
  const todayList = await tasksRepo.listToday(db, today);
  expect(todayList.map((t) => t.title).sort()).toEqual(['Casa', 'Sem projeto']);
  const byDate = await tasksRepo.listByDate(db, today);
  expect(byDate.map((t) => t.title).sort()).toEqual(['Casa', 'Sem projeto']);
});
```

- [ ] **Step 2: Correr e ver falhar**

Run: `npm test -- src/repositories/tasks.repo.test.ts`
Expected: FAIL — `tasksRepo.listNextDays is not a function` (e as asserções de exclusão de compras falham).

- [ ] **Step 3: Implementar**

Em `src/repositories/tasks.repo.ts`, antes de `listToday`:

```ts
const notShoppingProject = sql`NOT EXISTS (
  SELECT 1 FROM ${projects}
  WHERE ${projects.id} = ${tasks.projectId} AND ${projects.type} = 'shopping'
)`;
```

`listToday`: `where(and(statusFilter, or(eq(tasks.dueDate, dayKey), lte(tasks.dueDate, dayKey)), notShoppingProject))`.

`listNextDays` (logo após `listToday`):

```ts
export async function listNextDays(
  db: JarvisDB,
  today: Date = new Date(),
  days: number = 7,
  includeCompleted: boolean = false
): Promise<TaskWithProject[]> {
  const toKey = endOfDayKey(new Date(today.getTime() + days * 86400000));
  const statusFilter = includeCompleted
    ? or(eq(tasks.status, 'todo'), eq(tasks.status, 'done'))
    : eq(tasks.status, 'todo');
  return db
    .select({ ...tasks, projectName: projects.name, projectColor: projects.color, projectIcon: projects.icon })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(statusFilter, lte(tasks.dueDate, toKey), notShoppingProject))
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
}
```

Aplicar `notShoppingProject` também em `listByDate` e `listUpcoming` (adicionar ao `and(...)` do `where`).

- [ ] **Step 4: Correr e ver passar**

Run: `npm test -- src/repositories/tasks.repo.test.ts`
Expected: PASS (todos os testes, incluindo os existentes).

- [ ] **Step 5: Commit**

```bash
git add src/repositories/tasks.repo.ts src/repositories/tasks.repo.test.ts
git commit -m "feat(tasks): add listNextDays query and exclude shopping lists"
```

---

### Task 2: Preferência de intervalo + hook

**Files:**
- Modify: `src/state/ui-prefs.context.tsx`
- Modify: `src/hooks/use-tasks.ts`
- Modify: `src/hooks/index.ts`

**Interfaces:**
- Produces: `export type TaskRange = 'today' | 'week' | 'fifteen';`
- Produces: `useTaskRangeTasks(range: TaskRange): QueryState<TaskWithProject[]>` (mapeia `today → 0`, `week → 6`, `fifteen → 14` dias).

- [ ] **Step 1: Adicionar `TaskRange` e `taskRange` a `UIPrefs`**

`ui-prefs.context.tsx`: `export type TaskRange = 'today' | 'week' | 'fifteen';`, `taskRange: TaskRange` em `UIPrefs` (default `'today'`), `setTaskRange` no contexto com `persist({ ...prefs, taskRange: value })`.

- [ ] **Step 2: Adicionar o hook**

`use-tasks.ts` (já importa `useUIPrefs`):

```ts
export function useTaskRangeTasks(range: TaskRange): QueryState<TaskWithProject[]> {
  const { showCompleted } = useUIPrefs();
  const days = range === 'today' ? 0 : range === 'week' ? 6 : 14;
  const fetcher = useCallback(
    (db: Parameters<typeof tasksRepo.listNextDays>[0]) =>
      tasksRepo.listNextDays(db, new Date(), days, showCompleted),
    [days, showCompleted]
  );
  return useQuery<TaskWithProject[]>(fetcher, ['tasks:changed'], `${range}:${showCompleted}`);
}
```

- [ ] **Step 3: Exportar em `src/hooks/index.ts`**

`export { useTodayTasks, useUpcomingTasks, useProjectTasks, useTask, useTaskRangeTasks } from './use-tasks';`

- [ ] **Step 4: Verificar tipos e lint**

Run: `npx tsc --noEmit` (sem erros novos) e `npm run lint` (0 erros).

- [ ] **Step 5: Commit**

```bash
git add src/state/ui-prefs.context.tsx src/hooks/use-tasks.ts src/hooks/index.ts
git commit -m "feat(ui): add task range preference and hook"
```

---

### Task 3: Ecrã Tarefas + tab + i18n

**Files:**
- Modify: `src/app/(tabs)/index.tsx`
- Modify: `src/app/(tabs)/_layout.tsx`
- Modify: `src/i18n/pt.json`, `src/i18n/en.json`

**Interfaces:**
- Consumes: `useTaskRangeTasks`, `TaskRange`, `setTaskRange`.

- [ ] **Step 1: i18n**

- Remover `tab.today`; adicionar `tab.tasks` ("Tarefas" / "Tasks").
- `range.today` ("Hoje"/"Today"), `range.week` ("Semana"/"Week"), `range.fifteen` ("15 dias"/"15 days").
- `range.empty.today` ("Sem tarefas para hoje"), `range.empty.week` ("Sem tarefas esta semana"), `range.empty.fifteen` ("Sem tarefas nos próximos 15 dias") + equivalentes en.

- [ ] **Step 2: Tab bar (`_layout.tsx`)**

`title: t('tab.tasks')`, `tabBarIcon: ({ color, size }) => <Icon name="list-outline" size={size} color={color} />`.

- [ ] **Step 3: Ecrã (`index.tsx`)**

- `const { showCompleted, toggleShowCompleted, taskRange, setTaskRange } = useUIPrefs();`
- `const { data, loading, error, refresh } = useTaskRangeTasks(taskRange);`
- Título do header: `t('tab.tasks')`.
- Abaixo do header, segmentado com 3 `Pressable` (`flex-1`, `rounded-lg border`, activo `border-primary bg-primary/10` + `text-primary`), com `accessibilityRole="button"` e `accessibilityState={{ selected }}`.
- Empty state: título `t(\`range.empty.${taskRange}\`)`.
- Adicionar `import { cn } from '@/lib/cn';`.

- [ ] **Step 4: Verificar**

Run: `npm run lint` (0 erros), `npm test` (todos verdes), `npx tsc --noEmit` (sem erros novos).

- [ ] **Step 5: Commit**

```bash
git add "src/app/(tabs)/index.tsx" "src/app/(tabs)/_layout.tsx" src/i18n/pt.json src/i18n/en.json
git commit -m "feat(tasks): add today/week/15-days range selector to home"
```

---

### Task 4: Documentação e fecho

**Files:**
- Modify: `session-state.md` (secção 33)
- Modify: `docs/superpowers/specs/2026-12-05-tasks-range-design.md` (estado → aprovado/implementado)

- [ ] **Step 1: Registar no `session-state.md`**

Secção 33: causa/objectivo, ficheiros alterados, decisões (tab "Tarefas", intervalos, atrasadas incluídas, compras excluídas, sem mês), validação.

- [ ] **Step 2: Validação final**

Run: `npm run lint` e `npm test`. Registar resultados na secção.

- [ ] **Step 3: Commit**

```bash
git add session-state.md docs/superpowers/specs/2026-12-05-tasks-range-design.md
git commit -m "docs: record tasks range view"
```
