// =====================================================================
// reportpng.js  -  the custom report pictures
//
// A report is built in two steps:
//   1. buildReportContent(options)  collects the real data into "sections"
//        { kind: 'tiles' | 'chart' | 'charts2' | 'table' | 'notes', ... }
//   2. drawReport(ctx, content, ...) draws the sections one under the other
// We draw once on a scratch canvas to find the height, then again for real.
// =====================================================================

var REPORT_WIDTH = 1200;
var REPORT_PAD = 36;
var REPORT_INNER = REPORT_WIDTH - REPORT_PAD * 2;
var REPORT_MAX_ROWS = 40;

// statistics the user can switch on/off, for each report type: [key, label]
var REPORT_STATS = {
  reading: [['customers', 'Total customers'], ['units', 'Total consumption'], ['avgUnits', 'Average consumption'],
    ['totalBill', 'Total bill'], ['avgBill', 'Average bill'], ['rate', 'Rate per unit'], ['estimated', 'Estimated records'],
    ['max', 'Highest consumption'], ['min', 'Lowest consumption'], ['movement', 'Increased / decreased / unchanged']],
  customer: [['readings', 'Readings'], ['avg', 'Average usage'], ['total', 'Total consumption'], ['max', 'Highest'],
    ['min', 'Lowest'], ['moves', 'Increases / decreases'], ['estimated', 'Estimated readings'], ['totalBill', 'Total billed']],
  general: [['sessions', 'Reading sessions'], ['entries', 'Customer entries'], ['unique', 'Unique customers'],
    ['avgUnits', 'Average consumption'], ['avgBill', 'Average bill'], ['units', 'Total consumption'], ['avgRate', 'Average rate'],
    ['max', 'Highest consumption'], ['min', 'Lowest consumption'], ['estimated', 'Estimated records']],
  comparison: [['sessions', 'Readings compared'], ['units', 'Combined consumption'], ['change', 'Change first to last'],
    ['avgChange', 'Average consumption change'], ['estimated', 'Estimated records']],
  analysis: [['customers', 'Customers read'], ['units', 'Total consumption'], ['avgUnits', 'Average'], ['max', 'Highest'],
    ['min', 'Lowest'], ['up', 'Increased'], ['down', 'Decreased'], ['same', 'Unchanged']]
};

// ---------------------------------------------------------------------
// small builders
// ---------------------------------------------------------------------
function makeTile(key, label, value, note, tone) {
  return { key: key, label: label, value: value, note: note || '', tone: tone || '' };
}

// keep only the tiles the user ticked (stats = null means "all")
function chooseTiles(tiles, stats) {
  if (!stats) { return tiles; }
  var chosen = [];
  for (var i = 0; i < tiles.length; i++) {
    if (stats.indexOf(tiles[i].key) !== -1) { chosen.push(tiles[i]); }
  }
  return chosen;
}

function tableRow(cells, isEstimate, tones) {
  return { cells: cells, est: isEstimate, tones: tones || [] };
}

function changeTone(change) {
  if (change > 0) { return 'good'; }      // increase = green
  if (change < 0) { return 'bad'; }       // decrease = red
  return '';
}

