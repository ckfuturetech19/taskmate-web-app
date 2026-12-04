import { useNavigate } from 'react-router-dom';
import { useMyOrgs } from '@/hooks/useOrgs';
import { select } from './shared';

/**
 * Switch between the organizations you belong to. Shown only when there is more than one, so a single-organization
 * account sees no extra control.
 */
export default function OrgSwitcher({ currentOrgId }: { currentOrgId: string }) {
  const orgs = useMyOrgs();
  const navigate = useNavigate();
  if (orgs.loading || orgs.data.length < 2) return null;
  return (
    <select
      aria-label="Switch organization"
      value={currentOrgId}
      onChange={(e) => navigate(`/orgs/${e.target.value}`)}
      className={`${select} h-9 w-full text-[13px]`}
    >
      {orgs.data.map((r) => (
        <option key={r.org.id} value={r.org.id}>{r.org.name}</option>
      ))}
    </select>
  );
}
