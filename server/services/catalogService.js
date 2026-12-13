const Product = require('../models/Product');
const Price = require('../models/Price');
const priceComparisonService = require('./priceComparisonService');
const geoService = require('./geoService');
const { activeStores } = require('./storeCache');

// Every visible product fits in one candidate set (~300 priced items, max 796).
const MAX_CANDIDATES = 1000;

// "Shoppers' daily picks" (sort=daily). PriceCatcher has no sales figures, so an
// everyday item is one most stores stock: at least this share of active stores.
const DAILY_MIN_STORE_SHARE = 0.75;
// Keep the mix varied: at most this many from one category before the rest.
const DAILY_PER_CATEGORY = 2;

/** Stable reorder: up to `cap` items per category first, then the remainder in order. */
function spreadCategories(items, cap) {
  const seen = new Map();
  const head = [];
  const tail = [];
  for (const it of items) {
    const key = String(it.categoryId?._id || it.categoryId || '');
    const n = seen.get(key) || 0;
    (n < cap ? head : tail).push(it);
    seen.set(key, n + 1);
  }
  return head.concat(tail);
}


/**
 * Buyer-facing catalogue: product lists annotated with their cheapest price /
 * cheapest store / nearest store, and the full product-detail view.
 */
class CatalogService {
  /**
   * @param {object} f  filters: { categoryId, group, q, brandId, ids }
   * @param {object} opts { page, limit, sort }  sort: 'price_asc' | 'nearest' | '-createdAt' | 'daily'
   * @param {{lat:number,lng:number}|null} origin
   * @param {number} [radiusKm] with an origin, only stores this close count, and
   *   products none of them sell are left out (counted in `outsideRadius`)
   */
  async listProducts(f = {}, opts = {}, origin = null, radiusKm = geoService.NEARBY_RADIUS_KM) {
    const page = Math.max(1, parseInt(opts.page) || 1);
    const limit = Math.min(50, parseInt(opts.limit) || 15);

    const query = { status: 'active' };
    if (f.categoryId) query.categoryId = f.categoryId;
    // A PriceCatcher item group ("BARANGAN KERING"), i.e. all its categories
    if (f.group) query.itemGroup = f.group;
    if (f.brandId) query.brandId = f.brandId;
    // Specific products (the buyer's watchlist, the basic basket)
    if (f.ids) {
      const list = (Array.isArray(f.ids) ? f.ids : String(f.ids).split(','))
        .map((x) => String(x).trim())
        .filter((x) => /^[a-f0-9]{24}$/i.test(x))
        .slice(0, 50);
      query._id = { $in: list };
    }
    if (f.q) {
      query.$or = [
        { productName: { $regex: f.q, $options: 'i' } },
        { description: { $regex: f.q, $options: 'i' } },
        { barcode: f.q },
      ];
    }

    // The whole visible catalogue fits (~300 priced items); we re-sort/paginate after pricing.
    const candidates = await Product.find(query)
      .populate('categoryId', 'categoryName nameEn icon')
      .populate('brandId', 'brandName')
      .limit(MAX_CANDIDATES)
      .lean();

    const ids = candidates.map((p) => p._id);
    const stores = await activeStores();
    const activeIds = [...stores.values()].map((s) => s._id);

    // Per product, over all active stores: how many sell it, and the cheapest.
    // Computed in the database: ~55k price rows would be slow to ship here.
    const sort = opts.sort || '-createdAt';
    const daily = sort === 'daily';
    const stats = new Map();
    const group = { _id: '$productId', count: { $sum: 1 }, price: { $first: '$price' }, storeId: { $first: '$storeId' } };
    // The usual price: median over every store that prices it (MongoDB 7+)
    if (daily) group.median = { $median: { input: '$price', method: 'approximate' } };
    const agg = await Price.aggregate([
      { $match: { productId: { $in: ids }, storeId: { $in: activeIds } } },
      { $sort: { price: 1 } },
      { $group: group },
    ]);
    for (const a of agg) stats.set(String(a._id), a);

    // With a location: only stores within the radius count, so load just their prices.
    const located = !!(origin && geoService.isValidCoord(origin));
    let distanceMap = new Map();
    const nearbyByProduct = new Map();
    if (located) {
      distanceMap = await geoService.getStoreDistances(origin, [...stores.values()]);
      const nearbyIds = [...stores.values()]
        .filter((s) => {
          const d = distanceMap.get(String(s._id));
          return d && typeof d.distanceKm === 'number' && d.distanceKm <= radiusKm;
        })
        .map((s) => s._id);
      if (nearbyIds.length) {
        const rows = await Price.find({ productId: { $in: ids }, storeId: { $in: nearbyIds } })
          .select('productId storeId price')
          .lean();
        for (const r of rows) {
          const key = String(r.productId);
          if (!nearbyByProduct.has(key)) nearbyByProduct.set(key, []);
          nearbyByProduct.get(key).push(r);
        }
      }
    }

    const storeView = (id) => {
      const s = stores.get(String(id));
      if (!s) return null;
      const d = distanceMap.get(String(id));
      return {
        _id: s._id,
        storeName: s.storeName,
        mallName: s.mallName,
        logo: s.logo,
        city: s.city,
        state: s.state,
        distanceKm: d ? d.distanceKm : null,
        durationMin: d ? d.durationMin : null,
      };
    };

    let items = candidates.map((p) => {
      const key = String(p._id);
      const all = stats.get(key);
      const nearbyRows = nearbyByProduct.get(key) || [];
      let cheapest = null;
      let nearest = null;
      if (located) {
        for (const r of nearbyRows) if (!cheapest || r.price < cheapest.price) cheapest = r;
        for (const r of nearbyRows) {
          const d = distanceMap.get(String(r.storeId));
          const best = nearest && distanceMap.get(String(nearest.storeId));
          if (d && (!nearest || d.distanceKm < best.distanceKm)) nearest = r;
        }
      } else if (all) {
        cheapest = { price: all.price, storeId: all.storeId };
      }
      const item = {
        ...p,
        storeCount: all ? all.count : 0,
        nearbyStoreCount: nearbyRows.length,
        priceScope: located ? 'nearby' : 'all',
        lowestPrice: cheapest ? cheapest.price : null,
        cheapestStore: cheapest ? storeView(cheapest.storeId) : null,
        nearestStore: nearest ? storeView(nearest.storeId) : null,
      };
      if (daily && all?.median && cheapest) {
        item.usualPrice = Math.round(all.median * 100) / 100;
        // How far the cheapest price (near the buyer, if located) sits below the usual price
        item.savingPct = Math.max(0, Math.round(((all.median - cheapest.price) / all.median) * 100));
      }
      return item;
    });

    // Only products that have at least one price (within the radius, if located)
    const priced = items.filter((i) => i.storeCount > 0).length;
    items = items.filter((i) => i.lowestPrice != null);
    const outsideRadius = priced - items.length;

    // Sort
    if (daily) {
      // Everyday items (stocked by most stores, halal), biggest drop below the usual price first
      const minStores = Math.ceil(stores.size * DAILY_MIN_STORE_SHARE);
      items = items.filter((i) => i.storeCount >= minStores && !i.nonHalal && i.usualPrice != null);
      items.sort((a, b) => b.savingPct - a.savingPct || b.storeCount - a.storeCount);
      items = spreadCategories(items, DAILY_PER_CATEGORY);
    } else if (sort === 'price_asc') {
      items.sort((a, b) => a.lowestPrice - b.lowestPrice);
    } else if (sort === 'nearest') {
      items.sort((a, b) => {
        const da = a.nearestStore?.distanceKm ?? Infinity;
        const db = b.nearestStore?.distanceKm ?? Infinity;
        return da - db;
      });
    } else {
      items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const start = (page - 1) * limit;
    const paged = items.slice(start, start + limit);

    return {
      products: paged,
      total: items.length,
      page,
      pages: Math.ceil(items.length / limit) || 1,
      radiusKm: located ? radiusKm : null,
      outsideRadius,
    };
  }

  /**
   * Full product detail with "prices at nearby stores".
   * Reuses priceComparisonService.comparePrices (already handles distance + nearest).
   */
  async getProductDetail(productId, origin = null, vehicle = 'car', radiusKm = geoService.NEARBY_RADIUS_KM) {
    const product = await Product.findById(productId)
      .populate('categoryId', 'categoryName icon')
      .populate('brandId', 'brandName logo');
    if (!product) {
      const e = new Error('Product not found');
      e.statusCode = 404;
      throw e;
    }

    const comparison = await priceComparisonService.comparePrices(productId, [], origin, vehicle, radiusKm);

    const stores = comparison.comparisons.map((c) => ({
      store: c.store,
      price: c.currentPrice,
      previousPrice: c.previousPrice,
      effectivePrice: c.effectivePrice,
      travelCost: c.travelCost,
      totalCost: c.totalCost,
      inStock: c.inStock,
      hasPromotion: c.hasPromotion,
      promotion: c.promotion,
      isLowestPrice: !!c.isLowestPrice,
      isNearest: !!c.isNearest,
      isBestValue: !!c.isBestValue,
    }));

    return {
      product,
      stores,
      cheapestStore: comparison.cheapestStore,
      nearestStore: comparison.nearestStore,
      bestValueStore: comparison.bestValueStore,
      fuel: comparison.fuel,
      dataAsOf: comparison.dataAsOf || null,
      priceScope: comparison.priceScope || 'all',
      nearbyRadiusKm: comparison.nearbyRadiusKm,
      nearbyStoreCount: comparison.nearbyStoreCount || 0,
      storesBeyondRadius: comparison.storesBeyondRadius || 0,
      nearestBeyond: comparison.nearestBeyond || null,
      lowestPrice: comparison.lowestPrice ?? null,
      highestPrice: comparison.highestPrice ?? null,
      savings: comparison.savings || 0,
      storeCount: stores.length,
    };
  }
}

/**
 * "Bakul Asas": a ready-made basket of basic kitchen items that almost every
 * store prices (PriceCatcher item codes). One tap adds them all to the cart.
 */
const BASIC_BASKET = [
  2066, // Beras putih Cap Faiza Emas 10kg
  1601, // Minyak masak tulen Cap Buruh 2kg
  1589, // Gula putih kasar 1kg
  1110, // Telur ayam gred B (30 biji)
  917,  // Tepung gandum Cap Sauh 1kg
  1,    // Ayam bersih standard 1kg
  2045, // Ikan selayang/sardin 1kg
  129,  // Bawang besar holland 1kg
  1442, // Bawang kecil merah (India) 1kg
  1564, // Bawang putih (China) 1kg
  1605, // Garam halus
  214,  // Kicap lemak manis Cap Kipas Udang
  1151, // Santan kelapa Ayam Brand
  180,  // Teh Boh (100 uncang)
];

CatalogService.prototype.basicBasket = async function basicBasket(origin = null, radiusKm) {
  const products = await Product.find({ itemCode: { $in: BASIC_BASKET }, status: 'active' })
    .select('_id')
    .lean();
  const order = new Map(BASIC_BASKET.map((c, i) => [c, i]));
  const ids = products.map((p) => String(p._id));
  const { products: priced } = await this.listProducts({ ids }, { limit: 50 }, origin, radiusKm);
  priced.sort((a, b) => (order.get(a.itemCode) ?? 99) - (order.get(b.itemCode) ?? 99));
  return {
    products: priced,
    // Basket items no store (within the radius) prices right now
    unavailable: ids.length - priced.length,
  };
};

// ── "Harga turun minggu ini": biggest falls in the national median ─────────────
const DROP_MIN_PCT = 3;
// Observations needed on both days, so a median from a couple of stores can't swing it
const DROP_MIN_COUNT = 5;
let dropsCache = { key: null, data: null };

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Items whose median price across Malaysia (PriceCatcher daily summaries) is
 * lower now than about a week earlier. Fresh items are priced daily and the rest
 * about weekly, so each item compares its latest day with its latest day at
 * least 6 days before that.
 */
CatalogService.prototype.priceDrops = async function priceDrops(limit = 10) {
  const PriceDaily = require('../models/PriceDaily');
  const latest = await PriceDaily.findOne().sort({ date: -1 }).select('date').lean();
  if (!latest) return { drops: [], asOf: null };
  const key = latest.date;
  if (dropsCache.key !== key) {
    const rows = await PriceDaily.find({ date: { $gte: addDays(key, -24) } })
      .select('productId date median count')
      .sort({ date: -1 })
      .lean();
    const byProduct = new Map();
    for (const r of rows) {
      if (!r.median || (r.count || 0) < DROP_MIN_COUNT) continue;
      const k = String(r.productId);
      if (!byProduct.has(k)) byProduct.set(k, []);
      byProduct.get(k).push(r); // newest first
    }
    const found = [];
    for (const [id, list] of byProduct) {
      const now = list[0];
      // Too old to call it "this week"
      if (now.date < addDays(key, -8)) continue;
      const before = list.find((r) => r.date <= addDays(now.date, -6) && r.date >= addDays(now.date, -16));
      if (!before) continue;
      const pct = ((before.median - now.median) / before.median) * 100;
      if (pct >= DROP_MIN_PCT) {
        found.push({ id, was: before.median, now: now.median, dropPct: Math.round(pct), since: before.date, date: now.date });
      }
    }
    found.sort((a, b) => b.dropPct - a.dropPct);
    const products = await Product.find({ _id: { $in: found.map((f) => f.id) }, status: 'active' })
      .select('productName unit image imageLabel nonHalal itemGroup')
      .lean();
    const pmap = new Map(products.map((p) => [String(p._id), p]));
    const drops = found
      .filter((f) => pmap.has(f.id))
      .map((f) => ({
        product: pmap.get(f.id),
        was: Math.round(f.was * 100) / 100,
        now: Math.round(f.now * 100) / 100,
        dropPct: f.dropPct,
        since: f.since,
        date: f.date,
      }));
    dropsCache = { key, data: drops };
  }
  return { drops: dropsCache.data.slice(0, limit), asOf: key };
};

module.exports = new CatalogService();
