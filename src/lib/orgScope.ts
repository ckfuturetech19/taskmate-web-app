/**
 * The organization the person last opened. The top bar's "Organization" switch goes back to it, so one click returns
 * them to the organization they were working in.
 */
const KEY = 'taskmate_last_org';

export function rememberOrg(orgId: string): void {
  try {
    localStorage.setItem(KEY, orgId);
  } catch {
    /* storage unavailable: the switch goes to the organizations list */
  }
}

export function rememberedOrgId(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
