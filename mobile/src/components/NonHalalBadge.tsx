import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { colors, radius } from '../theme/theme';
import { useT } from '../i18n';

/** Red "Non-halal" tag for pork items (they are listed, clearly marked). */
export default function NonHalalBadge({ style, small }: { style?: StyleProp<ViewStyle>; small?: boolean }) {
  const t = useT();
  return (
    <View style={[styles.badge, small && styles.small, style]} accessibilityLabel={t('Non-halal')}>
      <Text style={[styles.text, small && styles.textSmall]}>{t('NON-HALAL')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.discount,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  small: { paddingHorizontal: 6, paddingVertical: 1 },
  text: { color: colors.white, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  textSmall: { fontSize: 9 },
});
