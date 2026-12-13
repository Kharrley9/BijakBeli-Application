import React from 'react';
import { Text, TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import { useWatchlist } from '../context/WatchlistContext';
import { useT } from '../i18n';

type Product = {
  _id: string;
  productName: string;
  unit?: string;
  image?: string;
  imageLabel?: { title?: string; sub?: string };
  nonHalal?: boolean;
};

/**
 * ♥ "Watch price": saves the item with today's lowest price, so Home and the
 * watchlist can say when it gets cheaper.
 *  - "pill": labelled button (product page)
 *  - "icon": round heart (cards, headers)
 */
export default function WatchButton({
  product,
  price,
  variant = 'pill',
  style,
}: {
  product: Product;
  price?: number | null;
  variant?: 'pill' | 'icon';
  style?: StyleProp<ViewStyle>;
}) {
  const { isWatched, toggle } = useWatchlist();
  const t = useT();
  const on = isWatched(product._id);
  const label = on ? t('Watching price') : t('Watch price');

  if (variant === 'icon') {
    return (
      <TouchableOpacity
        style={[styles.icon, on && styles.iconOn, style]}
        onPress={() => toggle(product, price)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
      >
        <Ionicons name={on ? 'heart' : 'heart-outline'} size={17} color={on ? colors.white : colors.discount} />
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      style={[styles.pill, on && styles.pillOn, style]}
      onPress={() => toggle(product, price)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
    >
      <Ionicons name={on ? 'heart' : 'heart-outline'} size={16} color={on ? colors.white : colors.discount} />
      <Text style={[styles.pillText, on && styles.pillTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    minHeight: 36,
    borderRadius: radius.full,
    backgroundColor: colors.dangerLight,
  },
  pillOn: { backgroundColor: colors.discount },
  pillText: { fontSize: fontSize.sm, fontWeight: '800', color: colors.discount },
  pillTextOn: { color: colors.white },
  icon: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOn: { backgroundColor: colors.discount },
});
