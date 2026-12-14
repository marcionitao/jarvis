// src/repositories/tasks.repo.ts
// Repositório de tarefas. CRUD + queries comuns (Hoje, Por projeto, Por data).
// Toda mutation enfileira evento na outbox (sync-ready).

import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, like, or, sql } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { JarvisDB } from '@/db/client';
import { tasks, taskLabels, labels, projects, type Task, type NewTask } from '@/db/schema';
import { enqueueOutbox } from './outbox.repo';

export type TaskDTO = Task;

export interface TaskWithProject extends TaskDTO {
  projectName: string | null;
  projectColor: string | null;
  projectIcon: string | null;
}

export function toDateKey(date: Date): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function fromDateKey(key: number): Date {
  const y = Math.floor(key / 10000);
  const m = Math.floor((key % 10000) / 100) - 1;
  const d = key % 100;
  return new Date(y, m, d);
}

function startOfDayKey(date: Date): number {
  return toDateKey(date);
}

function endOfDayKey(date: Date): number {
  return toDateKey(date);
}

// Exclui tarefas de projectos do tipo 'shopping' (têm ecrã próprio).
const notShoppingProject = sql`NOT EXISTS (
  SELECT 1 FROM ${projects}
  WHERE ${projects.id} = ${tasks.projectId} AND ${projects.type} = 'shopping'
)`;

export interface SearchFilters {
  query?: string | null;
  projectId?: string | null;
  priority?: number | null;
  labelId?: string | null;
  dueDateFrom?: number | null;
  dueDateTo?: number | null;
  status?: 'todo' | 'done' | 'all';
}

export async function getById(db: JarvisDB, id: string): Promise<TaskDTO | null> {
  const rows = await db.select().from(tasks).where(eq(tasks.id, id));
  return rows[0] ?? null;
}

// Task 13 (Google Calendar Sync §28): tarefas a espelhar no Google Calendar.
// Elegível (C2): dueDate >= hoje, status 'todo', projeto default/Inbox (sem shopping).
export async function listEligibleForCalendar(
  db: JarvisDB,
  todayKey: number
): Promise<TaskDTO[]> {
  return db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.status, 'todo'),
        isNotNull(tasks.dueDate),
        gte(tasks.dueDate, todayKey),
        notShoppingProject
      )
    )
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
}

export async function listByProject(
  db: JarvisDB,
  projectId: string | null
): Promise<TaskWithProject[]> {
  if (projectId === null) {
    const result = await db
      .select({
        ...tasks,
        projectName: projects.name,
        projectColor: projects.color,
        projectIcon: projects.icon,
      })
      .from(tasks)
      .leftJoin(projects, eq(tasks.projectId, projects.id))
      .where(isNull(tasks.projectId))
      .orderBy(asc(tasks.order));
    return result;
  }
  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(eq(tasks.projectId, projectId))
    .orderBy(asc(tasks.order));
  return result;
}

export async function listToday(
  db: JarvisDB,
  today: Date = new Date(),
  includeCompleted: boolean = false
): Promise<TaskWithProject[]> {
  const dayKey = startOfDayKey(today);
  const statusFilter = includeCompleted
    ? or(eq(tasks.status, 'todo'), eq(tasks.status, 'done'))
    : eq(tasks.status, 'todo');
  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(statusFilter, or(eq(tasks.dueDate, dayKey), lte(tasks.dueDate, dayKey)), notShoppingProject))
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
  return result;
}

// Tarefas até `days` dias à frente (inclusive), incluindo atrasadas.
// days = 0 devolve o mesmo conjunto que listToday.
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
  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(statusFilter, lte(tasks.dueDate, toKey), notShoppingProject))
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
  return result;
}

export async function listUpcoming(
  db: JarvisDB,
  from: Date = new Date(),
  days: number = 7
): Promise<TaskWithProject[]> {
  const fromKey = startOfDayKey(from);
  const toKey = endOfDayKey(new Date(from.getTime() + days * 86400000));
  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(
      and(
        eq(tasks.status, 'todo'),
        gte(tasks.dueDate, fromKey),
        lte(tasks.dueDate, toKey),
        notShoppingProject
      )
    )
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
  return result;
}

