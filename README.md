# MRB99 - Meter Reading & Billing

Plain HTML + CSS + JavaScript. No Node.js, no build step, no frameworks, no server.
Open `index.html` in a browser (or upload the whole folder to any web host).

## Files
- `index.html`  the page frame and menu
- `css/style.css`  all the styling
- `fonts/`  the Inter font (works offline)
- `js/helpers.js`  exact maths, number/date formatting, popups, downloads
- `js/storage.js`  saving/loading, old-data migration, backup/restore
- `js/calc.js`  bills, totals, averages, checks, forecast
- `js/charts.js`, `js/chartspecs.js`  bar / line / doughnut charts
- `js/png.js`, `js/reportpng.js`  the PNG bills and reports
- `js/pages-common.js`, `js/page-*.js`  one file per screen
- `js/main.js`  starts the app and shows the right page
- `sw.js`  optional offline support (no third-party code)
- `docs.html`  the old how-to page (describes the older screens)

## Where to look when something is wrong
- A number is wrong      -> `js/calc.js` (`calculateRecord`)
- A screen looks wrong   -> the matching `js/page-*.js` (each page is plain HTML text)
- A PNG looks wrong      -> `js/png.js` (bills) or `js/reportpng.js` (reports)
- Saved data / backup    -> `js/storage.js`

Code style: ordinary `function name() {}` declarations, `for` loops, short comments.
Data is saved in the browser (`localStorage`, key `mrb99_v2`). Old records (key `data`) are
brought in as a reading called "Imported records"; the originals are never changed.
