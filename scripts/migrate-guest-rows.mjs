#!/usr/bin/env node
/**
 * One-off migration: moves each calendar event's guest list out of the event document.
 *
 *   users/{uid}/calendar_events/{id}   guests[]  rsvps{}  guestEmails[]
 * becomes
 *   users/{uid}/calendar_events/{id}/guests/{emailKey}   { id, email, name, optional, response, addedAt, updatedAt }
 * and the three legacy fields are removed from the event. Rows are written first, so a guest keeps
 * access at every step.
 *
 * Dry run is the default and writes nothing. Run order for production: this script (with --apply),
 * then deploy firestore.rules, then deploy the web app. Until the rules are deployed, legacy events
 * keep working; after them, an event without rows is unreadable to its guests.
 *
 * Usage:
 *   node scripts/migrate-guest-rows.mjs                                  dry run against the local emulator
 *   node scripts/migrate-guest-rows.mjs --apply                          write against the local emulator
 *   node scripts/migrate-guest-rows.mjs --host https://firestore.googleapis.com --project <id> --token <access token> --allow-remote
 * A remote host is refused unless --allow-remote is given. Do not run it against production without the owner's approval.
 */
import { writeFileSync } from 'node:fs';

const args = parseArgs(process.argv.slice(2));
const host = (args.host ?? 'http://127.0.0.1:8085').replace(/\/$/, '');
const project = args.project ?? 'demo-taskmate-web';
const token = args.token ?? 'owner';
const apply = args.apply === true;
const reportPath = args.report ?? 'migrate-guest-rows-report.json';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
if (!isLocal && args['allow-remote'] !== true) {
  console.error(`Refusing to run against ${host} without --allow-remote.`);
  process.exit(1);
}

const base = `${host}/v1/projects/${project}/databases/(default)/documents`;
const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
const REPLIES = ['yes', 'no', 'maybe', 'waiting'];
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const EVENT_NAME = /documents\/users\/([^/]+)\/calendar_events\/([^/]+)$/;

async function api(method, url, body) {
  const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

/** Firestore REST value to a plain JavaScript value. */
function decode(v) {
  if (v === undefined || v === null) return null;
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(decode);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, decode(x)]));
  return null;
}

/** Plain JavaScript value to a Firestore REST value. */
function encode(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } };
}

/** The guest rows one legacy event becomes, plus the guests that cannot be migrated and why. */
export function rowsFromLegacy(fields, now) {
  const guests = Array.isArray(fields.guests) ? fields.guests : [];
  const rsvps = fields.rsvps && typeof fields.rsvps === 'object' ? fields.rsvps : {};
  const createdAt = typeof fields.createdAt === 'string' ? fields.createdAt : now;
  const rows = new Map();
  const skipped = [];
  for (const g of guests) {
    const email = String(g?.email ?? '').trim();
    const key = email.toLowerCase();
    if (!EMAIL.test(key)) {
      skipped.push({ email, reason: 'not a valid address' });
      continue;
    }
    if (rows.has(key)) {
      skipped.push({ email, reason: 'listed twice (the first entry is kept)' });
      continue;
    }
    const reply = rsvps[key];
    const stored = g.response;
    const response = REPLIES.includes(reply) ? reply : REPLIES.includes(stored) ? stored : 'waiting';
    rows.set(key, {
      id: String(g.id || key),
      email,
      name: String(g.name ?? ''),
      optional: g.optional === true,
      response,
      addedAt: createdAt,
      updatedAt: now,
    });
  }
  return { rows, skipped };
}

async function main() {
  const now = new Date().toISOString();
  // One query per legacy field (Firestore allows a single IS_NOT_NULL filter per query), merged by document name.
  const found = new Map();
  for (const field of ['guests', 'guestEmails', 'rsvps']) {
    const query = {
      structuredQuery: {
        from: [{ collectionId: 'calendar_events', allDescendants: true }],
        where: { unaryFilter: { op: 'IS_NOT_NULL', field: { fieldPath: field } } },
      },
    };
    const results = await api('POST', `${base}:runQuery`, query);
    for (const r of results) if (r.document) found.set(r.document.name, r.document);
  }
  const docs = [...found.values()].map((document) => ({ document }));
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} against ${host} (project ${project}): ${docs.length} event(s) with a legacy guest list.`);

  const report = { host, project, apply, runAt: now, events: [], totals: { events: 0, rows: 0, skipped: 0 } };
  for (const { document } of docs) {
    const m = EVENT_NAME.exec(document.name);
    if (!m) continue;
    const [, uid, eventId] = m;
    const fields = Object.fromEntries(Object.entries(document.fields ?? {}).map(([k, v]) => [k, decode(v)]));
    const { rows, skipped } = rowsFromLegacy(fields, now);
    const eventUrl = `${base}/users/${uid}/calendar_events/${eventId}`;
    const entry = { uid, eventId, title: fields.title ?? '', rows: [...rows.keys()], skipped };
    report.events.push(entry);
    report.totals.events += 1;
    report.totals.rows += rows.size;
    report.totals.skipped += skipped.length;
    console.log(`- ${uid}/${eventId} "${entry.title}": ${rows.size} row(s)${skipped.length ? `, ${skipped.length} skipped` : ''}`);

    if (!apply) continue;
    for (const [key, row] of rows) {
      // The key is a lower-cased address with no "/" (EMAIL above), so it is a valid document id as it is.
      await api('PATCH', `${eventUrl}/guests/${key}`, { fields: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, encode(v)])) });
    }
    // Rows are in place; only now does the event lose its legacy fields.
    await api(
      'PATCH',
      `${eventUrl}?updateMask.fieldPaths=guests&updateMask.fieldPaths=guestEmails&updateMask.fieldPaths=rsvps`,
      { fields: {} },
    );
  }

  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n${report.totals.events} event(s), ${report.totals.rows} row(s), ${report.totals.skipped} skipped. Report: ${reportPath}`);
  if (!apply) console.log('Nothing was written. Run again with --apply to migrate.');
}

function parseArgs(list) {
  const out = {};
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = list[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

if (process.argv[1]?.endsWith('migrate-guest-rows.mjs')) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
