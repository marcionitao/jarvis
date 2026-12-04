// src/services/quick-add.service.test.ts
// Regressão (§30): o Quick Add tem de persistir prioridade e hora extraídas.
// Antes, o hook criava a tarefa com `priority: 0` / `dueTime: null` hardcoded.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { createTestDB, type TestDB } from '@/repositories/test-utils';
import * as projectsRepo from '@/repositories/projects.repo';
import { createQuickAddTask } from './quick-add.service';

// Evita carregar @/db/seed → @/db/client → expo-sqlite no ambiente node.
vi.mock('@/db/seed', () => ({ INBOX_PROJECT_ID: '01J0INBOX000000000000000000' }));

let db: TestDB;
let close: () => void;

afterEach(() => {
  close?.();
});

describe('quick-add.service', () => {
  it('persiste a prioridade escrita no texto (!p2)', async () => {
    ({ db, close } = createTestDB());
    const task = await createQuickAddTask(db, '!p2 Comprar leite');
    expect(task.priority).toBe(2);
    expect(task.title).toBe('Comprar leite');
  });

  it('picker de prioridade tem precedência sobre o texto', async () => {
    ({ db, close } = createTestDB());
    const task = await createQuickAddTask(db, 'Comprar leite', { pickerPriority: 3 });
    expect(task.priority).toBe(3);
  });

  it('persiste a hora extraída do texto', async () => {
    ({ db, close } = createTestDB());
    const task = await createQuickAddTask(db, 'Comprar leite às 15:50');
    expect(task.dueTime).toBe(15 * 60 + 50);
    expect(task.title).toBe('Comprar leite');
  });

  it('shopping: persiste a prioridade sem contaminar o título com !pN', async () => {
    ({ db, close } = createTestDB());
    const project = await projectsRepo.create(db, {
      name: 'Supermercado',
      color: '#0079bf',
      icon: 'cart-outline',
      type: 'shopping',
    });
    const task = await createQuickAddTask(db, '!p2 Comprar leite 2', {
      projectId: project.id,
      pickerPriority: 2,
    });
    expect(task.priority).toBe(2);
    expect(task.title).toBe('Comprar leite');
    expect(task.description).toBe('2');
    expect(task.projectId).toBe(project.id);
  });
});
