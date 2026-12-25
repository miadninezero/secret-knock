import { useState, type FormEvent } from 'react';
import { KeyRound, Link2, LogIn, ShieldCheck } from 'lucide-react';
import { type InboxSettingsInput } from '../lib/inboxes';
import { DEFAULT_UNLOCK_MS } from '../lib/sealTime';
import { THEME_OPTIONS, type ThemeId } from '../lib/themes';
import { InboxSetupFields } from './InboxSetupFields';

interface ReaderAccessProps {
  activeThemeId: ThemeId;
  onChangeTheme: (themeId: ThemeId) => void;
  onCreateInbox: (settings: InboxSettingsInput) => Promise<void>;
  onRestoreWithKey: (rawKey: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
}

/**
 * Signed-out state. Two independent ways in:
 * - Google: the inbox follows the Google account (sign in again anywhere = same inbox).
 * - Guest: a key is generated and cached here; pasting it anywhere restores the inbox.
 */
export function ReaderAccess({
  activeThemeId,
  onChangeTheme,
  onCreateInbox,
  onRestoreWithKey,
  onGoogleSignIn,
}: ReaderAccessProps) {
  const [mode, setMode] = useState<'create' | 'restore'>('create');
  const [draft, setDraft] = useState<InboxSettingsInput>({
    displayName: '',
    themeId: activeThemeId,
    unlockAtMs: DEFAULT_UNLOCK_MS,
    anonymityMode: 'always_anonymous',
    timerMode: 'instant',
  });
  const [creating, setCreating] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [restoreInput, setRestoreInput] = useState<string>('');
  const [restoring, setRestoring] = useState<boolean>(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const [googleBusy, setGoogleBusy] = useState<boolean>(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const demoMode = import.meta.env.VITE_DEMO_MODE === '1';

  const handleGoogle = async () => {
    setGoogleError(null);
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (draft.displayName.trim().length === 0) {
      setCreateError('Add the name your friends will see on the page.');
      return;
    }
    setCreating(true);
    try {
      await onCreateInbox(draft);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create your inbox.');
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = async (e: FormEvent) => {
    e.preventDefault();
    setRestoreError(null);
    setRestoring(true);
    try {
      await onRestoreWithKey(restoreInput);
      setRestoreInput('');
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Could not restore with that key.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="mt-10 flex flex-col gap-6">
      {demoMode && (
        <div className="border-2 border-[#0A0A0A] bg-[#FFE17D] p-5 md:p-6 text-sm leading-relaxed text-[#0A0A0A] shadow-[4px_4px_0_#0A0A0A]">
          <strong>Demo mode.</strong> Google sign-in is disabled in this hosted demo. Use{' '}
          <strong>Restore key</strong> with the demo key you were given, or create a fresh inbox
          under <strong>New inbox</strong>. Data lives in a temporary local emulator and may reset.
        </div>
      )}

      {/* Google */}
      {!demoMode && (
      <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[6px_6px_0_#0A0A0A] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="max-w-2xl flex items-start gap-4">
          <span
            className="hidden sm:inline-flex w-12 h-12 shrink-0 items-center justify-center border-2 border-[#0A0A0A] bg-[var(--sodium)]"
            aria-hidden="true"
          >
            <LogIn className="w-5 h-5 text-[#0A0A0A]" />
          </span>
          <div>
            <div className="inline-flex items-center gap-2 border border-[#0A0A0A] bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-bold mb-3">
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>FASTEST · WITH AN ACCOUNT</span>
            </div>
            <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
              Continue with Google.
            </h3>
            <p className="text-sm md:text-base text-[#0A0A0A]/75 mt-2">
              Your inbox is tied to your Google account, so signing in again on another browser or
              phone brings it back — nothing to save. New here? It creates your inbox in the next
              step.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 shrink-0 md:items-end">
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => void handleGoogle()}
            className="btn-primary whitespace-nowrap"
          >
            <span>{googleBusy ? 'Opening Google…' : 'Continue with Google'}</span>
          </button>
          {googleError && (
            <div
              role="alert"
              className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium max-w-md"
            >
              {googleError}
            </div>
          )}
        </div>
      </div>

      )}

      {/* Guest: create or restore */}
      <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[6px_6px_0_#0A0A0A]">
        <div
          role="tablist"
          aria-label="Guest inbox"
          className="grid grid-cols-2 border-b-2 border-[#0A0A0A]"
        >
          <button
            type="button"
            role="tab"
            id="guest-tab-create"
            aria-selected={mode === 'create'}
            aria-controls="guest-panel-create"
            onClick={() => setMode('create')}
            className={`flex items-center justify-center gap-2 h-14 px-3 text-sm font-bold tracking-tight transition-colors cursor-pointer ${
              mode === 'create'
                ? 'bg-[#0A0A0A] text-[var(--sodium)]'
                : 'bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F4F4F5]'
            }`}
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>New inbox</span>
          </button>
          <button
            type="button"
            role="tab"
            id="guest-tab-restore"
            aria-selected={mode === 'restore'}
            aria-controls="guest-panel-restore"
            onClick={() => setMode('restore')}
            className={`flex items-center justify-center gap-2 h-14 px-3 text-sm font-bold tracking-tight border-l-2 border-[#0A0A0A] transition-colors cursor-pointer ${
              mode === 'restore'
                ? 'bg-[#0A0A0A] text-[var(--sodium)]'
                : 'bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F4F4F5]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Restore key</span>
          </button>
        </div>

        <div className="p-6 md:p-8">
          {mode === 'create' ? (
            <div
              className="sheet-in grid lg:grid-cols-[minmax(0,1fr)_290px] gap-8 items-start"
              role="tabpanel"
              id="guest-panel-create"
              aria-labelledby="guest-tab-create"
            >
              <form onSubmit={handleCreate} className="flex flex-col gap-6 min-w-0">
                <div>
                  <div className="inline-flex items-center gap-2 border border-[#0A0A0A] bg-[var(--sodium)] px-2.5 py-1 text-[11px] font-bold mb-3">
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>GUEST · NO EMAIL, NO ACCOUNT</span>
                  </div>
                  <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                    Sign up as a guest.
                  </h3>
                  <p className="text-sm md:text-base text-[#0A0A0A]/75 mt-2">
                    We generate a private key, keep it in this browser, and give you a link to
                    share. Paste that key on another browser or phone and your inbox, settings and
                    notes come back.
                  </p>
                </div>

                <InboxSetupFields
                  draft={draft}
                  onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
                  onThemePreview={onChangeTheme}
                  disabled={creating}
                  idPrefix="create"
                />

                {createError && (
                  <div
                    role="alert"
                    className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium"
                  >
                    {createError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={creating} className="btn-primary">
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{creating ? 'Creating your key…' : 'Create inbox & generate key'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#0A0A0A]/65 leading-relaxed -mt-2">
                  Every note opens the moment it is sent — there’s no countdown. Add polls or
                  questions to your link afterwards in <strong>Link settings</strong>.
                </p>
              </form>

              <aside className="border-2 border-[#0A0A0A] bg-[#F4F4F5] p-5 flex flex-col gap-3">
                <span className="inline-block self-start px-2 py-1 border border-[#0A0A0A] bg-[#FFFFFF] text-[10px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                  Guest key 101
                </span>
                <h4 className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                  One key. Every device.
                </h4>
                <ul className="flex flex-col gap-2 text-xs text-[#0A0A0A]/75 leading-relaxed">
                  <li className="flex gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 bg-[#0A0A0A] shrink-0" aria-hidden="true" />
                    <span>The key is cached in this browser, so you stay signed in.</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 bg-[#0A0A0A] shrink-0" aria-hidden="true" />
                    <span>Copy it or download the backup when your inbox opens.</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 bg-[#0A0A0A] shrink-0" aria-hidden="true" />
                    <span>Paste it under “Restore key” to get everything back.</span>
                  </li>
                </ul>
                <p className="text-[11px] font-semibold text-[#0A0A0A] border-t border-[#0A0A0A]/20 pt-3">
                  Lost key = lost inbox. There is no email reset.
                </p>
              </aside>
            </div>
          ) : (
            <div
              className="sheet-in grid lg:grid-cols-[minmax(0,1fr)_290px] gap-8 items-start"
              role="tabpanel"
              id="guest-panel-restore"
              aria-labelledby="guest-tab-restore"
            >
              <form onSubmit={handleRestore} className="flex flex-col gap-5 min-w-0">
                <div>
                  <div className="inline-flex items-center gap-2 border border-[#0A0A0A] bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-bold mb-3">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>GUEST · ALREADY HAVE A KEY</span>
                  </div>
                  <h3 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                    Restore your guest inbox.
                  </h3>
                  <p className="text-sm md:text-base text-[#0A0A0A]/75 mt-2">
                    Paste the key you saved when you created the inbox. Your link, theme,
                    questions and every note come back exactly as they were.
                  </p>
                </div>

                <label className="flex flex-col gap-2">
                  <span className="text-sm font-semibold text-[#0A0A0A]">Reader key</span>
                  <input
                    type="text"
                    value={restoreInput}
                    onChange={(e) => setRestoreInput(e.target.value)}
                    placeholder="K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="field h-12 px-4 text-base tracking-widest font-semibold placeholder:tracking-normal placeholder:font-normal"
                  />
                  <span className="text-xs text-[#0A0A0A]/65">
                    Dashes and spaces are optional — case doesn&apos;t matter.
                  </span>
                </label>

                {restoreError && (
                  <div
                    role="alert"
                    className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium"
                  >
                    {restoreError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={restoring} className="btn-primary">
                    <span>{restoring ? 'Checking key…' : 'Restore with key'}</span>
                  </button>
                </div>
              </form>

              <aside className="border-2 border-[#0A0A0A] bg-[#F4F4F5] p-5 flex flex-col gap-3">
                <span className="inline-block self-start px-2 py-1 border border-[#0A0A0A] bg-[#FFFFFF] text-[10px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                  Where is my key?
                </span>
                <h4 className="text-lg font-semibold tracking-tight text-[#0A0A0A]">
                  It looks like this.
                </h4>
                <code className="block px-3 py-2 border border-[#0A0A0A] bg-[#FFFFFF] text-[11px] font-semibold tracking-wider text-[#0A0A0A] break-all">
                  K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA
                </code>
                <p className="text-xs text-[#0A0A0A]/75 leading-relaxed">
                  It’s the 25-character code from when you created the inbox, or the text file
                  you downloaded as a backup. You can also see it in{' '}
                  <strong>My inbox → Your reader key</strong>.
                </p>
              </aside>
            </div>
          )}

          {/* Theme preview (the create tab already has its own theme picker) */}
          {mode === 'restore' && (
            <div className="border-t border-[#0A0A0A]/20 pt-4 mt-6">
              <p className="text-xs font-semibold text-[#0A0A0A] mb-2">Preview theme</p>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={activeThemeId === t.id}
                    onClick={() => onChangeTheme(t.id)}
                    className="h-8 px-2.5 border border-[#0A0A0A] text-xs font-bold cursor-pointer transition-transform hover:-translate-y-0.5"
                    style={{
                      backgroundColor: activeThemeId === t.id ? '#0A0A0A' : '#FFFFFF',
                      color: activeThemeId === t.id ? t.surface : '#0A0A0A',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
