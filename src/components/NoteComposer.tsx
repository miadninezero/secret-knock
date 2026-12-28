import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  MessageSquareText,
  Send,
  Shuffle,
  Sparkles,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  AVATAR_CATEGORIES,
  AVATAR_PRESETS,
  STICKER_IDS,
  sanitizeSticker,
  type AccentColor,
  type AvatarCategory,
  type AvatarPreset,
  type StickerId,
} from '../lib/pixelAvatar';
import type { CapsuleNote } from '../lib/notes';
import { MAX_TEXT_ANSWER, type PromptAnswer, type PromptDef } from '../lib/prompts';
import { buzz, playSound } from '../lib/sound';
import { CelebrateSend, type SentReceiptData } from './CelebrateSend';
import { KnockDoor } from './KnockDoor';
import { PixelAvatarCanvas } from './PixelAvatarCanvas';
import { PixelSticker, STICKER_LABELS } from './PixelSticker';

const DRAFT_STORAGE_KEY = 'jan01_note_draft_simple_v1';
const MAX_BODY_LENGTH = 2000;

type PickerCategory = Exclude<AvatarCategory, 'all'>;

const CATEGORY_TABS = AVATAR_CATEGORIES.filter(
  (category): category is { id: PickerCategory; label: string } => category.id !== 'all'
);

const DEFAULT_CATEGORY: PickerCategory = 'cute';

interface IdeaGroup {
  id: 'memory' | 'question' | 'compliment';
  label: string;
  lines: ((name: string) => string)[];
}

const IDEA_GROUPS: IdeaGroup[] = [
  {
    id: 'memory',
    label: 'A memory',
    lines: [
      (name) => `Hey ${name}, I still remember the time we laughed until we could not breathe. Do you?`,
      (name) => `To ${name}, from someone who definitely remembers that one time.`,
      (name) => `Hey ${name}, I found something today that reminded me of that day we got lost.`,
    ],
  },
  {
    id: 'question',
    label: 'A question',
    lines: [
      (name) => `Hey ${name}, I have a question you have to answer honestly.`,
      (name) => `Dear ${name}, if you had to describe me in one word, what would it be?`,
      (name) => `Hey ${name}, quick one: what is the first thing you remember about me?`,
    ],
  },
  {
    id: 'compliment',
    label: 'A compliment',
    lines: [
      (name) => `Hey ${name}, you are the only person who would understand this.`,
      (name) => `Dear ${name}, here is a small secret I have been keeping for a while: you make things better.`,
      (name) => `Hey ${name}, this reminded me of you today, and I mean that in the best way.`,
    ],
  },
];

const ACCENT_BY_CATEGORY: Record<PickerCategory, AccentColor> = {
  female: 'pink',
  male: 'blue',
  aesthetic: 'lavender',
  cute: 'coral',
  animals: 'mint',
  food: 'green',
};

function isPickerCategory(value: unknown): value is PickerCategory {
  return CATEGORY_TABS.some((category) => category.id === value);
}

function presetsIn(category: PickerCategory): AvatarPreset[] {
  return AVATAR_PRESETS.filter((preset) => preset.category === category);
}

function randomPreset(category: PickerCategory, excludeId?: string): AvatarPreset {
  const pool = presetsIn(category);
  const choices =
    pool.length > 1 && excludeId ? pool.filter((preset) => preset.id !== excludeId) : pool;
  return choices[Math.floor(Math.random() * choices.length)] ?? AVATAR_PRESETS[0];
}

interface SavedDraft {
  body?: string;
  category?: string;
  avatarId?: string;
  sticker?: string;
}

function loadDraft(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedDraft) : null;
  } catch {
    return null;
  }
}

export interface EditingNoteState {
  note: CapsuleNote;
  body: string;
  answers?: PromptAnswer[];
}

interface NoteComposerProps {
  targetInboxId: string | null;
  recipientName: string;
  prompts: PromptDef[];
  targetLoaded: boolean;
  /** Set when there is no active inbox to write to; the form is replaced by this note. */
  disabledReason: string | null;
  editing: EditingNoteState | null;
  onCancelEdit: () => void;
  onSaved: (noteId: string, wasEdit: boolean) => void;
}

