import { useEffect, useState } from 'react';
import { categoryService } from '../services/dataService';
import { Category } from '../types';

/** A PriceCatcher item group ("Barangan Kering") with its visible categories. */
export interface CategoryGroup {
  key: string; // PriceCatcher key, e.g. "BARANGAN KERING" (GET /products?group=…)
  label: string;
  labelEn?: string;
  order: number;
  icon?: string;
  /** Photo of the group's first category that has one. */
  image?: string;
  productCount: number;
  categories: Category[];
}

// Categories change only when the catalogue is rebuilt, so one fetch per app
// session is enough; every screen shares it.
let cache: Category[] | null = null;
let pending: Promise<Category[]> | null = null;

function fetchCategories(): Promise<Category[]> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = categoryService
      .getAll()
      .then((res: any) => {
        const cats: Category[] = res?.data || res || [];
        cats.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
        cache = cats;
        return cats;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export function groupCategories(categories: Category[]): CategoryGroup[] {
  const map = new Map<string, CategoryGroup>();
  for (const c of categories) {
    const key = c.pcGroup || c.group || 'OTHER';
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        label: c.group || 'Lain-lain',
        labelEn: c.groupEn,
        order: c.groupOrder ?? 99,
        icon: c.groupIcon,
        productCount: 0,
        categories: [],
      };
      map.set(key, g);
    }
    g.categories.push(c);
    g.productCount += c.productCount || 0;
    if (!g.image && c.image) g.image = c.image;
  }
  return [...map.values()].sort((a, b) => a.order - b.order);
}

/** Visible categories (with items), in app order, plus the same grouped. */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>(cache || []);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchCategories()
      .then((c) => alive && setCategories(c))
      .catch(() => alive && setError(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return { categories, groups: groupCategories(categories), loading, error };
}
