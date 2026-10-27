import { scrapeSite, closeBrowser } from '../server/scrapers.js';
const [site, city] = process.argv.slice(2);
const l = await scrapeSite(site, { city, bhk: null });
console.log(site, l.length, 'listings'); console.log(JSON.stringify(l.slice(0, 3).map(({ image, ...r }) => r), null, 1));
await closeBrowser();
