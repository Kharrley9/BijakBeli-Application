import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, Dimensions, ActivityIndicator, RefreshControl } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import EmptyState from '../components/EmptyState';
import { PriceDropCard, PriceDrop } from '../components/PriceDropCard';
import { productService } from '../services/dataService';
import { dateLocale, useT } from '../i18n';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - spacing.lg * 2 - spacing.md) / 2;

/** "Harga Turun Minggu Ini": items whose median price across Malaysia fell this week. */
export default function PriceDropsScreen({ navigation }: any) {
  const t = useT();
  const [drops, setDrops] = useState<PriceDrop[]>([]);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r: any = await productService.priceDrops(30);
      const d = r?.data || r;
      setDrops(d?.drops || []);
      setAsOf(d?.asOf || null);
    } catch {
      /* keep what we have */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const asOfText = asOf
    ? new Date(`${asOf}T00:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
    : '';

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Prices Down This Week')} />
      {loading && !drops.length ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : (
        <FlatList
          data={drops}
          numColumns={2}
          keyExtractor={(d) => d.product._id}
          columnWrapperStyle={{ gap: spacing.md }}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.primary]} />}
          ListHeaderComponent={
            <View style={styles.note}>
              <Ionicons name="information-circle" size={18} color={colors.info} />
              <Text style={styles.noteText}>
                {t('Usual price across Malaysia (median of all stores), compared with about a week earlier.')}
                {asOfText ? ` ${t('Data up to {date}.', { date: asOfText })}` : ''}
              </Text>
            </View>
          }
          ListEmptyComponent={
            <EmptyState icon="trending-down" title={t('No big price drops this week')} body={t('Check again tomorrow.')} />
          }
          renderItem={({ item }) => (
            <PriceDropCard
              drop={item}
              width={CARD_W}
              onPress={() => navigation.navigate('ProductDetail', { id: item.product._id })}
            />
          )}
          ListFooterComponent={<Text style={styles.foot}>{t('Prices: KPDN (data.gov.my)')}</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  note: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.infoLight,
  },
  noteText: { flex: 1, fontSize: fontSize.xs + 1, color: colors.text, lineHeight: 18 },
  foot: { fontSize: 10, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
