const STEPS = [
  { number: '01', label: 'Write' },
  { number: '02', label: 'Roll an avatar' },
  { number: '03', label: 'Send — opens instantly' },
] as const;

/** One-line reminder of the flow; kept tiny so the composer stays front and centre. */
export function HowItWorks() {
  return (
    <section
      id="how"
      data-surface="paper"
      aria-labelledby="how-title"
      className="border-b border-[#0A0A0A] bg-[#FFFFFF] px-5 md:px-7 py-2 md:py-2.5"
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <h2
          id="how-title"
          className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/55"
        >
          How it works
        </h2>
        <ol className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] leading-tight text-[#0A0A0A]/70 md:text-xs">
          {STEPS.map((step) => (
            <li key={step.number} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-bold tabular-nums text-[#0A0A0A]">{step.number}</span>
              <span>{step.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
