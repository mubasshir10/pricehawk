// Helpers to turn the messy strings on listing pages into numbers.

export function parsePriceINR(text = '') {
  const t = String(text).replace(/,/g, '');
  // "₹1.25 Cr" or, on sites that drop the symbol, "1.25 Cr" / "85 L"
  const m = t.match(/₹\s*([\d.]+)\s*(Cr|Crore|Lac|Lakh|L|K)?/i) || t.match(/(?<![\d.])([\d.]+)\s*(Cr|Crore|Lac|Lakh|L)\b/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (Number.isNaN(n)) return null;
  const unit = (m[2] || '').toLowerCase();
  if (unit.startsWith('cr')) return Math.round(n * 1e7);
  if (unit === 'lac' || unit === 'lakh' || unit === 'l') return Math.round(n * 1e5);
  if (unit === 'k') return Math.round(n * 1e3);
  return Math.round(n);
}

export function parseAreaSqft(text = '') {
  const t = String(text).replace(/,/g, '');
  const m = t.match(/([\d.]+)\s*(sq\.?\s?ft|sqft|sq\.?\s?yd|sq\.?\s?m)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2].toLowerCase().replace(/[\s.]/g, '');
  if (unit.startsWith('sqyd')) return Math.round(n * 9);
  if (unit.startsWith('sqm')) return Math.round(n * 10.7639);
  return Math.round(n);
}

export function parseBhk(text = '') {
  const m = String(text).match(/(\d)\s*(?:\+\s*\d\s*)?BHK/i);
  return m ? parseInt(m[1], 10) : null;
}

export const norm = (s = '') =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(sector|phase|near|opp|opposite|behind|in|at|for|sale|flat|apartment|residential)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Cities that portals spell differently. Used when storing and looking up captured listings.
const CITY_CANON = {
  'chhatrapati sambhajinagar': 'aurangabad', sambhajinagar: 'aurangabad', bangalore: 'bengaluru',
  gurugram: 'gurgaon', bombay: 'mumbai', 'new delhi': 'delhi', poona: 'pune', madras: 'chennai', calcutta: 'kolkata',
};
export const canonCity = (c = '') => {
  const n = norm(c);
  return CITY_CANON[n] ?? n;
};

/** Fill price-per-sqft and drop rows that cannot be compared. */
export function finalize(listing) {
  const { price, areaSqft } = listing;
  if (!price || !areaSqft || areaSqft < 150) return null;
  return { ...listing, pricePerSqft: Math.round(price / areaSqft) };
}
