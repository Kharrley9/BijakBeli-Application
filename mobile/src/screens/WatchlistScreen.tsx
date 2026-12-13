import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import EmptyState from '../components/EmptyState';
import ProductImage from '../components/ProductImage';
import AddToCartButton from '../components/AddToCartButton';
import NonHalalBadge from '../components/NonHalalBadge';
import { useWatchlist, priceChange, WatchItem } from '../context/WatchlistContext';
import { useLocation } from '../context/LocationContext';
import { useRadiusKm } from '../components/RadiusChips';
import { productService } from '../services/dataService';
import { prettyName, prettyUnit, rm } from '../utils/format';
import { useT } from '../i18n';

/**
 * "Pantau Harga": the buyer's watched items with today's lowest price next to
 * the price when they saved it. Cheaper items come first.
 */
export default function WatchlistScreen({ navigation }: any) {
  const t = useT();
  const { items, remove, resetPrice } = useWatchlist();
  const { origin, originParams } = useLocation();
  const radiusKm = useRadiusKm();
  const [live, setLive] = useState<Map<string, any>>(new Map());
  const [loading, setLoading] = useState(false);

  const ids = useMemo(() => items.map((i) => i.productId), [items]);
  const load = useCallback(async () => {
    if (!ids.length) return setLive(new Map());
    setLoading(true);
    try {
      const r: any = await productService.byIds(ids, originParams());
      const list: any[] = r?.data?.products || r?.products || [];
      setLive(new Map(list.map((p) => [String(p._id), p])));
    } catch {
      /* keep the last prices */
    } finally {
      setLoading(false);
    }
  }, [ids.join(','), origin?.lat, origin?.lng, radiusKm]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Cheaper now first, then the rest in the order they were saved
  const rows = useMemo(() => {
    const withChange = items.map((it) => {
      const p = live.get(it.productId);
      return { it, p, change: priceChange(it.savedPrice, p?.lowestPrice) };
    });
    return withChange.sort((a, b) => (a.change?.diff ?? 0) - (b.change?.diff ?? 0));
  }, [items, live]);
  const cheaper = rows.filter((r) => r.change && r.change.diff < 0).length;

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Price Watch')} />
      {items.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title={t('No items watched yet')}
          body={t('Tap "Watch price" on any item. We remember today\'s price and show you here when it gets cheaper.')}
        >
          <TouchableOpacity
            style={[commonStyles.primaryButton, { marginTop: spacing.md }]}
            onPress={() => navigation.navigate('Tabs', { screen: 'Search' })}
          >
            <Ionicons name="search" size={18} color={colors.white} />
            <Text style={commonStyles.primaryButtonText}>{t('Find items')}</Text>
          </TouchableOpacity>
        </EmptyState>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.it.productId}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.primary]} />}
          ListHeaderComponent={
            <View style={[styles.summary, cheaper > 0 && styles.summaryGood]}>
              <Ionicons
                name={cheaper > 0 ? 'trending-down' : 'eye-outline'}
                size={22}
                color={cheaper > 0 ? colors.primary : colors.textSecondary}
              />
              <Text style={styles.summaryText}>
                {cheaper > 0
                  ? t(cheaper === 1 ? '{n} item is cheaper than when you saved it' : '{n} items are cheaper than when you saved them', { n: cheaper })
                  : t('Watching {n} items. Prices update every day from KPDN.', { n: items.length })}
              </Text>
            </View>
          }
          renderItem={({ item: r }) => (
            <WatchRow
              it={r.it}
              p={r.p}
              change={r.change}
              located={!!origin}
              radiusKm={radiusKm}
              onOpen={() => navigation.navigate('ProductDetail', { id: r.it.productId })}
              onRemove={() => remove(r.it.productId)}
              onReset={() => resetPrice(r.it.productId, r.p?.lowestPrice ?? null)}
            />
          )}
          ListFooterComponent={<Text style={styles.foot}>{t('Prices: KPDN (data.gov.my)')}</Text>}
        />
      )}
    </View>
  );
}

