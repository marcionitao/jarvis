// src/services/google-calendar/token-store.test.ts
// Task 2 (Google Calendar Sync §28): persistência de tokens no secure-store.

import { describe, it, expect, beforeEach, vi } from 'vitest';

const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }));

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(async (key: string, value: string) => {
    store.set(key, value);
  }),
  getItemAsync: vi.fn(async (key: string) => store.get(key) ?? null),
  deleteItemAsync: vi.fn(async (key: string) => {
    store.delete(key);
  }),
}));

import {
  saveTokens,
  loadTokens,
  clearTokens,
  isExpired,
  type GoogleTokens,
} from './token-store';

const tokens: GoogleTokens = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 1_000,
  email: 'user@example.com',
};

beforeEach(() => {
  store.clear();
});

describe('token-store', () => {
  it('guarda e lê os tokens (roundtrip)', async () => {
    await saveTokens(tokens);
    expect(await loadTokens()).toEqual(tokens);
  });

  it('devolve null quando não há tokens guardados', async () => {
    expect(await loadTokens()).toBeNull();
  });

  it('clearTokens remove os tokens guardados', async () => {
    await saveTokens(tokens);
    await clearTokens();
    expect(await loadTokens()).toBeNull();
  });

  it('isExpired compara now com expiresAt', () => {
    expect(isExpired(tokens, 999)).toBe(false);
    expect(isExpired(tokens, 1_000)).toBe(true);
    expect(isExpired(tokens, 1_001)).toBe(true);
  });
});
