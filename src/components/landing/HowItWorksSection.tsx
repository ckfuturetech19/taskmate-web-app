import { Container, Section, SectionHead, Reveal } from './primitives';

const STEPS = [
  { n: '1', title: 'Capture', body: 'Type a task, or speak it on the Android app. Add a due date, priority and subtasks if it needs them.' },
  { n: '2', title: 'Get reminded', body: 'Pick a reminder time and a repeat. TaskMate sends a notification when it is time, and brings repeating tasks back on schedule.' },
  { n: '3', title: 'Finish', body: 'Check it off. Use the focus timer for the big ones and see your week in the analytics.' },
];

const HowItWorksSection = () => (
  <Section id="how-it-works" className="border-t border-slate-200 dark:border-white/5">
    <Container>
      <SectionHead eyebrow="How it works" title="From “I should remember that” to done, in three steps" />
      <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
        {STEPS.map((s, i) => (
          <li key={s.n} className="list-none">
            <Reveal delay={i * 0.06}>
              <span className="font-display text-5xl font-semibold text-[#8B65C8]/40 dark:text-[#b79cff]/40" aria-hidden="true">
                {s.n}
              </span>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">{s.title}</h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{s.body}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </Container>
  </Section>
);

export default HowItWorksSection;
