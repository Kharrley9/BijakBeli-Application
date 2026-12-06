/**
 * setProductLabels.js
 * ─────────────────────────────────────────────────────────────────────────
 * Some items can only get a photo of their type: no free photo exists of most
 * Malaysian brands (Saji, Faiza, Adabi…), and items such as 1kg / 2kg / 5kg of one
 * oil look the same anyway. So that no two visible items show the same picture,
 * every item whose photo is shared with another visible item gets a label that
 * the app prints on the photo: the brand and what sets it apart (size, grade,
 * origin, cut), e.g. { title: 'SAJI', sub: '5kg' } or { title: 'GRED A' }.
 * Items with a photo of their own get no label (it is removed if one was set).
 *
 * Run after any photo change (setProductImages / setCategoryImages / the import).
 * Usage (from server/):
 *   node scripts/setProductLabels.js --dry-run
 *   node scripts/setProductLabels.js
 */
'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const mongoose = require('mongoose');
const Product = require('../models/Product');

const DRY_RUN = process.argv.includes('--dry-run');

// Brands named without "CAP"/"JENAMA" (longest first so "F&N SUN VALLEY" beats "F&N").
const BRANDS = [
  'HEAD & SHOULDERS', "LADY'S CHOICE", 'F&N SUN VALLEY', 'DUTCH LADY', 'DUTCHLADY', 'COCA COLA',
  'SEVEN UP', '100 PLUS', 'RED BULL', 'FRESH & WHITE', 'FARM FRESH', 'MR MUSCLE', 'STAR BRAND',
  'SERI AJI', 'COFFEE-MATE', 'AYAM BRAND', 'ORAL B', 'S-26 SMA', 'S-26', 'PEPSI', 'MIRINDA', "YEO'S",
  'MARIGOLD', 'DESA', 'LACTEL', 'LIVITA', 'DRINHO', 'NESCAFE', 'LIPTON', 'BOH', 'QUAKER', 'SUNQUICK',
  'MILO', 'INDOCAFE', 'COLGATE', 'DARLIE', 'NIVEA', 'REXONA', 'LIFEBUOY', 'DETTOL', 'REJOICE',
  'SUNSILK', 'LACTOGEN', 'DUMEX', 'ANMUM', 'ENFAGROW', 'NAN', 'FERNLEAF', 'BABAS', 'ADABI', 'MAGGI',
  'MAINLAND', 'DAISY', 'PLANTA', 'BUTTERCUP', 'HEINZ', 'CERELAC', 'MILNA', 'HARIMAU', 'DOWNY',
  'ATTACK', 'AJAX', 'CLOROX', 'AXION', 'BREEZE', 'DAIA', 'SUNLIGHT', 'PETPET', 'DRYPERS', 'HUGGIES',
  'ROYAL', 'EVERYDAY', 'NESTLE', 'F&N',
];
// Hand-set where the name doesn't say it plainly (itemCode → title)
const TITLE_OVERRIDE = {
  1822: 'VAGAS TOKOU',
  1825: 'SAZARICE ANGGUR',
  1826: 'SAZARICE RODA',
  1823: 'TKC TQR',
  1824: 'KELISA EMAS',
  // common words, so not in BRANDS ("TOP SIDE", "LIFE")
  2110: 'TOP',
  218: 'LIFE',
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BRAND_RE = BRANDS.map((b) => [b, new RegExp(`(^|[\\s(])${esc(b)}(?=$|[\\s)'’,-])`)]);

/** "1 KG" → "1kg", "+- 500g" kept, "2 liter" → "2L". */
function prettyUnit(unit) {
  if (!unit) return '';
  return unit
    .replace(/\bliter\b/gi, 'L')
    .replace(/(\d)\s*(KG|GM|G|ML|L)\b/gi, (_m, d, u) => `${d}${/^l$/i.test(u) ? 'L' : u.toLowerCase()}`)
    .replace(/(\d)\s+L\b/g, '$1L')
    .trim();
}

function brandOf(p) {
  if (TITLE_OVERRIDE[p.itemCode]) return TITLE_OVERRIDE[p.itemCode];
  const name = p.productName.replace(/[‘’`]/g, "'");
  const cap = name.match(/\bCAP\s+'?([A-Z0-9&'\- ]+?)'?(?=\s*[()]|\s+\d|\s+SST|$)/);
  if (cap) return cap[1].replace(/\s+(TWR|SUPER 5 SPECIAL)$/, (m) => m).trim();
  const jenama = name.match(/\bJENAMA\s+([A-Z0-9&'\- ]+?)(?=\s*\(|$)/);
  if (jenama && !/PELBAGAI/.test(jenama[1])) return jenama[1].trim();
  for (const [b, re] of BRAND_RE) if (re.test(name)) return b;
  return null;
}

/** PriceCatcher phrasing made short enough for a label. */
function normalise(name) {
  return name
    .replace(/\(?\s*BERAT ANTARA (\d+) EKOR HINGGA (\d+) EKOR SEKILOGRAM\s*\)?/g, ' $1–$2 EKOR/KG ')
    .replace(/\(?\s*ANTARA (\d+) HINGGA (\d+) EKOR SEKILOGRAM\s*\)?/g, ' $1–$2 EKOR/KG ')
    .replace(/\(?\s*([≥≤])\s*(\d+) EKOR SEKILOGRAM\s*\)?/g, ' $1$2 EKOR/KG ')
    .replace(/\(KECUALI BATANG PINANG - TENDERLOIN\)/g, ' ')
    .replace(/TIDAK TERMASUK PAHA - /g, '')
    .replace(/ - KOTAK/g, ' KOTAK')
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s*\*\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const tokens = (s) =>
  normalise(s)
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** The words of this name that not every name in the group shares. */
function distinctWords(p, group, brand) {
  const sets = group.map((g) => new Set(tokens(g.productName)));
  const common = new Set([...sets[0]].filter((t) => sets.every((s) => s.has(t))));
  const brandWords = new Set(brand ? tokens(brand) : []);
  const all = tokens(p.productName);
  const words = [];
  all.forEach((t, i) => {
    if (common.has(t) || brandWords.has(t) || /^(CAP|JENAMA|PELBAGAI|DAN|&|\/|-)$/.test(t)) return;
    // a lone grade letter needs its word: "A" -> "GRED A"
    if (t.length <= 2 && /^[A-Z]$/.test(t) && i > 0 && !words.includes(all[i - 1])) words.push(all[i - 1]);
    words.push(t);
  });
  return words.join(' ').replace(/^[&/\-–\s]+|[&/\-–\s]+$/g, '').trim();
}

const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);

/** Brand + size; the item's own words only when brand + size don't tell it apart. */
function labelFor(p, group, groupBrands) {
  const brand = brandOf(p);
  const unit = prettyUnit(p.unit);
  const sameUnit = group.every((g) => prettyUnit(g.unit) === unit);
  const diff = distinctWords(p, group, brand);
  if (brand) {
    const twin = group.some((g) => g !== p && groupBrands.get(g) === brand && prettyUnit(g.unit) === unit);
    return { title: clip(brand, 22), sub: clip(twin && diff ? `${diff} · ${unit}` : unit, 30) || undefined };
  }
  let title = diff || p.productName.split(' ').slice(0, 3).join(' ');
  // one bare word reads better with the item's type: "TANAH" -> "KACANG TANAH"
  const first = tokens(p.productName)[0];
  if (!/\s/.test(title) && first && first !== title) title = `${first} ${title}`;
  // "41–60 ekor/kg" reads better on its own line
  let sub = sameUnit ? '' : unit;
  const range = title.match(/\s*([≥≤]?\d+(?:–\d+)?)(?: EKOR\/KG)?$/);
  if (range && normalise(p.productName).includes('EKOR/KG')) {
    title = title.slice(0, range.index).trim() || title;
    sub = [`${range[1]} EKOR/KG`, sub].filter(Boolean).join(' · ');
  }
  return { title: clip(title, 24), sub: clip(sub, 30) || undefined };
}

async function main() {
  console.log(`Photo labels${DRY_RUN ? ' (DRY RUN)' : ''}\n`);
  await mongoose.connect(process.env.MONGO_URI);
  const products = await Product.find({ status: 'active' }).select('productName unit image itemCode imageLabel labelByAdmin').lean();

  const byImage = new Map();
  for (const p of products) {
    const k = p.image || '';
    if (!byImage.has(k)) byImage.set(k, []);
    byImage.get(k).push(p);
  }

  const ops = [];
  let labelled = 0;
  const clashes = [];
  for (const [, group] of byImage) {
    if (group.length < 2) {
      for (const p of group) {
        if (p.imageLabel?.title && !p.labelByAdmin) ops.push({ updateOne: { filter: { _id: p._id }, update: { $unset: { imageLabel: '' } } } });
      }
      continue;
    }
    const seen = new Map();
    const groupBrands = new Map(group.map((g) => [g, brandOf(g)]));
    for (const p of group) {
      const label = labelFor(p, group, groupBrands);
      const key = `${label.title}|${label.sub || ''}`;
      if (seen.has(key)) clashes.push(`${p.productName}  ==  ${seen.get(key)}`);
      seen.set(key, p.productName);
      labelled++;
      if (DRY_RUN) console.log(`   ${String(p.itemCode).padStart(5)} ${label.title}${label.sub ? `  ·  ${label.sub}` : ''}   ← ${p.productName} (${p.unit})`);
      // a label an admin typed in by hand stays
      if (!p.labelByAdmin) ops.push({ updateOne: { filter: { _id: p._id }, update: { $set: { imageLabel: label } } } });
    }
  }
  console.log(`\n🏷️  ${labelled} of ${products.length} visible items share a photo and get a label`);
  if (clashes.length) console.log(`⚠️  same label twice in one photo group:\n   ${clashes.join('\n   ')}`);

  if (!DRY_RUN && ops.length) {
    await Product.bulkWrite(ops, { ordered: false });
    console.log('🎉 Saved.');
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
