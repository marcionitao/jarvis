// src/repositories/calendar-push-queue.repo.ts
// Task 10 (Google Calendar Sync §28): fila persistente de operações para o
// Google. Não tem FK para tasks — um `delete` (tombstone) tem de sobreviver
// à eliminação da tarefa quando se está offline.

import { asc, eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { JarvisDB } from '@/db/client';
import { calendarPushQueue, type CalendarPushQueueEntry } from '@/db/schema';

export type CalendarPushQueueDTO = CalendarPushQueueEntry;

export type PushOp = 'create' | 'update' | 'delete';

export interface EnqueuePushInput {
  taskId: string;
  op: PushOp;
  payload?: unknown;
  createdAt?: number;
}

export async function enqueuePush(
  db: JarvisDB,
  input: EnqueuePushInput,
): Promise<CalendarPushQueueDTO> {
  const id = ulid();
  await db.insert(calendarPushQueue).values({
    id,
    taskId: input.taskId,
    op: input.op,
    payload: input.payload ?? null,
    createdAt: input.createdAt ?? Date.now(),
    attempts: 0,
    lastError: null,
  });

  const rows = await db
    .select()
    .from(calendarPushQueue)
    .where(eq(calendarPushQueue.id, id));
  const created = rows[0];
  if (!created) throw new Error('Falha ao enfileirar operação de calendário');
  return created;
}

export async function nextPendingPushes(
  db: JarvisDB,
  limit: number = 10,
): Promise<CalendarPushQueueDTO[]> {
  return db
    .select()
    .from(calendarPushQueue)
    .orderBy(asc(calendarPushQueue.createdAt), asc(calendarPushQueue.id))
    .limit(limit);
}

export async function markPushDone(db: JarvisDB, id: string): Promise<void> {
  await db.delete(calendarPushQueue).where(eq(calendarPushQueue.id, id));
}

export async function markPushError(
  db: JarvisDB,
  id: string,
  message: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(calendarPushQueue)
    .where(eq(calendarPushQueue.id, id));
  const entry = rows[0];
  if (!entry) return;

  await db
    .update(calendarPushQueue)
    .set({ attempts: entry.attempts + 1, lastError: message })
    .where(eq(calendarPushQueue.id, id));
}
