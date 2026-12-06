const categoryRepository = require('../repositories/categoryRepository');
const Product = require('../models/Product');

class CategoryService {
  async create(data) { return await categoryRepository.create(data); }
  async getById(id) {
    const cat = await categoryRepository.findById(id);
    if (!cat) { const e = new Error('Category not found'); e.statusCode = 404; throw e; }
    return cat;
  }
  async getAll(filter = {}) { return await categoryRepository.findAll(filter); }

  /**
   * Categories with how many visible (active) items each has. Items without
   * prices at our chains are hidden by the import, so a category whose items are
   * all hidden (e.g. PriceCatcher's cooked food) is left out unless includeEmpty.
   */
  async getAllWithCounts({ includeEmpty = false } = {}) {
    const [categories, counts] = await Promise.all([
      categoryRepository.findAll(),
      Product.aggregate([
        { $match: { status: 'active' } },
        { $group: { _id: '$categoryId', n: { $sum: 1 } } },
      ]),
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return categories
      .map((c) => ({ ...c.toObject(), productCount: byId.get(String(c._id)) || 0 }))
      .filter((c) => includeEmpty || c.productCount > 0);
  }
  async update(id, data) {
    const cat = await categoryRepository.update(id, data);
    if (!cat) { const e = new Error('Category not found'); e.statusCode = 404; throw e; }
    return cat;
  }
  async delete(id) {
    const cat = await categoryRepository.delete(id);
    if (!cat) { const e = new Error('Category not found'); e.statusCode = 404; throw e; }
    return cat;
  }
}

module.exports = new CategoryService();
