// src/hooks/use-google-calendars.ts
// Task 10 (Google Calendar Sync §28): lista de calendários Google (ativo/inativo).

import { useCallback } from 'react';
import type { JarvisDB } from '@/db/client';
import * as calendarMetaRepo from '@/repositories/calendar-meta.repo';
import type { CalendarMetaDTO } from '@/repositories/calendar-meta.repo';
import { useQuery, type QueryState } from './use-query';
import { useMutation } from './use-mutation';

export function useGoogleCalendars(): QueryState<CalendarMetaDTO[]> {
  const fetcher = useCallback((db: JarvisDB) => calendarMetaRepo.listMeta(db), []);
  return useQuery<CalendarMetaDTO[]>(fetcher, ['calendar:changed']);
}

export function useSetCalendarEnabled() {
  return useMutation<[string, boolean], void>('calendar:changed', (db, calendarId, enabled) =>
    calendarMetaRepo.setEnabled(db, calendarId, enabled),
  );
}
