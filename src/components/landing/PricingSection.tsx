import { Check, Minus } from 'lucide-react';
import { Container, Section, SectionHead, Reveal, btnPrimary, card, LINKS } from './primitives';

type Cell = string | boolean;
const ROWS: Array<{ label: string; free: Cell; pro: Cell }> = [
  { label: 'Tasks, reminders and repeating tasks', free: true, pro: true },
  { label: 'Subtasks, priorities and categories', free: true, pro: true },
  { label: 'Focus timer and analytics', free: true, pro: true },
  { label: 'Life milestones', free: '1', pro: 'Unlimited' },
  { label: 'Notes', free: '2', pro: 'Unlimited' },
  { label: 'AI Coach chats', free: 'Limited', pro: 'Unlimited' },
  { label: 'Premium themes', free: false, pro: true },
  { label: 'Ads in the Android app', free: 'Shown', pro: 'None' },
];

const Value = ({ v }: { v: Cell }) =>
  v === true ? (
    <span className="inline-flex"><Check className="h-4 w-4 text-[#4ABFB8]" aria-label="Included" /></span>
  ) : v === false ? (
    <span className="inline-flex"><Minus className="h-4 w-4 text-slate-400" aria-label="Not included" /></span>
  ) : (
    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{v}</span>
  );

const PLANS = [
  { name: 'Monthly', note: 'Flexible, cancel any time' },
  { name: 'Yearly', note: 'Best value for regular use' },
  { name: 'Lifetime', note: 'Pay once, keep Pro' },
];

const PricingSection = () => (
  <Section id="pricing" className="border-t border-slate-200 dark:border-white/5">
    <Container>
      <SectionHead eyebrow="Pricing" title="Free to start. Pro when you need more." lede="Everything you need to stay on top of your day is free. Pro removes the limits." />

      <Reveal>
        <div className={`${card} overflow-hidden`}>
          <table className="w-full text-left">
            <caption className="sr-only">Comparison of the Free and Pro plans</caption>
            <thead>
              <tr className="border-b border-slate-200 text-sm dark:border-white/10">
                <th scope="col" className="p-4 font-medium text-slate-500 dark:text-slate-400 sm:p-5">Feature</th>
                <th scope="col" className="w-24 p-4 text-center font-semibold text-slate-900 dark:text-white sm:w-36 sm:p-5">Free</th>
                <th scope="col" className="w-24 bg-[#8B65C8]/[0.07] p-4 text-center font-semibold text-[#6d48b8] dark:text-[#b79cff] sm:w-36 sm:p-5">Pro</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label} className="border-b border-slate-100 last:border-0 dark:border-white/5">
                  <th scope="row" className="p-4 text-sm font-normal text-slate-700 dark:text-slate-300 sm:p-5">{r.label}</th>
                  <td className="p-4 text-center sm:p-5"><Value v={r.free} /></td>
                  <td className="bg-[#8B65C8]/[0.07] p-4 text-center sm:p-5"><Value v={r.pro} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">Limits shown are those in the Android app.</p>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="mt-12">
          <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Choose how you pay for Pro</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {PLANS.map((p) => (
              <div key={p.name} className="rounded-xl border border-slate-200 p-5 dark:border-white/10">
                <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{p.name}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.note}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Pro is purchased in the Android app through Google Play. The exact price in your currency is shown at checkout, before you pay.
          </p>
          <a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mt-6`}>
            Get TaskMate on Google Play
          </a>
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default PricingSection;
