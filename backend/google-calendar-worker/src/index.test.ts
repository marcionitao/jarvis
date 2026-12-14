// backend/google-calendar-worker/src/index.test.ts
// Task 1 (Google Calendar Sync §28): backend mínimo de troca/refresh de tokens.
// TDD: estes testes falham antes de existir `./index`.

import { describe, it, expect, vi } from 'vitest';
import { handleExchange, handleRefresh, handleRequest, type Env } from './index';

const env: Env = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = btoa(JSON.stringify(payload));
  return `header.${b64}.signature`;
}

describe('google-calendar-worker — exchange', () => {
  it('troca o serverAuthCode por access/refresh tokens e email', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        expires_in: 3600,
        id_token: fakeJwt({ email: 'user@example.com' }),
      }),
    ) as unknown as typeof fetch;

    const res = await handleExchange(
      { serverAuthCode: 'server-code' },
      { fetchImpl, clientId: 'id', clientSecret: 'secret', now: () => 1_000 },
    );

    expect(res.accessToken).toBe('access-1');
    expect(res.refreshToken).toBe('refresh-1');
    expect(res.email).toBe('user@example.com');
    expect(res.expiresAt).toBe(1_000 + 3_600_000);
  });

  it('envia grant_type=authorization_code e o code ao endpoint do Google', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: String(init.body) });
      return jsonResponse({ access_token: 'a', refresh_token: 'r', expires_in: 60 });
    }) as unknown as typeof fetch;

    await handleExchange(
      { serverAuthCode: 'the-code' },
      { fetchImpl, clientId: 'id', clientSecret: 'secret' },
    );

    expect(calls[0].url).toBe('https://oauth2.googleapis.com/token');
    expect(calls[0].body).toContain('grant_type=authorization_code');
    expect(calls[0].body).toContain('code=the-code');
    expect(calls[0].body).toContain('client_id=id');
    expect(calls[0].body).toContain('client_secret=secret');
  });

  it('lança erro quando o Google devolve status != 200', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ error: 'invalid_grant' }, 400)) as unknown as typeof fetch;

    await expect(
      handleExchange(
        { serverAuthCode: 'bad' },
        { fetchImpl, clientId: 'id', clientSecret: 'secret' },
      ),
    ).rejects.toThrow(/400/);
  });
});

describe('google-calendar-worker — refresh', () => {
  it('devolve um novo access token e expiresAt', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ access_token: 'access-2', expires_in: 1800 })) as unknown as typeof fetch;

    const res = await handleRefresh(
      { refreshToken: 'refresh-1' },
      { fetchImpl, clientId: 'id', clientSecret: 'secret', now: () => 5_000 },
    );

    expect(res.accessToken).toBe('access-2');
    expect(res.expiresAt).toBe(5_000 + 1_800_000);
  });
});

describe('google-calendar-worker — router', () => {
  it('POST /auth/google/exchange responde 200 com JSON', async () => {
    const fetchImpl = (async () =>
      jsonResponse({
        access_token: 'a',
        refresh_token: 'r',
        expires_in: 60,
      })) as unknown as typeof fetch;

    const req = new Request('https://worker.test/auth/google/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serverAuthCode: 'code' }),
    });

    const res = await handleRequest(req, env, fetchImpl);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ accessToken: 'a', refreshToken: 'r' });
  });

  it('rota desconhecida responde 404', async () => {
    const req = new Request('https://worker.test/unknown', { method: 'POST' });
    const res = await handleRequest(
      req,
      env,
      (async () => jsonResponse({})) as unknown as typeof fetch,
    );
    expect(res.status).toBe(404);
  });

  it('método errado no endpoint conhecido responde 405', async () => {
    const req = new Request('https://worker.test/auth/google/exchange', { method: 'GET' });
    const res = await handleRequest(
      req,
      env,
      (async () => jsonResponse({})) as unknown as typeof fetch,
    );
    expect(res.status).toBe(405);
  });
});
