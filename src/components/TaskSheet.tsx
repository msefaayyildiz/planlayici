import Ionicons from '@expo/vector-icons/Ionicons';
import { getISODay } from 'date-fns';
import { useSQLiteContext } from 'expo-sqlite';
import { type ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Category, getSubtasks, parseDays, type Subtask, type Task, type TaskFields } from '@/db/tasks';
import { formatTimeInput, fromKey, longDate, normalizeTime, todayKey } from '@/lib/dates';
import { REMIND_OPTIONS } from '@/lib/reminders';
import { type Theme, useTheme } from '@/lib/theme';

type Props = {
  visible: boolean;
  /** Verilirse panel düzenleme modunda açılır. */
  task: Task | null;
  /** Yeni görevin ekleneceği gün. */
  date: Date;
  categories: Category[];
  onAddCategory: (name: string) => Promise<number>;
  onClose: () => void;
  onSubmit: (fields: TaskFields) => void;
  onMove: (task: Task) => void;
  onDelete: (task: Task) => void;
  onEndSeries: (task: Task) => void;
};

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAYS_ONLY = [1, 2, 3, 4, 5];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d));

export function TaskSheet(props: Props) {
  const { visible, task, date, categories, onAddCategory, onClose, onSubmit, onMove, onDelete, onEndSeries } = props;
  const t = useTheme();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();

  // Panel her açılışta yeniden kurulur (bkz. index.tsx'teki key), durum görevden başlar.
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [time, setTime] = useState(task?.time ?? '');
  const [priority, setPriority] = useState(task?.priority ?? 0);
  const [categoryId, setCategoryId] = useState<number | null>(task?.category_id ?? null);
  const [remind, setRemind] = useState<number | null>(task?.remind_minutes ?? null);
  const [days, setDays] = useState<number[]>(() => parseDays(task?.recurrence_days ?? null));
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const taskId = task?.subtask_total ? task.id : null;
  useEffect(() => {
    if (taskId == null) return;
    let alive = true;
    getSubtasks(db, taskId).then((rows) => {
      if (alive) setSubtasks(rows.map((r) => ({ title: r.title, done: !!r.done })));
    });
    return () => {
      alive = false;
    };
  }, [db, taskId]);

  const baseDay = getISODay(task ? fromKey(task.date) : date);

  const submit = () => {
    if (!title.trim()) return setError('Görev adı boş olamaz.');
    let normalized: string | null = null;
    if (time.trim()) {
      normalized = normalizeTime(time);
      if (!normalized) return setError('Saati 09:30 biçiminde yaz.');
    }
    // Yazılıp eklenmemiş alt görev kaybolmasın.
    const pending = newSubtask.trim() ? [{ title: newSubtask.trim(), done: false }] : [];
    onSubmit({
      title: title.trim(),
      notes: notes.trim() || null,
      time: normalized,
      priority,
      category_id: categoryId,
      remind_minutes: normalized ? remind : null,
      days,
      subtasks: [...subtasks, ...pending],
    });
  };

  const addSubtask = () => {
    const v = newSubtask.trim();
    if (!v) return;
    setSubtasks((s) => [...s, { title: v, done: false }]);
    setNewSubtask('');
  };

  const saveCategory = async () => {
    const name = newCategory?.trim();
    setNewCategory(null);
    if (name) setCategoryId(await onAddCategory(name));
  };

  const isLeftover = task != null && task.date < todayKey();
  const recurring = task?.recurrence_id != null;
  const inputStyle = [styles.input, { color: t.text, borderColor: t.border }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: t.card, paddingBottom: 16 + insets.bottom }]}>
          <View style={[styles.handle, { backgroundColor: t.border }]} />
          <Text style={[styles.heading, { color: t.text }]}>{task ? 'Görevi düzenle' : 'Yeni görev'}</Text>
          <Text style={[styles.sub, { color: t.textSecondary }]}>{longDate(task ? fromKey(task.date) : date)}</Text>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <TextInput
              autoFocus={!task}
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                setError(null);
              }}
              placeholder="Market alışverişi"
              placeholderTextColor={t.textMuted}
              accessibilityLabel="Görev adı"
              style={[inputStyle, styles.titleInput]}
            />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Not ekle"
              placeholderTextColor={t.textMuted}
              multiline
              accessibilityLabel="Not"
              style={[inputStyle, styles.notes]}
            />

            <Section label="Kategori" t={t}>
              <Chip t={t} label="Yok" active={categoryId == null} onPress={() => setCategoryId(null)} />
              {categories.map((c) => (
                <Chip
                  key={c.id}
                  t={t}
                  label={c.name}
                  dot={c.color}
                  active={categoryId === c.id}
                  onPress={() => setCategoryId(c.id)}
                />
              ))}
              {newCategory == null ? (
                <Chip t={t} label="+ Yeni" onPress={() => setNewCategory('')} />
              ) : (
                <TextInput
                  autoFocus
                  value={newCategory}
                  onChangeText={setNewCategory}
                  onSubmitEditing={saveCategory}
                  onBlur={saveCategory}
                  placeholder="Ad"
                  placeholderTextColor={t.textMuted}
                  maxLength={20}
                  accessibilityLabel="Yeni kategori adı"
                  style={[styles.chip, styles.chipInput, { color: t.text, borderColor: t.text }]}
                />
              )}
            </Section>

            <Section label="Öncelik" t={t}>
              <Chip t={t} label="Normal" active={priority === 0} onPress={() => setPriority(0)} />
              <Chip t={t} label="Önemli" dot={t.danger} active={priority === 1} onPress={() => setPriority(1)} />
            </Section>

            <Section label="Saat" t={t}>
              <TextInput
                value={time}
                onChangeText={(v) => {
                  setTime((prev) => formatTimeInput(v, prev));
                  setError(null);
                }}
                placeholder="09:30"
                placeholderTextColor={t.textMuted}
                keyboardType="number-pad"
                maxLength={5}
                accessibilityLabel="Saat"
                style={[inputStyle, styles.timeInput]}
              />
              {time.trim() !== '' &&
                REMIND_OPTIONS.map((o) => (
                  <Chip
                    key={o.label}
                    t={t}
                    label={o.value == null ? 'Hatırlatma yok' : o.label}
                    active={remind === o.value}
                    onPress={() => setRemind(o.value)}
                  />
                ))}
            </Section>

            <Section label="Tekrar" t={t}>
              <Chip t={t} label="Tekrarlamaz" active={days.length === 0} onPress={() => setDays([])} />
              <Chip t={t} label="Her gün" active={same(days, EVERY_DAY)} onPress={() => setDays(EVERY_DAY)} />
              <Chip t={t} label="Hafta içi" active={same(days, WEEKDAYS_ONLY)} onPress={() => setDays(WEEKDAYS_ONLY)} />
              <Chip
                t={t}
                label={`Her ${WEEKDAYS[baseDay - 1]}`}
                active={same(days, [baseDay])}
                onPress={() => setDays([baseDay])}
              />
            </Section>
            {days.length > 0 && (
              <View style={styles.weekdays}>
                {WEEKDAYS.map((d, i) => {
                  const on = days.includes(i + 1);
                  return (
                    <Pressable
                      key={d}
                      onPress={() =>
                        setDays((cur) => {
                          const next = on ? cur.filter((x) => x !== i + 1) : [...cur, i + 1];
                          return next.length ? next : cur; // en az bir gün kalır
                        })
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={d}
                      style={[
                        styles.weekday,
                        on ? { backgroundColor: t.primary } : { borderColor: t.border, borderWidth: 1 },
                      ]}
                    >
                      <Text
                        style={{
                          color: on ? t.onPrimary : t.textSecondary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {d}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Text style={[styles.label, { color: t.textSecondary }]}>Alt görevler</Text>
            {subtasks.map((s, i) => (
              <View key={i} style={styles.subRow}>
                <Pressable
                  onPress={() => setSubtasks((cur) => cur.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: s.done }}
                  accessibilityLabel={s.title}
                  style={[
                    styles.subCheck,
                    {
                      borderColor: s.done ? t.success : t.textMuted,
                      backgroundColor: s.done ? t.success : 'transparent',
                    },
                  ]}
                >
                  {s.done && <Ionicons name="checkmark" size={12} color="#fff" />}
                </Pressable>
                <Text
                  style={[
                    styles.subTitle,
                    {
                      color: s.done ? t.textMuted : t.text,
                      textDecorationLine: s.done ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {s.title}
                </Text>
                <Pressable
                  onPress={() => setSubtasks((cur) => cur.filter((_, j) => j !== i))}
                  hitSlop={10}
                  accessibilityLabel={`${s.title} alt görevini kaldır`}
                >
                  <Ionicons name="close" size={18} color={t.textMuted} />
                </Pressable>
              </View>
            ))}
            <TextInput
              value={newSubtask}
              onChangeText={setNewSubtask}
              onSubmitEditing={addSubtask}
              blurOnSubmit={false}
              placeholder="+ Alt görev ekle"
              placeholderTextColor={t.textMuted}
              returnKeyType="done"
              accessibilityLabel="Alt görev ekle"
              style={[styles.subInput, { color: t.text, borderColor: t.border }]}
            />

            {task && (
              <View style={[styles.tools, { borderColor: t.border }]}>
                <Pressable
                  onPress={() => onMove(task)}
                  style={({ pressed }) => [styles.tool, { backgroundColor: t.track, opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text style={[styles.toolText, { color: t.text }]}>
                    {isLeftover ? 'Bugüne taşı' : 'Yarına ertele'}
                  </Text>
                </Pressable>
                {/* Silme geri alınamaz: ilk dokunuş seçenekleri açar, ikincisi siler. */}
                {!confirmDelete ? (
                  <Pressable
                    onPress={() => setConfirmDelete(true)}
                    accessibilityHint="Onay ister"
                    style={({ pressed }) => [
                      styles.tool,
                      {
                        borderWidth: 1,
                        borderColor: t.danger,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.toolText, { color: t.danger }]}>Sil</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => onDelete(task)}
                    accessibilityHint="Görevi kalıcı olarak siler"
                    style={({ pressed }) => [styles.tool, { backgroundColor: t.danger, opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Text style={[styles.toolText, { color: t.onDanger }]}>
                      {recurring ? 'Yalnız bunu sil' : 'Silmeyi onayla'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            {task && confirmDelete && recurring && (
              <Pressable
                onPress={() => onEndSeries(task)}
                accessibilityHint="Bu ve sonraki tekrarları siler"
                style={({ pressed }) => [styles.seriesBtn, { borderColor: t.danger, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={[styles.toolText, { color: t.danger }]}>Bunu ve sonraki tekrarları sil</Text>
              </Pressable>
            )}
          </ScrollView>

          {error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.btn, { borderColor: t.border, borderWidth: 1 }]}>
              <Text style={{ color: t.text, fontSize: 15 }}>Vazgeç</Text>
            </Pressable>
            <Pressable onPress={submit} style={[styles.btn, { backgroundColor: t.primary }]}>
              <Text style={{ color: t.onPrimary, fontSize: 15, fontWeight: '600' }}>{task ? 'Kaydet' : 'Ekle'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Section({ label, t, children }: { label: string; t: Theme; children: ReactNode }) {
  return (
    <>
      <Text style={[styles.label, { color: t.textSecondary }]}>{label}</Text>
      <View style={styles.chips}>{children}</View>
    </>
  );
}

function Chip({
  t,
  label,
  active = false,
  dot,
  onPress,
}: {
  t: Theme;
  label: string;
  active?: boolean;
  dot?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.chip,
        active ? { backgroundColor: t.primary, borderColor: t.primary } : { borderColor: t.border },
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text
        style={{
          color: active ? t.onPrimary : t.text,
          fontSize: 13,
          fontWeight: active ? '600' : '400',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '92%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  heading: { fontSize: 18, fontWeight: '600' },
  sub: { fontSize: 13, marginTop: 2, marginBottom: 14 },
  body: { flexGrow: 0 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  titleInput: { fontSize: 16, marginBottom: 8 },
  notes: {
    minHeight: 64,
    maxHeight: 140,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
  },
  chipInput: { minWidth: 90, fontSize: 13, paddingVertical: 0 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  timeInput: {
    width: 80,
    height: 34,
    paddingVertical: 0,
    borderRadius: 17,
    textAlign: 'center',
    fontSize: 14,
  },
  weekdays: { flexDirection: 'row', gap: 6, marginTop: 10 },
  weekday: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
  },
  subCheck: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTitle: { flex: 1, fontSize: 14 },
  subInput: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    fontSize: 14,
  },
  error: { fontSize: 13, marginTop: 10 },
  tools: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 14,
    marginTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tool: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  toolText: { fontSize: 14, fontWeight: '500' },
  seriesBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 10,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10 },
});
