import { describe, expect, it } from 'vitest';
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES, attachmentPathPrefix, attachmentProblem, attachmentStoragePath, formatFileSize, safeFileName } from './orgFiles';

describe('file sizes for people', () => {
  it('reads bytes, kilobytes and megabytes', () => {
    expect(formatFileSize(840)).toBe('840 B');
    expect(formatFileSize(12 * 1024)).toBe('12 KB');
    expect(formatFileSize(Math.round(3.4 * 1024 * 1024))).toBe('3.4 MB');
    expect(formatFileSize(MAX_ATTACHMENT_BYTES)).toBe('10.0 MB');
  });
});

const PDF = 'application/pdf';

describe('attachment checks', () => {
  it('accepts an allowed type within the size limit', () => {
    expect(attachmentProblem({ name: 'spec.pdf', size: 2048, type: PDF })).toBeNull();
    expect(attachmentProblem({ name: 'plan.xlsx', size: MAX_ATTACHMENT_BYTES, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })).toBeNull();
  });

  it('refuses an empty file, a file with no name, and a file over the limit', () => {
    expect(attachmentProblem({ name: 'a.pdf', size: 0, type: PDF })).toMatch(/empty/);
    expect(attachmentProblem({ name: '   ', size: 10, type: PDF })).toMatch(/needs a name/);
    expect(attachmentProblem({ name: 'big.pdf', size: MAX_ATTACHMENT_BYTES + 1, type: PDF })).toMatch(/10 MB/);
  });

  it('refuses types that are not on the list, including programs and archives', () => {
    for (const type of ['application/x-msdownload', 'application/zip', 'text/html', 'application/javascript', '', 'image/svg+xml']) {
      expect(attachmentProblem({ name: 'x', size: 10, type }), type).toMatch(/not allowed/);
    }
  });

  it('lists the types a task can hold', () => {
    expect(Object.keys(ATTACHMENT_TYPES)).toContain(PDF);
    expect(Object.keys(ATTACHMENT_TYPES)).not.toContain('image/svg+xml');
  });
});

describe('safe file names', () => {
  it('keeps the name and extension of an ordinary file', () => {
    expect(safeFileName('Q3 report (final).pdf')).toBe('Q3 report _final_.pdf');
    expect(safeFileName('notes.txt')).toBe('notes.txt');
  });

  it('drops folders and path tricks', () => {
    expect(safeFileName('..\\..\\secret.pdf')).toBe('secret.pdf');
    expect(safeFileName('/etc/passwd')).toBe('passwd');
    expect(safeFileName('..')).toBe('file');
    expect(safeFileName('.')).toBe('file');
  });

  it('replaces unsafe characters and control characters', () => {
    expect(safeFileName('a\u0000b?c*.pdf')).toBe('ab_c_.pdf');
    expect(safeFileName('emoji 🎉.png')).toBe('emoji _.png');
  });

  it('limits the length', () => {
    expect(safeFileName('x'.repeat(300) + '.pdf').length).toBeLessThanOrEqual(120);
  });

  it('falls back to a generic name when nothing is left', () => {
    expect(safeFileName('???')).toBe('_');
    expect(safeFileName('')).toBe('file');
  });
});

describe('attachment storage path', () => {
  it('places the file under the task it belongs to', () => {
    expect(attachmentStoragePath('org1', 'proj1', 'task1', 'f9', 'spec.pdf')).toBe('organizations/org1/projects/proj1/tasks/task1/files/f9-spec.pdf');
    expect(attachmentStoragePath('org1', 'proj1', 'task1', 'f9', '../../evil.pdf')).toBe('organizations/org1/projects/proj1/tasks/task1/files/f9-evil.pdf');
  });

  it('uses a prefix that every task file path starts with', () => {
    const prefix = attachmentPathPrefix('org1', 'proj1', 'task1');
    expect(attachmentStoragePath('org1', 'proj1', 'task1', 'f9', 'a.pdf').startsWith(prefix)).toBe(true);
    expect(attachmentStoragePath('org1', 'proj1', 'task2', 'f9', 'a.pdf').startsWith(prefix)).toBe(false);
  });
});
