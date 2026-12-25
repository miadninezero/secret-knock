import { useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import { Check, Copy, Download, Lock, LockOpen, RefreshCw, Share2, X } from 'lucide-react';
import { isPermissionDenied } from '../lib/firebase';
import {
  claimDefaultInbox,
  createMyInbox,
  getDefaultInboxId,
  getPublicInbox,
  updateMyInbox,
  type InboxConfig,
  type InboxSettingsInput,
} from '../lib/inboxes';
import { getSecretByNoteId, listCapsulesForInbox, type CapsuleNote } from '../lib/notes';
import { buildStoryImage, downloadStoryImage } from '../lib/exportStoryPng';
import type { PromptAnswer } from '../lib/prompts';
import { DEFAULT_UNLOCK_MS, formatDateOnly, formatLocalDateTime, formatRemaining } from '../lib/sealTime';
import type { ThemeId } from '../lib/themes';
import { useNow } from '../lib/useNow';
import { InboxSetupFields } from './InboxSetupFields';
import { KeyPanel } from './KeyPanel';
import { LinkSettings } from './LinkSettings';
import { PixelAvatarCanvas } from './PixelAvatarCanvas';
import { ReaderAccess } from './ReaderAccess';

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
  const now = useNow(1000);

  const [myInbox, setMyInbox] = useState<InboxConfig | null>(null);
  const [inboxLoading, setInboxLoading] = useState<boolean>(false);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [defaultInboxId, setDefaultInboxId] = useState<string | null>(null);

  const [notes, setNotes] = useState<CapsuleNote[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [notesRefresh, setNotesRefresh] = useState<number>(0);
  const inboxLoadSeq = useRef(0);
  const inboxRef = useRef<InboxConfig | null>(null);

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
  const [storyPreparing, setStoryPreparing] = useState<boolean>(false);
  const [storyBusy, setStoryBusy] = useState<'download' | 'share' | null>(null);
  const [storyDone, setStoryDone] = useState<boolean>(false);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [canShareStory, setCanShareStory] = useState<boolean>(false);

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

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    getDefaultInboxId()
      .then((id) => {
        if (!cancelled) setDefaultInboxId(id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authReady, refreshToken]);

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

  // Load notes strictly for the reader's inbox
  useEffect(() => {
    if (!authReady || !uid || !myInbox) {
      setNotes([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    listCapsulesForInbox(myInbox.ownerUid)
      .then((rows) => {
        if (!cancelled) setNotes(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load notes.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, myInbox, refreshToken, notesRefresh]);

  const noteIsOpen = (note: CapsuleNote): boolean => now >= note.unlockAtMs;
  const openCount = useMemo(() => notes.filter((note) => now >= note.unlockAtMs).length, [notes, now]);
  const sealedCount = notes.length - openCount;

  const sortedNotes = useMemo(
    () =>
      [...notes].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)),
    [notes]
  );

  const displayOwnerName = myInbox?.displayName || 'Miad';
  const inviteUrl = uid
    ? `${window.location.origin}${window.location.pathname}?box=${uid}&for=${encodeURIComponent(
        displayOwnerName
      )}#write`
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

  const handlePatchInbox = async (updates: {
    displayName?: string;
    themeId?: ThemeId;
    prompts?: InboxConfig['prompts'];
  }) => {
    setSavingSettings(true);
    setLoadError(null);
    try {
      const updated = await updateMyInbox(updates);
      inboxLoadSeq.current++;
      inboxRef.current = updated;
      setMyInbox(updated);
      onInboxState(updated, true);
      if (updates.themeId) onChangeTheme(updated.themeId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not save that change.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClaimDefault = async () => {
    await claimDefaultInbox();
    setDefaultInboxId(uid);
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

    getSecretByNoteId(noteId)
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
    setStoryPreparing(false);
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
  }, [selectedNote]);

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
    setStoryPreparing(true);
    setStoryError(null);
    buildStoryImage({
      note: selectedNote,
      body: revealedBody,
      answers: revealedAnswers,
      recipientName: displayOwnerName,
    })
      .then(({ blob, filename }) => {
        if (cancelled) return;
        setStoryBlob(blob);
        setStoryFileName(filename);
      })
      .catch((err) => {
        if (!cancelled) {
          setStoryError(err instanceof Error ? err.message : 'Could not prepare the story image.');
        }
      })
      .finally(() => {
        if (!cancelled) setStoryPreparing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedNote, selectedReadable, revealedBody, revealedAnswers, loadingBody, bodyError, displayOwnerName]);

  const handleDownloadStory = () => {
    if (!storyBlob || !storyFileName) return;
    setStoryBusy('download');
    try {
      downloadStoryImage(storyBlob, storyFileName);
      setStoryDone(true);
      window.setTimeout(() => setStoryDone(false), 2600);
    } catch {
      setStoryError('Could not save the story image. Please try again.');
    } finally {
      setStoryBusy(null);
    }
  };

  const handleShareStory = async () => {
    if (!storyBlob || !storyFileName || !selectedNote) return;
    try {
      const file = new File([storyBlob], storyFileName, { type: 'image/png' });
      if (typeof navigator.canShare !== 'function' || !navigator.canShare({ files: [file] })) {
        setCanShareStory(false);
        return;
      }
      setStoryBusy('share');
      await navigator.share({
        files: [file],
        title: `A note for ${displayOwnerName}`,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setStoryError('Could not open the share sheet. Try downloading the image instead.');
      }
    } finally {
      setStoryBusy(null);
    }
  };

  // Escape closes the note dialog.
  useEffect(() => {
    if (!selectedNote) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedNote(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNote]);

  const handleOpenCard = (note: CapsuleNote) => {
    setSelectedNote(note);
    setRevealedBody(null);
    setRevealedAnswers([]);
    setBodyLoadedFor(null);
    setBodyError(null);
    setBodyNeedsRetry(false);
    setBodyAttempt(0);
  };

  const handleRetryBody = () => {
    setBodyLoadedFor(null);
    setBodyError(null);
    setBodyNeedsRetry(false);
    setBodyAttempt((n) => n + 1);
  };

  const inboxStatus = 'instant notes · no countdown';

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
              activeThemeId={activeThemeId}
              onChangeTheme={onChangeTheme}
              onCreateInbox={onCreateInbox}
              onRestoreWithKey={onRestoreKey}
              onGoogleSignIn={onGoogleSignIn}
            />
            <p className="text-xs text-[#0A0A0A]/70 mt-6 max-w-3xl leading-relaxed">
              Two ways in: <strong>Google</strong> (your inbox follows that account) or{' '}
              <strong>guest</strong> (a key is generated and cached in this browser; paste it on
              another browser or phone to get everything back). Either way, notes open instantly —
              no countdown — and the database enforces every read.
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

              <LinkSettings
                inbox={myInbox}
                saving={savingSettings}
                onPatch={handlePatchInbox}
                onCopyInvite={() => void handleCopyInvite()}
                copied={copiedLink}
                defaultInboxId={defaultInboxId}
                onClaimDefault={handleClaimDefault}
              />
            </div>

            {/* Summary strip */}
            <div className="mt-6 grid grid-cols-3 border border-[#0A0A0A] bg-[#FFFFFF]">
              <div className="py-5 px-4 md:px-6 border-r border-[#0A0A0A]">
                <div className="text-xs font-medium text-[#0A0A0A]/70">Notes</div>
                <div className="text-3xl md:text-4xl font-semibold tracking-tight mt-2 tnum">
                  {notes.length}
                </div>
              </div>
              <div className="py-5 px-4 md:px-6 border-r border-[#0A0A0A]">
                <div className="text-xs font-medium text-[#0A0A0A]/70">Open</div>
                <div className="text-3xl md:text-4xl font-semibold tracking-tight mt-2 tnum">
                  {openCount}
                </div>
              </div>
              <div className="py-5 px-4 md:px-6">
                <div className="text-xs font-medium text-[#0A0A0A]/70">Sealed</div>
                <div className="text-3xl md:text-4xl font-semibold tracking-tight mt-2 tnum">
                  {sealedCount}
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                  Notes people wrote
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

              {loading ? (
                <div className="border-2 border-dashed border-[#0A0A0A]/35 bg-[#FFFFFF]/60 p-8 text-sm text-[#0A0A0A]/70">
                  Loading notes…
                </div>
              ) : sortedNotes.length === 0 ? (
                <div className="border-2 border-dashed border-[#0A0A0A]/35 bg-[#FFFFFF]/60 p-8 md:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                      No notes yet.
                    </p>
                    <p className="mt-1 text-sm text-[#0A0A0A]/65 max-w-lg">
                      Share your link and the first note will show up here.
                    </p>
                  </div>
                  <button type="button" onClick={() => void handleCopyInvite()} className="btn-primary btn-sm shrink-0">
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
                        className="text-left border-2 border-[#0A0A0A] bg-[#FFFFFF] p-4 flex items-start gap-3.5 shadow-[4px_4px_0_#0A0A0A] transition-transform duration-200 hover:-translate-y-1 hover:shadow-[6px_6px_0_#0A0A0A] cursor-pointer"
                      >
                        <span className="block w-14 h-14 shrink-0 border-2 border-[#0A0A0A] overflow-hidden">
                          <PixelAvatarCanvas
                            grid={note.avatarGrid}
                            bg={note.avatarBg}
                            label={`${note.displayName} avatar`}
                            className="w-full h-full block"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <strong className="text-sm font-bold tracking-tight text-[#0A0A0A] truncate">
                              {note.isAnonymous ? 'Anonymous' : note.displayName}
                            </strong>
                            <span className="text-[11px] text-[#0A0A0A]/50 shrink-0">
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
                            {isOpen ? 'Ready to read' : `Sealed · ${formatDateOnly(note.unlockAtMs)}`}
                          </span>
                          <span className="mt-2 block text-xs text-[#0A0A0A]/60">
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
            if (e.target === e.currentTarget) setSelectedNote(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-dialog-title"
            className="w-full max-w-[620px] max-h-[88vh] overflow-y-auto border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[8px_8px_0_#0A0A0A] pop-in"
          >
            <div className="flex items-center gap-3 p-4 md:p-5 border-b-2 border-[#0A0A0A]">
              <span className="block w-14 h-14 shrink-0 border-2 border-[#0A0A0A] overflow-hidden">
                <PixelAvatarCanvas
                  grid={selectedNote.avatarGrid}
                  bg={selectedNote.avatarBg}
                  label={`${selectedNote.displayName} avatar`}
                  className="w-full h-full block"
                />
              </span>
              <div className="min-w-0 flex-1">
                <h3
                  id="note-dialog-title"
                  className="text-lg font-bold tracking-tight text-[#0A0A0A] truncate"
                >
                  {selectedNote.isAnonymous ? 'Anonymous' : selectedNote.displayName}
                </h3>
                <p className="text-xs text-[#0A0A0A]/60">
                  {selectedNote.createdAt ? formatDateOnly(selectedNote.createdAt.getTime()) : 'Just now'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNote(null)}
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
                    <span>Sealed until {formatLocalDateTime(selectedNote.unlockAtMs)}</span>
                  </div>
                  <p className="text-sm opacity-85 leading-relaxed">
                    The message stays hidden until this note’s timer reaches zero —{' '}
                    {formatRemaining(selectedNote.unlockAtMs - now)} left. The unlock check runs on
                    the server clock, so changing this device’s clock or editing the page changes
                    nothing.
                  </p>
                </div>
              ) : loadingBody && revealedBody === null ? (
                <div className="border border-[#0A0A0A] p-6 text-sm text-[#0A0A0A]/70">
                  Opening sealed message...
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
              ) : (
                <>
                  <div className="border border-[#0A0A0A] bg-[#F4F4F5] p-5 text-base leading-relaxed text-[#0A0A0A] whitespace-pre-wrap break-words">
                    {revealedBody}
                  </div>
                  {revealedAnswers.length > 0 && (
                    <div className="mt-4 flex flex-col gap-3">
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/60">
                        Answers
                      </span>
                      {revealedAnswers.map((answer) => (
                        <div key={answer.id} className="border border-[#0A0A0A] p-3.5">
                          <div className="text-xs font-semibold text-[#0A0A0A]/60">
                            {answer.question}
                          </div>
                          <div className="mt-1 text-sm font-medium text-[#0A0A0A] break-words">
                            {answer.answer}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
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

              {selectedReadable && revealedBody !== null && !loadingBody && !bodyError && (
                <div className="mt-5 border-t border-[#0A0A0A]/15 pt-4 flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadStory}
                      disabled={!storyBlob || storyPreparing || storyBusy !== null}
                      className="btn-primary btn-sm justify-center"
                    >
                      {storyDone ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Download className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {storyPreparing
                          ? 'Preparing…'
                          : storyBusy === 'download'
                            ? 'Saving…'
                            : storyDone
                              ? 'Story image saved'
                              : 'Export story image'}
                      </span>
                    </button>
                    {canShareStory && (
                      <button
                        type="button"
                        onClick={() => void handleShareStory()}
                        disabled={!storyBlob || storyPreparing || storyBusy !== null}
                        className="btn-secondary btn-sm justify-center"
                      >
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                        <span>{storyBusy === 'share' ? 'Opening…' : 'Share…'}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#0A0A0A]/55">
                    {storyPreparing
                      ? 'Building a 1080×1920 story image…'
                      : '1080×1920 PNG · ready for Instagram Stories.'}
                  </p>
                  {storyError && (
                    <p className="text-[11px] font-semibold text-[#C82828]">{storyError}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
