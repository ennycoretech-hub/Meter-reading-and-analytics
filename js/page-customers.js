// =====================================================================
// page-customers.js  -  Customer Analytics and Reading Comparison
// =====================================================================

// ---------------------------------------------------------------------
// CUSTOMER ANALYTICS
// ---------------------------------------------------------------------
function pageCustomers(cid) {
  var html = pageHeader('Customer Analytics', 'Follow one customer across every reading. Customers are matched by their linked record, never by similar names.');
  var customers = getCustomerList();
  if (customers.length === 0) {
    return html + emptyBox('No customers yet', 'Customers appear here once you add them to a reading.', '<a class="btn primary" href="#/new">Start a reading</a>');
  }
  html += '<div class="split' + (cid ? ' has-detail' : '') + '">';
  html += '<aside class="split-list card"><input type="search" placeholder="Search customers" value="' + esc(ui.custSearch) +
    '" aria-label="Search customers" oninput="searchCustomers(this.value)"><div id="custList">' + customerListHtml(customers, cid) + '</div></aside>';
  html += '<div class="split-detail">' + (cid ? customerDetailHtml(cid, customers) :
    emptyBox('Select a customer', 'Choose a customer from the list to see their reading history, usage and trends.')) + '</div>';
  return html + '</div>';
}

function searchCustomers(text) {
  ui.custSearch = text;
  var cid = location.hash.split('/')[2] || '';
  $('custList').innerHTML = customerListHtml(getCustomerList(), cid);
}

function customerListHtml(customers, selectedCid) {
  var search = cleanName(ui.custSearch);
  var html = '';
  var shown = 0;
  for (var i = 0; i < customers.length; i++) {
    var c = customers[i];
    if (search !== '' && cleanName(c.name).indexOf(search) === -1) { continue; }
    shown++;
    html += '<a class="cust-item' + (c.cid === selectedCid ? ' on' : '') + '" href="#/customers/' + c.cid + '">';
    html += '<strong>' + esc(c.name) + '</strong><span class="muted small">' + c.readings + ' reading' + (c.readings === 1 ? '' : 's') +
      (c.sameNameOthers ? ' · same name as another record' : '') + '</span></a>';
  }
  if (shown === 0) { html = '<p class="muted pad-s">No matching customers.</p>'; }
  return html;
}

