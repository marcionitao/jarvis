// src/services/google-calendar/sync.service.test.ts
// Task 9 (Google Calendar Sync §28): pull full/incremental + dedupe.
// Review Focus: sem duplicação de eventos do Jarvis (ownedByJarvis) e 410 → resync.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { createTestDB, type TestDB } from '@/repositories/test-utils';
import * as metaRepo from '@/repositories/calendar-meta.repo';
import * as linksRepo from '@/repositories/task-event-links.repo';
import * as syncStateRepo from '@/repositories/calendar-sync-state.repo';
import * as eventsRepo from '@/repositories/calendar-events.repo';
import { eventBus } from '@/hooks/event-bus';
import { SyncTokenExpired } from './api';
import { pullCalendars, ensureMonthCovered, reconcileTasks, flushPushQueue, backfillC2, type SyncApi, type PushApi } from './sync.service';
import * as tasksRepo from '@/repositories/tasks.repo';
import * as queueRepo from '@/repositories/calendar-push-queue.repo';
import { EventNotFound } from './api';
import type { GoogleEvent } from './mapper';

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
  eventBus.clear();
});

function timedEvent(id: string, day: string = '2026-06-03'): GoogleEvent {
  return {
    id,
    status: 'confirmed',
    summary: id,
    start: { dateTime: `${day}T10:00:00Z`, timeZone: 'Europe/Lisbon' },
    end: { dateTime: `${day}T11:00:00Z`, timeZone: 'Europe/Lisbon' },
  };
}

interface FakeApi extends SyncApi {
  calls: { full: number; incremental: number; range: Array<[string, string]> };
}

function fakeApi(config: {
  full?: () => GoogleEvent[];
  incremental?: () => GoogleEvent[];
  range?: () => GoogleEvent[];
}): FakeApi {
  const calls = { full: 0, incremental: 0, range: [] as Array<[string, string]> };
  return {
    calls,
    listEventsFull: async () => {
      calls.full += 1;
      return { items: config.full?.() ?? [], nextSyncToken: `full-${calls.full}` };
    },
    listEventsIncremental: async () => {
      calls.incremental += 1;
      return { items: config.incremental?.() ?? [], nextSyncToken: `inc-${calls.incremental}` };
    },
    listEventsRange: async (_calendarId: string, timeMin: string, timeMax: string) => {
      calls.range.push([timeMin, timeMax]);
      return config.range?.() ?? [];
    },
  };
}

async function seedPrimaryCalendar(): Promise<void> {
  await metaRepo.upsertMeta(db, [{ calendarId: 'primary', summary: 'Eu', primary: true }]);
}

