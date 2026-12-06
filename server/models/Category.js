const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    categoryName: {
      type: String,
      required: [true, 'Please add a category name'],
      unique: true,
      trim: true,
    },
    // Malay is the primary name (categoryName, matching Price Catcher); the app
    // can switch to this English name in Settings.
    nameEn: {
      type: String,
      trim: true,
      default: '',
    },
    icon: {
      type: String,
      default: 'pricetag-outline',
    },
    emoji: {
      type: String,
      default: '🛒',
    },
    order: {
      type: Number,
      default: 0,
    },
    // PriceCatcher's own keys (item_group / item_category), which the import and
    // scripts/setup/addAllCategories.js match on. Display names are categoryName/nameEn.
    pcGroup: { type: String, default: null, trim: true },
    pcCategory: { type: String, default: null, trim: true },
    // The PriceCatcher group this category belongs to, for display ("Barangan Kering"),
    // plus its English name and position; the app groups categories by these.
    group: { type: String, default: '', trim: true },
    groupEn: { type: String, default: '', trim: true },
    groupOrder: { type: Number, default: 0 },
    groupIcon: { type: String, default: 'pricetag-outline' },
    image: {
      type: String,
      default: '',
    },
    // Set for Wikimedia Commons photos (scripts/setCategoryImages.js); licences need credit
    imageCredit: {
      author: String,
      license: String,
      sourceUrl: String,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Category', categorySchema);
