// src/repositories/users.repo.test.ts
// Task 5 (Google Calendar Sync §28): repo do utilizador local + timezone ativo.

import { describe, it, expect, afterEach } from 'vitest';
import { createTestDB, type TestDB } from './test-utils';
import * as usersRepo from './users.repo';

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
});

describe('users.repo', () => {
  it('getLocalUser devolve null sem utilizador', async () => {
    ({ db, close } = createTestDB());
    expect(await usersRepo.getLocalUser(db)).toBeNull();
  });

  it('getLocalUser devolve o utilizador (e o timezone)', async () => {
    ({ db, close } = createTestDB());
    await usersRepo.setTimezone(db, 'Europe/Berlin');

    const user = await usersRepo.getLocalUser(db);
    expect(user).not.toBeNull();
    expect(user?.timezone).toBe('Europe/Berlin');
  });

  it('setTimezone cria o utilizador se ainda não existir', async () => {
    ({ db, close } = createTestDB());
    await usersRepo.setTimezone(db, 'Europe/Berlin');
    const user = await usersRepo.getLocalUser(db);
    expect(user?.timezone).toBe('Europe/Berlin');
  });

  it('setTimezone atualiza a linha existente (sem duplicar)', async () => {
    ({ db, close } = createTestDB());
    await usersRepo.setTimezone(db, 'Europe/Lisbon');
    const first = await usersRepo.getLocalUser(db);
    await usersRepo.setTimezone(db, 'Europe/Berlin');
    const second = await usersRepo.getLocalUser(db);

    expect(second?.id).toBe(first?.id);
    expect(second?.timezone).toBe('Europe/Berlin');
  });
});
