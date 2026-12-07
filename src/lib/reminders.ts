import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL = 'hatirlatmalar';
// iOS aynı anda en fazla 64 yerel bildirim tutar; en yakın olanlar kurulur.
const MAX_SCHEDULED = 60;

export const REMIND_OPTIONS = [
  { label: 'Yok', value: null },
  { label: 'Saatinde', value: 0 },
  { label: '10 dk önce', value: 10 },
  { label: '30 dk önce', value: 30 },
  { label: '1 sa önce', value: 60 },
] as const;

// Kanal kurulamazsa (Expo Go Android'de NullPointerException veriyor) varsayılan kanal kullanılır.
let channelId: string | undefined;

async function ensureChannel() {
  if (Platform.OS !== 'android' || channelId) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Hatırlatmalar',
      // import/namespace TS'deki `export *` zincirini izleyemiyor; tip denetimi geçiyor.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
    });
    channelId = CHANNEL;
  } catch (e) {
    console.warn('Bildirim kanalı kurulamadı, varsayılan kanal kullanılacak', e);
  }
}

/** İzin ister; kullanıcı reddederse false döner. */
export async function ensureReminderPermission() {
  // Android 13+ izni ancak bir kanal varken sorar; kanal denemesi izinden önce yapılır.
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (__DEV__) console.log('[hatırlatma] izin durumu', current.status, 'tekrar sorulabilir:', current.canAskAgain);
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  if (__DEV__) console.log('[hatırlatma] izin cevabı', asked.status);
  return asked.granted;
}

/**
 * Kurulu bildirimleri veritabanıyla eşitler: hepsini siler, gelecekteki
 * yapılmamış ve hatırlatmalı görevler için yeniden kurar. Her değişiklikten
 * sonra çağrılır; tek doğruluk kaynağı veritabanı olduğu için tutarsızlık birikmez.
 */
export async function syncReminders(db: SQLiteDatabase) {
  if (Platform.OS === 'web') return;
  const perm = await Notifications.getPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!perm.granted) {
    if (__DEV__) console.log('[hatırlatma] izin yok, bildirim kurulmadı');
    return;
  }
  await ensureChannel();

  const rows = await db.getAllAsync<{ id: number; title: string; date: string; time: string; remind_minutes: number }>(
    `SELECT id, title, date, time, remind_minutes FROM tasks
      WHERE completed_at IS NULL AND time IS NOT NULL AND remind_minutes IS NOT NULL AND date >= date('now', 'localtime', '-1 day')
      ORDER BY date, time`,
  );

  const now = Date.now();
  let count = 0;
  for (const r of rows) {
    const [h, m] = r.time.split(':').map(Number);
    const at = new Date(`${r.date}T00:00:00`);
    at.setHours(h, m - r.remind_minutes, 0, 0);
    if (at.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `task-${r.id}`,
      content: {
        title: r.title,
        body: r.remind_minutes === 0 ? `Saat ${r.time}` : `${r.time} · ${r.remind_minutes} dk sonra`,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId },
    });
    if (__DEV__) console.log(`[hatırlatma] kuruldu: "${r.title}" → ${at.toLocaleString('tr-TR')}`);
    if (++count >= MAX_SCHEDULED) break;
  }
  if (__DEV__) console.log(`[hatırlatma] toplam ${count} bildirim kurulu`);
}
