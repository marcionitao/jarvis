// src/repositories/calendar-push-queue.repo.test.ts
// Task 10 (Google Calendar Sync §28): fila de operações de push (tombstone).

import { describe, it, expect, afterEach } from 'vitest';
import { createTestDB, type TestDB } from './test-utils';
import * as queueRepo from './calendar-push-queue.repo';

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
});

describe('calendar-push-queue.repo', () => {
  it('enqueuePush + nextPendingPushes devolve por ordem de criação (FIFO)', async () => {
    ({ db, close } = createTestDB());
    await queueRepo.enqueuePush(db, {
      taskId: 't1',
      op: 'create',
      payload: { title: 'A' },
      createdAt: 200,
    });
    await queueRepo.enqueuePush(db, {
      taskId: 't2',
      op: 'delete',
      payload: { title: 'B' },
      createdAt: 100,
    });

    const pending = await queueRepo.nextPendingPushes(db);
    expect(pending.map((p) => p.taskId)).toEqual(['t2', 't1']);
  });

  it('nextPendingPushes respeita o limite', async () => {
    ({ db, close } = createTestDB());
    for (let i = 0; i < 3; i += 1) {
      await queueRepo.enqueuePush(db, {
        taskId: `t${i}`,
        op: 'update',
        createdAt: i,
      });
    }

    expect(await queueRepo.nextPendingPushes(db, 2)).toHaveLength(2);
  });

  it('markPushDone remove a operação', async () => {
    ({ db, close } = createTestDB());
    const entry = await queueRepo.enqueuePush(db, { taskId: 't1', op: 'create' });

    await queueRepo.markPushDone(db, entry.id);

    expect(await queueRepo.nextPendingPushes(db)).toHaveLength(0);
  });

  it('markPushError incrementa attempts e guarda lastError (retry)', async () => {
    ({ db, close } = createTestDB());
    const entry = await queueRepo.enqueuePush(db, { taskId: 't1', op: 'delete' });

    await queueRepo.markPushError(db, entry.id, 'Google 500');

    const pending = await queueRepo.nextPendingPushes(db);
    expect(pending).toHaveLength(1);
    expect(pending[0].attempts).toBe(1);
    expect(pending[0].lastError).toBe('Google 500');
  });

  it('payload JSON é preservado (tombstone sobrevive à tarefa)', async () => {
    ({ db, close } = createTestDB());
    await queueRepo.enqueuePush(db, {
      taskId: 'apagada',
      op: 'delete',
      payload: { googleEventId: 'evt-1' },
    });

    const [entry] = await queueRepo.nextPendingPushes(db);
    expect(entry.payload).toEqual({ googleEventId: 'evt-1' });
  });
});
