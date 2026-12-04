import { useEffect, useState, type ReactNode } from 'react';
import { Check, Minus, Sparkles, Building2, Users, ArrowRight } from 'lucide-react';
import { Container, Section, SectionHead, Reveal, btnOutline, btnPrimary, card, LINKS } from './primitives';
import { loadOrgProPrices } from '@/data/orgsBilling';
import { formatPlanPrice, ORG_INTERVAL_OPTIONS, type OrgPlanOffer, type OrgPlanPrice } from '@/lib/orgBilling';

type Cell = string | boolean;
type Audience = 'personal' | 'org';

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

const PERSONAL_FREE = [
  'Tasks, reminders and repeating tasks',
  'Subtasks, priorities and categories',
  'Focus timer and analytics',
  '1 life milestone and 2 notes',
  'Limited AI Coach chats',
];

const PERSONAL_PRO = [
  'Unlimited life milestones and notes',
  'Unlimited AI Coach chats',
  'Extra and location reminders',
  'Premium themes',
  'No ads in the Android app',
];

const PERSONAL_PAYMENTS = [
  { name: 'Monthly', note: 'Flexible, cancel any time' },
  { name: 'Yearly', note: 'Best value for regular use' },
  { name: 'Lifetime', note: 'Pay once, keep Pro' },
];

const ORG_FREE = [
  'Up to 5 people, including the owner',
  'Tasks and projects',
  'Files up to 5 MB',
  '20 invitation emails a month',
];

const ORG_PRO = [
  'No limit on people or invitations',
  'Files up to 10 MB',
  'Employee records, leave and attendance',
  'Chat rooms and company email domains',
];

const Value = ({ v }: { v: Cell }) =>
  v === true ? (
    <span className="inline-flex"><Check className="h-4 w-4 text-[#4ABFB8]" aria-label="Included" /></span>
  ) : v === false ? (
    <span className="inline-flex"><Minus className="h-4 w-4 text-slate-400" aria-label="Not included" /></span>
  ) : (
    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{v}</span>
  );

const Item = ({ children }: { children: ReactNode }) => (
  <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ABFB8]" aria-hidden="true" />
    <span>{children}</span>
  </li>
);

const PlanCard = ({
  name,
  price,
  blurb,
  items,
  highlighted = false,
  children,
}: {
  name: string;
  price: string;
  blurb: string;
  items: string[];
  highlighted?: boolean;
  children: ReactNode;
}) => (
  <div
    className={`flex flex-col rounded-2xl p-6 sm:p-7 ${
      highlighted
        ? 'border-2 border-[#8B65C8] bg-[#8B65C8]/[0.06] shadow-lg dark:bg-[#8B65C8]/[0.1]'
        : card
    }`}
  >
    <div className="flex items-center justify-between gap-3">
      <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{name}</p>
      {highlighted && (
        <span className="rounded-full bg-[#7a54b8] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Most features</span>
      )}
    </div>
    <p className="mt-4 font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{price}</p>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{blurb}</p>
    <ul className="mt-6 space-y-3">
      {items.map((t) => (
        <Item key={t}>{t}</Item>
      ))}
    </ul>
    <div className="mt-auto flex flex-wrap gap-3 pt-8">{children}</div>
  </div>
);

