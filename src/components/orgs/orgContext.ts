import { createContext, useContext } from 'react';
import type { OrgDoc, OrgMember, OrgRole } from '@/data/orgsRepo';
import { canManageOrg, isStaff } from '@/lib/orgLogic';
import type { TimePolicy } from '@/lib/orgTime';

/** What every page under /orgs/:orgId knows about the organization and the signed-in person. */
export interface OrgCtx {
  orgId: string;
  org: OrgDoc;
  role: OrgRole;
  uid: string;
  /** Owner, admin, manager or member: sees every project and can edit tasks. */
  staff: boolean;
  /** Owner or admin: settings, invitations, roles, teams and departments. */
  manage: boolean;
  members: OrgMember[];
  memberName: (uid: string) => string;
  timeTrackingOn: boolean;
  /** The organization's working day, overtime and budget limits. */
  policy: TimePolicy;
}

export const OrgContext = createContext<OrgCtx | null>(null);

export function useOrg(): OrgCtx {
  const value = useContext(OrgContext);
  if (!value) throw new Error('useOrg must be used inside an organization page');
  return value;
}

/** Builds the context value from the loaded organization and membership. */
export function buildOrgCtx(orgId: string, org: OrgDoc, role: OrgRole, uid: string, members: OrgMember[]): OrgCtx {
  const names = new Map(members.map((m) => [m.uid, m.displayName]));
  return {
    orgId,
    org,
    role,
    uid,
    staff: isStaff(role),
    manage: canManageOrg(role),
    members,
    memberName: (id) => names.get(id) || (id === uid ? 'You' : 'Member'),
    timeTrackingOn: org.timeTrackingEnabled,
    policy: org.timePolicy,
  };
}
