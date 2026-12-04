// src/hooks/use-quick-add.ts
// Mutation do Quick Add. A lógica de criação vive em `quick-add.service.ts`
// para poder ser testada sem o runtime React Native.

import { createQuickAddTask, type QuickAddOptions } from '@/services/quick-add.service';
import type { TaskDTO } from '@/repositories/tasks.repo';
import { useMutation } from './use-mutation';

export function useQuickAdd() {
  return useMutation<[string, QuickAddOptions], TaskDTO | null>(
    'tasks:changed',
    (db, raw, options) => createQuickAddTask(db, raw, options)
  );
}
