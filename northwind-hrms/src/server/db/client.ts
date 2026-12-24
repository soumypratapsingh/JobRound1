import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const globalForDb = globalThis as unknown as {
  __northwindDb?: Database.Database;
};

export function getDbPath(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), 'data', 'northwind.db');
}

export function getDb(): Database.Database {
  if (globalForDb.__northwindDb) {
    return globalForDb.__northwindDb;
  }

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  globalForDb.__northwindDb = db;
  return db;
}

export function applySchema(db: Database.Database): void {
  const schemaPath = path.resolve(process.cwd(), 'src', 'server', 'db', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(sql);
}
