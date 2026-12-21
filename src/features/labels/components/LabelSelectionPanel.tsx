import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { TagX } from 'lucide-react-native';

import { Typography } from '@/ui/components';

import { removeLabelButtonText, type LabelActionKind } from '../labels';

interface LabelSelectionPanelProps {
  labelName: string;
  count: number;
  allInLabel: boolean;
  disabled: boolean;
  onAction: (kind: LabelActionKind) => void;
}

export function LabelSelectionPanel({ labelName, count, allInLabel, disabled, onAction }: LabelSelectionPanelProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents={disabled ? 'none' : 'auto'}
      style={[
        styles.panel,
        {
          bottom: Math.max(insets.bottom, 12),
          backgroundColor: colors.background,
          borderColor: colors.border,
          borderRadius: radius.lg,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => onAction('removeLabel')}
        style={({ pressed }) => [styles.primary, { backgroundColor: colors.danger, borderRadius: radius.md, opacity: pressed ? 0.85 : 1 }]}
      >
        <TagX size={20} color="#ffffff" />
        <Typography color="light" weight="600" numberOfLines={1} style={styles.primaryText}>
          {removeLabelButtonText(t, labelName, count, allInLabel)}
        </Typography>
      </Pressable>
      <View style={styles.row}>
        {[
          { kind: 'removeAll' as const, label: t('labels.removeAll') },
          { kind: 'archive' as const, label: t('threads.archive') },
        ].map(({ kind, label }) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            onPress={() => onAction(kind)}
            style={({ pressed }) => [
              styles.secondary,
              {
                backgroundColor: pressed ? colors.pressed : colors.surface,
                borderColor: colors.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <Typography weight="600" numberOfLines={1}>
              {label}
            </Typography>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  primary: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 12,
  },
  primaryText: { flexShrink: 1, fontSize: 16 },
  row: { flexDirection: 'row', gap: 8 },
  secondary: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
  },
});
