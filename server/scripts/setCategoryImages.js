/**
 * setCategoryImages.js
 * ─────────────────────────────────────────────────────────────────────────
 * Photos for the categories added by setup/addAllCategories.js (dry goods, packaged
 * food, drinks, baby, cleaning). Wikimedia Commons only (free licences; never
 * the retailers' sites). Each file below was viewed and checked by hand:
 * no big brand logo, the right thing, nothing unpleasant.
 *
 * Sets Category.image + imageCredit, and gives every item in the category that
 * has no photo of its own the category photo (with the same credit).
 * The 9 fresh categories keep their existing photos.
 *
 * Usage (from server/):
 *   node scripts/setCategoryImages.js --dry-run
 *   node scripts/setCategoryImages.js
 */
'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');

const DRY_RUN = process.argv.includes('--dry-run');
const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'BijakBeli/1.0 (PSM student project; grocery price comparison app)';
const THUMB_WIDTH = 600;

/** PriceCatcher item_category → Commons file. */
const PHOTOS = {
  'BAWANG': 'File:DFC 5343 Colorful baskets of garlic shallots and onions neatly arranged for sale at a local market - all priced at 20.jpg',
  'UBI KENTANG': 'File:Solanum tuberosum Red Scarlett20170523 7825.jpg',
  'CILI KERING': 'File:Dried chillies 2.jpg',
  'KACANG': 'File:Peanuts (Arachis hypogaea) - in shell, shell cracked open, shelled, peeled.jpg',
  'HASIL LAUT KERING': 'File:Ikan bilis tembaga.jpg',
  'BERAS': 'File:Uncooked ST25 rice on bamboo surface.jpg',
  'MINYAK DAN LEMAK': 'File:Butter and Oil - NCI Visuals Online.jpg',
  'GULA': 'File:Granulated White Sugar with Large Crystals, Bright Side Light.jpg',
  'TEPUNG': 'File:All-Purpose Flour (4107895947).jpg',
  'KICAP DAN SOS': 'File:Soy sauce (5846027636).jpg', // a shop shelf of many brands
  'REMPAH RATUS (BERBUNGKUS)': 'File:Resep Wedang Uwuh.jpg',
  'REMPAH RATUS (TIDAK BERBUNGKUS)': 'File:Gewuerze 004 2024 08 10.jpg',
  'SANTAN (KOTAK)': 'File:Cononut milk.JPG',
  'IKAN DALAM TIN': 'File:2006 sardines can open.jpg',
  'SAPUAN (SPREADS)': 'File:LingonberryJam.jpeg',
  'KRIMER DAN SUSU TEPUNG': 'File:Milk powder cropped.jpg',
  'MENTEGA': 'File:Butter block.JPG',
  'BIHUN': 'File:Rice vermicelli.jpg',
  'MI SEGERA': 'File:Instant noodle balls.jpg',
  'ESEN DAN RAGI': 'File:Homemade Vanilla Extract (4107750384).jpg',
  'BAHAN-BAHAN MINUMAN': 'File:Cottee směs.jpg', // coffee beans + tea leaves
  'TERSEDIA MINUM': 'File:Soft drinks 800x600.jpg',
  'SUSU BAYI': 'File:Infant formula.jpg',
  'MAKANAN BAYI': 'File:Puréed veggies.jpg',
  // Not "Diapers in the trash" (looked fine as a thumbnail; they are used ones)
  'LAMPIN PAKAI BUANG': 'File:Disposable Swim Diapers, Other Diapers at Kroger.JPG',
  'PENJAGAAN DIRI': 'File:A Brief Look At The History Of Toothbrushes And Toothpastes (50570386291).jpg',
  'PENJAGAAN RUMAH': 'File:Cleaning product refills in Kindly.jpg',
};

const text = (v) => (v || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function imageInfo(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 40) {
    const qs = new URLSearchParams({
      action: 'query',
      format: 'json',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: String(THUMB_WIDTH),
      titles: titles.slice(i, i + 40).join('|'),
    });
    const res = await fetch(`${API}?${qs}`, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Commons HTTP ${res.status}`);
    const j = await res.json();
    // Commons may normalise titles (e.g. "Cononut milk.JPG"); map back
    const norm = new Map((j.query?.normalized || []).map((n) => [n.to, n.from]));
    for (const p of Object.values(j.query?.pages || {})) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata || {};
      const license = text(m.LicenseShortName?.value);
      if (!/^(cc|public domain|pd)/i.test(license)) continue;
      out.set(norm.get(p.title) || p.title, {
        url: ii.thumburl || ii.url,
        author: text(m.Artist?.value).slice(0, 120) || 'Wikimedia Commons contributor',
        license,
        sourceUrl: ii.descriptionurl,
      });
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return out;
}

async function main() {
  console.log(`Category photos${DRY_RUN ? ' (DRY RUN)' : ''}\n`);
  const info = await imageInfo(Object.values(PHOTOS));
  await mongoose.connect(process.env.MONGO_URI);

  let cats = 0;
  let prods = 0;
  for (const [pcCategory, title] of Object.entries(PHOTOS)) {
    const i = info.get(title);
    if (!i) {
      console.log(`   ⚠️  no usable photo info for ${pcCategory} (${title})`);
      continue;
    }
    // "MINUMAN" exists in several groups; these keys are unique within the visible ones
    const cat = await Category.findOne({ pcCategory, pcGroup: { $nin: ['MAKANAN SIAP MASAK', 'BARANGAN KEDAI SERBANEKA'] } });
    if (!cat) {
      console.log(`   ⚠️  no category ${pcCategory}`);
      continue;
    }
    const credit = { author: i.author, license: i.license, sourceUrl: i.sourceUrl };
    const empty = { categoryId: cat._id, $or: [{ image: '' }, { image: null }, { image: { $exists: false } }] };
    const n = await Product.countDocuments(empty);
    console.log(`   ${cat.categoryName.padEnd(32)} ${i.license.padEnd(14)} ${n} items get it`);
    cats++;
    prods += n;
    if (!DRY_RUN) {
      await Category.updateOne({ _id: cat._id }, { $set: { image: i.url, imageCredit: credit } });
      await Product.updateMany(empty, { $set: { image: i.url, imageCredit: credit } });
    }
  }
  console.log(`\n${DRY_RUN ? 'Would set' : 'Set'} ${cats} category photos, ${prods} item photos.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
