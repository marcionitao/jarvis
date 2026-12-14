// src/repositories/users.repo.ts
// Task 5 (Google Calendar Sync §28): repositório do utilizador local.
// O utilizador é único (sem auth multi-user em v1); o timezone determina
// como datas/horas locais são convertidas para o Google Calendar.

import { asc, eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { JarvisDB } from '@/db/client';
import { users, type User } from '@/db/schema';

export type UserDTO = User;

export type ActiveTimezone = 'Europe/Lisbon' | 'Europe/Berlin';

export const TIMEZONES: readonly ActiveTimezone[] = ['Europe/Lisbon', 'Europe/Berlin'];

const DEFAULT_USER_NAME = 'Eu';
const FALLBACK_TIMEZONE: ActiveTimezone = 'Europe/Lisbon';

export async function getLocalUser(db: JarvisDB): Promise<UserDTO | null> {
  const rows = await db.select().from(users).orderBy(asc(users.createdAt)).limit(1);
  return rows[0] ?? null;
}

export async function getTimezone(db: JarvisDB): Promise<ActiveTimezone> {
  const user = await getLocalUser(db);
  return toTimezone(user?.timezone);
}

export async function setTimezone(db: JarvisDB, tz: ActiveTimezone): Promise<void> {
  const now = Date.now();
  const existing = await getLocalUser(db);

  if (existing) {
    await db.update(users).set({ timezone: tz, updatedAt: now }).where(eq(users.id, existing.id));
    return;
  }

  await db.insert(users).values({
    id: ulid(),
    name: DEFAULT_USER_NAME,
    timezone: tz,
    createdAt: now,
    updatedAt: now,
  });
}

// O schema guarda `text`; normaliza valores antigos/ inválidos para o default.
export function toTimezone(value: string | null | undefined): ActiveTimezone {
  return TIMEZONES.includes(value as ActiveTimezone)
    ? (value as ActiveTimezone)
    : FALLBACK_TIMEZONE;
}
