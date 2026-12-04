// src/services/quick-add.service.ts
// Criação de tarefas a partir do Quick Add (parsing + persistência).
// Vive fora do hook para poder ser testada sem o runtime React Native.

import * as projectsRepo from '@/repositories/projects.repo';
import * as labelsRepo from '@/repositories/labels.repo';
import * as tasksRepo from '@/repositories/tasks.repo';
import { INBOX_PROJECT_ID } from '@/db/seed';
import { projectColors } from '@/styles/theme';
import { parseQuickAdd, parseQuickAddShopping } from '@/services/quick-capture.service';
import { quickAddParsedSchema } from '@/schemas/task.schema';
import type { JarvisDB } from '@/db/client';
import type { TaskDTO } from '@/repositories/tasks.repo';

export interface QuickAddOptions {
  /** Data escolhida no picker (YYYYMMDD). Tem prioridade sobre a data do texto. */
  pickerDueDate?: number | null;
  /** Prioridade/quadrante escolhido no picker. Tem prioridade sobre o !pN do texto. */
  pickerPriority?: number | null;
  /** Projeto aberto via ?project=ID (tem prioridade sobre o #nome do texto). */
  projectId?: string | null;
}

const PRIORITY_TOKEN = /!p[1-4]\b/gi;

async function findOrCreateProject(db: JarvisDB, name: string): Promise<string> {
  const existing = await projectsRepo.listActive(db);
  const found = existing.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const created = await projectsRepo.create(db, {
    name,
    color: projectColors[0],
    icon: 'folder-outline',
  });
  return created.id;
}

async function findOrCreateLabel(db: JarvisDB, name: string): Promise<string> {
  const existing = await labelsRepo.list(db);
  const found = existing.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const created = await labelsRepo.create(db, {
    name,
    color: projectColors[5],
  });
  return created.id;
}

export async function createQuickAddTask(
  db: JarvisDB,
  raw: string,
  options: QuickAddOptions = {}
): Promise<TaskDTO> {
  const {
    pickerDueDate = null,
    pickerPriority = null,
    projectId: projectIdOverride = null,
  } = options;

  const parsedRaw = parseQuickAdd(raw);
  const parsed = quickAddParsedSchema.parse(parsedRaw);

  let projectId: string;
  let isShopping = false;

  if (projectIdOverride) {
    projectId = projectIdOverride;
    const proj = await projectsRepo.getById(db, projectIdOverride);
    isShopping = proj?.type === 'shopping';
  } else if (parsed.projectName) {
    projectId = await findOrCreateProject(db, parsed.projectName);
  } else {
    projectId = INBOX_PROJECT_ID;
  }

  let title: string;
  let description: string | null = null;
  let labelName: string | null = null;
  let dueDate: number | null = null;
  let dueTime: number | null = null;

  if (isShopping) {
    // O parser de shopping não conhece a sintaxe !pN — remover para não contaminar o título.
    const shopping = parseQuickAddShopping(raw.replace(PRIORITY_TOKEN, ' '));
    title = shopping.title;
    description = shopping.quantity;
    labelName = shopping.section;
    dueDate = shopping.dueDate;
  } else {
    title = parsed.title;
    dueDate = parsed.dueDate;
    labelName = parsed.labelName ?? null;
    dueTime = parsed.dueTime;
  }

  const task = await tasksRepo.create(db, {
    title,
    description: description ?? undefined,
    priority: pickerPriority ?? parsed.priority,
    projectId,
    dueDate: pickerDueDate ?? dueDate,
    dueTime,
  });

  if (labelName) {
    const labelId = await findOrCreateLabel(db, labelName);
    await labelsRepo.attachToTask(db, task.id, labelId);
  }

  return task;
}
