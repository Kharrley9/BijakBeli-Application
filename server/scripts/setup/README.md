# One-off setup scripts

These scripts built the catalogue once. The daily price refresh does **not** use
them, and the live database (Atlas) already has their result. Only run them to
rebuild an **empty** database, in this order:

```bash
cd server
node scripts/setup/seedPriceCatcher.js      # PriceCatcher items and categories
node scripts/setup/migrateFreshOnly.js      # fresh-produce categories (v4 layout)
node scripts/setup/addAllCategories.js      # every other PriceCatcher group (v5)
npm run import:prices                       # real stores and prices
```

`migrateFreshOnly.js` and the old seed refuse to run once real PriceCatcher
stores exist, because they would overwrite real prices (`--force` overrides; do
not use it on the live database). Each script backs up to `server/backups/`
before writing.
