import { useEffect, useState, type FormEvent } from 'react';
import { Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import {
  cancelOrgPro,
  loadOrgProPrices,
  openOrgProCheckout,
  watchOrgBilling,
  type OrgBillingState,
} from '@/data/orgsBilling';
import {
  browserTimeZone,
  checkGstinInput,
  formatPlanPrice,
  isIndiaTimeZone,
  ORG_INTERVAL_OPTIONS,
  orgProActive,
  type OrgInterval,
  type OrgPlanOffer,
} from '@/lib/orgBilling';
import { FREE_ATTACHMENT_BYTES, FREE_INVITE_EMAILS_PER_MONTH, FREE_SEAT_LIMIT, PRO_ATTACHMENT_BYTES } from '@/lib/orgLimits';
import { useOrg } from './orgContext';
import { label as labelCls } from './shared';

const MB = 1024 * 1024;

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That did not work. Try again.');

/**
 * Org Pro for this organization. Owners and admins only (the settings tab is gated already, and the server checks again).
 * The GSTIN field is optional and is shown only when the browser's timezone is in India.
 */
export default function OrgProPanel() {
  const { orgId, org } = useOrg();
  const [billing, setBilling] = useState<OrgBillingState | null>(null);
  const [billingUnavailable, setBillingUnavailable] = useState(false);
  const [interval, setInterval] = useState<OrgInterval>('monthly');
  const [gstinText, setGstinText] = useState('');
  const [gstinError, setGstinError] = useState<string | undefined>();
  const [showGstin] = useState(() => isIndiaTimeZone(browserTimeZone()));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prices, setPrices] = useState<{ state: 'loading' | 'ready' | 'failed'; offers: OrgPlanOffer[] }>({ state: 'loading', offers: [] });

  useEffect(() => watchOrgBilling(orgId, setBilling, () => setBillingUnavailable(true)), [orgId]);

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

  /** The price under each option. It comes from Razorpay through the server, never from the app. */
  const priceLineFor = (value: OrgInterval): string => {
    if (prices.state === 'loading') return 'Loading price…';
    const offer = prices.offers.find((o) => o.interval === value);
    return offer?.available ? formatPlanPrice(offer) : 'Price unavailable right now';
  };

  const planExpiresAt = org.planExpiresAt ? new Date(org.planExpiresAt) : null;
  const active = orgProActive(org.plan, planExpiresAt, new Date());

  async function startCheckout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    // The GSTIN is checked here for a quick message and again on the server. It is sent only when the field is shown.
    const gstin = checkGstinInput(showGstin ? gstinText : '');
    if (gstin.error) {
      setGstinError(gstin.error);
      return;
    }
    setGstinError(undefined);
    setBusy(true);
    try {
      await openOrgProCheckout(orgId, org.name, interval, gstin.value, {
        onPaid: () => setNotice('Payment received. Org Pro turns on once Razorpay confirms it, usually within a minute.'),
        onDismiss: () => setNotice('Checkout closed before payment. You can start again any time.'),
      });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!window.confirm('Cancel Org Pro? It stays on until the end of the period you have already paid for.')) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await cancelOrgPro(orgId);
      setNotice('Cancellation requested. Org Pro stays on until the paid period ends.');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const cancelRequested = billing?.cancelRequested === true;

  return (
    <Panel>
      <PanelHeader title="Org Pro" />
      <div className="space-y-4 p-5 text-sm text-slate-700 dark:text-slate-300">
        <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-[13px] leading-relaxed dark:bg-white/5">
          <p>
            <span className="font-medium text-slate-900 dark:text-white">Free</span> includes up to {FREE_SEAT_LIMIT} people (the owner counts), tasks, projects, files up to{' '}
            {FREE_ATTACHMENT_BYTES / MB} MB, and {FREE_INVITE_EMAILS_PER_MONTH} invitation emails a month.
          </p>
          <p>
            <span className="font-medium text-slate-900 dark:text-white">Org Pro</span> removes the people and invitation limits, raises files to {PRO_ATTACHMENT_BYTES / MB} MB, and adds
            employee records, leave, attendance, chat rooms and company email domains.
          </p>
        </div>

        {active && planExpiresAt ? (
          <p>
            Org Pro is active until {planExpiresAt.toLocaleDateString()}.
            {cancelRequested ? ' Cancellation requested. It ends at that date.' : ''}
          </p>
        ) : billing?.status === 'past_due' ? (
          <p>A renewal payment failed and is being retried. Org Pro stays on only while the paid period lasts.</p>
        ) : (
          <p>Org Pro is not active for this organization.</p>
        )}

        {billingUnavailable && (
          <p role="alert" className="text-amber-700 dark:text-amber-300">
            Billing status could not be loaded. Refresh the page to try again.
          </p>
        )}

        {active && !cancelRequested && (
          <button type="button" className={btnSecondary} onClick={cancel} disabled={busy}>
            Cancel at the end of the period
          </button>
        )}

        {!active && (
          <form onSubmit={startCheckout} className="space-y-4" noValidate>
            <fieldset className="space-y-2">
              <legend className={labelCls}>How often to pay</legend>
              {ORG_INTERVAL_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-white/10">
                  <input
                    type="radio"
                    name="org-pro-interval"
                    value={opt.value}
                    checked={interval === opt.value}
                    onChange={() => setInterval(opt.value)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-medium text-slate-900 dark:text-white">{opt.label}</span>
                    <span className="block font-medium text-slate-700 dark:text-slate-200">{priceLineFor(opt.value)}</span>
                    <span className="block text-slate-500 dark:text-slate-400">{opt.note}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            {showGstin && (
              <div>
                <label htmlFor="org-pro-gstin" className={labelCls}>
                  GSTIN (optional)
                </label>
                <input
                  id="org-pro-gstin"
                  className={inputCls}
                  value={gstinText}
                  onChange={(e) => {
                    setGstinText(e.target.value);
                    if (gstinError) setGstinError(undefined);
                  }}
                  placeholder="15 characters, for example 27AAPFU0939F1ZV"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={15}
                  aria-invalid={gstinError ? true : undefined}
                  aria-describedby="org-pro-gstin-help"
                />
                <p id="org-pro-gstin-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  For Indian organizations. Leave it empty if you do not have one.
                </p>
                {gstinError && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {gstinError}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-600 dark:bg-white/5 dark:text-slate-300">
              <p>
                Razorpay takes the payment, and the amount it shows at checkout is what you pay. Org Pro renews automatically for the same
                period, at the price shown, until you cancel.
              </p>
              <p>
                Cancelling stops the next renewal. Org Pro stays on until the period you have paid for ends. Cancelling does not refund the
                period you are in. Refunds follow our{' '}
                <a href="/refunds" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Refund Policy</a>
                {' '}and the{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Terms of Service</a>.
              </p>
            </div>

            <button type="submit" className={btnPrimary} disabled={busy}>
              {busy ? 'Opening checkout…' : 'Start Org Pro'}
            </button>
          </form>
        )}

        {notice && <p role="status" className="text-emerald-700 dark:text-emerald-300">{notice}</p>}
        {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </Panel>
  );
}
