/**
 * HomeScreen.tsx — green gradient header + soft content area:
 *
 *  ┌────────────────────────────────────┐  (green gradient)
 *  │ (K) Hai, Khalil 👋            [⌖]  │
 *  │     📍 Near … ›                    │
 *  │ [ 🔍 What do you want to buy?  → ] │
 *  ├────────────────────────────────────┤
 *  │ Kategori   ‹ [ card ] [ca… ›       │  (slider on a green band)
 *  │ Daily Picks       [card] [card]    │
 *  │ Stores Near You                    │
 *  └────────────────────────────────────┘
 */
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Circle, Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import FillSvg from '../components/FillSvg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { colors, fontSize, radius, shadow, spacing } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { useLanguage } from '../context/LanguageContext';
import { productService, storeService, placeService } from '../services/dataService';
import { useRadiusKm } from '../components/RadiusChips';
import CategorySlider from '../components/CategorySlider';
import NonHalalBadge from '../components/NonHalalBadge';
import AddToCartButton from '../components/AddToCartButton';
import ProductImage from '../components/ProductImage';
import StoreCard from '../components/StoreCard';
import { prettyName, storeCountLabel } from '../utils/format';
import { useT } from '../i18n';
import SavingBadge from '../components/SavingBadge';
import { PriceDropCard, PriceDrop } from '../components/PriceDropCard';
import { useWatchlist, priceChange } from '../context/WatchlistContext';
import { useCart } from '../context/CartContext';
import { setPref, usePref } from '../utils/prefs';
import { rm } from '../utils/format';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - spacing.lg * 2 - spacing.md) / 2;
const DROP_W = Math.min(156, SCREEN_W * 0.4);

