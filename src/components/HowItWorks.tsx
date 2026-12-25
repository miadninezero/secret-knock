import { MessageSquareText, Sticker, ArrowDown, Zap } from 'lucide-react';
import type { CSSProperties } from 'react';

const STEPS = [
  {
    number: '01',
    color: '#F3ACF0',
    icon: MessageSquareText,
    title: 'Write your message',
    body: 'Start with the note. A wish, a memory, or a friendly roast — nothing else is required.',
  },
  {
    number: '02',
    color: '#7CC7FF',
    icon: Sticker,
    title: 'Roll a random avatar',
    body: `Pick a category — Female, Male, Aesthetic, Cute, Animals or Food — then hit Randomize for a fresh look from that set.`,
  },
  {
    number: '03',
    color: '#FFE17D',
    icon: Zap,
    title: 'Opens instantly',
    body: 'There is no countdown — your note is readable the moment you send it.',
  },
] as const;

interface HowItWorksProps {
  recipientName: string;
}

export function HowItWorks({ recipientName }: HowItWorksProps) {
  return (
    <section
      id="how"
      data-surface="paper"
      className="border-b border-[#0A0A0A] bg-[#FFFFFF] px-5 md:px-7 py-14 md:py-18"
    >
      <div className="max-w-[1440px] mx-auto">
        <div
          data-reveal
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/55">
              How it works
            </p>
            <h2 className="mt-2 text-2xl md:text-4xl font-semibold tracking-tight text-[#0A0A0A]">
              Three steps. No account.
            </h2>
          </div>
          <p className="text-sm md:text-base text-[#0A0A0A]/70 max-w-md">
            You write it now. It lands in {recipientName}’s inbox the moment you send it. That’s the
            whole thing.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <article
                key={step.number}
                data-reveal
                style={{ '--reveal-delay': `${index * 90}ms` } as CSSProperties}
                className="group relative border-2 border-[#0A0A0A] bg-[#FFFFFF] p-5 md:p-6 shadow-[4px_4px_0_#0A0A0A] transition-transform duration-200 hover:-translate-y-1 hover:shadow-[6px_6px_0_#0A0A0A]"
              >
                <div
                  className="-mx-5 -mt-5 md:-mx-6 md:-mt-6 mb-5 h-2.5 border-b-2 border-[#0A0A0A]"
                  style={{ backgroundColor: step.color }}
                  aria-hidden="true"
                />
                <div className="flex items-start justify-between gap-3">
                  <span className="step-badge" aria-hidden="true">
                    {step.number}
                  </span>
                  <span
                    className="inline-flex w-11 h-11 items-center justify-center border-2 border-[#0A0A0A] transition-transform duration-200 group-hover:rotate-[-6deg]"
                    style={{ backgroundColor: step.color }}
                    aria-hidden="true"
                  >
                    <Icon className="w-5 h-5 text-[#0A0A0A]" />
                  </span>
                </div>
                <h3 className="mt-4 text-lg md:text-xl font-semibold tracking-tight text-[#0A0A0A]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#0A0A0A]/70">{step.body}</p>
              </article>
            );
          })}
        </div>

        <p
          data-reveal
          className="mt-6 text-xs md:text-sm text-[#0A0A0A]/65"
        >
          Here for the notes?{' '}
          <a href="#dashboard" className="u-anim font-semibold text-[#0A0A0A]">
            Set up or open your inbox
          </a>{' '}
          and share your link with friends.
          <ArrowDown className="inline-block w-3.5 h-3.5 ml-1" aria-hidden="true" />
        </p>
      </div>
    </section>
  );
}
