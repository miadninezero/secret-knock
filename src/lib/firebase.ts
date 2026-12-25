import { initializeApp, getApp, getApps } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
