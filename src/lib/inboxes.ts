import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_RECIPIENT_NAME,
  sanitizeAnonymityMode,
  sanitizeRecipientName,
  sanitizeTimerMode,
  type AnonymityMode,
  type TimerMode,
} from './notes';
import {
  isValidInboxId,
  readCachedDefaultInboxId,
  writeCachedDefaultInboxId,
  writeCachedPublicInbox,
} from './inboxCache';
import { parsePrompts, serializePrompts, type PromptDef } from './prompts';
import { DEFAULT_UNLOCK_MS } from './sealTime';
import { DEFAULT_THEME_ID, sanitizeThemeId, type ThemeId } from './themes';

export const INBOXES_COLLECTION = 'inboxes';
export const SITE_CONFIG_COLLECTION = 'siteConfig';
export const SITE_DEFAULT_DOC = 'default';

export { isValidInboxId } from './inboxCache';

/** Re-exported from notes.ts so inbox and note code share one definition. */
export {
  ANONYMITY_MODE_OPTIONS,
  TIMER_MODE_OPTIONS,
  anonymityModeMeta,
  sanitizeAnonymityMode,
  sanitizeTimerMode,
  type AnonymityMode,
  type AnonymityModeOption,
  type TimerMode,
  type TimerModeOption,
} from './notes';

export interface InboxConfig {
  ownerUid: string;
  displayName: string;
  themeId: ThemeId;
  unlockAtMs: number;
  anonymityMode: AnonymityMode;
  /** How notes unseal: at unlockAtMs, a writer-picked later time, or instantly (no countdown). */
  timerMode: TimerMode;
  /** Reader-defined questions/polls writers answer alongside their note. */
  prompts: PromptDef[];
  /** When true, the link stays live but stops accepting new notes. */
  paused: boolean;
}

export interface InboxSettingsInput {
  displayName: string;
  themeId: ThemeId;
  unlockAtMs: number;
  anonymityMode: AnonymityMode;
  timerMode: TimerMode;
}

function timestampToMs(val: unknown): number | null {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof val.toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof val.toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof val === 'number') return val;
  return null;
}

function mapInboxDoc(inboxId: string, data: Record<string, unknown>): InboxConfig {
  return {
    ownerUid: String(data.ownerUid ?? inboxId),
    displayName: sanitizeRecipientName(String(data.displayName ?? DEFAULT_RECIPIENT_NAME)),
    themeId: sanitizeThemeId(data.themeId),
    unlockAtMs: timestampToMs(data.unlockAt) ?? DEFAULT_UNLOCK_MS,
    anonymityMode: sanitizeAnonymityMode(data.anonymityMode),
    timerMode: sanitizeTimerMode(data.timerMode),
    prompts: parsePrompts(data.prompts),
    paused: Boolean(data.paused),
  };
}

export async function getPublicInbox(inboxId: string): Promise<InboxConfig | null> {
  if (!isValidInboxId(inboxId)) return null;
  const path = `${INBOXES_COLLECTION}/${inboxId}`;
  try {
    const snap = await getDoc(doc(db, INBOXES_COLLECTION, inboxId));
    if (!snap.exists()) return null;
    return mapInboxDoc(inboxId, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicInbox(
  inboxId: string,
  onInbox: (inbox: InboxConfig | null) => void
): () => void {
  if (!isValidInboxId(inboxId)) {
    onInbox(null);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, INBOXES_COLLECTION, inboxId),
    (snap) => {
      if (!snap.exists()) {
        writeCachedPublicInbox(inboxId, null);
        onInbox(null);
        return;
      }
      const inbox = mapInboxDoc(inboxId, snap.data() as Record<string, unknown>);
      writeCachedPublicInbox(inboxId, inbox);
      onInbox(inbox);
    },
    () => onInbox(null)
  );
}

/** The inbox that answers the bare site URL (no ?box= param). Null when nobody claimed it. */
export async function getDefaultInboxId(): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, SITE_CONFIG_COLLECTION, SITE_DEFAULT_DOC));
    if (!snap.exists()) {
      writeCachedDefaultInboxId(null);
      return null;
    }
    const value = String((snap.data() as Record<string, unknown>).inboxId ?? '');
    const id = isValidInboxId(value) ? value : null;
    writeCachedDefaultInboxId(id);
    return id;
  } catch {
    return readCachedDefaultInboxId();
  }
}

