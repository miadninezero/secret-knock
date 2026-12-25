import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, Globe, ListChecks, Palette, UserRound } from 'lucide-react';
import type { InboxConfig } from '../lib/inboxes';
import type { PromptDef } from '../lib/prompts';
import { PromptBuilder } from './PromptBuilder';
import { MAX_RECIPIENT_NAME, sanitizeRecipientName } from '../lib/notes';
import { THEME_OPTIONS, type ThemeId } from '../lib/themes';

interface LinkPatch {
  displayName?: string;
  themeId?: ThemeId;
  prompts?: PromptDef[];
}

interface LinkSettingsProps {
  inbox: InboxConfig;
  saving: boolean;
  onPatch: (updates: LinkPatch) => Promise<void>;
  onCopyInvite: () => void;
  copied: boolean;
  defaultInboxId: string | null;
  onClaimDefault: () => Promise<void>;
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
  saving,
  onPatch,
  onCopyInvite,
  copied,
  defaultInboxId,
  onClaimDefault,
}: LinkSettingsProps) {
  const [nameDraft, setNameDraft] = useState<string>(inbox.displayName);
  const [claiming, setClaiming] = useState<boolean>(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Keep drafts in sync when the server echoes new values (or the inbox reloads).
  useEffect(() => setNameDraft(inbox.displayName), [inbox.displayName]);

  const isDefault = defaultInboxId === inbox.ownerUid;

  const saveName = () => {
    const cleaned = sanitizeRecipientName(nameDraft);
    setNameDraft(cleaned);
    if (cleaned !== inbox.displayName) void onPatch({ displayName: cleaned });
  };

  const handleClaim = async () => {
    setClaiming(true);
    setClaimError(null);
    try {
      await onClaimDefault();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Could not claim the default link.');
    } finally {
      setClaiming(false);
    }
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
          disabled={saving}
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
                disabled={saving}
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
        icon={<ListChecks className="w-4 h-4" />}
        title="Questions & polls"
        hint="Add prompts writers answer with their note. Polls let them pick one option; short answers let them write up to 200 characters."
      >
        <PromptBuilder
          prompts={inbox.prompts}
          saving={saving}
          onSave={async (next) => {
            await onPatch({ prompts: next });
          }}
        />
      </Row>

      <Row
        icon={<Globe className="w-4 h-4" />}
        title="Bare site URL"
        hint="Point the plain site address (no ?box=…) at this inbox so a link without parameters still works."
      >
        {isDefault ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold border border-[#0A0A0A] bg-[#22C98A] px-3 py-2">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>The bare site URL sends notes to this inbox.</span>
          </div>
        ) : defaultInboxId ? (
          <div className="text-xs font-medium border border-[#0A0A0A] bg-[#F4F4F5] px-3 py-2">
            Another reader already claimed the bare site URL. Share your <code>?box=</code> link
            instead.
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={claiming || saving}
              onClick={() => void handleClaim()}
              className="btn-secondary btn-sm"
            >
              <span>{claiming ? 'Claiming…' : 'Claim the bare site URL'}</span>
            </button>
            <p className="text-xs text-[#0A0A0A]/70">Only one reader can claim it, and it sticks.</p>
          </>
        )}
        {claimError && (
          <p className="text-xs font-medium text-[#0A0A0A] bg-[#FF5A5A] border border-[#0A0A0A] px-3 py-2">
            {claimError}
          </p>
        )}
      </Row>
    </div>
  );
}
