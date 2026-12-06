const categoryService = require('../services/categoryService');

exports.create = async (req, res, next) => {
  try {
    const cat = await categoryService.create(req.body);
    res.status(201).json({ success: true, data: cat });
  } catch (error) { next(error); }
};

// GET /api/categories — categories in app order, each with `productCount` (visible
// items). Only categories with at least one visible item, unless ?all=1.
exports.getAll = async (req, res, next) => {
  try {
    const categories = await categoryService.getAllWithCounts({ includeEmpty: req.query.all === '1' });
    res.status(200).json({ success: true, data: categories });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const cat = await categoryService.getById(req.params.id);
    res.status(200).json({ success: true, data: cat });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const cat = await categoryService.update(req.params.id, req.body);
    res.status(200).json({ success: true, data: cat });
  } catch (error) { next(error); }
};

exports.delete = async (req, res, next) => {
  try {
    await categoryService.delete(req.params.id);
    res.status(200).json({ success: true, message: 'Category deleted' });
  } catch (error) { next(error); }
};
