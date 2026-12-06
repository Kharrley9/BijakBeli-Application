const basketService = require('../services/basketService');
const { parseRadiusKm } = require('../services/geoService');

// POST /api/cart/compare  { items: [{ productId, quantity }], lat?, lng?, radiusKm?, vehicle? }
// What the whole cart costs at each store (see services/basketService.js).
exports.compare = async (req, res, next) => {
  try {
    const b = req.body || {};
    const lat = b.lat ?? req.query.lat;
    const lng = b.lng ?? req.query.lng;
    const origin = lat !== undefined && lng !== undefined ? { lat: Number(lat), lng: Number(lng) } : null;
    const result = await basketService.compareBasket(
      b.items,
      origin,
      b.vehicle ?? req.query.vehicle,
      parseRadiusKm(b.radiusKm ?? req.query.radiusKm)
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) { next(error); }
};
