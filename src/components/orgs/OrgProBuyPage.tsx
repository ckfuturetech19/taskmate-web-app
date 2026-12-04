import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '@/components/app/AppLayout';
import { Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { useAuth } from '@/contexts/AuthContext';
import { loadOrgProPrices, openOrgProCheckout } from '@/data/orgsBilling';
import * as o from '@/data/orgsRepo';
import { useDataContext } from '@/hooks/useOrgs';
import {
  browserTimeZone,
  checkGstinInput,
  formatPlanPrice,
  isIndiaTimeZone,
  ORG_INTERVAL_OPTIONS,
  type OrgInterval,
  type OrgPlanOffer,
} from '@/lib/orgBilling';
import { label as labelCls } from './shared';
import { friendly } from './format';

/**
 * Buy Org Pro. The organization comes first: the person gives its details, the organization is created (creating one is
 * free), and only then does the payment for Org Pro start for that organization. Nothing is charged before it exists.
 */
export default function OrgProBuyPage() {
  const { user } = useAuth();
  const c = useDataContext();
  const displayName = user?.displayName || user?.name || '';
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ownerName, setOwnerName] = useState(displayName);
  const [interval, setInterval] = useState<OrgInterval>('monthly');
  const [gstinText, setGstinText] = useState('');
  const [gstinError, setGstinError] = useState<string | undefined>();
  const [showGstin] = useState(() => isIndiaTimeZone(browserTimeZone()));
  const [prices, setPrices] = useState<{ state: 'loading' | 'ready' | 'failed'; offers: OrgPlanOffer[] }>({ state: 'loading', offers: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ orgId: string; orgName: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    const offer = prices.offers.find((p) => p.interval === value);
    return offer?.available ? formatPlanPrice(offer) : 'Price unavailable right now';
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!c || busy) return;
    setError(null);
    const orgName = name.trim();
    if (!orgName) {
      setError('Give the organization a name.');
      return;
    }
    // The GSTIN is checked here for a quick message and again on the server. It is sent only when the field is shown.
    const gstin = checkGstinInput(showGstin ? gstinText : '');
    if (gstin.error) {
      setGstinError(gstin.error);
      return;
    }
    setGstinError(undefined);
    setBusy(true);

    let orgId: string;
    try {
      orgId = await o.createOrganization(c, { name: orgName, description, ownerName });
    } catch (err) {
      setError(friendly(err));
      setBusy(false);
      return;
    }
    // The organization exists now. Show it at once, so a failed payment never leads to creating it a second time.
    setCreated({ orgId, orgName });
    try {
      await openOrgProCheckout(orgId, orgName, interval, gstin.value, {
        onPaid: () => setNotice('Payment received. Org Pro turns on once Razorpay confirms it, usually within a minute.'),
        onDismiss: () => setNotice('Checkout closed before payment. Your organization is ready. You can pay for Org Pro from its Settings any time.'),
      });
    } catch (err) {
      setError(`The payment could not start: ${friendly(err)} Your organization is ready, so you can try the payment again from its Settings.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppLayout title="Start Org Pro">
      <div className="mx-auto max-w-2xl space-y-5">
        <Panel>
          <PanelHeader title={created ? 'Organization created' : 'Your organization'} />
          {created ? (
            <div className="space-y-4 p-5 text-sm text-slate-700 dark:text-slate-300">
              <p>{created.orgName} is created, and you are its owner.</p>
              {notice && <p role="status" className="text-emerald-700 dark:text-emerald-300">{notice}</p>}
              {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <Link to={`/orgs/${created.orgId}/settings`} className={btnPrimary}>Org Pro settings</Link>
                <Link to={`/orgs/${created.orgId}`} className={btnSecondary}>Open the organization</Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4 p-5" noValidate aria-label="Start Org Pro">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Creating an organization is free. Org Pro is the paid plan for the whole team, and it starts right after the organization is created.
              </p>

              <div className="space-y-1.5">
                <label htmlFor="buy-org-name" className={labelCls}>Organization name</label>
                <input id="buy-org-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="buy-org-description" className={labelCls}>Description (optional)</label>
                <input id="buy-org-description" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="buy-owner-name" className={labelCls}>Your name in the organization</label>
                <input id="buy-owner-name" maxLength={80} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} />
              </div>

              <fieldset className="space-y-2">
                <legend className={labelCls}>How often to pay</legend>
                {ORG_INTERVAL_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-white/10">
                    <input
                      type="radio"
                      name="buy-org-interval"
                      value={opt.value}
                      checked={interval === opt.value}
                      onChange={() => setInterval(opt.value)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block font-medium text-slate-900 dark:text-white">{opt.label}</span>
                      <span className="block font-medium text-slate-700 dark:text-slate-200">{priceLineFor(opt.value)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {showGstin && (
                <div className="space-y-1.5">
                  <label htmlFor="buy-org-gstin" className={labelCls}>GSTIN (optional)</label>
                  <input
                    id="buy-org-gstin"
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
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">For Indian organizations. Leave it empty if you do not have one.</p>
                  {gstinError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{gstinError}</p>}
                </div>
              )}

              {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

              <button type="submit" disabled={busy || !c} className={btnPrimary}>
                {busy ? 'Creating and opening payment…' : 'Create organization and continue to payment'}
              </button>
            </form>
          )}
        </Panel>
      </div>
    </AppLayout>
  );
}
