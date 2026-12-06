import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize } from '../theme/theme';
import { useT } from '../i18n';

/** Smaller drops than this are ordinary day-to-day noise, not worth a badge. */
export const MIN_SAVING_PCT = 3;

/**
 * "↓ 41% below usual price" on the shoppers' daily picks: the cheapest price
 * (near the buyer, if located) against the item's median price over every store.
 */
export default function SavingBadge({
  pct,
  style,
}: {
  pct?: number | null;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useT();
  if (pct == null || pct < MIN_SAVING_PCT) return null;
  return (
    <View style={[styles.row, style]}>
      <Ionicons name="trending-down" size={12} color={colors.discount} />
      <Text style={styles.text} numberOfLines={1}>
        {t('{n}% below usual price', { n: pct })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  text: { flexShrink: 1, fontSize: fontSize.xs, fontWeight: '800', color: colors.discount },
});
