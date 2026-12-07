import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods, SwipeDirection } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { Task } from '@/db/tasks';
import { fromKey, shortDate } from '@/lib/dates';
import { type Theme, useTheme } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props = {
  task: Task;
  /** Kalan görevlerde, görevin ait olduğu gün etiket olarak gösterilir. */
  showDate?: boolean;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
};

/** Kaydırınca arkada beliren eylem; çekildikçe ikon büyür. */
function SwipeAction({
  drag,
  side,
  color,
  icon,
  label,
  t,
}: {
  drag: SharedValue<number>;
  side: 'left' | 'right';
  color: string;
  icon: IconName;
  label: string;
  t: Theme;
}) {
  const iconStyle = useAnimatedStyle(() => {
    const d = Math.abs(drag.value);
    return {
      transform: [{ scale: interpolate(d, [0, 80], [0.6, 1], 'clamp') }],
      opacity: interpolate(d, [0, 40], [0, 1], 'clamp'),
    };
  });
  // İki eylem katmanı da tüm satırı kaplar ve üst üste durur; yalnız çekilen yöndeki görünmeli.
  const layerStyle = useAnimatedStyle(() => ({
    opacity: side === 'left' ? (drag.value > 0 ? 1 : 0) : drag.value < 0 ? 1 : 0,
  }));
  return (
    <Animated.View
      style={[
        styles.action,
        {
          backgroundColor: color,
          alignItems: side === 'left' ? 'flex-start' : 'flex-end',
        },
        layerStyle,
      ]}
    >
      <Animated.View style={[styles.actionInner, iconStyle]}>
        <Ionicons name={icon} size={20} color={t.onDanger} />
        <Text style={[styles.actionText, { color: t.onDanger }]}>{label}</Text>
      </Animated.View>
    </Animated.View>
  );
}

export function TaskRow({ task, showDate, onToggle, onOpen, onDelete }: Props) {
  const t = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  const done = task.completed_at != null;
  const important = task.priority > 0 && !done;

  // Tamamlanınca daire kısa bir "pop" yapar; ilk çizimde oynamaz.
  const scale = useSharedValue(1);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (done) scale.value = withSequence(withTiming(1.3, { duration: 120 }), withSpring(1, { damping: 8 }));
  }, [done, scale]);
  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const meta: { icon?: IconName; text?: string }[] = [];
  if (task.category_name) meta.push({ text: task.category_name });
  if (task.subtask_total > 0)
    meta.push({
      icon: 'list',
      text: `${task.subtask_done}/${task.subtask_total}`,
    });
  if (task.recurrence_id != null) meta.push({ icon: 'repeat' });
  if (task.remind_minutes != null && task.time) meta.push({ icon: 'notifications-outline' });

  const onOpenSwipe = (direction: SwipeDirection) => {
    if (direction === SwipeDirection.RIGHT) {
      onToggle(task);
      swipe.current?.close();
    } else {
      onDelete(task);
    }
  };

  return (
    <Swipeable
      ref={swipe}
      containerStyle={styles.swipe}
      friction={1.5}
      leftThreshold={80}
      rightThreshold={80}
      overshootFriction={8}
      onSwipeableOpen={onOpenSwipe}
      renderLeftActions={(_, drag) => (
        <SwipeAction
          drag={drag}
          side="left"
          color={done ? t.textMuted : t.success}
          icon={done ? 'arrow-undo' : 'checkmark'}
          label={done ? 'Geri al' : 'Tamamla'}
          t={t}
        />
      )}
      renderRightActions={(_, drag) => (
        <SwipeAction drag={drag} side="right" color={t.danger} icon="trash-outline" label="Sil" t={t} />
      )}
    >
      <Pressable
        onPress={() => onOpen(task)}
        onLongPress={() => onOpen(task)}
        accessibilityRole="button"
        accessibilityHint="Düzenler. Sağa kaydır: tamamla, sola kaydır: sil."
        accessibilityActions={[
          { name: 'toggle', label: done ? 'Tamamlanmadı yap' : 'Tamamla' },
          { name: 'delete', label: 'Sil' },
        ]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'toggle' ? onToggle(task) : onDelete(task))}
        style={({ pressed }) => [styles.row, { borderColor: t.border, backgroundColor: pressed ? t.track : t.bg }]}
      >
        <Pressable
          onPress={() => onToggle(task)}
          hitSlop={12}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={task.title}
        >
          <Animated.View
            style={[
              styles.check,
              {
                borderColor: done ? t.success : important ? t.danger : t.textMuted,
                borderWidth: important ? 2 : 1.5,
                backgroundColor: done ? t.success : 'transparent',
              },
              checkStyle,
            ]}
          >
            {done && <Ionicons name="checkmark" size={15} color="#fff" />}
          </Animated.View>
        </Pressable>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            {important && <Ionicons name="flag" size={13} color={t.danger} accessibilityLabel="Önemli" />}
            <Text
              style={[
                styles.title,
                {
                  color: done ? t.textMuted : t.text,
                  textDecorationLine: done ? 'line-through' : 'none',
                },
              ]}
              numberOfLines={2}
            >
              {task.title}
            </Text>
          </View>
          {task.notes && !done && (
            <Text style={[styles.notes, { color: t.textSecondary }]} numberOfLines={1}>
              {task.notes}
            </Text>
          )}
          {meta.length > 0 && (
            <View style={styles.metaRow}>
              {task.category_color && <View style={[styles.dot, { backgroundColor: task.category_color }]} />}
              {meta.map((m, i) => (
                <View key={i} style={styles.metaItem}>
                  {m.icon && <Ionicons name={m.icon} size={12} color={t.textMuted} />}
                  {m.text && <Text style={[styles.metaText, { color: t.textMuted }]}>{m.text}</Text>}
                </View>
              ))}
            </View>
          )}
        </View>

        {showDate ? (
          <Text style={[styles.pill, { backgroundColor: t.warningBg, color: t.warningText }]}>
            {shortDate(fromKey(task.date))}
          </Text>
        ) : task.time ? (
          <Text style={[styles.meta, { color: t.textMuted }]}>{task.time}</Text>
        ) : null}
      </Pressable>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  // Satır arka planı kenara kadar uzansın, metin yine bölüm başlıklarıyla hizalı kalsın.
  swipe: { marginHorizontal: -8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 15 },
  notes: { fontSize: 13 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: -6 },
  metaText: { fontSize: 12 },
  meta: { fontSize: 13 },
  pill: {
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  action: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },
  actionInner: { alignItems: 'center', gap: 2 },
  actionText: { fontSize: 12, fontWeight: '600' },
});
