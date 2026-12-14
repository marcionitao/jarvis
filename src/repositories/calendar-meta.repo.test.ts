// src/repositories/calendar-meta.repo.test.ts
// Task 9 (Google Calendar Sync §28): repos de suporte ao pull —
// calendários (meta), estado de sync e links tarefa↔evento.

import { describe, it, expect, afterEach } from 'vitest';
import { createTestDB, type TestDB } from './test-utils';
import * as metaRepo from './calendar-meta.repo';
import * as syncStateRepo from './calendar-sync-state.repo';
import * as linksRepo from './task-event-links.repo';

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
});

describe('calendar-meta.repo', () => {
  it('upsertMeta insere e atualiza sem duplicar', async () => {
    ({ db, close } = createTestDB());
    await metaRepo.upsertMeta(db, [{ calendarId: 'primary', summary: 'Eu', primary: true }]);
    await metaRepo.upsertMeta(db, [{ calendarId: 'primary', summary: 'Eu (novo)' }]);

    const list = await metaRepo.listMeta(db);
    expect(list).toHaveLength(1);
    expect(list[0].summary).toBe('Eu (novo)');
    expect(list[0].enabled).toBe(true);
  });

  it('setEnabled desativa um calendário', async () => {
    ({ db, close } = createTestDB());
    await metaRepo.upsertMeta(db, [{ calendarId: 'work', summary: 'Trabalho' }]);
    await metaRepo.setEnabled(db, 'work', false);

    const list = await metaRepo.listMeta(db);
    expect(list[0].enabled).toBe(false);
  });
});

describe('calendar-sync-state.repo', () => {
  it('getSyncState devolve null antes do primeiro sync', async () => {
    ({ db, close } = createTestDB());
    expect(await syncStateRepo.getSyncState(db, 'primary')).toBeNull();
  });

  it('saveSyncState insere e atualiza o token', async () => {
    ({ db, close } = createTestDB());
    await syncStateRepo.saveSyncState(db, {
      calendarId: 'primary',
      syncToken: 't1',
      lastSyncedAt: 100,
      windowStart: 1,
      windowEnd: 2,
    });
    await syncStateRepo.saveSyncState(db, {
      calendarId: 'primary',
      syncToken: 't2',
      lastSyncedAt: 200,
    });

    const state = await syncStateRepo.getSyncState(db, 'primary');
    expect(state?.syncToken).toBe('t2');
    expect(state?.lastSyncedAt).toBe(200);
  });

  it('clearSyncState remove o estado (usado no 410)', async () => {
    ({ db, close } = createTestDB());
    await syncStateRepo.saveSyncState(db, { calendarId: 'primary', syncToken: 't1' });
    await syncStateRepo.clearSyncState(db, 'primary');
    expect(await syncStateRepo.getSyncState(db, 'primary')).toBeNull();
  });
});

describe('task-event-links.repo', () => {
  it('upsertLink guarda e getLink lê por taskId', async () => {
    ({ db, close } = createTestDB());
    await linksRepo.upsertLink(db, {
      taskId: 'task-1',
      googleEventId: 'evt-1',
      calendarId: 'primary',
    });

    const link = await linksRepo.getLink(db, 'task-1');
    expect(link?.googleEventId).toBe('evt-1');
    expect(link?.syncState).toBe('synced');
  });

  it('upsertLink atualiza o mesmo taskId (sem duplicar)', async () => {
    ({ db, close } = createTestDB());
    await linksRepo.upsertLink(db, {
      taskId: 'task-1',
      googleEventId: 'evt-1',
      calendarId: 'primary',
    });
    await linksRepo.upsertLink(db, {
      taskId: 'task-1',
      googleEventId: 'evt-2',
      calendarId: 'primary',
    });

    const links = await linksRepo.listLinks(db);
    expect(links).toHaveLength(1);
    expect(links[0].googleEventId).toBe('evt-2');
  });

  it('listLinkedGoogleEventIds devolve só os ids pedidos que têm link', async () => {
    ({ db, close } = createTestDB());
    await linksRepo.upsertLink(db, {
      taskId: 't1',
      googleEventId: 'evt-1',
      calendarId: 'primary',
    });

    expect(await linksRepo.listLinkedGoogleEventIds(db, ['evt-1', 'evt-2'])).toEqual(['evt-1']);
  });

  it('deleteLink remove o link', async () => {
    ({ db, close } = createTestDB());
    await linksRepo.upsertLink(db, {
      taskId: 't1',
      googleEventId: 'evt-1',
      calendarId: 'primary',
    });
    await linksRepo.deleteLink(db, 't1');
    expect(await linksRepo.getLink(db, 't1')).toBeNull();
  });
});
