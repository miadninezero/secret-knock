const STEPS = [
  {
    number: '01',
    color: '#F3ACF0',
    title: 'Write your message',
    body: 'A note, a memory, a friendly roast.',
  },
  {
    number: '02',
    color: '#7CC7FF',
    title: 'Roll a random avatar',
    body: 'Pick a category, then hit Randomize.',
  },
  {
    number: '03',
    color: '#FFE17D',
    title: 'Opens instantly',
    body: 'Readable the moment you send it.',
  },
] as const;

export function HowItWorks() {
  return (
    <section
      id="how"
      data-surface="paper"
      className="border-b border-[#0A0A0A] bg-[#FFFFFF] px-5 md:px-7 py-5 md:py-6"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-8">
          <div className="shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A]/55">
              How it works
            </p>
            <h2 className="mt-0.5 text-lg md:text-xl font-semibold tracking-tight text-[#0A0A0A]">
              Three steps. No account.
            </h2>
          </div>
          <ol className="grid gap-2.5 sm:grid-cols-3 md:flex-1">
            {STEPS.map((step) => (
              <li key={step.number} className="flex items-start gap-2.5">
                <span
                  className="inline-flex w-6 h-6 items-center justify-center shrink-0 border border-[#0A0A0A] text-[10px] font-bold tabular-nums text-[#0A0A0A]"
                  style={{ backgroundColor: step.color }}
                  aria-hidden="true"
                >
                  {step.number}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold tracking-tight leading-tight text-[#0A0A0A]">
                    {step.title}
                  </h3>
                  <p className="mt-0.5 text-xs leading-snug text-[#0A0A0A]/65">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-3 text-[11px] text-[#0A0A0A]/60">
          Here for the notes?{' '}
          <a href="#dashboard" className="u-anim font-semibold text-[#0A0A0A]">
            Set up or open your inbox
          </a>
          .
        </p>
      </div>
    </section>
  );
}
