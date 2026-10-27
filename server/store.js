// Listings captured by the Chrome extension from pages the user opened themselves.
// Kept in memory and mirrored to data/ingested.json so a server restart doesn't lose them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { finalize, canonCity } from './normalize.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/ingested.json');
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // asking prices go stale; drop captures after a day
const MAX_PER_POST = 300;

const store = new Map(); // `${site}|${normCity}` -> Map(url -> listing)

function load() {
  try {
    for (const [k, rows] of Object.entries(JSON.parse(fs.readFileSync(FILE, 'utf8')))) {
      store.set(k, new Map(rows.map((r) => [r.url, r])));
    }
  } catch { /* first run */ }
}
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries([...store].map(([k, m]) => [k, [...m.values()]]))));
    } catch (e) { console.error('could not save ingested listings:', e.message); }
  }, 500);
}
load();

const str = (v, n = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Validate one listing from the extension. Returns null if it can't be trusted/used. */
function clean(site, l) {
  let url;
  try {
    url = new URL(l?.url);
  } catch { return null; }
  // the dashboard renders this as a link, so only plain web URLs are allowed (no javascript:)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const city = str(l.city, 40);
  if (!city) return null;
  const out = finalize({
    source: site,
    title: str(l.title, 200) ?? 'Property',
    project: str(l.project, 120),
    locality: str(l.locality, 120),
    city,
    bhk: Number.isInteger(l.bhk) && l.bhk >= 1 && l.bhk <= 10 ? l.bhk : null,
    areaSqft: num(l.areaSqft),
    price: num(l.price),
    url: url.href,
    image: null,
  });
  // reject absurd values (typos, parsing mistakes): ₹100 - ₹1000/sqft ... ₹2 lakh/sqft
  return out && out.pricePerSqft >= 100 && out.pricePerSqft <= 200000 ? { ...out, seenAt: Date.now() } : null;
}

export function ingest(site, rows) {
  let accepted = 0;
  for (const raw of Array.isArray(rows) ? rows.slice(0, MAX_PER_POST) : []) {
    const l = clean(site, raw);
    if (!l) continue;
    const key = `${site}|${canonCity(l.city)}`;
    if (!store.has(key)) store.set(key, new Map());
    store.get(key).set(l.url, l);
    accepted++;
  }
  if (accepted) save();
  return accepted;
}

export function captured(site, city) {
  const m = store.get(`${site}|${canonCity(city)}`);
  if (!m) return [];
  const cutoff = Date.now() - MAX_AGE_MS;
  return [...m.values()].filter((l) => l.seenAt >= cutoff).map(({ seenAt, ...l }) => l);
}

export function capturedStatus() {
  const cutoff = Date.now() - MAX_AGE_MS;
  return [...store].map(([k, m]) => {
    const [site] = k.split('|');
    const rows = [...m.values()].filter((l) => l.seenAt >= cutoff);
    return { site, city: rows[0]?.city, count: rows.length, newest: Math.max(0, ...rows.map((l) => l.seenAt)) };
  }).filter((r) => r.count);
}
