// Runs on the six portals. Finds listing cards on the page you are viewing and hands them to
// background.js, which forwards them to your local dashboard. It only reads text that is already
// on screen: no clicking, no extra requests to the portal.
(() => {
  const HOSTS = {
    '99acres.com': '99acres',
    'magicbricks.com': 'MagicBricks',
    'housing.com': 'Housing.com',
    'nobroker.in': 'NoBroker',
    'squareyards.com': 'Square Yards',
    'commonfloor.com': 'CommonFloor',
  };
  const host = location.hostname.replace(/^www\./, '');
  const site = Object.entries(HOSTS).find(([h]) => host === h || host.endsWith('.' + h))?.[1];
  if (!site) return;

  // per-site tweaks (mirrors server/scrapers.js)
  const LINK_CONTAINS = { CommonFloor: '/listing/' };
  const SKIP_TITLE = { CommonFloor: /plot|land|villa/i };

  const CITY_ALIASES = {
    mumbai: 'Mumbai', delhi: 'Delhi', bengaluru: 'Bengaluru', bangalore: 'Bengaluru', pune: 'Pune',
    hyderabad: 'Hyderabad', chennai: 'Chennai', kolkata: 'Kolkata', gurgaon: 'Gurgaon', gurugram: 'Gurgaon',
    noida: 'Noida', ahmedabad: 'Ahmedabad', aurangabad: 'Aurangabad', 'chhatrapati sambhajinagar': 'Aurangabad',
    nagpur: 'Nagpur', nashik: 'Nashik', thane: 'Thane', jaipur: 'Jaipur', lucknow: 'Lucknow', surat: 'Surat',
    indore: 'Indore', bhopal: 'Bhopal', kochi: 'Kochi', coimbatore: 'Coimbatore', chandigarh: 'Chandigarh',
    vadodara: 'Vadodara', visakhapatnam: 'Visakhapatnam', patna: 'Patna', kolhapur: 'Kolhapur', solapur: 'Solapur',
  };
  let searchedCity = null; // set on tabs the dashboard opened: the city you typed there
  const findCity = (text) => {
    const t = String(text || '').toLowerCase();
    for (const [k, v] of Object.entries(CITY_ALIASES)) if (new RegExp(`\\b${k}\\b`).test(t)) return v;
    return null;
  };

  // --- parsing (same rules as server/normalize.js) ---
  function parsePrice(text) {
    const t = text.replace(/,/g, '');
    const m = t.match(/₹\s*([\d.]+)\s*(Cr|Crore|Lac|Lakh|L|K)?/i) || t.match(/(?<![\d.])([\d.]+)\s*(Cr|Crore|Lac|Lakh|L)\b/i);
    if (!m) return null;
    const n = parseFloat(m[1]);
    if (Number.isNaN(n)) return null;
    const u = (m[2] || '').toLowerCase();
    if (u.startsWith('cr')) return Math.round(n * 1e7);
    if (u === 'lac' || u === 'lakh' || u === 'l') return Math.round(n * 1e5);
    if (u === 'k') return Math.round(n * 1e3);
    return Math.round(n);
  }
  function parseArea(text) {
    const m = text.replace(/,/g, '').match(/([\d.]+)\s*(sq\.?\s?ft|sqft|sq\.?\s?yd|sq\.?\s?m)/i);
    if (!m) return null;
    const n = parseFloat(m[1]);
    const u = m[2].toLowerCase().replace(/[\s.]/g, '');
    if (u.startsWith('sqyd')) return Math.round(n * 9);
    if (u.startsWith('sqm')) return Math.round(n * 10.7639);
    return Math.round(n);
  }
  const parseBhk = (text) => {
    const m = text.match(/(\d)\s*(?:\+\s*\d\s*)?BHK/i);
    return m ? parseInt(m[1], 10) : null;
  };
  // ".../flat-for-sale-in-wanowrie-pune-at-silver-astra/abc" -> "Silver Astra"
  const slugProject = (href) => {
    const m = href.match(/-at-([a-z0-9-]+)\//i);
    return m ? m[1].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : null;
  };

  function cards() {
    const seen = new Set();
    const out = [];
    const need = LINK_CONTAINS[site];
    for (const a of document.querySelectorAll('a[href]')) {
      const href = a.href;
      if (!/^https?:/.test(href) || seen.has(href) || (need && !href.includes(need))) continue;
      let el = a;
      for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
        const t = el.innerText || '';
        const hasPrice = t.includes('₹') || /(^|\s)\d[\d.]*\s*(Cr|L)\b/.test(t);
        if (hasPrice && /\d\s*sq\.?\s?(ft|yd|m)/i.test(t) && t.length < 900) {
          seen.add(href);
          out.push({ href, text: t });
          break;
        }
      }
    }
    return out;
  }

  const pageCity = findCity(location.pathname + ' ' + document.title);

  function toListing(c) {
    const lines = c.text.split('\n').map((s) => s.trim()).filter(Boolean);
    const title = lines.find((l) => /bhk|apartment|flat|floor/i.test(l)) || lines[0];
    if (SKIP_TITLE[site]?.test(title)) return null;
    const city = searchedCity || findCity(title) || pageCity;
    if (!city) return null;
    // "2 BHK Flat for Sale in <Project>, <Locality>, <City>" -> parts after "in", minus the trailing city
    const parts = (title.match(/\bin\s+(.+)$/i)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length && parts[parts.length - 1].toLowerCase() === city.toLowerCase()) parts.pop();
    return {
      title: title.slice(0, 200),
      project: parts.length > 1 ? parts[0] : slugProject(c.href),
      locality: parts.length > 1 ? parts[1] : parts[0] || null,
      city,
      bhk: parseBhk(c.text),
      areaSqft: parseArea(c.text),
      price: parsePrice(c.text),
      url: c.href,
    };
  }

  // --- sending ---
  const sent = new Map(); // url -> "price|area" so a changed price is re-sent but repeats are not
  let timer;
  function scan() {
    const fresh = [];
    for (const c of cards()) {
      const l = toListing(c);
      if (!l || !l.price || !l.areaSqft) continue;
      const sig = `${l.price}|${l.areaSqft}`;
      if (sent.get(l.url) === sig) continue;
      sent.set(l.url, sig);
      fresh.push(l);
    }
    if (fresh.length) {
      try {
        chrome.runtime.sendMessage({ type: 'listings', site, listings: fresh, total: sent.size });
      } catch { /* extension was reloaded; the page needs a refresh */ }
    }
  }
  // On tabs the dashboard opened for you, scroll down a few screens so lazy-loaded listings appear
  // (the same thing you would do by hand), then go back to the top.
  function autoScroll() {
    let n = 0;
    const step = setInterval(() => {
      window.scrollBy(0, Math.round(window.innerHeight * 0.9));
      if (++n >= 8) { clearInterval(step); window.scrollTo(0, 0); }
    }, 1200);
  }
  try {
    chrome.runtime.sendMessage({ type: 'auto?' }, (res) => {
      if (!res?.auto) return;
      searchedCity = res.city || null;
      autoScroll();
    });
  } catch { /* extension reloaded */ }

  // listings load lazily as you scroll, so rescan (debounced) on DOM changes
  const schedule = () => { clearTimeout(timer); timer = setTimeout(scan, 1500); };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
})();
