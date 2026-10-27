// Dev check: runs extension/content.js on real portal pages with a stubbed chrome.runtime,
// then posts the captured listings to the local server like background.js does.
// usage: node scripts/ext-test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentJs = fs.readFileSync(path.join(root, 'extension/content.js'), 'utf8');

const PAGES = [
  ['CommonFloor', 'https://www.commonfloor.com/pune-property/for-sale'],
  ['MagicBricks', 'https://www.magicbricks.com/property-for-sale/residential-real-estate?proptype=Multistorey-Apartment,Builder-Floor-Apartment&cityName=Pune'],
];

function post(origin, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      { host: '127.0.0.1', port: 3001, path: '/api/ingest', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...(origin ? { Origin: origin } : {}) } },
      (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => resolve(`${res.statusCode} ${t}`)); },
    );
    req.on('error', reject);
    req.end(data);
  });
}

const browser = await chromium.launch({ headless: true });
for (const [site, url] of PAGES) {
  const ctx = await browser.newContext({ locale: 'en-IN', viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__msgs = [];
    window.chrome = { runtime: { sendMessage: (m) => window.__msgs.push(m) } };
  });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 });
  await page.waitForTimeout(2500);
  await page.evaluate(contentJs); // the extension injects content.js at document_idle
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 1800); await page.waitForTimeout(600); }
  await page.waitForTimeout(2500);
  const msgs = await page.evaluate(() => window.__msgs);
  const listings = msgs.flatMap((m) => m.listings ?? []);
  console.log(`${site}: ${msgs.length} message(s), ${listings.length} listings`, JSON.stringify(listings[0] ?? null).slice(0, 300));
  if (listings.length) {
    console.log('  as extension :', await post('chrome-extension://abcdefghijklmnop', { site, listings }));
    console.log('  as web page  :', await post('https://evil.example', { site, listings }));
    console.log('  no origin    :', await post(null, { site, listings }));
  }
  await ctx.close();
}
await browser.close();
