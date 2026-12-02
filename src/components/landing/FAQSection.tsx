import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { faqs } from '@/lib/faqData';
import { Container, Section, SectionHead, Reveal } from './primitives';

const FAQSection = () => {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <Section id="faq" alt>
      <Container narrow>
        <SectionHead eyebrow="FAQ" title="Questions people ask before they start" />
        <Reveal>
          <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-white/10 dark:border-white/10">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <div key={f.question}>
                  <h3>
                    <button
                      type="button"
                      id={`faq-q-${i}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-a-${i}`}
                      onClick={() => setOpen(isOpen ? null : i)}
                      className="mk-press flex w-full items-center justify-between gap-6 py-5 text-left"
                    >
                      <span className="text-base font-semibold text-slate-900 dark:text-white sm:text-[17px]">{f.question}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${isOpen ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {/* grid-rows trick animates height without measuring */}
                  <div
                    id={`faq-a-${i}`}
                    role="region"
                    aria-labelledby={`faq-q-${i}`}
                    className={`grid transition-[grid-template-rows] duration-200 ease-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                  >
                    <div className="overflow-hidden">
                      <p className="pb-5 pr-10 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{f.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </Container>
    </Section>
  );
};

export default FAQSection;
