// src/services/google-calendar/sync.service.ts
// Task 9 (Google Calendar Sync §28): pull Google → cache local.
// Full sync na 1.ª vez (janela −1/+12 meses), incremental via syncToken;
// 410 → apaga o calendário e refaz full. Dedupe: eventos com link ficam
// ownedByJarvis=1 e não entram no overlay (evitam duplicação com a tarefa).

import type { JarvisDB } from '@/db/client';
import * as calendarEventsRepo from '@/repositories/calendar-events.repo';
import * as calendarMetaRepo from '@/repositories/calendar-meta.repo';
import * as calendarSyncStateRepo from '@/repositories/calendar-sync-state.repo';
import * as taskEventLinksRepo from '@/repositories/task-event-links.repo';
import * as usersRepo from '@/repositories/users.repo';
import type { ActiveTimezone } from '@/repositories/users.repo';
import { eventBus } from '@/hooks/event-bus';
import { SyncTokenExpired, listEventsFull, listEventsIncremental, listEventsRange } from './api';
import { mapGoogleEvent, type GoogleEvent } from './mapper';

const DAY_MS = 86_400_000;
const WINDOW_PAST_DAYS = 30;
const WINDOW_FUTURE_DAYS = 365;

export interface SyncApi {
  listEventsFull: (
    calendarId: string,
    timeMin: string,
    timeMax: string,
  ) => Promise<{ items: GoogleEvent[]; nextSyncToken: string }>;
  listEventsIncremental: (
    calendarId: string,
    syncToken: string,
  ) => Promise<{ items: GoogleEvent[]; nextSyncToken: string }>;
  listEventsRange: (
    calendarId: string,
    timeMin: string,
    timeMax: string,
  ) => Promise<GoogleEvent[]>;
}

export interface SyncDeps {
  api?: SyncApi;
  timezone?: ActiveTimezone;
  now?: () => number;
}

const defaultApi: SyncApi = { listEventsFull, listEventsIncremental, listEventsRange };

// Aplica uma página/lista de eventos ao cache (cancelled → delete).
async function applyEvents(
  db: JarvisDB,
  calendarId: string,
  tz: ActiveTimezone,
  items: GoogleEvent[],
): Promise<void> {
  const cancelledIds = items.filter((e) => e.status === 'cancelled').map((e) => e.id);
  await calendarEventsRepo.deleteCancelled(db, calendarId, cancelledIds);

  const active = items.filter((e) => e.status !== 'cancelled');
  const linked = new Set(
    await taskEventLinksRepo.listLinkedGoogleEventIds(db, active.map((e) => e.id)),
  );

  await calendarEventsRepo.upsertMany(
    db,
    active.map((evt) => ({
      ...mapGoogleEvent(evt, calendarId, tz),
      ownedByJarvis: linked.has(evt.id),
    })),
  );
}

export async function pullCalendars(db: JarvisDB, deps: SyncDeps = {}): Promise<void> {
  const api = deps.api ?? defaultApi;
  const now = deps.now ?? Date.now;
  const tz = deps.timezone ?? (await usersRepo.getTimezone(db));
  const calendars = (await calendarMetaRepo.listMeta(db)).filter((c) => c.enabled);

  for (const calendar of calendars) {
    const state = await calendarSyncStateRepo.getSyncState(db, calendar.calendarId);
    let syncToken = state?.syncToken ?? null;
    let windowStart = state?.windowStart ?? null;
    let windowEnd = state?.windowEnd ?? null;

    if (syncToken) {
      try {
        const result = await api.listEventsIncremental(calendar.calendarId, syncToken);
        await applyEvents(db, calendar.calendarId, tz, result.items);
        syncToken = result.nextSyncToken || syncToken;
      } catch (err) {
        if (!(err instanceof SyncTokenExpired)) throw err;
        // Sync token inválido: limpar cache e forçar full sync.
        await calendarEventsRepo.deleteByCalendar(db, calendar.calendarId);
        await calendarSyncStateRepo.clearSyncState(db, calendar.calendarId);
        syncToken = null;
        windowStart = null;
        windowEnd = null;
      }
    }

    if (!syncToken) {
      const nowMs = now();
      windowStart = nowMs - WINDOW_PAST_DAYS * DAY_MS;
      windowEnd = nowMs + WINDOW_FUTURE_DAYS * DAY_MS;
      const result = await api.listEventsFull(
        calendar.calendarId,
        new Date(windowStart).toISOString(),
        new Date(windowEnd).toISOString(),
      );
      await applyEvents(db, calendar.calendarId, tz, result.items);
      syncToken = result.nextSyncToken || null;
    }

    await calendarSyncStateRepo.saveSyncState(db, {
      calendarId: calendar.calendarId,
      syncToken,
      lastSyncedAt: now(),
      windowStart,
      windowEnd,
    });
  }

  eventBus.emit('calendar:changed');
}

// Fora da janela do full sync: buscar o mês visível on-demand (sem syncToken).
export async function ensureMonthCovered(
  db: JarvisDB,
  year: number,
  month: number,
  deps: SyncDeps = {},
): Promise<void> {
  const api = deps.api ?? defaultApi;
  const tz = deps.timezone ?? (await usersRepo.getTimezone(db));
  const calendars = (await calendarMetaRepo.listMeta(db)).filter((c) => c.enabled);

  const monthStart = new Date(year, month - 1, 1).getTime();
  const monthEnd = new Date(year, month, 1).getTime();

  for (const calendar of calendars) {
    const state = await calendarSyncStateRepo.getSyncState(db, calendar.calendarId);
    const covered =
      state?.windowStart != null &&
      state.windowEnd != null &&
      state.windowStart <= monthStart &&
      state.windowEnd >= monthEnd;
    if (covered) continue;

    const items = await api.listEventsRange(
      calendar.calendarId,
      new Date(monthStart).toISOString(),
      new Date(monthEnd).toISOString(),
    );
    await applyEvents(db, calendar.calendarId, tz, items);
  }

  eventBus.emit('calendar:changed');
}
