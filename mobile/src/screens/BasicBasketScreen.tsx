import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import EmptyState from '../components/EmptyState';
import ProductImage from '../components/ProductImage';
import { useCart } from '../context/CartContext';
import { useLocation } from '../context/LocationContext';
import { useRadiusKm } from '../components/RadiusChips';
import { productService } from '../services/dataService';
import { prettyName, prettyUnit, rm } from '../utils/format';
import { useT } from '../i18n';

/**
 * "Bakul Asas": a ready-made list of basic kitchen items (rice, oil, sugar, eggs…).
 * The buyer unticks what they don't need, adds the rest to the cart in one tap and
 * goes straight to the store comparison.
 */
export default function BasicBasketScreen({ navigation }: any) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { add, quantityOf } = useCart();
  const { origin, originParams } = useLocation();
  const radiusKm = useRadiusKm();
  const [products, setProducts] = useState<any[]>([]);
  const [unavailable, setUnavailable] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const r: any = await productService.basicBasket(originParams());
      const d = r?.data || r;
      const list: any[] = d?.products || [];
      setProducts(list);
      setUnavailable(d?.unavailable || 0);
      setPicked(new Set(list.map((p) => String(p._id))));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [origin?.lat, origin?.lng, radiusKm]);

  useEffect(() => { load(); }, [load]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const chosen = useMemo(() => products.filter((p) => picked.has(String(p._id))), [products, picked]);
  const floor = chosen.reduce((n, p) => n + (p.lowestPrice || 0), 0);

  const addAll = (thenCompare: boolean) => {
    // Items already in the cart keep their quantity
    for (const p of chosen) if (!quantityOf(p._id)) add(p);
    if (thenCompare) navigation.navigate('CartCompare');
    else navigation.navigate('Tabs', { screen: 'Cart' });
  };

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Basic Basket')} />
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : failed || products.length === 0 ? (
        <EmptyState
          icon="basket-outline"
          title={failed ? t('Could not load prices') : t('No basket items priced near you')}
          body={failed ? t('Check your connection and try again.') : t('Choose a wider distance in Nearby.')}
        >
          <TouchableOpacity style={[commonStyles.secondaryButton, { marginTop: spacing.md }]} onPress={load}>
            <Ionicons name="refresh" size={18} color={colors.primary} />
            <Text style={commonStyles.secondaryButtonText}>{t('Try again')}</Text>
          </TouchableOpacity>
        </EmptyState>
      ) : (
        <>
          <FlatList
            data={products}
            keyExtractor={(p) => String(p._id)}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <View style={styles.hero}>
                <View style={styles.heroIcon}>
                  <Ionicons name="basket" size={26} color={colors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroTitle}>{t('Basic kitchen items, ready to go')}</Text>
                  <Text style={styles.heroText}>
                    {t('Untick what you already have. We add the rest to your cart and show which store is cheapest for all of it.')}
                  </Text>
                </View>
              </View>
            }
            renderItem={({ item: p }) => {
              const on = picked.has(String(p._id));
              return (
                <TouchableOpacity
                  style={[styles.row, !on && styles.rowOff]}
                  onPress={() => toggle(String(p._id))}
                  activeOpacity={0.8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                >
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on && <Ionicons name="checkmark" size={16} color={colors.white} />}
                  </View>
                  <ProductImage uri={p.image} label={p.imageLabel} width={52} height={52} radius={radius.sm} icon="leaf-outline" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={2}>{prettyName(p.productName)}</Text>
                    <Text style={styles.unit}>
                      {[prettyUnit(p.unit), quantityOf(p._id) ? t('In cart') : ''].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.from}>{t('from')}</Text>
                    <Text style={styles.price}>{rm(p.lowestPrice)}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
            ListFooterComponent={
              <Text style={styles.foot}>
                {unavailable > 0
                  ? (origin
                      ? t('{n} basket items have no price within {km} km and are left out.', { n: unavailable, km: radiusKm })
                      : t('{n} basket items have no price right now and are left out.', { n: unavailable })) + '\n'
                  : ''}
                {t('Prices: KPDN (data.gov.my)')}
              </Text>
            }
          />
          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{t('{n} of {total} items', { n: chosen.length, total: products.length })}</Text>
              <Text style={styles.totalHint}>{t('from {price}', { price: rm(floor) })}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TouchableOpacity
                style={[commonStyles.secondaryButton, { flex: 1 }]}
                disabled={!chosen.length}
                onPress={() => addAll(false)}
              >
                <Ionicons name="cart-outline" size={18} color={colors.primary} />
                <Text style={commonStyles.secondaryButtonText} numberOfLines={1}>{t('Cart only')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[commonStyles.primaryButton, { flex: 1.3 }, !chosen.length && { opacity: 0.5 }]}
                disabled={!chosen.length}
                onPress={() => addAll(true)}
              >
                <Ionicons name="git-compare-outline" size={18} color={colors.white} />
                <Text style={commonStyles.primaryButtonText}>{t('Add & Compare')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  hero: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryDark,
    marginBottom: spacing.sm,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { color: colors.white, fontSize: fontSize.md, fontWeight: '900' },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: fontSize.xs + 1, marginTop: 4, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    ...shadow.sm,
  },
  rowOff: { opacity: 0.55 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  name: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, lineHeight: 18 },
  unit: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  from: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  price: { fontSize: fontSize.md, fontWeight: '900', color: colors.primary },
  foot: { fontSize: 10, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md, lineHeight: 15 },
  bottom: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    ...shadow.md,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontSize: fontSize.sm, fontWeight: '800', color: colors.text },
  totalHint: { fontSize: fontSize.sm, fontWeight: '800', color: colors.primary },
});
