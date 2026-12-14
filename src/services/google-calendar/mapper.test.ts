// src/services/google-calendar/mapper.test.ts
// Task 7 (Google Calendar Sync §28): evento Google → cache local.
// Riscos do Review Focus: all-day com fim exclusivo (sem off-by-one) e DST Lisboa↔Berlim.

import { describe, it, expect } from 'vitest';
import { mapGoogleEvent, mapTaskToGoogleEvent, toDateKey, type GoogleEvent } from './mapper';

function googleEvent(overrides: Partial<GoogleEvent> = {}): GoogleEvent {
  return {
    id: 'evt-1',
    status: 'confirmed',
    summary: 'Evento',
    start: { date: '2026-06-03' },
    end: { date: '2026-06-04' },
    ...overrides,
  };
}

describe('toDateKey', () => {
  it('converte um timestamp para YYYYMMDD no fuso indicado', () => {
    expect(toDateKey('2026-06-03T10:00:00Z', 'Europe/Lisbon')).toBe(20260603);
  });

  it('DST primavera: 22:30Z é dia 29 em Lisboa e dia 30 em Berlim', () => {
    expect(toDateKey('2026-03-29T22:30:00Z', 'Europe/Lisbon')).toBe(20260329);
    expect(toDateKey('2026-03-29T22:30:00Z', 'Europe/Berlin')).toBe(20260330);
  });

  it('DST outono: 23:30Z é dia 25 em Lisboa e dia 26 em Berlim', () => {
    expect(toDateKey('2026-10-25T23:30:00Z', 'Europe/Lisbon')).toBe(20261025);
    expect(toDateKey('2026-10-25T23:30:00Z', 'Europe/Berlin')).toBe(20261026);
  });
});

describe('mapGoogleEvent', () => {
  it('all-day guarda o fim exclusivo do Google sem conversão', () => {
    const r = mapGoogleEvent(googleEvent(), 'primary', 'Europe/Lisbon');

    expect(r.googleId).toBe('evt-1');
    expect(r.calendarId).toBe('primary');
    expect(r.allDay).toBe(true);
    expect([r.startDateKey, r.endDateKey]).toEqual([20260603, 20260604]);
    expect(r.startAt).toBeNull();
    expect(r.endAt).toBeNull();
  });

  it('all-day de 1 dia ocupa só o dia 3 (fim exclusivo = 4)', () => {
    const r = mapGoogleEvent(googleEvent(), 'primary', 'Europe/Lisbon');
    expect(r.startDateKey).toBe(20260603);
    expect(r.endDateKey).toBe(20260604);
  });

  it('timed faz bucketing no fuso ativo e guarda o fuso original', () => {
    const r = mapGoogleEvent(
      googleEvent({
        start: { dateTime: '2026-03-29T02:30:00+01:00', timeZone: 'Europe/Berlin' },
        end: { dateTime: '2026-03-29T03:30:00+01:00', timeZone: 'Europe/Berlin' },
      }),
      'primary',
      'Europe/Lisbon',
    );

    expect(r.allDay).toBe(false);
    expect(r.startDateKey).toBe(20260329);
    expect(r.endDateKey).toBe(20260330);
    expect(r.timeZone).toBe('Europe/Berlin');
    expect(r.startAt).toBe(Date.parse('2026-03-29T02:30:00+01:00'));
    expect(r.endAt).toBe(Date.parse('2026-03-29T03:30:00+01:00'));
  });

  it('timed que atravessa a meia-noite ocupa os dois dias', () => {
    const r = mapGoogleEvent(
      googleEvent({
        start: { dateTime: '2026-10-25T23:00:00Z', timeZone: 'Europe/Lisbon' },
        end: { dateTime: '2026-10-26T00:30:00Z', timeZone: 'Europe/Lisbon' },
      }),
      'primary',
      'Europe/Lisbon',
    );

    expect([r.startDateKey, r.endDateKey]).toEqual([20261025, 20261027]);
  });

  it('copia metadados e converte updated para timestamp', () => {
    const r = mapGoogleEvent(
      googleEvent({
        description: 'Desc',
        location: 'Sala',
        recurringEventId: 'rec-1',
        etag: '"abc"',
        updated: '2026-06-01T12:00:00.000Z',
      }),
      'primary',
      'Europe/Lisbon',
    );

    expect(r.description).toBe('Desc');
    expect(r.location).toBe('Sala');
    expect(r.recurringEventId).toBe('rec-1');
    expect(r.etag).toBe('"abc"');
    expect(r.updatedAt).toBe(Date.parse('2026-06-01T12:00:00.000Z'));
    expect(r.status).toBe('confirmed');
  });

  it('sem fuso no evento usa o fuso ativo', () => {
    const r = mapGoogleEvent(
      googleEvent({
        start: { dateTime: '2026-06-03T10:00:00Z' },
        end: { dateTime: '2026-06-03T11:00:00Z' },
      }),
      'primary',
      'Europe/Berlin',
    );

    expect(r.timeZone).toBe('Europe/Berlin');
  });
});

describe('mapTaskToGoogleEvent', () => {
  function task(overrides: Partial<Parameters<typeof mapTaskToGoogleEvent>[0]> = {}) {
    return {
      id: 't1',
      title: 'Pagar renda',
      description: 'Transferência',
      projectId: null,
      parentId: null,
      priority: 0,
      status: 'todo' as const,
      dueDate: 20260603,
      dueTime: null,
      recurrenceRule: null,
      order: 1,
      completedAt: null,
      createdAt: 1,
      updatedAt: 1,
      clientUpdatedAt: 1,
      syncStatus: 'local' as const,
      ...overrides,
    };
  }

  it('all-day: start = dia, end = dia+1 (exclusivo), sem hora', () => {
    const body = mapTaskToGoogleEvent(task(), 'Europe/Lisbon');

    expect(body.summary).toBe('Pagar renda');
    expect(body.start).toEqual({ date: '2026-06-03' });
    expect(body.end).toEqual({ date: '2026-06-04' });
    expect(body.start.dateTime).toBeUndefined();
  });

  it('timed: start no fuso ativo e end +1h', () => {
    const body = mapTaskToGoogleEvent(task({ dueTime: 10 * 60 }), 'Europe/Lisbon');

    expect(body.start).toEqual({
      dateTime: '2026-06-03T10:00:00+01:00',
      timeZone: 'Europe/Lisbon',
    });
    expect(body.end).toEqual({
      dateTime: '2026-06-03T11:00:00+01:00',
      timeZone: 'Europe/Lisbon',
    });
  });

  it('timed no inverno usa o offset WET (+00:00)', () => {
    const body = mapTaskToGoogleEvent(
      task({ dueDate: 20261203, dueTime: 10 * 60 }),
      'Europe/Lisbon',
    );

    expect(body.start.dateTime).toBe('2026-12-03T10:00:00+00:00');
  });

  it('timed em Berlim no verão usa +02:00', () => {
    const body = mapTaskToGoogleEvent(task({ dueTime: 9 * 60 }), 'Europe/Berlin');

    expect(body.start.dateTime).toBe('2026-06-03T09:00:00+02:00');
    expect(body.end.dateTime).toBe('2026-06-03T10:00:00+02:00');
  });
});
