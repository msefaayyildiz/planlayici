import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 2;

/**
 * Veritabanını gerekli sürüme yükseltir. SQLiteProvider'ın onInit'inde çalışır.
 * Yeni bir şema değişikliği gerektiğinde DATABASE_VERSION artırılır ve
 * aşağıya yeni bir `if (version < N)` bloğu eklenir.
 */
export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  // SQLite yabancı anahtarları bağlantı başına açar; alt görevlerin silinmesi buna bağlı.
  await db.execAsync('PRAGMA foreign_keys = ON');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version >= DATABASE_VERSION) return;

  if (version < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        notes TEXT,
        date TEXT NOT NULL,
        time TEXT,
        priority INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
    `);
    version = 1;
  }

  if (version < 2) {
    await db.withTransactionAsync(() =>
      db.execAsync(`
        CREATE TABLE categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          color TEXT NOT NULL
        );
        INSERT INTO categories (name, color) VALUES ('İş', '#3D7BD9'), ('Ev', '#3B9A57'), ('Kişisel', '#B5568F');

        -- Tekrar kuralı: days ISO hafta günleri (1 = Pazartesi … 7 = Pazar), virgülle ayrılmış.
        CREATE TABLE recurrences (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          notes TEXT,
          time TEXT,
          priority INTEGER NOT NULL DEFAULT 0,
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          remind_minutes INTEGER,
          days TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT
        );
        -- Seriden tek tek silinen ya da taşınan günler; bunlar yeniden üretilmez.
        CREATE TABLE recurrence_skips (
          recurrence_id INTEGER NOT NULL REFERENCES recurrences(id) ON DELETE CASCADE,
          date TEXT NOT NULL,
          PRIMARY KEY (recurrence_id, date)
        );

        ALTER TABLE tasks ADD COLUMN category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;
        ALTER TABLE tasks ADD COLUMN remind_minutes INTEGER;
        ALTER TABLE tasks ADD COLUMN recurrence_id INTEGER REFERENCES recurrences(id) ON DELETE SET NULL;
        CREATE UNIQUE INDEX idx_tasks_recurrence ON tasks(recurrence_id, date) WHERE recurrence_id IS NOT NULL;

        CREATE TABLE subtasks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          done INTEGER NOT NULL DEFAULT 0,
          position INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX idx_subtasks_task ON subtasks(task_id);
      `),
    );
    version = 2;
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}