// =====================================================================
// REPORT 1: one reading
// =====================================================================
function buildReadingReport(o) {
  var sess = findSession(o.sessionId);
  if (!sess) { return null; }
  var st = getSessionStats(sess);
  var anon = o.showNames === false ? makeAnonNames() : null;
  var showRate = o.showRate !== false;
  var showBilling = o.showBilling !== false;

  var tiles = [];
  tiles.push(makeTile('customers', 'Total customers', String(st.customers), st.pending ? st.pending + ' pending' : ''));
  tiles.push(makeTile('units', 'Total consumption', formatNumber(st.totalUnits) + ' u',
    st.estimated ? 'calculated ' + formatNumber(st.totalOrigUnits) : '', st.estimated ? 'est' : ''));
  tiles.push(makeTile('avgUnits', 'Average consumption', formatAverage(st.avgUnits) + ' u', 'per customer (2 d.p.)'));
  tiles.push(makeTile('totalBill', 'Total bill', formatNaira(st.totalBill),
    st.estimated ? 'calculated ' + formatNaira(st.totalOrigBill) : '', st.estimated ? 'est' : ''));
  tiles.push(makeTile('avgBill', 'Average bill', formatNairaAverage(st.avgBill), 'per customer (2 d.p.)'));
  if (showRate) {
    tiles.push(makeTile('rate', 'Rate per unit', '₦' + formatNumber(st.rate)));
  }
  tiles.push(makeTile('estimated', 'Estimated records', String(st.estimated), '', st.estimated ? 'est' : ''));
  tiles.push(makeTile('max', 'Highest consumption', st.max ? formatNumber(st.max.calc.billedUnits) + ' u' : '—',
    st.max ? nameToShow(st.max.rec.cid, st.max.rec.name, anon) : ''));
  tiles.push(makeTile('min', 'Lowest consumption', st.min ? formatNumber(st.min.calc.billedUnits) + ' u' : '—',
    st.min ? nameToShow(st.min.rec.cid, st.min.rec.name, anon) : ''));
  tiles.push(makeTile('movement', 'Up / down / same', st.up + ' / ' + st.down + ' / ' + st.same,
    st.noEarlier + ' with no earlier reading'));

  var selected = (o.cids && o.cids.length > 0) ? o.cids : null;
  var chartSpec;
  var chartTitle;
  if (o.chartType === 'doughnut') {
    chartSpec = specDistribution(sess, 'doughnut');
    chartTitle = 'Consumption distribution (customers per band)';
  } else {
    chartSpec = specCustomers(sess, { type: o.chartType === 'line' ? 'line' : 'bar', metric: o.metric, cids: selected, anon: anon });
    chartTitle = o.metric === 'bill' ? 'Bill amount by customer' : 'Consumption by customer';
  }

  // table of customers
  var cols = [
    { label: 'Customer', weight: 2.2, align: 'left' }, { label: 'Previous', weight: 1, align: 'right' },
    { label: 'Current', weight: 1, align: 'right' }, { label: 'Calculated units', weight: 1.3, align: 'right' },
    { label: 'Billed units', weight: 1.5, align: 'right' }
  ];
  if (showBilling) {
    cols.push({ label: 'Bill (₦)', weight: 1.3, align: 'right' });
    cols.push({ label: 'Owed (₦)', weight: 1.1, align: 'right' });
    cols.push({ label: 'Balance (₦)', weight: 1.3, align: 'right' });
  }
  var rows = [];
  for (var i = 0; i < st.rows.length; i++) {
    var rec = st.rows[i].rec;
    var calc = st.rows[i].calc;
    if (selected && selected.indexOf(rec.cid) === -1) { continue; }
    var billed = 'Check';
    if (calc.complete) { billed = formatNumber(calc.billedUnits) + (calc.unitsEstimated ? '  EST' : ''); }
    else if (rec.curr === null) { billed = 'Pending'; }
    var cells = [nameToShow(rec.cid, rec.name, anon), formatNumber(rec.prev), rec.curr === null ? '—' : formatNumber(rec.curr),
      (calc.complete || calc.invalid) ? formatNumber(calc.units) : '—', billed];
    if (showBilling) {
      cells.push(calc.complete ? formatNaira(calc.bill) + (calc.amountEstimated ? '  EST' : '') : '—');
      cells.push(calc.owed ? formatNaira(calc.owed) : '—');
      cells.push(calc.complete ? formatNaira(calc.balance) : '—');
    }
    rows.push(tableRow(cells, calc.estimated, calc.unitsEstimated ? ['', '', '', '', 'est'] : []));
  }

  var extra = ['Reading: ' + sess.name + ' (' + formatDate(sess.date) + ').'];
  if (showRate) {
    extra.push('Rate: ₦' + formatNumber(sess.rate) + ' per unit' + (st.mixedRates ? ' (some customers keep an original rate).' : '.'));
  }
  var subtitle = sess.name + '  ·  ' + formatDate(sess.date);
  if (showRate) { subtitle += '  ·  Rate ₦' + formatNumber(sess.rate) + ' per unit'; }

  return {
    title: o.title || sess.name + ' - Reading Report', subtitle: subtitle,
    sections: [
      { kind: 'tiles', tiles: chooseTiles(tiles, o.stats) },
      { kind: 'chart', title: chartTitle, spec: chartSpec, height: chartSpec.type === 'doughnut' ? 280 : 320 },
      { kind: 'table', title: 'Customer readings', cols: cols, rows: rows, note: '' },
      { kind: 'notes', lines: disclosureLines(st.estimated, extra), firstIsEstimate: st.estimated > 0 }
    ]
  };
}