function customerDetailHtml(cid, customers) {
  var customer = null;
  for (var i = 0; i < customers.length; i++) {
    if (customers[i].cid === cid) { customer = customers[i]; }
  }
  if (!customer) { return emptyBox('Customer not found', 'This customer record no longer exists.'); }

  var history = getHistory(cid, ui.custFrom, ui.custTo);
  var hs = getHistoryStats(history);
  var html = '<div class="detail-head"><a class="back-link" href="#/customers">← All customers</a><h2>' + esc(customer.name) + '</h2>';
  html += '<p class="muted">In ' + customer.readings + ' reading' + (customer.readings === 1 ? '' : 's') + ' · last on ' + esc(formatDate(customer.lastDate)) + '</p></div>';
  if (customer.sameNameOthers) {
    html += '<p class="note warn">Another customer record has the same name. They are kept separate because they are not linked. To link them, choose "link" when adding the customer to a reading.</p>';
  }
  html += '<div class="toolbar">' + dateRangeHtml('custFrom', 'custTo') +
    '<button class="btn ghost" onclick="makeReportFor(\'customer\', \'' + cid + '\')">Create customer report</button></div>';

  if (history.length === 0) {
    return html + emptyBox('No readings in this date range', 'Clear the dates to see all of this customer\'s readings.');
  }

  html += '<div class="kpi-grid">';
  html += kpiCard('Readings', String(hs.entries), hs.complete + ' complete');
  html += kpiCard('Average usage', formatAverage(hs.avg) + ' units', 'per reading · 2 d.p.');
  html += kpiCard('Total consumption', formatNumber(hs.total) + ' units', hs.estimated ? hs.estimated + ' estimated reading(s)' : '', hs.estimated ? 'est' : '');
  html += kpiCard('Average bill', formatNairaAverage(hs.avgBill), 'per reading · 2 d.p.');
  html += kpiCard('Highest', hs.max ? formatNumber(hs.max.calc.billedUnits) + ' units' : '—', hs.max ? hs.max.sess.name : '');
  html += kpiCard('Lowest', hs.min ? formatNumber(hs.min.calc.billedUnits) + ' units' : '—', hs.min ? hs.min.sess.name : '');
  html += kpiCard('Increases', String(hs.up), 'between readings', hs.up ? 'pos' : '');
  html += kpiCard('Decreases', String(hs.down), hs.same + ' unchanged', hs.down ? 'neg' : '');
  html += '</div>';

  var controls = selectHtml([['units', 'Units'], ['bill', 'Bill (₦)']], ui.custMetric, "setUi('custMetric', this.value)", 'Metric');
  controls += selectHtml([['bar', 'Bar'], ['line', 'Line']], ui.custType, "setUi('custType', this.value)", 'Chart type');
  html += chartCard('chart_customer', 'Consumption history', controls, specHistory(history, ui.custMetric, ui.custType));

  if (data.settings.forecast) {
    var values = [];
    for (var v = 0; v < history.length; v++) {
      if (history[v].calc.complete) { values.push(history[v].calc.billedUnits); }
    }
    var fc = forecastNext(values);
    html += '<section class="card pad forecast"><h3 class="card-title">Projection</h3>';
    if (fc) {
      html += '<p>A straight-line trend over ' + fc.count + ' readings suggests about <strong>' + esc(formatAverage(fc.next)) + ' units</strong> next time. ' + badge('Estimate - not a reading', 'est') + '</p>';
    } else {
      html += '<p class="muted">A projection needs at least ' + MIN_FOR_FORECAST + ' complete readings for this customer. No data is invented to fill the gap.</p>';
    }
    html += '</section>';
  }

  // history table
  html += '<section class="card"><div class="card-head"><h3>Reading history</h3></div><div class="table-wrap"><table class="rtable"><thead><tr>';
  var heads = ['Reading', 'Date', 'Previous', 'Current', 'Consumption', 'Change', 'Rate', 'Bill'];
  for (var h = 0; h < heads.length; h++) { html += '<th>' + heads[h] + '</th>'; }
  html += '</tr></thead><tbody>';
  for (var r = 0; r < history.length; r++) {
    var e = history[r];
    var consumption;
    if (e.calc.complete) {
      consumption = '<strong>' + esc(formatNumber(e.calc.billedUnits)) + '</strong>';
      if (e.calc.unitsEstimated) { consumption += ' ' + badge('Estimated', 'est') + '<div class="small est-text">calculated ' + esc(formatNumber(e.calc.units)) + '</div>'; }
    } else {
      consumption = e.rec.curr === null ? badge('Pending', 'muted') : badge('Check', 'bad');
    }
    var bill = e.calc.complete ? esc(formatNaira(e.calc.bill)) : '—';
    if (e.calc.estimated) { bill += '<div class="small est-text">calculated ' + esc(formatNaira(e.calc.originalBill)) + '</div>'; }
    html += '<tr class="' + (e.calc.estimated ? 'is-est' : '') + '">';
    html += '<td data-label="Reading" class="name"><a href="#/session/' + e.sess.id + '">' + esc(e.sess.name) + '</a></td>';
    html += '<td data-label="Date">' + esc(formatDate(e.sess.date)) + '</td>';
    html += '<td data-label="Previous" class="num">' + esc(formatNumber(e.rec.prev)) + '</td>';
    html += '<td data-label="Current" class="num">' + (e.rec.curr === null ? '—' : esc(formatNumber(e.rec.curr))) + '</td>';
    html += '<td data-label="Consumption" class="num">' + consumption + '</td>';
    html += '<td data-label="Change" class="num">' + changeHtml(e.change, e.changePct) + '</td>';
    html += '<td data-label="Rate" class="num">₦' + esc(formatNumber(e.calc.rate)) + '</td>';
    html += '<td data-label="Bill" class="num amt">' + bill + '</td></tr>';
  }
  return html + '</tbody></table></div></section>';
}

