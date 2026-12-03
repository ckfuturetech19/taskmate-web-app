import { describe, it, expect } from 'vitest';
import { crc32, makeZip } from './zip';

const bytesOf = (s: string) => new TextEncoder().encode(s);

describe('crc32', () => {
  it('matches the standard check value', () => {
    expect(crc32(bytesOf('123456789'))).toBe(0xcbf43926);
  });
});

describe('makeZip', () => {
  it('writes local headers, a central directory and an end record for each file', () => {
    const zip = makeZip(
      [
        { name: 'work.ics', text: 'BEGIN:VCALENDAR' },
        { name: 'café.ics', text: 'hello' },
      ],
      new Date(2026, 11, 3, 10, 0, 0),
    );
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // Starts with a local file header.
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // The end-of-central-directory record is the last 22 bytes and counts both entries.
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 8, true)).toBe(2);
    expect(view.getUint16(end + 10, true)).toBe(2);
    // The stored text is there byte for byte.
    const text = new TextDecoder().decode(zip);
    expect(text).toContain('BEGIN:VCALENDAR');
    expect(text).toContain('café.ics');
  });

  it('stores the CRC of each file in its local header', () => {
    const zip = makeZip([{ name: 'a.txt', text: '123456789' }]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint32(14, true)).toBe(0xcbf43926);
  });
});
