// backend/google-calendar-worker/src/index.ts
// Task 1 (Google Calendar Sync §28): backend mínimo (Cloudflare Worker) que troca
// um serverAuthCode do Google Sign-In por tokens e renova o access token.
// O `client_secret` vive apenas nas env vars do Worker — nunca no app.

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export interface Env {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
}

export interface ExchangeBody {
  serverAuthCode: string;
}

export interface RefreshBody {
  refreshToken: string;
}

export interface HandleDeps {
  fetchImpl: typeof fetch;
  clientId: string;
  clientSecret: string;
  now?: () => number;
}

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
}

export interface RefreshResult {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number | string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function postToken(
  params: Record<string, string>,
  deps: HandleDeps,
): Promise<GoogleTokenResponse> {
  const res = await deps.fetchImpl(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });

  if (!res.ok) {
    throw new Error(`Google token endpoint respondeu ${res.status}`);
  }

  return (await res.json()) as GoogleTokenResponse;
}

function expiresAtFrom(expiresIn: number | string | undefined, deps: HandleDeps): number {
  const now = deps.now ? deps.now() : Date.now();
  const seconds = Number(expiresIn ?? 0);
  return now + seconds * 1000;
}

export async function handleExchange(
  body: ExchangeBody,
  deps: HandleDeps,
): Promise<TokenExchangeResult> {
  const data = await postToken(
    {
      grant_type: 'authorization_code',
      code: body.serverAuthCode,
      client_id: deps.clientId,
      client_secret: deps.clientSecret,
    },
    deps,
  );

  const claims = data.id_token ? decodeJwtPayload(data.id_token) : null;
  const email = typeof claims?.email === 'string' ? claims.email : '';

  return {
    accessToken: data.access_token ?? '',
    refreshToken: data.refresh_token ?? '',
    expiresAt: expiresAtFrom(data.expires_in, deps),
    email,
  };
}

export async function handleRefresh(
  body: RefreshBody,
  deps: HandleDeps,
): Promise<RefreshResult> {
  const data = await postToken(
    {
      grant_type: 'refresh_token',
      refresh_token: body.refreshToken,
      client_id: deps.clientId,
      client_secret: deps.clientSecret,
    },
    deps,
  );

  return {
    accessToken: data.access_token ?? '',
    expiresAt: expiresAtFrom(data.expires_in, deps),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function handleRequest(
  request: Request,
  env: Env,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const url = new URL(request.url);
  const deps: HandleDeps = {
    fetchImpl,
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
  };

  const isExchange = url.pathname === '/auth/google/exchange';
  const isRefresh = url.pathname === '/auth/google/refresh';

  if (!isExchange && !isRefresh) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  try {
    if (isExchange) {
      const body = (await request.json()) as ExchangeBody;
      return jsonResponse(await handleExchange(body, deps), 200);
    }
    const body = (await request.json()) as RefreshBody;
    return jsonResponse(await handleRefresh(body, deps), 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown_error';
    return jsonResponse({ error: message }, 502);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
};
