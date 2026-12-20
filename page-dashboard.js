// =====================================================================
// page-dashboard.js  -  the dashboard of ONE reading, and the general dashboard
// =====================================================================

// ---------------------------------------------------------------------
// DASHBOARD OF ONE READING
// ---------------------------------------------------------------------
function pageSessionDashboard(id) {
  var sess = findSession(id);
  if (!sess) {
    return emptyBox('Reading not found', 'It may have been deleted.', '<a class="btn primary" href="#/sessions">Back to readings</a>');
  }
  var st = getSessionStats(sess);
  var html = pageHeader(sess.name + ' - Dashboard',
    formatDate(sess.date) + ' · Rate ₦' + formatNumber(sess.rate) + ' per unit · statistics for this reading only',
    '<a class="btn ghost" href="#/session/' + id + '">Open records</a>' +
    '<button class="btn primary" onclick="makeReportFor(\'reading\', \'' + id + '\')">Create report</button>');

  if (st.customers === 0) {
    return html + emptyBox('No customers yet', 'Add customers and readings to see this dashboard.',
      '<a class="btn primary" href="#/session/' + id + '">Add customers</a>');
  }
  if (st.complete === 0) {
    html += '<p class="note warn">No customer has a valid current reading yet, so there are no consumption statistics. ' +
      st.pending + ' pending' + (st.invalid ? ', ' + st.invalid + ' flagged' : '') + '.</p>';
  }

  var est = st.estimated > 0;
  html += '<div class="kpi-grid">';
  html += kpiCard('Total customers', String(st.customers), st.complete + ' read · ' + st.pending + ' pending' + (st.invalid ? ' · ' + st.invalid + ' flagged' : ''));
  html += kpiCard('Total consumption', formatNumber(st.totalUnits) + ' units', est ? 'calculated: ' + formatNumber(st.totalOrigUnits) : 'sum of billed units', est ? 'est' : '');
  html += kpiCard('Average consumption', formatAverage(st.avgUnits) + ' units', 'per customer · 2 d.p.');
  html += kpiCard('Total bill', formatNaira(st.totalBill), est ? 'calculated: ' + formatNaira(st.totalOrigBill) : 'sum of bills', est ? 'est' : '');
  html += kpiCard('Average bill', formatNairaAverage(st.avgBill), 'per customer · 2 d.p.');
  html += kpiCard('Rate per unit', '₦' + formatNumber(st.rate), st.mixedRates ? 'some customers keep an original rate' : 'this reading only');
  html += kpiCard('Highest consumption', st.max ? formatNumber(st.max.calc.billedUnits) + ' units' : '—', st.max ? st.max.rec.name : '');
  html += kpiCard('Lowest consumption', st.min ? formatNumber(st.min.calc.billedUnits) + ' units' : '—', st.min ? st.min.rec.name : '');
  html += kpiCard('Increased', String(st.up), 'vs earlier reading', st.up ? 'pos' : '');
  html += kpiCard('Decreased', String(st.down), 'vs earlier reading', st.down ? 'neg' : '');
  html += kpiCard('Unchanged', String(st.same), st.noEarlier + ' with no earlier reading');
  html += kpiCard('Estimated records', String(st.estimated), est ? 'marked Estimated everywhere' : 'none applied', est ? 'est' : '');
  html += '</div>';
  html += '<p class="muted small">Increased / decreased / unchanged compares each customer with their most recent earlier reading (matched by customer record, not by name). Green = increase, red = decrease.</p>';

  // ----- charts -----
  var customerList = [];
  for (var i = 0; i < st.good.length; i++) {
    customerList.push({ cid: st.good[i].rec.cid, name: st.good[i].rec.name });
  }
  html += '<div class="chart-grid">';

  var c1 = selectHtml([['units', 'Units'], ['bill', 'Bill (₦)']], ui.sdCustMetric, "setUi('sdCustMetric', this.value)", 'Metric');
  c1 += selectHtml([['bar', 'Bar'], ['line', 'Line']], ui.sdCustType, "setUi('sdCustType', this.value)", 'Chart type');
  c1 += '<button class="btn ghost sm" onclick="pickDashboardCustomers(\'' + id + '\')">Customers…</button>';
  html += chartCard('chart_customers', 'Customer consumption', c1,
    specCustomers(sess, { type: ui.sdCustType, metric: ui.sdCustMetric, cids: ui.sdCustIds }));

  var c2 = selectHtml([['bar', 'Bar'], ['doughnut', 'Doughnut']], ui.sdDistType, "setUi('sdDistType', this.value)", 'Chart type');
  html += chartCard('chart_distribution', 'Consumption distribution', c2, specDistribution(sess, ui.sdDistType));

  html += chartCard('chart_movement', 'Movement vs earlier reading', '', specMovement(st));

  var c4 = selectHtml([['bar', 'Bar'], ['line', 'Line']], ui.sdBillType, "setUi('sdBillType', this.value)", 'Chart type');
  html += chartCard('chart_bills', 'Bill amounts', c4, specCustomers(sess, { type: ui.sdBillType, metric: 'bill', sortDesc: true }));
  html += '</div>';

  // ----- flagged values -----
  var flagsById = getAllFlags(sess);
  var flagItems = '';
  var flagCount = 0;
  for (var r = 0; r < sess.records.length; r++) {
    var flags = flagsById[sess.records[r].id];
    for (var f = 0; f < flags.length; f++) {
      if (flags[f].level === 'error' || flags[f].level === 'warn') {
        flagCount++;
        if (flagCount <= 30) {
          flagItems += '<li class="' + flags[f].level + '"><strong>' + esc(sess.records[r].name) + ': </strong>' + esc(flags[f].msg) + '</li>';
        }
      }
    }
  }
  if (flagCount > 0) {
    html += '<section class="card pad"><h3 class="card-title">Flagged values (' + flagCount + ')</h3><ul class="flag-list">' + flagItems + '</ul>';
    if (flagCount > 30) { html += '<p class="muted small">+ ' + (flagCount - 30) + ' more in the records table.</p>'; }
    html += '</section>';
  }
  if (est) {
    html += '<p class="note est">Estimated values have an amber outline on charts. Original calculated totals: ' +
      esc(formatNumber(st.totalOrigUnits)) + ' units, ' + esc(formatNaira(st.totalOrigBill)) + '.</p>';
  }
  return html;
}

