import { initializeApp, getApp, getApps } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// App Check: when a reCAPTCHA v3 site key is provided at build time, attach tokens to Auth and
// Firestore requests. Register the web app under App Check in the Firebase console, then build
// with VITE_FIREBASE_APPCHECK_SITE_KEY=<site key>. Without the key the site still works, so
// enforcement should only be switched on after a verified deploy that includes the key.
const appCheckSiteKey = String(import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY ?? '').trim();
if (
  appCheckSiteKey &&
  !String(import.meta.env.VITE_DEMO_FIRESTORE_HOST ?? '').trim() &&
  !String(import.meta.env.VITE_DEMO_AUTH_URL ?? '').trim() &&
  !(import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === '1')
) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    console.warn('App Check could not start:', error);
  }
}

// Optional public demo backend: build with VITE_DEMO_FIRESTORE_HOST and VITE_DEMO_AUTH_URL
// pointing at an emulator suite exposed through a tunnel. A normal build ignores these.
const demoFirestoreHost = String(import.meta.env.VITE_DEMO_FIRESTORE_HOST ?? '').trim();
const demoAuthUrl = String(import.meta.env.VITE_DEMO_AUTH_URL ?? '').trim();
const demoDbId = String(import.meta.env.VITE_DEMO_FIRESTORE_DB ?? '(default)').trim();

export const db = demoFirestoreHost
  ? initializeFirestore(
      app,
      {
        host: demoFirestoreHost,
        ssl: true,
        experimentalForceLongPolling: true,
      },
      demoDbId && demoDbId !== '(default)' ? demoDbId : undefined
    )
  : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

if (demoAuthUrl) {
  connectAuthEmulator(auth, demoAuthUrl, { disableWarnings: true });
}

// Local development against the Firebase Emulator Suite (never bundled into a normal build):
// VITE_USE_EMULATOR=1 npm run dev  →  real firestore.rules, throwaway data.
if (!demoFirestoreHost && import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === '1') {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/** True when a Firestore call was rejected by the server (as opposed to a network error). */
export function isPermissionDenied(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  return (
    code === 'permission-denied' ||
    /permission-denied|permission_denied|missing or insufficient permissions|false for '/i.test(message)
  );
}

