import { useEffect, useRef, useState } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import type { AvatarBgHex } from '../lib/pixelAvatar';
import { buzz, playSound } from '../lib/sound';
import { useModalFocus } from '../lib/useModalFocus';
import { PixelAvatarCanvas } from './PixelAvatarCanvas';

interface KnockDoorProps {
  recipientName: string;
  avatarGrid: string;
  avatarBg: AvatarBgHex;
  sending: boolean;
  onSend: () => void;
  onSkip: () => void;
  onClose: () => void;
}

const KNOCKS_NEEDED = 3;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * A small ritual before sending: knock on the pixel door three times. On the third knock the
 * door swings open, reveals the avatar and the note goes out. "Just send it" skips the ritual.
 */
export function KnockDoor({
  recipientName,
  avatarGrid,
  avatarBg,
  sending,
  onSend,
  onSkip,
  onClose,
}: KnockDoorProps) {
  const [knocks, setKnocks] = useState(0);
  const [opened, setOpened] = useState(false);
  const doorRef = useRef<HTMLButtonElement | null>(null);
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;
  const openedRef = useRef(false);
  const dialogRef = useModalFocus<HTMLDivElement>(() => {
    if (!openedRef.current && !sending) onClose();
  }, true);

  useEffect(() => {
    if (!opened) return;
    const delay = prefersReducedMotion() ? 60 : 520;
    const timer = window.setTimeout(() => onSendRef.current(), delay);
    return () => window.clearTimeout(timer);
  }, [opened]);

  const knock = () => {
    if (opened || sending) return;
    const next = knocks + 1;
    setKnocks(next);
    playSound('knock');
    if (next >= KNOCKS_NEEDED) {
      buzz([10, 24, 16]);
      openedRef.current = true;
      setOpened(true);
      playSound('open');
      return;
    }
    buzz(8);
    if (!prefersReducedMotion()) {
      doorRef.current?.animate(
        [
          { transform: 'translateX(0) rotate(0deg)' },
          { transform: 'translateX(-4px) rotate(-2.5deg)' },
          { transform: 'translateX(4px) rotate(2deg)' },
          { transform: 'translateX(0) rotate(0deg)' },
        ],
        { duration: 200, easing: 'ease-out' }
      );
    }
  };

  const statusLine = opened
    ? sending
      ? 'Sending your note...'
      : 'The door is open. Sending...'
    : knocks === 0
      ? 'Knock knock.'
      : knocks === 1
        ? 'One more. A little louder.'
        : 'One last knock.';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0A0A0A]/65"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !opened && !sending) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="knock-title"
        tabIndex={-1}
        className="relative w-full max-w-md border-2 border-[#0A0A0A] bg-[#FFFFFF] p-5 md:p-7 shadow-[8px_8px_0_#0A0A0A] sheet-in focus:outline-none"
      >
        <button
          type="button"
          aria-label="Close knock dialog"
          onClick={onClose}
          disabled={opened || sending}
          className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] hover:bg-[#F4F4F5] disabled:opacity-40 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/70">
          <LockKeyhole className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Secret Knock</span>
        </div>
        <h3
          id="knock-title"
          className="mt-2 pr-8 text-2xl md:text-3xl font-semibold tracking-tight text-[#0A0A0A]"
        >
          Knock three times to send.
        </h3>
        <p className="mt-1.5 text-sm text-[#0A0A0A]/70">
          For {recipientName || 'your friend'}. Tap the door, or use Enter or Space.
        </p>

        <div className="mt-5 flex items-center justify-center">
          <div className={`knock-stage ${opened ? 'is-open' : ''}`}>
            <span className="knock-avatar">
              <PixelAvatarCanvas
                grid={avatarGrid}
                bg={avatarBg}
                label="Your avatar waiting behind the door"
                className="w-full h-full block"
              />
            </span>
            <button
              ref={doorRef}
              type="button"
              data-modal-autofocus
              onClick={knock}
              disabled={opened || sending}
              aria-label={
                opened
                  ? 'Door open'
                  : `Knock on the door${knocks > 0 ? `, knock ${knocks} of ${KNOCKS_NEEDED}` : ''}`
              }
              className={`pixel-door ${opened ? 'door-open' : ''}`}
            >
              <span className="door-panel door-panel-top" aria-hidden="true" />
              <span className="door-panel door-panel-bottom" aria-hidden="true" />
              <span className="door-slot" aria-hidden="true">
                {(recipientName || 'You').toUpperCase().slice(0, 11)}
              </span>
              <span className="door-knob" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2" aria-hidden="true">
          {Array.from({ length: KNOCKS_NEEDED }).map((_, index) => (
            <span
              key={index}
              className={`block h-2.5 w-2.5 border border-[#0A0A0A] ${
                opened || knocks > index ? 'bg-[#0A0A0A]' : 'bg-[#FFFFFF]'
              }`}
            />
          ))}
        </div>
        <p className="sr-only" aria-live="polite">
          {opened
            ? 'Door open. Sending your note.'
            : knocks > 0
              ? `Knock ${knocks} of ${KNOCKS_NEEDED}.`
              : 'Knock three times on the door to send.'}
        </p>
        <p className="mt-3 text-center text-sm font-semibold text-[#0A0A0A]">{statusLine}</p>

        <div className="mt-5 flex items-center justify-center">
          <button
            type="button"
            onClick={onSkip}
            disabled={opened || sending}
            className="text-xs font-semibold text-[#0A0A0A]/70 underline underline-offset-2 hover:text-[#0A0A0A] disabled:opacity-40 cursor-pointer"
          >
            Just send it
          </button>
        </div>
      </div>
    </div>
  );
}
