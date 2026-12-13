import { Platform } from 'react-native';
import { GOOGLE_WEB_CLIENT_ID } from '../constants';
import { tNow } from '../i18n';

/**
 * Google sign-in on the phone (@react-native-google-signin/google-signin).
 * Returns an ID token for our server to check, or null if the user closed the
 * Google sheet. The native module is loaded only here, so an app build without
 * it (older APK) still starts and just shows a message on this button.
 */
let configured = false;

function loadModule() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-google-signin/google-signin');
    if (!mod?.GoogleSignin?.signIn) throw new Error('missing');
    return mod;
  } catch {
    throw new Error(tNow('Install the latest BijakBeli APK to sign in with Google.'));
  }
}

export async function googleIdToken(): Promise<string | null> {
  if (Platform.OS === 'web') throw new Error(tNow('Google sign-in works in the phone app.'));
  if (!GOOGLE_WEB_CLIENT_ID) throw new Error(tNow('Google sign-in is not set up yet.'));
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = loadModule();
  if (!configured) {
    // webClientId: the ID tokens are issued for our server's Web client
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });
    configured = true;
  }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null; // closed by the user
    const token = res.data?.idToken;
    if (!token) throw new Error(tNow('Google sign-in failed'));
    return token;
  } catch (e: any) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error(tNow('Google Play services is needed to sign in with Google.'));
    }
    // DEVELOPER_ERROR (code 10): the Android OAuth client's package name or SHA-1 does not match this build
    throw new Error(e?.message && !/^\d+$/.test(String(e.code ?? '')) ? e.message : tNow('Google sign-in failed'));
  }
}

/** Forget the Google account on this phone, so the next sign-in can pick another. */
export function googleSignOut() {
  if (Platform.OS === 'web') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GoogleSignin } = require('@react-native-google-signin/google-signin');
    GoogleSignin?.signOut?.().catch(() => {});
  } catch {
    // module not in this build: nothing to sign out of
  }
}
