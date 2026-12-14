// src/repositories/calendar-events.repo.test.ts
// Task 6 (Google Calendar Sync §28): repo local dos eventos Google (overlay read-only).

import { describe, it, expect, afterEach } from 'vitest';
import { createTestDB, type TestDB } from './test-utils';
import * as calendarEventsRepo from './calendar-events.repo';
import type { CalendarEventInput } from './calendar-events.repo';

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
});

function event(overrides: Partial<CalendarEventInput> = {}): CalendarEventInput {
  return {
    googleId: 'g1',
    calendarId: 'primary',
    summary: 'Reunião',
    allDay: false,
    startDateKey: 20261214,
    endDateKey: 20261215,
    startAt: 1_000,
    endAt: 2_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

describe('calendar-events.repo', () => {
  it('upsertMany não duplica o mesmo (googleId, calendarId) e atualiza campos', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [event()]);
    await calendarEventsRepo.upsertMany(db, [event({ summary: 'Reunião nova' })]);

    const list = await calendarEventsRepo.listByDate(db, 20261214, 'Europe/Lisbon');
    expect(list).toHaveLength(1);
    expect(list[0].summary).toBe('Reunião nova');
  });

  it('listByDate trata endDateKey como exclusivo (multi-dia)', async () => {
    ({ db, close } = createTestDB());
    // 12..15 (end 16 é exclusivo).
    await calendarEventsRepo.upsertMany(db, [
      event({ googleId: 'multi', startDateKey: 20261212, endDateKey: 20261216 }),
    ]);

    expect(await calendarEventsRepo.listByDate(db, 20261211, 'Europe/Lisbon')).toHaveLength(0);
    expect(await calendarEventsRepo.listByDate(db, 20261212, 'Europe/Lisbon')).toHaveLength(1);
    expect(await calendarEventsRepo.listByDate(db, 20261214, 'Europe/Lisbon')).toHaveLength(1);
    expect(await calendarEventsRepo.listByDate(db, 20261215, 'Europe/Lisbon')).toHaveLength(1);
    expect(await calendarEventsRepo.listByDate(db, 20261216, 'Europe/Lisbon')).toHaveLength(0);
  });

  it('all-day de 1 dia (end exclusivo) não aparece no dia seguinte', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [
      event({ googleId: 'um-dia', startDateKey: 20260603, endDateKey: 20260604 }),
    ]);

    expect(await calendarEventsRepo.listByDate(db, 20260603, 'Europe/Lisbon')).toHaveLength(1);
    expect(await calendarEventsRepo.listByDate(db, 20260604, 'Europe/Lisbon')).toHaveLength(0);
  });

  it('listByDate exclui eventos ownedByJarvis', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [
      event({ googleId: 'jarvis', ownedByJarvis: true }),
      event({ googleId: 'externo' }),
    ]);

    const list = await calendarEventsRepo.listByDate(db, 20261214, 'Europe/Lisbon');
    expect(list.map((e) => e.googleId)).toEqual(['externo']);
  });

  it('markOwnedByJarvis marca os eventos ligados a tarefas', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [event({ googleId: 'a' }), event({ googleId: 'b' })]);

    await calendarEventsRepo.markOwnedByJarvis(db, ['a']);

    const list = await calendarEventsRepo.listByDate(db, 20261214, 'Europe/Lisbon');
    expect(list.map((e) => e.googleId)).toEqual(['b']);
  });

  it('deleteCancelled remove apenas os googleIds indicados do calendário', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [
      event({ googleId: 'fica' }),
      event({ googleId: 'sai' }),
      event({ googleId: 'outro-cal', calendarId: 'work' }),
    ]);

    await calendarEventsRepo.deleteCancelled(db, 'primary', ['sai']);

    const primary = await calendarEventsRepo.listByDate(db, 20261214, 'Europe/Lisbon');
    expect(primary.map((e) => e.googleId).sort()).toEqual(['fica', 'outro-cal']);
  });

  it('listByMonth devolve eventos que intersectam o mês', async () => {
    ({ db, close } = createTestDB());
    await calendarEventsRepo.upsertMany(db, [
      event({ googleId: 'novembro', startDateKey: 20261130, endDateKey: 20261201 }),
      event({ googleId: 'inicio-dez', startDateKey: 20261201, endDateKey: 20261202 }),
      event({ googleId: 'atravessa', startDateKey: 20261228, endDateKey: 20270103 }),
      event({ googleId: 'janeiro', startDateKey: 20270101, endDateKey: 20270102 }),
    ]);

    const list = await calendarEventsRepo.listByMonth(db, 2026, 12, 'Europe/Lisbon');
    expect(list.map((e) => e.googleId).sort()).toEqual(['atravessa', 'inicio-dez']);
  });
});
