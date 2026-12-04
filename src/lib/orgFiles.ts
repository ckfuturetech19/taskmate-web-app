/**
 * Task files in an organization: which files may be attached, how they are named in Firebase Storage,
 * and the path they are stored under. Pure functions, so the rules can be unit tested.
 *
 * The same limits are enforced by ../taskmate/storage.rules and ../taskmate/firestore.rules: this module
 * refuses a file early so the person gets a clear message, the rules are what actually protects the data.
 */

/** Largest file a task can hold (10 MB). */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** File types a task can hold, by content type. Executables, scripts and archives of programs are not accepted. */
export const ATTACHMENT_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG image',
  'image/jpeg': 'JPEG image',
  'image/gif': 'GIF image',
  'image/webp': 'WebP image',
  'text/plain': 'Text',
  'text/csv': 'CSV',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel workbook',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint deck',
};

export const ATTACHMENT_NAME_MAX = 120;

export type AttachmentCheckInput = { name: string; size: number; type: string };

/**
 * Why a file cannot be attached, or null when it can. The first problem found is returned. `maxBytes` is the plan's
 * limit (5 MB on Free, 10 MB on Org Pro); the server checks the same limit in storage.rules.
 */
export function attachmentProblem(file: AttachmentCheckInput, maxBytes: number = MAX_ATTACHMENT_BYTES): string | null {
  if (!file.name.trim()) return 'The file needs a name.';
  if (!(file.size > 0)) return 'The file is empty.';
  if (file.size > maxBytes) return `Files can be up to ${maxBytes / (1024 * 1024)} MB on this plan.`;
  if (!Object.prototype.hasOwnProperty.call(ATTACHMENT_TYPES, file.type)) {
    return 'That file type is not allowed. Use a PDF, an image, a Word, Excel or PowerPoint file, or plain text or CSV.';
  }
  return null;
}

/**
 * A file name that is safe inside a storage path: no folders, no control characters, and a length limit.
 * The extension is kept so people can still open the download.
 */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const printable = Array.from(base)
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('');
  const cleaned = printable
    .replace(/[^A-Za-z0-9._ -]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const limited = cleaned.slice(0, ATTACHMENT_NAME_MAX);
  return limited && limited !== '.' && limited !== '..' ? limited : 'file';
}

/** Where a task file lives in Storage. The path mirrors the task's place in Firestore, which the storage rules read. */
export function attachmentStoragePath(orgId: string, projectId: string, taskId: string, fileId: string, name: string): string {
  return `organizations/${orgId}/projects/${projectId}/tasks/${taskId}/files/${fileId}-${safeFileName(name)}`;
}

/** A size for people to read: 840 B, 12 KB, 3.4 MB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The path pattern a stored attachment must match (the Firestore rule checks it against the task it belongs to). */
export function attachmentPathPrefix(orgId: string, projectId: string, taskId: string): string {
  return `organizations/${orgId}/projects/${projectId}/tasks/${taskId}/files/`;
}
