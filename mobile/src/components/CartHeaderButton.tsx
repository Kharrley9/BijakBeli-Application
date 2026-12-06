import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { colors, radius } from '../theme/theme';
import { useCart } from '../context/CartContext';
import { useT } from '../i18n';

/** Cart icon with the number of products, for screen headers; opens the Cart tab. */
export default function CartHeaderButton() {
  const navigation = useNavigation<any>();
  const { count } = useCart();
  const t = useT();
  return (
    <TouchableOpacity
      style={styles.btn}
      onPress={() => navigation.navigate('Tabs', { screen: 'Cart' })}
      hitSlop={8}
      accessibilityLabel={t('Cart, {n} products', { n: count })}
    >
      <Ionicons name="cart-outline" size={20} color={colors.text} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.white, fontSize: 9, fontWeight: '900' },
});
