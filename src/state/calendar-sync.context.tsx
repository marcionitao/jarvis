// src/state/calendar-sync.context.tsx
// Task 15 (Google Calendar Sync §28): dispara o sync Google Calendar
// no arranque, ao voltar ao foreground e quando as tarefas mudam.
// Expõe estado para os banners (idle/syncing/error/offline).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useDB } from '@/state/db.context';
import { eventBus } from '@/hooks/event-bus';
import { AuthReconnectRequired } from '@/services/google-calendar/auth';
import { clearTokens, loadTokens } from '@/services/google-calendar/token-store';
import { pullCalendars, reconcileTasks } from '@/services/google-calendar/sync.service';

export type CalendarSyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface CalendarSyncContextValue {
  status: CalendarSyncStatus;
  lastSyncedAt: number | null;
  syncNow: () => Promise<void>;
}

const CalendarSyncContext = createContext<CalendarSyncContextValue | null>(null);

function isOfflineError(err: unknown): boolean {
  return err instanceof TypeError || /network|fetch/i.test(String(err));
}

export function CalendarSyncProvider({ children }: { children: ReactNode }) {
  const { db } = useDB();
  const [status, setStatus] = useState<CalendarSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const syncNow = useCallback(async () => {
    if (!db || running.current) return;
    running.current = true;
    setStatus('syncing');

    try {
      const tokens = await loadTokens();
      if (!tokens) {
        if (mounted.current) setStatus('idle');
        return;
      }

      await pullCalendars(db);
      await reconcileTasks(db);

      if (!mounted.current) return;
      setLastSyncedAt(Date.now());
      setStatus('idle');
    } catch (err) {
      // Refresh token inválido/revogado → limpar e pedir reconexão.
      if (err instanceof AuthReconnectRequired) {
        await clearTokens();
        if (mounted.current) setStatus('error');
      } else if (mounted.current) {
        setStatus(isOfflineError(err) ? 'offline' : 'error');
      }
    } finally {
      running.current = false;
    }
  }, [db]);

  useEffect(() => {
    void syncNow();
  }, [syncNow]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncNow();
    });
    return () => subscription.remove();
  }, [syncNow]);

  useEffect(() => eventBus.on('tasks:changed', () => void syncNow()), [syncNow]);

  return (
    <CalendarSyncContext.Provider value={{ status, lastSyncedAt, syncNow }}>
      {children}
    </CalendarSyncContext.Provider>
  );
}

export function useCalendarSync(): CalendarSyncContextValue {
  const context = useContext(CalendarSyncContext);
  if (!context) {
    throw new Error('useCalendarSync deve ser usado dentro de <CalendarSyncProvider>.');
  }
  return context;
}
