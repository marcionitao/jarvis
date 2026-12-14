// src/services/google-calendar/backend-client.test.ts
// Task 3 (Google Calendar Sync §28): cliente do backend (exchange + refresh).

import { describe, it, expect } from 'vitest';
import { exchangeCode, refreshAccessToken } from './backend-client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('backend-client', () => {
  it('exchangeCode POSTa o serverAuthCode e devolve os tokens', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: String(init.body) });
      return jsonResponse({
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: 123,
        email: 'e@x.com',
      });
    }) as unknown as typeof fetch;

    const tokens = await exchangeCode('the-code', { backendUrl: 'https://api.test', fetchImpl });

    expect(tokens).toEqual({ accessToken: 'a', refreshToken: 'r', expiresAt: 123, email: 'e@x.com' });
    expect(calls[0].url).toBe('https://api.test/auth/google/exchange');
    expect(JSON.parse(calls[0].body)).toEqual({ serverAuthCode: 'the-code' });
  });

  it('refreshAccessToken POSTa o refreshToken e devolve accessToken + expiresAt', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: String(init.body) });
      return jsonResponse({ accessToken: 'a2', expiresAt: 456 });
    }) as unknown as typeof fetch;

    const result = await refreshAccessToken('refresh-1', {
      backendUrl: 'https://api.test',
      fetchImpl,
    });

    expect(result).toEqual({ accessToken: 'a2', expiresAt: 456 });
    expect(calls[0].url).toBe('https://api.test/auth/google/refresh');
    expect(JSON.parse(calls[0].body)).toEqual({ refreshToken: 'refresh-1' });
  });

  it('lança erro com o status quando o backend falha', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ error: 'invalid_grant' }, 400)) as unknown as typeof fetch;

    await expect(
      exchangeCode('bad', { backendUrl: 'https://api.test', fetchImpl }),
    ).rejects.toThrow(/400/);
  });
});
