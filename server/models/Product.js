const mongoose = require('mongoose');
// Registers the Brand model, which product queries populate via brandId
require('./Brand');

const productSchema = new mongoose.Schema(
  {
    barcode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    // ── Price Catcher / data.gov.my fields ──────────────────────────────
    itemCode: {
      type: Number,
      default: null,
      index: true,
    },
    itemGroup: {
      type: String,
      default: null,
      trim: true,
    },
    itemCategory: {
      type: String,
      default: null,
      trim: true,
    },
    isOfficialItem: {
      type: Boolean,
      default: false,
    },
    // Pork items: listed (owner's choice, 2026-11-26) but labelled "Non-halal" in the app.
    nonHalal: {
      type: Boolean,
      default: false,
    },
    // True when scripts/importPriceCatcher.js hid this item because no store
    // in our chains reported a price for it; the next import re-shows it once
    // prices appear. Items hidden for other reasons never get this flag.
    noPriceData: {
      type: Boolean,
      default: false,
    },
    productName: {
      type: String,
      required: [true, 'Please add a product name'],
      trim: true,
      maxlength: [200, 'Product name cannot be more than 200 characters'],
    },
    description: {
      type: String,
      maxlength: [1000, 'Description cannot be more than 1000 characters'],
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Please add a category'],
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null,
    },
    image: {
      type: String,
      default: '',
    },
    // Credit for `image` when it is a Wikimedia Commons photo (set by
    // scripts/setProductImages.js); the licences require author + licence.
    imageCredit: {
      author: String,
      license: String,
      sourceUrl: String,
    },
    // When the photo shows the product type rather than this exact item (no free
    // photo of the brand exists), the app prints this on it: brand + size/variant,
    // e.g. { title: 'SAJI', sub: '5kg' }. Set by scripts/setProductLabels.js.
    imageLabel: {
      title: { type: String, default: undefined },
      sub: { type: String, default: undefined },
    },
    unit: {
      type: String,
      required: [true, 'Please add a unit'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'discontinued'],
      default: 'active',
    },
    // ── Admin edits (in-app admin, /api/admin) ─────────────────────────
    // 'admin' when an admin uploaded the photo: scripts/setProductImages.js then
    // leaves `image` alone and keeps its own pick in autoImage/autoImageCredit,
    // so "restore original photo" can bring it back.
    imageSource: {
      type: String,
      enum: ['auto', 'admin'],
      default: 'auto',
    },
    autoImage: String,
    autoImageCredit: {
      author: String,
      license: String,
      sourceUrl: String,
    },
    // Admin set the photo label by hand: scripts/setProductLabels.js keeps it.
    labelByAdmin: {
      type: Boolean,
      default: false,
    },
    // Admin hid the item. The price import only re-shows items it hid itself
    // (noPriceData), so this stays hidden until an admin shows it again.
    hiddenByAdmin: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Text index for search (include itemGroup / itemCategory for better results)
productSchema.index({ productName: 'text', description: 'text', itemGroup: 'text', itemCategory: 'text' });

// Virtual for prices
productSchema.virtual('prices', {
  ref: 'Price',
  localField: '_id',
  foreignField: 'productId',
});

module.exports = mongoose.model('Product', productSchema);
