import { addDays, eachDayOfInterval, getISODay } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

import { fromKey, toKey } from '@/lib/dates';

export type Task = {
  id: number;
  title: string;
  notes: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm ya da null */
  time: string | null;
  /** 0 normal, 1 önemli */
  priority: number;
  completed_at: string | null;
  category_id: number | null;
  /** Saatten kaç dakika önce hatırlatılacağı; null = hatırlatma yok. */
  remind_minutes: number | null;
  recurrence_id: number | null;
  category_name: string | null;
  category_color: string | null;
  /** Bağlı tekrar kuralının günleri, ör. "1,2,3,4,5". */
  recurrence_days: string | null;
  subtask_total: number;
  subtask_done: number;
};

export type Category = { id: number; name: string; color: string };
export type Subtask = { title: string; done: boolean };

export type TaskFields = {
  title: string;
  notes: string | null;
  time: string | null;
  priority: number;
  category_id: number | null;
  remind_minutes: number | null;
  /** ISO hafta günleri; boşsa görev tekrarlamaz. */
  days: number[];
  subtasks: Subtask[];
};

const SELECT_TASK = `
  SELECT t.id, t.title, t.notes, t.date, t.time, t.priority, t.completed_at,
         t.category_id, t.remind_minutes, t.recurrence_id,
         c.name AS category_name, c.color AS category_color, r.days AS recurrence_days,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_total,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.done = 1) AS subtask_done
    FROM tasks t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN recurrences r ON r.id = t.recurrence_id`;

export const parseDays = (days: string | null) => (days ? days.split(',').map(Number) : []);
const dayBefore = (key: string) => toKey(addDays(fromKey(key), -1));

/** Seçili güne ait görevler; saatliler saate göre, saatsizlerde önemliler önce. */
export function getTasksForDate(db: SQLiteDatabase, date: string) {
  return db.getAllAsync<Task>(`${SELECT_TASK} WHERE t.date = ? ORDER BY t.time IS NULL, t.time, t.priority DESC, t.id`, [
    date,
  ]);
}

/** Verilen günden önceye ait, tamamlanmamış tek seferlik görevler ("dünden kalanlar").
 *  Tekrarlayanlar hariç: kaçırılan her günlük tekrar listeyi doldurmasın. */
export function getOverdueTasks(db: SQLiteDatabase, beforeDate: string) {
  return db.getAllAsync<Task>(
    `${SELECT_TASK}
      WHERE t.date < ? AND t.completed_at IS NULL AND t.recurrence_id IS NULL
      ORDER BY t.date, t.time IS NULL, t.time, t.id`,
    [beforeDate],
  );
}

/** Gün başına toplam ve tamamlanan görev sayısı (hafta şeridi için). */
export function getDayStats(db: SQLiteDatabase, from: string, to: string) {
  return db.getAllAsync<{ date: string; total: number; done: number }>(
    `SELECT date, COUNT(*) AS total, SUM(completed_at IS NOT NULL) AS done
       FROM tasks WHERE date BETWEEN ? AND ? GROUP BY date`,
    [from, to],
  );
}

/**
 * Tekrar kurallarından [from, to] aralığındaki günlere gerçek görev satırları üretir.
 * Tekrar çağrılması güvenlidir: (recurrence_id, date) tekil olduğu için var olan atlanır,
 * recurrence_skips'teki günler (silinmiş/taşınmış) hiç üretilmez.
 */
export async function materializeRecurrences(db: SQLiteDatabase, from: string, to: string) {
  const rules = await db.getAllAsync<{
    id: number;
    title: string;
    notes: string | null;
    time: string | null;
    priority: number;
    category_id: number | null;
    remind_minutes: number | null;
    days: string;
    start_date: string;
    end_date: string | null;
  }>('SELECT * FROM recurrences WHERE start_date <= ? AND (end_date IS NULL OR end_date >= ?)', [to, from]);
  if (rules.length === 0) return;

  const range = eachDayOfInterval({ start: fromKey(from), end: fromKey(to) });
  for (const r of rules) {
    const days = parseDays(r.days);
    for (const d of range) {
      const key = toKey(d);
      if (key < r.start_date || (r.end_date && key > r.end_date) || !days.includes(getISODay(d))) continue;
      await db.runAsync(
        `INSERT OR IGNORE INTO tasks (title, notes, date, time, priority, category_id, remind_minutes, recurrence_id)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM recurrence_skips WHERE recurrence_id = ? AND date = ?)`,
        [r.title, r.notes, key, r.time, r.priority, r.category_id, r.remind_minutes, r.id, r.id, key],
      );
    }
  }
}

