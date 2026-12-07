import Ionicons from '@expo/vector-icons/Ionicons';
import { addWeeks, isSameDay, isToday } from 'date-fns';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayShort, toKey, weekOf } from '@/lib/dates';
import { useTheme } from '@/lib/theme';

type Props = {
  selected: Date;
  onSelect: (d: Date) => void;
  /** Gün anahtarına göre görev sayıları; noktaları çizer. */
  stats: Record<string, { total: number; done: number }>;
};

export function WeekStrip({ selected, onSelect, stats }: Props) {
  const t = useTheme();
  const days = weekOf(selected);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityLabel="Önceki hafta"
        hitSlop={8}
        onPress={() => onSelect(addWeeks(selected, -1))}
        style={styles.arrow}
      >
        <Ionicons name="chevron-back" size={20} color={t.textSecondary} />
      </Pressable>

      {days.map((d) => {
        const on = isSameDay(d, selected);
        const today = isToday(d);
        const s = stats[toKey(d)];
        const allDone = s != null && s.total > 0 && s.done === s.total;
        // Nokta: görevi olan gün; hepsi bitmişse yeşil.
        const dotColor = !s?.total ? 'transparent' : allDone ? t.success : on ? t.onPrimary : t.textMuted;
        const label = s?.total ? `${s.done}/${s.total} görev tamam` : 'Görev yok';
        return (
          <Pressable
            key={d.toISOString()}
            onPress={() => onSelect(d)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityHint={label}
            style={[styles.day, on ? { backgroundColor: t.primary } : today && { borderWidth: 1, borderColor: t.text }]}
          >
            <Text style={[styles.dayName, { color: on ? t.onPrimary : today ? t.text : t.textSecondary }]}>
              {dayShort(d)}
            </Text>
            <Text style={[styles.dayNum, { color: on ? t.onPrimary : t.text }]}>{d.getDate()}</Text>
            <View style={[styles.dot, { backgroundColor: dotColor }]} />
          </Pressable>
        );
      })}

      <Pressable
        accessibilityLabel="Sonraki hafta"
        hitSlop={8}
        onPress={() => onSelect(addWeeks(selected, 1))}
        style={styles.arrow}
      >
        <Ionicons name="chevron-forward" size={20} color={t.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginVertical: 14,
  },
  arrow: { paddingHorizontal: 4 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10 },
  dayName: { fontSize: 12 },
  dayNum: { fontSize: 16, fontWeight: '600', marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 4 },
});
