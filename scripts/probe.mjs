// Dev tool: node scripts/probe.mjs "<url>" [chrome]  -> reports status, title, and whether ₹ prices are in the page.
import { chromium } from 'playwright';

const [url, channel] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
const ctx = await browser.newContext({ locale: 'en-IN', viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const apis = [];
page.on('response', (r) => {
  const t = r.headers()['content-type'] || '';
  if (t.includes('json') && r.url().length < 250) apis.push(`${r.status()} ${r.url()}`);
});
try {
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => ({
    title: document.title,
    len: document.body.innerText.length,
    rupee: (document.body.innerText.match(/₹/g) || []).length,
    sample: document.body.innerText.slice(0, 300).replace(/\s+/g, ' '),
  }));
  console.log(res?.status(), JSON.stringify(info));
  console.log(apis.slice(0, 15).join('\n'));
} catch (e) {
  console.log('ERR', e.message.split('\n')[0]);
}
await browser.close();
