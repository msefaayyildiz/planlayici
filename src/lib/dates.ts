import { addDays, format, isToday, parseISO, startOfWeek } from 'date-fns';
import { tr } from 'date-fns/locale';

/** Date → "YYYY-MM-DD" (yerel saate göre). */
export const toKey = (d: Date) => format(d, 'yyyy-MM-dd');
export const fromKey = (key: string) => parseISO(key);
export const todayKey = () => toKey(new Date());

/** Verilen günün içinde bulunduğu haftanın 7 günü (Pazartesi başlangıçlı). */
export function weekOf(d: Date) {
  const start = startOfWeek(d, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export const dayShort = (d: Date) => format(d, 'EEEEEE', { locale: tr });
export const longDate = (d: Date) => format(d, 'd MMMM, EEEE', { locale: tr });
export const shortDate = (d: Date) => format(d, 'd MMM', { locale: tr });

export function titleFor(d: Date) {
  if (isToday(d)) return 'Bugün';
  return format(d, 'EEEE', { locale: tr }).replace(/^./, (c) => c.toLocaleUpperCase('tr'));
}

/** "9:5", "0930", "09.30" gibi girişleri "HH:mm"e çevirir; geçersizse null. */
/**
 * Saat alanına yazarken ":" kendiliğinden eklenir. Silerken eklenmez ki ":" geri silinebilsin.
 * 3-9 ile başlayan saat tek hanelidir ("9" → "09:").
 */
export function formatTimeInput(next: string, prev: string): string {
  let d = next.replace(/\D/g, '').slice(0, 4);
  const typing = next.length > prev.length;
  if (typing && d.length === 1 && Number(d) > 2) d = '0' + d;
  if (d.length > 2) return `${d.slice(0, 2)}:${d.slice(2)}`;
  return typing && d.length === 2 ? `${d}:` : d;
}

export function normalizeTime(input: string): string | null {
  const digits = input.trim().replace(/[.\s]/g, ':');
  const m = digits.match(/^(\d{1,2}):?(\d{2})$/) ?? digits.match(/^(\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
