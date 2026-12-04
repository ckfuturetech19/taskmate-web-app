import { Briefcase, Clock, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Container, Section, SectionHead, Reveal, btnPrimary, btnOutline, card } from './primitives';
import { prefetchApp } from '@/lib/prefetch';

const POINTS = [
  {
    icon: Briefcase,
    title: 'Projects with an hour budget',
    body: 'Give each project its hours. Managers see what has been used and what is left. A budget only goes up by the amount your organization allows.',
  },
  {
    icon: Clock,
    title: 'Time by the day, no clock in or out',
    body: 'Start a timer on a task, or add the hours yourself. Your day adds up against your standard working day. Overtime is recorded only where your organization’s policy allows it for your role.',
  },
  {
    icon: MessagesSquare,
    title: 'Chat where the work happens',
    body: 'Rooms for a project, for the whole organization, and for leadership. Share files and react to messages. Whoever starts a room owns it, and can hand it on to someone else.',
  },
];

/** The organization offer: what a team gets once it creates an organization. Sits after the personal use cases. */
const TeamsSection = () => (
  <Section id="teams" alt className="border-t border-slate-200 dark:border-white/5">
    <Container>
      <SectionHead
        eyebrow="For teams and organizations"
        title="The same TaskMate, for the whole team"
        lede="Create an organization and bring your people, projects and time into one place. Everyone sees what is theirs, and nothing more."
      />
      <Reveal>
        <div className="grid gap-5 md:grid-cols-3">
          {POINTS.map((p) => {
            const Icon = p.icon;
            return (
              <article key={p.title} className={`${card} flex flex-col p-6 sm:p-7`}>
                <Icon className="mb-5 h-6 w-6 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" />
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">{p.title}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{p.body}</p>
              </article>
            );
          })}
        </div>
      </Reveal>
      <Reveal delay={0.05}>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link to="/auth" onPointerEnter={prefetchApp} onFocus={prefetchApp} onTouchStart={prefetchApp} className={btnPrimary}>
            Start an organization
          </Link>
          <a href="#faq" className={btnOutline}>
            Read the questions
          </a>
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default TeamsSection;
