import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { User } from 'firebase/auth';
import { isValidInboxId, readCachedPublicInbox } from './lib/inboxCache';
import type { InboxConfig, InboxSettingsInput } from './lib/inboxes';
import type { CapsuleNote } from './lib/notes';
import type { PromptAnswer } from './lib/prompts';
import { DEFAULT_THEME_ID, type ThemeId } from './lib/themes';
import { AvatarMarquee } from './components/AvatarMarquee';
import { HomeLanding } from './components/HomeLanding';
import { HowItWorks } from './components/HowItWorks';
import { NoteComposer, type EditingNoteState } from './components/NoteComposer';
import { SoundToggle } from './components/SoundToggle';

type Backend = typeof import('./lib/backend');

// Firebase (Auth + Firestore) lives behind a dynamic import so the first paint only ships
// React and the writer UI. Every caller shares the same promise.
let backendPromise: Promise<Backend> | null = null;
function loadBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = import('./lib/backend').catch((error) => {
      backendPromise = null;
      throw error;
    });
  }
  return backendPromise;
}

const MAX_NAME_LENGTH = 30;

// The reader dashboard is below the fold and pulls in the key/settings/story-export code;
// load it lazily so the writer view paints sooner.
const LazyDashboard = lazy(() =>
  import('./components/DashboardSimple').then((module) => ({ default: module.Dashboard }))
);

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
      .slice(0, MAX_NAME_LENGTH);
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
  }>(() => {
    if (!id) return { id, inbox: null, loaded: true };
    const cached = readCachedPublicInbox(id);
    return cached ? { id, inbox: cached, loaded: true } : { id, inbox: null, loaded: false };
  });

  useEffect(() => {
    if (!id) {
      setState({ id, inbox: null, loaded: true });
      return;
    }
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    // Keep a cached inbox on screen while the live subscription reconnects; only blank the
    // card when switching to a different inbox id.
    setState((prev) =>
      prev.id === id && prev.inbox ? prev : { id, inbox: null, loaded: false }
    );
    void loadBackend()
      .then(({ subscribePublicInbox }) => {
        if (cancelled) return;
        unsubscribe = subscribePublicInbox(id, (inbox) => setState({ id, inbox, loaded: true }));
      })
      .catch(() => {
        if (!cancelled) setState({ id, inbox: null, loaded: true });
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [id]);

  // The id can change (default inbox resolved, or the reader signs in) one render before the
  // effect above runs. Treat that render as loading so stale state never flashes.
  if (state.id !== id) {
    const cached = id ? readCachedPublicInbox(id) : null;
    return cached ? { inbox: cached, loaded: true } : { inbox: null, loaded: id === null };
  }
  return { inbox: state.inbox, loaded: state.loaded };
}

/** Lightweight placeholder for the code-split reader dashboard. */
function DashboardSkeleton() {
  return (
    <section
      id="dashboard"
      data-surface="sodium"
      className="border-t border-[#0A0A0A] py-16 md:py-24 px-5 md:px-7"
      aria-busy="true"
    >
      <div className="max-w-[1440px] mx-auto">
        <p className="text-xs font-medium text-[#0A0A0A]/75 mb-2">
          Private reader inbox · Google account or guest key
        </p>
        <h2 className="text-3xl md:text-5xl font-semibold tracking-tight text-[#0A0A0A] balance">
          Your private inbox.
        </h2>
        <div className="mt-8 h-36 border border-[#0A0A0A] bg-[#FFFFFF] flex items-center justify-center gap-3 text-sm text-[#0A0A0A]/70">
          <span className="inline-block w-3 h-3 bg-[#0A0A0A] animate-pulse" aria-hidden="true" />
          Loading inbox…
        </div>
      </div>
    </section>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [readerKey, setReaderKey] = useState<string | null>(null);
  const [restoringKey, setRestoringKey] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);
  const [editing, setEditing] = useState<EditingNoteState | null>(null);
  const [scrolled, setScrolled] = useState<boolean>(false);

  const [urlBoxId] = useState<string | null>(() => readInitialBoxParam());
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
    let unsubscribe: (() => void) | null = null;
    void (async () => {
      let backend: Backend;
      try {
        backend = await loadBackend();
      } catch {
        if (!cancelled) setAuthReady(true);
        return;
      }
      if (cancelled) return;
      setReaderKey(backend.loadStoredReaderKey());
      unsubscribe = backend.onAuthStateChanged(backend.auth, (nextUser) => {
        if (cancelled) return;
        setUser(nextUser);
        if (nextUser) {
          // A Google account is its own way back in; a guest key cached here would only
          // resurface as a surprise later, so drop it.
          if (nextUser.providerData.some((provider) => provider.providerId === 'google.com')) {
            backend.clearStoredReaderKey();
            setReaderKey(null);
          }
          setAuthReady(true);
          return;
        }
        const stored = backend.loadStoredReaderKey();
        if (!stored) {
          setAuthReady(true);
          return;
        }
        // Firebase has no live session: sign back in with the key cached in this browser.
        setRestoringKey(true);
        backend
          .signInWithReaderKey(stored)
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
      backend.consumeGoogleRedirectResult().catch((err) => {
        if (!cancelled) {
          setAuthError(err instanceof Error ? err.message : 'Google sign in failed. Please try again.');
        }
      });
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const urlInbox = usePublicInbox(urlBoxId);
  const writerInbox: InboxConfig | null = urlBoxId ? urlInbox.inbox : null;
  const writerLoaded = urlBoxId ? urlInbox.loaded : false;
  const effectiveRecipientName = urlBoxId
    ? writerInbox?.displayName || readInitialForParam() || ''
    : '';

  // The base URL is the sign-up home — it never inherits a reader's name.
  useEffect(() => {
    if (urlBoxId) {
      document.title = effectiveRecipientName
        ? `Write a note for ${effectiveRecipientName} · Secret Knock`
        : 'Secret Knock · Write a note';
    } else if (user) {
      document.title = 'Secret Knock · Your inbox';
    } else {
      document.title = 'Secret Knock · Collect notes from your friends';
    }
  }, [urlBoxId, effectiveRecipientName, user]);

  // Theme follows the writer link's inbox, or the signed-in reader's own inbox at home.
  const themeInbox = writerInbox ?? myInbox;
  useEffect(() => {
    if (themeInbox) setThemeId(themeInbox.themeId);
  }, [themeInbox]);

  const handleInboxState = useCallback((inbox: InboxConfig | null, loaded: boolean) => {
    setMyInbox(inbox);
    setMyInboxLoaded(loaded);
  }, []);

  const handleCreateInbox = useCallback(async (settings: InboxSettingsInput) => {
    setAuthError(null);
    const backend = await loadBackend();
    const key = backend.generateReaderKey();
    const cred = await backend.createReaderAccount(key);
    backend.storeReaderKey(key);
    setReaderKey(key);
    // The new session's token can take a beat to reach the Firestore client, so retry the
    // first write a couple of times. If it still fails the account + key exist and the
    // dashboard offers "Finish setting up your link".
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await backend.createMyInbox(settings, cred.user.uid);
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
    const backend = await loadBackend();
    const normalized = backend.normalizeReaderKey(rawKey);
    if (!normalized) {
      throw new Error(
        'That does not look like a reader key. It should be 25 letters/digits, e.g. K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA.'
      );
    }
    await backend.signInWithReaderKey(normalized);
    backend.storeReaderKey(normalized);
    setReaderKey(normalized);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    const backend = await loadBackend();
    await backend.signInWithGoogleAccount();
  }, []);

  const handleForgetBrowser = useCallback(async () => {
    setEditing(null);
    setMyInbox(null);
    setMyInboxLoaded(true);
    const backend = await loadBackend();
    backend.clearStoredReaderKey();
    setReaderKey(null);
    await backend.signOut(backend.auth);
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

  const homePath = window.location.pathname || '/';
  // The wordmark and the Reader access / My inbox / Sign up button share one destination.
  const readerEntryHref = urlBoxId
    ? user
      ? homePath
      : `${homePath}#signup`
    : user
      ? '#dashboard'
      : '#signup';
  const targetInboxId = writerInbox?.ownerUid ?? null;
  const composerDisabledReason = !writerLoaded
    ? null
    : !writerInbox
      ? 'This link is not active yet. Ask the reader for a fresh invite link.'
      : writerInbox.paused
        ? `This link is paused right now. Check back soon.`
        : null;

  const dashboardElement = (
    <Suspense fallback={<DashboardSkeleton />}>
      <LazyDashboard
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
    </Suspense>
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar — Wordmark | Nav | Reader access */}
      <header
        data-surface="sodium"
        className={`fixed top-0 left-0 right-0 h-[var(--header-h)] z-40 border-b border-[#0A0A0A] px-5 md:px-7 transition-shadow duration-200 ${
          scrolled ? 'shadow-[0_5px_0_rgba(10,10,10,0.12)]' : ''
        }`}
      >
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-2 md:gap-6">
          <a
            href={readerEntryHref}
            aria-label="Secret Knock"
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-xl font-bold tracking-tight text-[#0A0A0A]"
          >
            <PixelLogo className="w-7 h-auto transition-transform duration-200 group-hover:rotate-[-8deg] group-hover:scale-110" />
            <span className="wordmark-text">Secret Knock</span>
          </a>

          {urlBoxId && (
            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-[#0A0A0A]"
            >
              <a href="#write" className="u-anim whitespace-nowrap shrink-0">
                Write a note
              </a>
              <a href="#how" className="u-anim whitespace-nowrap shrink-0">
                How it works
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <SoundToggle />
            {restoringKey ? (
              <span className="text-xs font-semibold text-[#0A0A0A]/70 whitespace-nowrap">
                Restoring key…
              </span>
            ) : user ? (
              <a
                href={readerEntryHref}
                className="btn-secondary btn-sm whitespace-nowrap shrink-0"
              >
                My inbox
              </a>
            ) : urlBoxId ? (
              <a href={readerEntryHref} className="btn-primary btn-sm whitespace-nowrap shrink-0">
                <span>Reader access</span>
              </a>
            ) : (
              <a href={readerEntryHref} className="btn-primary btn-sm whitespace-nowrap shrink-0">
                <span>Sign up</span>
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

        {!urlBoxId ? (
          user ? (
            dashboardElement
          ) : (
            <HomeLanding
              onCreateInbox={handleCreateInbox}
              onRestoreWithKey={handleRestoreKey}
              onGoogleSignIn={handleGoogleSignIn}
            />
          )
        ) : (
          <>
            {/* Writer studio first: the message box is the first thing on the page */}
            <NoteComposer
              targetInboxId={targetInboxId}
              recipientName={effectiveRecipientName}
              prompts={writerInbox?.prompts ?? []}
              disabledReason={composerDisabledReason}
              targetLoaded={writerLoaded}
              editing={editing}
              onCancelEdit={() => setEditing(null)}
              onSaved={handleSaved}
            />

            {/* One-line orientation strip */}
            <HowItWorks />

            {/* Avatar showcase: wait for the link to resolve so it doesn't mount during the
                short loading layout, then mount only when near the viewport */}
            {writerLoaded && <AvatarMarquee />}

            {/* Bottom prompt: viewers of someone else's link can start their own inbox */}
            {!user && (
              <section
                data-surface="sodium"
                className="border-t-2 border-[#0A0A0A] px-5 md:px-7 py-8 md:py-10"
              >
                <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/70">
                      Secret Knock
                    </p>
                    <h2 className="mt-1 text-2xl md:text-4xl font-semibold tracking-tight text-[#0A0A0A] balance">
                      Wanna make yours?
                    </h2>
                    <p className="mt-1.5 text-sm md:text-base text-[#0A0A0A]/75 max-w-xl">
                      Create your own inbox and let your friends write you anonymous notes. It takes
                      about a minute.
                    </p>
                  </div>
                  <a
                    href={`${homePath}#signup`}
                    className="btn-primary shrink-0 justify-center whitespace-nowrap"
                  >
                    <span>Make yours</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              </section>
            )}
          </>
        )}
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
            {urlBoxId && (
              <>
                <a href="#how" className="u-anim">
                  How it works
                </a>
                <a href="#write" className="u-anim">
                  Write a note
                </a>
              </>
            )}
            <a href={readerEntryHref} className="u-anim">
              {urlBoxId ? (user ? 'My inbox' : 'Reader access') : user ? 'My inbox' : 'Sign up'}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default App;