describe('pullCalendars', () => {
  it('2.ª sync incremental não duplica o mesmo evento', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();
    const api = fakeApi({ full: () => [timedEvent('evt-1')], incremental: () => [timedEvent('evt-1')] });

    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 1_000 });
    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 2_000 });

    const list = await eventsRepo.listByDate(db, 20260603, 'Europe/Lisbon');
    expect(list).toHaveLength(1);
    expect(api.calls.full).toBe(1);
    expect(api.calls.incremental).toBe(1);
    expect((await syncStateRepo.getSyncState(db, 'primary'))?.syncToken).toBe('inc-1');
  });

  it('evento ligado a uma tarefa fica ownedByJarvis e sai do overlay', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();
    await linksRepo.upsertLink(db, {
      taskId: 'task-1',
      googleEventId: 'evt-1',
      calendarId: 'primary',
    });
    const api = fakeApi({ full: () => [timedEvent('evt-1'), timedEvent('evt-2')] });

    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 1_000 });

    const list = await eventsRepo.listByDate(db, 20260603, 'Europe/Lisbon');
    expect(list.map((e) => e.googleId)).toEqual(['evt-2']);
  });

  it('410 apaga os eventos do calendário e refaz full sync', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();

    let incrementalCalls = 0;
    const api = fakeApi({ full: () => [timedEvent('evt-novo', '2026-06-05')] });
    api.listEventsIncremental = async () => {
      incrementalCalls += 1;
      throw new SyncTokenExpired();
    };

    // 1.º pull grava token "full-1" e o evento antigo.
    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 1_000 });
    expect(await eventsRepo.listByDate(db, 20260605, 'Europe/Lisbon')).toHaveLength(1);

    // 2.º pull: incremental rebenta 410 → full de novo.
    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 2_000 });

    expect(incrementalCalls).toBe(1);
    expect(api.calls.full).toBe(2);
    const list = await eventsRepo.listByDate(db, 20260605, 'Europe/Lisbon');
    expect(list).toHaveLength(1);
    expect((await syncStateRepo.getSyncState(db, 'primary'))?.syncToken).toBe('full-2');
  });

  it('eventos cancelled removem o cache', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();
    const api = fakeApi({
      full: () => [timedEvent('evt-1')],
      incremental: () => [{ ...timedEvent('evt-1'), status: 'cancelled' }],
    });

    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 1_000 });
    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 2_000 });

    expect(await eventsRepo.listByDate(db, 20260603, 'Europe/Lisbon')).toHaveLength(0);
  });

  it('só sincroniza calendários enabled e emite calendar:changed', async () => {
    ({ db, close } = createTestDB());
    await metaRepo.upsertMeta(db, [
      { calendarId: 'primary', summary: 'Eu', primary: true },
      { calendarId: 'off', summary: 'Desligado' },
    ]);
    await metaRepo.setEnabled(db, 'off', false);

    const full = vi.fn(async (calendarId: string) => ({
      items: calendarId === 'primary' ? [timedEvent('evt-1')] : [timedEvent('evt-off')],
      nextSyncToken: 't',
    }));
    const api = fakeApi({});
    api.listEventsFull = full;

    const emit = vi.spyOn(eventBus, 'emit');
    await pullCalendars(db, { api, timezone: 'Europe/Lisbon', now: () => 1_000 });

    expect(full).toHaveBeenCalledTimes(1);
    expect(full.mock.calls[0][0]).toBe('primary');
    expect(emit).toHaveBeenCalledWith('calendar:changed');
  });
});

describe('ensureMonthCovered', () => {
  it('faz range fetch quando o mês está fora da janela e cacheia', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();
    const api = fakeApi({ range: () => [timedEvent('evt-junho', '2026-06-15')] });

    await ensureMonthCovered(db, 2026, 6, { api, timezone: 'Europe/Lisbon' });

    expect(api.calls.range).toHaveLength(1);
    expect(await eventsRepo.listByDate(db, 20260615, 'Europe/Lisbon')).toHaveLength(1);
  });

  it('não repete o fetch quando o mês já está dentro da janela', async () => {
    ({ db, close } = createTestDB());
    await seedPrimaryCalendar();

    const monthStart = new Date(2026, 5, 1).getTime();
    const monthEnd = new Date(2026, 6, 1).getTime();
    await syncStateRepo.saveSyncState(db, {
      calendarId: 'primary',
      syncToken: 't',
      windowStart: monthStart,
      windowEnd: monthEnd,
    });

    const api = fakeApi({ range: () => [timedEvent('evt-junho', '2026-06-15')] });
    await ensureMonthCovered(db, 2026, 6, { api, timezone: 'Europe/Lisbon' });

    expect(api.calls.range).toHaveLength(0);
  });
});

