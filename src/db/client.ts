// src/db/client.ts
// Cliente Drizzle + expo-sqlite.
// Singleton: a primeira invocação abre a DB e aplica migrações pendentes.
// As migrações são bundled em src/db/migrations/ (geradas por drizzle-kit).

import { drizzle, ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync, SQLiteDatabase } from 'expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema';
import migrations from './migrations/migrations';

const DB_NAME = 'jarvis.db';

export type JarvisDB = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

let dbInstance: ExpoSQLiteDatabase<typeof schema> | null = null;
let sqliteInstance: SQLiteDatabase | null = null;

export async function getDB(): Promise<JarvisDB> {
  if (dbInstance) return dbInstance;
  sqliteInstance = await openDatabaseAsync(DB_NAME);
  dbInstance = drizzle(sqliteInstance, { schema });
  await migrate(dbInstance, migrations);
  return dbInstance;
}

export function getRawSQLite(): SQLiteDatabase | null {
  return sqliteInstance;
}

// Corre migrações pendentes na ligação já aberta.
// Usado depois de restaurar um backup de uma versão anterior.
export async function runPendingMigrations(): Promise<void> {
  if (!dbInstance) {
    await getDB();
  }
  if (dbInstance) {
    await migrate(dbInstance, migrations);
  }
}

export { schema };
