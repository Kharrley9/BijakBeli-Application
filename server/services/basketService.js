const mongoose = require('mongoose');
const Product = require('../models/Product');
const Price = require('../models/Price');
const Promotion = require('../models/Promotion');
const geoService = require('./geoService');
const { activeStores } = require('./storeCache');

/**
 * Cart ("basket") comparison: what the buyer's whole list costs at each store.
 *
 * Only real data: a store's price for an item is its PriceCatcher price (or an
 * active promotion there). PriceCatcher items are standardised, so the "same
 * product" at another store is the same item code. When a store has no price for
 * an item, that item is reported as unavailable there; nothing is estimated.
 *
 *  - ranked:  stores that sell every item, cheapest total first. With a buyer
 *             location the total includes round-trip petrol (the app's usual
 *             estimate), so the best deal is the best value overall.
 *  - partial: stores that sell only some items; their subtotal covers only what
 *             they sell, so they are listed apart and never ranked against the rest.
 *
 * Delivery fees: PriceCatcher records in-store prices and none of the stores
 * publish delivery fees in our data, so none are added (reported as unavailable).
 */

const MAX_ITEMS = 50;
const MAX_QTY = 99;
const MAX_RANKED = 15;
const MAX_PARTIAL = 10;

const round2 = (n) => Math.round(n * 100) / 100;

/** Cleans the request: valid product ids, whole quantities 1..99, duplicates merged. */
function normaliseItems(items) {
  if (!Array.isArray(items)) return [];
  const qty = new Map();
  for (const it of items.slice(0, MAX_ITEMS * 2)) {
    const id = String(it?.productId || '');
    if (!mongoose.Types.ObjectId.isValid(id)) continue;
    const q = Math.min(MAX_QTY, Math.max(1, Math.floor(Number(it.quantity) || 1)));
    qty.set(id, Math.min(MAX_QTY, (qty.get(id) || 0) + q));
  }
  return [...qty.entries()].slice(0, MAX_ITEMS).map(([productId, quantity]) => ({ productId, quantity }));
}

function storeView(s, d) {
  return {
    _id: s._id,
    storeName: s.storeName,
    mallName: s.mallName,
    branch: s.branch,
    city: s.city,
    state: s.state,
    address: s.address,
    bannerImage: s.bannerImage,
    location: s.location,
    distanceKm: d ? d.distanceKm : null,
    durationMin: d ? d.durationMin : null,
  };
}

/**
 * @param {Array<{productId:string, quantity:number}>} rawItems
 * @param {{lat:number,lng:number}|null} origin
 * @param {string} vehicle 'car' | 'motorcycle'
 * @param {number} radiusKm with an origin, only stores this close are compared
 */
