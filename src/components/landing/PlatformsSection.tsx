import { Link } from 'react-router-dom';
import { Smartphone, Globe, Monitor, Apple, ArrowUpRight } from 'lucide-react';
import { Container, Section, SectionHead, Reveal, LINKS } from './primitives';

const PlatformsSection = () => {
  const items = [
    { icon: Smartphone, name: 'Android', status: 'Available', body: 'Personal tasks, reminders, notes and milestones, with voice tasks and widgets. Organizations are on the web.', cta: 'Get it on Google Play', href: LINKS.playStore, external: true },
    { icon: Globe, name: 'Web app', status: 'Available', body: 'Use TaskMate in any modern browser. Sign in and your tasks are there.', cta: 'Open the web app', href: LINKS.web, external: false },
    { icon: Monitor, name: 'Windows', status: 'Available', body: 'A desktop app for Windows, with the same tasks and reminders.', cta: 'Download for Windows', href: LINKS.windows, external: true, download: true },
    { icon: Apple, name: 'iPhone and iPad', status: 'Not yet', body: 'We do not have an iOS app yet. Use the web app on iPhone in the meantime.', cta: '', href: '', external: false },
  ];
  return (
    <Section alt>
      <Container>
        <SectionHead eyebrow="Platforms" title="Start on your phone, continue anywhere" lede="One account. Your tasks stay in sync across Android, the web and Windows." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((p, i) => {
            const Icon = p.icon;
            const live = p.status === 'Available';
            return (
              <Reveal key={p.name} delay={i * 0.05}>
                <div className="flex h-full flex-col rounded-xl border border-slate-200 p-6 dark:border-white/10">
                  <div className="mb-5 flex items-center justify-between">
                    <Icon className="h-6 w-6 text-slate-700 dark:text-slate-300" aria-hidden="true" />
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        live ? 'bg-[#4ABFB8]/15 text-[#23857f] dark:text-[#4ABFB8]' : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{p.name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{p.body}</p>
                  {p.cta &&
                    (p.external ? (
                      <a
                        href={p.href}
                        target={p.download ? undefined : '_blank'}
                        rel="noopener noreferrer"
                        download={p.download ? true : undefined}
                        className="mk-press mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#6d48b8] hover:text-[#8B65C8] dark:text-[#b79cff] dark:hover:text-white"
                      >
                        {p.cta} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    ) : (
                      <Link to={p.href} className="mk-press mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#6d48b8] hover:text-[#8B65C8] dark:text-[#b79cff] dark:hover:text-white">
                        {p.cta} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    ))}
                </div>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
};

export default PlatformsSection;