// ---------------------------------------------------------------------
// READING COMPARISON
// ---------------------------------------------------------------------
function pageCompare(idsText) {
  // links like #/compare/id1,id2 pre-select readings
  if (idsText && ui.cmpIds2 !== idsText) {
    ui.cmpIds2 = idsText;
    ui.cmpIds = [];
    var parts = idsText.split(',');
    for (var p = 0; p < parts.length; p++) {
      if (findSession(parts[p])) { ui.cmpIds.push(parts[p]); }
    }
  }
  var html = pageHeader('Reading Comparison', 'Tick two or more readings to compare consumption, bills and rates.');
  if (data.sessions.length < 2) {
    return html + emptyBox('Need at least two readings', 'Create another reading to compare it with an existing one.', '<a class="btn primary" href="#/new">New reading</a>');
  }

  // ----- choose readings -----
  html += '<section class="card pad"><div class="card-head flat"><h3>Choose readings</h3>' + dateRangeHtml('cmpFrom', 'cmpTo') + '</div><div class="check-grid">';
  var sorted = sortedSessions();
  for (var i = 0; i < sorted.length; i++) {
    if (!sessionIsInRange(sorted[i], ui.cmpFrom, ui.cmpTo) && ui.cmpIds.indexOf(sorted[i].id) === -1) { continue; }
    var checked = ui.cmpIds.indexOf(sorted[i].id) !== -1 ? ' checked' : '';
    html += '<label class="check"><input type="checkbox"' + checked + ' onchange="toggleCompareReading(\'' + sorted[i].id + '\', this.checked)">' +
      '<span>' + esc(sorted[i].name) + ' <small class="muted">' + esc(formatDate(sorted[i].date)) + '</small></span></label>';
  }
  html += '</div></section>';

  if (ui.cmpIds.length < 2) {
    return html + emptyBox('Select at least two readings', 'Tick two or more readings above to see the comparison.');
  }
  var cmp = getComparison(ui.cmpIds);
  var estimated = 0;
  for (var s = 0; s < cmp.stats.length; s++) { estimated += cmp.stats[s].estimated; }

  html += '<div class="head-actions pad-b"><button class="btn primary" onclick="makeComparisonReport()">Create comparison report</button></div>';
  html += compareTotalsTableHtml(cmp);
  html += '<p class="muted small">Change compares each reading with the one before it in this selection. Green = increase, red = decrease. Amber rows contain estimates; the original calculated totals are shown beside them.</p>';

  // ----- charts -----
  html += '<div class="chart-grid">';
  var c1 = selectHtml([['units', 'Units'], ['bill', 'Bill (₦)']], ui.cmpMetric, "setUi('cmpMetric', this.value)", 'Metric');
  c1 += selectHtml([['bar', 'Grouped bars'], ['line', 'Lines']], ui.cmpType, "setUi('cmpType', this.value)", 'Chart type');
  c1 += '<button class="btn ghost sm" onclick="pickCompareCustomers()">Customers…</button>';
  var chosen = ui.cmpCids;
  var limitNote = '';
  if (chosen === null && cmp.rows.length > 12) {
    chosen = [];
    for (var k = 0; k < 12; k++) { chosen.push(cmp.rows[k].cid); }
    limitNote = '<p class="muted small pad-s">Showing the first 12 customers. Use "Customers…" to choose others.</p>';
  }
  html += chartCard('chart_compare_customers', 'Customer comparison', c1, specCompare(cmp, chosen, ui.cmpMetric, ui.cmpType, null), limitNote);

  var metricOptions = [];
  for (var m = 0; m < SESSION_METRICS.length; m++) { metricOptions.push(SESSION_METRICS[m]); }
  var c2 = selectHtml(metricOptions, ui.cmpTotalsMetric, "setUi('cmpTotalsMetric', this.value)", 'Metric');
  c2 += selectHtml([['bar', 'Bar'], ['line', 'Line']], ui.cmpTotalsType, "setUi('cmpTotalsType', this.value)", 'Chart type');
  html += chartCard('chart_compare_sessions', 'Readings compared', c2, specSessions(cmp.stats, ui.cmpTotalsMetric, ui.cmpTotalsType));
  html += '</div>';

  html += compareCustomersTableHtml(cmp);
  if (estimated > 0) {
    html += '<p class="note est">' + estimated + ' estimated record(s) are included. Estimated values are labelled and the original calculated value is shown beside each.</p>';
  }
  return html;
}

function toggleCompareReading(id, checked) {
  var index = ui.cmpIds.indexOf(id);
  if (checked && index === -1) { ui.cmpIds.push(id); }
  if (!checked && index !== -1) { ui.cmpIds.splice(index, 1); }
  ui.cmpCids = null;
  renderPage();
}

function pickCompareCustomers() {
  var cmp = getComparison(ui.cmpIds);
  var items = [];
  for (var i = 0; i < cmp.rows.length; i++) { items.push({ cid: cmp.rows[i].cid, name: cmp.rows[i].name }); }
  openCustomerPicker(items, ui.cmpCids, 'applyCompareCustomers');
}

function applyCompareCustomers(chosen) {
  ui.cmpCids = chosen;
  renderPage();
}

function makeComparisonReport() {
  reportPreset = { kind: 'comparison', sessionIds: ui.cmpIds.slice() };
  goTo('/reports');
}

