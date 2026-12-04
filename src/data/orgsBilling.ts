import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callOrgFunction } from './orgsCallable';
import type { OrgInterval, OrgPlanOffer } from '@/lib/orgBilling';

/**
 * Org Pro billing. The server starts subscriptions, cancels them and sets the plan. The browser only asks for a checkout
 * and shows the status it reads from `organizations/{orgId}/billing/subscription` (owners and admins can read it).
 */

export interface StartOrgProResult {
  subscriptionId: string;
  keyId: string;
  interval: OrgInterval;
}

export function startOrgPro(orgId: string, interval: OrgInterval, gstin: string | null): Promise<StartOrgProResult> {
  return callOrgFunction<StartOrgProResult>('createOrgSubscription', {
    orgId,
    interval,
    ...(gstin ? { gstin } : {}),
  });
}

export function cancelOrgPro(orgId: string): Promise<{ ok: boolean }> {
  return callOrgFunction<{ ok: boolean }>('cancelOrgSubscription', { orgId });
}

/** The three Org Pro prices, read from the Razorpay plans by the server. Any signed-in person may read them. */
export function loadOrgProPrices(): Promise<OrgPlanOffer[]> {
  return callOrgFunction<{ plans: OrgPlanOffer[] }>('getOrgProPlans', {}).then((res) => res.plans);
}

export interface OrgBillingState {
  /** Razorpay subscription status as the server last recorded it, or null when none exists. */
  status: string | null;
  interval: string | null;
  currentEnd: Date | null;
  cancelRequested: boolean;
}

export function watchOrgBilling(orgId: string, onChange: (state: OrgBillingState) => void, onError: (err: unknown) => void) {
  return onSnapshot(
    doc(db, 'organizations', orgId, 'billing', 'subscription'),
    (snap) => {
      const data = snap.exists() ? snap.data() : null;
      const end = data?.currentEnd;
      onChange({
        status: typeof data?.status === 'string' ? data.status : null,
        interval: typeof data?.interval === 'string' ? data.interval : null,
        currentEnd: end instanceof Timestamp ? end.toDate() : null,
        cancelRequested: data?.cancelRequested === true,
      });
    },
    onError,
  );
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void };
  }
}

let checkoutScript: Promise<void> | null = null;

/** Loads Razorpay Checkout once, from Razorpay's own host. */
export function loadRazorpayCheckout(): Promise<void> {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve();
  if (!checkoutScript) {
    checkoutScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        checkoutScript = null;
        reject(new Error('The payment page could not load. Check your connection and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return checkoutScript;
}

export interface OrgProCheckoutHandlers {
  /** The payment page reported success in the browser. Org Pro turns on only when the server hears from Razorpay. */
  onPaid: () => void;
  /** The person closed the payment window before paying. */
  onDismiss: () => void;
}

/**
 * Starts the subscription for an organization and opens Razorpay's payment window. Throws when the subscription cannot
 * be started or the payment page cannot open; the caller shows the message.
 */
export async function openOrgProCheckout(
  orgId: string,
  orgName: string,
  interval: OrgInterval,
  gstin: string | null,
  handlers: OrgProCheckoutHandlers,
): Promise<void> {
  const started = await startOrgPro(orgId, interval, gstin);
  await loadRazorpayCheckout();
  if (!window.Razorpay) throw new Error('The payment page did not load. Try again.');
  const checkout = new window.Razorpay({
    key: started.keyId,
    subscription_id: started.subscriptionId,
    name: 'TaskMate',
    description: `Org Pro for ${orgName}`,
    theme: { color: '#7a54b8' },
    handler: () => handlers.onPaid(),
    modal: { ondismiss: () => handlers.onDismiss() },
  });
  checkout.open();
}