// =====================================================================
// REPORT 2: one customer across readings
// =====================================================================
function buildCustomerReport(o) {
  var customers = getCustomerList();
  var customer = null;
  for (var i = 0; i < customers.length; i++) {
    if (customers[i].cid === o.cid) { customer = customers[i]; }
  }
  if (!customer) { return null; }
  var history = getHistory(o.cid, o.from, o.to);
  var hs = getHistoryStats(history);
  var anon = o.showNames === false ? makeAnonNames() : null;
  var name = nameToShow(o.cid, customer.name, anon);
  var showRate = o.showRate !== false;
  var showBilling = o.showBilling !== false;

  var tiles = [];
  tiles.push(makeTile('readings', 'Readings', String(hs.entries), hs.complete + ' complete'));
  tiles.push(makeTile('avg', 'Average usage', formatAverage(hs.avg) + ' u', '2 d.p.'));
  tiles.push(makeTile('total', 'Total consumption', formatNumber(hs.total) + ' u'));
  tiles.push(makeTile('max', 'Highest', hs.max ? formatNumber(hs.max.calc.billedUnits) + ' u' : '—', hs.max ? hs.max.sess.name : ''));
  tiles.push(makeTile('min', 'Lowest', hs.min ? formatNumber(hs.min.calc.billedUnits) + ' u' : '—', hs.min ? hs.min.sess.name : ''));
  tiles.push(makeTile('moves', 'Increases / decreases', hs.up + ' / ' + hs.down, hs.same + ' unchanged'));
  tiles.push(makeTile('estimated', 'Estimated readings', String(hs.estimated), '', hs.estimated ? 'est' : ''));
  if (showBilling) {
    tiles.push(makeTile('totalBill', 'Total billed', formatNaira(hs.totalBill)));
  }

  var cols = [
    { label: 'Reading', weight: 2, align: 'left' }, { label: 'Date', weight: 1.2, align: 'left' },
    { label: 'Previous', weight: 1, align: 'right' }, { label: 'Current', weight: 1, align: 'right' },
    { label: 'Calculated units', weight: 1.3, align: 'right' }, { label: 'Billed units', weight: 1.5, align: 'right' },
    { label: 'Change', weight: 1.1, align: 'right' }
  ];
  if (showRate) { cols.push({ label: 'Rate (₦)', weight: 1, align: 'right' }); }
  if (showBilling) { cols.push({ label: 'Bill (₦)', weight: 1.3, align: 'right' }); }

  var rows = [];
  for (var h = 0; h < history.length; h++) {
    var e = history[h];
    var billed = 'Check';
    if (e.calc.complete) { billed = formatNumber(e.calc.billedUnits) + (e.calc.unitsEstimated ? '  EST' : ''); }
    else if (e.rec.curr === null) { billed = 'Pending'; }
    var cells = [e.sess.name, formatDate(e.sess.date), formatNumber(e.rec.prev), e.rec.curr === null ? '—' : formatNumber(e.rec.curr),
      e.calc.complete ? formatNumber(e.calc.units) : '—', billed, e.change === null ? '—' : formatSigned(e.change)];
    var tones = ['', '', '', '', '', e.calc.unitsEstimated ? 'est' : '', changeTone(e.change)];
    if (showRate) { cells.push(formatNumber(e.calc.rate)); tones.push(''); }
    if (showBilling) {
      cells.push(e.calc.complete ? formatNaira(e.calc.bill) + (e.calc.amountEstimated ? '  EST' : '') : '—');
    }
    rows.push(tableRow(cells, e.calc.estimated, tones));
  }

  var extra = ['Customer: ' + name + ' (' + history.length + ' reading' + (history.length === 1 ? '' : 's') + ' in this report).'];
  if (data.settings.forecast) {
    var values = [];
    for (var v = 0; v < history.length; v++) {
      if (history[v].calc.complete) { values.push(history[v].calc.billedUnits); }
    }
    var fc = forecastNext(values);
    if (fc) {
      extra.push('PROJECTION (an estimate, not a reading): a straight-line trend over ' + fc.count + ' readings suggests about ' +
        formatAverage(fc.next) + ' units next time.');
    }
  }
  var range = history.length > 0 ? history[0].sess.name + ' to ' + history[history.length - 1].sess.name : 'no readings in range';
  return {
    title: o.title || name + ' - Customer Report', subtitle: range,
    sections: [
      { kind: 'tiles', tiles: chooseTiles(tiles, o.stats) },
      { kind: 'chart', title: o.metric === 'bill' ? 'Bill amount per reading' : 'Consumption per reading',
        spec: specHistory(history, o.metric, o.chartType === 'line' ? 'line' : 'bar'), height: 320 },
      { kind: 'table', title: 'Reading history', cols: cols, rows: rows, note: '' },
      { kind: 'notes', lines: disclosureLines(hs.estimated, extra), firstIsEstimate: hs.estimated > 0 }
    ]
  };
}

