/**
 * CategoryGroups.tsx
 * "Kategori" section: PriceCatcher's item groups (Barangan Segar, Barangan Kering,
 * Barangan Berbungkus, Minuman, …) as a 2-column grid of photo cards. Tapping one
 * opens CategoryBrowse for that group, where its categories can be picked.
 * Only groups with visible items are shown (the server leaves empty ones out).
 */
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ImageBackground,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import { colors, fontSize, radius, shadow, spacing } from '../theme/theme';
import { useCategories, CategoryGroup } from '../hooks/useCategories';
import { useLanguage, groupLabel } from '../context/LanguageContext';
import { imageSource } from '../utils/imageSource';
import FillSvg from './FillSvg';

const GAP = spacing.md;
const CARD_W = (Dimensions.get('window').width - spacing.lg * 2 - GAP) / 2;

export default function CategoryGroups({
  onPick,
}: {
  onPick: (group: CategoryGroup, label: string) => void;
}) {
  const { groups, loading } = useCategories();
  const { lang } = useLanguage();

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.title}>{lang === 'ms' ? 'Kategori' : 'Shop by Category'}</Text>
        {!loading && groups.length > 0 && (
          <Text style={styles.sub}>
            {groups.reduce((n, g) => n + g.productCount, 0)} {lang === 'ms' ? 'barang' : 'items'}
          </Text>
        )}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ height: 120 }} />
      ) : (
        <View style={styles.grid}>
          {groups.map((g) => {
            const label = groupLabel(g, lang);
            return (
              <TouchableOpacity
                key={g.key}
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => onPick(g, label)}
                accessibilityRole="button"
                accessibilityLabel={lang === 'ms' ? `${label}, ${g.productCount} barang` : `${label}, ${g.productCount} items`}
              >
                <ImageBackground
                  source={g.image ? imageSource(g.image) : undefined}
                  style={styles.photo}
                  resizeMode="cover"
                >
                  <FillSvg>
                    <Defs>
                      <SvgGradient id={`fade-${g.order}`} x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0.2" stopColor="#000000" stopOpacity="0" />
                        <Stop offset="1" stopColor="#000000" stopOpacity="0.75" />
                      </SvgGradient>
                    </Defs>
                    <Rect x="0" y="0" width="100%" height="100%" fill={`url(#fade-${g.order})`} />
                  </FillSvg>
                  <View style={styles.iconBubble}>
                    <Ionicons name={(g.icon || 'pricetag-outline') as any} size={14} color={colors.primary} />
                  </View>
                  <View style={styles.text}>
                    <Text style={styles.name} numberOfLines={2}>{label}</Text>
                    <Text style={styles.count}>
                      {g.categories.length} {lang === 'ms' ? 'kategori' : g.categories.length === 1 ? 'category' : 'categories'}
                      {' · '}
                      {g.productCount} {lang === 'ms' ? 'barang' : 'items'}
                    </Text>
                  </View>
                </ImageBackground>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  title: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  sub: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: spacing.lg },
  card: {
    width: CARD_W,
    height: 112,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.primaryDark,
    ...shadow.sm,
  },
  photo: { flex: 1, justifyContent: 'flex-end' },
  iconBubble: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { padding: spacing.sm + 2 },
  name: { fontSize: fontSize.sm + 1, fontWeight: '900', color: colors.white, lineHeight: 18 },
  count: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.88)', marginTop: 2 },
});
