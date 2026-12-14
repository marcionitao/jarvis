// src/repositories/calendar-events.repo.ts
// Task 6 (Google Calendar Sync §28): eventos Google no SQLite local.
// Overlay read-only: eventos criados pelo Jarvis (ownedByJarvis=1) são
// excluídos — aparecem apenas como tarefas, evitando duplicação.
// `endDateKey` é EXCLUSIVO (regra do Google Calendar, ver mapper.ts):
// interseção usa `startDateKey <= key AND endDateKey > key`.

import { and, asc, eq, gt, inArray, lte } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { JarvisDB } from '@/db/client';
import { calendarEvents, type CalendarEvent } from '@/db/schema';

export type CalendarEventDTO = CalendarEvent;

export interface CalendarEventInput {
  googleId: string;
  calendarId: string;
  summary?: string | null;
  description?: string | null;
  location?: string | null;
  startAt?: number | null;
  endAt?: number | null;
  allDay: boolean;
  /** YYYYMMDD inclusive. */
  startDateKey: number;
  /** YYYYMMDD inclusivo (end exclusivo do Google já convertido no mapper). */
  endDateKey: number;
  timeZone?: string | null;
  recurringEventId?: string | null;
  status?: 'confirmed' | 'tentative' | 'cancelled';
  ownedByJarvis?: boolean;
  etag?: string | null;
  updatedAt: number;
}

// Upsert idempotente pela unique (googleId, calendarId).
export async function upsertMany(db: JarvisDB, events: CalendarEventInput[]): Promise<void> {
  if (events.length === 0) return;

  for (const event of events) {
    await db
      .insert(calendarEvents)
      .values({
        id: ulid(),
        googleId: event.googleId,
        calendarId: event.calendarId,
        summary: event.summary ?? null,
        description: event.description ?? null,
        location: event.location ?? null,
        startAt: event.startAt ?? null,
        endAt: event.endAt ?? null,
        allDay: event.allDay,
        startDateKey: event.startDateKey,
        endDateKey: event.endDateKey,
        timeZone: event.timeZone ?? null,
        recurringEventId: event.recurringEventId ?? null,
        status: event.status ?? 'confirmed',
        ownedByJarvis: event.ownedByJarvis ?? false,
        etag: event.etag ?? null,
        updatedAt: event.updatedAt,
      })
      .onConflictDoUpdate({
        target: [calendarEvents.googleId, calendarEvents.calendarId],
        set: {
          summary: event.summary ?? null,
          description: event.description ?? null,
          location: event.location ?? null,
          startAt: event.startAt ?? null,
          endAt: event.endAt ?? null,
          allDay: event.allDay,
          startDateKey: event.startDateKey,
          endDateKey: event.endDateKey,
          timeZone: event.timeZone ?? null,
          recurringEventId: event.recurringEventId ?? null,
          status: event.status ?? 'confirmed',
          ownedByJarvis: event.ownedByJarvis ?? false,
          etag: event.etag ?? null,
          updatedAt: event.updatedAt,
        },
      });
  }
}

export async function deleteCancelled(
  db: JarvisDB,
  calendarId: string,
  googleIds: string[],
): Promise<void> {
  if (googleIds.length === 0) return;
  await db
    .delete(calendarEvents)
    .where(
      and(eq(calendarEvents.calendarId, calendarId), inArray(calendarEvents.googleId, googleIds)),
    );
}

// `timezone` é aceite por paridade com a API do pull; as chaves YYYYMMDD do
// mês não dependem do fuso (o bucketing por dia é feito no mapper).
export async function listByMonth(
  db: JarvisDB,
  year: number,
  month: number,
  _timezone: string,
): Promise<CalendarEventDTO[]> {
  const firstKey = year * 10000 + month * 100 + 1;
  const lastKey = year * 10000 + month * 100 + new Date(year, month, 0).getDate();

  return db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.ownedByJarvis, false),
        lte(calendarEvents.startDateKey, lastKey),
        gt(calendarEvents.endDateKey, firstKey),
      ),
    )
    .orderBy(asc(calendarEvents.startDateKey), asc(calendarEvents.startAt));
}

export async function listByDate(
  db: JarvisDB,
  dateKey: number,
  _timezone: string,
): Promise<CalendarEventDTO[]> {
  return db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.ownedByJarvis, false),
        lte(calendarEvents.startDateKey, dateKey),
        gt(calendarEvents.endDateKey, dateKey),
      ),
    )
    .orderBy(asc(calendarEvents.startDateKey), asc(calendarEvents.startAt));
}

export async function deleteByCalendar(db: JarvisDB, calendarId: string): Promise<void> {
  await db.delete(calendarEvents).where(eq(calendarEvents.calendarId, calendarId));
}

export async function markOwnedByJarvis(db: JarvisDB, googleEventIds: string[]): Promise<void> {
  if (googleEventIds.length === 0) return;
  await db
    .update(calendarEvents)
    .set({ ownedByJarvis: true })
    .where(inArray(calendarEvents.googleId, googleEventIds));
}
