const status = document.getElementById('status');
const list = document.getElementById('list');

fetch('http://localhost:3001/api/ingest/status')
  .then((r) => r.json())
  .then(({ captured }) => {
    status.textContent = captured.length
      ? 'Captured in the last 24 hours:'
      : 'Connected. Open a portal search page and scroll; listings appear here.';
    for (const c of captured) {
      const li = document.createElement('li');
      li.textContent = `${c.site} · ${c.city}: ${c.count}`;
      list.append(li);
    }
  })
  .catch(() => {
    status.className = 'bad';
    status.textContent = 'Dashboard server is not running. Start it with “npm start”.';
  });
