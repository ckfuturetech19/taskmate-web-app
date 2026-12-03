/** Builds the printable agenda used by the print preview. Pure string work, so it can be tested without a browser. */

export interface PrintRow {
  /** YYYY-MM-DD the item starts on. */
  day: string;
  /** Already formatted, e.g. "9:00 AM – 10:00 AM" or "All day". */
  time: string;
  title: string;
  location: string;
  /** Hex colour of the item. Ignored when the print is black and white. */
  color: string;
}

export interface PrintSpec {
  heading: string;
  rangeLabel: string;
  rows: PrintRow[];
  landscape: boolean;
  /** Body font size in points. */
  fontPt: number;
  colour: boolean;
}

export const PRINT_FONT_SIZES: Array<{ label: string; pt: number }> = [
  { label: 'Small', pt: 9 },
  { label: 'Medium', pt: 11 },
  { label: 'Large', pt: 13 },
];

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** "Thu, Dec 10, 2026" for a YYYY-MM-DD key. Built from the parts, so no time zone shifts the day. */
export function dayHeading(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/** Rows grouped by day in the order given (callers sort them first). */
export function groupRowsByDay(rows: PrintRow[]): Array<{ day: string; rows: PrintRow[] }> {
  const out: Array<{ day: string; rows: PrintRow[] }> = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.day === r.day) last.rows.push(r);
    else out.push({ day: r.day, rows: [r] });
  }
  return out;
}

export function buildPrintHtml(spec: PrintSpec): string {
  const groups = groupRowsByDay(spec.rows);
  const body =
    groups.length === 0
      ? '<p class="empty">Nothing is scheduled in this range.</p>'
      : groups
          .map(
            (g) => `<section class="day"><h2>${escapeHtml(dayHeading(g.day))}</h2><ul>${g.rows
              .map((r) => {
                const bar = spec.colour ? escapeHtml(r.color) : '#000';
                return `<li><span class="time">${escapeHtml(r.time)}</span><span class="bar" style="background:${bar}"></span><span class="what"><strong>${escapeHtml(r.title)}</strong>${r.location ? `<em> · ${escapeHtml(r.location)}</em>` : ''}</span></li>`;
              })
              .join('')}</ul></section>`,
          )
          .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(spec.heading)}</title><style>
    @page { size: ${spec.landscape ? 'landscape' : 'portrait'}; margin: 12mm; }
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: ${spec.fontPt}pt; color: #111; margin: 0; }
    h1 { font-size: 1.6em; margin: 0 0 2px; }
    .range { color: #555; margin: 0 0 16px; }
    .day { break-inside: avoid; margin-bottom: 14px; }
    .day h2 { font-size: 1.1em; border-bottom: 1px solid #999; padding-bottom: 3px; margin: 0 0 6px; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { display: flex; align-items: baseline; gap: 10px; padding: 4px 0; }
    .time { width: 9.5em; flex: none; color: #333; font-variant-numeric: tabular-nums; }
    .bar { width: 4px; align-self: stretch; border-radius: 2px; flex: none; }
    .what em { color: #555; font-style: normal; }
    .empty { color: #555; }
  </style></head><body>
    <h1>${escapeHtml(spec.heading)}</h1>
    <p class="range">${escapeHtml(spec.rangeLabel)}</p>
    ${body}
  </body></html>`;
}
