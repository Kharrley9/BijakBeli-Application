import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';

/**
 * The buyer's cart: products picked from any category or store, with a quantity.
 * It lives on the phone (per signed-in user); the server only prices it
 * (POST /api/cart/compare).
 */
export interface CartItem {
  productId: string;
  quantity: number;
  // Shown in the cart without a network call; prices always come fresh from the server
  productName: string;
  unit?: string;
  image?: string;
  imageLabel?: { title?: string; sub?: string };
  nonHalal?: boolean;
  addedAt: number;
}

type CartProduct = Pick<CartItem, 'productName' | 'unit' | 'image' | 'imageLabel' | 'nonHalal'> & { _id: string };

interface CartContextData {
  items: CartItem[];
  /** Number of different products. */
  count: number;
  ready: boolean;
  add: (product: CartProduct, quantity?: number) => void;
  remove: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clear: () => void;
  quantityOf: (productId: string) => number;
}

const MAX_QTY = 99;
const MAX_ITEMS = 50;

const CartContext = createContext<CartContextData>({} as CartContextData);

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const key = `cart:v1:${user?._id || 'guest'}`;
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const loadedKey = useRef<string | null>(null);

  // Load this user's cart
  useEffect(() => {
    let alive = true;
    setReady(false);
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!alive) return;
        const parsed = raw ? JSON.parse(raw) : [];
        setItems(Array.isArray(parsed) ? parsed : []);
      })
      .catch(() => alive && setItems([]))
      .finally(() => {
        if (!alive) return;
        loadedKey.current = key;
        setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [key]);

  // Save on every change (only once this user's cart has loaded)
  useEffect(() => {
    if (loadedKey.current !== key) return;
    AsyncStorage.setItem(key, JSON.stringify(items)).catch(() => {});
  }, [items, key]);

  const add = useCallback((product: CartProduct, quantity = 1) => {
    setItems((prev) => {
      const i = prev.findIndex((x) => x.productId === product._id);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantity: Math.min(MAX_QTY, next[i].quantity + quantity) };
        return next;
      }
      if (prev.length >= MAX_ITEMS) return prev;
      return [
        ...prev,
        {
          productId: product._id,
          quantity: Math.min(MAX_QTY, Math.max(1, quantity)),
          productName: product.productName,
          unit: product.unit,
          image: product.image,
          imageLabel: product.imageLabel,
          nonHalal: product.nonHalal,
          addedAt: Date.now(),
        },
      ];
    });
  }, []);

  const remove = useCallback((productId: string) => {
    setItems((prev) => prev.filter((x) => x.productId !== productId));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) =>
      quantity < 1
        ? prev.filter((x) => x.productId !== productId)
        : prev.map((x) => (x.productId === productId ? { ...x, quantity: Math.min(MAX_QTY, quantity) } : x))
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextData>(
    () => ({
      items,
      count: items.length,
      ready,
      add,
      remove,
      setQuantity,
      clear,
      quantityOf: (id: string) => items.find((x) => x.productId === id)?.quantity || 0,
    }),
    [items, ready, add, remove, setQuantity, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => useContext(CartContext);
