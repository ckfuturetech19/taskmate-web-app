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
    <label className="flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
      <span className="sr-only sm:not-sr-only">Organization</span>
      <select
        aria-label="Switch organization"
        value={currentOrgId}
        onChange={(e) => navigate(`/orgs/${e.target.value}`)}
        className={`${select} h-8 max-w-[200px] text-[13px]`}
      >
        {orgs.data.map((r) => (
          <option key={r.org.id} value={r.org.id}>{r.org.name}</option>
        ))}
      </select>
    </label>
  );
}
