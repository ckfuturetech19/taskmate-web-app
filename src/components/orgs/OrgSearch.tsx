import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useAllOrgTasks, useProjects, useTeams } from '@/hooks/useOrgs';
import { buildSearchEntries, SEARCH_KIND_LABEL, searchEntries } from '@/lib/orgSearch';
import { useOrg } from './orgContext';

/**
 * Search across the organization from any of its pages. It covers what the signed-in person can read: the projects they
 * can see, the tasks in those projects, the teams, the people and the pages their role opens. Tasks load once they start
 * typing, and the results are only what the lists above already hold.
 */
export default function OrgSearch({ pages }: { pages: Array<{ label: string; href: string }> }) {
  const { orgId, staff, members } = useOrg();
  const [query, setQuery] = useState('');
  const open = query.trim() !== '';
  const projects = useProjects(orgId, staff);
  const teams = useTeams(orgId, open);
  // Guests get the tasks assigned to them in the projects they can see (the data layer uses an assignee query for them).
  const tasks = useAllOrgTasks(orgId, open ? projects.data.map((p) => p.id) : [], staff);

  const results = open
    ? searchEntries(buildSearchEntries({
      orgId,
      pages,
      projects: projects.data,
      tasks: tasks.data,
      teams: teams.data,
      people: members.map((m) => ({ uid: m.uid, name: m.displayName || 'Member', role: m.role })),
    }), query)
    : [];
  const close = () => setQuery('');

  return (
    <div role="search" className="relative w-full sm:w-64">
      <label htmlFor="org-search" className="sr-only">Search this organization</label>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        id="org-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        placeholder="Search projects, tasks, people"
        autoComplete="off"
        className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100"
      />
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-full min-w-[18rem] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-white/10 dark:bg-[#12121a]">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500 dark:text-slate-400">{tasks.loading ? 'Searching…' : 'Nothing matches that.'}</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-white/5">
              {results.map((r) => (
                <li key={`${r.kind}:${r.id}`}>
                  <Link to={r.href} onClick={close} className="block px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{SEARCH_KIND_LABEL[r.kind]}</span>
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{r.title}</span>
                    {r.detail && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.detail}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