export async function listByDate(
  db: JarvisDB,
  date: Date
): Promise<TaskWithProject[]> {
  const dayKey = toDateKey(date);
  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(
      and(
        eq(tasks.status, 'todo'),
        eq(tasks.dueDate, dayKey),
        notShoppingProject
      )
    )
    .orderBy(asc(tasks.order));
  return result;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  projectId?: string | null;
  parentId?: string | null;
  priority?: number;
  dueDate?: number | null;
  dueTime?: number | null;
  recurrenceRule?: string | null;
  order?: number;
}

export async function create(db: JarvisDB, input: CreateTaskInput): Promise<TaskDTO> {
  const now = Date.now();
  const id = ulid();
  const newTask: NewTask = {
    id,
    title: input.title,
    description: input.description ?? null,
    projectId: input.projectId ?? null,
    parentId: input.parentId ?? null,
    priority: input.priority ?? 0,
    status: 'todo',
    dueDate: input.dueDate ?? null,
    dueTime: input.dueTime ?? null,
    recurrenceRule: input.recurrenceRule ?? null,
    order: input.order ?? now,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    clientUpdatedAt: now,
    syncStatus: 'local',
  };
  await db.insert(tasks).values(newTask);
  await enqueueOutbox(db, { entity: 'task', entityId: id, op: 'create', payload: newTask });
  const created = await getById(db, id);
  if (!created) throw new Error('Failed to create task');
  return created;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  projectId?: string | null;
  parentId?: string | null;
  priority?: number;
  status?: 'todo' | 'done';
  dueDate?: number | null;
  dueTime?: number | null;
  recurrenceRule?: string | null;
  order?: number;
}

export async function update(
  db: JarvisDB,
  id: string,
  input: UpdateTaskInput
): Promise<TaskDTO | null> {
  const existing = await getById(db, id);
  if (!existing) return null;
  const now = Date.now();
  const completedAt =
    input.status === 'done' && !existing.completedAt
      ? now
      : input.status === 'todo'
        ? null
        : existing.completedAt;
  const patch = {
    ...input,
    completedAt,
    updatedAt: now,
    clientUpdatedAt: now,
    syncStatus: 'pending' as const,
  };
  await db.update(tasks).set(patch).where(eq(tasks.id, id));
  const updated = { ...existing, ...patch };
  await enqueueOutbox(db, { entity: 'task', entityId: id, op: 'update', payload: updated });
  return updated;
}

export async function toggleComplete(
  db: JarvisDB,
  id: string,
  done: boolean
): Promise<TaskDTO | null> {
  return update(db, id, { status: done ? 'done' : 'todo' });
}

export async function hardDelete(db: JarvisDB, id: string): Promise<boolean> {
  const existing = await getById(db, id);
  if (!existing) return false;
  await db.delete(tasks).where(eq(tasks.id, id));
  await enqueueOutbox(db, { entity: 'task', entityId: id, op: 'delete', payload: { id } });
  return true;
}

