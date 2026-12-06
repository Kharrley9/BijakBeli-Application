import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import CatalogList from '../components/CatalogList';
import { useCategories } from '../hooks/useCategories';
import { useLanguage, categoryLabel } from '../context/LanguageContext';
import { imageSource } from '../utils/imageSource';
import { useT } from '../i18n';

/**
 * A PriceCatcher group ("Barangan Berbungkus") with a row of its categories to
 * narrow it down, or a single category. Params: { group?, categoryId?, label }.
 */
export default function CategoryBrowseScreen({ route }: any) {
  const { categoryId, group, label } = route.params || {};
  const { categories } = useCategories();
  const { lang } = useLanguage();
  const t = useT();

  // Opened from a single category: show the rest of its group too
  const groupKey: string | undefined =
    group || categories.find((c) => c._id === categoryId)?.pcGroup || undefined;
  const inGroup = useMemo(
    () => (groupKey ? categories.filter((c) => c.pcGroup === groupKey) : []),
    [categories, groupKey]
  );
  // null = the whole group
  const [picked, setPicked] = useState<string | null>(categoryId || null);

  const baseParams = picked ? { categoryId: picked } : groupKey ? { group: groupKey } : { categoryId };
  const total = inGroup.reduce((n, c) => n + (c.productCount || 0), 0);

  return (
    <View style={styles.safe}>
      <AppHeader title={label || t('Category')} />
      {inGroup.length > 1 && (
        <View style={styles.pillsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            <Pill
              label={t('All')}
              count={total}
              active={!picked}
              onPress={() => setPicked(null)}
            />
            {inGroup.map((c) => (
              <Pill
                key={c._id}
                label={categoryLabel(c, lang)}
                count={c.productCount}
                image={c.image}
                active={picked === c._id}
                onPress={() => setPicked(c._id)}
              />
            ))}
          </ScrollView>
        </View>
      )}
      <CatalogList baseParams={baseParams} />
    </View>
  );
}

function Pill({
  label,
  count,
  image,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  image?: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.pill, active && styles.pillOn]} onPress={onPress} activeOpacity={0.8}>
      <View style={[styles.thumb, active && styles.thumbOn]}>
        {image ? (
          <Image source={imageSource(image)} style={styles.thumbImg} />
        ) : (
          <Ionicons name="apps" size={14} color={active ? colors.primary : colors.textSecondary} />
        )}
      </View>
      <Text style={[styles.pillText, active && styles.pillTextOn]} numberOfLines={1}>
        {label}
      </Text>
      {count != null && (
        <Text style={[styles.pillCount, active && styles.pillTextOn]}>{count}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  pillsWrap: { backgroundColor: colors.white },
  pills: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm + 2, paddingBottom: spacing.xs, gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingRight: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    maxWidth: 230,
  },
  pillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbOn: { backgroundColor: colors.white },
  thumbImg: { width: 28, height: 28 },
  pillText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, flexShrink: 1 },
  pillTextOn: { color: colors.white },
  pillCount: { fontSize: fontSize.xs, fontWeight: '800', color: colors.textMuted },
});
