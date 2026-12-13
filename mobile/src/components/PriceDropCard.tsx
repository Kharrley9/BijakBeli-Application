import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, shadow, spacing } from '../theme/theme';
import ProductImage from './ProductImage';
import NonHalalBadge from './NonHalalBadge';
import { prettyName, prettyUnit, rm } from '../utils/format';

export interface PriceDrop {
  product: {
    _id: string;
    productName: string;
    unit?: string;
    image?: string;
    imageLabel?: { title?: string; sub?: string };
    nonHalal?: boolean;
  };
  /** Median price across Malaysia about a week ago, and now */
  was: number;
  now: number;
  dropPct: number;
  since: string;
  date: string;
}

/** A "price fell this week" card: photo, −% ribbon, old price struck through, new price. */
export function PriceDropCard({
  drop,
  width,
  onPress,
  style,
}: {
  drop: PriceDrop;
  width: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const p = drop.product;
  return (
    <TouchableOpacity style={[styles.card, { width }, style]} onPress={onPress} activeOpacity={0.85}>
      <View>
        <ProductImage uri={p.image} label={p.imageLabel} width={width} height={width * 0.72} icon="leaf-outline" />
        <View style={styles.ribbon}>
          <Ionicons name="arrow-down" size={11} color={colors.white} />
          <Text style={styles.ribbonText}>{drop.dropPct}%</Text>
        </View>
        {p.nonHalal && <NonHalalBadge small style={styles.nonHalal} />}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>{prettyName(p.productName)}</Text>
        {!!p.unit && <Text style={styles.unit} numberOfLines={1}>{prettyUnit(p.unit)}</Text>}
        <View style={styles.prices}>
          <Text style={styles.now}>{rm(drop.now)}</Text>
          <Text style={styles.was}>{rm(drop.was)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow.sm,
  },
  ribbon: {
    position: 'absolute',
    left: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.discount,
  },
  ribbonText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  nonHalal: { position: 'absolute', right: 8, top: 8 },
  body: { padding: spacing.md, paddingTop: spacing.sm },
  name: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, lineHeight: 18, minHeight: 36 },
  unit: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 1 },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  now: { fontSize: fontSize.md + 1, fontWeight: '900', color: colors.primary },
  was: { fontSize: fontSize.xs, color: colors.textMuted, textDecorationLine: 'line-through' },
});