export async function searchWithFilters(
  db: JarvisDB,
  filters: SearchFilters
): Promise<TaskDTO[]> {
  const conditions = [];

  if (filters.query) {
    const pattern = `%${filters.query.toLowerCase()}%`;
    const queryConditions = [
      like(sql`lower(${tasks.title})`, pattern),
      like(sql`lower(${tasks.description})`, pattern),
    ];

    // Pesquisar labels cujo nome contém a query (funciona para "@saude" ou apenas "saude")
    const labelNamePattern = filters.query.startsWith('@')
      ? filters.query.slice(1).toLowerCase()
      : filters.query.toLowerCase();

    const matchingLabels = await db
      .select()
      .from(labels)
      .where(like(sql`lower(${labels.name})`, `%${labelNamePattern}%`));

    if (matchingLabels.length > 0) {
      const labelTaskRows = await db
        .select({ taskId: taskLabels.taskId })
        .from(taskLabels)
        .where(inArray(taskLabels.labelId, matchingLabels.map((l) => l.id)));

      if (labelTaskRows.length > 0) {
        queryConditions.push(inArray(tasks.id, labelTaskRows.map((r) => r.taskId)));
      }
    }

    conditions.push(or(...queryConditions));
  }

  if (filters.projectId !== undefined) {
    conditions.push(
      filters.projectId === null
        ? isNull(tasks.projectId)
        : eq(tasks.projectId, filters.projectId)
    );
  }

  if (filters.priority !== undefined && filters.priority > 0) {
    conditions.push(eq(tasks.priority, filters.priority));
  }

  if (filters.labelId !== undefined && filters.labelId !== null) {
    const labelTasks = await db
      .select({ taskId: taskLabels.taskId })
      .from(taskLabels)
      .where(eq(taskLabels.labelId, filters.labelId));
    if (labelTasks.length > 0) {
      const taskIds = labelTasks.map(lt => lt.taskId);
      conditions.push(inArray(tasks.id, taskIds));
    } else {
      conditions.push(eq(tasks.id, '__none__'));
    }
  }

  if (filters.status === 'todo') {
    conditions.push(eq(tasks.status, 'todo'));
  } else if (filters.status === 'done') {
    conditions.push(eq(tasks.status, 'done'));
  }

  if (filters.dueDateFrom) {
    conditions.push(gte(tasks.dueDate, filters.dueDateFrom));
  }

  if (filters.dueDateTo) {
    conditions.push(lte(tasks.dueDate, filters.dueDateTo));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  // Excluir tarefas de listas de compras (project.type = 'shopping')
  const shoppingExclude = sql`NOT EXISTS (
    SELECT 1 FROM ${projects} WHERE ${projects.id} = ${tasks.projectId} AND ${projects.type} = 'shopping'
  )`;
  const finalWhere = where ? and(where, shoppingExclude) : shoppingExclude;
  return db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(finalWhere)
    .orderBy(desc(tasks.clientUpdatedAt))
    .limit(100);
}

export async function listByLabel(
  db: JarvisDB,
  labelId: string,
  includeCompleted: boolean = false
): Promise<TaskWithProject[]> {
  const labelTasks = await db
    .select({ taskId: taskLabels.taskId })
    .from(taskLabels)
    .where(eq(taskLabels.labelId, labelId));

  if (labelTasks.length === 0) return [];

  const taskIds = labelTasks.map(lt => lt.taskId);

  const conditions = [inArray(tasks.id, taskIds)];
  if (!includeCompleted) {
    conditions.push(eq(tasks.status, 'todo'));
  }

  const result = await db
    .select({
      ...tasks,
      projectName: projects.name,
      projectColor: projects.color,
      projectIcon: projects.icon,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(...conditions))
    .orderBy(asc(tasks.dueDate), asc(tasks.order));
  return result;
}

export interface ShoppingSection {
  label: LabelDTO | null;
  tasks: TaskDTO[];
}

export async function listByProjectGroupedBySection(
  db: JarvisDB,
  projectId: string
): Promise<ShoppingSection[]> {
  const projectTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.projectId, projectId))
    .orderBy(asc(tasks.order));

  const sectionsMap = new Map<string, { label: LabelDTO | null; tasks: TaskDTO[] }>();

  for (const task of projectTasks) {
    const taskLabelRows = await db
      .select({ id: labels.id, name: labels.name, color: labels.color, createdAt: labels.createdAt })
      .from(taskLabels)
      .innerJoin(labels, eq(taskLabels.labelId, labels.id))
      .where(eq(taskLabels.taskId, task.id));

    const sectionKey = taskLabelRows.length > 0 ? taskLabelRows[0].name : '__no_label__';
    const label = taskLabelRows.length > 0 ? taskLabelRows[0] : null;

    if (!sectionsMap.has(sectionKey)) {
      sectionsMap.set(sectionKey, { label, tasks: [] });
    }

    sectionsMap.get(sectionKey)!.tasks.push(task);
  }

  for (const section of sectionsMap.values()) {
    section.tasks.sort((a, b) => {
      if (a.status === 'todo' && b.status !== 'todo') return -1;
      if (a.status !== 'todo' && b.status === 'todo') return 1;
      return a.order - b.order;
    });
  }

  const result = Array.from(sectionsMap.values());
  result.sort((a, b) => {
    if (a.label === null) return 1;
    if (b.label === null) return -1;
    return a.label.name.localeCompare(b.label.name);
  });

  return result;
}
