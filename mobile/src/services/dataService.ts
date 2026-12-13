import api from './api';
import { getPrefs } from '../utils/prefs';
export { authService } from './authService';

type Origin = { lat?: number; lng?: number } | null | undefined;

/**
 * Adds the buyer's location, their vehicle (to price the trip) and their search
 * radius (only stores that close are compared).
 */
function withOrigin(params: Record<string, any>, origin: Origin) {
  if (origin && origin.lat != null && origin.lng != null) {
    const { vehicle, radiusKm } = getPrefs();
    return { ...params, lat: origin.lat, lng: origin.lng, vehicle, radiusKm };
  }
  return params;
}

/** Prices a whole cart at every store (POST /api/cart/compare). */
export const cartService = {
  compare: (items: { productId: string; quantity: number }[], origin?: Origin) =>
    api.post('/cart/compare', { items, ...withOrigin({}, origin) }),
};

/** In-app admin (admin accounts only): product photos, labels, non-halal tag, visibility. */
export const adminService = {
  products: (params: { q?: string; filter?: AdminFilter } = {}) => api.get('/admin/products', { params }),
  update: (id: string, body: { imageLabel?: { title: string; sub?: string } | null; nonHalal?: boolean; hidden?: boolean }) =>
    api.put(`/admin/products/${id}`, body),
  /** base64 JPEG from the phone; the server squares and shrinks it */
  setPhoto: (id: string, image: string) => api.post(`/admin/products/${id}/photo`, { image }, { timeout: 60000 }),
  restorePhoto: (id: string) => api.delete(`/admin/products/${id}/photo`),
};
export type AdminFilter = 'all' | 'needs' | 'admin' | 'hidden';

export const categoryService = {
  getAll: () => api.get('/categories'),
};

export const productService = {
  /** Catalogue list: products annotated with cheapest price / cheapest & nearest store. */
  list: (
    params: {
      categoryId?: string;
      /** PriceCatcher item group key ("BARANGAN KERING"): every category in it */
      group?: string;
      q?: string;
      /** daily = shoppers' daily picks: everyday items furthest below their usual price */
      sort?: 'price_asc' | 'nearest' | '-createdAt' | 'daily';
      page?: number;
      limit?: number;
    },
    origin?: Origin
  ) => api.get('/products', { params: withOrigin(params, origin) }),

  /** Specific products (watchlist), priced like the catalogue list. */
  byIds: (ids: string[], origin?: Origin) =>
    api.get('/products', { params: withOrigin({ ids: ids.slice(0, 50).join(','), limit: 50 }, origin) }),

  /** "Bakul Asas": ready-made basket of basic kitchen items, priced near the buyer. */
  basicBasket: (origin?: Origin) => api.get('/products/basic-basket', { params: withOrigin({}, origin) }),

  /** "Harga turun minggu ini": biggest falls in the national median price this week. */
  priceDrops: (limit = 10) => api.get('/products/price-drops', { params: { limit } }),

  /** Full detail with "prices at nearby stores". */
  getDetail: (id: string, origin?: Origin) =>
    api.get(`/products/${id}`, { params: withOrigin({}, origin) }),

  search: (q: string, params: Record<string, any> = {}, origin?: Origin) =>
    api.get('/products/search', { params: withOrigin({ q, ...params }, origin) }),

  getById: (id: string) => api.get(`/products/${id}`),

  /**
   * What a scanned code points to: a BijakBeli QR label (BIJAKBELI:ITEM:<itemCode>) or
   * a store barcode buyers have linked. An unlinked barcode returns data=null plus
   * `unknownBarcode`, so the app can ask which item it is.
   */
  lookupByScan: (code: string, type?: string) =>
    api.get('/products/scan', { params: { code, type } }),

  /**
   * Photo scan: Gemini picks up to 3 catalogue items in the photo (base64 JPEG).
   * Longer timeout than the default: the AI call can take several seconds.
   */
  recognizePhoto: (imageBase64: string) =>
    api.post('/products/recognize', { image: imageBase64 }, { timeout: 45000 }),

  /** Free photo scans left today (Gemini free-tier limits). */
  photoScanQuota: () => api.get('/products/recognize/quota'),

  /** "This barcode is that item" — the buyer's link, used for everyone's later scans. */
  linkBarcode: (code: string, productId: string) =>
    api.post('/products/scan/link', { code, productId }),
};

export const storeService = {
  list: (params: { state?: string; q?: string } = {}, origin?: Origin) =>
    api.get('/stores', { params: withOrigin(params, origin) }),

  getNearby: (params: { lat: number; lng: number; maxKm?: number; limit?: number }) =>
    api.get('/stores/nearby', { params }),

  getById: (id: string, origin?: Origin) =>
    api.get(`/stores/${id}`, { params: withOrigin({}, origin) }),
};

/** Nearest shopping malls to a point, looked up server-side via Google Places. */
export const placeService = {
  getNearbyMalls: (params: { lat: number; lng: number; radiusKm?: number; limit?: number }) =>
    api.get('/places/malls', { params }),
};

export const priceService = {
  compare: (productId: string, storeIds?: string[], origin?: Origin) => {
    const params: Record<string, any> = {};
    if (storeIds?.length) params.storeIds = storeIds.join(',');
    return api.get(`/prices/compare/${productId}`, {
      params: withOrigin(params, origin),
    });
  },

  /** Lowest price nationwide or by state (Price Catcher feature) */
  getLowest: (productId: string, state?: string) =>
    api.get(`/prices/lowest/${productId}`, { params: state ? { state } : {} }),

  /** Historical price trend for charting */
  getTrend: (productId: string, opts: { storeId?: string; days?: number; state?: string } = {}) =>
    api.get(`/prices/trend/${productId}`, { params: opts }),

  /** JOM Kongsi – submit a crowdsourced price report */
  reportPrice: (data: {
    productId: string;
    storeId: string;
    price: number;
    isPromo?: boolean;
    promoDescription?: string;
    photoUrl?: string;
  }) => api.post('/prices/report', data),

  /** Fetch all user-submitted reports for a product */
  getReports: (productId: string, params: { storeId?: string; status?: string } = {}) =>
    api.get('/prices/reports', { params: { productId, ...params } }),

  /** Confirm a crowdsourced price report */
  confirmReport: (reportId: string) => api.post(`/prices/reports/${reportId}/confirm`),

  /** Dispute a crowdsourced price report */
  disputeReport: (reportId: string) => api.post(`/prices/reports/${reportId}/dispute`),
};

export const promotionService = {
  getActive: (params?: Record<string, any>) => api.get('/promotions/active', { params }),
  getBestDeals: (params?: Record<string, any>) => api.get('/promotions/best-deals', { params }),
};
