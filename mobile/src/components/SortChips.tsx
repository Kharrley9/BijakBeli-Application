import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import { SORT_OPTIONS } from '../constants';
import { useT } from '../i18n';

export default function SortChips({
  value,
  onChange,
  onFilterPress,
  filterCount = 0,
  extraOptions = [],
}: {
  value: string;
  onChange: (v: string) => void;
  onFilterPress?: () => void;
  filterCount?: number;
  /** Shown before the standard sorts, e.g. the daily picks a list was opened with. */
  extraOptions?: { value: string; label: string }[];
}) {
  const t = useT();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {[...extraOptions, ...SORT_OPTIONS].map((o) => {
        const active = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onChange(o.value)}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(o.label)}</Text>
          </TouchableOpacity>
        );
      })}
      {onFilterPress && (
        <TouchableOpacity style={[styles.chip, styles.filterChip]} onPress={onFilterPress}>
          <Ionicons name="options-outline" size={14} color={colors.text} />
          <Text style={styles.chipText}>
            {t('Filters')}{filterCount ? ` (${filterCount})` : ''}
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: spacing.sm, paddingRight: spacing.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: 7,
    backgroundColor: colors.white,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterChip: { backgroundColor: colors.background },
  chipText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '700' },
  chipTextActive: { color: colors.white },
});
