import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { formatReaderKey } from '../lib/keyIdentity';

interface KeyPanelProps {
  provider: 'google' | 'guest';
  email: string | null;
  readerKey: string | null;
  recipientName: string;
  linkUrl: string | null;
  onForget: () => Promise<void>;
}

/**
 * Explains how this reader gets back into the inbox.
 *
 * - Guest: the key is the whole account — cached in this browser, shown masked, backup offered.
 * - Google: the Google account is the way back; there is nothing to save.
 */
export function KeyPanel({
  provider,
  email,
  readerKey,
  recipientName,
  linkUrl,
  onForget,
}: KeyPanelProps) {
  const [revealed, setRevealed] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [confirmForget, setConfirmForget] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const handleCopy = async () => {
    if (!readerKey) return;
    try {
      await navigator.clipboard.writeText(formatReaderKey(readerKey));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: the key is still visible on screen.
    }
  };

  const handleDownload = () => {
    if (!readerKey) return;
    const lines = [
      'SECRET KNOCK · GUEST KEY',
      'Keep this private. Anyone with this key can open the inbox and its notes.',
      '',
      `Key:   ${formatReaderKey(readerKey)}`,
      `Inbox: ${recipientName}`,
      linkUrl ? `Link:  ${linkUrl}` : '',
      '',
      'Restore: open the site, go to "My inbox", choose "Restore with key" and paste the key.',
    ].filter(Boolean);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `secret-knock-key-${recipientName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'inbox'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleForget = async () => {
    setBusy(true);
    try {
      await onForget();
    } finally {
      setBusy(false);
      setConfirmForget(false);
    }
  };

  if (provider === 'google') {
    return (
      <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 inline-flex w-9 h-9 items-center justify-center border border-[#0A0A0A] bg-[var(--sodium)] shrink-0"
              aria-hidden="true"
            >
              <UserRound className="w-4.5 h-4.5" />
            </span>
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-[#0A0A0A] leading-tight">
                Signed in with Google
              </h3>
              <p className="text-xs text-[#0A0A0A]/70 mt-0.5">
                {email || 'Google account'}
                {' · '}
                no key needed, this inbox follows your Google account.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleForget()}
            className="btn-secondary btn-sm"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{busy ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
        <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
          Open this site on another browser or phone, choose <strong>Continue with Google</strong>,
          and you land straight back in this inbox with the same link, settings and notes.
        </p>
      </div>
    );
  }

  return (
    <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 inline-flex w-9 h-9 items-center justify-center border border-[#0A0A0A] bg-[var(--sodium)] shrink-0"
            aria-hidden="true"
          >
            <KeyRound className="w-4.5 h-4.5" />
          </span>
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-[#0A0A0A] leading-tight">
              Your guest key
            </h3>
            <p className="text-xs text-[#0A0A0A]/70 mt-0.5">
              Cached in this browser. Paste it on any other browser or phone to get this inbox back.
            </p>
          </div>
        </div>
        {readerKey && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            className="btn-secondary btn-sm"
          >
            {revealed ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{revealed ? 'Hide key' : 'Show key'}</span>
          </button>
        )}
      </div>

      {readerKey ? (
        <>
          <div className="border border-[#0A0A0A] bg-[#F4F4F5] px-4 py-3">
            <code
              className="block text-base sm:text-xl font-bold tracking-[0.14em] text-[#0A0A0A] break-all select-all"
              style={revealed ? undefined : { filter: 'blur(7px)', userSelect: 'none' }}
              aria-label={revealed ? 'Your guest key' : 'Guest key hidden'}
            >
              {formatReaderKey(readerKey)}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void handleCopy()} className="btn-primary btn-sm">
              {copied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Key copied' : 'Copy key'}</span>
            </button>
            <button type="button" onClick={handleDownload} className="btn-secondary btn-sm">
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download backup</span>
            </button>
            {confirmForget ? (
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleForget()}
                  className="btn-secondary btn-sm bg-[#FF5A5A]"
                >
                  {busy ? 'Forgetting…' : 'Yes, forget this browser'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmForget(false)}
                  className="btn-secondary btn-sm"
                >
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmForget(true)}
                className="btn-secondary btn-sm"
              >
                <span>Forget this browser</span>
              </button>
            )}
          </div>

          {confirmForget && (
            <p className="text-xs font-medium text-[#0A0A0A] bg-[#FFE17D] border border-[#0A0A0A] px-3 py-2">
              Without the key the inbox can&apos;t be reopened here, and the notes in it can&apos;t
              be recovered by anyone. Make sure you saved it first.
            </p>
          )}
        </>
      ) : (
        <div className="flex items-start gap-3 border border-[#0A0A0A] bg-[#FFE17D] px-4 py-3">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm text-[#0A0A0A]">
            This browser is signed in, but its key isn&apos;t cached here, so it can&apos;t be shown
            or backed up. Forget this browser and restore with your saved key if you need the key
            back.
          </p>
        </div>
      )}
    </div>
  );
}
