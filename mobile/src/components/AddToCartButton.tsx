import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import { useCart } from '../context/CartContext';
import { useT } from '../i18n';

type Product = {
  _id: string;
  productName: string;
  unit?: string;
  image?: string;
  imageLabel?: { title?: string; sub?: string };
  nonHalal?: boolean;
};

/**
 * Add a product to the cart.
 *  - "icon": small round button for lists; each tap adds one, and it shows the
 *    quantity once the item is in the cart.
 *  - "full": wide button for the product page; once added it becomes a − n +
 *    stepper (− at 1 takes it out).
 */
export default function AddToCartButton({
  product,
  variant = 'icon',
  style,
}: {
  product: Product;
  variant?: 'icon' | 'full';
  style?: StyleProp<ViewStyle>;
}) {
  const { add, quantityOf, setQuantity } = useCart();
  const t = useT();
  const qty = quantityOf(product._id);

  if (variant === 'full') {
    if (!qty) {
      return (
        <TouchableOpacity
          style={[styles.full, style]}
          onPress={() => add(product)}
          accessibilityRole="button"
          accessibilityLabel={t('Add to cart')}
        >
          <Ionicons name="cart-outline" size={18} color={colors.primary} />
          <Text style={styles.fullText}>{t('Add to Cart')}</Text>
        </TouchableOpacity>
      );
    }
    return (
      <View style={[styles.stepper, style]}>
        <TouchableOpacity
          style={styles.stepBtn}
          onPress={() => setQuantity(product._id, qty - 1)}
          hitSlop={6}
          accessibilityLabel={qty === 1 ? t('Remove from cart') : t('One less')}
        >
          <Ionicons name={qty === 1 ? 'trash-outline' : 'remove'} size={18} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.stepMid}>
          <Text style={styles.stepQty}>{qty}</Text>
          <Text style={styles.stepLabel}>{t('in cart')}</Text>
        </View>
        <TouchableOpacity
          style={styles.stepBtn}
          onPress={() => add(product)}
          hitSlop={6}
          accessibilityLabel={t('One more')}
        >
          <Ionicons name="add" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.icon, qty > 0 && styles.iconOn, style]}
      onPress={() => add(product)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={qty ? t('In cart: {n}. Add one more', { n: qty }) : t('Add to cart')}
    >
      {qty > 0 ? (
        <Text style={styles.iconQty}>{qty}</Text>
      ) : (
        <Ionicons name="cart-outline" size={15} color={colors.white} />
      )}
      {!qty && (
        <View style={styles.plus}>
          <Ionicons name="add" size={9} color={colors.primary} />
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOn: { backgroundColor: colors.accent },
  iconQty: { color: colors.white, fontSize: fontSize.sm, fontWeight: '900' },
  plus: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 13,
    height: 13,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  fullText: { color: colors.primary, fontWeight: '800', fontSize: fontSize.sm + 1 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 4,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepMid: { minWidth: 52, alignItems: 'center' },
  stepQty: { fontSize: fontSize.md + 1, fontWeight: '900', color: colors.primary, lineHeight: 19 },
  stepLabel: { fontSize: 9, fontWeight: '700', color: colors.primary },
});
