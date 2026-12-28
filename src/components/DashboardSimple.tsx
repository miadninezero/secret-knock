import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import { Bell, Check, Copy, Download, Lock, LockOpen, Pause, RefreshCw, Share2, Sparkles, X } from 'lucide-react';
import { isPermissionDenied } from '../lib/firebase';
import {
  createMyInbox,
  getPublicInbox,
  updateMyInbox,
  type InboxConfig,
  type InboxSettingsInput,
} from '../lib/inboxes';
import {
  getSecretByNoteId,
  subscribeCapsulesForInbox,
  type CapsuleNote,
  type CapsuleSecretDoc,
} from '../lib/notes';
import {
  STORY_STYLES,
  buildStoryImage,
  downloadStoryImage,
  type StoryStyle,
} from '../lib/exportStoryPng';
import type { PromptAnswer } from '../lib/prompts';
import { DEFAULT_UNLOCK_MS, formatDateOnly, formatLocalDateTime, formatRemaining } from '../lib/sealTime';
import type { ThemeId } from '../lib/themes';
import { buzz, playSound } from '../lib/sound';
import { useModalFocus } from '../lib/useModalFocus';
import { useNow } from '../lib/useNow';
import { InboxSetupFields } from './InboxSetupFields';
import { KeyPanel } from './KeyPanel';
import { LinkSettings } from './LinkSettings';
import { PixelAvatarCanvas } from './PixelAvatarCanvas';
import { PixelMailbox } from './PixelMailbox';
import { PixelSticker } from './PixelSticker';
import { ReaderAccess } from './ReaderAccess';

function errMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : '';
  if (!raw || raw.trim().startsWith('{')) return fallback;
  return raw;
}

