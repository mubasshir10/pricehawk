# Property Compare Capture (Chrome extension, personal use)

Reads the listing cards on portal pages **you** open in Chrome and sends them to your own dashboard
at `http://localhost:3001`. Nothing goes anywhere else. It only reads text already on screen.

Works on: 99acres, MagicBricks, Housing.com, NoBroker, Square Yards, CommonFloor.

## Install
1. Start the dashboard: `npm run build` then `npm start` (in the project folder).
2. In Chrome open `chrome://extensions`, turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick this `extension` folder.

## Use (one click)
1. On the dashboard pick city / BHK and press **Open & capture all sites**.
2. The six portals open in background tabs (one every 2.5 s) and the extension scrolls each a few screens.
3. The dashboard refreshes itself for about 70 seconds as captures arrive. Close the tabs when done.

If you just updated the extension, press its reload icon on `chrome://extensions`, then refresh the dashboard.

## Use (manual)
1. Open a portal search page for your city (use the "Open … ↗" buttons on the dashboard, or just search yourself).
2. Scroll the results. The extension icon shows a green number = listings captured on that tab
   (red `!` = the dashboard server is not running).
3. On the dashboard choose **Data → My Chrome captures** and press Compare.

Captures are kept for 24 hours (asking prices go stale) and survive a server restart (`data/ingested.json`).

## Limits
- Only the pages you open are captured. The same flat must appear on two sites for an exact match.
- The dashboard server and the extension must run on the same computer.
- Portals change their markup; if a site captures nothing, its card layout needs a tweak in `content.js`.
- Only CommonFloor has been tested end to end so far.
- It opens pages only when you press the button. There is deliberately no scheduled or unattended crawling.
