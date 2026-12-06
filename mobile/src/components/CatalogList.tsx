import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  Modal,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { colors, commonStyles, fontSize, radius, spacing } from '../theme/theme';
import { useLocation } from '../context/LocationContext';
import { productService } from '../services/dataService';
import { CatalogProduct } from '../types';
import ProductRow from './ProductRow';
import SortChips from './SortChips';
import EmptyState from './EmptyState';
import RadiusChips, { useRadiusKm, widerRadius } from './RadiusChips';
import { setPref } from '../utils/prefs';
import { useT } from '../i18n';

// Distance is not a filter here: the app-wide search radius (RadiusChips) already
// limits which stores the server prices products from.
type Filters = {
  priceMax: number | null;
  inStockOnly: boolean;
};
const EMPTY: Filters = { priceMax: null, inStockOnly: false };

export default function CatalogList({
  baseParams,
  showFilters = true,
  initialSort = 'price_asc',
}: {
  baseParams: { q?: string; categoryId?: string; group?: string };
  showFilters?: boolean;
  /** 'daily' adds the daily-picks chip (the list then starts on it). */
  initialSort?: string;
}) {
  const navigation = useNavigation<any>();
  const t = useT();
  const { origin, originParams } = useLocation();
  const [sort, setSort] = useState<string>(initialSort);
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [outsideRadius, setOutsideRadius] = useState(0);
  const radiusKm = useRadiusKm();
  const wider = widerRadius(radiusKm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await productService.list(
        { ...baseParams, sort: sort as any, limit: 40 },
        originParams()
      );
      setItems(res?.products || res?.data?.products || []);
      setOutsideRadius(res?.outsideRadius || 0);
    } catch {
      setItems([]);
      setOutsideRadius(0);
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(baseParams), sort, origin?.lat, origin?.lng, radiusKm]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return items.filter((p) => {
      if (filters.priceMax != null && (p.lowestPrice == null || p.lowestPrice > filters.priceMax)) return false;
      return true;
    });
  }, [items, filters]);

  const activeCount =
    (filters.priceMax != null ? 1 : 0) +
    (filters.inStockOnly ? 1 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.chipsWrap}>
        <SortChips
          value={sort}
          onChange={setSort}
          extraOptions={initialSort === 'daily' ? [{ value: 'daily', label: 'Daily picks' }] : []}
          onFilterPress={showFilters ? () => { setDraft(filters); setFilterOpen(true); } : undefined}
          filterCount={activeCount}
        />
        {!!origin && <RadiusChips style={{ paddingBottom: spacing.sm }} />}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(p) => p._id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            filtered.length ? (
              <Text style={styles.count}>
                {origin
                  ? t(filtered.length === 1 ? '{n} item within {km} km' : '{n} items within {km} km', { n: filtered.length, km: radiusKm })
                  : t(filtered.length === 1 ? '{n} item' : '{n} items', { n: filtered.length })}
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <ProductRow
              product={item}
              onPress={() => navigation.navigate('ProductDetail', { id: item._id })}
            />
          )}
          ListEmptyComponent={
            origin && outsideRadius > 0 ? (
              <EmptyState
                icon="storefront-outline"
                title={t('Not sold within {km} km', { km: radiusKm })}
                body={t(outsideRadius === 1 ? '{n} matching item is sold at stores farther away.' : '{n} matching items are sold at stores farther away.', { n: outsideRadius })}
              >
                {wider && (
                  <TouchableOpacity
                    style={[commonStyles.primaryButton, { marginTop: spacing.md, paddingHorizontal: spacing.xl }]}
                    onPress={() => setPref('radiusKm', wider)}
                  >
                    <Text style={commonStyles.primaryButtonText}>{t('Show stores within {km} km', { km: wider })}</Text>
                  </TouchableOpacity>
                )}
              </EmptyState>
            ) : (
              <EmptyState
                icon="basket-outline"
                title={t('Nothing here yet')}
                body={t('No products match. Try clearing filters or a different search.')}
              />
            )
          }
        />
      )}

      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{t('Filters')}</Text>
              <TouchableOpacity onPress={() => setFilterOpen(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fLabel}>{t('Max price')}</Text>
            <View style={styles.optRow}>
              {[null, 10, 25, 50, 100].map((v) => (
                <TouchableOpacity
                  key={String(v)}
                  style={[styles.opt, draft.priceMax === v && styles.optActive]}
                  onPress={() => setDraft((d) => ({ ...d, priceMax: v }))}
                >
                  <Text style={[styles.optText, draft.priceMax === v && styles.optTextActive]}>
                    {v == null ? t('Any') : `RM${v}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.reset} onPress={() => setDraft(EMPTY)}>
                <Text style={styles.resetText}>{t('Reset')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[commonStyles.primaryButton, { flex: 1 }]}
                onPress={() => {
                  setFilters(draft);
                  setFilterOpen(false);
                }}
              >
                <Text style={commonStyles.primaryButtonText}>{t('Apply')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  chipsWrap: {
    paddingLeft: spacing.lg,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  count: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textSecondary, marginVertical: spacing.sm },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,30,20,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sheetTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  fLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textSecondary, marginTop: spacing.md },
  optRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  opt: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  optActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  optText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '700' },
  optTextActive: { color: colors.primary },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  sheetActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  reset: {
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resetText: { color: colors.textSecondary, fontWeight: '700' },
});
