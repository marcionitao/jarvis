// src/repositories/calendar-sync-state.repo.ts
// Task 9/10 (Google Calendar Sync §28): syncToken e janela de sync por calendário.

import { eq } from 'drizzle-orm';
import type { JarvisDB } from '@/db/client';
import { calendarSyncState, type CalendarSyncState } from '@/db/schema';

export type CalendarSyncStateDTO = CalendarSyncState;

export interface SaveSyncStateInput {
  calendarId: string;
  syncToken?: string | null;
  lastSyncedAt?: number | null;
  windowStart?: number | null;
  windowEnd?: number | null;
}

export async function getSyncState(
  db: JarvisDB,
  calendarId: string,
): Promise<CalendarSyncStateDTO | null> {
  const rows = await db
    .select()
    .from(calendarSyncState)
    .where(eq(calendarSyncState.calendarId, calendarId));
  return rows[0] ?? null;
}

export async function saveSyncState(db: JarvisDB, input: SaveSyncStateInput): Promise<void> {
  const values = {
    calendarId: input.calendarId,
    syncToken: input.syncToken ?? null,
    lastSyncedAt: input.lastSyncedAt ?? null,
    windowStart: input.windowStart ?? null,
    windowEnd: input.windowEnd ?? null,
  };

  await db
    .insert(calendarSyncState)
    .values(values)
    .onConflictDoUpdate({ target: calendarSyncState.calendarId, set: values });
}

export async function clearSyncState(db: JarvisDB, calendarId: string): Promise<void> {
  await db.delete(calendarSyncState).where(eq(calendarSyncState.calendarId, calendarId));
}
