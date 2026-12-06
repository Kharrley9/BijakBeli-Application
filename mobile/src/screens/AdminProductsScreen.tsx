import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { colors, fontSize, radius, shadow, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';
import ProductImage from '../components/ProductImage';
import { adminService, AdminFilter } from '../services/dataService';
import { prettyName, prettyUnit } from '../utils/format';
import { useT } from '../i18n';

export interface AdminProduct {
  _id: string;
  itemCode: number;
  productName: string;
  unit: string;
  itemGroup: string;
  category: string;
  categoryEn: string;
  image: string;
  imageLabel?: { title?: string; sub?: string };
  imageSource: 'auto' | 'admin';
  labelByAdmin: boolean;
  nonHalal: boolean;
  hidden: boolean;
  /** own = its own photo; shared = same photo as another item; category = the category photo; admin = uploaded here */
  photoStatus: 'own' | 'shared' | 'category' | 'admin';
}

const FILTERS: { key: AdminFilter; label: string }[] = [
  { key: 'needs', label: 'Needs a photo' },
  { key: 'all', label: 'All' },
  { key: 'admin', label: 'Admin photos' },
  { key: 'hidden', label: 'Hidden' },
];

/** Admin: every product the app shows, to fix its photo, label, non-halal tag or visibility. */
export default function AdminProductsScreen({ navigation }: any) {
  const t = useT();
  const [filter, setFilter] = useState<AdminFilter>('needs');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await adminService.products({ filter, q: q.trim() || undefined });
      setItems(res?.data?.products || []);
      setCounts(res?.data?.counts || {});
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filter, q]);

  // Reload after coming back from an edit
  useFocusEffect(useCallback(() => { load(); }, [load]));
  // Search as you type, after a short pause
  useEffect(() => {
    const h = setTimeout(load, 350);
    return () => clearTimeout(h);
  }, [q]);

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Manage products')} />
      <View style={styles.top}>
        <SearchBar value={q} onChangeText={setQ} placeholder={t('Search name or item code')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <TouchableOpacity key={f.key} style={[styles.chip, on && styles.chipOn]} onPress={() => setFilter(f.key)}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {t(f.label)}
                  {counts[f.key] != null ? ` (${counts[f.key]})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading && !items.length ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p._id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            filter === 'needs' && items.length ? (
              <Text style={styles.hint}>{t('These items still show a shared or category photo. Tap one to add a real photo.')}</Text>
            ) : null
          }
          ListEmptyComponent={<EmptyState icon="checkmark-done-outline" title={t('Nothing here')} />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.row, item.hidden && { opacity: 0.6 }]}
              activeOpacity={0.75}
              onPress={() => navigation.navigate('AdminProductEdit', { product: item })}
            >
              <ProductImage uri={item.image} label={item.imageLabel} width={56} height={56} radius={radius.sm} icon="leaf-outline" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>{prettyName(item.productName)}</Text>
                <Text style={styles.sub} numberOfLines={1}>
                  #{item.itemCode} · {prettyUnit(item.unit)} · {item.category}
                </Text>
                <View style={styles.tags}>
                  <Tag status={item.photoStatus} />
                  {item.nonHalal && <Text style={[styles.tag, styles.tagRed]}>{t('Non-halal')}</Text>}
                  {item.hidden && <Text style={[styles.tag, styles.tagGrey]}>{t('Hidden')}</Text>}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

function Tag({ status }: { status: AdminProduct['photoStatus'] }) {
  const t = useT();
  const map = {
    own: [t('Own photo'), styles.tagGreen],
    admin: [t('Admin photo'), styles.tagBlue],
    shared: [t('Shared photo'), styles.tagAmber],
    category: [t('Category photo'), styles.tagAmber],
  } as const;
  const [text, style] = map[status];
  return <Text style={[styles.tag, style]}>{text}</Text>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  top: { backgroundColor: colors.white, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  chips: { gap: spacing.sm, paddingVertical: spacing.sm },
  chip: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textSecondary },
  chipTextOn: { color: colors.white },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  hint: { fontSize: fontSize.xs, color: colors.textSecondary, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    ...shadow.sm,
  },
  name: { fontSize: fontSize.sm + 1, fontWeight: '700', color: colors.text },
  sub: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  tag: { fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm, overflow: 'hidden' },
  tagGreen: { color: colors.primary, backgroundColor: colors.primaryLight },
  tagBlue: { color: colors.info, backgroundColor: colors.infoLight },
  tagAmber: { color: colors.accentDark, backgroundColor: colors.accentLight },
  tagRed: { color: colors.discount, backgroundColor: colors.dangerLight },
  tagGrey: { color: colors.textSecondary, backgroundColor: colors.surface },
});
