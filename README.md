# pricehawk
Price monitoring and alerting app

Compare the same property across Indian real-estate portals (99acres, MagicBricks, Housing.com,
NoBroker, Square Yards, CommonFloor) and see which site lists it cheapest per sqft.

## How it works
- **Dashboard** (React + Vite) and **API** (Node.js + Express) run on your own computer.
- **Chrome extension** (`extension/`, Manifest V3) reads listing cards from portal pages you open
  and sends them to your local server. One click on the dashboard ("Open & capture all sites")
  opens the portals in background tabs for you.
- **Sample mode** shows generated demo data; **live scrape** uses Playwright on the sites that allow it
  (MagicBricks, CommonFloor).

## Run
```bash
npm install
npx playwright install chromium   # only needed for live scraping
npm run build
npm start                         # http://localhost:3001
```
Then load `extension/` in Chrome (`chrome://extensions` -> Developer mode -> Load unpacked).
See `extension/README.md` for details.

## Notes
- Personal tool: the server listens on `localhost` only and has no login.
- Portals often block automated access and may forbid scraping in their terms; use responsibly.
- Prices are asking prices from the pages you opened, so results are a sample, not the whole market.
