/**
 * addAllCategories.js
 * ─────────────────────────────────────────────────────────────────────────
 * Widens BijakBeli from fresh produce only to every PriceCatcher item group
 * (lecturer's requirement, 2026-11-26):
 *
 *  1. Backs up categories + products to server/backups/before-all-categories-<time>/.
 *  2. Upserts one Category per PriceCatcher item_category, with its group
 *     (Barangan Segar, Barangan Kering, Barangan Berbungkus, Minuman, …),
 *     Malay + English names, icon and order. The 9 fresh categories keep their
 *     _id, names and photos.
 *  3. Adds every PriceCatcher item that isn't a Product yet. New items start
 *     hidden (status 'inactive', noPriceData: true); importPriceCatcher.js shows
 *     each one as soon as a store in our chains reports a price.
 *  4. Hands the items hidden by migrateFreshOnly.js (tofu/tempe, pork, live
 *     animals) back to the import the same way. Pork is flagged nonHalal so the
 *     app labels it (owner's choice).
 *
 * Groups with no supermarket prices (Makanan Siap Masak, Barangan Kedai
 * Serbaneka) are stored too; their items stay hidden until prices appear.
 *
 * Usage (from server/):
 *   node scripts/setup/addAllCategories.js --dry-run   report only
 *   node scripts/setup/addAllCategories.js             backup + apply
 * Then: npm run import:prices
 */
'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const mongoose = require('mongoose');
const Category = require('../../models/Category');
const Product = require('../../models/Product');

const DRY_RUN = process.argv.includes('--dry-run');
const LOOKUP_URL = 'https://storage.data.gov.my/pricecatcher/lookup_item.csv';
const LOOKUP_FILE = path.join(os.tmpdir(), 'bijakbeli-pricecatcher', 'lookup_item.csv');

// ── Groups, in app order ────────────────────────────────────────────────────
const GROUPS = {
  'BARANGAN SEGAR':           { order: 1, ms: 'Barangan Segar', en: 'Fresh Produce', icon: 'leaf-outline' },
  'BARANGAN KERING':          { order: 2, ms: 'Barangan Kering', en: 'Dry Goods', icon: 'basket-outline' },
  'BARANGAN BERBUNGKUS':      { order: 3, ms: 'Barangan Berbungkus', en: 'Packaged Food', icon: 'cube-outline' },
  'MINUMAN':                  { order: 4, ms: 'Minuman', en: 'Beverages', icon: 'cafe-outline' },
  'SUSU DAN BARANGAN BAYI':   { order: 5, ms: 'Susu dan Barangan Bayi', en: 'Milk & Baby', icon: 'happy-outline' },
  'PRODUK KEBERSIHAN':        { order: 6, ms: 'Produk Kebersihan', en: 'Personal & Home Care', icon: 'sparkles-outline' },
  'MAKANAN SIAP MASAK':       { order: 7, ms: 'Makanan Siap Masak', en: 'Cooked Food', icon: 'restaurant-outline' },
  'BARANGAN KEDAI SERBANEKA': { order: 8, ms: 'Barangan Kedai Serbaneka', en: 'Convenience Store', icon: 'storefront-outline' },
};

