/**
 * Organization-wide search: one list of what a person can open in an organization (its pages, projects, tasks, teams
 * and people), matched against what they type. Pure. The page supplies only the entries the signed-in person can read,
 * so the rules and the data each page already loads decide what is searchable.
 */

export type SearchKind = 'page' | 'project' | 'task' | 'team' | 'person';

export interface SearchEntry {
  kind: SearchKind;
  id: string;
  title: string;
  /** Shown under the title and matched too: a task's project, a project's status, a person's role. */
  detail: string;
  href: string;
}

export const SEARCH_KIND_LABEL: Record<SearchKind, string> = {
  page: 'Page',
  project: 'Project',
  task: 'Task',
  team: 'Team',
  person: 'Person',
};

/** When titles tie, pages come first and tasks last. */
const KIND_ORDER: SearchKind[] = ['page', 'project', 'team', 'person', 'task'];

/** Lower case, accents removed. */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** The words of a query, folded. */
export function searchTerms(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

/**
 * The entries that contain every word of the query in their title or detail. Titles that start with the first word come
 * first, then titles that contain more of the words, then kind order, then title.
 */
export function searchEntries(entries: readonly SearchEntry[], query: string, limit = 15): SearchEntry[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const hits = entries.flatMap((entry) => {
    const title = fold(entry.title);
    const text = `${title} ${fold(entry.detail)}`;
    if (!terms.every((t) => text.includes(t))) return [];
    return [{
      entry,
      title,
      prefix: title.startsWith(terms[0]) ? 0 : 1,
      words: terms.filter((t) => title.includes(t)).length,
      kind: KIND_ORDER.indexOf(entry.kind),
    }];
  });
  hits.sort((a, b) => a.prefix - b.prefix || b.words - a.words || a.kind - b.kind || a.title.localeCompare(b.title));
  return hits.slice(0, limit).map((h) => h.entry);
}

export interface SearchSource {
  orgId: string;
  pages: Array<{ label: string; href: string }>;
  projects: Array<{ id: string; name: string; status: string }>;
  tasks: Array<{ id: string; projectId: string; title: string; status: string }>;
  teams: Array<{ id: string; name: string; description: string }>;
  people: Array<{ uid: string; name: string; role: string }>;
}

/** Everything in an organization that search can open, as entries. */
export function buildSearchEntries(src: SearchSource): SearchEntry[] {
  const base = `/orgs/${src.orgId}`;
  const projectName = new Map(src.projects.map((p) => [p.id, p.name]));
  const words = (s: string) => s.replace(/_/g, ' ');
  return [
    ...src.pages.map((p): SearchEntry => ({ kind: 'page', id: p.href, title: p.label, detail: '', href: p.href })),
    ...src.projects.map((p): SearchEntry => ({
      kind: 'project', id: p.id, title: p.name, detail: words(p.status), href: `${base}/projects/${p.id}`,
    })),
    ...src.tasks.map((t): SearchEntry => ({
      kind: 'task',
      id: t.id,
      title: t.title,
      detail: `${projectName.get(t.projectId) ?? 'Project'} · ${words(t.status)}`,
      href: `${base}/projects/${t.projectId}?task=${t.id}`,
    })),
    ...src.teams.map((t): SearchEntry => ({ kind: 'team', id: t.id, title: t.name, detail: t.description, href: `${base}/teams/${t.id}` })),
    ...src.people.map((p): SearchEntry => ({ kind: 'person', id: p.uid, title: p.name, detail: p.role, href: `${base}/people` })),
  ];
}
