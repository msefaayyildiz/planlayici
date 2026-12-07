import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { useTheme } from '@/lib/theme';

type Props = { message: string; bottom: number; onUndo: () => void };

export function UndoToast({ message, bottom, onUndo }: Props) {
  const t = useTheme();
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      accessibilityLiveRegion="polite"
      style={[styles.toast, { backgroundColor: t.primary, bottom }]}
    >
      <Text style={[styles.text, { color: t.onPrimary }]} numberOfLines={1}>
        {message}
      </Text>
      <Pressable onPress={onUndo} hitSlop={10} accessibilityRole="button">
        <Text style={[styles.undo, { color: t.onPrimary }]}>Geri al</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 20,
    right: 92,
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  text: { flex: 1, fontSize: 14 },
  undo: { fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
});