export function NoteComposer({
  targetInboxId,
  recipientName,
  prompts,
  targetLoaded,
  disabledReason,
  editing,
  onCancelEdit,
  onSaved,
}: NoteComposerProps) {
  const [category, setCategory] = useState<PickerCategory>(DEFAULT_CATEGORY);
  const [preset, setPreset] = useState<AvatarPreset>(() => randomPreset(DEFAULT_CATEGORY));
  const [body, setBody] = useState<string>('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [promptErrors, setPromptErrors] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<'body' | null>(null);
  const [celebration, setCelebration] = useState<SentReceiptData | null>(null);
  const [knockOpen, setKnockOpen] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [sticker, setSticker] = useState<StickerId | null>(null);
  const [ideaOpen, setIdeaOpen] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const slotTimerRef = useRef<number | null>(null);
  const lastIdeaRef = useRef<Record<string, number>>({});

  useEffect(
    () => () => {
      if (slotTimerRef.current !== null) window.clearInterval(slotTimerRef.current);
    },
    []
  );

  // Every note in this build is instant. While editing an older timed note, the note's own
  // stored timer still decides whether it is open already.
  const formLocked = editing ? Date.now() >= editing.note.unlockAtMs : false;

  // Restore a half-written note (message + avatar choice) from this browser.
  useEffect(() => {
    if (editing) return;
    const saved = loadDraft();
    if (!saved) return;
    if (typeof saved.body === 'string') setBody(saved.body.slice(0, MAX_BODY_LENGTH));
    setSticker(sanitizeSticker(saved.sticker));
    if (isPickerCategory(saved.category)) {
      setCategory(saved.category);
      const savedPreset = AVATAR_PRESETS.find(
        (item) => item.id === saved.avatarId && item.category === saved.category
      );
      setPreset(savedPreset ?? randomPreset(saved.category));
    }
    // Only on first mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist the draft while creating a new note (debounced so typing stays smooth on phones).
  useEffect(() => {
    if (editing) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ body, category, avatarId: preset.id, sticker })
        );
      } catch {
        // Storage unavailable — ignore.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [body, category, preset.id, sticker, editing]);

  // Load an existing note into the editor.
  useEffect(() => {
    if (!editing) return;
    setBody(editing.body);
    const nextAnswers: Record<string, string> = {};
    for (const answer of editing.answers ?? []) nextAnswers[answer.id] = answer.answer;
    setAnswers(nextAnswers);
    setPromptErrors(false);
    setErrorMsg(null);
    setFieldError(null);
    setCelebration(null);
  }, [editing]);

  // After sending on a phone, jump straight to the confirmation instead of a long smooth
  // scroll from the bottom of the form. Also dismiss the keyboard.
  useEffect(() => {
    if (!celebration) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    const raf = window.requestAnimationFrame(() => {
      const el = sectionRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.max(0, top));
      root.style.scrollBehavior = previous;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [celebration]);

  const setAnswer = (promptId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [promptId]: value }));
    if (promptErrors) setPromptErrors(false);
    if (errorMsg) setErrorMsg(null);
  };

  const chooseCategory = (next: PickerCategory) => {
    if (next === category) return;
    setCategory(next);
    setPreset(randomPreset(next));
  };

  const randomize = () => {
    if (spinning) return;
    const pool = presetsIn(category);
    const finalPreset = randomPreset(category, preset.id);
    const reduce =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || pool.length < 2) {
      setPreset(finalPreset);
      playSound('roll');
      buzz(5);
      return;
    }
    setSpinning(true);
    let tick = 0;
    const totalTicks = 7;
    if (slotTimerRef.current !== null) window.clearInterval(slotTimerRef.current);
    slotTimerRef.current = window.setInterval(() => {
      tick += 1;
      if (tick >= totalTicks) {
        if (slotTimerRef.current !== null) window.clearInterval(slotTimerRef.current);
        slotTimerRef.current = null;
        setPreset(finalPreset);
        setSpinning(false);
        playSound('roll');
        buzz(5);
        return;
      }
      const next = pool[(tick * 2 + Math.floor(Math.random() * pool.length)) % pool.length];
      setPreset(next);
    }, 65);
  };

  const pickIdea = (group: IdeaGroup) => {
    let index = Math.floor(Math.random() * group.lines.length);
    const last = lastIdeaRef.current[group.id];
    if (group.lines.length > 1 && index === last) {
      index = (index + 1) % group.lines.length;
    }
    lastIdeaRef.current[group.id] = index;
    const name = recipientName.trim() || 'there';
    setBody(group.lines[index](name).slice(0, MAX_BODY_LENGTH));
    setIdeaOpen(false);
    setErrorMsg(null);
    setFieldError(null);
    window.requestAnimationFrame(() => document.getElementById('note-body')?.focus());
  };

  const buildPromptAnswers = (): PromptAnswer[] =>
    prompts
      .map((prompt) => ({
        id: prompt.id,
        kind: prompt.kind,
        question: prompt.question,
        answer: (answers[prompt.id] ?? '').trim(),
      }))
      .filter((item) => item.answer.length > 0);

  const handleReset = () => {
    if (editing) {
      onCancelEdit();
      return;
    }
    if (slotTimerRef.current !== null) {
      window.clearInterval(slotTimerRef.current);
      slotTimerRef.current = null;
    }
    setSpinning(false);
    setKnockOpen(false);
    setSticker(null);
    setIdeaOpen(false);
    setCelebration(null);
    setBody('');
    setAnswers({});
    setPromptErrors(false);
    setErrorMsg(null);
    setFieldError(null);
    setPreset(randomPreset(category, preset.id));
  };

  const sendNote = async () => {
    setSubmitting(true);
    try {
      const { createNoteAtomic, updateNoteAtomic } = await import('../lib/notes');
      const promptAnswers = buildPromptAnswers();
      const base = editing
        ? {
            inboxId: editing.note.inboxId,
            displayName: editing.note.displayName,
            isAnonymous: editing.note.isAnonymous,
            accentColor: editing.note.accentColor,
            avatarGrid: editing.note.avatarGrid,
            avatarBg: editing.note.avatarBg,
            slapCount: editing.note.slapCount,
            slapIntensity: editing.note.slapIntensity,
            iqEstimate: editing.note.iqEstimate,
            relationship: editing.note.relationship,
            sticker: editing.note.sticker ?? null,
          }
        : {
            inboxId: targetInboxId ?? '',
            displayName: 'Anonymous',
            isAnonymous: true,
            accentColor: ACCENT_BY_CATEGORY[category],
            avatarGrid: preset.grid,
            avatarBg: preset.bg,
            slapCount: 0,
            slapIntensity: 3,
            iqEstimate: 3,
            relationship: 'friend' as const,
            sticker,
          };
      const payload = {
        ...base,
        body: body.trim().slice(0, MAX_BODY_LENGTH),
        answers: promptAnswers,
      };

      if (editing) {
        await updateNoteAtomic(editing.note.id, payload);
        onSaved(editing.note.id, true);
      } else {
        const receipt = await createNoteAtomic(payload);
        setCelebration({
          displayName: receipt.displayName,
          isAnonymous: receipt.isAnonymous,
          unlockAtMs: receipt.unlockAtMs,
          avatarGrid: preset.grid,
          avatarBg: preset.bg,
          accentColor: ACCENT_BY_CATEGORY[category],
          slapCount: 0,
          slapIntensity: 3,
          iqEstimate: 3,
          relationship: 'friend',
        });
        setBody('');
        setAnswers({});
        setPromptErrors(false);
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Ignore.
        }
        setSticker(null);
        setIdeaOpen(false);
        buzz(16);
        onSaved(receipt.noteId, false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send your note. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldError(null);
    if (formLocked) {
      setErrorMsg('This note is already open. Changes can’t be saved now.');
      return;
    }
    const trimmedBody = body.trim();
    if (trimmedBody.length === 0) {
      setFieldError('body');
      setErrorMsg('Write a message first. Even one line works.');
      document.getElementById('note-body')?.focus();
      return;
    }
    const missingRequired = prompts.filter(
      (prompt) => prompt.required && (answers[prompt.id] ?? '').trim().length === 0
    );
    if (missingRequired.length > 0) {
      setPromptErrors(true);
      setErrorMsg(
        missingRequired.length === 1
          ? 'Answer the required question before sending.'
          : 'Answer the required questions before sending.'
      );
      const first = missingRequired[0];
      const anchor = document.getElementById(`prompt-${first.id}`);
      anchor?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const target =
        first.kind === 'text'
          ? (document.getElementById(`prompt-input-${first.id}`) as HTMLElement | null)
          : (anchor?.querySelector('button') as HTMLElement | null);
      target?.focus({ preventScroll: true });
      return;
    }
    if (editing) {
      void sendNote();
      return;
    }
    setKnockOpen(true);
  };

  const sendThroughDoor = () => {
    setKnockOpen(false);
    void sendNote();
  };

  const heading = celebration && !disabledReason && targetLoaded
    ? 'Sent & live.'
    : editing
      ? 'Tweak your sent note.'
      : recipientName
        ? `Write a note for ${recipientName}.`
        : 'Write a note.';
  const showNameSkeleton = !targetLoaded && !celebration && !editing && !recipientName;
  const subheading = editing
    ? 'Change the message or answers. It opens the same way.'
    : 'Write it, roll an avatar, and send. It’s readable the moment you’re done.';

  const questionsStep = editing ? '02' : '03';
  const categoryLabel = CATEGORY_TABS.find((item) => item.id === category)?.label ?? 'Cute';
  const promptCount = prompts.length;

  return (
    <section
      ref={sectionRef}
      id="write"
      data-surface="paper"
      className="writer-canvas border-b-2 border-[#0A0A0A] py-10 md:py-14 px-5 md:px-7"
    >
      <div className="max-w-[960px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 md:pb-7 border-b border-[#0A0A0A]">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {editing ? (
                <span className="inline-flex items-center px-2.5 py-1 border border-[#0A0A0A] bg-[#0A0A0A] text-[var(--sodium)] text-[11px] font-bold uppercase tracking-[0.14em]">
                  Editing note
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center px-2.5 py-1 border border-[#0A0A0A] bg-[var(--sodium)] text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]">
                    Anonymous note
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 border border-[#0A0A0A]/25 bg-[#FFFFFF]/70 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0A0A0A]/70">
                    No account needed
                  </span>
                  {!celebration && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#0A0A0A] bg-[#FFFFFF] text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {promptCount > 0
                        ? `${promptCount} quick question${promptCount === 1 ? '' : 's'}`
                        : 'Message + avatar'}
                    </span>
                  )}
                </>
              )}
            </div>
            <h1
              className="text-3xl md:text-5xl font-semibold tracking-tight text-[#0A0A0A] balance"
              aria-label={showNameSkeleton ? 'Write a note' : undefined}
            >
              {showNameSkeleton ? (
                <span aria-hidden="true">
                  Write a note for{' '}
                  <span className="inline-block h-[0.82em] w-24 md:w-32 align-baseline bg-[#0A0A0A]/15 animate-pulse" />
                  .
                </span>
              ) : (
                heading
              )}
            </h1>
            <p className="mt-3 text-sm md:text-base text-[#0A0A0A]/70 max-w-2xl">{subheading}</p>
          </div>
          {editing && !celebration && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="btn-secondary btn-sm self-start md:self-auto"
            >
              Cancel edit
            </button>
          )}
        </div>

        {!targetLoaded ? (
          <div className="pt-10 flex items-center gap-3 text-sm text-[#0A0A0A]/70">
            <span className="inline-block w-3 h-3 bg-[#0A0A0A] animate-pulse" aria-hidden="true" />
            Loading this page…
          </div>
        ) : disabledReason ? (
          <div className="pt-8">
            <div className="pop-card p-6 md:p-8 max-w-2xl">
              <h3 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#0A0A0A]">
                The owner of this link isn’t taking notes right now.
              </h3>
              <p className="text-sm md:text-base text-[#0A0A0A]/75 mt-2">
                Check back later.
              </p>
            </div>
          </div>
        ) : celebration ? (
          <div className="pt-8">
            <CelebrateSend
              recipientName={recipientName}
              receipt={celebration}
              onWriteAnother={handleReset}
            />
          </div>
        ) : (
          <form id="note-form" onSubmit={handleSubmit} noValidate className="pt-7 flex flex-col gap-4">
            {editing && formLocked && (
              <div className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium text-[#0A0A0A]">
                This note is already open. Changes can’t be saved now.
              </div>
            )}

            {/* 01 — message */}
            <section aria-labelledby="step-message" className="pop-card p-5 md:p-6 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <span className="step-badge shrink-0" aria-hidden="true">
                  01
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="note-body"
                      id="step-message"
                      className="text-lg md:text-xl font-semibold tracking-tight text-[#0A0A0A]"
                    >
                      Your message
                    </label>
                    <span className="text-xs font-semibold text-[#0A0A0A]/70 tnum shrink-0">
                      {body.length} / {MAX_BODY_LENGTH}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs md:text-sm text-[#0A0A0A]/70">
                    It opens as soon as you send it.
                  </p>
                </div>
              </div>
              <textarea
                id="note-body"
                maxLength={MAX_BODY_LENGTH}
                rows={7}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                  if (fieldError) setFieldError(null);
                }}
                aria-invalid={fieldError === 'body'}
                placeholder={`Hey ${recipientName}, I still remember the time…`}
                className="field message-field p-4 resize-y min-h-[190px]"
              />
              {fieldError === 'body' && (
                <p className="text-xs font-bold text-[#C82828]">
                  Write a message first. Even one line works.
                </p>
              )}
              {!editing && body.trim().length === 0 && (
                <div>
                  {!ideaOpen ? (
                    <button
                      type="button"
                      onClick={() => setIdeaOpen(true)}
                      disabled={submitting}
                      aria-expanded={false}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A0A0A] underline underline-offset-2 hover:text-[#0A0A0A]/70 disabled:opacity-50 cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Give me an idea</span>
                    </button>
                  ) : (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Idea starters"
                    >
                      <span className="text-[11px] font-semibold text-[#0A0A0A]/70">
                        Start with:
                      </span>
                      {IDEA_GROUPS.map((group) => (
                        <button
                          key={group.id}
                          type="button"
                          onClick={() => pickIdea(group)}
                          disabled={submitting}
                          className="h-8 px-2.5 border border-[#0A0A0A] bg-[#FFFFFF] text-[11px] font-bold text-[#0A0A0A] hover:bg-[var(--sodium)] disabled:opacity-50 cursor-pointer"
                        >
                          {group.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIdeaOpen(false)}
                        aria-label="Hide idea starters"
                        className="inline-flex h-8 w-8 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] hover:bg-[#F4F4F5] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="pixel-progress" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.min(100, Math.round((body.length / MAX_BODY_LENGTH) * 100))}%`,
                  }}
                />
              </div>

            </section>

            {/* 02 — avatar category + randomize (hidden while editing: the rules freeze avatars) */}
            {!editing && (
              <section
                aria-labelledby="step-avatar"
                className="pop-card p-5 md:p-6 flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={randomize}
                      disabled={spinning || submitting}
                      aria-label="Tap to roll another avatar"
                      title="Tap to roll another"
                      className="relative block h-[104px] w-[104px] border-2 border-[#0A0A0A] cursor-pointer disabled:cursor-default focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--blue)]"
                    >
                      <span
                        key={spinning ? 'slot-reel' : `${preset.id}-${preset.grid}`}
                        className={`${spinning ? 'slot-reel' : 'pop-in'} block h-full w-full`}
                        aria-busy={spinning}
                      >
                        <PixelAvatarCanvas
                          grid={preset.grid}
                          bg={preset.bg}
                          label={`${preset.label} avatar`}
                          className="w-full h-full block avatar-blink"
                        />
                      </span>
                      {sticker && (
                        <span className="pointer-events-none absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[2px_2px_0_#0A0A0A]">
                          <PixelSticker id={sticker} className="w-4 h-4" />
                        </span>
                      )}
                    </button>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="step-badge shrink-0" aria-hidden="true">
                        02
                      </span>
                      <h3
                        id="step-avatar"
                        className="text-lg md:text-xl font-semibold tracking-tight text-[#0A0A0A]"
                      >
                        Pick an avatar
                      </h3>
                    </div>
                    <p className="mt-1 text-xs md:text-sm text-[#0A0A0A]/70">
                      Choose a category, then roll or tap the avatar.
                    </p>
                    <div
                      className="mt-3 flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Avatar category"
                    >
                      {CATEGORY_TABS.map((tab) => {
                        const selected = category === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => chooseCategory(tab.id)}
                            className="h-9 px-3 border border-[#0A0A0A] text-xs font-bold cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0"
                            style={{
                              backgroundColor: selected ? '#0A0A0A' : '#FFFFFF',
                              color: selected ? 'var(--sodium)' : '#0A0A0A',
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 border-t border-[#0A0A0A]/20 pt-3">
                  <button
                    type="button"
                    onClick={randomize}
                    disabled={spinning}
                    className="btn-primary btn-sm"
                  >
                    <Shuffle className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{spinning ? 'Rolling…' : 'Randomize'}</span>
                  </button>
                  <span className="text-xs text-[#0A0A0A]/70" aria-live="polite">
                    {spinning ? (
                      'Rolling a new look…'
                    ) : (
                      <>
                        {categoryLabel} ·{' '}
                        <strong className="font-semibold text-[#0A0A0A]">{preset.label}</strong>
                      </>
                    )}
                  </span>
                </div>
                {!editing && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#0A0A0A]/20 pt-3">
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A]/70">
                      Sticker
                    </span>
                    <button
                      type="button"
                      aria-pressed={sticker === null}
                      onClick={() => setSticker(null)}
                      className={`h-9 px-2.5 border text-[11px] font-bold cursor-pointer ${
                        sticker === null
                          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-[var(--sodium)]'
                          : 'border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A]'
                      }`}
                    >
                      None
                    </button>
                    {STICKER_IDS.map((id) => {
                      const selected = sticker === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSticker(selected ? null : id)}
                          aria-pressed={selected}
                          aria-label={`${STICKER_LABELS[id]} sticker`}
                          title={`${STICKER_LABELS[id]} sticker`}
                          className={`inline-flex h-9 w-9 items-center justify-center border cursor-pointer ${
                            selected
                              ? 'border-2 border-[#0A0A0A] bg-[var(--sodium)]'
                              : 'border-[#0A0A0A] bg-[#FFFFFF]'
                          }`}
                        >
                          <PixelSticker id={id} className="w-5 h-5" />
                        </button>
                      );
                    })}
                    <span className="text-xs text-[#0A0A0A]/70">Optional</span>
                  </div>
                )}
              </section>
            )}

            {/* Optional reader-defined questions — only rendered when the reader added some */}
            {prompts.length > 0 && (
              <section
                aria-labelledby="step-prompts"
                className="pop-card p-5 md:p-6 flex flex-col gap-5"
              >
                <div className="flex items-start gap-3">
                  <span className="step-badge shrink-0" aria-hidden="true">
                    {questionsStep}
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="step-prompts"
                      className="text-lg md:text-xl font-semibold tracking-tight text-[#0A0A0A]"
                    >
                      A few quick questions from {recipientName}
                    </h3>
                    <p className="mt-0.5 text-xs md:text-sm text-[#0A0A0A]/70">
                      Required ones are marked. The rest are optional.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-6">
                  {prompts.map((prompt, promptIndex) => {
                    const value = answers[prompt.id] ?? '';
                    const showError =
                      promptErrors && prompt.required && value.trim().length === 0;
                    return (
                      <fieldset
                        key={prompt.id}
                        id={`prompt-${prompt.id}`}
                        className="flex flex-col gap-2.5 min-w-0"
                      >
                        <legend className="sr-only">{prompt.question}</legend>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#0A0A0A] bg-[#F3ACF0] text-[10px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                            {prompt.kind === 'poll' ? (
                              <BarChart3 className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <MessageSquareText className="w-3 h-3" aria-hidden="true" />
                            )}
                            {prompt.kind === 'poll' ? 'Poll' : 'Short answer'}
                          </span>
                          <span
                            className={`px-2 py-0.5 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wide ${
                              prompt.required
                                ? 'bg-[#FFE17D] text-[#0A0A0A]'
                                : 'bg-[#F4F4F5] text-[#0A0A0A]/70'
                            }`}
                          >
                            {prompt.required ? 'Required' : 'Optional'}
                          </span>
                          <span className="ml-auto text-[11px] font-semibold text-[#0A0A0A]/70 tnum">
                            {promptIndex + 1}/{prompts.length}
                          </span>
                        </div>
                        <p className="text-sm md:text-base font-semibold text-[#0A0A0A] break-words">
                          {prompt.question}
                        </p>
                        {prompt.kind === 'poll' ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {prompt.options.map((option) => {
                              const selected = value === option;
                              return (
                                <button
                                  key={option}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => setAnswer(prompt.id, selected ? '' : option)}
                                  className="min-h-11 px-3 py-2 border border-[#0A0A0A] text-sm font-semibold text-left transition-transform hover:-translate-y-0.5 active:translate-y-0"
                                  style={{
                                    backgroundColor: selected ? '#0A0A0A' : '#FFFFFF',
                                    color: selected ? 'var(--sodium)' : '#0A0A0A',
                                  }}
                                >
                                  {option}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <textarea
                              id={`prompt-input-${prompt.id}`}
                              rows={2}
                              maxLength={MAX_TEXT_ANSWER}
                              value={value}
                              aria-invalid={showError}
                              onChange={(e) => setAnswer(prompt.id, e.target.value)}
                              placeholder="Type your answer…"
                              className="field p-3 text-base resize-y min-h-[72px]"
                            />
                            <span className="text-[11px] text-[#0A0A0A]/70 text-right tnum">
                              {value.length}/{MAX_TEXT_ANSWER}
                            </span>
                          </div>
                        )}
                        {showError && (
                          <p className="text-xs font-bold text-[#C82828]">
                            {prompt.kind === 'poll'
                              ? 'Pick one option to continue.'
                              : 'Write a short answer to continue.'}
                          </p>
                        )}
                      </fieldset>
                    );
                  })}
                </div>
              </section>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="border-2 border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-semibold text-[#0A0A0A]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || formLocked}
                className="btn-primary justify-center sm:min-w-[220px]"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {formLocked
                    ? 'Note is open'
                    : submitting
                      ? 'Sending...'
                      : editing
                        ? 'Save changes'
                        : 'Send note'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={submitting || Boolean(celebration)}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0A0A0A]/70 hover:text-[#0A0A0A] underline underline-offset-2 disabled:opacity-50"
              >
                {editing ? 'Discard edit' : 'Clear note'}
              </button>
              <span className="sm:ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A]/70">
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                Opens instantly
              </span>
            </div>
          </form>
        )}
      </div>

      {knockOpen && !editing && !celebration && (
        <KnockDoor
          recipientName={recipientName}
          avatarGrid={preset.grid}
          avatarBg={preset.bg}
          sending={submitting}
          onSend={sendThroughDoor}
          onSkip={sendThroughDoor}
          onClose={() => setKnockOpen(false)}
        />
      )}
    </section>
  );
}