// =====================================================================
// REPORT 3: general dashboard (all readings in a date range)
// =====================================================================
function buildGeneralReport(o) {
  var g = getGeneralStats(o.from, o.to);
  if (g.totalSessions === 0) { return null; }
  var showRate = o.showRate !== false;
  var anon = o.showNames === false;

  var tiles = [];
  tiles.push(makeTile('sessions', 'Reading sessions', String(g.totalSessions)));
  tiles.push(makeTile('entries', 'Customer entries', String(g.totalEntries), 'counted once per reading'));
  tiles.push(makeTile('unique', 'Unique customers', String(g.uniqueCustomers), 'by linked customer ID'));
  tiles.push(makeTile('avgUnits', 'Average consumption', formatAverage(g.avgUnits) + ' u', 'per entry (2 d.p.)'));
  tiles.push(makeTile('avgBill', 'Average bill', formatNairaAverage(g.avgBill), 'per entry (2 d.p.)'));
  tiles.push(makeTile('units', 'Total consumption', formatNumber(g.totalUnits) + ' u', 'sum of all readings'));
  if (showRate) {
    tiles.push(makeTile('avgRate', 'Average rate', '₦' + formatAverage(g.avgRate), 'mean of reading rates'));
  }
  tiles.push(makeTile('max', 'Highest consumption', g.max ? formatNumber(g.max.row.calc.billedUnits) + ' u' : '—',
    (g.max && !anon) ? g.max.row.rec.name + ' · ' + g.max.sess.name : ''));
  tiles.push(makeTile('min', 'Lowest consumption', g.min ? formatNumber(g.min.row.calc.billedUnits) + ' u' : '—',
    (g.min && !anon) ? g.min.row.rec.name + ' · ' + g.min.sess.name : ''));
  tiles.push(makeTile('estimated', 'Estimated records', String(g.estimated), '', g.estimated ? 'est' : ''));

  var metric = o.metric === 'bill' ? 'bill' : 'units';
  var leftChart = { title: 'Reading sessions compared - ' + metricName(metric).toLowerCase(),
    spec: specSessions(g.stats, metric, o.chartType === 'line' ? 'line' : 'bar') };
  var rightChart = { title: 'Consumption over time - average per customer', spec: specSessions(g.stats, 'avgUnits', 'line') };

  var cols = [
    { label: 'Reading', weight: 2.2, align: 'left' }, { label: 'Date', weight: 1.2, align: 'left' },
    { label: 'Customers', weight: 1, align: 'right' }, { label: 'Total units', weight: 1.3, align: 'right' },
    { label: 'Total bills (₦)', weight: 1.5, align: 'right' }
  ];
  if (showRate) { cols.push({ label: 'Rate (₦)', weight: 1, align: 'right' }); }
  cols.push({ label: 'Estimated', weight: 1, align: 'right' });
  var rows = [];
  for (var i = g.stats.length - 1; i >= 0; i--) {
    var s = g.stats[i];
    var cells = [s.sess.name, formatDate(s.sess.date), String(s.customers), formatNumber(s.totalUnits), formatNaira(s.totalBill)];
    if (showRate) { cells.push(formatNumber(s.rate)); }
    cells.push(s.estimated ? s.estimated + ' EST' : '0');
    rows.push(tableRow(cells, s.estimated > 0, []));
  }

  var rangeText = '';
  if (o.from || o.to) {
    rangeText = ' dated ' + (o.from ? formatDate(o.from) : 'the start') + ' to ' + (o.to ? formatDate(o.to) : 'today');
  }
  var extra = ['Includes ' + g.totalSessions + ' reading session' + (g.totalSessions === 1 ? '' : 's') + rangeText +
    '. Totals add every reading; unique customers are counted once by linked ID, so nobody is double-counted.'];
  if (showRate) { extra.push('Each reading keeps its own rate; the average rate is the mean of those rates.'); }

  var first = g.sessions[0];
  var last = g.sessions[g.sessions.length - 1];
  return {
    title: o.title || 'General Dashboard Report',
    subtitle: first.name + ' to ' + last.name + '  ·  ' + formatDate(first.date) + ' to ' + formatDate(last.date),
    sections: [
      { kind: 'tiles', tiles: chooseTiles(tiles, o.stats) },
      { kind: 'charts2', left: leftChart, right: rightChart, height: 280 },
      { kind: 'table', title: 'Recent reading sessions', cols: cols, rows: rows, note: '' },
      { kind: 'notes', lines: disclosureLines(g.estimated, extra), firstIsEstimate: g.estimated > 0 }
    ]
  };
}