/** Points the bare site URL at the signed-in reader's inbox. First claim wins and sticks. */
export async function claimDefaultInbox(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with your key first.');
  const path = `${SITE_CONFIG_COLLECTION}/${SITE_DEFAULT_DOC}`;
  try {
    const ref = doc(db, SITE_CONFIG_COLLECTION, SITE_DEFAULT_DOC);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const owner = String((existing.data() as Record<string, unknown>).inboxId ?? '');
      if (owner !== user.uid) {
        throw new Error('Another reader already claimed the bare site URL. Share your ?box= link instead.');
      }
      return;
    }
    await setDoc(ref, {
      inboxId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    writeCachedDefaultInboxId(user.uid);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Another reader')) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createMyInbox(
  settings: InboxSettingsInput,
  uidOverride?: string
): Promise<InboxConfig> {
  const ownerUid = uidOverride ?? auth.currentUser?.uid;
  if (!ownerUid) {
    throw new Error('Your reader key is missing. Create or restore an inbox first.');
  }
  const path = `${INBOXES_COLLECTION}/${ownerUid}`;
  const existing = await getPublicInbox(ownerUid);
  if (existing) return existing;

  const clean: InboxSettingsInput = {
    displayName: sanitizeRecipientName(settings.displayName),
    themeId: sanitizeThemeId(settings.themeId),
    unlockAtMs: settings.unlockAtMs,
    anonymityMode: sanitizeAnonymityMode(settings.anonymityMode),
    // This build is instant-only: every inbox ignores timer settings.
    timerMode: 'instant',
  };

  // The inbox document still needs a valid future `unlockAt` (existing rules check it).
  // Instant mode ignores that timer for notes, so fall back to a safe future value.
  const futureFallback =
    DEFAULT_UNLOCK_MS > Date.now() + 60_000 ? DEFAULT_UNLOCK_MS : Date.now() + 24 * 60 * 60 * 1000;
  if (clean.timerMode === 'instant' && clean.unlockAtMs <= Date.now() + 30_000) {
    clean.unlockAtMs = futureFallback;
  }

  const payload: Record<string, unknown> = {
    ownerUid,
    displayName: clean.displayName,
    themeId: clean.themeId,
    unlockAt: new Date(clean.unlockAtMs),
    anonymityMode: clean.anonymityMode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  payload.timerMode = 'instant';

  try {
    await setDoc(doc(db, INBOXES_COLLECTION, ownerUid), payload);
    return {
      ownerUid,
      displayName: clean.displayName,
      themeId: clean.themeId,
      unlockAtMs: clean.unlockAtMs,
      anonymityMode: clean.anonymityMode,
      timerMode: clean.timerMode,
      prompts: [],
      paused: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMyInbox(updates: {
  displayName?: string;
  themeId?: ThemeId;
  unlockAtMs?: number;
  anonymityMode?: AnonymityMode;
  timerMode?: TimerMode;
  prompts?: PromptDef[];
  paused?: boolean;
}): Promise<InboxConfig> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with your reader key to update this link.');
  }
  const path = `${INBOXES_COLLECTION}/${user.uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.displayName !== undefined) {
    payload.displayName = sanitizeRecipientName(updates.displayName);
  }
  if (updates.themeId !== undefined) {
    payload.themeId = sanitizeThemeId(updates.themeId);
  }
  if (updates.unlockAtMs !== undefined) {
    payload.unlockAt = new Date(updates.unlockAtMs);
  }
  if (updates.anonymityMode !== undefined) {
    payload.anonymityMode = sanitizeAnonymityMode(updates.anonymityMode);
  }
  // Keep every inbox on the instant rule, including inboxes created by earlier versions.
  payload.timerMode = 'instant';
  if (updates.prompts !== undefined) {
    payload.prompts = serializePrompts(updates.prompts);
  }
  if (updates.paused !== undefined) {
    payload.paused = Boolean(updates.paused);
  }

  try {
    await updateDoc(doc(db, INBOXES_COLLECTION, user.uid), payload);
    const refreshed = await getPublicInbox(user.uid);
    return (
      refreshed ?? {
        ownerUid: user.uid,
        displayName: sanitizeRecipientName(updates.displayName),
        themeId: sanitizeThemeId(updates.themeId),
        unlockAtMs: updates.unlockAtMs ?? DEFAULT_UNLOCK_MS,
        anonymityMode: sanitizeAnonymityMode(updates.anonymityMode),
        timerMode: 'instant',
        prompts: updates.prompts ?? [],
        paused: Boolean(updates.paused),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
