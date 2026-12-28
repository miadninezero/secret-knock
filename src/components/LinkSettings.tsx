import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, ListChecks, Palette, Pause, UserRound } from 'lucide-react';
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

type GroupId = 'share' | 'look' | 'ask' | 'pause';

function AccordionGroup({
  id,
  icon,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: GroupId;
  icon: ReactNode;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-2 border-[#0A0A0A] bg-[#FFFFFF]">
      <button
        type="button"
        id={`settings-tab-${id}`}
        aria-expanded={open}
        aria-controls={`settings-panel-${id}`}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#F4F4F5]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#0A0A0A] bg-[#FAFAFA]"
            aria-hidden="true"
          >
            {icon}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-[#0A0A0A]">{title}</span>
            <span className="block truncate text-xs text-[#0A0A0A]/70">{summary}</span>
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#0A0A0A] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          id={`settings-panel-${id}`}
          role="region"
          aria-labelledby={`settings-tab-${id}`}
          className="border-t-2 border-[#0A0A0A] p-4 md:p-5"
        >
          {children}
        </div>
      )}
    </section>
  );
}

/** Everything the reader can customise about their link, folded into four small groups. */
export function LinkSettings({
  inbox,
  onPatch,
  onCopyInvite,
  copied,
}: LinkSettingsProps) {
  const [nameDraft, setNameDraft] = useState<string>(inbox.displayName);
  const [openGroup, setOpenGroup] = useState<GroupId | null>('share');

  // Keep drafts in sync when the server echoes new values (or the inbox reloads).
  useEffect(() => setNameDraft(inbox.displayName), [inbox.displayName]);

  const saveName = () => {
    const cleaned = sanitizeRecipientName(nameDraft);
    setNameDraft(cleaned);
    if (cleaned !== inbox.displayName) void onPatch({ displayName: cleaned });
  };

  const themeLabel = THEME_OPTIONS.find((theme) => theme.id === inbox.themeId)?.label ?? 'Sodium';
  const promptCount = inbox.prompts.length;

  return (
    <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-[#0A0A0A]">
        <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">Link settings</h3>
        <button type="button" onClick={onCopyInvite} className="btn-primary btn-sm">
          {copied ? (
            <Check className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Copy className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{copied ? 'Link copied' : 'Copy invite link'}</span>
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <AccordionGroup
          id="share"
          icon={<UserRound className="w-4 h-4" />}
          title="Share"
          summary={`Name on link: ${inbox.displayName || 'Add your name'}`}
          open={openGroup === 'share'}
          onToggle={() => setOpenGroup((prev) => (prev === 'share' ? null : 'share'))}
        >
          <label
            htmlFor="settings-name"
            className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A]/70"
          >
            Name on the link
          </label>
          <input
            id="settings-name"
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
            className="mt-2 block h-11 w-full max-w-xs border border-[#0A0A0A] bg-[#FFFFFF] px-3 font-semibold text-[#0A0A0A]"
          />
          <p className="mt-2 text-xs text-[#0A0A0A]/70">
            Shown to writers as “Write a note for …”.
          </p>
        </AccordionGroup>

        <AccordionGroup
          id="look"
          icon={<Palette className="w-4 h-4" />}
          title="Look"
          summary={`Theme: ${themeLabel}`}
          open={openGroup === 'look'}
          onToggle={() => setOpenGroup((prev) => (prev === 'look' ? null : 'look'))}
        >
          <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A]/70">
            Writer theme
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {THEME_OPTIONS.map((t) => {
              const selected = inbox.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void onPatch({ themeId: t.id })}
                  className="flex h-9 cursor-pointer items-center gap-1.5 border border-[#0A0A0A] px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor: selected ? '#0A0A0A' : '#FFFFFF',
                    color: selected ? t.surface : '#0A0A0A',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 border border-current"
                    style={{ backgroundColor: t.surface }}
                    aria-hidden="true"
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[#0A0A0A]/70">
            The colour palette friends get when they open your link.
          </p>
        </AccordionGroup>

        <AccordionGroup
          id="ask"
          icon={<ListChecks className="w-4 h-4" />}
          title="Ask"
          summary={
            promptCount === 0
              ? 'No questions yet'
              : `${promptCount} question${promptCount === 1 ? '' : 's'} for writers`
          }
          open={openGroup === 'ask'}
          onToggle={() => setOpenGroup((prev) => (prev === 'ask' ? null : 'ask'))}
        >
          <PromptBuilder
            prompts={inbox.prompts}
            onSave={async (next) => {
              await onPatch({ prompts: next });
            }}
          />
        </AccordionGroup>

        <AccordionGroup
          id="pause"
          icon={<Pause className="w-4 h-4" />}
          title="Pause"
          summary={inbox.paused ? 'Paused' : 'Accepting notes'}
          open={openGroup === 'pause'}
          onToggle={() => setOpenGroup((prev) => (prev === 'pause' ? null : 'pause'))}
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={inbox.paused}
              aria-label="Pause my link"
              onClick={() => void onPatch({ paused: !inbox.paused })}
              className="inline-flex h-10 cursor-pointer items-center gap-2.5 border border-[#0A0A0A] bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A]"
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
          <p className="mt-2 text-xs text-[#0A0A0A]/70">
            Keep the link live but stop new notes until you turn it back on.
          </p>
        </AccordionGroup>
      </div>
    </div>
  );
}
