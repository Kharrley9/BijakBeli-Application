/**
 * CategorySlider.tsx
 * Home's "Kategori" section as a card carousel: one card per PriceCatcher group
 * (Barangan Segar, Barangan Kering, …) with the group's photo,
 * name and size, and its two cheapest items near the buyer (store + price, real
 * PriceCatcher prices). The centred card is full size, its neighbours peek in at
 * the sides; dots below show where you are. Tap a card for the group, an item for
 * its product page.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, shadow, spacing } from '../theme/theme';
import { useCategories, CategoryGroup } from '../hooks/useCategories';
import { useLanguage, groupLabel } from '../context/LanguageContext';
import { productService } from '../services/dataService';
import { CatalogProduct } from '../types';
import ProductImage from './ProductImage';
import { prettyName } from '../utils/format';

const SCREEN_W = Dimensions.get('window').width;
const CARD_W = Math.round(SCREEN_W * 0.68);
const GAP = spacing.md;
const SNAP = CARD_W + GAP;
const SIDE = (SCREEN_W - CARD_W) / 2; // centres the first and last card
const CARD_H = 298;
const BAND_H = 196; // green band behind the top of the cards

type Origin = { lat: number; lng: number } | null | undefined;

export default function CategorySlider({
  origin,
  radiusKm,
  onPickGroup,
  onPickProduct,
}: {
  origin: Origin;
  radiusKm: number;
  onPickGroup: (group: CategoryGroup, label: string) => void;
  onPickProduct: (productId: string) => void;
}) {
  const { groups, loading } = useCategories();
  const { lang } = useLanguage();
  const scrollX = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const [cheapest, setCheapest] = useState<Record<string, CatalogProduct[]>>({});

  // The two cheapest items of each group near the buyer (one request per group, in parallel)
  const groupKeys = useMemo(() => groups.map((g) => g.key).join('|'), [groups]);
  useEffect(() => {
    if (!groups.length) return;
    let alive = true;
    Promise.all(
      groups.map((g) =>
        productService
          .list({ group: g.key, sort: 'price_asc', limit: 2 }, origin)
          .then((r: any) => [g.key, (r?.products || r?.data?.products || []) as CatalogProduct[]] as const)
          .catch(() => [g.key, [] as CatalogProduct[]] as const)
      )
    ).then((pairs) => {
      if (alive) setCheapest(Object.fromEntries(pairs));
    });
    return () => {
      alive = false;
    };
  }, [groupKeys, origin?.lat, origin?.lng, radiusKm]);

  return (
    <View style={styles.wrap}>
      {/* Band behind the upper half of the cards */}
      <View style={styles.band} />
      <View style={styles.head}>
        <Text style={styles.title}>{lang === 'ms' ? 'Kategori' : 'Shop by Category'}</Text>
        {!!groups.length && (
          <Text style={styles.headSub}>
            {groups.length} {lang === 'ms' ? 'kumpulan' : 'groups'} ·{' '}
            {groups.reduce((n, g) => n + g.productCount, 0)} {lang === 'ms' ? 'barang' : 'items'}
          </Text>
        )}
      </View>

      {loading ? (
        <View style={[styles.loading, { height: CARD_H }]}>
          <ActivityIndicator color={colors.white} />
        </View>
      ) : (
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={SNAP}
          decelerationRate="fast"
          disableIntervalMomentum
          contentContainerStyle={{ paddingHorizontal: SIDE - GAP / 2 }}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
            useNativeDriver: true,
            listener: (e: any) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / SNAP);
              if (i !== index) setIndex(Math.max(0, Math.min(groups.length - 1, i)));
            },
          })}
        >
          {groups.map((g, i) => {
            const inputRange = [(i - 1) * SNAP, i * SNAP, (i + 1) * SNAP];
            const scale = scrollX.interpolate({ inputRange, outputRange: [0.88, 1, 0.88], extrapolate: 'clamp' });
            const opacity = scrollX.interpolate({ inputRange, outputRange: [0.75, 1, 0.75], extrapolate: 'clamp' });
            const label = groupLabel(g, lang);
            const items = cheapest[g.key];
            return (
              <Animated.View key={g.key} style={[styles.slot, { transform: [{ scale }], opacity }]}>
                <TouchableOpacity
                  style={styles.card}
                  activeOpacity={0.92}
                  onPress={() => onPickGroup(g, label)}
                  accessibilityRole="button"
                  accessibilityLabel={lang === 'ms' ? `${label}, ${g.productCount} barang` : `${label}, ${g.productCount} items`}
                >
                  <View style={styles.photoWrap}>
                    <ProductImage uri={g.image} width={CARD_W - 40} height={112} radius={radius.md} icon={g.icon} />
                  </View>

                  <Text style={styles.name} numberOfLines={2}>{label.toUpperCase()}</Text>
                  <Text style={styles.count}>
                    ( {g.categories.length} {lang === 'ms' ? 'kategori' : 'categories'} · {g.productCount}{' '}
                    {lang === 'ms' ? 'barang' : 'items'} )
                  </Text>

                  <View style={styles.rows}>
                    {items === undefined ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : items.length === 0 ? (
                      <Text style={styles.none}>
                        {origin
                          ? lang === 'ms'
                            ? `Tiada harga dalam ${radiusKm} km`
                            : `No prices within ${radiusKm} km`
                          : '—'}
                      </Text>
                    ) : (
                      items.map((p) => (
                        <TouchableOpacity
                          key={p._id}
                          style={styles.row}
                          onPress={() => onPickProduct(p._id)}
                          hitSlop={4}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.itemName} numberOfLines={1}>
                              {prettyName(p.productName)}
                            </Text>
                            {!!p.cheapestStore && (
                              <Text style={styles.store} numberOfLines={1}>
                                {(p.cheapestStore.mallName || p.cheapestStore.storeName).toUpperCase()}
                              </Text>
                            )}
                          </View>
                          <Text style={styles.price}>
                            {p.lowestPrice != null ? `RM ${p.lowestPrice.toFixed(2)}` : '—'}
                          </Text>
                        </TouchableOpacity>
                      ))
                    )}
                  </View>

                  <View style={styles.go}>
                    <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                  </View>
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </Animated.ScrollView>
      )}

      {/* Dots: the current card is a wide pill */}
      {groups.length > 1 && (
        <View style={styles.dots}>
          {groups.map((g, i) => (
            <View key={g.key} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: spacing.sm },
  band: {
    position: 'absolute',
    top: -1, // overlaps the header by a pixel: no seam
    left: 0,
    right: 0,
    height: BAND_H,
    backgroundColor: colors.primaryDark,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  title: { fontSize: fontSize.lg, fontWeight: '800', color: colors.white },
  headSub: { fontSize: fontSize.xs, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  loading: { alignItems: 'center', justifyContent: 'center' },
  slot: { width: CARD_W, marginHorizontal: GAP / 2 },
  card: {
    height: CARD_H,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    overflow: 'hidden',
    ...shadow.md,
  },
  photoWrap: { alignItems: 'center' },
  name: {
    marginTop: spacing.md,
    textAlign: 'center',
    fontSize: fontSize.md + 1,
    fontWeight: '900',
    color: colors.text,
    letterSpacing: 0.3,
  },
  count: { textAlign: 'center', fontSize: fontSize.sm, fontWeight: '700', color: colors.textMuted, marginTop: 2 },
  rows: { flex: 1, justifyContent: 'flex-end', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemName: { fontSize: fontSize.xs + 1, fontWeight: '700', color: colors.text },
  store: { fontSize: 10, color: colors.textSecondary, letterSpacing: 0.3, marginTop: 1 },
  price: { fontSize: fontSize.md, fontWeight: '900', color: colors.text },
  none: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center' },
  go: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 26,
    height: 26,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: spacing.md },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: '#9CCFAE' },
  dotOn: { width: 26, backgroundColor: colors.primaryDark },
});