// ── Categories: [PriceCatcher item_category, Malay name, English name, icon] ─
// Order within a group = order here. Names must be unique across groups.
const CATEGORIES = {
  'BARANGAN SEGAR': [
    ['AYAM', 'Ayam', 'Chicken', 'egg-outline'],
    ['DAGING', 'Daging', 'Meat', 'restaurant-outline'],
    ['BAHAN LAUT', 'Bahan Laut', 'Seafood', 'fish-outline'],
    ['IKAN DARAT', 'Ikan Darat', 'Freshwater Fish', 'water-outline'],
    ['SAYUR-SAYURAN', 'Sayur-sayuran', 'Vegetables', 'leaf-outline'],
    ['KELAPA', 'Kelapa', 'Coconut', 'ellipse-outline'],
    ['MEE/KUETIAU', 'Mee/Kuetiau', 'Noodles', 'reorder-four-outline'],
    ['BUAH-BUAHAN', 'Buah-buahan', 'Fruits', 'nutrition-outline'],
    ['TELUR', 'Telur', 'Eggs', 'egg-outline'],
    ['TAUHU DAN TEMPE', 'Tauhu dan Tempe', 'Tofu & Tempeh', 'grid-outline'],
  ],
  'BARANGAN KERING': [
    ['BAWANG', 'Bawang', 'Onions & Garlic', 'ellipse-outline'],
    ['UBI KENTANG', 'Ubi Kentang', 'Potatoes', 'ellipse-outline'],
    ['CILI KERING', 'Cili Kering', 'Dried Chillies', 'flame-outline'],
    ['KACANG', 'Kacang', 'Nuts & Beans', 'ellipse-outline'],
    ['HASIL LAUT KERING', 'Hasil Laut Kering', 'Dried Seafood', 'fish-outline'],
  ],
  'BARANGAN BERBUNGKUS': [
    ['BERAS', 'Beras', 'Rice', 'basket-outline'],
    ['MINYAK DAN LEMAK', 'Minyak dan Lemak', 'Cooking Oil & Fats', 'water-outline'],
    ['GULA', 'Gula', 'Sugar', 'cube-outline'],
    ['TEPUNG', 'Tepung', 'Flour', 'cloud-outline'],
    ['KICAP DAN SOS', 'Kicap dan Sos', 'Soy Sauce & Sauces', 'flask-outline'],
    ['REMPAH RATUS (BERBUNGKUS)', 'Rempah Ratus (Berbungkus)', 'Spices (Packed)', 'flame-outline'],
    ['REMPAH RATUS (TIDAK BERBUNGKUS)', 'Rempah Ratus (Tidak Berbungkus)', 'Spices (Loose)', 'flame-outline'],
    ['SANTAN (KOTAK)', 'Santan (Kotak)', 'Coconut Milk (Boxed)', 'cube-outline'],
    ['IKAN DALAM TIN', 'Ikan dalam Tin', 'Canned Fish', 'fish-outline'],
    ['SAPUAN (SPREADS)', 'Sapuan', 'Spreads', 'color-fill-outline'],
    ['KRIMER DAN SUSU TEPUNG', 'Krimer dan Susu Tepung', 'Creamer & Milk Powder', 'cafe-outline'],
    ['MENTEGA', 'Mentega', 'Butter', 'cube-outline'],
    ['ROTI', 'Roti', 'Bread', 'pizza-outline'],
    ['BIHUN', 'Bihun', 'Rice Vermicelli', 'reorder-four-outline'],
    ['MI SEGERA', 'Mi Segera', 'Instant Noodles', 'reorder-four-outline'],
    ['ESEN DAN RAGI', 'Esen dan Ragi', 'Essence & Yeast', 'flask-outline'],
  ],
  'MINUMAN': [
    ['BAHAN-BAHAN MINUMAN', 'Bahan Minuman', 'Tea, Coffee & Drink Mixes', 'cafe-outline'],
    ['TERSEDIA MINUM', 'Minuman Sedia Diminum', 'Ready-to-Drink', 'water-outline'],
  ],
  'SUSU DAN BARANGAN BAYI': [
    ['SUSU BAYI', 'Susu Bayi', 'Baby Formula', 'happy-outline'],
    ['MAKANAN BAYI', 'Makanan Bayi', 'Baby Food', 'nutrition-outline'],
    ['LAMPIN PAKAI BUANG', 'Lampin Pakai Buang', 'Disposable Diapers', 'happy-outline'],
  ],
  'PRODUK KEBERSIHAN': [
    ['PENJAGAAN DIRI', 'Penjagaan Diri', 'Personal Care', 'body-outline'],
    ['PENJAGAAN RUMAH', 'Penjagaan Rumah', 'Household Cleaning', 'home-outline'],
  ],
  'MAKANAN SIAP MASAK': [
    ['NASI', 'Nasi', 'Rice Dishes', 'restaurant-outline'],
    ['MEE / BIHUN / KUEY TEOW', 'Mee, Bihun dan Kuey Teow', 'Noodle Dishes', 'restaurant-outline'],
    ['LAUK', 'Lauk', 'Side Dishes', 'restaurant-outline'],
    ['LAIN-LAIN', 'Lain-lain (Siap Masak)', 'Other Cooked Food', 'restaurant-outline'],
    ['MINUMAN', 'Minuman (Kedai Makan)', 'Drinks (Eateries)', 'cafe-outline'],
  ],
  'BARANGAN KEDAI SERBANEKA': [
    ['MAKANAN RINGAN', 'Makanan Ringan', 'Snacks', 'pizza-outline'],
    ['BISKUT', 'Biskut', 'Biscuits', 'ellipse-outline'],
    ['COKLAT', 'Coklat', 'Chocolate', 'ice-cream-outline'],
    ['MAKANAN SEGERA', 'Makanan Segera', 'Instant Food', 'fast-food-outline'],
    ['MINUMAN', 'Minuman (Kedai Serbaneka)', 'Drinks (Convenience)', 'cafe-outline'],
    ['UBAT-UBATAN', 'Ubat-ubatan', 'Medicine', 'medkit-outline'],
    ['SYAMPU', 'Syampu', 'Shampoo', 'water-outline'],
    ['SABUN BADAN', 'Sabun Badan', 'Body Soap', 'water-outline'],
    ['UBAT GIGI', 'Ubat Gigi', 'Toothpaste', 'happy-outline'],
    ['BERUS GIGI', 'Berus Gigi', 'Toothbrush', 'brush-outline'],
    ['MOUTH WASH', 'Ubat Kumur', 'Mouthwash', 'water-outline'],
    ['TUALA WANITA', 'Tuala Wanita', 'Sanitary Pads', 'heart-outline'],
    ['TISU', 'Tisu', 'Tissue', 'document-outline'],
    ['PENGHALAU NYAMUK', 'Penghalau Nyamuk', 'Mosquito Repellent', 'bug-outline'],
    ['PEWANGI RUMAH', 'Pewangi Rumah', 'Air Freshener', 'flower-outline'],
    ['ALAT TULIS DAN BAHAN BACAAN', 'Alat Tulis dan Bahan Bacaan', 'Stationery & Reading', 'pencil-outline'],
    ['MAJALAH', 'Majalah', 'Magazines', 'newspaper-outline'],
  ],
};

