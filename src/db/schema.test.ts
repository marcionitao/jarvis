// src/db/schema.test.ts
// Testes do schema — Project.type para Shopping List.

import { describe, it, expect } from 'vitest';
import { projects } from './schema';
import type { Project } from './schema';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { createTestDB } from '@/repositories/test-utils';
import {
  calendarEvents,
  calendarMeta,
  calendarSyncState,
  taskEventLinks,
  calendarPushQueue,
} from './schema';

describe('projects table schema', () => {
  describe('type column (Shopping List)', () => {
    it('projects table has a type column accessible as property', () => {
      expect(projects.type).toBeDefined();
    });

    it('type column is defined and has enum values', () => {
      const typeCol = projects.type;
      expect(typeCol).toBeDefined();
      expect(typeCol.enumValues).toContain('default');
      expect(typeCol.enumValues).toContain('shopping');
    });

    it('type column has correct enum values', () => {
      const typeCol = projects.type;
      expect(typeCol.enumValues).toHaveLength(2);
      expect(typeCol.enumValues).toEqual(expect.arrayContaining(['default', 'shopping']));
    });

    it('Project type has type field', () => {
      type TypeField = Project['type'];
      const val: TypeField = 'default';
      expect(val).toBe('default');
    });
  });
});

describe('google calendar schema', () => {
  it('calendar_events tem a coluna ownedByJarvis', () => {
    expect(calendarEvents.ownedByJarvis).toBeDefined();
  });

  it('calendar_events tem unique (googleId, calendarId)', () => {
    const cfg = getTableConfig(calendarEvents);
    const uniqueColumnNames = cfg.uniqueConstraints.flatMap((u) =>
      u.columns.map((c) => c.name),
    );
    expect(uniqueColumnNames).toEqual(expect.arrayContaining(['google_id', 'calendar_id']));
  });

  it('task_event_links NAO tem FK cascade em taskId', () => {
    const cfg = getTableConfig(taskEventLinks);
    expect(cfg.foreignKeys).toHaveLength(0);
  });

  it('expõe as 5 tabelas do sync', () => {
    expect(getTableConfig(calendarMeta).name).toBe('calendar_meta');
    expect(getTableConfig(calendarSyncState).name).toBe('calendar_sync_state');
    expect(getTableConfig(calendarPushQueue).name).toBe('calendar_push_queue');
    expect(getTableConfig(taskEventLinks).name).toBe('task_event_links');
  });
});

describe('google calendar schema — migração 0003 aplicada', () => {
  it('cria as 5 tabelas na base de dados', () => {
    const { db, close } = createTestDB();
    try {
      const rows = db.$client
        .prepare("select name from sqlite_master where type='table'")
        .all() as Array<{ name: string }>;
      const names = rows.map((r) => r.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'calendar_events',
          'calendar_meta',
          'calendar_sync_state',
          'task_event_links',
          'calendar_push_queue',
        ]),
      );
    } finally {
      close();
    }
  });

  it('calendar_events tem unique (google_id, calendar_id)', () => {
    const { db, close } = createTestDB();
    try {
      const rows = db.$client
        .prepare("select name from sqlite_master where type='index' and tbl_name='calendar_events'")
        .all() as Array<{ name: string }>;
      expect(rows.map((r) => r.name)).toContain('calendar_events_google_calendar_unique');
    } finally {
      close();
    }
  });
});
