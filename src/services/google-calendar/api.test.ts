// src/services/google-calendar/api.test.ts
// Task 8 (Google Calendar Sync §28): cliente da Google Calendar API.
// Mock de fetch — sem rede. Cobre paginação e 410 (sync token expirado).

import { describe, it, expect } from 'vitest';
import {
  listCalendarList,
  listEventsFull,
  listEventsIncremental,
  listEventsRange,
  insertEvent,
  patchEvent,
  deleteEvent,
  EventNotFound,
  SyncTokenExpired,
} from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

interface Call {
  url: string;
  headers: Record<string, string>;
}

function mockFetch(pages: Array<{ body: unknown; status?: number }>): {
  fetchImpl: typeof fetch;
  calls: Call[];
} {
  const calls: Call[] = [];
  let i = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({
      url: String(url),
      headers: (init.headers ?? {}) as Record<string, string>,
    });
    const page = pages[i++] ?? { body: {} };
    return jsonResponse(page.body, page.status ?? 200);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const deps = (fetchImpl: typeof fetch) => ({
  fetchImpl,
  getAccessToken: async () => 'access-1',
});

describe('google calendar api', () => {
  it('listCalendarList devolve os calendários do utilizador', async () => {
    const { fetchImpl, calls } = mockFetch([
      {
        body: {
          items: [
            { id: 'primary', summary: 'Eu', primary: true, timeZone: 'Europe/Lisbon' },
            { id: 'holidays#pt', summary: 'Feriados', accessRole: 'reader' },
          ],
        },
      },
    ]);

    const list = await listCalendarList(deps(fetchImpl));

    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('primary');
    expect(calls[0].url).toContain('/users/me/calendarList');
    expect(calls[0].headers.Authorization).toBe('Bearer access-1');
  });

  it('listEventsFull pagina e devolve items + nextSyncToken da última página', async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { items: [{ id: 'a' }], nextPageToken: 'p2' } },
      { body: { items: [{ id: 'b' }], nextSyncToken: 'sync-final' } },
    ]);

    const result = await listEventsFull(
      'primary',
      '2026-01-01T00:00:00Z',
      '2027-01-01T00:00:00Z',
      deps(fetchImpl),
    );

    expect(result.items.map((e) => e.id)).toEqual(['a', 'b']);
    expect(result.nextSyncToken).toBe('sync-final');
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toContain('/calendars/primary/events');
    expect(calls[0].url).toContain('singleEvents=true');
    expect(calls[0].url).toContain('orderBy=startTime');
    expect(calls[1].url).toContain('pageToken=p2');
  });

  it('listEventsIncremental usa syncToken e pagina', async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { items: [{ id: 'c' }], nextPageToken: 'p2' } },
      { body: { items: [{ id: 'd' }], nextSyncToken: 'sync-2' } },
    ]);

    const result = await listEventsIncremental('primary', 'sync-1', deps(fetchImpl));

    expect(result.items.map((e) => e.id)).toEqual(['c', 'd']);
    expect(result.nextSyncToken).toBe('sync-2');
    expect(calls[0].url).toContain('syncToken=sync-1');
    expect(calls[0].url).not.toContain('orderBy=');
  });

  it('listEventsIncremental lança SyncTokenExpired em 410', async () => {
    const { fetchImpl } = mockFetch([{ body: { error: { code: 410 } }, status: 410 }]);

    await expect(
      listEventsIncremental('primary', 'velho', deps(fetchImpl)),
    ).rejects.toBeInstanceOf(SyncTokenExpired);
  });

  it('listEventsRange devolve os items (sem syncToken)', async () => {
    const { fetchImpl } = mockFetch([
      { body: { items: [{ id: 'x' }, { id: 'y' }], nextPageToken: 'p2' } },
      { body: { items: [{ id: 'z' }] } },
    ]);

    const items = await listEventsRange(
      'primary',
      '2026-06-01T00:00:00Z',
      '2026-07-01T00:00:00Z',
      deps(fetchImpl),
    );

    expect(items.map((e) => e.id)).toEqual(['x', 'y', 'z']);
  });

  it('erro HTTP diferente de 410 lança com o status', async () => {
    const { fetchImpl } = mockFetch([{ body: { error: 'boom' }, status: 500 }]);

    await expect(
      listEventsFull('primary', 'a', 'b', deps(fetchImpl)),
    ).rejects.toThrow(/500/);
  });
});

describe('google calendar api — push', () => {
  it('insertEvent POSTa o corpo e devolve o evento criado', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), method: init.method, body: String(init.body) });
      return jsonResponse({ id: 'novo-1' });
    }) as unknown as typeof fetch;

    const body = {
      summary: 'X',
      start: { date: '2026-06-03' },
      end: { date: '2026-06-04' },
    };
    const result = await insertEvent('primary', body, deps(fetchImpl));

    expect(result.id).toBe('novo-1');
    expect(calls[0].url).toContain('/calendars/primary/events');
    expect(calls[0].method).toBe('POST');
    expect(JSON.parse(calls[0].body as string)).toEqual(body);
  });

  it('patchEvent faz PATCH no evento', async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), method: init.method });
      return jsonResponse({ id: 'evt-1' });
    }) as unknown as typeof fetch;

    await patchEvent('primary', 'evt-1', { summary: 'Y' }, deps(fetchImpl));

    expect(calls[0].url).toContain('/calendars/primary/events/evt-1');
    expect(calls[0].method).toBe('PATCH');
  });

  it('patchEvent lança EventNotFound em 404', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ error: { code: 404 } }, 404)) as unknown as typeof fetch;

    await expect(
      patchEvent('primary', 'evt-1', { summary: 'Y' }, deps(fetchImpl)),
    ).rejects.toBeInstanceOf(EventNotFound);
  });

  it('deleteEvent faz DELETE e aceita 204', async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), method: init.method });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    await deleteEvent('primary', 'evt-1', deps(fetchImpl));

    expect(calls[0].url).toContain('/calendars/primary/events/evt-1');
    expect(calls[0].method).toBe('DELETE');
  });
});