function compareTotalsTableHtml(cmp) {
  var st = cmp.stats;
  var html = '<section class="card"><div class="card-head"><h3>Reading totals</h3></div><div class="table-wrap"><table class="rtable"><thead><tr>';
  var heads = ['Reading', 'Customers', 'Total consumption', 'Change vs previous', 'Average / customer', 'Total bills', 'Rate', 'Estimated'];
  for (var h = 0; h < heads.length; h++) { html += '<th>' + heads[h] + '</th>'; }
  html += '</tr></thead><tbody>';
  for (var i = 0; i < st.length; i++) {
    var s = st[i];
    var change = null, percent = null, billChange = null, rateChange = null;
    if (i > 0) {
      change = subtractExact(s.totalUnits, st[i - 1].totalUnits);
      percent = percentChange(s.totalUnits, st[i - 1].totalUnits);
      billChange = subtractExact(s.totalBill, st[i - 1].totalBill);
      rateChange = subtractExact(s.rate, st[i - 1].rate);
    }
    html += '<tr class="' + (s.estimated ? 'is-est' : '') + '">';
    html += '<td data-label="Reading" class="name"><a href="#/session/' + s.sess.id + '/dashboard">' + esc(s.sess.name) + '</a><div class="small muted">' + esc(formatDate(s.sess.date)) + '</div></td>';
    html += '<td data-label="Customers" class="num">' + s.customers + '</td>';
    html += '<td data-label="Total consumption" class="num"><strong>' + esc(formatNumber(s.totalUnits)) + '</strong>' +
      (s.estimated ? '<div class="small est-text">est.; calculated ' + esc(formatNumber(s.totalOrigUnits)) + '</div>' : '') + '</td>';
    html += '<td data-label="Change" class="num">' + changeHtml(change, percent) + '</td>';
    html += '<td data-label="Average / customer" class="num">' + esc(formatAverage(s.avgUnits)) + '</td>';
    html += '<td data-label="Total bills" class="num amt">' + esc(formatNaira(s.totalBill)) +
      (s.estimated ? '<div class="small est-text">calculated ' + esc(formatNaira(s.totalOrigBill)) + '</div>' : '') +
      (i > 0 ? '<div class="small">' + changeHtml(billChange, null) + '</div>' : '') + '</td>';
    html += '<td data-label="Rate" class="num">₦' + esc(formatNumber(s.rate)) + (i > 0 && rateChange !== 0 ? '<div class="small">' + changeHtml(rateChange, null) + '</div>' : '') + '</td>';
    html += '<td data-label="Estimated" class="num">' + (s.estimated ? badge(String(s.estimated), 'est') : '0') + '</td></tr>';
  }
  return html + '</tbody></table></div></section>';
}

function compareCustomersTableHtml(cmp) {
  var html = '<section class="card"><div class="card-head"><h3>Customer-level consumption (units)</h3></div><div class="table-wrap"><table class="rtable"><thead><tr><th>Customer</th>';
  for (var s = 0; s < cmp.sessions.length; s++) { html += '<th>' + esc(cmp.sessions[s].name) + '</th>'; }
  html += '<th>Change first to last</th></tr></thead><tbody>';
  for (var r = 0; r < cmp.rows.length; r++) {
    var row = cmp.rows[r];
    if (ui.cmpCids !== null && ui.cmpCids.indexOf(row.cid) === -1) { continue; }
    html += '<tr><td data-label="Customer" class="name">' + esc(row.name) + '</td>';
    var firstValue = null, lastValue = null, completeCount = 0;
    for (var c = 0; c < row.cells.length; c++) {
      var cell = row.cells[c];
      var label = esc(cmp.sessions[c].name);
      if (!cell) {
        html += '<td data-label="' + label + '" class="num muted">not in reading</td>';
      } else if (!cell.calc.complete) {
        html += '<td data-label="' + label + '" class="num">' + (cell.rec.curr === null ? badge('Pending', 'muted') : badge('Check', 'bad')) + '</td>';
      } else {
        completeCount++;
        if (firstValue === null) { firstValue = cell.calc.billedUnits; }
        lastValue = cell.calc.billedUnits;
        html += '<td data-label="' + label + '" class="num' + (cell.calc.unitsEstimated ? ' is-est' : '') + '"><strong>' + esc(formatNumber(cell.calc.billedUnits)) + '</strong>';
        if (cell.calc.unitsEstimated) {
          html += ' ' + badge('Estimated', 'est') + '<div class="small est-text">calculated ' + esc(formatNumber(cell.calc.units)) + '</div>';
        }
        html += '</td>';
      }
    }
    var change = null, percent = null;
    if (completeCount >= 2) {
      change = subtractExact(lastValue, firstValue);
      percent = percentChange(lastValue, firstValue);
    }
    html += '<td data-label="Change first to last" class="num">' + changeHtml(change, percent) + '</td></tr>';
  }
  return html + '</tbody></table></div></section>';
}