// =====================================================================
// REPORT 4: compare readings
// =====================================================================
function buildComparisonReport(o) {
  var ids = o.sessionIds || [];
  if (ids.length < 2) { return null; }
  var cmp = getComparison(ids);
  var anon = o.showNames === false ? makeAnonNames() : null;
  var showRate = o.showRate !== false;
  var selected = (o.cids && o.cids.length > 0) ? o.cids : null;
  var st = cmp.stats;
  var first = st[0];
  var last = st[st.length - 1];

  var estimated = 0;
  var allUnits = [];
  for (var i = 0; i < st.length; i++) {
    estimated += st[i].estimated;
    allUnits.push(st[i].totalUnits);
  }
  var change = subtractExact(last.totalUnits, first.totalUnits);
  var changePct = percentChange(last.totalUnits, first.totalUnits);

  var tiles = [];
  tiles.push(makeTile('sessions', 'Readings compared', String(st.length)));
  tiles.push(makeTile('units', 'Combined consumption', formatNumber(sumList(allUnits)) + ' u'));
  tiles.push(makeTile('change', 'Change first to last', formatSigned(change) + ' u', formatPercent(changePct), changeTone(change)));
  var avgChange = null;
  if (first.avgUnits !== null && last.avgUnits !== null) { avgChange = last.avgUnits - first.avgUnits; }
  tiles.push(makeTile('avgChange', 'Avg. consumption change', avgChange === null ? '—' : (avgChange > 0 ? '+' : '') + formatAverage(avgChange) + ' u', 'per customer (2 d.p.)'));
  tiles.push(makeTile('estimated', 'Estimated records', String(estimated), '', estimated ? 'est' : ''));

  // chart of customers across readings
  var chartSpec = specCompare(cmp, selected, o.metric === 'bill' ? 'bill' : 'units', o.chartType === 'line' ? 'line' : 'bar', anon);

  // table 1: totals per reading
  var totalCols = [
    { label: 'Reading', weight: 2.2, align: 'left' }, { label: 'Total units', weight: 1.3, align: 'right' },
    { label: 'Change', weight: 1.4, align: 'right' }, { label: 'Avg / customer', weight: 1.3, align: 'right' },
    { label: 'Total bills (₦)', weight: 1.5, align: 'right' }
  ];
  if (showRate) { totalCols.push({ label: 'Rate (₦)', weight: 1, align: 'right' }); }
  totalCols.push({ label: 'Estimated', weight: 1, align: 'right' });
  var totalRows = [];
  var calcNote = [];
  for (var s = 0; s < st.length; s++) {
    var diff = null;
    var diffText = '—';
    if (s > 0) {
      diff = subtractExact(st[s].totalUnits, st[s - 1].totalUnits);
      diffText = formatSigned(diff);
      var pct = percentChange(st[s].totalUnits, st[s - 1].totalUnits);
      if (pct !== null) { diffText += ' (' + formatPercent(pct) + ')'; }
    }
    var cells = [st[s].sess.name + ' (' + formatDate(st[s].sess.date) + ')',
      formatNumber(st[s].totalUnits) + (st[s].estimated ? '*' : ''), diffText, formatAverage(st[s].avgUnits), formatNaira(st[s].totalBill)];
    if (showRate) { cells.push(formatNumber(st[s].rate)); }
    cells.push(st[s].estimated ? st[s].estimated + ' EST' : '0');
    var tones = ['', st[s].estimated ? 'est' : '', changeTone(diff)];
    totalRows.push(tableRow(cells, st[s].estimated > 0, tones));
    calcNote.push(formatNumber(st[s].totalOrigUnits));
  }
  var totalNote = estimated > 0 ? '* includes estimated records; calculated totals: ' + calcNote.join(' / ') : '';

  // table 2: customer by customer
  var custCols = [{ label: 'Customer', weight: 2, align: 'left' }];
  var shownSessions = Math.min(cmp.sessions.length, 6);
  for (var c = 0; c < shownSessions; c++) {
    custCols.push({ label: cmp.sessions[c].name, weight: 1.5, align: 'right' });
  }
  var custRows = [];
  for (var r = 0; r < cmp.rows.length; r++) {
    var row = cmp.rows[r];
    if (selected && selected.indexOf(row.cid) === -1) { continue; }
    var rowCells = [nameToShow(row.cid, row.name, anon)];
    var rowTones = [''];
    var anyEstimate = false;
    for (var k = 0; k < shownSessions; k++) {
      var cell = row.cells[k];
      if (!cell || !cell.calc.complete) {
        rowCells.push('—');
        rowTones.push('');
      } else if (cell.calc.unitsEstimated) {
        rowCells.push(formatNumber(cell.calc.billedUnits) + ' est. (' + formatNumber(cell.calc.units) + ')');
        rowTones.push('est');
        anyEstimate = true;
      } else {
        rowCells.push(formatNumber(cell.calc.billedUnits));
        rowTones.push('');
      }
    }
    custRows.push(tableRow(rowCells, anyEstimate, rowTones));
  }
  var custNote = cmp.sessions.length > 6 ? 'Only the first 6 readings are shown in this table; the totals table above includes all.' : '';

  var names = [];
  var rateTexts = [];
  for (var n = 0; n < st.length; n++) {
    names.push(st[n].sess.name);
    rateTexts.push(st[n].sess.name + ' ₦' + formatNumber(st[n].sess.rate));
  }
  var extra = ['Readings compared: ' + names.join(', ') + '.',
    'Where a value is estimated it is shown as "estimate (original calculated value)". Increases are green and decreases are red.'];
  if (showRate) { extra.push('Rates: ' + rateTexts.join('; ') + '.'); }

  return {
    title: o.title || 'Reading Comparison Report',
    subtitle: first.sess.name + ' to ' + last.sess.name + '  ·  ' + st.length + ' readings  ·  ' + formatDate(first.sess.date) + ' to ' + formatDate(last.sess.date),
    sections: [
      { kind: 'tiles', tiles: chooseTiles(tiles, o.stats) },
      { kind: 'chart', title: 'Customer ' + (o.metric === 'bill' ? 'bills' : 'consumption') + ' across readings', spec: chartSpec, height: 320 },
      { kind: 'table', title: 'Reading totals', cols: totalCols, rows: totalRows, note: totalNote },
      { kind: 'table', title: 'Customer consumption (units)', cols: custCols, rows: custRows, note: custNote },
      { kind: 'notes', lines: disclosureLines(estimated, extra), firstIsEstimate: estimated > 0 }
    ]
  };
}

