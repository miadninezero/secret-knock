import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSoundEnabled, playSound, setSoundEnabled } from '../lib/sound';

/** Header sound switch. Off by default; a quick knock confirms when turned on. */
export function SoundToggle() {
  const [enabled, setEnabled] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    const sync = () => setEnabled(isSoundEnabled());
    window.addEventListener('secretknock:sound', sync);
    return () => window.removeEventListener('secretknock:sound', sync);
  }, []);

  const toggle = () => {
    const next = !enabled;
    setSoundEnabled(next);
    setEnabled(next);
    if (next) playSound('knock');
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={enabled ? 'Turn sound and haptics off' : 'Turn sound and haptics on'}
      title={enabled ? 'Sound and haptics on' : 'Sound and haptics off'}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F4F4F5] cursor-pointer"
    >
      {enabled ? (
        <Volume2 className="w-4 h-4" aria-hidden="true" />
      ) : (
        <VolumeX className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}
