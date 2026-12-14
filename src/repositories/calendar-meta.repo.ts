// src/repositories/calendar-meta.repo.ts
// Task 9/10 (Google Calendar Sync §28): lista de calendários Google (meta),
// guardada offline para as Definições e para o pull saber o que sincronizar.

import { asc, eq } from 'drizzle-orm';
import type { JarvisDB } from '@/db/client';
import { calendarMeta, type CalendarMeta } from '@/db/schema';

export type CalendarMetaDTO = CalendarMeta;

export interface CalendarMetaInput {
  calendarId: string;
  summary?: string | null;
  color?: string | null;
  primary?: boolean;
  timeZone?: string | null;
  accessRole?: string | null;
  enabled?: boolean;
  special?: 'holidays' | 'birthdays' | null;
}

export async function upsertMeta(db: JarvisDB, entries: CalendarMetaInput[]): Promise<void> {
  if (entries.length === 0) return;

  for (const entry of entries) {
    await db
      .insert(calendarMeta)
      .values({
        calendarId: entry.calendarId,
        summary: entry.summary ?? null,
        color: entry.color ?? null,
        primary: entry.primary ?? false,
        timeZone: entry.timeZone ?? null,
        accessRole: entry.accessRole ?? null,
        enabled: entry.enabled ?? true,
        special: entry.special ?? null,
      })
      .onConflictDoUpdate({
        target: calendarMeta.calendarId,
        set: {
          summary: entry.summary ?? null,
          color: entry.color ?? null,
          primary: entry.primary ?? false,
          timeZone: entry.timeZone ?? null,
          accessRole: entry.accessRole ?? null,
          // Não sobrepor a escolha do utilizador; só o default em inserts novos.
          special: entry.special ?? null,
        },
      });
  }
}

export async function listMeta(db: JarvisDB): Promise<CalendarMetaDTO[]> {
  return db.select().from(calendarMeta).orderBy(asc(calendarMeta.calendarId));
}

export async function setEnabled(
  db: JarvisDB,
  calendarId: string,
  enabled: boolean,
): Promise<void> {
  await db.update(calendarMeta).set({ enabled }).where(eq(calendarMeta.calendarId, calendarId));
}
