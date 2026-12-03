const FALLBACK_ZONES = ['UTC', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

/** Every zone the browser knows, with `current` always included. Falls back to a short list on older browsers. */
export function zoneChoices(current: string): string[] {
  let list = FALLBACK_ZONES;
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    if (supported && supported.length) list = supported;
  } catch {
    /* older browsers keep the fallback list */
  }
  return Array.from(new Set([current, ...list]));
}
