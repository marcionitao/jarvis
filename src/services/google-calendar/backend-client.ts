// src/services/google-calendar/backend-client.ts
// Task 3 (Google Calendar Sync §28): cliente do backend mínimo (Cloudflare Worker)
// que troca o serverAuthCode por tokens e renova o access token.
// Funções puras (fetch injectável) para serem testáveis sem rede.

import type { GoogleTokens } from './token-store';

export interface BackendDeps {
  backendUrl: string;
  fetchImpl?: typeof fetch;
}

export interface RefreshedToken {
  accessToken: string;
  expiresAt: number;
}

async function postJson<T>(
  url: string,
  body: unknown,
  fetchImpl: typeof fetch,
): Promise<T> {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Backend respondeu ${res.status}`);
  }

  return (await res.json()) as T;
}

export async function exchangeCode(
  serverAuthCode: string,
  deps: BackendDeps,
): Promise<GoogleTokens> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  return postJson<GoogleTokens>(
    `${deps.backendUrl}/auth/google/exchange`,
    { serverAuthCode },
    fetchImpl,
  );
}

export async function refreshAccessToken(
  refreshToken: string,
  deps: BackendDeps,
): Promise<RefreshedToken> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  return postJson<RefreshedToken>(
    `${deps.backendUrl}/auth/google/refresh`,
    { refreshToken },
    fetchImpl,
  );
}
