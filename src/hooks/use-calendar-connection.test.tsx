// @vitest-environment happy-dom
// src/hooks/use-calendar-connection.test.tsx
// Task 12 (Google Calendar Sync §28): ligar/desligar a conta Google.

import { describe, it, expect, beforeEach, vi } from 'vitest';

const tokensStore = vi.hoisted(() => ({
  value: null as null | {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    email: string;
  },
}));

vi.mock('@/services/google-calendar/auth', () => ({
  configureGoogleSignIn: vi.fn(),
  getBackendUrl: () => 'https://api.test',
  signInWithGoogle: vi.fn(async () => 'server-code'),
}));

vi.mock('@/services/google-calendar/backend-client', () => ({
  exchangeCode: vi.fn(async () => ({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    expiresAt: 9_999,
    email: 'user@example.com',
  })),
}));

vi.mock('@/services/google-calendar/token-store', () => ({
  loadTokens: vi.fn(async () => tokensStore.value),
  saveTokens: vi.fn(async (t: typeof tokensStore.value) => {
    tokensStore.value = t;
  }),
  clearTokens: vi.fn(async () => {
    tokensStore.value = null;
  }),
  isExpired: () => false,
}));

vi.mock('@/services/google-calendar/sync.service', () => ({
  pullCalendars: vi.fn(async () => undefined),
  ensureMonthCovered: vi.fn(async () => undefined),
}));

vi.mock('@/state/db.context', () => ({
  useDB: () => ({ db: {}, ready: true }),
}));

import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { useCalendarConnection } from './use-calendar-connection';
import { configureGoogleSignIn, signInWithGoogle } from '@/services/google-calendar/auth';
import { exchangeCode } from '@/services/google-calendar/backend-client';
import { clearTokens, saveTokens } from '@/services/google-calendar/token-store';
import { pullCalendars } from '@/services/google-calendar/sync.service';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type HookValue = ReturnType<typeof useCalendarConnection>;

interface RenderedHook {
  value: HookValue;
  unmount: () => void;
}

async function renderHookInAct(): Promise<RenderedHook> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let value!: HookValue;
  function Test() {
    value = useCalendarConnection();
    return null;
  }
  await act(async () => {
    root.render(<Test />);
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
  tokensStore.value = null;
  vi.clearAllMocks();
});

describe('useCalendarConnection', () => {
  it('começa desligado sem tokens guardados', async () => {
    const rendered = await renderHookInAct();
    expect(rendered.value.connected).toBe(false);
    expect(rendered.value.email).toBeNull();
    rendered.unmount();
  });

  it('lê os tokens guardados no arranque', async () => {
    tokensStore.value = {
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: 9_999,
      email: 'guardado@example.com',
    };

    const rendered = await renderHookInAct();

    expect(rendered.value.connected).toBe(true);
    expect(rendered.value.email).toBe('guardado@example.com');
    rendered.unmount();
  });

  it('connect faz sign-in, exchange, guarda tokens e faz pull', async () => {
    const rendered = await renderHookInAct();

    await act(async () => {
      await rendered.value.connect();
    });

    expect(configureGoogleSignIn).toHaveBeenCalledTimes(1);
    expect(signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(exchangeCode).toHaveBeenCalledWith('server-code', { backendUrl: 'https://api.test' });
    expect(saveTokens).toHaveBeenCalledTimes(1);
    expect(pullCalendars).toHaveBeenCalledTimes(1);
    expect(rendered.value.connected).toBe(true);
    expect(rendered.value.email).toBe('user@example.com');
    rendered.unmount();
  });

  it('disconnect limpa os tokens e desliga', async () => {
    tokensStore.value = {
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: 9_999,
      email: 'guardado@example.com',
    };
    const rendered = await renderHookInAct();

    await act(async () => {
      await rendered.value.disconnect();
    });

    expect(clearTokens).toHaveBeenCalledTimes(1);
    expect(rendered.value.connected).toBe(false);
    expect(rendered.value.email).toBeNull();
    rendered.unmount();
  });

  it('syncNow dispara o pull', async () => {
    const rendered = await renderHookInAct();

    await act(async () => {
      await rendered.value.syncNow();
    });

    expect(pullCalendars).toHaveBeenCalledTimes(1);
    rendered.unmount();
  });
});
