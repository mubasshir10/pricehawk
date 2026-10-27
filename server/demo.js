// Deterministic sample listings so the dashboard works when a live scrape is blocked.
// The same 40 "physical" properties are offered on every site at slightly different prices.
import { finalize } from './normalize.js';

export const SITES = ['99acres', 'MagicBricks', 'Housing.com', 'NoBroker', 'Square Yards', 'CommonFloor'];

const CITY_PPSF = {
  mumbai: 24000, delhi: 11000, bengaluru: 8500, pune: 7500, hyderabad: 7000,
  chennai: 7200, kolkata: 6200, gurgaon: 10500, noida: 6800, ahmedabad: 5200,
};
const LOCALITIES = {
  mumbai: ['Andheri West', 'Powai', 'Thane West', 'Chembur', 'Kandivali East'],
  delhi: ['Dwarka', 'Rohini', 'Saket', 'Vasant Kunj', 'Janakpuri'],
  bengaluru: ['Whitefield', 'HSR Layout', 'Electronic City', 'Hebbal', 'Sarjapur Road'],
  pune: ['Hinjewadi', 'Baner', 'Kharadi', 'Wakad', 'Hadapsar'],
  hyderabad: ['Gachibowli', 'Kondapur', 'Kukatpally', 'Madhapur', 'Miyapur'],
  chennai: ['OMR', 'Velachery', 'Anna Nagar', 'Porur', 'Tambaram'],
  kolkata: ['New Town', 'Salt Lake', 'Behala', 'Tollygunge', 'Rajarhat'],
  gurgaon: ['Sector 82', 'Golf Course Road', 'Sohna Road', 'Sector 57', 'Dwarka Expressway'],
  noida: ['Sector 150', 'Sector 62', 'Greater Noida West', 'Sector 137', 'Sector 78'],
  ahmedabad: ['Prahlad Nagar', 'Bopal', 'Satellite', 'Gota', 'Shela'],
};
const PROJECTS = ['Skyline Heights', 'Green Meadows', 'Prestige Orchid', 'Lodha Park', 'Sobha Elite', 'Godrej Serene', 'Brigade Vista', 'DLF Crest'];
const SITE_BIAS = { '99acres': 1.0, MagicBricks: 1.02, 'Housing.com': 0.985, NoBroker: 0.95, 'Square Yards': 1.01, CommonFloor: 0.97 };

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function hash(str) { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

export function demoListings(city, site, { bhk } = {}) {
  const c = city.toLowerCase();
  const base = CITY_PPSF[c] ?? 7000;
  const locs = LOCALITIES[c] ?? ['Central', 'East', 'West', 'North', 'South'];
  const out = [];
  const r = rng(hash(c)); // same stream for every site → same physical properties
  const rs = rng(hash(c + site)); // per-site noise
  for (let i = 0; i < 40; i++) {
    const loc = locs[Math.floor(r() * locs.length)];
    const project = PROJECTS[Math.floor(r() * PROJECTS.length)];
    const beds = 1 + Math.floor(r() * 4);
    const area = Math.round((beds * 380 + 250 + r() * 200) / 5) * 5;
    const locFactor = 0.8 + r() * 0.5;
    // not every site lists every property
    const listed = r() < 0.78 || i % 5 === 0;
    const noise = (rs() - 0.5) * 0.09;
    if (!listed && rs() < 0.6) continue;
    if (bhk && beds !== Number(bhk)) continue;
    const ppsf = base * locFactor * SITE_BIAS[site] * (1 + noise);
    const price = Math.round((ppsf * area) / 10000) * 10000;
    const l = finalize({
      source: site,
      title: `${beds} BHK Apartment in ${project}, ${loc}`,
      project,
      locality: loc,
      city: c[0].toUpperCase() + c.slice(1),
      bhk: beds,
      areaSqft: area,
      price,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${project} ${loc} ${c} ${beds} BHK ${site}`)}`,
      image: null,
    });
    if (l) out.push(l);
  }
  return out;
}

export const CITIES = Object.keys(CITY_PPSF).map((c) => c[0].toUpperCase() + c.slice(1));
