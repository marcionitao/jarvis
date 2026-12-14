// src/hooks/use-active-timezone.ts
// Task 5 (Google Calendar Sync §28): timezone ativo do utilizador, com
// setter persistido. Toda a UI/exports de calendário lê daqui.

import { useCallback } from 'react';
import * as usersRepo from '@/repositories/users.repo';
import type { ActiveTimezone } from '@/repositories/users.repo';
import { useQuery } from './use-query';
import { useMutation } from './use-mutation';
import type { JarvisDB } from '@/db/client';

export interface ActiveTimezoneState {
  timezone: ActiveTimezone;
  loading: boolean;
  setTimezone: (tz: ActiveTimezone) => Promise<void>;
}

export function useActiveTimezone(): ActiveTimezoneState {
  const fetcher = useCallback((db: JarvisDB) => usersRepo.getTimezone(db), []);
  const query = useQuery<ActiveTimezone>(fetcher, ['users:changed']);
  const { mutate } = useMutation<[ActiveTimezone], void>('users:changed', (db, tz) =>
    usersRepo.setTimezone(db, tz),
  );

  const setTimezone = useCallback(
    async (tz: ActiveTimezone) => {
      await mutate(tz);
    },
    [mutate],
  );

  return {
    timezone: query.data ?? 'Europe/Lisbon',
    loading: query.loading,
    setTimezone,
  };
}