// =====================================================================
// REPORT 5: consumption analysis of one reading
// =====================================================================
function buildAnalysisReport(o) {
  var sess = findSession(o.sessionId);
  if (!sess) { return null; }
  var st = getSessionStats(sess);
  var anon = o.showNames === false ? makeAnonNames() : null;

  var tiles = [];
  tiles.push(makeTile('customers', 'Customers read', String(st.complete), 'of ' + st.customers));
  tiles.push(makeTile('units', 'Total consumption', formatNumber(st.totalUnits) + ' u',
    st.estimated ? 'calculated ' + formatNumber(st.totalOrigUnits) : '', st.estimated ? 'est' : ''));
  tiles.push(makeTile('avgUnits', 'Average', formatAverage(st.avgUnits) + ' u', '2 d.p.'));
  tiles.push(makeTile('max', 'Highest', st.max ? formatNumber(st.max.calc.billedUnits) + ' u' : '—', st.max ? nameToShow(st.max.rec.cid, st.max.rec.name, anon) : ''));
  tiles.push(makeTile('min', 'Lowest', st.min ? formatNumber(st.min.calc.billedUnits) + ' u' : '—', st.min ? nameToShow(st.min.rec.cid, st.min.rec.name, anon) : ''));
  tiles.push(makeTile('up', 'Increased', String(st.up), 'vs earlier reading', st.up ? 'good' : ''));
  tiles.push(makeTile('down', 'Decreased', String(st.down), '', st.down ? 'bad' : ''));
  tiles.push(makeTile('same', 'Unchanged', String(st.same), st.noEarlier + ' have no earlier reading'));

  var extra = ['Reading: ' + sess.name + ' (' + formatDate(sess.date) + '). Movement compares each customer with their most recent earlier reading; customers without one are counted separately.'];
  if (o.showRate !== false) { extra.push('Rate: ₦' + formatNumber(sess.rate) + ' per unit.'); }
  if (st.invalid + st.pending > 0) {
    extra.push((st.invalid + st.pending) + ' record(s) are left out (pending or flagged for checking).');
  }
  var subtitle = sess.name + '  ·  ' + formatDate(sess.date);
  if (o.showRate !== false) { subtitle += '  ·  Rate ₦' + formatNumber(sess.rate) + ' per unit'; }

  return {
    title: o.title || sess.name + ' - Consumption Analysis', subtitle: subtitle,
    sections: [
      { kind: 'tiles', tiles: chooseTiles(tiles, o.stats) },
      { kind: 'charts2', height: 270,
        left: { title: 'Consumption distribution', spec: specDistribution(sess, o.chartType === 'doughnut' ? 'doughnut' : 'bar') },
        right: { title: 'Movement vs earlier reading', spec: specMovement(st) } },
      { kind: 'chart', title: 'Top 10 consumers', height: 260,
        spec: specCustomers(sess, { type: 'bar', metric: o.metric, sortDesc: true, limit: 10, anon: anon }) },
      { kind: 'notes', lines: disclosureLines(st.estimated, extra), firstIsEstimate: st.estimated > 0 }
    ]
  };
}

function buildReportContent(o) {
  if (o.kind === 'reading') { return buildReadingReport(o); }
  if (o.kind === 'customer') { return buildCustomerReport(o); }
  if (o.kind === 'general') { return buildGeneralReport(o); }
  if (o.kind === 'comparison') { return buildComparisonReport(o); }
  if (o.kind === 'analysis') { return buildAnalysisReport(o); }
  return null;
}

// =====================================================================
// DRAWING THE SECTIONS (each function returns the new y position)
// =====================================================================
function reportToneColor(theme, tone) {
  if (tone === 'est') { return theme.estimate; }
  if (tone === 'good') { return theme.good; }
  if (tone === 'bad') { return theme.bad; }
  return theme.text;
}

