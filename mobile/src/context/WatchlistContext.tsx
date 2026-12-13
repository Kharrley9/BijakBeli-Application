import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';

/**
 * "Pantau harga": products the buyer watches. Kept on the phone (per signed-in
 * user) with the lowest price when it was saved, so the app can show which
 * watched items are cheaper now. Current prices always come from the server.
 */
export interface WatchItem {
  productId: string;
  productName: string;
  unit?: string;
  image?: string;
  imageLabel?: { title?: string; sub?: string };
  nonHalal?: boolean;
  /** Lowest price (near the buyer, if located) when it was saved; null if unknown */
  savedPrice: number | null;
  savedAt: number;
}

type WatchProduct = Pick<WatchItem, 'productName' | 'unit' | 'image' | 'imageLabel' | 'nonHalal'> & { _id: string };

interface WatchlistData {
  items: WatchItem[];
  ready: boolean;
  isWatched: (productId: string) => boolean;
  /** Adds the product (remembering today's lowest price) or removes it. Returns true when now watched. */
  toggle: (product: WatchProduct, currentPrice?: number | null) => boolean;
  remove: (productId: string) => void;
  /** Use today's price as the new reference ("I've seen this drop"). */
  resetPrice: (productId: string, price: number | null) => void;
}

const MAX_ITEMS = 50;

const WatchlistContext = createContext<WatchlistData>({} as WatchlistData);

export const WatchlistProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const key = `watch:v1:${user?._id || 'guest'}`;
  const [items, setItems] = useState<WatchItem[]>([]);
  const [ready, setReady] = useState(false);
  const loadedKey = useRef<string | null>(null);
  const itemsRef = useRef<WatchItem[]>([]);
  itemsRef.current = items;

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

  useEffect(() => {
    if (loadedKey.current !== key) return;
    AsyncStorage.setItem(key, JSON.stringify(items)).catch(() => {});
  }, [items, key]);

  const toggle = useCallback((product: WatchProduct, currentPrice?: number | null) => {
    const watched = itemsRef.current.some((x) => x.productId === product._id);
    setItems((prev) => {
      if (prev.some((x) => x.productId === product._id)) return prev.filter((x) => x.productId !== product._id);
      if (prev.length >= MAX_ITEMS) return prev;
      return [
        {
          productId: product._id,
          productName: product.productName,
          unit: product.unit,
          image: product.image,
          imageLabel: product.imageLabel,
          nonHalal: product.nonHalal,
          savedPrice: currentPrice ?? null,
          savedAt: Date.now(),
        },
        ...prev,
      ];
    });
    return !watched;
  }, []);

  const remove = useCallback((productId: string) => {
    setItems((prev) => prev.filter((x) => x.productId !== productId));
  }, []);

  const resetPrice = useCallback((productId: string, price: number | null) => {
    setItems((prev) => prev.map((x) => (x.productId === productId ? { ...x, savedPrice: price, savedAt: Date.now() } : x)));
  }, []);

  const value = useMemo<WatchlistData>(
    () => ({
      items,
      ready,
      isWatched: (id: string) => items.some((x) => x.productId === id),
      toggle,
      remove,
      resetPrice,
    }),
    [items, ready, toggle, remove, resetPrice]
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
};

export const useWatchlist = () => useContext(WatchlistContext);

/** Price change of a watched item: negative = cheaper now. */
export function priceChange(savedPrice: number | null | undefined, now: number | null | undefined) {
  if (savedPrice == null || now == null || savedPrice <= 0) return null;
  const diff = Math.round((now - savedPrice) * 100) / 100;
  return { diff, pct: Math.round((diff / savedPrice) * 100) };
}
