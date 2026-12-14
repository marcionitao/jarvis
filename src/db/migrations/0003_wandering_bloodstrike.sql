CREATE TABLE `calendar_events` (
	`id` text PRIMARY KEY NOT NULL,
	`google_id` text NOT NULL,
	`calendar_id` text NOT NULL,
	`summary` text,
	`description` text,
	`location` text,
	`start_at` integer,
	`end_at` integer,
	`all_day` integer DEFAULT false NOT NULL,
	`start_date_key` integer NOT NULL,
	`end_date_key` integer NOT NULL,
	`time_zone` text,
	`recurring_event_id` text,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`owned_by_jarvis` integer DEFAULT false NOT NULL,
	`etag` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `calendar_events_start_date_key_idx` ON `calendar_events` (`start_date_key`);--> statement-breakpoint
CREATE INDEX `calendar_events_end_date_key_idx` ON `calendar_events` (`end_date_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_events_google_calendar_unique` ON `calendar_events` (`google_id`,`calendar_id`);--> statement-breakpoint
CREATE TABLE `calendar_meta` (
	`calendar_id` text PRIMARY KEY NOT NULL,
	`summary` text,
	`color` text,
	`primary` integer DEFAULT false NOT NULL,
	`time_zone` text,
	`access_role` text,
	`enabled` integer DEFAULT true NOT NULL,
	`special` text
);
--> statement-breakpoint
CREATE TABLE `calendar_push_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`op` text NOT NULL,
	`payload` text,
	`created_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE INDEX `calendar_push_queue_created_at_idx` ON `calendar_push_queue` (`created_at`);--> statement-breakpoint
CREATE TABLE `calendar_sync_state` (
	`calendar_id` text PRIMARY KEY NOT NULL,
	`sync_token` text,
	`last_synced_at` integer,
	`window_start` integer,
	`window_end` integer
);
--> statement-breakpoint
CREATE TABLE `task_event_links` (
	`task_id` text PRIMARY KEY NOT NULL,
	`google_event_id` text NOT NULL,
	`calendar_id` text NOT NULL,
	`etag` text,
	`sync_state` text DEFAULT 'synced' NOT NULL,
	`last_pushed_at` integer,
	`last_error` text
);
