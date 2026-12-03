/** The 24 named event colours offered in the colour picker, plus the calendar's own colour as "Default". */
export const EVENT_COLORS: { name: string; hex: string }[] = [
  { name: 'Rose', hex: '#E8577A' },
  { name: 'Cherry', hex: '#C2185B' },
  { name: 'Coral', hex: '#F4745A' },
  { name: 'Tangerine', hex: '#F57C00' },
  { name: 'Amber', hex: '#F9A825' },
  { name: 'Gold', hex: '#C8A200' },
  { name: 'Banana', hex: '#FFE08A' },
  { name: 'Lime', hex: '#9CCC65' },
  { name: 'Basil', hex: '#2E7D32' },
  { name: 'Sage', hex: '#8FB996' },
  { name: 'Mint', hex: '#4DB6AC' },
  { name: 'Teal', hex: '#00897B' },
  { name: 'Peacock', hex: '#0097A7' },
  { name: 'Sky', hex: '#4FC3F7' },
  { name: 'Cobalt', hex: '#1E88E5' },
  { name: 'Indigo', hex: '#3949AB' },
  { name: 'Blueberry', hex: '#283593' },
  { name: 'Lavender', hex: '#B39DDB' },
  { name: 'Violet', hex: '#7E57C2' },
  { name: 'Grape', hex: '#7B2FBE' },
  { name: 'Orchid', hex: '#BA68C8' },
  { name: 'Magenta', hex: '#E91E63' },
  { name: 'Brick', hex: '#8D4E3B' },
  { name: 'Graphite', hex: '#616161' },
];

export function colorName(hex: string | null): string {
  if (!hex) return 'Default';
  return EVENT_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? 'Custom';
}
