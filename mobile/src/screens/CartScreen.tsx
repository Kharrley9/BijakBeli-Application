import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import { useCart, CartItem } from '../context/CartContext';
import { useLocation } from '../context/LocationContext';
import { useRadiusKm } from '../components/RadiusChips';
import { cartService } from '../services/dataService';
import { BasketComparison } from '../types';
import EmptyState from '../components/EmptyState';
import NonHalalBadge from '../components/NonHalalBadge';
import ProductImage from '../components/ProductImage';
import { imageSource } from '../utils/imageSource';
import { prettyName, prettyUnit } from '../utils/format';
import { useT } from '../i18n';
import BudgetCard from '../components/BudgetCard';
import { shareShoppingList } from '../utils/shareList';

/**
 * The cart: products picked from any category or store. Shows, live, where each
 * item is sold near the buyer and a preview of the best total; "Compare Prices"
 * opens the full store ranking (CartCompare).
 */
export default function CartScreen({ navigation }: any) {
  const { items, setQuantity, remove, clear, ready } = useCart();
  const t = useT();
  const { origin, originParams } = useLocation();
  const radiusKm = useRadiusKm();
  const [preview, setPreview] = useState<BasketComparison | null>(null);
  const [checking, setChecking] = useState(false);

  // Price the cart quietly as it changes (debounced), for availability + a teaser
  const key = useMemo(() => items.map((i) => `${i.productId}:${i.quantity}`).join(','), [items]);
  useEffect(() => {
    if (!items.length) {
      setPreview(null);
      return;
    }
    let alive = true;
    setChecking(true);
    const t = setTimeout(() => {
      cartService
        .compare(items.map(({ productId, quantity }) => ({ productId, quantity })), originParams())
        .then((res: any) => alive && setPreview(res?.data || null))
        .catch(() => alive && setPreview(null))
        .finally(() => alive && setChecking(false));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [key, origin?.lat, origin?.lng, radiusKm]);

  const info = useMemo(() => new Map((preview?.items || []).map((i) => [i.productId, i])), [preview]);
  const units = items.reduce((n, i) => n + i.quantity, 0);
  // For the budget: the best store's items total, else each item at its cheapest
  const mixedEstimate = (preview?.items || []).reduce(
    (n, i) => (i.cheapestPrice != null ? n + i.cheapestPrice * i.quantity : n),
    0
  );
  const estimate = preview?.best ? preview.best.subtotal : preview && mixedEstimate > 0 ? mixedEstimate : null;

  const confirmClear = () =>
    Alert.alert(t('Clear cart'), t('Remove all items from your cart?'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Clear'), style: 'destructive', onPress: clear },
    ]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t('My Cart')}</Text>
          <Text style={styles.subtitle}>
            {items.length
              ? `${t(items.length === 1 ? '{n} product' : '{n} products', { n: items.length })} · ${t(units === 1 ? '{n} unit' : '{n} units', { n: units })}`
              : t('Pick items from any category or store')}
          </Text>
        </View>
        {items.length > 0 && (
          <TouchableOpacity
            onPress={() => shareShoppingList(items, preview)}
            style={styles.shareBtn}
            hitSlop={8}
            accessibilityLabel={t('Share list')}
          >
            <Ionicons name="share-social-outline" size={15} color={colors.primary} />
            <Text style={styles.shareText}>{t('Share')}</Text>
          </TouchableOpacity>
        )}
        {items.length > 0 && (
          <TouchableOpacity onPress={confirmClear} style={styles.clearBtn} hitSlop={8}>
            <Ionicons name="trash-outline" size={15} color={colors.discount} />
            <Text style={styles.clearText}>{t('Clear')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {!ready ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="cart-outline"
          title={t('Your cart is empty')}
          body={t('Add items from any category or store, then compare what your whole list costs at each supermarket.')}
        >
          <TouchableOpacity
            style={[commonStyles.primaryButton, { marginTop: spacing.md }]}
            onPress={() => navigation.navigate('Search')}
          >
            <Ionicons name="search" size={18} color={colors.white} />
            <Text style={commonStyles.primaryButtonText}>{t('Find items')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.basketCta} onPress={() => navigation.navigate('BasicBasket')} activeOpacity={0.85}>
            <View style={styles.basketIcon}>
              <Ionicons name="basket" size={20} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.basketTitle}>{t('Start with the Basic Basket')}</Text>
              <Text style={styles.basketSub}>{t('Rice, oil, sugar, eggs and more in one tap')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.accentDark} />
          </TouchableOpacity>
        </EmptyState>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.productId}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <>
            <BudgetCard estimate={estimate} checking={checking} mixed={!preview?.best} />
            <Teaser
              preview={preview}
              checking={checking}
              located={!!origin}
              radiusKm={radiusKm}
              onPress={() => navigation.navigate('CartCompare')}
            />
            </>
          }
          renderItem={({ item }) => (
            <CartRow
              item={item}
              info={info.get(item.productId)}
              checking={checking && !preview}
              radiusKm={preview?.radiusKm}
              onOpen={() => navigation.navigate('ProductDetail', { id: item.productId })}
              onQty={(q) => setQuantity(item.productId, q)}
              onRemove={() => remove(item.productId)}
            />
          )}
        />
      )}

      {items.length > 0 && (
        <View style={styles.bottom}>
          <TouchableOpacity
            style={[commonStyles.primaryButton, styles.compareBtn]}
            onPress={() => navigation.navigate('CartCompare')}
          >
            <Ionicons name="git-compare-outline" size={19} color={colors.white} />
            <Text style={commonStyles.primaryButtonText}>{t('Compare Prices')}</Text>
            <View style={styles.countPill}>
              <Text style={styles.countText}>{items.length}</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

function Teaser({
  preview,
  checking,
  located,
  radiusKm,
  onPress,
}: {
  preview: BasketComparison | null;
  checking: boolean;
  located: boolean;
  radiusKm: number;
  onPress: () => void;
}) {
  const t = useT();
  if (!preview) {
    return checking ? (
      <View style={[styles.teaser, styles.teaserQuiet]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.teaserQuietText}>{t('Checking prices…')}</Text>
      </View>
    ) : null;
  }
  if (!preview.best) {
    return (
      <View style={[styles.teaser, styles.teaserWarn]}>
        <Ionicons name="information-circle" size={20} color={colors.accentDark} />
        <Text style={styles.teaserWarnText}>
          {located
            ? t('No single store within {km} km sells everything in your cart. Compare to see what each store has.', { km: radiusKm })
            : t('No single store sells everything in your cart. Compare to see what each store has.')}
        </Text>
      </View>
    );
  }
  const b = preview.best;
  return (
    <TouchableOpacity style={styles.teaser} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.teaserIcon}>
        <Ionicons name="trophy" size={18} color={colors.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.teaserLabel}>{located ? t('Best total near you') : t('Best total')}</Text>
        <Text style={styles.teaserStore} numberOfLines={1}>
          {b.store.mallName || b.store.storeName}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.teaserTotal}>RM{b.total.toFixed(2)}</Text>
        {b.travelCost != null && (
          <Text style={styles.teaserPetrol}>{t('incl. RM{amount} petrol', { amount: b.travelCost.toFixed(2) })}</Text>
        )}
        {!!preview.summary?.savingsVsWorst && (
          <Text style={styles.teaserSave}>{t('save up to RM{amount}', { amount: preview.summary.savingsVsWorst.toFixed(2) })}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

function CartRow({
  item,
  info,
  checking,
  radiusKm,
  onOpen,
  onQty,
  onRemove,
}: {
  item: CartItem;
  info?: BasketComparison['items'][number];
  checking: boolean;
  radiusKm?: number | null;
  onOpen: () => void;
  onQty: (q: number) => void;
  onRemove: () => void;
}) {
  const t = useT();
  let status: React.ReactNode = null;
  if (info) {
    status =
      info.availableAt > 0 ? (
        <Text style={styles.avail} numberOfLines={1}>
          <Ionicons name="storefront" size={11} color={colors.primary} />{' '}
          {radiusKm
            ? t(info.availableAt === 1 ? '{n} store nearby' : '{n} stores nearby', { n: info.availableAt })
            : t(info.availableAt === 1 ? '{n} store' : '{n} stores', { n: info.availableAt })}
          {' · '}{t('from RM{price}', { price: info.cheapestPrice?.toFixed(2) })}
        </Text>
      ) : (
        <Text style={styles.unavail} numberOfLines={1}>
          <Ionicons name="close-circle" size={11} color={colors.discount} />{' '}
          {radiusKm ? t('Not sold within {km} km', { km: radiusKm }) : t('No store has a price for this')}
        </Text>
      );
  } else if (checking) {
    status = <Text style={styles.checking}>{t('Checking…')}</Text>;
  }

  return (
    <View style={styles.row}>
      <TouchableOpacity style={styles.rowMain} onPress={onOpen} activeOpacity={0.75}>
        <ProductImage uri={item.image} label={item.imageLabel} width={60} height={60} radius={radius.md} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={2}>{prettyName(item.productName)}</Text>
          {item.nonHalal && <NonHalalBadge small style={{ marginTop: 2 }} />}
          {!!item.unit && <Text style={styles.unit}>{t('per {unit}', { unit: prettyUnit(item.unit) })}</Text>}
          {status}
        </View>
      </TouchableOpacity>
      <View style={styles.rowSide}>
        <TouchableOpacity onPress={onRemove} hitSlop={8} accessibilityLabel={t('Remove from cart')}>
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={styles.stepper}>
          <TouchableOpacity
            style={styles.stepBtn}
            onPress={() => onQty(item.quantity - 1)}
            hitSlop={6}
            accessibilityLabel={t('One less')}
          >
            <Ionicons name={item.quantity === 1 ? 'trash-outline' : 'remove'} size={14} color={colors.primary} />
          </TouchableOpacity>
          <Text style={styles.qty}>{item.quantity}</Text>
          <TouchableOpacity
            style={styles.stepBtn}
            onPress={() => onQty(item.quantity + 1)}
            hitSlop={6}
            accessibilityLabel={t('One more')}
          >
            <Ionicons name="add" size={14} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    ...shadow.sm,
    zIndex: 1,
  },
  title: { fontSize: fontSize.xl, fontWeight: '900', color: colors.text },
  subtitle: { fontSize: fontSize.xs + 1, color: colors.textSecondary, marginTop: 1 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
    marginRight: spacing.sm,
  },
  shareText: { fontSize: fontSize.xs, fontWeight: '800', color: colors.primary },
  basketCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.accentLight,
    alignSelf: 'stretch',
  },
  basketIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basketTitle: { fontSize: fontSize.sm, fontWeight: '900', color: colors.text },
  basketSub: { fontSize: fontSize.xs, color: colors.accentDark, marginTop: 1 },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.dangerLight,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  clearText: { color: colors.discount, fontWeight: '800', fontSize: fontSize.xs + 1 },
  list: { padding: spacing.lg, paddingBottom: 120 },

  teaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  teaserIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teaserLabel: { fontSize: 10, fontWeight: '900', color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.4 },
  teaserStore: { fontSize: fontSize.sm + 1, fontWeight: '800', color: colors.text, marginTop: 1 },
  teaserTotal: { fontSize: fontSize.lg, fontWeight: '900', color: colors.primary },
  teaserPetrol: { fontSize: 10, color: colors.textSecondary },
  teaserSave: { fontSize: 10, fontWeight: '700', color: colors.accentDark },
  teaserQuiet: { backgroundColor: colors.white, borderColor: colors.border },
  teaserQuietText: { fontSize: fontSize.sm, color: colors.textSecondary },
  teaserWarn: { backgroundColor: colors.accentLight, borderColor: '#FDE3A7', alignItems: 'flex-start' },
  teaserWarnText: { flex: 1, fontSize: fontSize.xs + 1, color: colors.accentDark, lineHeight: 18 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    ...shadow.sm,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: 60, height: 60 },
  name: { fontSize: fontSize.sm + 1, fontWeight: '700', color: colors.text, lineHeight: 18 },
  unit: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  avail: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary, marginTop: 3 },
  unavail: { fontSize: fontSize.xs, fontWeight: '700', color: colors.discount, marginTop: 3 },
  checking: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 3 },
  rowSide: { alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm, alignSelf: 'stretch' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.full,
    padding: 3,
  },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { minWidth: 16, textAlign: 'center', fontSize: fontSize.sm, fontWeight: '900', color: colors.primary },

  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    ...shadow.md,
  },
  compareBtn: { minHeight: 52 },
  countPill: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: colors.white, fontWeight: '900', fontSize: fontSize.xs + 1 },
});