function drawReportTiles(ctx, theme, tiles, y) {
  var perRow = 4;
  var gap = 12;
  var tileWidth = (REPORT_INNER - gap * (perRow - 1)) / perRow;
  var tileHeight = 78;
  for (var i = 0; i < tiles.length; i++) {
    var x = REPORT_PAD + (i % perRow) * (tileWidth + gap);
    var top = y + Math.floor(i / perRow) * (tileHeight + gap);
    ctx.fillStyle = theme.tile;
    roundedRect(ctx, x, top, tileWidth, tileHeight, 8);
    ctx.fill();
    drawText(ctx, tiles[i].label.toUpperCase(), x + 14, top + 22, pngFont(700, 10), theme.muted);
    ctx.font = pngFont(700, 22);
    var valueText = fitText(ctx, tiles[i].value, tileWidth - 28);
    drawText(ctx, valueText, x + 14, top + 50, pngFont(700, 22), reportToneColor(theme, tiles[i].tone));
    if (tiles[i].note) {
      ctx.font = pngFont(400, 11);
      var noteText = fitText(ctx, tiles[i].note, tileWidth - 28);
      drawText(ctx, noteText, x + 14, top + 68, pngFont(400, 11), tiles[i].tone === 'est' ? theme.estimate : theme.muted);
    }
  }
  var rows = Math.ceil(tiles.length / perRow);
  return y + rows * (tileHeight + gap);
}

function drawReportChart(ctx, theme, section, y) {
  drawText(ctx, section.title, REPORT_PAD, y + 14, pngFont(700, 14), theme.text);
  ctx.save();
  ctx.translate(REPORT_PAD, y + 28);
  drawChart(ctx, REPORT_INNER, section.height, section.spec, theme);
  ctx.restore();
  return y + section.height + 34;
}

function drawReportTwoCharts(ctx, theme, section, y) {
  var width = (REPORT_INNER - 24) / 2;
  var charts = [section.left, section.right];
  for (var i = 0; i < 2; i++) {
    var x = REPORT_PAD + i * (width + 24);
    drawText(ctx, charts[i].title, x, y + 14, pngFont(700, 14), theme.text);
    ctx.save();
    ctx.translate(x, y + 28);
    drawChart(ctx, width, section.height, charts[i].spec, theme);
    ctx.restore();
  }
  return y + section.height + 34;
}

function drawReportTable(ctx, theme, section, y) {
  var rowHeight = 30;
  var shown = section.rows.slice(0, REPORT_MAX_ROWS);
  var weightTotal = 0;
  for (var i = 0; i < section.cols.length; i++) { weightTotal += section.cols[i].weight; }

  if (section.title) {
    drawText(ctx, section.title, REPORT_PAD, y + 14, pngFont(700, 14), theme.text);
    y += 26;
  }
  var tableHeight = 34 + shown.length * rowHeight;

  ctx.save();
  roundedRect(ctx, REPORT_PAD, y, REPORT_INNER, tableHeight, 8);
  ctx.clip();
  // heading row
  ctx.fillStyle = theme.primary;
  ctx.fillRect(REPORT_PAD, y, REPORT_INNER, 34);
  var x = REPORT_PAD;
  for (var c = 0; c < section.cols.length; c++) {
    var colWidth = REPORT_INNER * section.cols[c].weight / weightTotal;
    var right = section.cols[c].align === 'right';
    ctx.font = pngFont(700, 10);
    var heading = fitText(ctx, section.cols[c].label.toUpperCase(), colWidth - 20);
    drawText(ctx, heading, right ? x + colWidth - 10 : x + 10, y + 21, pngFont(700, 10), theme.onPrimary, right ? 'right' : 'left');
    x += colWidth;
  }
  // body rows
  for (var r = 0; r < shown.length; r++) {
    var top = y + 34 + r * rowHeight;
    if (shown[r].est) {
      ctx.fillStyle = theme.estimateBg;
      ctx.fillRect(REPORT_PAD, top, REPORT_INNER, rowHeight);
    } else if (r % 2 === 1) {
      ctx.fillStyle = theme.rowAlt;
      ctx.fillRect(REPORT_PAD, top, REPORT_INNER, rowHeight);
    }
    ctx.fillStyle = theme.line;
    ctx.fillRect(REPORT_PAD, top + rowHeight - 1, REPORT_INNER, 1);
    var cx = REPORT_PAD;
    for (var k = 0; k < section.cols.length; k++) {
      var w = REPORT_INNER * section.cols[k].weight / weightTotal;
      var isRight = section.cols[k].align === 'right';
      ctx.font = pngFont(k === 0 ? 600 : 400, 12);
      var cellText = fitText(ctx, shown[r].cells[k], w - 20);
      drawText(ctx, cellText, isRight ? cx + w - 10 : cx + 10, top + 20, pngFont(k === 0 ? 600 : 400, 12),
        reportToneColor(theme, shown[r].tones[k]), isRight ? 'right' : 'left');
      cx += w;
    }
  }
  ctx.restore();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  roundedRect(ctx, REPORT_PAD + 0.5, y + 0.5, REPORT_INNER - 1, tableHeight - 1, 8);
  ctx.stroke();

  var after = y + tableHeight;
  if (section.rows.length > REPORT_MAX_ROWS) {
    drawText(ctx, '+ ' + (section.rows.length - REPORT_MAX_ROWS) + ' more row(s) not shown. Choose fewer customers, or use the bill export for the full list.',
      REPORT_PAD, after + 18, pngFont(400, 11.5), theme.muted);
    after += 24;
  }
  if (section.note) {
    drawText(ctx, section.note, REPORT_PAD, after + 18, pngFont(400, 11.5), theme.estimate);
    after += 22;
  }
  return after + 12;
}

