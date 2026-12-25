import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  consumeGoogleRedirectResult,
  createReaderAccount,
  generateReaderKey,
  loadStoredReaderKey,
  normalizeReaderKey,
  signInWithGoogleAccount,
  signInWithReaderKey,
  storeReaderKey,
  clearStoredReaderKey,
} from './lib/keyIdentity';
import {
  createMyInbox,
  getDefaultInboxId,
  isValidInboxId,
  subscribePublicInbox,
  type InboxConfig,
  type InboxSettingsInput,
} from './lib/inboxes';
import { MAX_RECIPIENT_NAME, type CapsuleNote } from './lib/notes';
import type { PromptAnswer } from './lib/prompts';
import { DEFAULT_THEME_ID, type ThemeId } from './lib/themes';
import { AvatarMarquee } from './components/AvatarMarquee';
import { HowItWorks } from './components/HowItWorks';
import { NoteComposer, type EditingNoteState } from './components/NoteComposer';
import { Dashboard } from './components/DashboardSimple';

function readInitialBoxParam(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const box = params.get('box');
    return isValidInboxId(box) ? box : null;
  } catch {
    return null;
  }
}

function readInitialForParam(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const name = params.get('for');
    if (!name) return null;
    // Never fall back to a placeholder person's name: an empty result means "not known yet".
    const cleaned = name
      .replace(/[^a-zA-Z0-9\s\-'.]/g, '')
      .trim()
      .slice(0, MAX_RECIPIENT_NAME);
    return cleaned || null;
  } catch {
    return null;
  }
}

/** Tiny pixel envelope used as the wordmark mark. */
function PixelLogo({ className = '' }: { className?: string }) {
  const rows = ['111111', '110011', '101101', '100001', '111111'];
  return (
    <svg
      viewBox="0 0 6 5"
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rows.flatMap((row, y) =>
        row.split('').map((cell, x) =>
          cell === '1' ? (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
          ) : null
        )
      )}
    </svg>
  );
}

