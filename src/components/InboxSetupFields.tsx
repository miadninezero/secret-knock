import type { InboxSettingsInput } from '../lib/inboxes';
import { MAX_RECIPIENT_NAME } from '../lib/notes';
import { THEME_OPTIONS, type ThemeId } from '../lib/themes';

interface InboxSetupFieldsProps {
  draft: InboxSettingsInput;
  onChange: (patch: Partial<InboxSettingsInput>) => void;
  onThemePreview?: (themeId: ThemeId) => void;
  disabled?: boolean;
  idPrefix: string;
}

/** Shared create-form fields: name and writer theme. Every note is anonymous and instant. */
export function InboxSetupFields({
  draft,
  onChange,
  onThemePreview,
  disabled = false,
  idPrefix: _idPrefix,
}: InboxSetupFieldsProps) {
  void _idPrefix;
  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-[#0A0A0A]">Your name</span>
        <input
          type="text"
          maxLength={MAX_RECIPIENT_NAME}
          disabled={disabled}
          value={draft.displayName}
          onChange={(e) => onChange({ displayName: e.target.value })}
          placeholder="Your name"
          className="h-12 px-4 border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] text-base placeholder:text-[#0A0A0A]/40"
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-[#0A0A0A]">Theme for your writers</span>
        <div className="flex flex-wrap gap-2">
          {THEME_OPTIONS.map((t) => {
            const selected = draft.themeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => {
                  onChange({ themeId: t.id });
                  onThemePreview?.(t.id);
                }}
                className="h-10 px-3 border border-[#0A0A0A] text-xs font-bold flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: selected ? t.surface : '#FFFFFF',
                  outline: selected ? '2px solid #0A0A0A' : 'none',
                  outlineOffset: selected ? '-2px' : '0',
                }}
              >
                <span
                  className="w-3 h-3 border border-[#0A0A0A]"
                  style={{ backgroundColor: t.surface }}
                  aria-hidden="true"
                />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

    </>
  );
}