async function compareBasket(rawItems, origin = null, vehicle = 'car', radiusKm = geoService.NEARBY_RADIUS_KM) {
  const items = normaliseItems(rawItems);
  if (!items.length) {
    const e = new Error('Add at least one product to compare');
    e.statusCode = 400;
    throw e;
  }
  const ids = items.map((i) => new mongoose.Types.ObjectId(i.productId));

  const products = await Product.find({ _id: { $in: ids } })
    .select('productName unit image imageLabel nonHalal status categoryId')
    .populate('categoryId', 'categoryName nameEn')
    .lean();
  const productById = new Map(products.map((p) => [String(p._id), p]));
  // Items that no longer exist are dropped and reported
  const missing = items.filter((i) => !productById.has(i.productId)).map((i) => i.productId);
  const basket = items.filter((i) => productById.has(i.productId));

  // Which stores to compare: within the radius when we know where the buyer is
  const stores = await activeStores();
  const located = !!(origin && geoService.isValidCoord(origin));
  const fuel = geoService.fuelAssumptions(vehicle);
  let distanceMap = new Map();
  let candidates = [...stores.values()];
  if (located) {
    distanceMap = await geoService.getStoreDistances(origin, candidates);
    candidates = candidates.filter((s) => {
      const d = distanceMap.get(String(s._id));
      return d && typeof d.distanceKm === 'number' && d.distanceKm <= radiusKm;
    });
  }
  const candidateIds = candidates.map((s) => s._id);

  const now = new Date();
  const [rows, promos] = await Promise.all([
    Price.find({ productId: { $in: ids }, storeId: { $in: candidateIds }, inStock: { $ne: false } })
      .select('productId storeId price previousPrice lastUpdated')
      .lean(),
    Promotion.find({
      productId: { $in: ids },
      storeId: { $in: candidateIds },
      startDate: { $lte: now },
      endDate: { $gte: now },
    })
      .select('productId storeId promotionPrice')
      .lean(),
  ]);

  const promoKey = (p, s) => `${p}|${s}`;
  const promoBy = new Map(promos.map((p) => [promoKey(p.productId, p.storeId), p.promotionPrice]));
  // store -> product -> price row
  const byStore = new Map();
  let dataAsOf = null;
  for (const r of rows) {
    const sid = String(r.storeId);
    if (!byStore.has(sid)) byStore.set(sid, new Map());
    byStore.get(sid).set(String(r.productId), r);
    if (r.lastUpdated && (!dataAsOf || r.lastUpdated > dataAsOf)) dataAsOf = r.lastUpdated;
  }

  // Per item: how many compared stores sell it, and the cheapest of them
  const itemStats = new Map(basket.map((i) => [i.productId, { availableAt: 0, cheapest: null }]));

  const baskets = [];
  for (const s of candidates) {
    const sid = String(s._id);
    const priced = byStore.get(sid);
    if (!priced) continue; // sells none of the items
    const d = distanceMap.get(sid);
    let subtotal = 0;
    let available = 0;
    const lines = basket.map((it) => {
      const row = priced.get(it.productId);
      if (!row) return { productId: it.productId, quantity: it.quantity, available: false };
      const promo = promoBy.get(promoKey(it.productId, sid));
      const unitPrice = promo != null ? promo : row.price;
      const lineTotal = round2(unitPrice * it.quantity);
      subtotal += lineTotal;
      available++;
      const st = itemStats.get(it.productId);
      st.availableAt++;
      if (!st.cheapest || unitPrice < st.cheapest.price) st.cheapest = { price: unitPrice, storeId: s._id };
      return {
        productId: it.productId,
        quantity: it.quantity,
        available: true,
        unitPrice,
        lineTotal,
        onPromotion: promo != null,
        regularPrice: promo != null ? row.price : null,
        previousPrice: row.previousPrice ?? null,
        priceDate: row.lastUpdated || null,
      };
    });
    const travelCost = located && d ? geoService.travelCostRm(d.roadKm, fuel) : null;
    subtotal = round2(subtotal);
    baskets.push({
      store: storeView(s, d),
      itemsAvailable: available,
      itemsTotal: basket.length,
      complete: available === basket.length,
      subtotal,
      travelCost,
      deliveryFee: null, // not in the data (in-store prices); never assumed
      total: round2(subtotal + (travelCost || 0)),
      lines,
    });
  }

  const byDistance = (a, b) => (a.store.distanceKm ?? 1e9) - (b.store.distanceKm ?? 1e9);
  const ranked = baskets
    .filter((b) => b.complete)
    .sort((a, b) => a.total - b.total || byDistance(a, b));
  const partial = baskets
    .filter((b) => !b.complete)
    .sort((a, b) => b.itemsAvailable - a.itemsAvailable || a.subtotal - b.subtotal || byDistance(a, b));

  const best = ranked[0] || null;
  ranked.forEach((b, i) => {
    b.rank = i + 1;
    b.diffFromBest = round2(b.total - best.total);
  });
  // The lowest item prices alone (ignoring petrol) can be at another store: say so
  const cheapestItems = ranked.length ? ranked.reduce((m, b) => (b.subtotal < m.subtotal ? b : m), ranked[0]) : null;
  const worst = ranked[ranked.length - 1] || null;

  const itemsOut = basket.map((it) => {
    const p = productById.get(it.productId);
    const st = itemStats.get(it.productId);
    return {
      productId: it.productId,
      quantity: it.quantity,
      productName: p.productName,
      unit: p.unit,
      image: p.image,
      imageLabel: p.imageLabel,
      nonHalal: !!p.nonHalal,
      category: p.categoryId?.categoryName,
      categoryEn: p.categoryId?.nameEn,
      visible: p.status === 'active',
      availableAt: st.availableAt,
      cheapestPrice: st.cheapest ? st.cheapest.price : null,
      cheapestStore: st.cheapest ? storeView(stores.get(String(st.cheapest.storeId)), distanceMap.get(String(st.cheapest.storeId))) : null,
    };
  });

  return {
    located,
    radiusKm: located ? radiusKm : null,
    fuel: located ? fuel : null,
    dataAsOf,
    storesCompared: candidates.length,
    storesWithAnyItem: baskets.length,
    items: itemsOut,
    missingProductIds: missing,
    unavailableEverywhere: itemsOut.filter((i) => i.availableAt === 0).map((i) => i.productId),
    ranked: ranked.slice(0, MAX_RANKED),
    rankedCount: ranked.length,
    partial: partial.slice(0, MAX_PARTIAL),
    partialCount: partial.length,
    best,
    summary: best
      ? {
          bestTotal: best.total,
          bestSubtotal: best.subtotal,
          worstTotal: worst.total,
          // Choosing the best store over the dearest one that also has everything
          savingsVsWorst: round2(worst.total - best.total),
          averageTotal: round2(ranked.reduce((n, b) => n + b.total, 0) / ranked.length),
          cheapestItemsStoreId: cheapestItems && String(cheapestItems.store._id) !== String(best.store._id)
            ? cheapestItems.store._id
            : null,
          cheapestItemsSubtotal: cheapestItems ? cheapestItems.subtotal : null,
        }
      : null,
    deliveryFees: { available: false, note: 'Stores publish no delivery fees in the KPDN price data; prices are in-store.' },
  };
}

module.exports = { compareBasket, normaliseItems };
