// @vitest-environment happy-dom
// src/state/calendar-sync.context.test.tsx
// Task 15 (Google Calendar Sync §28): disparo de sync + estado para banners.

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  tokens: null as null | { accessToken: string; refreshToken: string; expiresAt: number; email: string },
  listeners: [] as Array<(state: string) => void>,
  // Referência estável: um `db` novo a cada render recria `syncNow` (loop infinito).
  dbContext: { db: {}, ready: true },
  clearTokens: vi.fn(async () => {
    mocks.tokens = null;
  }),
}));

vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.listeners.push(listener);
      return { remove: () => {} };
    },
  },
}));

vi.mock('@/state/db.context', () => ({
  useDB: () => mocks.dbContext,
}));

vi.mock('@/services/google-calendar/token-store', () => ({
  loadTokens: vi.fn(async () => mocks.tokens),
  clearTokens: mocks.clearTokens,
}));

vi.mock('@/services/google-calendar/auth', () => ({
  AuthReconnectRequired: class AuthReconnectRequired extends Error {},
}));

vi.mock('@/services/google-calendar/sync.service', () => ({
  pullCalendars: vi.fn(async () => undefined),
  reconcileTasks: vi.fn(async () => undefined),
  flushPushQueue: vi.fn(async () => undefined),
}));

import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { CalendarSyncProvider, useCalendarSync } from './calendar-sync.context';
import { AuthReconnectRequired } from '@/services/google-calendar/auth';
import { pullCalendars, reconcileTasks } from '@/services/google-calendar/sync.service';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type SyncValue = ReturnType<typeof useCalendarSync>;

interface RenderedProvider {
  value: SyncValue;
  unmount: () => void;
}

async function renderProvider(): Promise<RenderedProvider> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let value!: SyncValue;
  function Probe() {
    value = useCalendarSync();
    return null;
  }
  await act(async () => {
    root.render(
      <CalendarSyncProvider>
        <Probe />
      </CalendarSyncProvider>,
    );
  });
  return {
    get value() {
      return value;
    },
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

beforeEach(() => {
  mocks.tokens = {
    accessToken: 'a',
    refreshToken: 'r',
    expiresAt: 9_999,
    email: 'user@example.com',
  };
  mocks.listeners = [];
  vi.clearAllMocks();
  mocks.clearTokens.mockImplementation(async () => {
    mocks.tokens = null;
  });
});

describe('CalendarSyncProvider', () => {
  it('sem conta ligada não chama a API', async () => {
    mocks.tokens = null;
    const rendered = await renderProvider();

    expect(pullCalendars).not.toHaveBeenCalled();
    expect(rendered.value.status).toBe('idle');
    rendered.unmount();
  });

  it('no arranque faz pull + reconciliação e marca lastSyncedAt', async () => {
    const rendered = await renderProvider();

    expect(pullCalendars).toHaveBeenCalledTimes(1);
    expect(reconcileTasks).toHaveBeenCalledTimes(1);
    expect(rendered.value.status).toBe('idle');
    expect(rendered.value.lastSyncedAt).toBeTypeOf('number');
    rendered.unmount();
  });

  it('invalid_grant / reconexão necessária → status error e tokens limpos', async () => {
    vi.mocked(pullCalendars).mockRejectedValueOnce(new AuthReconnectRequired());

    const rendered = await renderProvider();

    expect(mocks.clearTokens).toHaveBeenCalledTimes(1);
    expect(mocks.tokens).toBeNull();
    expect(rendered.value.status).toBe('error');
    rendered.unmount();
  });

  it('foreground (AppState active) dispara novo sync', async () => {
    const rendered = await renderProvider();
    expect(pullCalendars).toHaveBeenCalledTimes(1);

    await act(async () => {
      for (const listener of mocks.listeners) listener('active');
    });

    expect(pullCalendars).toHaveBeenCalledTimes(2);
    rendered.unmount();
  });
});
