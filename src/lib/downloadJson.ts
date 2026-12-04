/** Saves a value as a JSON file in the browser's downloads. The object URL is released shortly after the click. */
export function downloadJson(fileName: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A date stamp for file names, such as 2026-12-04. */
export const fileDate = (): string => new Date().toISOString().slice(0, 10);
