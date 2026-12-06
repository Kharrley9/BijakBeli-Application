# BijakBeli - Smart Shopping Budget Comparison

> 🛒 An Android app that compares grocery prices at supermarkets near you, adds the
> cost of getting there, and finds the cheapest store for your whole cart.

## Features

- **Price comparison**: real prices from PriceCatcher (KPDN, data.gov.my) at 11 chains
  (AEON BiG, Lotus's, MYDIN, Giant, Econsave, NSK, TF Value-Mart, Servay, Billion,
  The Store, Target Supermarket), every PriceCatcher group that supermarkets price
- **Travel cost**: distance, drive time and round-trip petrol (car or motorcycle) to each
  store; "best value" = item price + petrol
- **Cart compare**: add items to a cart, then rank the nearby stores by the whole cart's total
- **Search, categories and scan**: keyword search, category groups, photo scan (Google
  Gemini free tier) and barcode/QR
- **Nearby stores**: list and OpenStreetMap map within 5–50 km
- **Price trend and deals**: 30-day median trend, items below their usual price
- **JOM Kongsi**: users report shelf/promotion prices; others confirm or dispute them
- **Admin (in the app)**: product photos, labels, non-halal flag, show/hide
- **Bahasa Melayu / English**

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Mobile | React Native (Expo), TypeScript, React Navigation |
| Backend | Node.js, Express.js (routes → controllers → services → repositories → models) |
| Database | MongoDB (Atlas), Mongoose |
| Auth | JWT + bcrypt, roles `customer` / `admin` |
| Hosting | Render (API), GitHub Actions (daily price import) |
| Data | PriceCatcher open data, OpenStreetMap (Nominatim, tiles), Wikimedia Commons photos, Google Gemini |

## Project Structure

```
bijakbeli/
├── .github/workflows/     # daily PriceCatcher import (GitHub Actions)
├── render.yaml            # Render deployment of the API
├── mobile/                # React Native (Expo) app
│   ├── App.tsx, index.ts
│   ├── assets/            # icons, logo, splash
│   └── src/
│       ├── screens/       # one file per screen (Home, Search, Cart, Admin…)
│       ├── components/    # reusable UI (ProductRow, StoreCard, RadiusChips…)
│       ├── navigation/    # tabs + stack (AppNavigator)
│       ├── context/       # auth, cart, location, language, UI flags
│       ├── services/      # API client (api.ts) and calls (dataService.ts)
│       ├── i18n/          # Malay / English text
│       ├── hooks/ utils/ constants/ theme/ types/
└── server/                # Express API
    ├── app.js             # entry point
    ├── config/            # env + database connection
    ├── routes/            # URL → controller
    ├── controllers/       # request / response
    ├── services/          # business logic (comparison, basket, scan, import scheduler)
    ├── repositories/      # database queries
    ├── models/            # Mongoose schemas
    ├── middleware/ validators/ utils/
    └── scripts/           # import and maintenance scripts (see below)
        ├── data/          # geocode + photo caches (committed, so re-runs need no lookups)
        └── setup/         # one-off scripts that built the catalogue (empty DB only)
```

Local-only folders (git-ignored): `server/backups/` (database backups made before each
import), `server/cache/` (photo cache, import status), `server/logs/`.

## Getting Started

### Prerequisites
- Node.js >= 20
- MongoDB (Atlas or local)

### Server

```bash
cd server
npm install
cp .env.example .env      # then fill in MONGO_URI, JWT_SECRET, ...
npm run dev               # http://localhost:5000
```

### Mobile

```bash
cd mobile
npm install
npx expo run:android      # custom dev build (see mobile/AGENTS.md)
```

`EXPO_PUBLIC_API_URL` points the app at another API (release builds use the Render URL).

## Scripts (run from `server/`)

| Command | What it does |
|---------|--------------|
| `npm run import:prices` (`:dry` to preview) | Import the latest PriceCatcher stores and prices; runs daily on GitHub Actions |
| `npm run photos:stores` | Give new stores a Wikimedia Commons photo |
| `node scripts/setProductImages.js` | Set product photos (keeps admin-uploaded photos) |
| `node scripts/setProductLabels.js` | Print name/size labels on shared photos |
| `node scripts/setCategoryImages.js` | Set category photos |
| `node scripts/createAdmin.js <email> <password>` | Create or reset the admin account |

Rebuilding an empty database: see `server/scripts/setup/README.md`. Never run the setup
scripts on the live database.

## Data attribution

Prices: PriceCatcher, KPDN, published on data.gov.my under CC BY 4.0.
Map data © OpenStreetMap contributors.
Photos: Wikimedia Commons contributors (author and licence shown in the app).

## License

MIT
