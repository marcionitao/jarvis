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
import { pullCalendars, ensureMonthCovered, type SyncApi } from './sync.service';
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
