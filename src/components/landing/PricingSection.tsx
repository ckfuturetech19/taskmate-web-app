import { useEffect, useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { Container, Section, SectionHead, Reveal, btnOutline, btnPrimary, card, LINKS } from './primitives';
import { loadOrgProPrices } from '@/data/orgsBilling';
import { formatPlanPrice, ORG_INTERVAL_OPTIONS, type OrgPlanOffer } from '@/lib/orgBilling';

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

const PERSONAL_PLANS = [
  { name: 'Monthly', note: 'Flexible, cancel any time' },
  { name: 'Yearly', note: 'Best value for regular use' },
  { name: 'Lifetime', note: 'Pay once, keep Pro' },
];

/** The three Org Pro options with the prices Razorpay holds for them. The prices come from the server, never from this page. */
const OrgPlanCards = () => {
  const [prices, setPrices] = useState<{ state: 'loading' | 'ready' | 'failed'; offers: OrgPlanOffer[] }>({ state: 'loading', offers: [] });

  useEffect(() => {
    let live = true;
    loadOrgProPrices()
      .then((offers) => {
        if (live) setPrices({ state: 'ready', offers });
      })
      .catch(() => {
        if (live) setPrices({ state: 'failed', offers: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-3">
      {ORG_INTERVAL_OPTIONS.map((opt) => {
        const offer = prices.offers.find((p) => p.interval === opt.value);
        const line = prices.state === 'loading' ? 'Loading price…' : offer?.available ? formatPlanPrice(offer) : 'Price unavailable right now';
        return (
          <div key={opt.value} className="rounded-xl border border-slate-200 p-5 dark:border-white/10">
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{opt.label}</p>
            <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">{line}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{opt.note}</p>
          </div>
        );
      })}
    </div>
  );
};

const PricingSection = () => (
  <Section id="pricing" className="border-t border-slate-200 dark:border-white/5">
    <Container>
      <SectionHead eyebrow="Pricing" title="Free to start. Pro when you need more." lede="Everything you need to stay on top of your day is free. Pro removes the limits." />

      <Reveal>
        <p className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-[#5b3a94] dark:text-[#c4a6ee]">Personal</p>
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
          <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Personal Pro: how you pay</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {PERSONAL_PLANS.map((p) => (
              <div key={p.name} className="rounded-xl border border-slate-200 p-5 dark:border-white/10">
                <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{p.name}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.note}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Personal Pro is purchased in the Android app through Google Play. The exact price in your currency is shown at checkout, before you pay.
          </p>
          <a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mt-6`}>
            Get TaskMate on Google Play
          </a>
        </div>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="mt-12 rounded-xl border border-slate-200 p-6 dark:border-white/10">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#5b3a94] dark:text-[#c4a6ee]">Organization</p>
          <h3 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white">Org Pro for teams</h3>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Creating an organization is free. Org Pro is the paid plan for the whole team. You enter the organization's details first,
            then pay for it on the web. Payments are handled by Razorpay. Org Pro renews automatically until it is cancelled, and Indian organizations can add a GSTIN at checkout.
            Org Pro is separate from personal Pro.
          </p>
          <OrgPlanCards />
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="/orgs/buy" className={btnPrimary}>
              Buy Org Pro
            </a>
            <a href="/orgs" className={btnOutline}>
              My organizations
            </a>
          </div>
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default PricingSection;