function pickDashboardCustomers(sessionId) {
  var st = getSessionStats(findSession(sessionId));
  var items = [];
  for (var i = 0; i < st.good.length; i++) {
    items.push({ cid: st.good[i].rec.cid, name: st.good[i].rec.name });
  }
  openCustomerPicker(items, ui.sdCustIds, 'applyDashboardCustomers');
}

function applyDashboardCustomers(chosen) {
  ui.sdCustIds = chosen;
  renderPage();
}

// opens the Reports page already set up for a reading / customer / comparison
function makeReportFor(kind, id) {
  reportPreset = { kind: kind };
  if (kind === 'reading' || kind === 'analysis') { reportPreset.sessionId = id; }
  if (kind === 'customer') { reportPreset.cid = id; }
  goTo('/reports');
}

// ---------------------------------------------------------------------
// GENERAL DASHBOARD (all readings together)
// ---------------------------------------------------------------------
function pageGeneralDashboard() {
  var html = pageHeader('General Dashboard', 'Statistics across all saved reading sessions.',
    '<a class="btn primary" href="#/new">+ New reading</a>');
  html += '<div class="toolbar">' + dateRangeHtml('genFrom', 'genTo') + '</div>';

  if (data.sessions.length === 0) {
    return html + emptyBox('No reading sessions yet',
      'Create a reading to start building statistics. Nothing is shown until real data exists.',
      '<a class="btn primary" href="#/new">Create first reading</a> <button class="btn ghost" onclick="startTour()">Take the 1-minute tour</button>');
  }
  var g = getGeneralStats(ui.genFrom, ui.genTo);
  if (g.totalSessions === 0) {
    return html + emptyBox('No readings in this date range', 'Change or clear the dates to see your readings.');
  }

  var est = g.estimated > 0;
  html += '<div class="kpi-grid">';
  html += kpiCard('Reading sessions', String(g.totalSessions));
  html += kpiCard('Customer entries', String(g.totalEntries), 'a customer in 3 readings = 3 entries');
  html += kpiCard('Unique customers', String(g.uniqueCustomers), 'counted once, by linked customer ID');
  html += kpiCard('Total recorded consumption', formatNumber(g.totalUnits) + ' units', 'sum across all readings');
  html += kpiCard('Average consumption', formatAverage(g.avgUnits) + ' units', 'per entry · 2 d.p.');
  html += kpiCard('Total billed', formatNaira(g.totalBill), 'sum across all readings');
  html += kpiCard('Average bill', formatNairaAverage(g.avgBill), 'per entry · 2 d.p.');
  html += kpiCard('Average rate', '₦' + formatAverage(g.avgRate), 'mean of each reading\'s rate');
  html += kpiCard('Highest consumption', g.max ? formatNumber(g.max.row.calc.billedUnits) + ' units' : '—', g.max ? g.max.row.rec.name + ' · ' + g.max.sess.name : '');
  html += kpiCard('Lowest consumption', g.min ? formatNumber(g.min.row.calc.billedUnits) + ' units' : '—', g.min ? g.min.row.rec.name + ' · ' + g.min.sess.name : '');
  html += kpiCard('Estimated records', String(g.estimated), est ? 'included in totals as estimated' : 'none', est ? 'est' : '');
  html += '</div>';
  html += '<p class="muted small">Totals add every reading. Averages are per customer entry. A customer who appears in many readings is counted once under "Unique customers".</p>';

  // ----- charts -----
  var metricOptions = [];
  for (var m = 0; m < SESSION_METRICS.length; m++) { metricOptions.push(SESSION_METRICS[m]); }
  html += '<div class="chart-grid">';
  var c1 = selectHtml(metricOptions, ui.genMetric, "setUi('genMetric', this.value)", 'Metric');
  c1 += selectHtml([['bar', 'Bar'], ['line', 'Line']], ui.genType, "setUi('genType', this.value)", 'Chart type');
  html += chartCard('chart_sessions', 'Reading sessions compared', c1, specSessions(g.stats, ui.genMetric, ui.genType));
  var c2 = selectHtml([['avgUnits', 'Average per customer'], ['units', 'Total consumption']], ui.genTrend, "setUi('genTrend', this.value)", 'Metric');
  html += chartCard('chart_trend', 'Consumption over time', c2, specSessions(g.stats, ui.genTrend, 'line'));
  html += '</div>';

  // ----- projection -----
  if (data.settings.forecast) {
    var totals = [];
    for (var s = 0; s < g.stats.length; s++) {
      if (g.stats[s].complete > 0) { totals.push(g.stats[s].totalUnits); }
    }
    var fc = forecastNext(totals);
    html += '<section class="card pad forecast"><h3 class="card-title">Projection</h3>';
    if (fc) {
      html += '<p>A straight-line trend over ' + fc.count + ' readings suggests roughly <strong>' + esc(formatNumber(Math.round(fc.next))) +
        ' total units</strong> for the next reading. ' + badge('Estimate - not a reading', 'est') +
        ' <span class="muted small">It uses only your saved readings and ignores season, customers added or removed, and rate changes.</span></p>';
    } else {
      html += '<p class="muted">A projection needs at least ' + MIN_FOR_FORECAST + ' readings with data. No history is invented to fill the gap.</p>';
    }
    html += '</section>';
  }

  // ----- recent readings table -----
  html += '<section class="card"><div class="card-head"><h3>Recent reading sessions</h3><a class="btn ghost sm" href="#/sessions">View all</a></div>';
  html += '<div class="table-wrap"><table class="rtable"><thead><tr>';
  var heads = ['Reading', 'Date', 'Customers', 'Consumption', 'Total bills', 'Rate', ''];
  for (var h = 0; h < heads.length; h++) { html += '<th>' + heads[h] + '</th>'; }
  html += '</tr></thead><tbody>';
  var shown = 0;
  for (var i = g.stats.length - 1; i >= 0 && shown < 6; i--) {
    var row = g.stats[i];
    shown++;
    html += '<tr><td data-label="Reading" class="name"><a href="#/session/' + row.sess.id + '">' + esc(row.sess.name) + '</a> ' +
      (row.estimated ? badge(row.estimated + ' est.', 'est') : '') + '</td>';
    html += '<td data-label="Date">' + esc(formatDate(row.sess.date)) + '</td>';
    html += '<td data-label="Customers" class="num">' + row.customers + '</td>';
    html += '<td data-label="Consumption" class="num">' + esc(formatNumber(row.totalUnits)) + ' u</td>';
    html += '<td data-label="Total bills" class="num amt">' + esc(formatNaira(row.totalBill)) + '</td>';
    html += '<td data-label="Rate" class="num">₦' + esc(formatNumber(row.rate)) + '</td>';
    html += '<td data-label="" class="acts"><a class="btn ghost sm" href="#/session/' + row.sess.id + '/dashboard">Dashboard</a></td></tr>';
  }
  html += '</tbody></table></div></section>';
  return html;
}
