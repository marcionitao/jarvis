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

export interface GoogleEventBody {
  summary: string;
  description?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
}

export interface TaskForCalendar {
  title: string;
  description?: string | null;
  dueDate: number | null;
  dueTime: number | null;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function dateStringFromKey(key: number): string {
  const year = Math.floor(key / 10000);
  const month = Math.floor((key % 10000) / 100);
  const day = key % 100;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

// Offset (minutos) do fuso no instante dado (positivo a leste de UTC).
function offsetMinutesAt(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return Math.round((asUtc - date.getTime()) / 60000);
}

// Converte uma hora de parede no fuso ativo para o instante UTC correspondente.
function wallTimeToInstant(dayKey: number, minutes: number, tz: string): Date {
  const year = Math.floor(dayKey / 10000);
  const month = Math.floor((dayKey % 10000) / 100) - 1;
  const day = dayKey % 100;
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  const guess = Date.UTC(year, month, day, hour, minute, 0);
  const firstOffset = offsetMinutesAt(new Date(guess), tz);
  let instant = new Date(guess - firstOffset * 60000);
  // 2.ª passagem: corrige mudanças de offset (DST) no próprio dia.
  const secondOffset = offsetMinutesAt(instant, tz);
  instant = new Date(guess - secondOffset * 60000);
  return instant;
}

function isoWithOffset(instant: Date, tz: string): string {
  const offset = offsetMinutesAt(instant, tz);
  const local = new Date(instant.getTime() + offset * 60000);
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return (
    `${local.getUTCFullYear()}-${pad2(local.getUTCMonth() + 1)}-${pad2(local.getUTCDate())}` +
    `T${pad2(local.getUTCHours())}:${pad2(local.getUTCMinutes())}:00` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  );
}

// Task 13: tarefa → evento Google. All-day se não tem hora; timed +1h.
export function mapTaskToGoogleEvent(task: TaskForCalendar, tz: string): GoogleEventBody {
  if (task.dueDate === null) {
    throw new Error('Tarefa sem dueDate não pode ser enviada para o Google Calendar.');
  }

  const description = task.description?.trim() ? task.description : undefined;

  if (task.dueTime === null) {
    return {
      summary: task.title,
      ...(description ? { description } : {}),
      start: { date: dateStringFromKey(task.dueDate) },
      end: { date: dateStringFromKey(addDaysToKey(task.dueDate, 1)) },
    };
  }

  const startInstant = wallTimeToInstant(task.dueDate, task.dueTime, tz);
  const endInstant = new Date(startInstant.getTime() + 60 * 60 * 1000);

  return {
    summary: task.title,
    ...(description ? { description } : {}),
    start: { dateTime: isoWithOffset(startInstant, tz), timeZone: tz },
    end: { dateTime: isoWithOffset(endInstant, tz), timeZone: tz },
  };
}

export { addDaysToKey };
