// src/repositories/task-event-links.repo.ts
// Task 9/10 (Google Calendar Sync §28): ligação tarefa Jarvis ↔ evento Google.
// Sem FK cascade: o link sobrevive à eliminação da tarefa (tombstone na fila).

import { eq, inArray } from 'drizzle-orm';
import type { JarvisDB } from '@/db/client';
import { taskEventLinks, type TaskEventLink } from '@/db/schema';

export type TaskEventLinkDTO = TaskEventLink;

export interface UpsertLinkInput {
  taskId: string;
  googleEventId: string;
  calendarId: string;
  etag?: string | null;
  syncState?: 'synced' | 'error';
  lastPushedAt?: number | null;
  lastError?: string | null;
}

export async function getLink(db: JarvisDB, taskId: string): Promise<TaskEventLinkDTO | null> {
  const rows = await db.select().from(taskEventLinks).where(eq(taskEventLinks.taskId, taskId));
  return rows[0] ?? null;
}

export async function listLinks(db: JarvisDB): Promise<TaskEventLinkDTO[]> {
  return db.select().from(taskEventLinks);
}

export async function upsertLink(db: JarvisDB, input: UpsertLinkInput): Promise<void> {
  const values = {
    taskId: input.taskId,
    googleEventId: input.googleEventId,
    calendarId: input.calendarId,
    etag: input.etag ?? null,
    syncState: input.syncState ?? 'synced',
    lastPushedAt: input.lastPushedAt ?? null,
    lastError: input.lastError ?? null,
  };

  await db
    .insert(taskEventLinks)
    .values(values)
    .onConflictDoUpdate({ target: taskEventLinks.taskId, set: values });
}

export async function deleteLink(db: JarvisDB, taskId: string): Promise<void> {
  await db.delete(taskEventLinks).where(eq(taskEventLinks.taskId, taskId));
}

// Dedupe do pull: dos ids vindos do Google, quais já têm link (evento do Jarvis).
export async function listLinkedGoogleEventIds(
  db: JarvisDB,
  googleEventIds: string[],
): Promise<string[]> {
  if (googleEventIds.length === 0) return [];
  const rows = await db
    .select({ googleEventId: taskEventLinks.googleEventId })
    .from(taskEventLinks)
    .where(inArray(taskEventLinks.googleEventId, googleEventIds));
  return rows.map((r) => r.googleEventId);
}
