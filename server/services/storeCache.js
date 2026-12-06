const Store = require('../models/Store');

/**
 * Active stores, kept in memory for a few minutes: they change only when prices
 * are imported (once a day), and the catalogue and basket comparison need all
 * ~280 of them on every request.
 */
const TTL_MS = 10 * 60 * 1000;
let cache = { at: 0, map: null };

/** Map<storeId string, store> of active stores. */
async function activeStores() {
  if (cache.map && Date.now() - cache.at < TTL_MS) return cache.map;
  const list = await Store.find({ isActive: { $ne: false } })
    .select('storeName mallName branch logo bannerImage location city state address phone')
    .lean();
  cache = { at: Date.now(), map: new Map(list.map((s) => [String(s._id), s])) };
  return cache.map;
}

module.exports = { activeStores };
