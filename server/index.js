import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrapeSite, closeBrowser, SITE_CONFIG } from './scrapers.js';
import { demoListings, SITES, CITIES } from './demo.js';
import { searchUrl } from './links.js';
import { matchProperties, siteSummary, areaComparison } from './compare.js';
import { ingest, captured, capturedStatus } from './store.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const CACHE_TTL_MS = 10 * 60 * 1000; // be polite: never hit a site twice for the same query within 10 min
const cache = new Map();

// Listings the Chrome extension captured from pages the user opened themselves.
function fromBrowser(site, query, extra = {}) {
  const listings = captured(site, query.city);
  return listings.length
    ? { site, mode: 'browser', listings, ...extra }
    : { site, mode: 'failed', error: extra.error ?? 'Nothing captured yet: open this site in Chrome with the extension', listings: [], ...extra };
}

async function loadSite(site, query, mode) {
  const t0 = Date.now();
  if (mode === 'browser') return { ...fromBrowser(site, query), ms: 0 };

  const key = `${site}|${query.city}|${query.bhk || ''}|${mode}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { ...hit.value, cached: true };

  let value;
  if (mode === 'live') {
    if (!SITE_CONFIG[site]) {
      value = { ...fromBrowser(site, query, { error: 'Not scraped live: use the Chrome extension' }), ms: 0 };
    } else {
      try {
        const listings = await scrapeSite(site, query);
        value = { site, mode: 'live', listings, ms: Date.now() - t0 };
      } catch (err) {
        // never pad a live comparison with sample data; fall back only to what the user captured themselves
        const error = String(err.message || err).split('\n')[0];
        value = { ...fromBrowser(site, query, { error }), ms: Date.now() - t0 };
      }
    }
    // a live result is cached; one that fell back to browser data is not, so new captures show immediately
    if (value.mode === 'live') cache.set(key, { at: Date.now(), value });
    return value;
  }
  return { site, mode: 'demo', listings: demoListings(query.city, site, query), ms: Date.now() - t0 };
}

app.get('/api/meta', (_req, res) => res.json({ cities: CITIES, sites: SITES }));

// --- Chrome extension -> dashboard ---------------------------------------------------------
// Only the extension may write. Browsers set Origin themselves, so a web page cannot fake it.
app.post('/api/ingest', (req, res) => {
  if (!String(req.get('origin') || '').startsWith('chrome-extension://')) {
    return res.status(403).json({ error: 'ingest is only open to the Chrome extension' });
  }
  const { site, listings } = req.body ?? {};
  if (!SITES.includes(site)) return res.status(400).json({ error: 'unknown site' });
  res.json({ accepted: ingest(site, listings) });
});
app.get('/api/ingest/status', (_req, res) => res.json({ ok: true, captured: capturedStatus() }));

app.get('/api/search', async (req, res) => {
  const city = String(req.query.city || 'Pune').trim();
  const bhk = req.query.bhk ? Number(req.query.bhk) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const mode = ['sample', 'live', 'browser'].includes(req.query.mode) ? req.query.mode : 'sample';
  const query = { city, bhk };

  // sites run in parallel in their own browser contexts
  const results = await Promise.all(SITES.map((s) => loadSite(s, query, mode === 'sample' ? 'demo' : mode)));

  let listings = results.flatMap((r) => r.listings);
  if (bhk) listings = listings.filter((l) => !l.bhk || l.bhk === bhk);
  if (maxPrice) listings = listings.filter((l) => l.price <= maxPrice);

  const matches = matchProperties(listings);
  res.json({
    query: { city, bhk, maxPrice, mode },
    fetchedAt: new Date().toISOString(),
    sources: SITES.map((site) => {
      const r = results.find((x) => x.site === site);
      return {
        site, mode: r.mode, error: r.error, ms: r.ms, cached: !!r.cached, count: r.listings.length,
        openUrl: searchUrl(site, query), // always offered, so the user can check any site themselves
      };
    }),
    summary: siteSummary(listings, matches),
    matches,
    areas: areaComparison(listings),
    listings: listings.sort((a, b) => a.pricePerSqft - b.pricePerSqft),
  });
});

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
app.use(express.static(dist));

const port = process.env.PORT || 3001;
// personal tool: listen on this computer only, never the network
const server = app.listen(port, '127.0.0.1', () => console.log(`API on http://localhost:${port}`));
process.on('SIGINT', async () => { await closeBrowser(); server.close(); process.exit(0); });
