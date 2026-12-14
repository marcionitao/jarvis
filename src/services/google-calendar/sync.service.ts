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
import {
  EventNotFound,
  SyncTokenExpired,
  deleteEvent,
  insertEvent,
  listEventsFull,
  listEventsIncremental,
  listEventsRange,
  patchEvent,
} from './api';
import { mapGoogleEvent, mapTaskToGoogleEvent, type GoogleEvent, type GoogleEventBody } from './mapper';
import * as tasksRepo from '@/repositories/tasks.repo';
import * as projectsRepo from '@/repositories/projects.repo';
import * as calendarPushQueueRepo from '@/repositories/calendar-push-queue.repo';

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

// ---------------------------------------------------------------------------
// Push (Jarvis → Google) — reconciliação + fila (§5.4)
// ---------------------------------------------------------------------------

export interface PushApi {
  insertEvent: (calendarId: string, body: GoogleEventBody) => Promise<{ id: string }>;
  patchEvent: (
    calendarId: string,
    eventId: string,
    body: Partial<GoogleEventBody>,
  ) => Promise<{ id: string }>;
  deleteEvent: (calendarId: string, eventId: string) => Promise<void>;
}

export interface PushDeps {
  api?: PushApi;
  timezone?: ActiveTimezone;
  now?: () => number;
}

const defaultPushApi: PushApi = { insertEvent, patchEvent, deleteEvent };

interface DeletePayload {
  taskId?: string;
  googleEventId?: string;
  calendarId?: string;
}

async function resolvePrimaryCalendarId(db: JarvisDB): Promise<string | null> {
  const meta = await calendarMetaRepo.listMeta(db);
  if (meta.length === 0) return null;
  return (meta.find((m) => m.primary) ?? meta[0]).calendarId;
}

async function isShoppingTask(db: JarvisDB, projectId: string | null): Promise<boolean> {
  if (!projectId) return false;
  const project = await projectsRepo.getById(db, projectId);
  return project?.type === 'shopping';
}

// Diff tarefas elegíveis ↔ links: enfileira create/update/delete e faz flush.
export async function reconcileTasks(db: JarvisDB, deps: PushDeps = {}): Promise<void> {
  const api = deps.api ?? defaultPushApi;
  const tz = deps.timezone ?? (await usersRepo.getTimezone(db));
  const nowMs = deps.now ? deps.now() : Date.now();
  const today = tasksRepo.toDateKey(new Date(nowMs));

  const calendarId = await resolvePrimaryCalendarId(db);
  if (!calendarId) {
    eventBus.emit('calendar:changed');
    return;
  }

  const eligible = await tasksRepo.listEligibleForCalendar(db, today);
  const links = await taskEventLinksRepo.listLinks(db);
  const pending = await calendarPushQueueRepo.nextPendingPushes(db, 1000);
  const hasPending = (taskId: string, op: 'create' | 'update' | 'delete'): boolean =>
    pending.some((p) => p.taskId === taskId && p.op === op);

  // 1) Links órfãos/inválidos → tombstone (sobrevive à tarefa eliminada).
  for (const link of links) {
    const task = await tasksRepo.getById(db, link.taskId);
    const remove =
      !task || task.dueDate === null || (await isShoppingTask(db, task.projectId));
    if (!remove || hasPending(link.taskId, 'delete')) continue;

    await calendarPushQueueRepo.enqueuePush(db, {
      taskId: link.taskId,
      op: 'delete',
      payload: {
        taskId: link.taskId,
        googleEventId: link.googleEventId,
        calendarId: link.calendarId,
      } satisfies DeletePayload,
      createdAt: nowMs,
    });
    // Payload já tem os ids — o link pode sair (a tarefa pode já não existir).
    await taskEventLinksRepo.deleteLink(db, link.taskId);
  }

  // 2) Elegíveis sem link → create; alterados desde o último push → update.
  const linkByTask = new Map(links.map((l) => [l.taskId, l]));
  for (const task of eligible) {
    const link = linkByTask.get(task.id);
    if (!link) {
      if (!hasPending(task.id, 'create')) {
        await calendarPushQueueRepo.enqueuePush(db, {
          taskId: task.id,
          op: 'create',
          payload: { taskId: task.id },
          createdAt: nowMs,
        });
      }
      continue;
    }

    const upToDate = link.lastPushedAt !== null && link.lastPushedAt >= task.clientUpdatedAt;
    if (upToDate || hasPending(task.id, 'update')) continue;

    await calendarPushQueueRepo.enqueuePush(db, {
      taskId: task.id,
      op: 'update',
      payload: { taskId: task.id },
      createdAt: nowMs,
    });
  }

  await flushPushQueue(db, { api, timezone: tz, now: deps.now });
}

// Processa a fila FIFO. Falha de rede mantém a op com attempts/lastError.
export async function flushPushQueue(db: JarvisDB, deps: PushDeps = {}): Promise<void> {
  const api = deps.api ?? defaultPushApi;
  const tz = deps.timezone ?? (await usersRepo.getTimezone(db));
  const nowMs = deps.now ? deps.now() : Date.now();

  const calendarId = await resolvePrimaryCalendarId(db);
  if (!calendarId) return;

  const pending = await calendarPushQueueRepo.nextPendingPushes(db, 20);

  for (const entry of pending) {
    try {
      if (entry.op === 'delete') {
        const payload = entry.payload as DeletePayload | null;
        if (payload?.googleEventId) {
          try {
            await api.deleteEvent(payload.calendarId ?? calendarId, payload.googleEventId);
          } catch (err) {
            if (!(err instanceof EventNotFound)) throw err;
          }
        }
      } else {
        const task = await tasksRepo.getById(db, entry.taskId);
        if (!task || task.dueDate === null) {
          await calendarPushQueueRepo.markPushDone(db, entry.id);
          continue;
        }

        const body = mapTaskToGoogleEvent(task, tz);
        const link = await taskEventLinksRepo.getLink(db, entry.taskId);

        if (!link) {
          const created = await api.insertEvent(calendarId, body);
          await taskEventLinksRepo.upsertLink(db, {
            taskId: task.id,
            googleEventId: created.id,
            calendarId,
            lastPushedAt: nowMs,
          });
        } else {
          try {
            await api.patchEvent(link.calendarId, link.googleEventId, body);
            await taskEventLinksRepo.upsertLink(db, {
              taskId: task.id,
              googleEventId: link.googleEventId,
              calendarId: link.calendarId,
              etag: link.etag,
              syncState: 'synced',
              lastPushedAt: nowMs,
            });
          } catch (err) {
            if (!(err instanceof EventNotFound)) throw err;
            // Jarvis autoritativo: evento apagado no Google → limpar e recriar.
            await taskEventLinksRepo.deleteLink(db, task.id);
            const created = await api.insertEvent(calendarId, body);
            await taskEventLinksRepo.upsertLink(db, {
              taskId: task.id,
              googleEventId: created.id,
              calendarId,
              lastPushedAt: nowMs,
            });
          }
        }
      }

      await calendarPushQueueRepo.markPushDone(db, entry.id);
    } catch (err) {
      await calendarPushQueueRepo.markPushError(
        db,
        entry.id,
        err instanceof Error ? err.message : String(err),
      );
      // Preserva a ordem: retry no próximo foreground/reconciliação.
      break;
    }
  }

  eventBus.emit('calendar:changed');
}

// C2 (§5.4): no primeiro connect, empurra as elegíveis que ainda não têm link.
export async function backfillC2(db: JarvisDB, deps: PushDeps = {}): Promise<void> {
  await reconcileTasks(db, deps);
}