describe('reconcileTasks / flushPushQueue', () => {
  function todayKey(): number {
    return tasksRepo.toDateKey(new Date());
  }

  function pushApi(overrides: Partial<PushApi> = {}): PushApi & {
    insertCalls: unknown[];
    patchCalls: Array<{ eventId: string }>;
    deleteCalls: Array<{ eventId: string }>;
  } {
    let seq = 0;
    const insertCalls: unknown[] = [];
    const patchCalls: Array<{ eventId: string }> = [];
    const deleteCalls: Array<{ eventId: string }> = [];
    return {
      insertCalls,
      patchCalls,
      deleteCalls,
      insertEvent: async (_calendarId, body) => {
        insertCalls.push(body);
        seq += 1;
        return { id: `evt-${seq}` };
      },
      patchEvent: async (_calendarId, eventId) => {
        patchCalls.push({ eventId });
        return { id: eventId };
      },
      deleteEvent: async (_calendarId, eventId) => {
        deleteCalls.push({ eventId });
      },
      ...overrides,
    };
  }

  async function seedAndCreateTask(): Promise<string> {
    await metaRepo.upsertMeta(db, [{ calendarId: 'primary', summary: 'Eu', primary: true }]);
    const task = await tasksRepo.create(db, { title: 'Pagar renda', dueDate: todayKey() });
    return task.id;
  }

  it('create: insere no Google, cria link e não duplica na 2.ª execução', async () => {
    ({ db, close } = createTestDB());
    const taskId = await seedAndCreateTask();
    const api = pushApi();

    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });
    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });

    expect(api.insertCalls).toHaveLength(1);
    const link = await linksRepo.getLink(db, taskId);
    expect(link?.googleEventId).toBe('evt-1');
    expect(await queueRepo.nextPendingPushes(db)).toHaveLength(0);
  });

  it('update: tarefa alterada gera patch no evento ligado', async () => {
    ({ db, close } = createTestDB());
    const taskId = await seedAndCreateTask();
    const api = pushApi();

    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });
    // Garante clientUpdatedAt > lastPushedAt (resolução de ms).
    await new Promise((resolve) => setTimeout(resolve, 5));
    await tasksRepo.update(db, taskId, { title: 'Pagar renda (nova)' });
    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });

    expect(api.patchCalls).toEqual([{ eventId: 'evt-1' }]);
  });

  it('delete offline: fica na fila e é enviado no flush seguinte', async () => {
    ({ db, close } = createTestDB());
    const taskId = await seedAndCreateTask();
    const api = pushApi();
    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });

    // Tarefa eliminada; o Google está offline (delete falha).
    await tasksRepo.hardDelete(db, taskId);
    const offlineApi = pushApi({
      deleteEvent: async () => {
        throw new Error('offline');
      },
    });
    await reconcileTasks(db, { api: offlineApi, timezone: 'Europe/Lisbon' });

    const pending = await queueRepo.nextPendingPushes(db);
    expect(pending).toHaveLength(1);
    expect(pending[0].op).toBe('delete');

    // Reconnect: flush com a API boa.
    await flushPushQueue(db, { api, timezone: 'Europe/Lisbon' });

    expect(api.deleteCalls).toEqual([{ eventId: 'evt-1' }]);
    expect(await queueRepo.nextPendingPushes(db)).toHaveLength(0);
  });

  it('patch 404: limpa o link e recria o evento', async () => {
    ({ db, close } = createTestDB());
    const taskId = await seedAndCreateTask();
    const api = pushApi();
    await reconcileTasks(db, { api, timezone: 'Europe/Lisbon' });

    await new Promise((resolve) => setTimeout(resolve, 5));
    await tasksRepo.update(db, taskId, { title: 'Mudou' });
    const notFoundApi = pushApi({
      patchEvent: async () => {
        throw new EventNotFound();
      },
    });
    await reconcileTasks(db, { api: notFoundApi, timezone: 'Europe/Lisbon' });

    expect(notFoundApi.insertCalls).toHaveLength(1);
    const link = await linksRepo.getLink(db, taskId);
    expect(link?.googleEventId).toBe('evt-1');
  });

  it('backfillC2 empurra elegíveis sem link', async () => {
    ({ db, close } = createTestDB());
    await seedAndCreateTask();
    const api = pushApi();

    await backfillC2(db, { api, timezone: 'Europe/Lisbon' });

    expect(api.insertCalls).toHaveLength(1);
  });
});
