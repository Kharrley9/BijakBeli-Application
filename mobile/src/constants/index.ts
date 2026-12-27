import { Platform } from 'react-native';

// ======================================================
// Dev server address.
//  - Android emulator  -> 10.0.2.2 (host loopback alias)
//  - Physical device   -> your PC's Wi-Fi IP (ipconfig), same Wi-Fi network — set below
//  - iOS simulator     -> localhost works
// In development the API address now follows Metro's (devServerHost below); LOCAL_IP is only
// the fallback when that is unknown.
// ======================================================
const LOCAL_IP = '192.168.0.54';

// The API hosted on Vercel (server/vercel.json). If Vercel gave the project another URL,
// set EXPO_PUBLIC_API_URL in mobile/.env instead of editing this.
const CLOUD_API_URL = 'https://bijakbeli-api.vercel.app/api';

/**
 * In development, the PC the phone loaded the app from (Metro's address), so the
 * API follows the PC's current IP instead of a hard-coded one that breaks when the
 * Wi-Fi or hotspot changes. Null when unknown (e.g. on web).
 */
function devServerHost(): string | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const getDevServer = require('react-native/Libraries/Core/Devtools/getDevServer').default;
    const { url, bundleLoadedFromServer } = getDevServer();
    if (!bundleLoadedFromServer) return null;
    const host = String(url).replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
    return host && host !== 'localhost' && host !== '127.0.0.1' ? host : null;
  } catch {
    return null;
  }
}

const getApiUrl = () => {
  // mobile/.env: EXPO_PUBLIC_API_URL=https://…/api — wins in dev and release builds
  // (Expo bakes EXPO_PUBLIC_* values in when the bundle is built).
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  if (__DEV__) {
    // Same PC as Metro, port 5000 (works on Wi-Fi, hotspot and the emulator's 10.0.2.2)
    const host = devServerHost();
    if (host) return `http://${host}:5000/api`;
    if (Platform.OS === 'android') return `http://${LOCAL_IP}:5000/api`;
    return `http://localhost:5000/api`;
  }
  return CLOUD_API_URL;
};

export const API_URL = getApiUrl();

export const SORT_OPTIONS = [
  { value: 'price_asc', label: 'Lowest Price' },
  { value: 'nearest', label: 'Nearest' },
  { value: '-createdAt', label: 'Newest' },
] as const;

export const POPULAR_SEARCHES = [
  'Ayam', 'Beras', 'Minyak', 'Telur', 'Gula', 'Susu', 'Sardin', 'Sabun', 'Udang', 'Cili',
];

export const ONBOARDING_SLIDES = [
  {
    title: 'Compare Prices',
    body: 'See KPDN prices for fresh food, groceries, drinks, baby and household items across major supermarkets.',
    icon: 'pricetags-outline',
  },
  {
    title: 'Find Nearby Stores',
    body: 'Sort by distance and drive time — buy where it actually costs you less to shop.',
    icon: 'navigate-outline',
  },
  {
    title: 'Shop Smart',
    body: 'Add items to your cart and see which store gives the lowest total, from AEON BiG, Lotus\'s, MYDIN and more.',
    icon: 'pricetag-outline',
  },
];

/**
 * Google sign-in: the OAuth client ID of type "Web application" from Google Cloud
 * Console (not a secret). Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in mobile/.env; the
 * server checks tokens against the same ID (GOOGLE_WEB_CLIENT_ID).
 */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
