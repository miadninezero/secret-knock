import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from 'firebase/auth';
import { auth } from './firebase';
import { sha256Hex } from './sha256';

/**
 * Guest reader identity = a 25-character key (125 bits of entropy, Crockford base32).
 *
 * - Generated in the browser, cached in localStorage so the reader never retypes it.
 * - The key is the guest's credential: it deterministically derives a hidden Firebase Auth
 *   account (synthetic address = hash of key, password = key). Pasting the key in another
 *   browser or phone signs in to that same account, so the inbox, its settings and every
 *   sealed note come back. There is no email, no password field, nothing is ever sent.
 * - Only a SHA-256 of the key reaches Firebase, never the key itself.
 *
 * Readers who prefer a real account can sign in with Google instead (see below); their
 * inbox then follows their Google UID and no key is needed.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U
export const READER_KEY_LENGTH = 25;
export const READER_KEY_GROUP = 5;
export const READER_KEY_STORAGE = 'sealednotes.reader.key.v1';
export const READER_KEY_EMAIL_DOMAIN = 'key.sealednotes.app';

export function generateReaderKey(): string {
  const bytes = new Uint8Array(READER_KEY_LENGTH);
  crypto.getRandomValues(bytes);
  let key = '';
  for (let i = 0; i < READER_KEY_LENGTH; i++) {
    // 32-letter alphabet → 5 bits per byte, no modulo bias.
    key += ALPHABET[bytes[i] & 31];
  }
  return key;
}

/** Accepts typed/pasted keys with dashes, spaces or lowercase; rejects anything else. */
export function normalizeReaderKey(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (cleaned.length !== READER_KEY_LENGTH) return null;
  for (const ch of cleaned) {
    if (!ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

export function formatReaderKey(key: string): string {
  const groups: string[] = [];
  for (let i = 0; i < key.length; i += READER_KEY_GROUP) {
    groups.push(key.slice(i, i + READER_KEY_GROUP));
  }
  return groups.join('-');
}

export function readerKeyToEmail(key: string): string {
  const digest = sha256Hex(`sealed-notes|reader-key|v1|${key}`);
  return `k${digest.slice(0, 32)}@${READER_KEY_EMAIL_DOMAIN}`;
}

export function loadStoredReaderKey(): string | null {
  try {
    const stored = window.localStorage.getItem(READER_KEY_STORAGE);
    return stored ? normalizeReaderKey(stored) : null;
  } catch {
    return null;
  }
}

export function storeReaderKey(key: string): void {
  try {
    window.localStorage.setItem(READER_KEY_STORAGE, key);
  } catch {
    // Private mode / quota: the key still works for this tab, it just isn't cached.
  }
}

export function clearStoredReaderKey(): void {
  try {
    window.localStorage.removeItem(READER_KEY_STORAGE);
  } catch {
    // Ignore
  }
}

/**
 * Google sign-in: the reader's inbox is owned by their Google UID, no key involved.
 * Uses a popup, and falls back to a full-page redirect when the browser blocks popups
 * (common on mobile). Returns null when the redirect was started — the page is leaving
 * and `consumeGoogleRedirectResult()` picks it up on the way back.
 */
export async function signInWithGoogleAccount(): Promise<UserCredential | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    return await signInWithPopup(auth, provider);
  } catch (error) {
    const code = authCode(error);
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try {
        await signInWithRedirect(auth, provider);
        return null;
      } catch (redirectError) {
        throw new Error(describeGoogleAuthError(redirectError));
      }
    }
    throw new Error(describeGoogleAuthError(error));
  }
}

/** Completes a Google sign-in that came back from the redirect fallback. */
export async function consumeGoogleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch (error) {
    throw new Error(describeGoogleAuthError(error));
  }
}

function describeGoogleAuthError(error: unknown): string {
  const code = authCode(error);
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'Google sign-in is not switched on for this Firebase project yet. In the Firebase console open Authentication → Sign-in method → enable Google, then try again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while talking to Google. Check your connection and try again.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Google sign-in failed. Please try again.';
}

/** Creates the key-derived account. Throws a human-readable Error on failure. */
export async function createReaderAccount(key: string): Promise<UserCredential> {
  try {
    return await createUserWithEmailAndPassword(auth, readerKeyToEmail(key), key);
  } catch (error) {
    throw new Error(describeKeyAuthError(error, 'create'));
  }
}

/** Signs in to the account a key belongs to. Never creates an account. */
export async function signInWithReaderKey(key: string): Promise<UserCredential> {
  try {
    return await signInWithEmailAndPassword(auth, readerKeyToEmail(key), key);
  } catch (error) {
    throw new Error(describeKeyAuthError(error, 'signin'));
  }
}

function authCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

export function describeKeyAuthError(error: unknown, mode: 'create' | 'signin'): string {
  const code = authCode(error);
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'Key access is not switched on for this Firebase project yet. In the Firebase console open Authentication → Sign-in method → enable Email/Password, then try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return mode === 'create'
      ? 'That key is already registered. Use “Restore with key” instead.'
      : 'This key is already registered.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return mode === 'signin'
      ? 'No inbox exists for that key. Check for typos — a key is 25 letters/digits, e.g. K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA.'
      : 'This key could not be registered. Generate a new key and try again.';
  }
  if (code === 'auth/weak-password') {
    return 'The key was rejected as too weak. Generate a new key.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while checking your key. Check your connection and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Wait a minute and try again.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong while checking your key.';
}
