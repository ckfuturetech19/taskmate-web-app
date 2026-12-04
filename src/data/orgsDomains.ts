/**
 * Company email domains of an organization. Owners and admins read the domain records (organizations/{org}/domains);
 * every change goes through a Cloud Function, which checks the caller's role and the DNS record itself. A client
 * cannot verify a domain or join anyone by writing a document.
 */
import { collection, onSnapshot } from 'firebase/firestore';
import type { DataContext } from './guard';
import { callOrgFunction } from './orgsCallable';

export type DomainStatus = 'pending' | 'verified' | 'conflict' | 'revoked';

export interface OrgDomain {
  domain: string;
  status: DomainStatus;
  autoJoin: boolean;
  /** Set while the domain is pending: the TXT record value to add (the record name is _taskmate-verification.{domain}). */
  token: string | null;
}

const STATUSES: readonly DomainStatus[] = ['pending', 'verified', 'conflict', 'revoked'];

export const domainFromDoc = (id: string, d: Record<string, unknown>): OrgDomain => ({
  domain: typeof d.domain === 'string' ? d.domain : id,
  status: STATUSES.includes(d.status as DomainStatus) ? (d.status as DomainStatus) : 'pending',
  autoJoin: d.autoJoin === true,
  token: typeof d.token === 'string' ? d.token : null,
});

/** Live list of an organization's domains. Only owners and admins can read it. */
export function subscribeOrgDomains(
  c: DataContext,
  orgId: string,
  onData: (domains: OrgDomain[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    collection(c.db, 'organizations', orgId, 'domains'),
    (snap) => onData(snap.docs.map((d) => domainFromDoc(d.id, d.data() as Record<string, unknown>)).sort((a, b) => a.domain.localeCompare(b.domain))),
    onError,
  );
}

export interface DomainRecordInfo {
  domain: string;
  status: DomainStatus;
  recordName?: string;
  recordValue?: string;
  verified?: boolean;
  autoJoin?: boolean;
}

export const requestDomainVerification = (orgId: string, domain: string) =>
  callOrgFunction<DomainRecordInfo>('requestOrgDomainVerification', { orgId, domain });

export const checkDomainVerification = (orgId: string, domain: string) =>
  callOrgFunction<DomainRecordInfo>('checkOrgDomainVerification', { orgId, domain });

export const setDomainAutoJoin = (orgId: string, domain: string, enabled: boolean) =>
  callOrgFunction<DomainRecordInfo>('setOrgDomainAutoJoin', { orgId, domain, enabled });

export const revokeDomain = (orgId: string, domain: string) =>
  callOrgFunction<DomainRecordInfo>('revokeOrgDomain', { orgId, domain });

/** Joins the organization that holds the signed-in person's verified company domain, when it has auto-join on. */
export const joinByEmailDomain = () =>
  callOrgFunction<{ joined: boolean; orgId?: string; reason?: string }>('joinOrgByEmailDomain', {});
