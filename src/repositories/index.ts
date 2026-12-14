// src/repositories/index.ts
// Re-exports públicos da camada de repositórios.
// A UI e os hooks importam APENAS daqui — nunca directamente de um repo.

export * as tasksRepo from './tasks.repo';
export * as projectsRepo from './projects.repo';
export * as labelsRepo from './labels.repo';
export * as remindersRepo from './reminders.repo';
export * as outboxRepo from './outbox.repo';
export * as usersRepo from './users.repo';
export * as calendarEventsRepo from './calendar-events.repo';
export * as calendarMetaRepo from './calendar-meta.repo';
export * as calendarSyncStateRepo from './calendar-sync-state.repo';
export * as taskEventLinksRepo from './task-event-links.repo';
export * as calendarPushQueueRepo from './calendar-push-queue.repo';

export type { ProjectDTO } from './projects.repo';
export type { TaskDTO } from './tasks.repo';
export type { LabelDTO } from './labels.repo';
export type { ReminderDTO } from './reminders.repo';
export type { OutboxEntryDTO, EnqueueOutboxInput } from './outbox.repo';
export type { UserDTO, ActiveTimezone } from './users.repo';
export type { CalendarEventDTO, CalendarEventInput } from './calendar-events.repo';
export type { CalendarMetaDTO, CalendarMetaInput } from './calendar-meta.repo';
export type {
  CalendarSyncStateDTO,
  SaveSyncStateInput,
} from './calendar-sync-state.repo';
export type { TaskEventLinkDTO, UpsertLinkInput } from './task-event-links.repo';
export type {
  CalendarPushQueueDTO,
  EnqueuePushInput,
  PushOp,
} from './calendar-push-queue.repo';