export default function HomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const { origin, originMode, refreshGps } = useLocation();
  const focused = useIsFocused();
  const { lang, setLang } = useLanguage();
  const t = useT();

  const [products, setProducts]   = useState<any[]>([]);
  const [nearby, setNearby]       = useState<any[]>([]);
  const [malls, setMalls]         = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [drops, setDrops]         = useState<PriceDrop[]>([]);
  const [watchLive, setWatchLive] = useState<Map<string, any>>(new Map());
  const watch = useWatchlist();
  const { count: cartCount } = useCart();
  const howToDismissed = usePref('howToDismissed');
  const watchIds = watch.items.map((w) => w.productId).join(',');
  const radiusKm = useRadiusKm();

  const load = useCallback(async () => {
    // Shoppers' daily picks: everyday items (stocked by most stores) furthest below
    // their usual price, priced within the buyer's radius when we know where they are
    try {
      const r: any = await productService.list({ sort: 'daily', limit: 10 }, origin);
      setProducts((r?.data?.products || r?.products || []).slice(0, 6));
    } catch {}

    // Prices down this week (national median)
    try {
      const r: any = await productService.priceDrops(10);
      setDrops(r?.data?.drops || []);
    } catch {}

    // Today's prices of watched items, to spot the ones that got cheaper
    if (watchIds) {
      try {
        const r: any = await productService.byIds(watchIds.split(','), origin);
        const list: any[] = r?.data?.products || r?.products || [];
        setWatchLive(new Map(list.map((p) => [String(p._id), p])));
      } catch {}
    } else {
      setWatchLive(new Map());
    }

    // Stores near me
    if (origin) {
      try {
        const r: any = await storeService.getNearby({
          lat: origin.lat, lng: origin.lng,
          maxKm: radiusKm, limit: 4,
        });
        setNearby(r?.data || r || []);
      } catch {}
    } else {
      setNearby([]);
    }

    // Nearest malls (Google Places, via our server). Empty when the key isn't configured.
    if (origin) {
      try {
        const r: any = await placeService.getNearbyMalls({ lat: origin.lat, lng: origin.lng, radiusKm, limit: 5 });
        setMalls(r?.data || []);
      } catch { setMalls([]); }
    } else {
      setMalls([]);
    }
  }, [user?.preferredState, origin?.lat, origin?.lng, radiusKm, watchIds]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    if (originMode === 'gps') await refreshGps();
    await load();
    setRefreshing(false);
  };

  const locationText = malls[0]
    ? t('Near {place}', { place: malls[0].name })
    : origin ? (user?.preferredState || t('Near you')) : t('Add your location first');
  const firstName = (user?.fullName || '').trim().split(/\s+/)[0];
  const initial = (firstName || 'U').charAt(0).toUpperCase();

  // Watched items that are cheaper now than when saved
  const watchDrops = watch.items
    .map((w) => ({ w, now: watchLive.get(w.productId)?.lowestPrice, change: priceChange(w.savedPrice, watchLive.get(w.productId)?.lowestPrice) }))
    .filter((x) => x.change && x.change.diff < 0)
    .sort((a, b) => (a.change!.diff) - (b.change!.diff));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {focused && <StatusBar style="light" />}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.white}
            colors={[colors.primary]}
            progressBackgroundColor={colors.white}
          />
        }
      >
        {/* ── Green header ── */}
        <View style={styles.header}>
          <HeaderBackdrop />

          <View style={styles.topRow}>
            <TouchableOpacity
              style={styles.avatar}
              onPress={() => navigation.navigate('Profile')}
              accessibilityLabel={t('Profile')}
            >
              <Text style={styles.avatarText}>{initial}</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.hello} numberOfLines={1}>
                {firstName ? t('Hi, {name}', { name: firstName }) : t('Hi')} 👋
              </Text>
              <TouchableOpacity style={styles.locationRow} onPress={() => navigation.navigate('Nearby')}>
                <Ionicons name="location" size={13} color={colors.accentLight} />
                <Text style={styles.locationText} numberOfLines={1}>{locationText}</Text>
                <Ionicons name="chevron-down" size={13} color={colors.white} />
              </TouchableOpacity>
            </View>
            {/* Language: Bahasa Melayu / English (same setting as in Settings) */}
            <View style={styles.langSwitch} accessibilityRole="radiogroup">
              {(['ms', 'en'] as const).map((l) => (
                <TouchableOpacity
                  key={l}
                  style={[styles.langOpt, lang === l && styles.langOptOn]}
                  onPress={() => setLang(l)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: lang === l }}
                  accessibilityLabel={l === 'ms' ? 'Bahasa Melayu' : 'English'}
                  hitSlop={4}
                >
                  <Text style={[styles.langText, lang === l && styles.langTextOn]}>{l === 'ms' ? 'BM' : 'EN'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity style={styles.searchPill} activeOpacity={0.9} onPress={() => navigation.navigate('Search')}>
            <Ionicons name="search" size={18} color={colors.primary} />
            <Text style={styles.searchText} numberOfLines={1}>{t('What do you want to buy?')}</Text>
            <View style={styles.searchGo}>
              <Ionicons name="arrow-forward" size={16} color={colors.white} />
            </View>
          </TouchableOpacity>

          {/* Quick actions: the app's main jobs, one tap each */}
          <View style={styles.quickRow}>
            <QuickAction icon="basket" tint={colors.accentDark} label={t('Basic Basket')} onPress={() => navigation.navigate('BasicBasket')} />
            <QuickAction icon="heart" tint={colors.discount} label={t('Price Watch')} badge={watchDrops.length || undefined} onPress={() => navigation.navigate('Watchlist')} />
            <QuickAction icon="scan" tint={colors.info} label={t('Scan')} onPress={() => navigation.navigate('Scan')} />
            <QuickAction icon="git-compare" tint={colors.primary} label={t('Compare Cart')} badge={cartCount || undefined} onPress={() => navigation.navigate(cartCount ? 'CartCompare' : 'Cart')} />
          </View>
        </View>

        {/* ── Categories: card slider on a band continuing the header ── */}
        <CategorySlider
          origin={origin}
          radiusKm={radiusKm}
          onPickGroup={(g, label) => navigation.navigate('CategoryBrowse', { group: g.key, label })}
          onPickProduct={(id) => navigation.navigate('ProductDetail', { id })}
        />

        {/* ── Content sheet ── */}
        <View style={styles.sheet}>
          {!howToDismissed && <HowTo onClose={() => setPref('howToDismissed', true)} />}

          {watchDrops.length > 0 && (
            <TouchableOpacity style={styles.watchAlert} activeOpacity={0.85} onPress={() => navigation.navigate('Watchlist')}>
              <View style={styles.watchAlertHead}>
                <View style={styles.watchAlertIcon}>
                  <Ionicons name="trending-down" size={18} color={colors.white} />
                </View>
                <Text style={styles.watchAlertTitle}>
                  {t(watchDrops.length === 1 ? '{n} watched item is cheaper now' : '{n} watched items are cheaper now', { n: watchDrops.length })}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.primary} />
              </View>
              {watchDrops.slice(0, 3).map(({ w, now, change }) => (
                <View key={w.productId} style={styles.watchLine}>
                  <Text style={styles.watchName} numberOfLines={1}>{prettyName(w.productName)}</Text>
                  <Text style={styles.watchWas}>{rm(w.savedPrice)}</Text>
                  <Ionicons name="arrow-forward" size={11} color={colors.textMuted} />
                  <Text style={styles.watchNow}>{rm(now)}</Text>
                  <Text style={styles.watchSave}>-RM{Math.abs(change!.diff).toFixed(2)}</Text>
                </View>
              ))}
            </TouchableOpacity>
          )}

          <SectionHead
            title={t("Shoppers' Daily Picks")}
            sub={origin ? t('Everyday items, cheapest within {km} km', { km: radiusKm }) : t('Everyday items at their cheapest')}
            action={t('See All')}
            onAction={() => navigation.navigate('SearchResults', { daily: true })}
          />
          <View style={styles.grid}>
            {products.map((p) => (
              <ProductCard
                key={p._id}
                product={p}
                onPress={() => navigation.navigate('ProductDetail', { id: p._id })}
              />
            ))}
            {products.length === 0 && <Text style={styles.empty}>{t('No products found.')}</Text>}
          </View>

          {drops.length > 0 && (
            <>
              <SectionHead
                title={t('Prices Down This Week')}
                sub={t('Usual price across Malaysia vs a week ago')}
                action={t('See All')}
                onAction={() => navigation.navigate('PriceDrops')}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dropRow}>
                {drops.map((d) => (
                  <PriceDropCard
                    key={d.product._id}
                    drop={d}
                    width={DROP_W}
                    onPress={() => navigation.navigate('ProductDetail', { id: d.product._id })}
                  />
                ))}
              </ScrollView>
            </>
          )}

          <SectionHead
            title={t('Stores Near You')}
            sub={origin ? t('Within {km} km', { km: radiusKm }) : undefined}
            action={t('See All')}
            onAction={() => navigation.navigate('Nearby')}
          />
          {!origin ? (
            <TouchableOpacity style={styles.prompt} onPress={() => navigation.navigate('Nearby')}>
              <View style={styles.promptIcon}>
                <Ionicons name="location" size={18} color={colors.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.promptTitle}>{t('Turn on location')}</Text>
                <Text style={styles.promptText}>{t("See how far each store is and where it's cheapest")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.primary} />
            </TouchableOpacity>
          ) : nearby.length === 0 ? (
            <Text style={styles.empty}>{t('No stores within {km} km. Choose a wider distance in Nearby.', { km: radiusKm })}</Text>
          ) : (
            <View style={{ paddingHorizontal: spacing.lg }}>
              {nearby.map((s, i) => (
                <StoreCard
                  key={s._id}
                  store={s}
                  rank={i + 1}
                  onPress={() => navigation.navigate('StoreProfile', { id: s._id })}
                />
              ))}
            </View>
          )}

          <Text style={styles.source}>{t('Prices: KPDN (data.gov.my)')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────

/** Gradient + a few soft circles behind the header (react-native-svg, already in the build). */
function HeaderBackdrop() {
  return (
    <FillSvg>
      <Defs>
        {/* Top to bottom, starting from the status-bar green so the two join seamlessly */}
        <SvgGradient id="homeHead" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.primary} />
          <Stop offset="1" stopColor={colors.primaryDark} />
        </SvgGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#homeHead)" />
      {/* Soft circles kept clear of the top edge, so none is cut off under the status bar */}
      <Circle cx="96%" cy="58%" r="78" fill="#FFFFFF" fillOpacity="0.06" />
      <Circle cx="70%" cy="30%" r="26" fill="#FFFFFF" fillOpacity="0.05" />
    </FillSvg>
  );
}

function QuickAction({ icon, tint, label, badge, onPress }: { icon: any; tint: string; label: string; badge?: number; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.quick} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label}>
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={22} color={tint} />
        {!!badge && (
          <View style={styles.quickBadge}>
            <Text style={styles.quickBadgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        )}
      </View>
      <Text style={styles.quickLabel} numberOfLines={2}>{label}</Text>
    </TouchableOpacity>
  );
}