function WatchRow({
  it,
  p,
  change,
  located,
  radiusKm,
  onOpen,
  onRemove,
  onReset,
}: {
  it: WatchItem;
  p: any;
  change: { diff: number; pct: number } | null;
  located: boolean;
  radiusKm: number;
  onOpen: () => void;
  onRemove: () => void;
  onReset: () => void;
}) {
  const t = useT();
  const now = p?.lowestPrice ?? null;
  const down = !!change && change.diff < 0;
  const up = !!change && change.diff > 0;
  return (
    <TouchableOpacity style={[styles.row, down && styles.rowDown]} activeOpacity={0.85} onPress={onOpen}>
      <ProductImage uri={it.image} label={it.imageLabel} width={72} height={72} radius={radius.md} icon="leaf-outline" />
      <View style={{ flex: 1 }}>
        {it.nonHalal && <NonHalalBadge small style={{ marginBottom: 3 }} />}
        <Text style={styles.name} numberOfLines={2}>{prettyName(it.productName)}</Text>
        {!!it.unit && <Text style={styles.unit}>{prettyUnit(it.unit)}</Text>}

        <View style={styles.priceLine}>
          <Text style={[styles.now, down && { color: colors.primary }, up && { color: colors.discount }]}>{rm(now)}</Text>
          {change && change.diff !== 0 ? (
            <View style={[styles.chip, down ? styles.chipDown : styles.chipUp]}>
              <Ionicons name={down ? 'arrow-down' : 'arrow-up'} size={11} color={down ? colors.primary : colors.discount} />
              <Text style={[styles.chipText, { color: down ? colors.primary : colors.discount }]}>
                RM{Math.abs(change.diff).toFixed(2)}
              </Text>
            </View>
          ) : change ? (
            <View style={[styles.chip, styles.chipSame]}>
              <Text style={[styles.chipText, { color: colors.textSecondary }]}>{t('No change')}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.was}>
          {now == null
            ? located
              ? t('No price within {km} km right now', { km: radiusKm })
              : t('No price right now')
            : it.savedPrice != null
              ? t('When saved: {price}', { price: rm(it.savedPrice) })
              : t('Lowest price today')}
          {now != null && p?.cheapestStore?.storeName ? ` · ${p.cheapestStore.storeName}` : ''}
        </Text>
        {down && (
          <TouchableOpacity onPress={onReset} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
            <Text style={styles.reset}>{t('Use today\'s price as new reference')}</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.actions}>
        <TouchableOpacity onPress={onRemove} hitSlop={8} accessibilityLabel={t('Stop watching')} style={styles.heart}>
          <Ionicons name="heart" size={18} color={colors.white} />
        </TouchableOpacity>
        {p && <AddToCartButton product={p} />}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    marginBottom: spacing.xs,
    ...shadow.sm,
  },
  summaryGood: { backgroundColor: colors.primaryLight },
  summaryText: { flex: 1, fontSize: fontSize.sm, fontWeight: '700', color: colors.text, lineHeight: 19 },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: 'transparent',
    ...shadow.sm,
  },
  rowDown: { borderColor: colors.primaryMid },
  name: { fontSize: fontSize.sm, fontWeight: '800', color: colors.text, lineHeight: 18 },
  unit: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 1 },
  priceLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 6 },
  now: { fontSize: fontSize.lg, fontWeight: '900', color: colors.text },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.full },
  chipDown: { backgroundColor: colors.primaryLight },
  chipUp: { backgroundColor: colors.dangerLight },
  chipSame: { backgroundColor: colors.surface },
  chipText: { fontSize: 11, fontWeight: '900' },
  was: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 3 },
  reset: { fontSize: fontSize.xs, color: colors.primary, fontWeight: '800', marginTop: 6 },
  actions: { alignItems: 'center', justifyContent: 'space-between' },
  heart: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.discount,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { fontSize: 10, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
