/**
 * Lazy backend surface: Firebase Auth + Firestore modules are only loaded when this module is
 * dynamically imported, keeping the first paint's JavaScript small.
 */
export { onAuthStateChanged, signOut } from 'firebase/auth';
export { auth } from './firebase';
export {
  clearStoredReaderKey,
  consumeGoogleRedirectResult,
  createReaderAccount,
  generateReaderKey,
  loadStoredReaderKey,
  normalizeReaderKey,
  signInWithGoogleAccount,
  signInWithReaderKey,
  storeReaderKey,
} from './keyIdentity';
export { createMyInbox, getDefaultInboxId, subscribePublicInbox } from './inboxes';
