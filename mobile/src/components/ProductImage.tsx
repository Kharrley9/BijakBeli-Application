import React from 'react';
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../theme/theme';
import { imageSource } from '../utils/imageSource';
import { prettyName } from '../utils/format';

export type ImageLabel = { title?: string; sub?: string } | null | undefined;

/** Title-case each " · " part ("SOS CILI · 340g" -> "Sos Cili · 340g"). */
const pretty = (s?: string) => (s ? s.split(' · ').map((p) => prettyName(p)).join(' · ') : '');

/**
 * A product photo. When the photo shows the product's type rather than this exact
 * item (no free photo of the brand exists), the server sends `label`, e.g.
 * { title: 'SAJI', sub: '5kg' }, which is printed across the bottom so every item
 * looks different. Text size follows the image width; tiny thumbnails skip it.
 */
export default function ProductImage({
  uri,
  label,
  width,
  height,
  radius = 0,
  style,
  icon = 'basket-outline',
}: {
  uri?: string | null;
  label?: ImageLabel;
  width: number | '100%';
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  icon?: any;
}) {
  // Width in px for sizing the text ('100%' = a large hero image)
  const w = width === '100%' ? 360 : width;
  const title = pretty(label?.title);
  const sub = pretty(label?.sub);
  const showLabel = !!title && w >= 44;
  const big = w >= 170;
  const mid = w >= 90;
  const titleSize = big ? 17 : mid ? 11.5 : w >= 56 ? 8.5 : 7.5;
  const subSize = big ? 12.5 : mid ? 9.5 : 7.5;
  const showSub = !!sub && w >= 56;

  return (
    <View style={[styles.wrap, { width, height, borderRadius: radius }, style]}>
      {uri ? (
        <Image source={imageSource(uri)} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Ionicons name={icon} size={Math.min(28, Math.max(16, height / 3))} color={colors.primary} />
      )}
      {showLabel && (
        <View
          style={[
            styles.band,
            { paddingHorizontal: big ? 12 : mid ? 7 : 3, paddingVertical: big ? 8 : mid ? 4 : 2 },
          ]}
          pointerEvents="none"
        >
          <Text style={[styles.title, { fontSize: titleSize, lineHeight: titleSize * 1.2 }]} numberOfLines={1}>
            {title}
          </Text>
          {showSub && (
            <Text style={[styles.sub, { fontSize: subSize, lineHeight: subSize * 1.25 }]} numberOfLines={1}>
              {sub}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(8, 44, 26, 0.78)',
  },
  title: { color: colors.white, fontWeight: '900', letterSpacing: 0.2 },
  sub: { color: 'rgba(255,255,255,0.9)', fontWeight: '700' },
});
