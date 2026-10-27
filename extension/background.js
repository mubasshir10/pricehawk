// 1. Forwards listings from content.js to the dashboard server on this computer, and shows the
//    number captured on this tab as a badge (green = sent, red ! = dashboard server not running).
// 2. When you press "Open & capture all sites" on the dashboard, opens those portal pages in
//    background tabs, one every couple of seconds, and marks them so content.js scrolls them.
const SERVER = 'http://localhost:3001';
const PORTALS = ['99acres.com', 'magicbricks.com', 'housing.com', 'nobroker.in', 'squareyards.com', 'commonfloor.com'];
const OPEN_GAP_MS = 2500;

const isPortal = (u) => {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' && PORTALS.some((h) => hostname === h || hostname.endsWith('.' + h));
  } catch { return false; }
};

async function openAll(urls, city) {
  for (const url of urls.filter(isPortal)) {
    const tab = await chrome.tabs.create({ url, active: false }); // background: doesn't steal focus
    const { auto = {} } = await chrome.storage.session.get('auto'); // tabId -> city you searched for
    await chrome.storage.session.set({ auto: { ...auto, [tab.id]: city || '' } });
    await new Promise((r) => setTimeout(r, OPEN_GAP_MS));
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'open-all' && sender.url?.startsWith(SERVER)) {
    openAll(Array.isArray(msg.urls) ? msg.urls : [], String(msg.city || ''));
    return;
  }
  if (msg?.type === 'auto?' && sender.tab) {
    chrome.storage.session.get('auto').then(({ auto = {} }) => {
      const id = sender.tab.id;
      sendResponse({ auto: id in auto, city: auto[id] || null });
    });
    return true; // async response
  }
  if (msg?.type !== 'listings' || !sender.tab) return;
  const tabId = sender.tab.id;
  fetch(`${SERVER}/api/ingest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ site: msg.site, listings: msg.listings }),
  })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#15803d' });
      chrome.action.setBadgeText({ tabId, text: String(msg.total) });
    })
    .catch(() => {
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#b42318' });
      chrome.action.setBadgeText({ tabId, text: '!' });
    });
});
