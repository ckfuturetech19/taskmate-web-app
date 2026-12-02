import { Link } from 'react-router-dom';
import { Container, Section, Reveal, btnPrimary, btnOutline, LINKS } from './primitives';
import { prefetchApp } from '@/lib/prefetch';

const CTASection = () => (
  <Section className="border-t border-slate-200 dark:border-white/5">
    <Container narrow>
      <Reveal>
        <div className="text-center">
          <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-5xl">
            Stop keeping it all in your head.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
            Add your first task in a few seconds. It is free, and it takes no credit card.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/auth" onPointerEnter={prefetchApp} onFocus={prefetchApp} onTouchStart={prefetchApp} className={btnPrimary}>
              Get started free
            </Link>
            <a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className={btnOutline}>
              Get it on Google Play
            </a>
          </div>
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default CTASection;
