// src/services/google-calendar/api.ts
// Task 8 (Google Calendar Sync §28): cliente REST da Google Calendar API.
// `ensureValidAccessToken` é importado lazily para os testes node poderem
// injectar `fetchImpl`/`getAccessToken` sem carregar módulos nativos.

import type { GoogleEvent, GoogleEventBody } from './mapper';

const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const MAX_RESULTS = '2500';

export interface GoogleCalendarListEntry {
  id: string;
  summary?: string;
  description?: string;
  color?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  timeZone?: string;
  accessRole?: string;
  selected?: boolean;
}

interface EventsListResponse {
  items?: GoogleEvent[];
  nextPageToken?: string;
  nextSyncToken?: string;
}

export interface ApiDeps {
  fetchImpl?: typeof fetch;
  getAccessToken?: () => Promise<string>;
}

/** Sync token inválido/expirado (HTTP 410) → full sync obrigatório. */
export class SyncTokenExpired extends Error {
  constructor() {
    super('Sync token do Google expirou (410) — é necessário full sync.');
    this.name = 'SyncTokenExpired';
  }
}

/** Evento já não existe no Google (HTTP 404) — Jarvis deve limpar o link e recriar. */
export class EventNotFound extends Error {
  constructor() {
    super('Evento não existe no Google Calendar (404).');
    this.name = 'EventNotFound';
  }
}

async function defaultAccessToken(): Promise<string> {
  const { ensureValidAccessToken } = await import('./auth');
  return ensureValidAccessToken();
}

async function authHeaders(deps: ApiDeps): Promise<Record<string, string>> {
  const token = deps.getAccessToken
    ? await deps.getAccessToken()
    : await defaultAccessToken();
  return { Authorization: `Bearer ${token}` };
}

async function getJson<T>(
  url: string,
  deps: ApiDeps,
  allow410: boolean = false,
): Promise<T> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const res = await fetchImpl(url, { headers: await authHeaders(deps) });

  if (res.status === 410 && allow410) {
    throw new SyncTokenExpired();
  }
  if (!res.ok) {
    throw new Error(`Google Calendar API respondeu ${res.status}`);
  }

  return (await res.json()) as T;
}

function eventsUrl(calendarId: string, params: Record<string, string>): string {
  const query = new URLSearchParams({ maxResults: MAX_RESULTS, ...params });
  return `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?${query.toString()}`;
}

export async function listCalendarList(deps: ApiDeps = {}): Promise<GoogleCalendarListEntry[]> {
  const items: GoogleCalendarListEntry[] = [];
  let pageToken: string | undefined;

  do {
    const query = new URLSearchParams({ maxResults: MAX_RESULTS });
    if (pageToken) query.set('pageToken', pageToken);

    const page = await getJson<{ items?: GoogleCalendarListEntry[]; nextPageToken?: string }>(
      `${CALENDAR_API}/users/me/calendarList?${query.toString()}`,
      deps,
    );
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);

  return items;
}

// Full sync: janela fixa, eventos expandidos e ordenados por início.
export async function listEventsFull(
  calendarId: string,
  timeMin: string,
  timeMax: string,
  deps: ApiDeps = {},
): Promise<{ items: GoogleEvent[]; nextSyncToken: string }> {
  const items: GoogleEvent[] = [];
  let pageToken: string | undefined;
  let nextSyncToken = '';

  do {
    const params: Record<string, string> = {
      singleEvents: 'true',
      orderBy: 'startTime',
      timeMin,
      timeMax,
    };
    if (pageToken) params.pageToken = pageToken;

    const page = await getJson<EventsListResponse>(eventsUrl(calendarId, params), deps);
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
    if (page.nextSyncToken) nextSyncToken = page.nextSyncToken;
  } while (pageToken);

  return { items, nextSyncToken };
}

// Incremental: apenas syncToken (orderBy/timeMin são inválidos com syncToken).
export async function listEventsIncremental(
  calendarId: string,
  syncToken: string,
  deps: ApiDeps = {},
): Promise<{ items: GoogleEvent[]; nextSyncToken: string }> {
  const items: GoogleEvent[] = [];
  let pageToken: string | undefined;
  let nextSyncToken = '';

  do {
    const params: Record<string, string> = { syncToken };
    if (pageToken) params.pageToken = pageToken;

    const page = await getJson<EventsListResponse>(eventsUrl(calendarId, params), deps, true);
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
    if (page.nextSyncToken) nextSyncToken = page.nextSyncToken;
  } while (pageToken);

  return { items, nextSyncToken };
}

// Leitura on-demand de um intervalo (mês visível), sem tocar no syncToken.
async function sendJson<T>(
  url: string,
  method: 'POST' | 'PATCH',
  body: GoogleEventBody | Partial<GoogleEventBody>,
  deps: ApiDeps,
): Promise<T> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const res = await fetchImpl(url, {
    method,
    headers: {
      ...(await authHeaders(deps)),
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (res.status === 404) throw new EventNotFound();
  if (!res.ok) throw new Error(`Google Calendar API respondeu ${res.status}`);

  return (await res.json()) as T;
}

export async function insertEvent(
  calendarId: string,
  body: GoogleEventBody,
  deps: ApiDeps = {},
): Promise<{ id: string }> {
  return sendJson<{ id: string }>(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events`,
    'POST',
    body,
    deps,
  );
}

export async function patchEvent(
  calendarId: string,
  eventId: string,
  body: Partial<GoogleEventBody>,
  deps: ApiDeps = {},
): Promise<{ id: string }> {
  return sendJson<{ id: string }>(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    'PATCH',
    body,
    deps,
  );
}

export async function deleteEvent(
  calendarId: string,
  eventId: string,
  deps: ApiDeps = {},
): Promise<void> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const res = await fetchImpl(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE', headers: await authHeaders(deps) },
  );

  if (res.status === 404) throw new EventNotFound();
  if (!res.ok) throw new Error(`Google Calendar API respondeu ${res.status}`);
}

export async function listEventsRange(
  calendarId: string,
  timeMin: string,
  timeMax: string,
  deps: ApiDeps = {},
): Promise<GoogleEvent[]> {
  const items: GoogleEvent[] = [];
  let pageToken: string | undefined;

  do {
    const params: Record<string, string> = {
      singleEvents: 'true',
      orderBy: 'startTime',
      timeMin,
      timeMax,
    };
    if (pageToken) params.pageToken = pageToken;

    const page = await getJson<EventsListResponse>(eventsUrl(calendarId, params), deps);
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);

  return items;
}
