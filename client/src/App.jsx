import { useEffect, useState } from 'react';

const inr = (n) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${n.toLocaleString('en-IN')}`;
const ppsf = (n) => `₹${n.toLocaleString('en-IN')}/sqft`;

const BUDGETS = [
  ['', 'Any budget'], [5000000, '≤ ₹50 L'], [10000000, '≤ ₹1 Cr'], [20000000, '≤ ₹2 Cr'], [50000000, '≤ ₹5 Cr'],
];

export default function App() {
  const [meta, setMeta] = useState({ cities: ['Pune'], sites: [] });
  const [form, setForm] = useState({ city: 'Pune', bhk: '', maxPrice: '', mode: 'sample' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [siteFilter, setSiteFilter] = useState('all');
  const [extReady, setExtReady] = useState(false);
  const [capturing, setCapturing] = useState(0); // refreshes left while captures arrive
  const [extMissing, setExtMissing] = useState(false);

  useEffect(() => {
    fetch('/api/meta').then((r) => r.json()).then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    const on = (e) => {
      if (e.source !== window || e.data?.source !== 'pc-extension') return;
      if (e.data.type === 'ready') setExtReady(true);
      if (e.data.type === 'stale') { setExtReady(false); setExtMissing(true); setCapturing(0); }
    };
    window.addEventListener('message', on);
    window.postMessage({ source: 'pc-dashboard', type: 'ping' }, location.origin);
    return () => window.removeEventListener('message', on);
  }, []);

  const params = (mode) => {
    const p = new URLSearchParams({ city: form.city, mode });
    if (form.bhk) p.set('bhk', form.bhk);
    if (form.maxPrice) p.set('maxPrice', form.maxPrice);
    return p;
  };

  // one click: open every portal's search page in background tabs, then watch captures arrive
  async function captureAll() {
    if (!extReady) { setExtMissing(true); return; }
    setExtMissing(false);
    const d = await fetch('/api/search?' + params('browser')).then((r) => r.json());
    window.postMessage({ source: 'pc-dashboard', type: 'open-all', city: form.city.trim(), urls: d.sources.map((s) => s.openUrl).filter(Boolean) }, location.origin);
    setForm((f) => ({ ...f, mode: 'browser' }));
    setCapturing(14); // about 70 seconds of refreshing
  }
  useEffect(() => {
    if (!capturing) return;
    const t = setTimeout(async () => {
      try { setData(await fetch('/api/search?' + params('browser')).then((r) => r.json())); } catch { /* retry next tick */ }
      setCapturing((n) => n - 1);
    }, 5000);
    return () => clearTimeout(t);
  }, [capturing]); // eslint-disable-line

  async function search(e) {
    e?.preventDefault();
    setLoading(true); setErr('');
    const p = new URLSearchParams({ city: form.city, mode: form.mode });
    if (form.bhk) p.set('bhk', form.bhk);
    if (form.maxPrice) p.set('maxPrice', form.maxPrice);
    try {
      const r = await fetch(`/api/search?${p}`);
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      setData(await r.json());
      setSiteFilter('all');
    } catch (ex) { setErr(ex.message); } finally { setLoading(false); }
  }
  useEffect(() => { search(); /* initial */ }, []); // eslint-disable-line

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const failed = data?.sources.filter((s) => s.mode === 'failed') ?? [];
  const isDemo = data && data.query.mode === 'sample';
  const listings = data?.listings.filter((l) => siteFilter === 'all' || l.source === siteFilter) ?? [];

  return (
    <div className="wrap">
      <header>
        <h1>Property Compare</h1>
        <p className="sub">Same flat, six portals — see which one lists it cheapest per sqft.</p>
      </header>

      <form className="bar" onSubmit={search}>
        <label>City
          <input list="cities" value={form.city} onChange={set('city')} placeholder="Any city" />
          <datalist id="cities">{meta.cities.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>BHK
          <select value={form.bhk} onChange={set('bhk')}>
            <option value="">Any</option>{[1, 2, 3, 4].map((b) => <option key={b} value={b}>{b} BHK</option>)}
          </select>
        </label>
        <label>Budget
          <select value={form.maxPrice} onChange={set('maxPrice')}>{BUDGETS.map(([v, t]) => <option key={t} value={v}>{t}</option>)}</select>
        </label>
        <label>Data
          <select value={form.mode} onChange={set('mode')}>
            <option value="sample">Sample (fake)</option>
            <option value="browser">My Chrome captures</option>
            <option value="live">Live scrape + captures</option>
          </select>
        </label>
        <button disabled={loading}>{loading ? (form.mode === 'live' ? 'Scraping… (up to 40s)' : 'Searching…') : 'Compare'}</button>
        <button type="button" className="alt" onClick={captureAll} disabled={capturing > 0}>
          {capturing > 0 ? 'Capturing…' : 'Open & capture all sites'}
        </button>
      </form>
      {capturing > 0 && <div className="note">Opening the portals in background tabs and reading their listings. Results below update every few seconds.</div>}
      {extMissing && <div className="note bad">The Chrome extension was not detected on this page. Load it at chrome://extensions (and press its reload icon if you just updated it), then refresh this page.</div>}

      {err && <div className="note bad">{err}</div>}
      {isDemo && (
        <div className="note">Showing <b>sample data</b>, not real prices. Choose “My Chrome captures” or “Live scrape” for real prices.</div>
      )}
      {failed.length > 0 && (
        <div className="note">
          Could not read {failed.map((s) => s.site).join(', ')} (blocked, or nothing captured yet). The comparison below only uses the
          {' '}{data.sources.length - failed.length} site(s) that responded. Open the blocked sites yourself below.
        </div>
      )}
      {data && (isDemo || failed.length > 0) && (
        <div className="openbar">
          <span className="muted">Check on the real site, with your search:</span>
          {(isDemo ? data.sources : failed).map((s) => (
            <a key={s.site} className="openbtn" href={s.openUrl} target="_blank" rel="noreferrer">
              Open {s.site} ↗
            </a>
          ))}
        </div>
      )}

      {data && (
        <>
          <section>
            <h2>Which site is cheapest?</h2>
            <div className="cards">
              {data.summary.map((s, i) => (
                <div key={s.source} className={'card' + (i === 0 ? ' best' : '')}>
                  {i === 0 && <span className="badge">Best overall</span>}
                  <h3>{s.source}</h3>
                  <div className="big">{s.wins}<small> head-to-head wins</small></div>
                  <div className="muted">Median {ppsf(s.medianPpsf)}</div>
                  <div className="muted">{s.count} listings</div>
                </div>
              ))}
            </div>
            <div className="chips">
              {data.sources.map((s) => (
                <span key={s.site} className={'chip ' + s.mode} title={s.error || ''}>
                  {s.site}: {s.mode === 'live' ? 'live' : s.mode === 'browser' ? 'from your Chrome' : s.mode === 'failed' ? 'no data' : 'sample'}{s.cached ? ' (cached)' : ''}
                </span>
              ))}
            </div>
          </section>

          <section>
            <h2>Same property, different price <small>({data.matches.length} matched across sites)</small></h2>
            {data.matches.length === 0 && <p className="muted">No properties were found on two or more sites for this search.</p>}
            <div className="matches">
              {data.matches.slice(0, 30).map((m) => (
                <div key={m.id} className="match">
                  <div className="mhead">
                    <div>
                      <b>{m.title}</b>
                      <div className="muted">{m.bhk ? `${m.bhk} BHK · ` : ''}{m.areaSqft} sqft · {m.locality}, {m.city}</div>
                    </div>
                    <div className="save">Save {m.savingsPct}%<small>{inr(m.savingsRupees)}</small></div>
                  </div>
                  <table>
                    <tbody>
                      {m.offers.map((o, i) => (
                        <tr key={o.source} className={i === 0 ? 'win' : ''}>
                          <td>{o.source}{i === 0 && <span className="tag">Cheapest</span>}</td>
                          <td className="num">{inr(o.price)}</td>
                          <td className="num muted">{ppsf(o.pricePerSqft)}</td>
                          <td><a href={o.url} target="_blank" rel="noreferrer">View ↗</a></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>

          {data.areas.length > 0 && (
            <section>
              <h2>Area by area <small>(median ₹/sqft where 2+ sites list the same locality)</small></h2>
              <div className="matches">
                {data.areas.slice(0, 12).map((a) => (
                  <div key={a.area} className="match">
                    <div className="mhead"><b>{a.area}</b><div className="save">{a.gapPct}% gap</div></div>
                    <table>
                      <tbody>
                        {a.offers.map((o, i) => (
                          <tr key={o.source} className={i === 0 ? 'win' : ''}>
                            <td>{o.source}{i === 0 && <span className="tag">Cheapest</span>}</td>
                            <td className="num">{ppsf(o.medianPpsf)}</td>
                            <td className="num muted">{o.count} listing{o.count > 1 ? 's' : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2>All listings</h2>
            <div className="chips">
              {['all', ...data.sources.map((s) => s.site)].map((s) => (
                <button key={s} type="button" className={'pill' + (siteFilter === s ? ' on' : '')} onClick={() => setSiteFilter(s)}>
                  {s === 'all' ? 'All sites' : s}
                </button>
              ))}
            </div>
            <div className="tablewrap">
              <table className="list">
                <thead><tr><th>Property</th><th>Site</th><th className="num">Area</th><th className="num">Price</th><th className="num">₹/sqft</th><th /></tr></thead>
                <tbody>
                  {listings.slice(0, 150).map((l, i) => (
                    <tr key={i}>
                      <td>{l.title}<div className="muted">{l.locality}</div></td>
                      <td>{l.source}</td>
                      <td className="num">{l.areaSqft}</td>
                      <td className="num">{inr(l.price)}</td>
                      <td className="num">{l.pricePerSqft.toLocaleString('en-IN')}</td>
                      <td><a href={l.url} target="_blank" rel="noreferrer">Open ↗</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
