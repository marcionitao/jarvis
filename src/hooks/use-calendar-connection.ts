// src/hooks/use-calendar-connection.ts
// Task 12 (Google Calendar Sync §28): ligação à conta Google.
// O sign-in nativo devolve um serverAuthCode; o backend troca-o por tokens
// (o client_secret nunca vive na app). Tokens ficam no secure-store.

import { useCallback, useEffect, useState } from 'react';
import { useDB } from '@/state/db.context';
import {
  configureGoogleSignIn,
  getBackendUrl,
  signInWithGoogle,
} from '@/services/google-calendar/auth';
import { exchangeCode } from '@/services/google-calendar/backend-client';
import {
  clearTokens,
  loadTokens,
  saveTokens,
  type GoogleTokens,
} from '@/services/google-calendar/token-store';
import { pullCalendars } from '@/services/google-calendar/sync.service';

export interface CalendarConnectionState {
  connected: boolean;
  email: string | null;
  loading: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  syncNow: () => Promise<void>;
}

function toMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function useCalendarConnection(): CalendarConnectionState {
  const { db } = useDB();
  const [tokens, setTokens] = useState<GoogleTokens | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadTokens()
      .then((stored) => {
        if (active) setTokens(stored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    try {
      configureGoogleSignIn();
      const serverAuthCode = await signInWithGoogle();
      const next = await exchangeCode(serverAuthCode, { backendUrl: getBackendUrl() });
      await saveTokens(next);
      setTokens(next);
      if (db) await pullCalendars(db);
    } catch (err) {
      setError(toMessage(err));
    }
  }, [db]);

  const disconnect = useCallback(async () => {
    await clearTokens();
    setTokens(null);
    setError(null);
  }, []);

  const syncNow = useCallback(async () => {
    if (!db) return;
    setError(null);
    try {
      await pullCalendars(db);
    } catch (err) {
      setError(toMessage(err));
    }
  }, [db]);

  return {
    connected: tokens !== null,
    email: tokens?.email ?? null,
    loading,
    error,
    connect,
    disconnect,
    syncNow,
  };
}
