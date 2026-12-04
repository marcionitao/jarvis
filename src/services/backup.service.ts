// src/services/backup.service.ts
// Backup e restauro da base de dados local (SQLite).
// Exporta uma cópia exacta do jarvis.db e restaura um ficheiro escolhido.
// Objectivo: sobreviver a desinstalações/atualizações do APK.

import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  backupDatabaseAsync,
  deleteDatabaseAsync,
  openDatabaseAsync,
} from 'expo-sqlite';
import { getRawSQLite, runPendingMigrations } from '@/db/client';
import { eventBus } from '@/hooks/event-bus';

const SQLITE_DIR = 'SQLite';
const EXPORT_TMP_DB = 'jarvis-export-tmp.db';
const IMPORT_DB = 'jarvis-import.db';

function sqliteFile(name: string): File {
  return new File(Paths.document, SQLITE_DIR, name);
}

function timestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export interface ExportBackupResult {
  /** false quando o dispositivo não tem folha de partilha (ex.: web/emulador). */
  shared: boolean;
  fileName: string;
}

export async function exportBackup(): Promise<ExportBackupResult> {
  const raw = getRawSQLite();
  if (!raw) throw new Error('Database not ready');

  // 1. Cópia consistente da DB para um ficheiro temporário no directório SQLite.
  const tmpDb = await openDatabaseAsync(EXPORT_TMP_DB);
  try {
    await backupDatabaseAsync({ sourceDatabase: raw, destDatabase: tmpDb });
  } finally {
    await tmpDb.closeAsync();
  }

  // 2. Passa a cópia para a cache (local partilhável) e remove o temporário.
  const fileName = `jarvis-backup-${timestamp()}.db`;
  const outFile = new File(Paths.cache, fileName);
  if (outFile.exists) outFile.delete();

  const tmpFile = sqliteFile(EXPORT_TMP_DB);
  try {
    tmpFile.copy(outFile);
  } finally {
    if (tmpFile.exists) tmpFile.delete();
  }

  // 3. Abre a folha de partilha para o utilizador guardar fora da app.
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(outFile.uri, {
      mimeType: 'application/octet-stream',
      dialogTitle: fileName,
    });
  }

  return { shared: canShare, fileName };
}

export type ImportBackupResult = { status: 'success' | 'canceled' | 'invalid' };

export async function importBackup(): Promise<ImportBackupResult> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/octet-stream', 'application/x-sqlite3', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || picked.assets.length === 0) {
    return { status: 'canceled' };
  }

  // 1. Copia o ficheiro escolhido para o directório SQLite (a mesma pasta do jarvis.db).
  const sourceFile = new File(picked.assets[0].uri);
  const importFile = sqliteFile(IMPORT_DB);
  if (importFile.exists) importFile.delete();
  sourceFile.copy(importFile);

  const importDb = await openDatabaseAsync(IMPORT_DB);
  let valid = false;
  try {
    // 2. Valida que é um backup do Jarvis (tem a tabela tasks).
    const tables = await importDb.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tasks'",
    );
    valid = tables.length > 0;

    if (valid) {
      // 3. Substitui o conteúdo da DB activa pela cópia importada.
      const raw = getRawSQLite();
      if (!raw) throw new Error('Database not ready');
      await backupDatabaseAsync({ sourceDatabase: importDb, destDatabase: raw });
    }
  } finally {
    try {
      await importDb.closeAsync();
    } catch {
      // ignore: a DB temporária pode já estar fechada
    }
    try {
      await deleteDatabaseAsync(IMPORT_DB);
    } catch {
      // ignore: limpeza best-effort do ficheiro temporário
    }
  }

  if (!valid) return { status: 'invalid' };

  // 4. O backup pode ser de uma versão anterior: aplica migrações pendentes.
  await runPendingMigrations();

  // 5. Avisa todos os ecrãs para recarregarem os dados.
  eventBus.emit('tasks:changed');
  eventBus.emit('projects:changed');
  eventBus.emit('labels:changed');

  return { status: 'success' };
}