/** Live subscription to a public inbox document (theme, name, questions). */
function usePublicInbox(id: string | null): { inbox: InboxConfig | null; loaded: boolean } {
  const [state, setState] = useState<{
    id: string | null;
    inbox: InboxConfig | null;
    loaded: boolean;
  }>({
    id,
    inbox: null,
    loaded: id === null,
  });

  useEffect(() => {
    if (!id) {
      setState({ id, inbox: null, loaded: true });
      return;
    }
    setState({ id, inbox: null, loaded: false });
    return subscribePublicInbox(id, (inbox) => setState({ id, inbox, loaded: true }));
  }, [id]);

  // The id can change (default inbox resolved, or the reader signs in) one render before the
  // effect above runs. Treat that render as loading so stale state never flashes.
  if (state.id !== id) return { inbox: null, loaded: id === null };
  return { inbox: state.inbox, loaded: state.loaded };
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [readerKey, setReaderKey] = useState<string | null>(() => loadStoredReaderKey());
  const [restoringKey, setRestoringKey] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);
  const [editing, setEditing] = useState<EditingNoteState | null>(null);
  const [scrolled, setScrolled] = useState<boolean>(false);

  const [urlBoxId] = useState<string | null>(() => readInitialBoxParam());
  const [defaultInboxId, setDefaultInboxId] = useState<string | null>(null);
  const [defaultInboxIdLoaded, setDefaultInboxIdLoaded] = useState<boolean>(false);
  const [myInbox, setMyInbox] = useState<InboxConfig | null>(null);
  const [myInboxLoaded, setMyInboxLoaded] = useState<boolean>(false);
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);

  // Sync theme to document root CSS variables
  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
  }, [themeId]);

  // A tiny shadow under the header once the page starts scrolling.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Scroll-reveal: static [data-reveal] blocks fade up as they enter the viewport.
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.classList.add('is-in'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  // Restore the cached reader key on load — no Google account involved.
  useEffect(() => {
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (cancelled) return;
      setUser(nextUser);
      if (nextUser) {
        // A Google account is its own way back in; a guest key cached here would only
        // resurface as a surprise later, so drop it.
        if (nextUser.providerData.some((provider) => provider.providerId === 'google.com')) {
          clearStoredReaderKey();
          setReaderKey(null);
        }
        setAuthReady(true);
        return;
      }
      const stored = loadStoredReaderKey();
      if (!stored) {
        setAuthReady(true);
        return;
      }
      // Firebase has no live session: sign back in with the key cached in this browser.
      setRestoringKey(true);
      signInWithReaderKey(stored)
        .then((cred) => {
          if (!cancelled) {
            setUser(cred.user);
            setReaderKey(stored);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setAuthError(err instanceof Error ? err.message : 'Could not restore this browser.');
          }
        })
        .finally(() => {
          if (!cancelled) {
            setRestoringKey(false);
            setAuthReady(true);
          }
        });
    });
    // Finish a Google sign-in that came back from the redirect fallback.
    consumeGoogleRedirectResult().catch((err) => {
      if (!cancelled) {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  // Resolve the inbox that answers the bare site URL (no ?box= param). This is a public
  // read, so start it immediately instead of waiting for auth restoration — the first
  // paint should never show a placeholder person's name.
  useEffect(() => {
    if (urlBoxId) {
      setDefaultInboxIdLoaded(true);
      return;
    }
    let cancelled = false;
    getDefaultInboxId()
      .then((id) => {
        if (!cancelled) setDefaultInboxId(id);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setDefaultInboxIdLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [urlBoxId, refreshToken]);

  const urlInbox = usePublicInbox(urlBoxId);
  const bareInbox = usePublicInbox(urlBoxId || user ? null : defaultInboxId);

  const targetInbox: InboxConfig | null = urlBoxId
    ? urlInbox.inbox
    : user
      ? myInbox
      : bareInbox.inbox;
  const targetLoaded = urlBoxId
    ? urlInbox.loaded
    : user
      ? myInboxLoaded
      : defaultInboxIdLoaded && bareInbox.loaded;

  const effectiveRecipientName = targetInbox?.displayName || readInitialForParam() || '';

  useEffect(() => {
    document.title = effectiveRecipientName
      ? `Write a note for ${effectiveRecipientName} · Secret Knock`
      : 'Secret Knock — write a note';
  }, [effectiveRecipientName]);

  // Theme follows the inbox a writer is looking at
  useEffect(() => {
    if (targetInbox) setThemeId(targetInbox.themeId);
  }, [targetInbox]);

  const handleInboxState = useCallback((inbox: InboxConfig | null, loaded: boolean) => {
    setMyInbox(inbox);
    setMyInboxLoaded(loaded);
  }, []);

  const handleCreateInbox = useCallback(async (settings: InboxSettingsInput) => {
    setAuthError(null);
    const key = generateReaderKey();
    const cred = await createReaderAccount(key);
    storeReaderKey(key);
    setReaderKey(key);
    // The new session's token can take a beat to reach the Firestore client, so retry the
    // first write a couple of times. If it still fails the account + key exist and the
    // dashboard offers "Finish setting up your link".
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await createMyInbox(settings, cred.user.uid);
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        await new Promise((resolve) => window.setTimeout(resolve, 300 + attempt * 350));
      }
    }
    if (lastError) {
      throw lastError instanceof Error
        ? lastError
        : new Error('Key created, but the inbox could not be saved. Retry from “My inbox”.');
    }
    // Make the dashboard re-read the inbox we just wrote (avoids a stale null load).
    setRefreshToken((n) => n + 1);
  }, []);

  const handleRestoreKey = useCallback(async (rawKey: string) => {
    setAuthError(null);
    const normalized = normalizeReaderKey(rawKey);
    if (!normalized) {
      throw new Error(
        'That does not look like a reader key. It should be 25 letters/digits, e.g. K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA.'
      );
    }
    await signInWithReaderKey(normalized);
    storeReaderKey(normalized);
    setReaderKey(normalized);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    await signInWithGoogleAccount();
  }, []);

  const handleForgetBrowser = useCallback(async () => {
    setEditing(null);
    setMyInbox(null);
    setMyInboxLoaded(true);
    clearStoredReaderKey();
    setReaderKey(null);
    await signOut(auth);
  }, []);

  const handleSaved = useCallback((_noteId: string, wasEdit: boolean) => {
    setRefreshToken((n) => n + 1);
    if (wasEdit) {
      setEditing(null);
    }
  }, []);

  const handleEditNote = useCallback(
    (note: CapsuleNote, body: string, answers: PromptAnswer[]) => {
      setEditing({ note, body, answers });
    },
    []
  );

  const authProvider: 'google' | 'guest' =
    user?.providerData.some((provider) => provider.providerId === 'google.com') ? 'google' : 'guest';

  const targetInboxId = targetInbox?.ownerUid ?? null;
  const composerDisabledReason = !targetLoaded
    ? null
    : !targetInbox
      ? urlBoxId
        ? 'This link is not active yet. Ask the reader for a fresh invite link.'
        : 'No inbox is connected to this address yet. Open the reader inbox below to create or restore one.'
      : null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar — Wordmark | Nav | Reader access */}
      <header
        data-surface="sodium"
        className={`fixed top-0 left-0 right-0 h-[var(--header-h)] z-40 border-b border-[#0A0A0A] px-5 md:px-7 transition-shadow duration-200 ${
          scrolled ? 'shadow-[0_5px_0_rgba(10,10,10,0.12)]' : ''
        }`}
      >
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-6">
          <a
            href="#top"
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-xl font-bold tracking-tight text-[#0A0A0A]"
          >
            <PixelLogo className="w-7 h-auto transition-transform duration-200 group-hover:rotate-[-8deg] group-hover:scale-110" />
            <span>Secret Knock</span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#0A0A0A]"
          >
            <a href="#write" className="u-anim whitespace-nowrap shrink-0">
              Write a note
            </a>
            <a href="#dashboard" className="u-anim whitespace-nowrap shrink-0">
              My inbox
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {restoringKey ? (
              <span className="text-xs font-semibold text-[#0A0A0A]/70 whitespace-nowrap">
                Restoring key…
              </span>
            ) : user ? (
              <a href="#dashboard" className="btn-secondary btn-sm whitespace-nowrap shrink-0">
                My inbox
              </a>
            ) : (
              <a href="#dashboard" className="btn-primary btn-sm whitespace-nowrap shrink-0">
                <span>Reader access</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {authError && (
          <div className="bg-[#FF5A5A] border-b border-[#0A0A0A] px-5 md:px-7 py-3 text-sm font-medium text-[#0A0A0A]">
            <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="underline font-semibold shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Writer studio first: the message box is the first thing on the page */}
        <NoteComposer
          targetInboxId={targetInboxId}
          recipientName={effectiveRecipientName}
          prompts={targetInbox?.prompts ?? []}
          disabledReason={composerDisabledReason}
          targetLoaded={targetLoaded}
          editing={editing}
          onCancelEdit={() => setEditing(null)}
          onSaved={handleSaved}
        />

        {/* Three-step orientation strip */}
        <HowItWorks />

        {/* Avatar showcase */}
        <AvatarMarquee />

        {/* Private reader inbox dashboard */}
        <Dashboard
          activeThemeId={themeId}
          onChangeTheme={setThemeId}
          onInboxState={handleInboxState}
          readerKey={readerKey}
          user={user}
          authReady={authReady}
          refreshToken={refreshToken}
          onEditNote={handleEditNote}
          onCreateInbox={handleCreateInbox}
          onRestoreKey={handleRestoreKey}
          onGoogleSignIn={handleGoogleSignIn}
          onForgetBrowser={handleForgetBrowser}
          authProvider={authProvider}
          userEmail={user?.email ?? null}
        />
      </main>

      {/* Quiet footer */}
      <footer
        data-surface="ink"
        className="border-t border-[var(--sodium)]/25 px-5 md:px-7 py-8"
      >
        <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-5 text-xs font-medium text-[var(--sodium)]/75">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-[var(--sodium)]">Secret Knock</span>
            <span className="opacity-40" aria-hidden="true">
              ·
            </span>
            <span>Instant notes · every message opens as soon as it’s sent</span>
          </div>
          <nav className="flex flex-wrap items-center gap-5" aria-label="Footer">
            <a href="#how" className="u-anim">
              How it works
            </a>
            <a href="#write" className="u-anim">
              Write a note
            </a>
            <a href="#dashboard" className="u-anim">
              My inbox
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default App;