function drawReportNotes(ctx, theme, section, y) {
  ctx.font = pngFont(400, 12);
  var lines = [];       // each: { text, estimate }
  for (var i = 0; i < section.lines.length; i++) {
    var pieces = wrapText(ctx, section.lines[i], REPORT_INNER - 24);
    for (var p = 0; p < pieces.length; p++) {
      lines.push({ text: pieces[p], estimate: (i === 0 && section.firstIsEstimate) });
    }
  }
  ctx.fillStyle = theme.tile;
  roundedRect(ctx, REPORT_PAD, y, REPORT_INNER, lines.length * 18 + 18, 8);
  ctx.fill();
  for (var n = 0; n < lines.length; n++) {
    drawText(ctx, lines[n].text, REPORT_PAD + 12, y + 22 + n * 18, pngFont(lines[n].estimate ? 600 : 400, 12),
      lines[n].estimate ? theme.estimate : theme.muted);
  }
  return y + lines.length * 18 + 30;
}

// draws the whole report and returns its total height
function drawReport(ctx, content, theme, logoImage) {
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, REPORT_WIDTH, 20000);
  ctx.fillStyle = theme.primary;
  ctx.fillRect(0, 0, REPORT_WIDTH, 8);

  // heading with optional logo
  var textX = REPORT_PAD;
  if (logoImage) {
    var logoHeight = 56;
    var logoWidth = Math.min(160, logoImage.width * logoHeight / logoImage.height);
    ctx.drawImage(logoImage, REPORT_PAD, 34, logoWidth, logoHeight);
    textX = REPORT_PAD + logoWidth + 18;
  }
  drawCornerLogo(ctx, REPORT_WIDTH - REPORT_PAD - 56, 26, 56);
  var headWidth = REPORT_WIDTH - textX - REPORT_PAD - 72;
  ctx.font = pngFont(700, 28);
  drawText(ctx, fitText(ctx, content.title, headWidth), textX, 62, pngFont(700, 28), theme.text);
  ctx.font = pngFont(400, 14);
  var subtitleLines = wrapText(ctx, content.subtitle, headWidth);
  for (var s = 0; s < subtitleLines.length && s < 2; s++) {
    drawText(ctx, subtitleLines[s], textX, 88 + s * 20, pngFont(400, 14), theme.muted);
  }

  var y = 120;
  for (var i = 0; i < content.sections.length; i++) {
    var section = content.sections[i];
    if (section.kind === 'tiles') { y = drawReportTiles(ctx, theme, section.tiles, y); }
    else if (section.kind === 'chart') { y = drawReportChart(ctx, theme, section, y); }
    else if (section.kind === 'charts2') { y = drawReportTwoCharts(ctx, theme, section, y); }
    else if (section.kind === 'table') { y = drawReportTable(ctx, theme, section, y); }
    else if (section.kind === 'notes') { y = drawReportNotes(ctx, theme, section, y); }
    y += 16;
  }
  drawBrandLabel(ctx, theme, REPORT_WIDTH / 2, y + 4);
  return y + 56;
}

// =====================================================================
// 3. MAKE THE REPORT PICTURE
// options: the report settings. wantedScale: 1 for preview, 2 for the real file.
// done(result): result is { canvas, name, scale } or { error: 'text' }
// =====================================================================
function makeReportPng(options, wantedScale, done) {
  var content = buildReportContent(options);
  if (!content) {
    done({ error: 'Nothing to report yet. Choose the reading, customer or readings to include.' });
    return;
  }
  var logoSource = (options.showLogo !== false) ? data.settings.logo : null;
  loadImage(logoSource, function (logoImage) {
    var theme = makeTheme(options.primary, options.theme, options.bg);
    if (data.settings.businessName) {
      content.subtitle = data.settings.businessName + '  ·  ' + content.subtitle;
    }
    // pass 1: find the height
    var height = drawReport(measuringContext(), content, theme, logoImage);
    // pass 2: draw for real
    var scale = pickScale(REPORT_WIDTH, height, wantedScale);
    var pack = makeCanvas(REPORT_WIDTH, height, scale);
    drawReport(pack.ctx, content, theme, logoImage);
    done({ canvas: pack.canvas, name: pngFileName(content.title), scale: scale });
  });
}