/** One month's price, worked out from the server's price for a longer period. Nothing here is typed in by hand. */
function perMonth(offer: Extract<OrgPlanOffer, { available: true }>): OrgPlanPrice {
  const months = offer.period === 'monthly' ? offer.every : offer.every * 12;
  // Whole units of the currency (rupees for INR), so the figure reads as ₹899, not ₹899.17.
  const digits = new Intl.NumberFormat('en-IN', { style: 'currency', currency: offer.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const unit = 10 ** digits;
  return { amount: Math.round(offer.amount / months / unit) * unit, currency: offer.currency, period: 'monthly', every: 1 };
}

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

  const monthlyBase = prices.offers.find((p) => p.interval === 'monthly');
  const base = monthlyBase?.available ? perMonth(monthlyBase) : null;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {ORG_INTERVAL_OPTIONS.map((opt) => {
        const offer = prices.offers.find((p) => p.interval === opt.value);
        const ready = offer?.available ? offer : null;
        const line = prices.state === 'loading' ? 'Loading price…' : ready ? formatPlanPrice(ready) : 'Price unavailable right now';
        const equivalent = ready && opt.value !== 'monthly' ? perMonth(ready) : null;
        const saving = equivalent && base ? Math.round((1 - equivalent.amount / base.amount) * 100) : 0;
        return (
          <div key={opt.value} className="flex flex-col rounded-xl border border-slate-200 p-5 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{opt.label}</p>
              {saving > 0 && (
                <span className="rounded-full bg-[#4ABFB8]/15 px-2.5 py-0.5 text-xs font-semibold text-[#17776f] dark:text-[#4ABFB8]">
                  Save {saving}%
                </span>
              )}
            </div>
            <p className="mt-3 text-xl font-semibold text-slate-900 dark:text-white">{line}</p>
            {equivalent && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">About {formatPlanPrice(equivalent)}</p>}
            <p className="mt-auto pt-4 text-sm text-slate-600 dark:text-slate-400">{opt.note}</p>
          </div>
        );
      })}
    </div>
  );
};

const PersonalView = () => (
  <div id="pricing-panel-personal" role="tabpanel" aria-labelledby="pricing-tab-personal">
    <div className="grid gap-5 lg:grid-cols-2">
      <PlanCard name="Free" price="Free" blurb="Everything you need to stay on top of your day." items={PERSONAL_FREE}>
        <a href="/auth" className={btnOutline}>
          Start free
        </a>
      </PlanCard>
      <PlanCard
        name="Pro"
        price="Price shown at checkout"
        blurb="Removes the limits and the ads in the Android app."
        items={PERSONAL_PRO}
        highlighted
      >
        <a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
          Get Pro on Google Play
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </PlanCard>
    </div>

    <Reveal delay={0.05}>
      <div className="mt-12">
        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Choose how to pay for Pro</h3>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {PERSONAL_PAYMENTS.map((p) => (
            <div key={p.name} className="rounded-xl border border-slate-200 p-5 dark:border-white/10">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">{p.name}</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Personal Pro is purchased in the Android app through Google Play. The exact price in your currency is shown at checkout, before you pay. Organizations and Org Pro are on the web only.
        </p>
      </div>
    </Reveal>

    <Reveal delay={0.08}>
      <div className="mt-12">
        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Compare every feature</h3>
        <div className={`${card} mt-5 overflow-hidden`}>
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
      </div>
    </Reveal>
  </div>
);

const OrgView = () => (
  <div id="pricing-panel-org" role="tabpanel" aria-labelledby="pricing-tab-org">
    <p className="max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
      Creating an organization is free. Org Pro is the paid plan for the whole team, and it starts once the organization exists. You
      enter its details first, then pay on the web. Org Pro is separate from personal Pro.
    </p>

    <div className="mt-8 grid gap-5 lg:grid-cols-2">
      <PlanCard name="Organization" price="Free" blurb="For a small team that is just getting started." items={ORG_FREE}>
        <a href="/orgs" className={btnOutline}>
          <Users className="h-4 w-4" aria-hidden="true" />
          My organizations
        </a>
      </PlanCard>
      <PlanCard
        name="Org Pro"
        price="For the whole team"
        blurb="Removes the limits and adds the HR and chat tools."
        items={ORG_PRO}
        highlighted
      >
        <a href="/orgs/buy" className={btnPrimary}>
          <Building2 className="h-4 w-4" aria-hidden="true" />
          Create organization and pay
        </a>
      </PlanCard>
    </div>

    <Reveal delay={0.05}>
      <div className="mt-12">
        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Choose how often to pay for Org Pro</h3>
        <div className="mt-5">
          <OrgPlanCards />
        </div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Payments are handled by Razorpay. Org Pro renews automatically until it is cancelled, and you can cancel it from the organization's settings.
          Indian organizations can add a GSTIN at checkout. See the{' '}
          <a href="/refunds" className="font-medium text-[#6d48b8] underline dark:text-[#b79cff]">Refund Policy</a> for refunds.
        </p>
      </div>
    </Reveal>
  </div>
);

const TABS: Array<{ key: Audience; label: string; icon: typeof Sparkles }> = [
  { key: 'personal', label: 'Personal', icon: Sparkles },
  { key: 'org', label: 'Organization', icon: Building2 },
];

const PricingSection = () => {
  const [audience, setAudience] = useState<Audience>('personal');

  return (
    <Section id="pricing" className="border-t border-slate-200 dark:border-white/5">
      <Container>
        <SectionHead
          eyebrow="Pricing"
          title="Free to start. Pro when you need more."
          lede="Personal plans cover your own tasks. Organizations have their own plans, on the web."
        />

        <div role="tablist" aria-label="Plan type" className="mb-10 inline-flex rounded-full border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#12121a]">
          {TABS.map((t) => {
            const selected = audience === t.key;
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`pricing-tab-${t.key}`}
                aria-selected={selected}
                aria-controls={`pricing-panel-${t.key}`}
                onClick={() => setAudience(t.key)}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-[#7a54b8] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        <Reveal>{audience === 'personal' ? <PersonalView /> : <OrgView />}</Reveal>
      </Container>
    </Section>
  );
};

export default PricingSection;