const NON_HALAL = /\bBABI\b/;

// PriceCatcher's CSV has ≥ / ≤ mangled to "b\t%" / "b\t$" — repair them.
const fixName = (s) => s.replace(/b\t%/g, '≥').replace(/b\t\$/g, '≤').replace(/\s{2,}/g, ' ').trim();
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, p, c) => p + c.toUpperCase());

function csvRow(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

async function loadLookup() {
  const fresh = fs.existsSync(LOOKUP_FILE) && Date.now() - fs.statSync(LOOKUP_FILE).mtimeMs < 24 * 3600e3;
  if (!fresh) {
    const res = await fetch(LOOKUP_URL);
    if (!res.ok) throw new Error(`lookup_item.csv: HTTP ${res.status}`);
    fs.mkdirSync(path.dirname(LOOKUP_FILE), { recursive: true });
    fs.writeFileSync(LOOKUP_FILE, await res.text());
  }
  return fs
    .readFileSync(LOOKUP_FILE, 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map(csvRow)
    .filter((r) => parseInt(r[0], 10) > 0 && r[1])
    .map(([code, item, unit, group, category]) => ({
      code: parseInt(code, 10),
      name: fixName(item),
      unit: (unit || '').trim() || '1 unit',
      group: (group || '').trim(),
      category: (category || '').trim(),
    }));
}

async function backup() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(__dirname, '..', '..', 'backups', `before-all-categories-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, Model] of Object.entries({ categories: Category, products: Product })) {
    const docs = await Model.find().lean();
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(docs));
    console.log(`   💾 ${name}: ${docs.length}`);
  }
  return dir;
}

async function main() {
  console.log(`Add all PriceCatcher categories${DRY_RUN ? ' (DRY RUN)' : ''}\n`);
  const items = await loadLookup();
  console.log(`📄 PriceCatcher items: ${items.length}`);

  await mongoose.connect(process.env.MONGO_URI);
  if (!DRY_RUN) {
    console.log('💾 Backing up…');
    console.log(`   → ${path.relative(process.cwd(), await backup())}`);
  }

  // ── 1. Categories ──
  const existing = await Category.find().lean();
  const byKey = new Map(); // "GROUP|CATEGORY" -> category doc
  for (const c of existing) {
    if (c.pcGroup && c.pcCategory) byKey.set(`${c.pcGroup}|${c.pcCategory}`, c);
  }
  // Groups/categories PriceCatcher has that the tables above don't know yet
  for (const it of items) {
    if (!GROUPS[it.group]) {
      GROUPS[it.group] = { order: 90, ms: titleCase(it.group), en: titleCase(it.group), icon: 'pricetag-outline' };
      console.log(`   ⚠️  new PriceCatcher group: ${it.group}`);
    }
    const list = (CATEGORIES[it.group] = CATEGORIES[it.group] || []);
    if (!list.some(([k]) => k === it.category)) {
      list.push([it.category, `${titleCase(it.category)}`, titleCase(it.category), 'pricetag-outline']);
      console.log(`   ⚠️  new PriceCatcher category: ${it.group} > ${it.category}`);
    }
  }

  const catIdByKey = new Map();
  let created = 0;
  let updated = 0;
  for (const [groupKey, cats] of Object.entries(CATEGORIES)) {
    const g = GROUPS[groupKey];
    for (let i = 0; i < cats.length; i++) {
      const [pcCategory, ms, en, icon] = cats[i];
      const key = `${groupKey}|${pcCategory}`;
      const fields = {
        categoryName: ms,
        nameEn: en,
        icon,
        order: g.order * 100 + i,
        pcGroup: groupKey,
        pcCategory,
        group: g.ms,
        groupEn: g.en,
        groupOrder: g.order,
        groupIcon: g.icon,
      };
      // The 9 fresh categories exist already (matched by name): keep _id + photo
      const doc =
        byKey.get(key) ||
        (groupKey === 'BARANGAN SEGAR' ? existing.find((c) => c.categoryName === ms) : null);
      if (doc) {
        updated++;
        catIdByKey.set(key, doc._id);
        if (!DRY_RUN) await Category.updateOne({ _id: doc._id }, { $set: fields });
      } else {
        created++;
        if (DRY_RUN) catIdByKey.set(key, null);
        else catIdByKey.set(key, (await Category.create(fields))._id);
      }
    }
  }
  console.log(`🗂️  Categories: ${created} new, ${updated} updated (${Object.keys(GROUPS).length} groups)`);

  // ── 2. Products ──
  const products = await Product.find({ itemCode: { $ne: null } }).lean();
  const byCode = new Map(products.map((p) => [p.itemCode, p]));
  const ops = [];
  let added = 0;
  let handedBack = 0;
  const nonHalal = [];
  for (const it of items) {
    const categoryId = catIdByKey.get(`${it.group}|${it.category}`);
    const isNonHalal = NON_HALAL.test(it.name);
    if (isNonHalal) nonHalal.push(it.name);
    const p = byCode.get(it.code);
    if (!p) {
      added++;
      ops.push({
        insertOne: {
          document: {
            itemCode: it.code,
            productName: it.name,
            unit: it.unit,
            itemGroup: it.group,
            itemCategory: it.category,
            isOfficialItem: true,
            nonHalal: isNonHalal,
            categoryId,
            status: 'inactive',
            noPriceData: true, // the import shows it once a store prices it
          },
        },
      });
      continue;
    }
    const set = { itemGroup: it.group, itemCategory: it.category, categoryId, nonHalal: isNonHalal };
    // Hidden by hand earlier (tofu/tempe, pork, live animals): let the import decide now
    if (p.status === 'inactive' && !p.noPriceData) {
      set.noPriceData = true;
      handedBack++;
    }
    ops.push({ updateOne: { filter: { _id: p._id }, update: { $set: set } } });
  }
  console.log(`🛒 Products: ${added} new (hidden until priced), ${products.length} existing updated`);
  console.log(`   ${handedBack} hand-hidden items handed back to the import`);
  console.log(`   non-halal (labelled): ${nonHalal.join('; ') || 'none'}`);

  const perGroup = {};
  for (const it of items) perGroup[it.group] = (perGroup[it.group] || 0) + 1;
  console.log('   items per group:', perGroup);

  if (DRY_RUN) {
    console.log('\nDry run finished. Nothing was written.');
  } else {
    for (let i = 0; i < ops.length; i += 500) {
      // eslint-disable-next-line no-await-in-loop
      await Product.bulkWrite(ops.slice(i, i + 500), { ordered: false });
    }
    console.log('\n🎉 Done. Now run: npm run import:prices');
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
