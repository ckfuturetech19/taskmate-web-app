import { describe, expect, it } from 'vitest';
import { departmentLabel, parentChoices, subdepartmentsOf, topLevelDepartments, type DepartmentNode } from './orgDepartments';

const depts: DepartmentNode[] = [
  { id: 'eng', name: 'Engineering', parentId: null },
  { id: 'ops', name: 'Operations', parentId: null },
  { id: 'web', name: 'Web', parentId: 'eng' },
  { id: 'api', name: 'API', parentId: 'eng' },
  { id: 'sales', name: 'Sales', parentId: null },
];

describe('the department label', () => {
  it('shows a subdepartment with its parent, and a top-level department by its name', () => {
    expect(departmentLabel(depts, 'web')).toBe('Engineering / Web');
    expect(departmentLabel(depts, 'sales')).toBe('Sales');
  });

  it('is empty when there is no department to name', () => {
    expect(departmentLabel(depts, null)).toBe('');
    expect(departmentLabel(depts, 'missing')).toBe('');
  });
});

describe('the department tree', () => {
  it('lists the top-level departments by name, and the subdepartments of one', () => {
    expect(topLevelDepartments(depts).map((d) => d.id)).toEqual(['eng', 'ops', 'sales']);
    expect(subdepartmentsOf(depts, 'eng').map((d) => d.id)).toEqual(['api', 'web']);
    expect(subdepartmentsOf(depts, 'sales')).toEqual([]);
  });

  it('offers only top-level departments as parents, never the department itself', () => {
    expect(parentChoices(depts, null).map((d) => d.id)).toEqual(['eng', 'ops', 'sales']);
    expect(parentChoices(depts, 'ops').map((d) => d.id)).toEqual(['eng', 'sales']);
  });

  it('offers no parent for a department that has subdepartments, since it must stay at the top', () => {
    expect(parentChoices(depts, 'eng')).toEqual([]);
  });

  it('never offers a subdepartment as a parent, so the tree stays two levels deep', () => {
    expect(parentChoices(depts, 'ops').some((d) => d.id === 'web')).toBe(false);
  });
});
