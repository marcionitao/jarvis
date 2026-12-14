// src/services/google-calendar/mapper.ts
// Task 7 (Google Calendar Sync §28): conversão Google Event → cache local.
// Regras (§5.2/§5.3):
//   - all-day: datas puras do Google; `end.date` JÁ é exclusivo (1 dia em 3 → 4).
//   - timed: bucketing YYYYMMDD no fuso ativo; `endDateKey` = dia do fim + 1
//     (exclusivo), para um evento que atravessa a meia-noite ocupar os 2 dias.

import type { CalendarEventInput } from '@/repositories/calendar-events.repo';

export interface GoogleEventDateTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface GoogleEvent {
  id: string;
  status?: 'confirmed' | 'tentative' | 'cancelled' | string;
  summary?: string | null;
  description?: string | null;
  location?: string | null;
  start: GoogleEventDateTime;
  end: GoogleEventDateTime;
  recurringEventId?: string | null;
  etag?: string | null;
  updated?: string | null;
}

export type MappedCalendarEvent = CalendarEventInput;

function dateKeyFromParts(year: number, month: number, day: number): number {
  return year * 10000 + month * 100 + day;
}

function parseDateOnly(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return dateKeyFromParts(year, month, day);
}

function addDaysToKey(key: number, days: number): number {
  const year = Math.floor(key / 10000);
  const month = Math.floor((key % 10000) / 100) - 1;
  const day = key % 100;
  const next = new Date(year, month, day + days);
  return dateKeyFromParts(next.getFullYear(), next.getMonth() + 1, next.getDate());
}

/** Converte um timestamp ISO para YYYYMMDD no fuso IANA indicado. */
export function toDateKey(dateIso: string, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(dateIso));

  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return dateKeyFromParts(get('year'), get('month'), get('day'));
}

function normalizeStatus(status: GoogleEvent['status']): 'confirmed' | 'tentative' | 'cancelled' {
  return status === 'tentative' || status === 'cancelled' ? status : 'confirmed';
}

export function mapGoogleEvent(
  evt: GoogleEvent,
  calendarId: string,
  tz: string,
): CalendarEventInput {
  const allDay = Boolean(evt.start.date);

  if (allDay) {
    return {
      googleId: evt.id,
      calendarId,
      summary: evt.summary ?? null,
      description: evt.description ?? null,
      location: evt.location ?? null,
      startAt: null,
      endAt: null,
      allDay: true,
      startDateKey: parseDateOnly(evt.start.date as string),
      // Fim do Google é exclusivo — preservar (não subtrair 1 dia).
      endDateKey: parseDateOnly(evt.end.date as string),
      timeZone: evt.start.timeZone ?? tz,
      recurringEventId: evt.recurringEventId ?? null,
      status: normalizeStatus(evt.status),
      etag: evt.etag ?? null,
      updatedAt: evt.updated ? Date.parse(evt.updated) : Date.now(),
    };
  }

  const startIso = evt.start.dateTime as string;
  const endIso = evt.end.dateTime as string;
  const endDayKey = toDateKey(endIso, tz);

  return {
    googleId: evt.id,
    calendarId,
    summary: evt.summary ?? null,
    description: evt.description ?? null,
    location: evt.location ?? null,
    startAt: Date.parse(startIso),
    endAt: Date.parse(endIso),
    allDay: false,
    startDateKey: toDateKey(startIso, tz),
    // +1 dia: endDateKey é exclusivo na cache (ver cabeçalho).
    endDateKey: addDaysToKey(endDayKey, 1),
    timeZone: evt.start.timeZone ?? tz,
    recurringEventId: evt.recurringEventId ?? null,
    status: normalizeStatus(evt.status),
    etag: evt.etag ?? null,
    updatedAt: evt.updated ? Date.parse(evt.updated) : Date.now(),
  };
}

export { addDaysToKey };
