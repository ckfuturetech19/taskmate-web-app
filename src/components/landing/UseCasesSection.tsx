import { Receipt, GraduationCap, Users } from 'lucide-react';
import { Container, Section, SectionHead, Reveal } from './primitives';

const CASES = [
  {
    icon: Receipt,
    title: 'Bills and renewals',
    body: 'Set the due date and a repeat once. TaskMate reminds you before it is late, every month or every year.',
    example: '"Pay electricity bill every 5th, remind me 2 days before"',
  },
  {
    icon: GraduationCap,
    title: 'Study and work deadlines',
    body: 'Split a big deadline into subtasks, set the priority and get reminded at the time you pick.',
    example: '"Submit assignment by Friday 5pm, high priority"',
  },
  {
    icon: Users,
    title: 'Home and family',
    body: 'Share a group list and notes so chores and shopping live in one place, not in a chat.',
    example: '"Buy milk, eggs and bread"',
  },
];

const UseCasesSection = () => (
  <Section className="border-t border-slate-200 dark:border-white/5">
    <Container>
      <SectionHead eyebrow="Made for real life" title="Built for the things people forget" lede="Not another place to organise your life. A place that remembers it for you." />
      <Reveal>
        <div className="grid divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
          {CASES.map((c) => {
            const Icon = c.icon;
            return (
              <article key={c.title} className="flex flex-col p-6 sm:p-8">
                <Icon className="mb-5 h-6 w-6 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" />
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                <p className="mt-2.5 flex-1 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{c.body}</p>
                <p className="mt-6 rounded-lg bg-slate-50 px-3.5 py-3 font-code text-[12px] leading-relaxed text-slate-600 dark:bg-white/[0.04] dark:text-slate-400">{c.example}</p>
              </article>
            );
          })}
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default UseCasesSection;
