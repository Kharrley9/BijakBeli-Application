import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import CatalogList from '../components/CatalogList';
import { useT } from '../i18n';

/** Search results for `q`, or (with `daily`) the full shoppers' daily picks list. */
export default function SearchResultsScreen({ route }: any) {
  const { q, daily } = route.params || {};
  const t = useT();
  const title = daily ? t("Shoppers' Daily Picks") : q ? `"${q}"` : t('Results');
  return (
    <View style={styles.safe}>
      <AppHeader title={title} />
      <CatalogList baseParams={q ? { q } : {}} initialSort={daily ? 'daily' : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background } });
