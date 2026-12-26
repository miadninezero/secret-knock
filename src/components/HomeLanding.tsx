import { lazy, Suspense } from 'react';
import { ArrowDown } from 'lucide-react';
import type { InboxSettingsInput } from '../lib/inboxes';
import type { ThemeId } from '../lib/themes';

// Sign-up pulls in the form + Firebase-adjacent code; load it after the hero paints.
const LazyReaderAccess = lazy(() =>
  import('./ReaderAccess').then((module) => ({ default: module.ReaderAccess }))
);

interface HomeLandingProps {
  activeThemeId: ThemeId;
  onChangeTheme: (themeId: ThemeId) => void;
  onCreateInbox: (settings: InboxSettingsInput) => Promise<void>;
  onRestoreWithKey: (rawKey: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
}

/** The base URL is the reader's front door: no personal name, just sign-up. */
export function HomeLanding({
  activeThemeId,
  onChangeTheme,
  onCreateInbox,
  onRestoreWithKey,
  onGoogleSignIn,
}: HomeLandingProps) {
  return (
    <section
      data-surface="sodium"
      className="border-b-2 border-[#0A0A0A] px-5 md:px-7 pt-10 md:pt-14 pb-10 md:pb-14"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="max-w-3xl">
          <span className="inline-flex items-center border border-[#0A0A0A] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]">
            For readers
          </span>
          <h1 className="mt-4 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.02] text-[#0A0A0A] balance">
            Collect notes from your friends.
          </h1>
          <p className="mt-4 text-base md:text-lg text-[#0A0A0A]/75 max-w-2xl">
            Create your inbox, share one link, and let anyone write you an anonymous note.
            Writers don’t need an account — they just write, roll an avatar, and send.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#0A0A0A]">
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center bg-[#0A0A0A] text-[var(--sodium)] text-[10px] font-bold">
                01
              </span>
              Create your inbox
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center bg-[#0A0A0A] text-[var(--sodium)] text-[10px] font-bold">
                02
              </span>
              Share your link
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center bg-[#0A0A0A] text-[var(--sodium)] text-[10px] font-bold">
                03
              </span>
              Read the notes
            </span>
          </div>
          <a href="#signup" className="btn-primary mt-7">
            <span>Create your inbox</span>
            <ArrowDown className="w-4 h-4 arrow-nudge" aria-hidden="true" />
          </a>
        </div>

        <div id="signup" className="mt-10 md:mt-14 scroll-mt-24">
          <div className="mb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/60">
              Sign up
            </p>
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#0A0A0A]">
              Start your inbox.
            </h2>
          </div>
          <Suspense
            fallback={
              <div className="border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[6px_6px_0_#0A0A0A] p-6 md:p-8 text-sm text-[#0A0A0A]/70">
                Loading sign-up…
              </div>
            }
          >
            <LazyReaderAccess
              activeThemeId={activeThemeId}
              onChangeTheme={onChangeTheme}
              onCreateInbox={onCreateInbox}
              onRestoreWithKey={onRestoreWithKey}
              onGoogleSignIn={onGoogleSignIn}
            />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
