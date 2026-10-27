// Playwright scrapers. Every site uses the same generic card extractor: find links whose
// surrounding block contains a ₹ price and an area in sqft. That survives most markup
// changes, but each site's search URL below may need tuning against the live site.
import { chromium } from 'playwright';
import { parsePriceINR, parseAreaSqft, parseBhk, finalize } from './normalize.js';

const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

export const SITE_CONFIG = {
  '99acres': {
    url: ({ city, bhk }) =>
      `https://www.99acres.com/${bhk ? bhk + '-bhk-' : ''}flats-apartments-for-sale-in-${slug(city)}-ffid`,
  },
  MagicBricks: {
    url: ({ city, bhk }) =>
      `https://www.magicbricks.com/property-for-sale/residential-real-estate?proptype=Multistorey-Apartment,Builder-Floor-Apartment&cityName=${encodeURIComponent(cap(city))}${bhk ? '&bedroom=' + bhk : ''}`,
  },
  'Housing.com': {
    url: ({ city }) => `https://housing.com/in/buy/searches/${slug(city)}`,
  },
  'Square Yards': {
    url: ({ city }) => `https://www.squareyards.com/sale/property-for-sale-in-${slug(city)}`,
  },
  // Serves listings to a plain browser; shows prices as "1.32 Cr" without a ₹ sign and includes plots.
  CommonFloor: {
    url: ({ city }) => `https://www.commonfloor.com/${slug(city)}-property/for-sale`,
    linkContains: '/listing/',
    skipTitle: /plot|land|villa/i,
  },
};

// ".../flat-for-sale-in-wanowrie-pune-at-silver-astra/abc" -> "Silver Astra"
function slugProject(href) {
  const m = href.match(/-at-([a-z0-9-]+)\//i);
  return m ? m[1].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : null;
}

let browserPromise;
function getBrowser() {
  browserPromise ??= chromium.launch({ headless: true });
  return browserPromise;
}

// Runs inside the page.
function extractCards(linkContains) {
  const seen = new Set();
  const out = [];
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.href;
    if (!href || seen.has(href) || href.includes('#') && href.split('#')[0] === location.href) continue;
    if (linkContains && !href.includes(linkContains)) continue;
    let el = a;
    for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
      const t = el.innerText || '';
      const hasPrice = t.includes('₹') || /(^|\s)\d[\d.]*\s*(Cr|L)\b/.test(t);
      if (hasPrice && /\d\s*sq\.?\s?(ft|yd|m)/i.test(t) && t.length < 900) {
        seen.add(href);
        out.push({ href, text: t, img: el.querySelector('img')?.src || null });
        break;
      }
    }
  }
  return out;
}

export async function scrapeSite(site, query, { timeoutMs = 35000 } = {}) {
  const cfg = SITE_CONFIG[site];
  const browser = await getBrowser();
  const ctx = await browser.newContext({
    locale: 'en-IN',
    viewport: { width: 1366, height: 900 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  });
  const page = await ctx.newPage();
  try {
    const res = await page.goto(cfg.url(query), { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} (site is blocking automated access)`);
    await page.waitForTimeout(2500);
    for (let i = 0; i < 4; i++) { // trigger lazy loading
      await page.mouse.wheel(0, 1800);
      await page.waitForTimeout(500);
    }
    const cards = await page.evaluate(extractCards, cfg.linkContains);
    const listings = cards
      .map((c) => {
        const lines = c.text.split('\n').map((s) => s.trim()).filter(Boolean);
        const title = lines.find((l) => /bhk|apartment|flat|floor/i.test(l)) || lines[0];
        if (cfg.skipTitle?.test(title)) return null;
        // "2 BHK Flat for Sale in <Project>, <Locality>, <City>" -> parts after "in", minus the trailing city
        const parts = (title.match(/\bin\s+(.+)$/i)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (parts.length && parts[parts.length - 1].toLowerCase() === query.city.toLowerCase()) parts.pop();
        const project = parts.length > 1 ? parts[0] : slugProject(c.href);
        const locality = parts.length > 1 ? parts[1] : parts[0];
        return finalize({
          source: site,
          title,
          project,
          locality: locality || null,
          city: cap(query.city),
          bhk: parseBhk(c.text),
          areaSqft: parseAreaSqft(c.text),
          price: parsePriceINR(c.text),
          url: c.href,
          image: c.img,
        });
      })
      .filter(Boolean);
    if (!listings.length) throw new Error('No listings parsed (page layout changed or bot-check shown)');
    return listings;
  } finally {
    await ctx.close();
  }
}

export async function closeBrowser() {
  if (browserPromise) (await browserPromise).close();
}
