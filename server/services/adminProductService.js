const path = require('path');
const { spawn } = require('child_process');
const sharp = require('sharp');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Photo = require('../models/Photo');

// Admin photos are stored here and served by GET /api/photos/u/:id. The app
// prefixes its API base URL to this path.
const photoPath = (id) => `/photos/u/${id}`;
const PHOTO_ID = /^\/photos\/u\/([a-f0-9]{24})$/;
const PHOTO_SIZE = 600;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * Re-run the photo-label script in the background: a restored photo may be shared again.
 * shortcut: on Vercel the instance can be frozen after the reply, cutting this run short;
 * if labels look stale, run `node scripts/setProductLabels.js` from server/ on the PC.
 */
function relabel() {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'setProductLabels.js')], {
    cwd: path.join(__dirname, '..'),
    stdio: 'ignore',
  });
  child.on('error', () => {});
}

const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });

/**
 * In-app admin: fix product photos, photo labels, the non-halal tag and
 * visibility. Prices are never edited here; they come from PriceCatcher (KPDN).
 */
class AdminProductService {
  /**
   * Every PriceCatcher item the app can show (priced), plus items an admin hid.
   * @param {{ q?: string, filter?: 'all'|'needs'|'admin'|'hidden' }} opts
   *   needs = still a shared or category photo (worth a real photo)
   */
  async list({ q, filter = 'all' } = {}) {
    const query = { noPriceData: { $ne: true }, $or: [{ status: 'active' }, { hiddenByAdmin: true }] };
    const [products, categories] = await Promise.all([
      Product.find(query)
        .select('itemCode productName unit itemGroup categoryId image imageLabel imageSource nonHalal status hiddenByAdmin labelByAdmin')
        .populate('categoryId', 'categoryName nameEn image')
        .lean(),
      Category.find().select('image').lean(),
    ]);
    const categoryImages = new Set(categories.map((c) => c.image).filter(Boolean));
    const perImage = new Map();
    for (const p of products) perImage.set(p.image, (perImage.get(p.image) || 0) + 1);

    let items = products.map((p) => {
      const categoryPhoto = !!p.image && categoryImages.has(p.image);
      const sharedPhoto = !!p.image && perImage.get(p.image) > 1;
      return {
        _id: p._id,
        itemCode: p.itemCode,
        productName: p.productName,
        unit: p.unit,
        itemGroup: p.itemGroup,
        category: p.categoryId?.categoryName || '',
        categoryEn: p.categoryId?.nameEn || '',
        image: p.image,
        imageLabel: p.imageLabel,
        imageSource: p.imageSource || 'auto',
        labelByAdmin: !!p.labelByAdmin,
        nonHalal: !!p.nonHalal,
        hidden: !!p.hiddenByAdmin,
        photoStatus: p.imageSource === 'admin' ? 'admin' : !p.image || categoryPhoto ? 'category' : sharedPhoto ? 'shared' : 'own',
      };
    });

    const counts = {
      all: items.length,
      needs: items.filter((i) => i.photoStatus === 'category' || i.photoStatus === 'shared').length,
      admin: items.filter((i) => i.imageSource === 'admin').length,
      hidden: items.filter((i) => i.hidden).length,
    };

    if (filter === 'needs') items = items.filter((i) => i.photoStatus === 'category' || i.photoStatus === 'shared');
    else if (filter === 'admin') items = items.filter((i) => i.imageSource === 'admin');
    else if (filter === 'hidden') items = items.filter((i) => i.hidden);
    if (q) {
      const needle = String(q).toLowerCase();
      items = items.filter((i) => i.productName.toLowerCase().includes(needle) || String(i.itemCode) === needle);
    }
    items.sort((a, b) => a.productName.localeCompare(b.productName));
    return { products: items, counts };
  }

  /**
   * @param {object} body { imageLabel?: {title, sub}|null, nonHalal?: boolean, hidden?: boolean }
   *   imageLabel null = drop the hand-made label (the nightly label script takes over again)
   */
  async update(id, body = {}) {
    const p = await Product.findById(id);
    if (!p) throw fail(404, 'Product not found');

    if (body.imageLabel === null) {
      p.imageLabel = undefined;
      p.labelByAdmin = false;
    } else if (body.imageLabel && typeof body.imageLabel === 'object') {
      const title = String(body.imageLabel.title || '').trim().slice(0, 30);
      const sub = String(body.imageLabel.sub || '').trim().slice(0, 30);
      p.imageLabel = title ? { title, sub: sub || undefined } : undefined;
      p.labelByAdmin = true;
    }
    if (typeof body.nonHalal === 'boolean') p.nonHalal = body.nonHalal;
    if (typeof body.hidden === 'boolean') {
      p.hiddenByAdmin = body.hidden;
      // Showing an unpriced item again is up to the price import (noPriceData)
      p.status = body.hidden ? 'inactive' : p.noPriceData ? 'inactive' : 'active';
    }
    await p.save();
    return p;
  }

  /** Replace the photo with an admin upload (base64 JPEG/PNG/WebP/HEIC from the phone). */
  async setPhoto(id, base64, userId) {
    const p = await Product.findById(id);
    if (!p) throw fail(404, 'Product not found');
    const raw = Buffer.from(String(base64 || '').replace(/^data:image\/\w+;base64,/, ''), 'base64');
    if (!raw.length) throw fail(400, 'No photo received.');
    if (raw.length > MAX_UPLOAD_BYTES) throw fail(413, 'Photo is too large.');

    let data;
    try {
      // Upright (EXIF), square, white behind any transparency, small JPEG
      data = await sharp(raw)
        .rotate()
        .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', position: 'centre' })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
    } catch {
      throw fail(400, 'That file is not a photo we can read.');
    }

    const photo = await Photo.create({ data, contentType: 'image/jpeg', productId: p._id, uploadedBy: userId });
    const old = PHOTO_ID.exec(p.image || '')?.[1];
    if (p.imageSource !== 'admin') {
      // keep our own pick for "restore original photo"
      p.autoImage = p.image;
      p.autoImageCredit = p.imageCredit?.author || p.imageCredit?.license ? p.imageCredit : undefined;
    }
    p.image = photoPath(photo._id);
    p.imageCredit = undefined;
    p.imageSource = 'admin';
    // A photo of the item itself needs no brand/size label (unless typed by hand)
    if (!p.labelByAdmin) p.imageLabel = undefined;
    await p.save();
    if (old) await Photo.deleteOne({ _id: old });
    return p;
  }

  /** Back to the photo the app had before the admin upload. */
  async restorePhoto(id) {
    const p = await Product.findById(id);
    if (!p) throw fail(404, 'Product not found');
    if (p.imageSource !== 'admin') return p;
    const old = PHOTO_ID.exec(p.image || '')?.[1];
    p.image = p.autoImage || '';
    p.imageCredit = p.autoImageCredit?.author || p.autoImageCredit?.license ? p.autoImageCredit : undefined;
    p.imageSource = 'auto';
    p.autoImage = undefined;
    p.autoImageCredit = undefined;
    await p.save();
    if (old) await Photo.deleteOne({ _id: old });
    relabel();
    return p;
  }
}

module.exports = new AdminProductService();
