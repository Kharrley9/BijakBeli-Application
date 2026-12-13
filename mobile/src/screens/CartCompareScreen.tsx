import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { Circle, Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import { useCart } from '../context/CartContext';
import { useLocation } from '../context/LocationContext';
import { cartService } from '../services/dataService';
import { openInGoogleMaps } from '../services/locationService';
import { BasketComparison, BasketItemInfo, StoreBasket } from '../types';
import AppHeader from '../components/AppHeader';
import { shareShoppingList } from '../utils/shareList';
import OriginToggle from '../components/OriginToggle';
import RadiusChips, { useRadiusKm, widerRadius } from '../components/RadiusChips';
import EmptyState from '../components/EmptyState';
import FillSvg from '../components/FillSvg';
import { formatDuration, formatKm } from '../components/DistanceBadge';
import { imageSource } from '../utils/imageSource';
import { prettyName, prettyUnit } from '../utils/format';
import { setPref } from '../utils/prefs';
import { useT, dateLocale } from '../i18n';

const rm = (n: number) => `RM${n.toFixed(2)}`;

/** "AEON BiG Batu Pahat" -> "Batu Pahat" (else the town). */
function branchOf(s: StoreBasket['store']) {
  const m = s.mallName || '';
  if (m && m.toLowerCase().startsWith(s.storeName.toLowerCase())) {
    const rest = m.slice(s.storeName.length).trim();
    if (rest) return rest;
  }
  return s.city || s.state || '';
}

/**
 * What the whole cart costs at each store: best deal, stores ranked by total
 * (incl. petrol when the buyer's location is known), per-item breakdown, and the
 * stores that lack some items. Real PriceCatcher prices only; an item a store
 * doesn't price is shown as unavailable there, never estimated.
 */
export default function CartCompareScreen({ navigation }: any) {
  const { items } = useCart();
  const t = useT();
  const { origin, originParams } = useLocation();
  const radiusKm = useRadiusKm();
  const [data, setData] = useState<BasketComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const key = items.map((i) => `${i.productId}:${i.quantity}`).join(',');
  const load = useCallback(async () => {
    if (!items.length) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    try {
      const res: any = await cartService.compare(
        items.map(({ productId, quantity }) => ({ productId, quantity })),
        originParams()
      );
      setData(res?.data || null);
    } catch {
      setFailed(true);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [key, origin?.lat, origin?.lng, radiusKm]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const itemInfo = useMemo(() => new Map((data?.items || []).map((i) => [i.productId, i])), [data]);
  const wider = widerRadius(radiusKm);
  const openStore = (id: string) => navigation.navigate('StoreProfile', { id });
  const openProduct = (id: string) => navigation.navigate('ProductDetail', { id });
  const directions = (s: StoreBasket['store']) => {
    const c = s.location?.coordinates;
    if (c?.length === 2) openInGoogleMaps({ lat: c[1], lng: c[0] });
  };

  if (!items.length) {
    return (
      <View style={styles.safe}>
        <AppHeader title={t('Compare Cart')} />
        <EmptyState icon="cart-outline" title={t('Your cart is empty')} body={t('Add a few items first, then compare.')} />
      </View>
    );
  }

  const unavailable = (data?.unavailableEverywhere || []).map((id) => itemInfo.get(id)).filter(Boolean) as BasketItemInfo[];
  const cheaperItemsStore =
    data?.summary?.cheapestItemsStoreId
      ? data.ranked.find((b) => String(b.store._id) === String(data.summary!.cheapestItemsStoreId))
      : null;

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Compare Cart')} rightIcon="share-social-outline" onRightPress={() => shareShoppingList(items, data)} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* What is being compared */}
        <View style={styles.card}>
          <View style={styles.cartLine}>
            <View style={styles.cartIcon}>
              <Ionicons name="cart" size={18} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cartTitle}>
                {t(items.length === 1 ? '{n} product' : '{n} products', { n: items.length })} ·{' '}
                {(() => {
                  const u = items.reduce((n, i) => n + i.quantity, 0);
                  return t(u === 1 ? '{n} unit' : '{n} units', { n: u });
                })()}
              </Text>
              <Text style={styles.cartSub}>
                {data
                  ? data.located
                    ? t(data.storesCompared === 1 ? '{n} store within {km} km compared' : '{n} stores within {km} km compared', { n: data.storesCompared, km: data.radiusKm })
                    : t(data.storesCompared === 1 ? '{n} store in Malaysia compared (location off)' : '{n} stores in Malaysia compared (location off)', { n: data.storesCompared })
                  : t('Comparing stores…')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Tabs', { screen: 'Cart' })} hitSlop={8}>
              <Text style={styles.editLink}>{t('Edit')}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.divider} />
          <OriginToggle />
          {!!origin && <RadiusChips />}
        </View>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>{t('Comparing your cart at each store…')}</Text>
          </View>
        ) : failed || !data ? (
          <EmptyState icon="cloud-offline-outline" title={t("Couldn't compare right now")} body={t('Check your connection and try again.')}>
            <TouchableOpacity style={[commonStyles.primaryButton, { marginTop: spacing.md }]} onPress={load}>
              <Text style={commonStyles.primaryButtonText}>{t('Try again')}</Text>
            </TouchableOpacity>
          </EmptyState>
        ) : (
          <>
            {unavailable.length > 0 && (
              <View style={styles.warn}>
                <Ionicons name="alert-circle" size={20} color={colors.accentDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warnTitle}>
                    {data.located
                      ? t(unavailable.length === 1 ? '{n} item isn’t sold at any store within {km} km' : '{n} items aren’t sold at any store within {km} km', { n: unavailable.length, km: data.radiusKm })
                      : t(unavailable.length === 1 ? '{n} item isn’t sold at any store with price data' : '{n} items aren’t sold at any store with price data', { n: unavailable.length })}
                  </Text>
                  {unavailable.map((u) => (
                    <Text key={u.productId} style={styles.warnItem} numberOfLines={1}>
                      • {prettyName(u.productName)}
                    </Text>
                  ))}
                  <Text style={styles.warnBody}>
                    {t('Stores are compared on the other items; no price is assumed for these.')}
                  </Text>
                  {data.located && wider && (
                    <TouchableOpacity style={styles.warnBtn} onPress={() => setPref('radiusKm', wider)}>
                      <Text style={styles.warnBtnText}>{t('Look within {km} km', { km: wider })}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {data.best ? (
              <BestDeal
                b={data.best}
                summary={data.summary!}
                located={data.located}
                onStore={() => openStore(String(data.best!.store._id))}
                onDirections={() => directions(data.best!.store)}
              />
            ) : (
              <View style={styles.noBest}>
                <Ionicons name="storefront-outline" size={26} color={colors.accentDark} />
                <Text style={styles.noBestTitle}>
                  {data.located
                    ? t('No single store within {km} km sells everything in your cart', { km: data.radiusKm })
                    : t('No single store sells everything in your cart')}
                </Text>
                <Text style={styles.noBestBody}>
                  {data.partialCount
                    ? t('Below are the stores with the most of your items. Remove an item or look further away to find a store with all of them.')
                    : t('None of the stores has these items. Try a wider distance.')}
                </Text>
                {data.located && wider && (
                  <TouchableOpacity style={[commonStyles.primaryButton, { marginTop: spacing.md }]} onPress={() => setPref('radiusKm', wider)}>
                    <Text style={commonStyles.primaryButtonText}>{t('Look within {km} km', { km: wider })}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {cheaperItemsStore && data.best && (
              <View style={styles.tip}>
                <Ionicons name="bulb-outline" size={18} color={colors.info} />
                <Text style={styles.tipText}>
                  {t('{store} has lower item prices ({items}), but it is farther: with petrol it comes to {total}, {more} more than the best deal.', {
                    store: cheaperItemsStore.store.mallName || cheaperItemsStore.store.storeName,
                    items: rm(cheaperItemsStore.subtotal),
                    total: rm(cheaperItemsStore.total),
                    more: rm(cheaperItemsStore.total - data.best.total),
                  })}
                </Text>
              </View>
            )}

            {data.ranked.length > 0 && (
              <>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>{t('Ranked stores')}</Text>
                  <Text style={styles.sectionSub}>
                    {t(data.rankedCount === 1 ? '{n} store has all {items} items' : '{n} stores have all {items} items', { n: data.rankedCount, items: items.length })}
                    {' · '}{data.located ? t('best value incl. petrol first') : t('cheapest first')}
                  </Text>
                </View>
                {data.ranked.map((b) => (
                  <StoreCard
                    key={String(b.store._id)}
                    b={b}
                    itemInfo={itemInfo}
                    located={data.located}
                    isBest={b.rank === 1}
                    lowestItems={String(b.store._id) === String(data.summary?.cheapestItemsStoreId)}
                    onStore={() => openStore(String(b.store._id))}
                    onDirections={() => directions(b.store)}
                    onProduct={openProduct}
                  />
                ))}
                {data.rankedCount > data.ranked.length && (
                  <Text style={styles.more}>{t('+{n} more stores with higher totals', { n: data.rankedCount - data.ranked.length })}</Text>
                )}
              </>
            )}

            {data.partial.length > 0 && (
              <>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>{t('Stores missing some items')}</Text>
                  <Text style={styles.sectionSub}>
                    {t('Totals cover only the items they sell, so they aren’t ranked against the stores above')}
                  </Text>
                </View>
                {data.partial.map((b) => (
                  <StoreCard
                    key={String(b.store._id)}
                    b={b}
                    itemInfo={itemInfo}
                    located={data.located}
                    onStore={() => openStore(String(b.store._id))}
                    onDirections={() => directions(b.store)}
                    onProduct={openProduct}
                  />
                ))}
              </>
            )}

            <View style={styles.notes}>
              {data.fuel && (
                <Note
                  icon="car-sport-outline"
                  text={t('Petrol is an estimate: round trip by {vehicle}, {l} L/100 km, RON95 RM{fuel}/L. Change vehicle in Settings.', {
                    vehicle: t(data.fuel.vehicle),
                    l: data.fuel.litresPer100Km,
                    fuel: data.fuel.fuelPriceRm.toFixed(2),
                  })}
                />
              )}
              <Note
                icon="bicycle-outline"
                text={t('Delivery fees: not included. These are in-store prices, and the stores publish no delivery fees in this data.')}
              />
              <Note
                icon="information-circle-outline"
                text={`${t('Prices: KPDN (data.gov.my)')}${
                  data.dataAsOf
                    ? `, ${t('latest {date}', { date: new Date(data.dataAsOf).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}`
                    : ''
                }. ${t('Same item code at every store; prices may differ in store.')}`}
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function BestDeal({
  b,
  summary,
  located,
  onStore,
  onDirections,
}: {
  b: StoreBasket;
  summary: NonNullable<BasketComparison['summary']>;
  located: boolean;
  onStore: () => void;
  onDirections: () => void;
}) {
  const t = useT();
  return (
    <View style={styles.best}>
      <FillSvg>
        <Defs>
          <SvgGradient id="bestDeal" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.primary} />
            <Stop offset="1" stopColor={colors.primaryDark} />
          </SvgGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bestDeal)" />
        <Circle cx="92%" cy="18%" r="70" fill="#FFFFFF" fillOpacity="0.07" />
        <Circle cx="10%" cy="105%" r="55" fill="#FFFFFF" fillOpacity="0.06" />
      </FillSvg>
      <View style={styles.bestTop}>
        <View style={styles.bestTag}>
          <Ionicons name="trophy" size={11} color={colors.accentDark} />
          <Text style={styles.bestTagText}>{t('BEST DEAL')}</Text>
        </View>
        {b.store.distanceKm != null && (
          <Text style={styles.bestDist}>
            {formatKm(b.store.distanceKm)}
            {b.store.durationMin != null ? ` · ${formatDuration(b.store.durationMin)}` : ''}
          </Text>
        )}
      </View>
      <Text style={styles.bestStore} numberOfLines={1}>{b.store.storeName}</Text>
      <Text style={styles.bestBranch} numberOfLines={1}>{branchOf(b.store)}</Text>
      <Text style={styles.bestTotal}>{rm(b.total)}</Text>
      <Text style={styles.bestSplit}>
        {t('Items {amount}', { amount: rm(b.subtotal) })}
        {b.travelCost != null ? ` + ${t('petrol {amount}', { amount: rm(b.travelCost) })}` : ''}
        {located ? '' : ` ${t('(location off: no petrol)')}`}
      </Text>
      {summary.savingsVsWorst > 0 && (
        <View style={styles.savePill}>
          <Ionicons name="trending-down" size={13} color={colors.primaryDark} />
          <Text style={styles.saveText}>
            {t('Save {amount} vs the dearest store', { amount: rm(summary.savingsVsWorst) })} · {t('{amount} vs average', { amount: rm(summary.averageTotal - b.total) })}
          </Text>
        </View>
      )}
      <View style={styles.bestActions}>
        <TouchableOpacity style={styles.bestBtn} onPress={onStore}>
          <Ionicons name="storefront" size={16} color={colors.primaryDark} />
          <Text style={styles.bestBtnText}>{t('View store')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.bestBtn, styles.bestBtnGhost]} onPress={onDirections}>
          <Ionicons name="navigate" size={16} color={colors.white} />
          <Text style={[styles.bestBtnText, { color: colors.white }]}>{t('Directions')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function StoreCard({
  b,
  itemInfo,
  located,
  isBest,
  lowestItems,
  onStore,
  onDirections,
  onProduct,
}: {
  b: StoreBasket;
  itemInfo: Map<string, BasketItemInfo>;
  located: boolean;
  isBest?: boolean;
  lowestItems?: boolean;
  onStore: () => void;
  onDirections: () => void;
  onProduct: (id: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(!!isBest);
  const missing = b.lines.filter((l) => !l.available);
  const ranked = b.rank != null;

  return (
    <View style={[styles.storeCard, isBest && styles.storeCardBest]}>
      <TouchableOpacity style={styles.storeTop} onPress={() => setOpen((o) => !o)} activeOpacity={0.75}>
        {ranked ? (
          <View style={[styles.rank, isBest && styles.rankBest, b.rank === 2 && styles.rank2, b.rank === 3 && styles.rank3]}>
            <Text style={[styles.rankText, b.rank! <= 3 && { color: colors.white }]}>{b.rank}</Text>
          </View>
        ) : (
          <View style={[styles.rank, styles.rankPartial]}>
            <Text style={styles.rankPartialText}>
              {b.itemsAvailable}/{b.itemsTotal}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.storeName} numberOfLines={1}>{b.store.storeName}</Text>
          <Text style={styles.storeBranch} numberOfLines={1}>
            {branchOf(b.store)}
            {b.store.distanceKm != null ? ` · ${formatKm(b.store.distanceKm)}` : ''}
          </Text>
          <View style={styles.tagRow}>
            {isBest && <Tag text={t('Best deal')} icon="trophy" color={colors.accentDark} bg={colors.accentLight} />}
            {lowestItems && <Tag text={t('Lowest item prices')} icon="pricetag" />}
            {!ranked && (
              <Tag
                text={t('{n} not available', { n: missing.length })}
                icon="close-circle"
                color={colors.discount}
                bg={colors.dangerLight}
              />
            )}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.storeTotal, isBest && { color: colors.primary }]}>{rm(b.total)}</Text>
          {ranked ? (
            <Text style={[styles.diff, isBest && styles.diffBest]}>
              {isBest ? t('cheapest') : `+${rm(b.diffFromBest || 0)}`}
            </Text>
          ) : (
            <Text style={styles.diff}>{t('for {n} items', { n: b.itemsAvailable })}</Text>
          )}
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} style={{ marginTop: 2 }} />
        </View>
      </TouchableOpacity>

      {open && (
        <View style={styles.breakdown}>
          {b.lines.map((l) => {
            const it = itemInfo.get(l.productId);
            return (
              <TouchableOpacity
                key={l.productId}
                style={styles.line}
                onPress={() => onProduct(l.productId)}
                activeOpacity={0.7}
              >
                <View style={styles.lineThumb}>
                  {it?.image ? (
                    <Image source={imageSource(it.image)} style={styles.lineThumbImg} />
                  ) : (
                    <Ionicons name="basket-outline" size={14} color={colors.primary} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.lineName, !l.available && styles.lineNameOff]} numberOfLines={2}>
                    {prettyName(it?.productName || t('Item'))}
                  </Text>
                  {l.available ? (
                    <Text style={styles.lineMeta}>
                      {l.quantity} × {rm(l.unitPrice!)}
                      {it?.unit ? ` / ${prettyUnit(it.unit)}` : ''}
                      {l.onPromotion && l.regularPrice != null ? `  (${t('was {price}', { price: rm(l.regularPrice) })})` : ''}
                    </Text>
                  ) : (
                    <Text style={styles.lineOff}>{t('Not available at this store')}</Text>
                  )}
                </View>
                <Text style={[styles.lineTotal, !l.available && styles.lineTotalOff]}>
                  {l.available ? rm(l.lineTotal!) : '—'}
                </Text>
              </TouchableOpacity>
            );
          })}
          <View style={styles.sumRows}>
            <SumRow label={ranked ? t('Items') : t('Items ({n} of {total})', { n: b.itemsAvailable, total: b.itemsTotal })} value={rm(b.subtotal)} />
            {b.travelCost != null && <SumRow label={t('Petrol, round trip (estimate)')} value={rm(b.travelCost)} />}
            <SumRow label={t('Delivery fee')} value={t('Not available')} muted />
            <SumRow label={ranked ? t('Total') : t('Total for available items')} value={rm(b.total)} strong />
            {!located && <Text style={styles.sumNote}>{t('Turn on location to add petrol and see nearby stores.')}</Text>}
          </View>
          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.actionPrimary} onPress={onStore}>
              <Ionicons name="storefront" size={15} color={colors.white} />
              <Text style={styles.actionPrimaryText}>{t('View store')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionGhost} onPress={onDirections}>
              <Ionicons name="navigate" size={15} color={colors.primary} />
              <Text style={styles.actionGhostText}>{t('Directions')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function SumRow({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, strong && styles.sumStrong]}>{label}</Text>
      <Text style={[styles.sumValue, strong && styles.sumStrong, muted && styles.sumMuted]}>{value}</Text>
    </View>
  );
}

function Tag({
  text,
  icon,
  color = colors.primary,
  bg = colors.primaryLight,
}: {
  text: string;
  icon?: any;
  color?: string;
  bg?: string;
}) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {!!icon && <Ionicons name={icon} size={9} color={color} />}
      <Text style={[styles.tagText, { color }]}>{text}</Text>
    </View>
  );
}

function Note({ icon, text }: { icon: any; text: string }) {
  return (
    <View style={styles.note}>
      <Ionicons name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg, paddingBottom: spacing.md, ...shadow.sm },
  cartLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cartIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartTitle: { fontSize: fontSize.md, fontWeight: '800', color: colors.text },
  cartSub: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  editLink: { fontSize: fontSize.sm, fontWeight: '800', color: colors.primary },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.md },

  loading: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.md },
  loadingText: { color: colors.textSecondary, fontSize: fontSize.sm },

  warn: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.accentLight,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  warnTitle: { fontSize: fontSize.sm, fontWeight: '800', color: colors.accentDark },
  warnItem: { fontSize: fontSize.xs + 1, color: colors.text, marginTop: 2 },
  warnBody: { fontSize: fontSize.xs, color: colors.accentDark, marginTop: 4 },
  warnBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  warnBtnText: { fontSize: fontSize.xs + 1, fontWeight: '800', color: colors.accentDark },

  best: { borderRadius: radius.xl, padding: spacing.lg, marginTop: spacing.md, overflow: 'hidden', ...shadow.md },
  bestTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bestTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accentLight,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  bestTagText: { fontSize: 10, fontWeight: '900', color: colors.accentDark, letterSpacing: 0.6 },
  bestDist: { fontSize: fontSize.xs, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  bestStore: { fontSize: fontSize.xl, fontWeight: '900', color: colors.white, marginTop: spacing.sm },
  bestBranch: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.88)', marginTop: 1 },
  bestTotal: { fontSize: 34, fontWeight: '900', color: colors.white, marginTop: spacing.sm },
  bestSplit: { fontSize: fontSize.xs + 1, color: 'rgba(255,255,255,0.88)' },
  savePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#D9F2E1',
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    marginTop: spacing.sm,
  },
  saveText: { fontSize: fontSize.xs, fontWeight: '800', color: colors.primaryDark },
  bestActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  bestBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.white,
  },
  bestBtnGhost: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  bestBtnText: { fontSize: fontSize.sm, fontWeight: '800', color: colors.primaryDark },

  noBest: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
    gap: 6,
    ...shadow.sm,
  },
  noBestTitle: { fontSize: fontSize.md, fontWeight: '800', color: colors.text, textAlign: 'center' },
  noBestBody: { fontSize: fontSize.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },

  tip: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.infoLight,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  tipText: { flex: 1, fontSize: fontSize.xs + 1, color: colors.text, lineHeight: 18 },

  sectionHead: { marginTop: spacing.xl, marginBottom: spacing.md },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  sectionSub: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2, lineHeight: 16 },
  more: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xs },

  storeCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    marginBottom: spacing.sm + 2,
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
    ...shadow.sm,
  },
  storeCardBest: { borderColor: colors.primary },
  storeTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  rank: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBest: { backgroundColor: colors.accent },
  rank2: { backgroundColor: '#94A3A8' },
  rank3: { backgroundColor: '#B98252' },
  rankText: { fontSize: fontSize.md, fontWeight: '900', color: colors.textSecondary },
  rankPartial: { backgroundColor: colors.dangerLight },
  rankPartialText: { fontSize: fontSize.xs, fontWeight: '900', color: colors.discount },
  storeName: { fontSize: fontSize.md, fontWeight: '800', color: colors.text },
  storeBranch: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 5 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: radius.full, paddingHorizontal: 7, paddingVertical: 2 },
  tagText: { fontSize: 10, fontWeight: '800' },
  storeTotal: { fontSize: fontSize.lg, fontWeight: '900', color: colors.text },
  diff: { fontSize: fontSize.xs, fontWeight: '700', color: colors.discount },
  diffBest: { color: colors.primary },

  breakdown: { borderTopWidth: 1, borderTopColor: colors.divider, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  lineThumb: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  lineThumbImg: { width: 36, height: 36 },
  lineName: { fontSize: fontSize.xs + 1, fontWeight: '700', color: colors.text },
  lineNameOff: { color: colors.textMuted },
  lineMeta: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  lineOff: { fontSize: fontSize.xs, fontWeight: '700', color: colors.discount, marginTop: 1 },
  lineTotal: { fontSize: fontSize.sm, fontWeight: '800', color: colors.text },
  lineTotalOff: { color: colors.textMuted },
  sumRows: { marginTop: spacing.sm, gap: 3 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumLabel: { fontSize: fontSize.xs + 1, color: colors.textSecondary },
  sumValue: { fontSize: fontSize.xs + 1, fontWeight: '700', color: colors.text },
  sumMuted: { color: colors.textMuted, fontWeight: '600' },
  sumStrong: { fontSize: fontSize.sm + 1, fontWeight: '900', color: colors.text },
  sumNote: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  cardActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  actionPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  actionPrimaryText: { color: colors.white, fontWeight: '800', fontSize: fontSize.sm },
  actionGhost: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  actionGhostText: { color: colors.primary, fontWeight: '800', fontSize: fontSize.sm },

  notes: { marginTop: spacing.xl, gap: spacing.sm },
  note: { flexDirection: 'row', gap: 6 },
  noteText: { flex: 1, fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 16 },
});
