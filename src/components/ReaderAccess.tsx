import { useState, type FormEvent } from 'react';
import { KeyRound, LogIn, ShieldCheck } from 'lucide-react';
import type { InboxSettingsInput } from '../lib/inboxes';
import { DEFAULT_UNLOCK_MS } from '../lib/sealTime';
import { DEFAULT_THEME_ID } from '../lib/themes';

const MAX_NAME_LENGTH = 30;

interface ReaderAccessProps {
  onCreateInbox: (settings: InboxSettingsInput) => Promise<void>;
  onRestoreWithKey: (rawKey: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
}

/**
 * Signed-out state. Guest inbox comes first (create or restore with a key), with
 * Google sign in as the secondary option. New inboxes start on the default theme;
 * the reader can change it later from Link settings.
 */
export function ReaderAccess({
  onCreateInbox,
  onRestoreWithKey,
  onGoogleSignIn,
}: ReaderAccessProps) {
  const [mode, setMode] = useState<'create' | 'restore'>('create');
  const [name, setName] = useState<string>('');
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
      setGoogleError(err instanceof Error ? err.message : 'Google sign in failed. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const displayName = name.trim();
    if (displayName.length === 0) {
      setCreateError('Add the name your friends will see on the page.');
      return;
    }
    setCreating(true);
    try {
      await onCreateInbox({
        displayName,
        themeId: DEFAULT_THEME_ID,
        unlockAtMs: DEFAULT_UNLOCK_MS,
        anonymityMode: 'always_anonymous',
        timerMode: 'instant',
      });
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
    <div className="mt-8 flex flex-col gap-5">
      {demoMode && (
        <div className="border-2 border-[#0A0A0A] bg-[#FFE17D] p-5 md:p-6 text-sm leading-relaxed text-[#0A0A0A] shadow-[4px_4px_0_#0A0A0A]">
          <strong>Demo mode.</strong> Google sign in is disabled in this hosted demo. Use{' '}
          <strong>Restore key</strong> with the demo key you were given, or create a fresh inbox
          under <strong>Create inbox</strong>. Data lives in a temporary local emulator and may
          reset.
        </div>
      )}

      {/* Guest: create or restore — the primary route */}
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
            <span>Create inbox</span>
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

        <div className="p-6 md:p-7">
          {mode === 'create' ? (
            <form
              onSubmit={handleCreate}
              role="tabpanel"
              id="guest-panel-create"
              aria-labelledby="guest-tab-create"
              className="flex flex-col gap-4"
            >
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-[#0A0A0A]">Your name</span>
                <input
                  type="text"
                  maxLength={MAX_NAME_LENGTH}
                  disabled={creating}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="Your name"
                  className="field h-12 px-4 text-base placeholder:text-[#0A0A0A]/65"
                />
              </label>

              {createError && (
                <div
                  role="alert"
                  className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium"
                >
                  {createError}
                </div>
              )}

              <div>
                <button type="submit" disabled={creating} className="btn-primary">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{creating ? 'Creating your inbox…' : 'Create inbox'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleRestore}
              role="tabpanel"
              id="guest-panel-restore"
              aria-labelledby="guest-tab-restore"
              className="flex flex-col gap-4"
            >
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
              </label>

              {restoreError && (
                <div
                  role="alert"
                  className="border border-[#0A0A0A] bg-[#FF5A5A] px-4 py-3 text-sm font-medium"
                >
                  {restoreError}
                </div>
              )}

              <div>
                <button type="submit" disabled={restoring} className="btn-primary">
                  <span>{restoring ? 'Checking key…' : 'Restore inbox'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Google — secondary option below the guest form */}
      {!demoMode && (
        <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[6px_6px_0_#0A0A0A] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
              Continue with Google
            </h3>
            <p className="text-sm text-[#0A0A0A]/70 mt-1">
              Use your Google account to get your inbox back on any device.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0 sm:items-end">
            <button
              type="button"
              disabled={googleBusy}
              onClick={() => void handleGoogle()}
              className="btn-secondary whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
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
    </div>
  );
}
