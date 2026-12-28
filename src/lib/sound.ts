/**
 * Tiny synthesized sound effects. Off by default; the reader opts in with the header toggle.
 * Everything is generated with Web Audio, so there are no audio files to download.
 */
const SOUND_KEY = 'secretknock.sound.v1';

export type SoundKind = 'knock' | 'open' | 'new-note' | 'roll';

let audioCtx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    // Private mode: the toggle still works for this page.
  }
  window.dispatchEvent(new Event('secretknock:sound'));
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
  } catch {
    return null;
  }
  return audioCtx;
}

function thump(
  ctx: AudioContext,
  at: number,
  freq: number,
  dur: number,
  volume: number,
  type: OscillatorType = 'sine'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), at + dur);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

function chime(ctx: AudioContext, at: number, freq: number, dur: number, volume: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

/**
 * Subtle haptic feedback for phones that support the Vibration API. It follows the same
 * preference as sound, so someone who keeps the site silent is not buzzed unexpectedly.
 */
export function buzz(pattern: number | number[] = 8): void {
  if (!isSoundEnabled()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is an optional enhancement.
  }
}

export function playSound(kind: SoundKind): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime + 0.005;
    if (kind === 'knock') {
      thump(ctx, t, 150, 0.09, 0.09);
      thump(ctx, t, 90, 0.07, 0.045, 'triangle');
    } else if (kind === 'new-note') {
      thump(ctx, t, 160, 0.08, 0.08);
      thump(ctx, t + 0.16, 135, 0.09, 0.07);
      chime(ctx, t + 0.33, 660, 0.2, 0.03);
    } else if (kind === 'open') {
      chime(ctx, t, 440, 0.16, 0.04);
      chime(ctx, t + 0.1, 660, 0.22, 0.04);
    } else if (kind === 'roll') {
      thump(ctx, t, 520, 0.035, 0.02, 'square');
    }
  } catch {
    // Audio is a small enhancement; never let it break an interaction.
  }
}
