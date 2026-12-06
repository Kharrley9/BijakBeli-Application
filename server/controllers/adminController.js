const adminProductService = require('../services/adminProductService');

const send = (res, error, next) =>
  error.statusCode ? res.status(error.statusCode).json({ success: false, message: error.message }) : next(error);

// GET /api/admin/products?q=&filter=all|needs|admin|hidden
exports.listProducts = async (req, res, next) => {
  try {
    const data = await adminProductService.list({ q: req.query.q, filter: req.query.filter });
    res.status(200).json({ success: true, data });
  } catch (error) {
    send(res, error, next);
  }
};

// PUT /api/admin/products/:id  { imageLabel?, nonHalal?, hidden? }
exports.updateProduct = async (req, res, next) => {
  try {
    const data = await adminProductService.update(req.params.id, req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    send(res, error, next);
  }
};

// POST /api/admin/products/:id/photo  { image: <base64> }
exports.setPhoto = async (req, res, next) => {
  try {
    const data = await adminProductService.setPhoto(req.params.id, req.body?.image, req.user._id);
    res.status(200).json({ success: true, data });
  } catch (error) {
    send(res, error, next);
  }
};

// DELETE /api/admin/products/:id/photo  (restore the original photo)
exports.restorePhoto = async (req, res, next) => {
  try {
    const data = await adminProductService.restorePhoto(req.params.id);
    res.status(200).json({ success: true, data });
  } catch (error) {
    send(res, error, next);
  }
};
