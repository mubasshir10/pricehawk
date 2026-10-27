// Search-page URLs for every portal, used for the "open in your browser" buttons.
// Unlike scraping, these never fetch anything: the user's own browser makes the visit.
import { SITE_CONFIG } from './scrapers.js';

const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

const EXTRA = {
  NoBroker: ({ city }) => `https://www.nobroker.in/property/sale/${slug(city)}/${cap(city)}`,
};

export function searchUrl(site, query) {
  const build = SITE_CONFIG[site]?.url ?? EXTRA[site];
  return build ? build(query) : null;
}
