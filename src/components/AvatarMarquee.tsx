import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AVATAR_PRESETS } from '../lib/pixelAvatar';
import { PixelAvatarCanvas } from './PixelAvatarCanvas';

/**
 * A slow, decorative strip of every avatar in the library. Pauses on hover,
 * duplicated once so the loop is seamless. The canvases mount only when the strip
 * is close to the viewport, which keeps the first paint light on phones.
 */
export function AvatarMarquee() {
  const half = AVATAR_PRESETS;
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setMounted(true);
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const onScreen = entries.some((entry) => entry.isIntersecting);
        if (onScreen) setMounted(true);
        setActive(onScreen);
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      data-surface="ink"
      className="marquee relative overflow-hidden border-y-2 border-[#0A0A0A] bg-[#0A0A0A] py-4 min-h-[80px]"
      aria-hidden="true"
    >
      <div
        className="marquee-track flex w-max items-center gap-3"
        style={
          {
            '--marquee-dur': '90s',
            animationPlayState: active ? 'running' : 'paused',
          } as CSSProperties
        }
      >
        {mounted &&
          [...half, ...half].map((preset, index) => (
            <span
              key={`${preset.id}-${index}`}
              className="shrink-0 block w-11 h-11 border-2 border-[var(--sodium)]/50"
            >
              <PixelAvatarCanvas
                grid={preset.grid}
                bg={preset.bg}
                label=""
                className="w-full h-full block"
              />
            </span>
          ))}
      </div>

      <span className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 flex items-center pl-5 pr-10 md:pr-16 bg-[linear-gradient(to_right,#0A0A0A_0%,rgba(10,10,10,0.92)_70%,transparent_100%)] text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--sodium)]">
        {AVATAR_PRESETS.length} avatars · 6 categories
      </span>
    </div>
  );
}
