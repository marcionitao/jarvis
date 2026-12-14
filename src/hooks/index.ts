// src/hooks/index.ts
// Re-exports públicos da camada de hooks.

export { eventBus } from './event-bus';
export type { EventName, Listener } from './event-bus';

export { useQuery } from './use-query';
export type { QueryState } from './use-query';

export { useMutation } from './use-mutation';
export type { MutationState } from './use-mutation';

export { useTodayTasks, useUpcomingTasks, useProjectTasks, useTask, useTaskRangeTasks } from './use-tasks';
export {
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useToggleComplete,
} from './use-task-mutations';

export {
  useProjects,
  useProject,
  useCreateProject,
  useUpdateProject,
  useArchiveProject,
} from './use-projects';

export {
  useLabels,
  useCreateLabel,
  useUpdateLabel,
  useDeleteLabel,
  useAttachLabel,
  useLabel,
  useLabelTaskCounts,
} from './use-labels';

export { useLabelsForTask } from './use-labels-for-task';

export { useTasksForDate } from './use-tasks-for-date';

export { useTasksForLabel } from './use-tasks-for-label';

export { useTasksForMonth } from './use-tasks-for-month';

export { useTasksSearch } from './use-tasks-search';
export type { SearchFilters } from './use-tasks-search';

export { useActiveTimezone } from './use-active-timezone';
export {
  useCalendarEventsForMonth,
  useCalendarEventsForDate,
} from './use-calendar-events';
export { useCalendarConnection } from './use-calendar-connection';
export type { CalendarConnectionState } from './use-calendar-connection';

export {
  useGoogleCalendars,
  useSetCalendarEnabled,
} from './use-google-calendars';
export type { ActiveTimezoneState } from './use-active-timezone';

export { useDebounce } from './use-debounce';

export { useNotifications } from './use-notifications';
export type { NotificationPermissionStatus } from './use-notifications';