/** Yeni görev ekler ya da var olanı günceller; tekrar kuralını ve alt görevleri de yazar. */
export async function saveTask(db: SQLiteDatabase, existing: Task | null, date: string, f: TaskFields) {
  const taskDate = existing?.date ?? date;
  const cols = [f.title.trim(), f.notes, f.time, f.priority, f.category_id, f.time ? f.remind_minutes : null];

  // Ana bağlantıda çalışır ki foreign_keys (alt görev silme zinciri) geçerli olsun.
  await db.withTransactionAsync(async () => {
    const tx = db;
    let recurrenceId = existing?.recurrence_id ?? null;

    if (f.days.length > 0) {
      const days = [...f.days].sort().join(',');
      if (recurrenceId) {
        await tx.runAsync(
          `UPDATE recurrences SET title = ?, notes = ?, time = ?, priority = ?, category_id = ?, remind_minutes = ?, days = ?
            WHERE id = ?`,
          [...cols, days, recurrenceId],
        );
      } else {
        const r = await tx.runAsync(
          `INSERT INTO recurrences (title, notes, time, priority, category_id, remind_minutes, days, start_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [...cols, days, taskDate],
        );
        recurrenceId = r.lastInsertRowId;
      }
      // Sonraki, henüz yapılmamış tekrarlar silinir; yeni kurala göre yeniden üretilirler.
      await tx.runAsync('DELETE FROM tasks WHERE recurrence_id = ? AND date > ? AND completed_at IS NULL', [
        recurrenceId,
        taskDate,
      ]);
    } else if (recurrenceId) {
      // Tekrar kapatıldı: seri bu günden önce biter, bu görev tek seferliğe döner.
      await tx.runAsync('UPDATE recurrences SET end_date = ? WHERE id = ?', [dayBefore(taskDate), recurrenceId]);
      await tx.runAsync('DELETE FROM tasks WHERE recurrence_id = ? AND date > ? AND completed_at IS NULL', [
        recurrenceId,
        taskDate,
      ]);
      recurrenceId = null;
    }

    let id = existing?.id;
    if (id) {
      await tx.runAsync(
        `UPDATE tasks SET title = ?, notes = ?, time = ?, priority = ?, category_id = ?, remind_minutes = ?,
                recurrence_id = ?, updated_at = datetime('now')
          WHERE id = ?`,
        [...cols, recurrenceId, id],
      );
    } else {
      const r = await tx.runAsync(
        `INSERT INTO tasks (title, notes, time, priority, category_id, remind_minutes, recurrence_id, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [...cols, recurrenceId, taskDate],
      );
      id = r.lastInsertRowId;
    }

    await tx.runAsync('DELETE FROM subtasks WHERE task_id = ?', [id]);
    for (const [i, s] of f.subtasks.entries()) {
      await tx.runAsync('INSERT INTO subtasks (task_id, title, done, position) VALUES (?, ?, ?, ?)', [
        id,
        s.title,
        s.done ? 1 : 0,
        i,
      ]);
    }
  });
}

export function setTaskCompleted(db: SQLiteDatabase, id: number, completed: boolean) {
  return db.runAsync(
    `UPDATE tasks
        SET completed_at = ${completed ? "datetime('now')" : 'NULL'},
            updated_at = datetime('now')
      WHERE id = ?`,
    [id],
  );
}

/** Görevi başka bir güne taşır. Tekrardan gelen görev seriden ayrılır, eski günü boş kalır. */
export async function moveTask(db: SQLiteDatabase, task: Task, date: string) {
  if (task.recurrence_id) {
    await db.runAsync('INSERT OR IGNORE INTO recurrence_skips (recurrence_id, date) VALUES (?, ?)', [
      task.recurrence_id,
      task.date,
    ]);
  }
  await db.runAsync("UPDATE tasks SET date = ?, recurrence_id = NULL, updated_at = datetime('now') WHERE id = ?", [
    date,
    task.id,
  ]);
}

/** Yalnız bu görevi siler; tekrardan geliyorsa o gün yeniden üretilmez. */
export async function deleteTask(db: SQLiteDatabase, task: Task) {
  if (task.recurrence_id) {
    await db.runAsync('INSERT OR IGNORE INTO recurrence_skips (recurrence_id, date) VALUES (?, ?)', [
      task.recurrence_id,
      task.date,
    ]);
  }
  await db.runAsync('DELETE FROM tasks WHERE id = ?', [task.id]);
}

/** Seriyi bu günden itibaren bitirir: bu görev ve sonraki yapılmamış tekrarlar silinir. */
export async function endSeries(db: SQLiteDatabase, task: Task) {
  if (!task.recurrence_id) return deleteTask(db, task);
  await db.runAsync('UPDATE recurrences SET end_date = ? WHERE id = ?', [dayBefore(task.date), task.recurrence_id]);
  await db.runAsync('DELETE FROM tasks WHERE recurrence_id = ? AND date > ? AND completed_at IS NULL', [
    task.recurrence_id,
    task.date,
  ]);
  await db.runAsync('DELETE FROM tasks WHERE id = ?', [task.id]);
}

export function getSubtasks(db: SQLiteDatabase, taskId: number) {
  return db.getAllAsync<{ title: string; done: number }>(
    'SELECT title, done FROM subtasks WHERE task_id = ? ORDER BY position, id',
    [taskId],
  );
}

export function getCategories(db: SQLiteDatabase) {
  return db.getAllAsync<Category>('SELECT id, name, color FROM categories ORDER BY id');
}

// Açık ve koyu temada okunur kalan orta tonlar.
const CATEGORY_COLORS = ['#3D7BD9', '#3B9A57', '#B5568F', '#D9822B', '#7A5CC7', '#2A9D9D', '#C9A227', '#D9534F'];

export async function addCategory(db: SQLiteDatabase, name: string) {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
  const color = CATEGORY_COLORS[(row?.n ?? 0) % CATEGORY_COLORS.length];
  const r = await db.runAsync('INSERT INTO categories (name, color) VALUES (?, ?)', [name.trim(), color]);
  return r.lastInsertRowId;
}
