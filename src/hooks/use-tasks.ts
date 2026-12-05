// src/hooks/use-tasks.ts
// Hooks de query para tarefas. Todos partilham a base useQuery.

import { useCallback } from 'react';
import * as tasksRepo from '@/repositories/tasks.repo';
import type { TaskDTO, TaskWithProject } from '@/repositories/tasks.repo';
import { useQuery, type QueryState } from './use-query';
import { useUIPrefs, type TaskRange } from '@/state/ui-prefs.context';

export function useTodayTasks(): QueryState<TaskWithProject[]> {
  const { showCompleted } = useUIPrefs();
  const fetcher = useCallback(
    (db: Parameters<typeof tasksRepo.listToday>[0]) =>
      tasksRepo.listToday(db, new Date(), showCompleted),
    [showCompleted]
  );
  return useQuery<TaskWithProject[]>(fetcher, ['tasks:changed'], showCompleted);
}

// Tarefas de hoje ou dos próximos N dias (inclui atrasadas).
export function useTaskRangeTasks(range: TaskRange): QueryState<TaskWithProject[]> {
  const { showCompleted } = useUIPrefs();
  const days = range === 'today' ? 0 : range === 'week' ? 6 : 14;
  const fetcher = useCallback(
    (db: Parameters<typeof tasksRepo.listNextDays>[0]) =>
      tasksRepo.listNextDays(db, new Date(), days, showCompleted),
    [days, showCompleted]
  );
  return useQuery<TaskWithProject[]>(fetcher, ['tasks:changed'], `${range}:${showCompleted}`);
}

export function useUpcomingTasks(days: number = 7): QueryState<TaskWithProject[]> {
  const fetcher = useCallback(
    (db: Parameters<typeof tasksRepo.listUpcoming>[0]) =>
      tasksRepo.listUpcoming(db, new Date(), days),
    [days]
  );
  return useQuery<TaskWithProject[]>(fetcher, ['tasks:changed'], days);
}

export function useProjectTasks(projectId: string | null): QueryState<TaskWithProject[]> {
  const fetcher = useCallback(
    (db: Parameters<typeof tasksRepo.listByProject>[0]) =>
      tasksRepo.listByProject(db, projectId),
    [projectId]
  );
  return useQuery<TaskWithProject[]>(fetcher, ['tasks:changed'], projectId);
}

export function useTask(id: string | null): QueryState<TaskDTO | null> {
  const fetcher = useCallback(
    async (db: Parameters<typeof tasksRepo.getById>[0]) =>
      id ? tasksRepo.getById(db, id) : null,
    [id]
  );
  return useQuery<TaskDTO | null>(fetcher, ['tasks:changed'], id);
}