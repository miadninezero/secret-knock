import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, ListChecks, Palette, Pause, UserRound } from 'lucide-react';
import type { InboxConfig } from '../lib/inboxes';
import type { PromptDef } from '../lib/prompts';
import { PromptBuilder } from './PromptBuilder';
import { MAX_RECIPIENT_NAME, sanitizeRecipientName } from '../lib/notes';
import { THEME_OPTIONS, type ThemeId } from '../lib/themes';

interface LinkPatch {
  displayName?: string;
  themeId?: ThemeId;
  prompts?: PromptDef[];
  paused?: boolean;
}

interface LinkSettingsProps {
  inbox: InboxConfig;
  onPatch: (updates: LinkPatch) => Promise<void>;
  onCopyInvite: () => void;
  copied: boolean;
}

function Row({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-3 lg:gap-6 py-5 border-b border-[#0A0A0A]/20 last:border-b-0">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0" aria-hidden="true">
          {icon}
        </span>
        <div>
          <div className="text-sm font-bold text-[#0A0A0A]">{title}</div>
          {hint && <div className="text-xs text-[#0A0A0A]/70 mt-0.5 leading-relaxed">{hint}</div>}
        </div>
      </div>
      <div className="flex flex-col gap-2 lg:items-start">{children}</div>
    </div>
  );
}

/** Everything the reader can customise about their link: name, theme and questions. */
export function LinkSettings({
  inbox,
  onPatch,
  onCopyInvite,
  copied,
}: LinkSettingsProps) {
  const [nameDraft, setNameDraft] = useState<string>(inbox.displayName);

  // Keep drafts in sync when the server echoes new values (or the inbox reloads).
  useEffect(() => setNameDraft(inbox.displayName), [inbox.displayName]);

  const saveName = () => {
    const cleaned = sanitizeRecipientName(nameDraft);
    setNameDraft(cleaned);
    if (cleaned !== inbox.displayName) void onPatch({ displayName: cleaned });
  };

  return (
    <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b-2 border-[#0A0A0A]">
        <div>
          <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">Link settings</h3>
          <p className="text-sm text-[#0A0A0A]/70 mt-1">
            Everything here changes what friends see when they open your link.
          </p>
        </div>
        <button type="button" onClick={onCopyInvite} className="btn-primary btn-sm">
          {copied ? (
            <Check className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Copy className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{copied ? 'Link copied' : 'Copy invite link'}</span>
        </button>
      </div>

      <Row
        icon={<UserRound className="w-4 h-4" />}
        title="Name on the link"
        hint="Shown to writers as “Write a note for …”"
      >
        <input
          type="text"
          maxLength={MAX_RECIPIENT_NAME}
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          aria-label="Your name shown to writers"
          className="h-11 w-full max-w-xs px-3 border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] font-semibold"
        />
      </Row>

      <Row
        icon={<Palette className="w-4 h-4" />}
        title="Writer theme"
        hint="The colour palette friends get when they open your link."
      >
        <div className="flex flex-wrap gap-2">
          {THEME_OPTIONS.map((t) => {
            const selected = inbox.themeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={() => void onPatch({ themeId: t.id })}
                className="h-9 px-2.5 border border-[#0A0A0A] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: selected ? '#0A0A0A' : '#FFFFFF',
                  color: selected ? t.surface : '#0A0A0A',
                }}
              >
                <span
                  className="w-2.5 h-2.5 border border-current"
                  style={{ backgroundColor: t.surface }}
                  aria-hidden="true"
                />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </Row>

      <Row
        icon={<Pause className="w-4 h-4" />}
        title="Pause my link"
        hint="Keep the link live but stop new notes until you turn it back on."
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={inbox.paused}
            aria-label="Pause my link"
            onClick={() => void onPatch({ paused: !inbox.paused })}
            className="inline-flex h-10 items-center gap-2.5 border border-[#0A0A0A] bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] cursor-pointer"
          >
            <span
              className={`inline-flex h-5 w-10 items-center border border-[#0A0A0A] p-0.5 ${
                inbox.paused ? 'bg-[#0A0A0A]' : 'bg-[#22C98A]'
              }`}
              aria-hidden="true"
            >
              <span
                className={`block h-3.5 w-3.5 bg-[#FFFFFF] transition-transform duration-150 ${
                  inbox.paused ? 'translate-x-[18px]' : 'translate-x-0'
                }`}
              />
            </span>
            <span>{inbox.paused ? 'Paused' : 'Accepting notes'}</span>
          </button>
          {inbox.paused && (
            <span className="text-xs font-semibold text-[#0A0A0A]/70">
              Writers see a paused message until you resume.
            </span>
          )}
        </div>
      </Row>

      <Row
        icon={<ListChecks className="w-4 h-4" />}
        title="Questions & polls"
        hint="Add prompts writers answer with their note. Polls let them pick one option; short answers let them write up to 200 characters."
      >
        <PromptBuilder
          prompts={inbox.prompts}
          onSave={async (next) => {
            await onPatch({ prompts: next });
          }}
        />
      </Row>

    </div>
  );
}
