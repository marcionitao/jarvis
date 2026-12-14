// src/hooks/use-calendar-events.ts
// Task 10 (Google Calendar Sync §28): leitura dos eventos Google em cache
// para o overlay da Agenda. Fuso ativo decide o bucketing mensal/diário.

import { useCallback } from 'react';
import type { JarvisDB } from '@/db/client';
import * as calendarEventsRepo from '@/repositories/calendar-events.repo';
import type { CalendarEventDTO } from '@/repositories/calendar-events.repo';
import { useQuery, type QueryState } from './use-query';
import { useActiveTimezone } from './use-active-timezone';

export function useCalendarEventsForMonth(
  year: number,
  month: number,
): QueryState<CalendarEventDTO[]> {
  const { timezone } = useActiveTimezone();
  const fetcher = useCallback(
    (db: JarvisDB) => calendarEventsRepo.listByMonth(db, year, month, timezone),
    [year, month, timezone],
  );
  return useQuery<CalendarEventDTO[]>(fetcher, ['calendar:changed'], `${year}-${month}-${timezone}`);
}

export function useCalendarEventsForDate(dateKey: number | null): QueryState<CalendarEventDTO[]> {
  const { timezone } = useActiveTimezone();
  const fetcher = useCallback(
    (db: JarvisDB) =>
      dateKey === null ? Promise.resolve([]) : calendarEventsRepo.listByDate(db, dateKey, timezone),
    [dateKey, timezone],
  );
  return useQuery<CalendarEventDTO[]>(fetcher, ['calendar:changed'], `${dateKey}-${timezone}`);
}
