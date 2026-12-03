/**
 * Departments and subdepartments. A department can sit under one parent, and only top-level departments can be
 * parents, so the tree is two levels deep and cannot loop. The rules (../taskmate/firestore.rules) check the same.
 * Pure functions, so they are unit tested.
 */

/** The part of a department these helpers read. */
export interface DepartmentNode {
  id: string;
  name: string;
  parentId: string | null;
}

/** Departments with no parent, by name. */
export function topLevelDepartments<T extends DepartmentNode>(depts: readonly T[]): T[] {
  return depts.filter((d) => !d.parentId).sort(byName);
}

/** The subdepartments of `parentId`, by name. */
export function subdepartmentsOf<T extends DepartmentNode>(depts: readonly T[], parentId: string): T[] {
  return depts.filter((d) => d.parentId === parentId).sort(byName);
}

/**
 * The departments a department may be moved under: the top-level ones except itself. A department that has
 * subdepartments of its own stays top-level, so none is offered.
 */
export function parentChoices<T extends DepartmentNode>(depts: readonly T[], editingId: string | null): T[] {
  if (editingId && depts.some((d) => d.parentId === editingId)) return [];
  return topLevelDepartments(depts).filter((d) => d.id !== editingId);
}

/** "Parent / Child" for a subdepartment, the plain name otherwise; '' when there is no such department. */
export function departmentLabel<T extends DepartmentNode>(depts: readonly T[], id: string | null): string {
  if (!id) return '';
  const d = depts.find((x) => x.id === id);
  if (!d) return '';
  const parent = d.parentId ? depts.find((x) => x.id === d.parentId) : undefined;
  return parent ? `${parent.name} / ${d.name}` : d.name;
}

const byName = (a: DepartmentNode, b: DepartmentNode) => a.name.localeCompare(b.name);
