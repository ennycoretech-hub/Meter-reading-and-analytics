# MRB99 - Meter Reading & Billing

Plain HTML + CSS + JavaScript. No Node.js, no build step, no frameworks, no server.
ALL files are in one folder (no subfolders). Open `index.html` in a browser,
or upload every file to any web host.

## Files
- `index.html`  page frame, menu and the LOADING SCREEN   - `style.css`  all styling
- `logo.png`, `cover.jpg`  brand pictures   - `brand.js`  logo copy for PNG pictures + brand colour
- `appearance.js`  font / text size / text colour settings
- `Inter-*.woff`  fallback font (the brand font Comfortaa loads from Google Fonts and is saved offline)      - `Inter-LICENSE.txt`  font licence
- `helpers.js`  exact maths, formatting, popups, downloads
- `storage.js`  saving/loading, old-data migration, backup/restore/undo
- `calc.js`  bills, totals, averages, checks, forecast
- `charts.js`, `chartspecs.js`  bar / line / doughnut charts and their data
- `png.js`, `reportpng.js`  PNG bills and reports
- `pages-common.js`, `page-*.js`  one file per screen
- `tour.js`  guided first-bill tour
- `main.js`  starts the app and shows the right page
- `sw.js`  saves the whole app (and the Comfortaa font) on the first visit; works offline after that   - `docs.html`  documentation

## Where to look when something is wrong
- A number is wrong      -> `calc.js` (`calculateRecord`)
- A screen looks wrong   -> the matching `page-*.js`
- A PNG looks wrong      -> `png.js` (bills) or `reportpng.js` (reports)
- Saved data / backup    -> `storage.js`

Data is saved in the browser (`localStorage`, key `mrb99_v2`). Old records (key `data`) are
brought in as a reading called "Imported records"; the originals are never changed.
