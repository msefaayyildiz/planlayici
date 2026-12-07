import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays, isToday } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TaskRow } from '@/components/TaskRow';
import { TaskSheet } from '@/components/TaskSheet';
import { UndoToast } from '@/components/UndoToast';
import { WeekStrip } from '@/components/WeekStrip';
import {
  addCategory,
  type Category,
  deleteTask,
  endSeries,
  getCategories,
  getDayStats,
  getOverdueTasks,
  getTasksForDate,
  materializeRecurrences,
  moveTask,
  saveTask,
  setTaskCompleted,
  type Task,
  type TaskFields,
} from '@/db/tasks';
import { fromKey, longDate, titleFor, toKey, todayKey, weekOf } from '@/lib/dates';
import { ensureReminderPermission, syncReminders } from '@/lib/reminders';
import { useTheme } from '@/lib/theme';

// Veritabanı hataları sessizce yutulmasın; kullanıcı neyin olmadığını görsün.
function showError(title: string, e: unknown) {
  console.error(title, e);
  Alert.alert(title, e instanceof Error ? e.message : String(e));
}

export default function DayScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const insets = useSafeAreaInsets();

  const [selected, setSelected] = useState(() => new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [overdue, setOverdue] = useState<Task[]>([]);
  const [stats, setStats] = useState<Record<string, { total: number; done: number }>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  // Silinen görev birkaç saniye "Geri al" için bekletilir, sonra gerçekten silinir.
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null);
  const pendingRef = useRef<{
    task: Task;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  // Filtre seçildiği güne bağlı; başka güne geçince kendiliğinden "Tümü"ne döner.
  const [pickedFilter, setPickedFilter] = useState<{
    day: string;
    id: number | null;
  }>({ day: '', id: null });
  // seq her açılışta artar; TaskSheet'in key'i olarak paneli temiz durumla yeniden kurar.
  const [sheet, setSheet] = useState<{
    open: boolean;
    task: Task | null;
    seq: number;
  }>({
    open: false,
    task: null,
    seq: 0,
  });

  const selectedKey = toKey(selected);
  const showingToday = isToday(selected);
  const filter = pickedFilter.day === selectedKey ? pickedFilter.id : null;
  const setFilter = (id: number | null) => setPickedFilter({ day: selectedKey, id });

  const load = useCallback(async () => {
    const week = weekOf(selected);
    const weekStart = toKey(week[0]);
    const weekEnd = toKey(week[6]);
    // Görünen hafta ve önümüzdeki iki hafta (hatırlatmalar için) tekrarlardan doldurulur.
    await materializeRecurrences(db, weekStart, weekEnd);
    await materializeRecurrences(db, todayKey(), toKey(addDays(new Date(), 14)));
    const [dayTasks, leftover, dayStats, cats] = await Promise.all([
      getTasksForDate(db, selectedKey),
      // Kalan görevler yalnızca bugünün ekranında gösterilir.
      showingToday ? getOverdueTasks(db, selectedKey) : Promise.resolve([]),
      getDayStats(db, weekStart, weekEnd),
      getCategories(db),
    ]);
    setTasks(dayTasks);
    setOverdue(leftover);
    setStats(Object.fromEntries(dayStats.map((r) => [r.date, r])));
    setCategories(cats);
    syncReminders(db).catch((e) => console.warn('Hatırlatmalar kurulamadı', e));
    // selected yerine selectedKey: aynı gün içindeki her Date değişiminde yeniden yüklemesin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, selectedKey, showingToday]);

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  /** Bekleyen silmeyi hemen uygular (süre dolunca ya da yeni bir silme gelince). */
  const commitDelete = useCallback(async () => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    clearTimeout(p.timer);
    setPendingDelete(null);
    try {
      await deleteTask(db, p.task);
    } catch (e) {
      return showError('Silinemedi', e);
    }
    loadRef.current().catch((e) => showError('Görevler yüklenemedi', e));
  }, [db]);

  // Ekran kapanırken bekleyen silme kaybolmasın.
  useEffect(() => () => void commitDelete(), [commitDelete]);

  useEffect(() => {
    // load ilk await'ten sonra state yazar (eşzamanlı değil); kural async akışı göremiyor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((e) => showError('Görevler yüklenemedi', e));
  }, [load]);

  const shown = (x: Task) => x.id !== pendingDelete?.id && (filter == null || x.category_id === filter);
  const visible = tasks.filter(shown);
  const visibleOverdue = overdue.filter(shown);
  const timed = visible.filter((x) => x.time);
  const untimed = visible.filter((x) => !x.time);
  // Filtrede yalnız o günün kullanılan kategorileri gösterilir.
  const usedCategories = categories.filter((c) => [...tasks, ...overdue].some((x) => x.category_id === c.id));

  const total = visible.length + visibleOverdue.length;
  const doneCount = visible.filter((x) => x.completed_at).length;
  const progress = total ? doneCount / total : 0;
  const allDone = total > 0 && doneCount === total;

  const onToggle = async (task: Task) => {
    const completing = task.completed_at == null;
    if (completing) {
      const remaining = [...visible, ...visibleOverdue].filter((x) => !x.completed_at).length;
      // Günün son görevi bitince daha belirgin bir titreşim.
      if (remaining === 1) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      Haptics.selectionAsync();
    }
    // Geçmişten kalan bir görev tamamlanınca bugüne alınır, böylece bugünün listesinde görünür.
    if (completing && task.date < todayKey()) {
      await moveTask(db, task, todayKey());
    }
    await setTaskCompleted(db, task.id, completing);
    load().catch((e) => showError('Görevler yüklenemedi', e));
  };

  const openSheet = (task: Task | null) => setSheet((s) => ({ open: true, task, seq: s.seq + 1 }));
  // Görev kapanırken de korunur ki panel kayarak kapanırken içeriği boşalmasın.
  const closeSheet = () => setSheet((s) => ({ ...s, open: false }));

  // Başarısız kayıtta panel açık kalır ki yazılanlar kaybolmasın.
  const run = async (action: Promise<unknown>) => {
    try {
      await action;
    } catch (e) {
      return showError('Kaydedilemedi', e);
    }
    closeSheet();
    load().catch((e) => showError('Görevler yüklenemedi', e));
  };

  const onSubmit = async (fields: TaskFields) => {
    // İzin reddedilse de görev kaydedilir; yalnız bildirim kurulmaz.
    if (fields.remind_minutes != null) {
      const granted = await ensureReminderPermission().catch((e) => {
        console.warn('Bildirim izni alınamadı', e);
        return false;
      });
      // Android reddedilmiş izni bir daha sormaz; kullanıcı ayarlardan açmalı.
      if (!granted) {
        Alert.alert(
          'Bildirim izni kapalı',
          'Görev kaydedildi ama hatırlatma gelmeyecek. Bildirimleri ayarlardan açabilirsin.',
          [
            { text: 'Tamam', style: 'cancel' },
            { text: 'Ayarları aç', onPress: () => Linking.openSettings() },
          ],
        );
      }
    }
    await run(saveTask(db, sheet.task, selectedKey, fields));
  };

  const onMove = (task: Task) => {
    if (task.date < todayKey()) return run(moveTask(db, task, todayKey()));
    return run(moveTask(db, task, toKey(addDays(fromKey(task.date), 1))));
  };

  const onDelete = async (task: Task) => {
    await commitDelete();
    closeSheet();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPendingDelete(task);
    pendingRef.current = { task, timer: setTimeout(commitDelete, 4000) };
  };

  const undoDelete = () => {
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    pendingRef.current = null;
    setPendingDelete(null);
  };
  const onEndSeries = (task: Task) => run(endSeries(db, task));

  const onAddCategory = async (name: string) => {
    const id = await addCategory(db, name);
    setCategories(await getCategories(db));
    return id;
  };

  const section = (label: string, list: Task[], showDate = false) =>
    list.length > 0 && (
      <View key={label}>
        <Text style={[styles.section, { color: t.textSecondary }]}>{label}</Text>
        {list.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            showDate={showDate}
            onToggle={onToggle}
            onOpen={openSheet}
            onDelete={onDelete}
          />
        ))}
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 110 + insets.bottom }]}>
        <Text style={[styles.date, { color: t.textSecondary }]}>{longDate(selected)}</Text>
        <Pressable onPress={() => setSelected(new Date())} accessibilityHint="Bugüne döner">
          <Text style={[styles.title, { color: t.text }]}>{titleFor(selected)}</Text>
        </Pressable>

        <WeekStrip selected={selected} onSelect={setSelected} stats={stats} />

        {usedCategories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {[{ id: null, name: 'Tümü', color: null } as const, ...usedCategories].map((c) => {
              const on = filter === c.id;
              return (
                <Pressable
                  key={c.id ?? 'all'}
                  onPress={() => setFilter(c.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[
                    styles.filter,
                    on ? { backgroundColor: t.primary, borderColor: t.primary } : { borderColor: t.border },
                  ]}
                >
                  {c.color && <View style={[styles.filterDot, { backgroundColor: c.color }]} />}
                  <Text
                    style={{
                      color: on ? t.onPrimary : t.text,
                      fontSize: 13,
                      fontWeight: on ? '600' : '400',
                    }}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {allDone && (
          <View style={[styles.doneCard, { backgroundColor: t.card, borderColor: t.border }]}>
            <Ionicons name="checkmark-done-circle" size={36} color={t.success} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.doneTitle, { color: t.text }]}>{showingToday ? 'Gün tamam' : 'Hepsi bitti'}</Text>
              <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                {total === 1 ? 'Tek görevin bitti.' : `${total} görevin hepsi bitti.`} Elinde yeni bir şey varsa + ile
                ekle.
              </Text>
            </View>
          </View>
        )}

        {total > 0 && !allDone && (
          <View>
            <View style={styles.progressLabel}>
              <Text style={{ color: t.textSecondary, fontSize: 13 }}>İlerleme</Text>
              <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                {doneCount}/{total}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: t.track }]}>
              <View
                style={[
                  styles.bar,
                  {
                    backgroundColor: t.success,
                    width: `${Math.round(progress * 100)}%`,
                  },
                ]}
              />
            </View>
          </View>
        )}

        {section('Dünden kalanlar', visibleOverdue, true)}
        {section('Saatli', timed)}
        {section('Gün içinde', untimed)}

        {total === 0 && (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: t.text }]}>{showingToday ? 'Bugünü planla' : 'Bu gün boş'}</Text>
            <Text
              style={{
                color: t.textSecondary,
                fontSize: 14,
                textAlign: 'center',
              }}
            >
              Sağ alttaki + ile ilk görevini ekle. Göreve dokunarak düzenle; sağa kaydırarak tamamla, sola kaydırarak
              sil.
            </Text>
          </View>
        )}
      </ScrollView>

      <Pressable
        onPress={() => openSheet(null)}
        accessibilityLabel="Görev ekle"
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: t.primary,
            bottom: 24 + insets.bottom,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Ionicons name="add" size={30} color={t.onPrimary} />
      </Pressable>

      {pendingDelete && (
        <UndoToast
          key={pendingDelete.id}
          message={`"${pendingDelete.title}" silindi`}
          bottom={28 + insets.bottom}
          onUndo={undoDelete}
        />
      )}

      <TaskSheet
        key={sheet.seq}
        visible={sheet.open}
        task={sheet.task}
        date={selected}
        categories={categories}
        onAddCategory={onAddCategory}
        onClose={closeSheet}
        onSubmit={onSubmit}
        onMove={onMove}
        onDelete={onDelete}
        onEndSeries={onEndSeries}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12 },
  date: { fontSize: 14 },
  title: { fontSize: 30, fontWeight: '700', marginTop: 2 },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 6, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  filters: { gap: 8, paddingBottom: 14 },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterDot: { width: 8, height: 8, borderRadius: 4 },
  section: { fontSize: 13, marginTop: 20, marginBottom: 2 },
  empty: { alignItems: 'center', gap: 6, marginTop: 60, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  doneCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  doneTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
});
