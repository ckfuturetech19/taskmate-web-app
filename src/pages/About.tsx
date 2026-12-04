import { Link } from 'react-router-dom';
import SEO from '@/components/SEO';
import LandingNav from '@/components/landing/LandingNav';
import Footer from '@/components/landing/Footer';
import { Eyebrow, btnPrimary, btnOutline } from '@/components/landing/primitives';

const PRINCIPLES = [
  { title: 'Fast to capture', body: 'If adding a task takes effort, it does not happen. You can type it, or speak it on Android, and move on.' },
  { title: 'Reminders you can trust', body: 'A reminder should arrive when you chose, and repeating tasks should come back on schedule without you re-creating them.' },
  { title: 'Your data is yours', body: 'Your tasks are yours. Delete your account in Settings, or email us, and read the Privacy Policy for what we keep and why.' },
];

const AUDIENCE = [
  ['Students', 'classes, assignments and exams'],
  ['Professionals', 'work projects and deliverables'],
  ['Freelancers', 'client tasks and deadlines'],
  ['Families', 'chores, shopping and shared responsibilities'],
  ['Anyone building a habit', 'daily routines that stick'],
];

const About = () => (
  <div className="mk min-h-screen overflow-x-hidden bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300">
    <SEO
      title="About TaskMate AI | Tasks and reminders for real life"
      description="TaskMate is a task, reminder and goal app for Android, Web and Windows, built and maintained by Chirag Mali in Ahmedabad, India."
    />
    <LandingNav />

    <main className="mx-auto max-w-3xl px-5 pb-24 pt-28 sm:px-6 sm:pt-32">
      <header className="mb-14">
        <Eyebrow>About</Eyebrow>
        <h1 className="font-display text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-5xl">
          Tasks and reminders that keep up with real life
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-slate-600 dark:text-slate-400">
          TaskMate AI helps you capture what you need to do, remembers it for you, and reminds you at the right time. It is free to use on Android, the web and
          Windows.
        </p>
      </header>

      <section aria-labelledby="who" className="border-t border-slate-200 py-10 dark:border-white/10">
        <h2 id="who" className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Who builds it</h2>
        <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-400">
          TaskMate AI is built and maintained by <strong className="font-semibold text-slate-900 dark:text-white">Chirag Mali</strong> in Ahmedabad, India.
          The aim is simple: make capturing tasks quick, make reminders dependable, and keep the app clear enough that you actually enjoy opening it.
        </p>
      </section>

      <section aria-labelledby="principles" className="border-t border-slate-200 py-10 dark:border-white/10">
        <h2 id="principles" className="font-display text-2xl font-semibold text-slate-900 dark:text-white">What we care about</h2>
        <dl className="mt-6 space-y-6">
          {PRINCIPLES.map((p) => (
            <div key={p.title}>
              <dt className="font-semibold text-slate-900 dark:text-white">{p.title}</dt>
              <dd className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">{p.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="for" className="border-t border-slate-200 py-10 dark:border-white/10">
        <h2 id="for" className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Who it is for</h2>
        <ul className="mt-6 space-y-3">
          {AUDIENCE.map(([who, what]) => (
            <li key={who} className="leading-relaxed text-slate-600 dark:text-slate-400">
              <strong className="font-semibold text-slate-900 dark:text-white">{who}</strong>, managing {what}.
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="inside" className="border-t border-slate-200 py-10 dark:border-white/10">
        <h2 id="inside" className="font-display text-2xl font-semibold text-slate-900 dark:text-white">What is inside</h2>
        <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {[
            'Tasks with dates, priorities and subtasks',
            'Reminders and repeating tasks',
            'Notes, including shared notes',
            'Group tasks with invite codes',
            'Focus timer and analytics',
            'Life milestones and achievements',
            'Voice to task and home screen widgets on Android',
            'Calendar sync, 6 languages and several themes',
          ].map((x) => (
            <li key={x} className="flex gap-3 leading-relaxed text-slate-600 dark:text-slate-400">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B65C8]" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-10 dark:border-white/10 sm:flex-row">
        <Link to="/auth" className={btnPrimary}>Get started free</Link>
        <Link to="/contact" className={btnOutline}>Contact us</Link>
      </div>
    </main>

    <Footer />
  </div>
);

export default About;
