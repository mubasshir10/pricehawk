// Runs only on your dashboard (http://localhost:3001). Lets the dashboard's "Open & capture all
// sites" button ask the extension to open the portal search pages in background tabs.
// The dashboard and the extension talk through window messages on the same page.
const hello = () => window.postMessage({ source: 'pc-extension', type: 'ready' }, location.origin);
hello();

window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.source !== 'pc-dashboard') return;
  if (e.data.type === 'ping') hello();
  if (e.data.type === 'open-all' && Array.isArray(e.data.urls)) {
    try {
      chrome.runtime.sendMessage({ type: 'open-all', urls: e.data.urls.slice(0, 10), city: String(e.data.city || '').slice(0, 40) });
    } catch {
      // the extension was reloaded after this page opened; tell the dashboard to refresh
      window.postMessage({ source: 'pc-extension', type: 'stale' }, location.origin);
    }
  }
});