/** First-run guide: the three steps of using BijakBeli. Closable. */
function HowTo({ onClose }: { onClose: () => void }) {
  const t = useT();
  const steps: [any, string, string][] = [
    ['search', t('Find an item'), t('Search, browse a category or scan it')],
    ['cart', t('Add to cart'), t('Build your shopping list')],
    ['trophy', t('Compare stores'), t('See which store near you is cheapest for the whole list')],
  ];
  return (
    <View style={styles.howTo}>
      <View style={styles.howToHead}>
        <Text style={styles.howToTitle}>{t('How BijakBeli works')}</Text>
        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
          <Ionicons name="close" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
      {steps.map(([icon, title, body], i) => (
        <View key={title} style={styles.step}>
          <View style={styles.stepNum}>
            <Text style={styles.stepNumText}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>{title}</Text>
            <Text style={styles.stepBody}>{body}</Text>
          </View>
          <Ionicons name={icon} size={20} color={colors.primaryMid} />
        </View>
      ))}
    </View>
  );
}

function SectionHead({
  title,
  sub,
  action,
  onAction,
}: {
  title: string;
  sub?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHead}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!sub && <Text style={styles.sectionSub}>{sub}</Text>}
      </View>
      {!!action && (
        <TouchableOpacity onPress={onAction} style={styles.seeAllBtn} hitSlop={8}>
          <Text style={styles.seeAll}>{action}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function ProductCard({ product, onPress }: { product: any; onPress: () => void }) {
  const t = useT();
  const price = product.lowestPrice;
  const stores = storeCountLabel(product);

  return (
    <TouchableOpacity style={styles.productCard} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.productImgWrap}>
        <ProductImage uri={product.image} label={product.imageLabel} width={CARD_W} height={CARD_W * 0.8} icon="leaf-outline" />
        {product.nonHalal && <NonHalalBadge small style={styles.nonHalal} />}
        {!!stores && (
          <View style={styles.storesTag}>
            <Ionicons name="storefront" size={10} color={colors.primary} />
            <Text style={styles.storesTagText}>{stores}</Text>
          </View>
        )}
      </View>

      <View style={styles.productBody}>
        <Text style={styles.productName} numberOfLines={2}>{prettyName(product.productName)}</Text>
        {/* fixed height so the grid stays even when an item has no saving */}
        <View style={styles.savingLine}>
          <SavingBadge pct={product.savingPct} />
        </View>
        <View style={styles.priceRow}>
          <View>
            <Text style={styles.fromText}>{t('from')}</Text>
            <Text style={styles.priceText}>{price != null ? `RM${price.toFixed(2)}` : '—'}</Text>
          </View>
          <AddToCartButton product={product} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: colors.primary },
  scrollView: { backgroundColor: colors.background },
  scroll:     { paddingBottom: 0 },

  // Header
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
    // under the gradient: no light seam where the header meets the category band
    backgroundColor: colors.primaryDark,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: fontSize.md + 1, fontWeight: '900', color: colors.primary },
  hello: { color: colors.white, fontSize: fontSize.md + 1, fontWeight: '800' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, alignSelf: 'flex-start' },
  locationText: { color: 'rgba(255,255,255,0.92)', fontSize: fontSize.xs + 1, fontWeight: '600', maxWidth: SCREEN_W * 0.55 },
  langSwitch: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  langOpt: { minWidth: 32, height: 32, paddingHorizontal: 6, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  langOptOn: { backgroundColor: colors.white },
  langText: { fontSize: fontSize.xs, fontWeight: '900', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.4 },
  langTextOn: { color: colors.primary },
  roundBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: 5,
    marginTop: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    ...shadow.md,
  },
  searchText: { flex: 1, color: colors.textMuted, fontSize: fontSize.sm + 1 },
  searchGo: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Quick actions (in the green header)
  quickRow: { flexDirection: 'row', marginTop: spacing.md, gap: spacing.sm },
  quick: { flex: 1, alignItems: 'center', gap: 6 },
  quickIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.sm,
  },
  quickLabel: { color: colors.white, fontSize: 11, fontWeight: '800', textAlign: 'center', lineHeight: 14 },
  quickBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBadgeText: { color: colors.white, fontSize: 9, fontWeight: '900' },

  // How it works
  howTo: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    gap: spacing.md,
    ...shadow.sm,
  },
  howToHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  howToTitle: { fontSize: fontSize.md, fontWeight: '900', color: colors.text },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { color: colors.white, fontWeight: '900', fontSize: fontSize.sm },
  stepTitle: { fontSize: fontSize.sm, fontWeight: '800', color: colors.text },
  stepBody: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 1 },

  // Watched items that got cheaper
  watchAlert: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1.5,
    borderColor: colors.primaryMid,
    gap: 6,
  },
  watchAlertHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 2 },
  watchAlertIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchAlertTitle: { flex: 1, fontSize: fontSize.sm + 1, fontWeight: '900', color: colors.primaryDark },
  watchLine: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 40 },
  watchName: { flex: 1, fontSize: fontSize.xs + 1, color: colors.text, fontWeight: '600' },
  watchWas: { fontSize: fontSize.xs, color: colors.textMuted, textDecorationLine: 'line-through' },
  watchNow: { fontSize: fontSize.xs + 1, color: colors.primary, fontWeight: '900' },
  watchSave: { fontSize: 10, color: colors.white, fontWeight: '900', backgroundColor: colors.primary, borderRadius: radius.full, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },

  dropRow: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.xs },

  // Content below the category slider
  sheet: {
    backgroundColor: colors.background,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    minHeight: 480,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  sectionSub: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
  },
  seeAll: { fontSize: fontSize.xs, fontWeight: '800', color: colors.primary },

  // Product grid
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  productCard: {
    width: CARD_W,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow.sm,
  },
  productImgWrap: {
    width: '100%',
    height: CARD_W * 0.8,
    backgroundColor: colors.primarySoft,
  },
  productImg: { width: '100%', height: '100%' },
  productImgPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  storesTag: {
    position: 'absolute',
    right: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  nonHalal: { position: 'absolute', top: 8, left: 8 },
  storesTagText: { fontSize: 10, fontWeight: '800', color: colors.primary },
  productBody: { padding: spacing.md, paddingTop: spacing.sm + 2 },
  productName: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, lineHeight: 18, minHeight: 36 },
  savingLine: { height: 16, marginTop: 4, justifyContent: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.xs },
  fromText: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  priceText: { fontSize: fontSize.lg, fontWeight: '900', color: colors.primary },

  // Misc
  empty: { color: colors.textMuted, fontSize: fontSize.sm, paddingHorizontal: spacing.lg },
  prompt: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.white, borderRadius: radius.lg,
    padding: spacing.md, marginHorizontal: spacing.lg,
    ...shadow.sm,
  },
  promptIcon: {
    width: 40, height: 40, borderRadius: radius.full,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  promptTitle: { color: colors.text, fontWeight: '800', fontSize: fontSize.sm },
  promptText: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  source: { fontSize: 10, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
});