interface DashboardProps {
  activeThemeId: ThemeId;
  onChangeTheme: (themeId: ThemeId) => void;
  onInboxState: (inbox: InboxConfig | null, loaded: boolean) => void;
  readerKey: string | null;
  user: User | null;
  authReady: boolean;
  refreshToken: number;
  onEditNote: (note: CapsuleNote, body: string, answers: PromptAnswer[]) => void;
  onCreateInbox: (settings: InboxSettingsInput) => Promise<void>;
  onRestoreKey: (rawKey: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onForgetBrowser: () => Promise<void>;
  /** How the signed-in reader proved who they are: Google account or guest key. */
  authProvider: 'google' | 'guest';
  userEmail: string | null;
}

export function Dashboard({
  activeThemeId,
  onChangeTheme,
  onInboxState,
  readerKey,
  user,
  authReady,
  refreshToken,
  onCreateInbox,
  onRestoreKey,
  onGoogleSignIn,
  onForgetBrowser,
  authProvider,
  userEmail,
}: DashboardProps) {
  const uid = user?.uid ?? null;

  const [myInbox, setMyInbox] = useState<InboxConfig | null>(null);
  const [inboxLoading, setInboxLoading] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [notes, setNotes] = useState<CapsuleNote[]>([]);
  const [freshNoteIds, setFreshNoteIds] = useState<Set<string>>(new Set());
  const knownNoteIdsRef = useRef<Set<string>>(new Set());
  const openedNoteIdsRef = useRef<Set<string>>(new Set());
  const [revealOpen, setRevealOpen] = useState<boolean>(false);
  // Instant inboxes almost never have pending notes; tick once a minute unless a legacy
  // locked note needs a live countdown. Avoids re-rendering the dashboard every second.
  const hasLockedNotes = notes.some((note) => note.unlockAtMs > Date.now());
  const now = useNow(hasLockedNotes ? 1000 : 60_000);
  const [loading, setLoading] = useState<boolean>(false);
  const [notesRefresh, setNotesRefresh] = useState<number>(0);
  const inboxLoadSeq = useRef(0);
  const inboxRef = useRef<InboxConfig | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  // Cached body reads so opening a note is instant after the background prefetch lands.
  const secretCacheRef = useRef<Map<string, Promise<CapsuleSecretDoc | null>>>(new Map());
  const secretValueRef = useRef<Map<string, CapsuleSecretDoc | null>>(new Map());

  // A new reader starts with a clean slate of opened notes and cached bodies.
  useEffect(() => {
    openedNoteIdsRef.current.clear();
    secretCacheRef.current.clear();
    secretValueRef.current.clear();
    setSelectedNote(null);
    setFreshNoteIds(new Set());
  }, [uid]);

  const [setupDraft, setSetupDraft] = useState<InboxSettingsInput>({
    displayName: '',
    themeId: activeThemeId,
    unlockAtMs: DEFAULT_UNLOCK_MS,
    anonymityMode: 'always_anonymous',
    timerMode: 'instant',
  });
  const [creatingInbox, setCreatingInbox] = useState<boolean>(false);

  const [selectedNote, setSelectedNote] = useState<CapsuleNote | null>(null);
  const [revealedBody, setRevealedBody] = useState<string | null>(null);
  const [revealedAnswers, setRevealedAnswers] = useState<PromptAnswer[]>([]);
  const [bodyLoadedFor, setBodyLoadedFor] = useState<string | null>(null);
  const [loadingBody, setLoadingBody] = useState<boolean>(false);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [bodyNeedsRetry, setBodyNeedsRetry] = useState<boolean>(false);
  const [bodyAttempt, setBodyAttempt] = useState<number>(0);

  // Story export (1080×1920 PNG for Instagram Stories)
  const [storyBlob, setStoryBlob] = useState<Blob | null>(null);
  const [storyFileName, setStoryFileName] = useState<string>('');
  const [storyBusy, setStoryBusy] = useState<'download' | 'share' | null>(null);
  const [storyDone, setStoryDone] = useState<boolean>(false);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [canShareStory, setCanShareStory] = useState<boolean>(false);
  const [storyStyle, setStoryStyle] = useState<StoryStyle>('pink');
  const [includeAnswers, setIncludeAnswers] = useState<boolean>(true);
  const [storyPreviewUrl, setStoryPreviewUrl] = useState<string>('');
  const storyJobRef = useRef<Promise<{ blob: Blob; filename: string }> | null>(null);
  const [avatarAnim, setAvatarAnim] = useState<{ kind: 'none' | 'bounce' | 'wave'; nonce: number }>({
    kind: 'none',
    nonce: 0,
  });
  const closeSelectedNote = useCallback(() => setSelectedNote(null), []);
  const dialogRef = useModalFocus<HTMLDivElement>(closeSelectedNote, Boolean(selectedNote));

  // Load the signed-in reader's own inbox config
  useEffect(() => {
    if (!authReady || !uid) {
      inboxRef.current = null;
      setMyInbox(null);
      onInboxState(null, true);
      return;
    }

    let cancelled = false;
    const seq = ++inboxLoadSeq.current;
    setInboxLoading(true);
    onInboxState(null, false);
    getPublicInbox(uid)
      .then((inbox) => {
        if (cancelled || seq !== inboxLoadSeq.current) return;
        const next = inbox ?? inboxRef.current;
        inboxRef.current = next;
        setMyInbox(next);
        onInboxState(next, true);
        if (!next) {
          setSetupDraft((prev) => ({ ...prev, themeId: activeThemeId }));
        }
      })
      .catch(() => {
        if (!cancelled && seq === inboxLoadSeq.current) {
          setMyInbox(null);
          onInboxState(null, true);
        }
      })
      .finally(() => {
        if (!cancelled) setInboxLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, onInboxState, refreshToken]);

  // Inboxes created by earlier builds may still be on a timed mode; move them to instant
  // so the rules accept instant notes for this link.
  useEffect(() => {
    if (!myInbox || myInbox.timerMode === 'instant') return;
    let cancelled = false;
    updateMyInbox({ timerMode: 'instant' })
      .then((updated) => {
        if (cancelled) return;
        inboxRef.current = updated;
        setMyInbox(updated);
        onInboxState(updated, true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [myInbox, onInboxState]);

  // Live notes: new envelopes arrive without refreshing. The first snapshot is silent; later
  // additions get a "new note" banner, an entrance animation and the optional knock sound.
  useEffect(() => {
    if (!authReady || !uid || !myInbox) {
      setNotes([]);
      setLoading(false);
      setFreshNoteIds(new Set());
      return;
    }

    let cancelled = false;
    let firstSnapshot = true;
    knownNoteIdsRef.current = new Set();
    setLoading(true);
    setLoadError(null);
    if (notesRefresh > 0) {
      secretCacheRef.current.clear();
      secretValueRef.current.clear();
    }

    const unsubscribe = subscribeCapsulesForInbox(
      myInbox.ownerUid,
      (rows) => {
        if (cancelled) return;
        setLoading(false);
        if (firstSnapshot) {
          firstSnapshot = false;
          for (const row of rows) knownNoteIdsRef.current.add(row.id);
          setFreshNoteIds(new Set());
        } else {
          const added = rows.filter((row) => !knownNoteIdsRef.current.has(row.id));
          for (const row of rows) knownNoteIdsRef.current.add(row.id);
          if (added.length > 0) {
            setFreshNoteIds((prev) => {
              const next = new Set(prev);
              for (const note of added) next.add(note.id);
              return next;
            });
            playSound('new-note');
          }
        }
        setNotes(rows);
      },
      (error) => {
        if (cancelled) return;
        setLoading(false);
        setLoadError(
          errMessage(error, 'Unable to load notes. Try refreshing.')
        );
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, uid, myInbox, refreshToken, notesRefresh]);

  const loadSecret = (noteId: string): Promise<CapsuleSecretDoc | null> => {
    const cache = secretCacheRef.current;
    const cached = cache.get(noteId);
    if (cached) return cached;
    const request = getSecretByNoteId(noteId)
      .then((secret) => {
        secretValueRef.current.set(noteId, secret);
        return secret;
      })
      .catch((error) => {
        cache.delete(noteId);
        throw error;
      });
    cache.set(noteId, request);
    return request;
  };

  // Warm the newest open message bodies in the background so opening a note is instant.
  useEffect(() => {
    if (!authReady || !uid || !myInbox || notes.length === 0) return;
    let cancelled = false;
    const openNotes = notes
      .filter((note) => Date.now() >= note.unlockAtMs)
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .slice(0, 12);
    if (openNotes.length === 0) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        // Fetch in small parallel batches: the first visible notes are warm almost at once,
        // and a long inbox doesn't open dozens of reads in a single burst.
        for (let i = 0; i < openNotes.length; i += 4) {
          if (cancelled) return;
          await Promise.allSettled(
            openNotes.slice(i, i + 4).map((note) => loadSecret(note.id))
          );
        }
      })();
    }, 20);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // loadSecret is recreated each render; the ids in `notes` are what matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, myInbox, notes]);

  const noteIsOpen = (note: CapsuleNote): boolean => now >= note.unlockAtMs;

  const sortedNotes = useMemo(
    () =>
      [...notes].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)),
    [notes]
  );

  const displayOwnerName = myInbox?.displayName || 'You';
  // The v=2 cache-buster gives freshly copied invite links a new URL so chat apps
  // re-fetch the link preview instead of reusing an old one.
  const inviteUrl = uid
    ? `${window.location.origin}${window.location.pathname}?box=${uid}&for=${encodeURIComponent(
        displayOwnerName
      )}&v=2#write`
    : null;

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  // Optimistic: apply the change to the UI immediately and persist it in the background.
  // Writes are queued so rapid edits land in order; a failed write rolls back if it is still
  // the latest change and surfaces the error in the dashboard banner.
  const handlePatchInbox = (updates: {
    displayName?: string;
    themeId?: ThemeId;
    prompts?: InboxConfig['prompts'];
    paused?: boolean;
  }): Promise<void> => {
    const current = inboxRef.current;
    if (!current) return Promise.resolve();
    setLoadError(null);
    const optimistic: InboxConfig = {
      ...current,
      ...(updates.displayName !== undefined ? { displayName: updates.displayName } : {}),
      ...(updates.themeId !== undefined ? { themeId: updates.themeId } : {}),
      ...(updates.prompts !== undefined ? { prompts: updates.prompts } : {}),
      ...(updates.paused !== undefined ? { paused: updates.paused } : {}),
    };
    inboxRef.current = optimistic;
    setMyInbox(optimistic);
    onInboxState(optimistic, true);
    if (updates.themeId) onChangeTheme(updates.themeId);

    const persist = async () => {
      try {
        await updateMyInbox(updates);
      } catch (err) {
        if (inboxRef.current === optimistic) {
          inboxRef.current = current;
          setMyInbox(current);
          onInboxState(current, true);
          if (updates.themeId) onChangeTheme(current.themeId);
        }
        setLoadError(err instanceof Error ? err.message : 'Could not save that change.');
      }
    };
    saveQueueRef.current = saveQueueRef.current.then(persist, persist);
    return Promise.resolve();
  };

  const handleCreateMissingInbox = async () => {
    if (setupDraft.displayName.trim().length === 0) {
      setLoadError('Add the name your friends will see.');
      return;
    }
    setCreatingInbox(true);
    setLoadError(null);
    try {
      const created = await createMyInbox(setupDraft);
      inboxLoadSeq.current++;
      inboxRef.current = created;
      setMyInbox(created);
      onInboxState(created, true);
      onChangeTheme(created.themeId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not create your inbox link.');
    } finally {
      setCreatingInbox(false);
    }
  };

  // The reader can read a body once this note's own timer has run out.
  const selectedReadable = selectedNote ? now >= selectedNote.unlockAtMs : false;

  useEffect(() => {
    if (!selectedNote || !selectedReadable) return;
    if (bodyLoadedFor === selectedNote.id && bodyAttempt === 0) return;
    if (bodyLoadedFor === selectedNote.id) return;
    const noteId = selectedNote.id;
    const unlockAtMs = selectedNote.unlockAtMs;
    let cancelled = false;
    let settled = false;
    const stallTimer = window.setTimeout(() => {
      if (cancelled || settled) return;
      settled = true;
      setBodyNeedsRetry(true);
      setBodyError(
        `This note unlocked at ${formatLocalDateTime(
          unlockAtMs
        )}, but this tab's connection has not caught up yet. Reload the page to read it.`
      );
      setLoadingBody(false);
    }, 8000);

    setBodyLoadedFor(noteId);
    setLoadingBody(true);
    setBodyError(null);
    setBodyNeedsRetry(false);

    loadSecret(noteId)
      .then((secret) => {
        if (cancelled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        setRevealedBody(secret?.body ?? 'Message not found.');
        setRevealedAnswers(secret?.answers ?? []);
      })
      .catch((err) => {
        if (cancelled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        if (isPermissionDenied(err)) {
          setBodyNeedsRetry(true);
          setBodyError(
            `This note unlocked at ${formatLocalDateTime(
              unlockAtMs
            )}, but this tab's connection was opened before that. Reload the page to read it.`
          );
          return;
        }
        const raw = err instanceof Error ? err.message : '';
        setBodyError(
          raw.trim().startsWith('{') || !raw
            ? 'Could not open this message right now. Try again in a moment.'
            : raw
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingBody(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(stallTimer);
    };
    // bodyLoadedFor is deliberately not a dependency: setting it inside the effect must
    // not re-run (and cancel) the request that just started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNote, selectedReadable, bodyAttempt]);

  // Reset the story export whenever a different note is opened, and check native file sharing.
  useEffect(() => {
    setStoryBlob(null);
    setStoryFileName('');
    storyJobRef.current = null;
    setStoryBusy(null);
    setStoryDone(false);
    setStoryError(null);
    if (!selectedNote) {
      setCanShareStory(false);
      return;
    }
    try {
      const probe = new File(['x'], 'story.png', { type: 'image/png' });
      setCanShareStory(
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] })
      );
    } catch {
      setCanShareStory(false);
    }
  }, [selectedNote, storyStyle, includeAnswers]);

  // Pre-render the story image as soon as the message body is available, so the download /
  // share buttons act immediately on a tap (native sharing needs a live user gesture).
  useEffect(() => {
    if (
      !selectedNote ||
      !selectedReadable ||
      revealedBody === null ||
      loadingBody ||
      bodyError
    ) {
      return;
    }
    let cancelled = false;
    setStoryError(null);
    const answersForStory = includeAnswers ? revealedAnswers : [];
    const job = buildStoryImage({
      note: selectedNote,
      body: revealedBody,
      answers: answersForStory,
      recipientName: displayOwnerName,
      style: storyStyle,
    });
    storyJobRef.current = job;
    job
      .then(({ blob, filename }) => {
        if (cancelled) return;
        setStoryBlob(blob);
        setStoryFileName(filename);
      })
      .catch((err) => {
        if (cancelled) return;
        storyJobRef.current = null;
        setStoryError(err instanceof Error ? err.message : 'Could not prepare the story image.');
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedNote,
    selectedReadable,
    revealedBody,
    revealedAnswers,
    loadingBody,
    bodyError,
    displayOwnerName,
    storyStyle,
    includeAnswers,
  ]);

  // Small live thumbnail of the current story style.
  useEffect(() => {
    if (!storyBlob) {
      setStoryPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(storyBlob);
    setStoryPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [storyBlob]);

  const ensureStoryImage = async (): Promise<{ blob: Blob; filename: string } | null> => {
    if (!selectedNote || revealedBody === null) return null;
    if (storyBlob && storyFileName) return { blob: storyBlob, filename: storyFileName };
    let job = storyJobRef.current;
    if (!job) {
      job = buildStoryImage({
        note: selectedNote,
        body: revealedBody,
        answers: includeAnswers ? revealedAnswers : [],
        recipientName: displayOwnerName,
        style: storyStyle,
      });
      storyJobRef.current = job;
    }
    try {
      const result = await job;
      setStoryBlob(result.blob);
      setStoryFileName(result.filename);
      return result;
    } catch (err) {
      storyJobRef.current = null;
      setStoryError(err instanceof Error ? err.message : 'Could not prepare the story image.');
      return null;
    }
  };

  const handleDownloadStory = async () => {
    if (storyBusy) return;
    setStoryBusy('download');
    setStoryError(null);
    const result = await ensureStoryImage();
    if (result) {
      try {
        downloadStoryImage(result.blob, result.filename);
        setStoryDone(true);
        window.setTimeout(() => setStoryDone(false), 2600);
      } catch {
        setStoryError('Could not save the story image. Please try again.');
      }
    }
    setStoryBusy(null);
  };

  const handleShareStory = async () => {
    if (storyBusy || !selectedNote) return;
    setStoryBusy('share');
    setStoryError(null);
    const result = await ensureStoryImage();
    if (!result) {
      setStoryBusy(null);
      return;
    }
    try {
      const file = new File([result.blob], result.filename, { type: 'image/png' });
      if (typeof navigator.canShare !== 'function' || !navigator.canShare({ files: [file] })) {
        setCanShareStory(false);
        downloadStoryImage(result.blob, result.filename);
        setStoryDone(true);
        window.setTimeout(() => setStoryDone(false), 2600);
        return;
      }
      await navigator.share({
        files: [file],
        title: `A note for ${displayOwnerName}`,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        // The share sheet can expire a tap's activation while the image is finishing, or be
        // unavailable. Falling back to a normal download keeps the action working with one tap.
        downloadStoryImage(result.blob, result.filename);
        setStoryDone(true);
        window.setTimeout(() => setStoryDone(false), 2600);
        setStoryError('Share sheet unavailable. Image downloaded instead.');
      }
    } finally {
      setStoryBusy(null);
    }
  };

  const handleOpenCard = (note: CapsuleNote) => {
    const alreadyOpened = openedNoteIdsRef.current.has(note.id);
    setSelectedNote(note);
    setRevealOpen(alreadyOpened);
    setAvatarAnim({ kind: 'none', nonce: 0 });
    setFreshNoteIds((prev) => {
      if (!prev.has(note.id)) return prev;
      const next = new Set(prev);
      next.delete(note.id);
      return next;
    });
    setBodyError(null);
    setBodyNeedsRetry(false);
    setBodyAttempt(0);
    const values = secretValueRef.current;
    if (values.has(note.id)) {
      // The body was prefetched, so show it in the same render as the dialog — no loading flash.
      const secret = values.get(note.id) ?? null;
      setRevealedBody(secret?.body ?? 'Message not found.');
      setRevealedAnswers(secret?.answers ?? []);
      setBodyLoadedFor(note.id);
      setLoadingBody(false);
      return;
    }
    setRevealedBody(null);
    setRevealedAnswers([]);
    setBodyLoadedFor(null);
  };

  const handleRevealNote = () => {
    if (!selectedNote) return;
    openedNoteIdsRef.current.add(selectedNote.id);
    setRevealOpen(true);
    setAvatarAnim((prev) => ({ kind: 'bounce', nonce: prev.nonce + 1 }));
    playSound('open');
    buzz(10);
  };

  const handlePokeAvatar = () => {
    setAvatarAnim((prev) => ({ kind: 'wave', nonce: prev.nonce + 1 }));
    buzz(6);
  };

  const handleRetryBody = () => {
    setBodyLoadedFor(null);
    setBodyError(null);
    setBodyNeedsRetry(false);
    setBodyAttempt((n) => n + 1);
  };

  const inboxStatus = 'instant notes';

  return (
    <section
      id="dashboard"
      data-surface="sodium"
      className="border-t border-[#0A0A0A] py-16 md:py-24 px-5 md:px-7"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-8 border-b border-[#0A0A0A]">
          <div>
            <p className="text-xs font-medium text-[#0A0A0A]/75 mb-2">
              {user && myInbox
                ? `Private inbox · For ${displayOwnerName} · ${inboxStatus}`
                : 'Private reader inbox · Google account or guest key'}
            </p>
            <h2 className="text-3xl md:text-5xl font-semibold tracking-tight text-[#0A0A0A] balance">
              {user && myInbox ? 'Who wrote you a note.' : 'Your private inbox.'}
            </h2>
          </div>
        </div>

        {loadError && (
          <div className="mt-6 border border-[#0A0A0A] bg-[#FF5A5A] p-4 text-sm font-medium">
            {loadError}
          </div>
        )}

        {/* Signed-out state */}
        {!user && authReady && (
          <>
            <ReaderAccess
              onCreateInbox={onCreateInbox}
              onRestoreWithKey={onRestoreKey}
              onGoogleSignIn={onGoogleSignIn}
            />
            <p className="text-xs text-[#0A0A0A]/70 mt-6 max-w-3xl leading-relaxed">
              Two ways in: <strong>Google</strong> (your inbox follows that account) or{' '}
              <strong>guest</strong> (a key is generated and cached in this browser; paste it on
              another browser or phone to get everything back). Either way, notes open instantly
              and the database enforces every read.
            </p>
          </>
        )}

        {/* Signed in, but the inbox document is missing */}
        {user && !inboxLoading && !myInbox && (
          <div className="mt-10 border-2 border-[#0A0A0A] bg-[#FFFFFF] p-6 md:p-8 flex flex-col gap-6">
            <div>
              <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                Finish setting up your link.
              </h3>
              <p className="text-sm md:text-base text-[#0A0A0A]/75 mt-1.5 max-w-xl">
                {authProvider === 'google'
                  ? 'Your Google account is signed in, but it has no inbox yet. Fill this in once and your link appears.'
                  : 'Your guest key is active, but this reader has no inbox document yet. Fill this in once and your link appears.'}
              </p>
            </div>
            <InboxSetupFields
              draft={setupDraft}
              onChange={(patch) => setSetupDraft((prev) => ({ ...prev, ...patch }))}
              onThemePreview={onChangeTheme}
              disabled={creatingInbox}
              idPrefix="finish"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={creatingInbox}
                onClick={() => void handleCreateMissingInbox()}
                className="btn-primary"
              >
                <span>{creatingInbox ? 'Creating…' : 'Create my inbox link'}</span>
              </button>
              <button
                type="button"
                onClick={() => void onForgetBrowser()}
                className="btn-secondary"
              >
                <span>{authProvider === 'google' ? 'Sign out' : 'Use a different key'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Signed-in with active inbox */}
        {user && myInbox && (
          <>
            <div className="pt-6 flex flex-col gap-6">
              <KeyPanel
                readerKey={readerKey}
                recipientName={displayOwnerName}
                linkUrl={inviteUrl}
                onForget={onForgetBrowser}
                provider={authProvider}
                email={userEmail}
              />

              {myInbox.paused && (
                <div className="flex flex-col items-start justify-between gap-3 border-2 border-[#0A0A0A] bg-[#FFE17D] p-4 text-[#0A0A0A] shadow-[4px_4px_0_#0A0A0A] sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#0A0A0A] bg-[#FFFFFF]">
                      <Pause className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold">Your link is paused.</p>
                      <p className="text-xs text-[#0A0A0A]/70">
                        Friends see a short “not taking notes” message until you resume.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePatchInbox({ paused: false })}
                    className="btn-primary btn-sm shrink-0"
                  >
                    Resume notes
                  </button>
                </div>
              )}

              <LinkSettings
                inbox={myInbox}
                onPatch={handlePatchInbox}
                onCopyInvite={() => void handleCopyInvite()}
                copied={copiedLink}
              />
            </div>

            {/* Notes */}
            <div className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  Notes people wrote
                  <span className="ml-2 align-middle inline-flex items-center justify-center min-w-7 h-7 px-2 border border-[#0A0A0A] bg-[#FFFFFF] text-sm font-bold tnum">
                    {notes.length}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setNotesRefresh((n) => n + 1)}
                  disabled={loading}
                  className="btn-secondary btn-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              </div>

              {freshNoteIds.size > 0 && (
                <div
                  role="status"
                  className="mb-4 flex flex-col items-start justify-between gap-2 border-2 border-[#0A0A0A] bg-[var(--sodium)] px-4 py-3 text-[#0A0A0A] shadow-[4px_4px_0_#0A0A0A] sm:flex-row sm:items-center new-note-pop"
                >
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {freshNoteIds.size === 1
                      ? 'Knock knock. A new note just landed.'
                      : `Knock knock. ${freshNoteIds.size} new notes just landed.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFreshNoteIds(new Set())}
                    className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              )}

              {loading ? (
                <div className="border-2 border-dashed border-[#0A0A0A]/35 bg-[#FFFFFF]/60 p-8 text-sm text-[#0A0A0A]/70">
                  Loading notes…
                </div>
              ) : sortedNotes.length === 0 ? (
                <div className="border-2 border-dashed border-[#0A0A0A]/35 bg-[#FFFFFF]/60 p-6 md:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
                  <PixelMailbox className="h-20 w-20 shrink-0 mx-auto sm:mx-0" />
                  <div className="flex-1 text-center sm:text-left">
                    <p className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                      No notes yet.
                    </p>
                    <p className="mt-1 text-sm text-[#0A0A0A]/70 max-w-lg">
                      Share your link and the first note will show up here.
                    </p>
                  </div>
                  <button type="button" onClick={() => void handleCopyInvite()} className="btn-primary btn-sm shrink-0 self-center sm:self-auto">
                    {copiedLink ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Link copied' : 'Copy invite link'}</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {sortedNotes.map((note) => {
                    const isOpen = noteIsOpen(note);
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => handleOpenCard(note)}
                        className={`text-left border-2 border-[#0A0A0A] bg-[#FFFFFF] p-4 flex items-start gap-3.5 shadow-[4px_4px_0_#0A0A0A] transition-transform duration-200 hover:-translate-y-1 hover:shadow-[6px_6px_0_#0A0A0A] cursor-pointer ${
                          freshNoteIds.has(note.id) ? 'tile-in' : ''
                        }`}
                      >
                        <span className="relative block w-14 h-14 shrink-0">
                          <span className="block w-full h-full border-2 border-[#0A0A0A] overflow-hidden">
                            <PixelAvatarCanvas
                              grid={note.avatarGrid}
                              bg={note.avatarBg}
                              label={`${note.displayName} avatar`}
                              className="w-full h-full block"
                            />
                          </span>
                          {note.sticker && (
                            <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[2px_2px_0_#0A0A0A]">
                              <PixelSticker id={note.sticker} className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <strong className="text-sm font-bold tracking-tight text-[#0A0A0A] truncate">
                                {note.isAnonymous ? 'Anonymous' : note.displayName}
                              </strong>
                              {freshNoteIds.has(note.id) && (
                                <span className="inline-flex shrink-0 items-center border border-[#0A0A0A] bg-[var(--sodium)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                                  New
                                </span>
                              )}
                            </span>
                            <span className="text-[11px] text-[#0A0A0A]/70 shrink-0">
                              {note.createdAt ? formatDateOnly(note.createdAt.getTime()) : 'Just now'}
                            </span>
                          </span>
                          <span
                            className={`mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wide ${
                              isOpen ? 'bg-[#22C98A] text-[#0A0A0A]' : 'bg-[#0A0A0A] text-[var(--sodium)]'
                            }`}
                          >
                            {isOpen ? (
                              <LockOpen className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Lock className="w-3 h-3" aria-hidden="true" />
                            )}
                            {isOpen ? 'Ready to read' : `Opens · ${formatDateOnly(note.unlockAtMs)}`}
                          </span>
                          <span className="mt-2 block text-xs text-[#0A0A0A]/70">
                            {isOpen
                              ? 'Open to read the message.'
                              : `Opens ${formatLocalDateTime(note.unlockAtMs)} · ${formatRemaining(note.unlockAtMs - now)} left`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Note dialog */}
      {selectedNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0A0A]/60"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSelectedNote();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-dialog-title"
            tabIndex={-1}
            className="w-full max-w-[620px] max-h-[88vh] overflow-y-auto border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[8px_8px_0_#0A0A0A] pop-in focus:outline-none"
          >
            <div className="flex items-center gap-3 p-4 md:p-5 border-b-2 border-[#0A0A0A]">
              <button
                type="button"
                onClick={handlePokeAvatar}
                aria-label="Boop the avatar"
                title="Boop the avatar"
                className="relative block w-14 h-14 shrink-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--blue)]"
              >
                <span className="block w-full h-full border-2 border-[#0A0A0A] overflow-hidden">
                  <span
                    key={`${selectedNote.id}-${avatarAnim.nonce}`}
                    className={`block w-full h-full ${
                      avatarAnim.kind === 'bounce'
                        ? 'avatar-bounce'
                        : avatarAnim.kind === 'wave'
                          ? 'avatar-wave'
                          : ''
                    }`}
                  >
                    <PixelAvatarCanvas
                      grid={selectedNote.avatarGrid}
                      bg={selectedNote.avatarBg}
                      label={`${selectedNote.displayName} avatar`}
                      className="w-full h-full block avatar-blink"
                    />
                  </span>
                </span>
                {selectedNote.sticker && (
                  <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[2px_2px_0_#0A0A0A]">
                    <PixelSticker id={selectedNote.sticker} className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <h3
                  id="note-dialog-title"
                  className="text-lg font-bold tracking-tight text-[#0A0A0A] truncate"
                >
                  {selectedNote.isAnonymous ? 'Anonymous' : selectedNote.displayName}
                </h3>
                <p className="text-xs text-[#0A0A0A]/70">
                  {selectedNote.createdAt ? formatDateOnly(selectedNote.createdAt.getTime()) : 'Just now'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeSelectedNote}
                aria-label="Close note"
                className="shrink-0 inline-flex w-9 h-9 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] hover:bg-[#F4F4F5] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 md:p-5">
              {!selectedReadable ? (
                <div className="border border-[#0A0A0A] bg-[#0A0A0A] text-[var(--sodium)] p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold mb-2">
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Opens {formatLocalDateTime(selectedNote.unlockAtMs)}</span>
                  </div>
                  <p className="text-sm opacity-85 leading-relaxed">
                    This note hasn’t opened yet. It opens in {formatRemaining(selectedNote.unlockAtMs - now)}.
                    The check runs on the server clock, so changing this device’s clock or editing
                    the page changes nothing.
                  </p>
                </div>
              ) : bodyError ? (
                <div className="border border-[#0A0A0A] bg-[#FF5A5A] p-4 text-sm font-medium">
                  <p>{bodyError}</p>
                  <button
                    type="button"
                    onClick={handleRetryBody}
                    className="mt-3 btn-secondary btn-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Try again</span>
                  </button>
                </div>
              ) : !revealOpen ? (
                <div className="reveal-door-wrap flex flex-col items-center gap-4 border border-[#0A0A0A] bg-[var(--sodium)] px-5 py-7 text-center">
                  <div className="reveal-door" aria-hidden="true">
                    <span className="reveal-door-panel reveal-door-panel-top" />
                    <span className="reveal-door-panel reveal-door-panel-bottom" />
                    <span className="reveal-door-slot" />
                    <span className="reveal-door-knob" />
                  </div>
                  <div>
                    <p className="text-xl md:text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                      A note is behind this door.
                    </p>
                    <p className="mt-1 text-sm text-[#0A0A0A]/70">
                      From {selectedNote.isAnonymous ? 'Anonymous' : selectedNote.displayName}. Open it when you are ready.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRevealNote}
                    className="btn-primary btn-sm"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Open the note</span>
                  </button>
                </div>
              ) : loadingBody && revealedBody === null ? (
                <div className="border border-[#0A0A0A] p-6 text-sm text-[#0A0A0A]/70">
                  Opening note...
                </div>
              ) : (
                <div className="rise-in">
                  <div className="border border-[#0A0A0A] bg-[#F4F4F5] p-5 text-base leading-relaxed text-[#0A0A0A] whitespace-pre-wrap break-words">
                    {revealedBody}
                  </div>
                  {revealedAnswers.length > 0 && (
                    <div className="mt-4 flex flex-col gap-3">
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/70">
                        Answers
                      </span>
                      {revealedAnswers.map((answer) => (
                        <div key={answer.id} className="border border-[#0A0A0A] p-3.5">
                          <div className="text-xs font-semibold text-[#0A0A0A]/70">
                            {answer.question}
                          </div>
                          <div className="mt-1 text-sm font-medium text-[#0A0A0A] break-words">
                            {answer.answer}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {bodyNeedsRetry && !bodyError && (
                <button
                  type="button"
                  onClick={handleRetryBody}
                  className="mt-3 btn-secondary btn-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reload message</span>
                </button>
              )}

              {selectedReadable && revealOpen && revealedBody !== null && !loadingBody && !bodyError && (
                <div className="mt-5 border-t border-[#0A0A0A]/15 pt-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {storyPreviewUrl && (
                      <img
                        src={storyPreviewUrl}
                        alt="Story image preview"
                        className="h-[128px] w-[72px] shrink-0 self-center border-2 border-[#0A0A0A] object-cover shadow-[4px_4px_0_#0A0A0A] sm:self-start"
                      />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          id="story-style-label"
                          className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A]/70"
                        >
                          Style
                        </span>
                        <div
                          role="group"
                          aria-labelledby="story-style-label"
                          className="flex flex-wrap gap-1.5"
                        >
                          {STORY_STYLES.map((item) => {
                            const selected = storyStyle === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                aria-pressed={selected}
                                disabled={storyBusy !== null}
                                onClick={() => setStoryStyle(item.id)}
                                className={`h-8 cursor-pointer border border-[#0A0A0A] px-2.5 text-xs font-bold disabled:opacity-50 ${
                                  selected
                                    ? 'bg-[#0A0A0A] text-[var(--sodium)]'
                                    : 'bg-[#FFFFFF] text-[#0A0A0A]'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {revealedAnswers.length > 0 && (
                        <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                          <input
                            type="checkbox"
                            checked={includeAnswers}
                            disabled={storyBusy !== null}
                            onChange={(e) => setIncludeAnswers(e.target.checked)}
                            className="h-4 w-4 accent-[#0A0A0A]"
                          />
                          <span>Include answers in the image</span>
                        </label>
                      )}
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={() => void handleDownloadStory()}
                          disabled={storyBusy !== null}
                          className="btn-primary btn-sm justify-center"
                        >
                          {storyDone ? (
                            <Check className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Download className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>
                            {storyBusy === 'download'
                              ? 'Preparing…'
                              : storyDone
                                ? 'Story image saved'
                                : 'Export story image'}
                          </span>
                        </button>
                        {canShareStory && (
                          <button
                            type="button"
                            onClick={() => void handleShareStory()}
                            disabled={storyBusy !== null}
                            className="btn-secondary btn-sm justify-center"
                          >
                            <Share2 className="w-4 h-4" aria-hidden="true" />
                            <span>{storyBusy === 'share' ? 'Opening…' : 'Share…'}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#0A0A0A]/70">
                        1080×1920 PNG · ready for Instagram Stories.
                      </p>
                      {storyError && (
                        <p className="text-[11px] font-semibold text-[#C82828]">{storyError}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
