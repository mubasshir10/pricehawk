import { norm } from './normalize.js';

const AREA_TOLERANCE = 0.06; // listings within 6% area are treated as the same unit

/**
 * Group listings that look like the same property across sites
 * (same city + locality/project + BHK + near-identical area), then
 * rank the sites inside each group by price per sqft.
 */
export function matchProperties(listings) {
  const groups = [];
  // same place = same project name, or same locality (sites format these differently)
  const samePlace = (a, b) =>
    (a.project && b.project && norm(a.project) === norm(b.project)) ||
    (a.locality && b.locality && norm(a.locality) === norm(b.locality));
  for (const l of listings) {
    const g = groups.find(
      (x) =>
        norm(x.items[0].city) === norm(l.city) &&
        x.items[0].bhk === l.bhk &&
        Math.abs(x.areaSqft - l.areaSqft) / x.areaSqft <= AREA_TOLERANCE &&
        x.items.some((i) => samePlace(i, l)),
    );
    if (g) g.items.push(l);
    else groups.push({ key: `${norm(l.city)}|${norm(l.project || l.locality)}|${l.bhk ?? '?'}`, areaSqft: l.areaSqft, items: [l] });
  }

  return groups
    .filter((g) => new Set(g.items.map((i) => i.source)).size >= 2)
    .map((g) => {
      // one row per site: keep that site's cheapest ₹/sqft
      const bySite = new Map();
      for (const it of g.items) {
        const cur = bySite.get(it.source);
        if (!cur || it.pricePerSqft < cur.pricePerSqft) bySite.set(it.source, it);
      }
      const offers = [...bySite.values()].sort((a, b) => a.pricePerSqft - b.pricePerSqft);
      const best = offers[0];
      const worst = offers[offers.length - 1];
      const first = offers[0];
      return {
        id: g.key + '|' + Math.round(g.areaSqft),
        title: first.project || first.title,
        locality: first.locality,
        city: first.city,
        bhk: first.bhk,
        areaSqft: Math.round(g.areaSqft),
        offers,
        bestSource: best.source,
        bestPrice: best.price,
        savingsRupees: worst.price - best.price,
        savingsPct: Math.round(((worst.pricePerSqft - best.pricePerSqft) / worst.pricePerSqft) * 1000) / 10,
      };
    })
    .sort((a, b) => b.savingsPct - a.savingsPct);
}

/** Which site is cheapest overall, and how often it wins head-to-head. */
export function siteSummary(listings, matches) {
  const sources = [...new Set(listings.map((l) => l.source))];
  const wins = Object.fromEntries(sources.map((s) => [s, 0]));
  for (const m of matches) wins[m.bestSource] = (wins[m.bestSource] || 0) + 1;

  const rows = sources.map((source) => {
    const mine = listings.filter((l) => l.source === source);
    const ppsf = mine.map((l) => l.pricePerSqft).sort((a, b) => a - b);
    const median = ppsf[Math.floor(ppsf.length / 2)];
    const avg = Math.round(ppsf.reduce((s, v) => s + v, 0) / ppsf.length);
    return { source, count: mine.length, medianPpsf: median, avgPpsf: avg, wins: wins[source] || 0 };
  });
  rows.sort((a, b) => (b.wins - a.wins) || (a.medianPpsf - b.medianPpsf));
  return rows;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * Area-level view for when exact-flat matches are rare: median ₹/sqft per locality per site,
 * for localities that two or more sites list. Locality is matched on its first word
 * ("Baner Annexe" and "Baner" count as the same area).
 */
export function areaComparison(listings) {
  const areas = new Map();
  for (const l of listings) {
    const key = norm(l.locality || '').split(' ')[0];
    if (!key) continue;
    const a = areas.get(key) ?? { area: l.locality, bySite: new Map() };
    if (!a.bySite.has(l.source)) a.bySite.set(l.source, []);
    a.bySite.get(l.source).push(l.pricePerSqft);
    areas.set(key, a);
  }
  return [...areas.values()]
    .filter((a) => a.bySite.size >= 2)
    .map((a) => {
      const offers = [...a.bySite].map(([source, v]) => ({ source, count: v.length, medianPpsf: median(v) }))
        .sort((x, y) => x.medianPpsf - y.medianPpsf);
      const gap = offers[offers.length - 1].medianPpsf - offers[0].medianPpsf;
      return { area: a.area, offers, bestSource: offers[0].source, gapPct: Math.round((gap / offers[offers.length - 1].medianPpsf) * 1000) / 10 };
    })
    .sort((a, b) => b.offers.length - a.offers.length || b.gapPct - a.gapPct);
}
