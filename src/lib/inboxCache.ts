import type { InboxConfig } from './inboxes';

/**
 * Tiny localStorage cache for public inbox metadata (name, theme, prompts) and the bare-URL
 * inbox id. Kept free of Firebase imports so the first paint can read it without pulling the
 * SDK into the main bundle. This only ever holds public data.
 */

const DEFAULT_INBOX_CACHE_KEY = 'secretknock.defaultInboxId.v1';
const PUBLIC_INBOX_CACHE_PREFIX = 'secretknock.publicInbox.v1.';
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function isValidInboxId(id: string | null | undefined): id is string {
  if (!id) return false;
  return id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function getCacheStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readCachedDefaultInboxId(): string | null {
  const storage = getCacheStorage();
  if (!storage) return null;
  try {
    const value = storage.getItem(DEFAULT_INBOX_CACHE_KEY);
    return isValidInboxId(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeCachedDefaultInboxId(id: string | null): void {
  const storage = getCacheStorage();
  if (!storage) return;
  try {
    if (id && isValidInboxId(id)) storage.setItem(DEFAULT_INBOX_CACHE_KEY, id);
    else storage.removeItem(DEFAULT_INBOX_CACHE_KEY);
  } catch {
    // Private mode or full quota: the network path still works.
  }
}

export function readCachedPublicInbox(inboxId: string): InboxConfig | null {
  if (!isValidInboxId(inboxId)) return null;
  const storage = getCacheStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(PUBLIC_INBOX_CACHE_PREFIX + inboxId);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (
      !data ||
      typeof data !== 'object' ||
      typeof data.ownerUid !== 'string' ||
      typeof data.displayName !== 'string' ||
      typeof data.themeId !== 'string' ||
      typeof data.unlockAtMs !== 'number' ||
      typeof data.anonymityMode !== 'string' ||
      typeof data.timerMode !== 'string' ||
      !Array.isArray(data.prompts)
    ) {
      return null;
    }
    return { ...data, paused: Boolean(data.paused) } as unknown as InboxConfig;
  } catch {
    return null;
  }
}

export function writeCachedPublicInbox(inboxId: string, inbox: InboxConfig | null): void {
  const storage = getCacheStorage();
  if (!storage) return;
  try {
    if (inbox) storage.setItem(PUBLIC_INBOX_CACHE_PREFIX + inboxId, JSON.stringify(inbox));
    else storage.removeItem(PUBLIC_INBOX_CACHE_PREFIX + inboxId);
  } catch {
    // Ignore storage failures; caching is an optimisation only.
  }
}
