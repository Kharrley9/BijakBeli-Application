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
   * @param {object} f  filters: { categoryId, group, q, brandId }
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

module.exports = new CatalogService();
