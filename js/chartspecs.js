// =====================================================================
// chartspecs.js  -  turns your real data into chart "specs" (see charts.js)
// Estimated values are flagged, and the tooltip shows the original value.
// =====================================================================

var SESSION_METRICS = [
  ['units', 'Total consumption'],
  ['avgUnits', 'Average consumption'],
  ['bill', 'Total bills (₦)'],
  ['avgBill', 'Average bill (₦)'],
  ['customers', 'Customers'],
  ['rate', 'Rate per unit (₦)']
];

// Customer 1, Customer 2 ... used when "show customer names" is switched off
function makeAnonNames() {
  var names = {};
  var list = getCustomerList();
  for (var i = 0; i < list.length; i++) {
    names[list[i].cid] = 'Customer ' + (i + 1);
  }
  return names;
}

function nameToShow(cid, realName, anon) {
  if (anon && anon[cid]) { return anon[cid]; }
  return realName;
}

// ---------------------------------------------------------------------
// customers of ONE reading (bar or line)
// options: { type, metric, cids, sortDesc, limit, anon }
// ---------------------------------------------------------------------
function specCustomers(sess, options) {
  var st = getSessionStats(sess);
  var rows = [];
  for (var i = 0; i < st.good.length; i++) {
    var cid = st.good[i].rec.cid;
    if (options.cids && options.cids.indexOf(cid) === -1) { continue; }
    rows.push(st.good[i]);
  }
  if (options.sortDesc) {
    rows.sort(function (a, b) { return b.calc.billedUnits - a.calc.billedUnits; });
  }
  if (options.limit) {
    rows = rows.slice(0, options.limit);
  }

  var metric = options.metric || 'units';
  var spec = {
    type: options.type || 'bar', labels: [],
    series: [{ name: metric === 'bill' ? 'Bill (₦)' : 'Units', data: [], est: [], note: [] }],
    valueType: metric === 'bill' ? 'naira' : 'units',
    yTitle: metric === 'bill' ? '₦' : 'Units'
  };
  for (var j = 0; j < rows.length; j++) {
    var calc = rows[j].calc;
    spec.labels.push(nameToShow(rows[j].rec.cid, rows[j].rec.name, options.anon));
    if (metric === 'bill') {
      spec.series[0].data.push(calc.bill);
      spec.series[0].est.push(calc.estimated);
      spec.series[0].note.push(calc.estimated ? 'Calculated bill: ' + formatNaira(calc.originalBill) : null);
    } else {
      spec.series[0].data.push(calc.billedUnits);
      spec.series[0].est.push(calc.unitsEstimated);
      spec.series[0].note.push(calc.unitsEstimated ? 'Calculated: ' + formatNumber(calc.units) + ' units' : null);
    }
  }
  return spec;
}

// how many customers use a little / a lot (bar or doughnut)
function specDistribution(sess, type) {
  var st = getSessionStats(sess);
  var values = [];
  for (var i = 0; i < st.good.length; i++) {
    values.push(st.good[i].calc.billedUnits);
  }
  var bins = makeBins(values, 5);
  var spec = {
    type: type === 'doughnut' ? 'doughnut' : 'bar', labels: [],
    series: [{ name: 'Customers', data: [] }],
    valueType: 'count', yTitle: 'Customers',
    centerValue: String(values.length), centerLabel: 'customers'
  };
  for (var j = 0; j < bins.length; j++) {
    if (bins[j].low === bins[j].high) {
      spec.labels.push(formatNumber(bins[j].low));
    } else {
      spec.labels.push(formatAverage(bins[j].low) + '-' + formatAverage(bins[j].high));
    }
    spec.series[0].data.push(bins[j].count);
  }
  return spec;
}

// increased / decreased / unchanged compared with the last reading
function specMovement(st) {
  return {
    type: 'doughnut',
    labels: ['Increased', 'Decreased', 'Unchanged', 'No earlier reading'],
    series: [{ name: 'Customers', data: [st.up, st.down, st.same, st.noEarlier] }],
    valueType: 'count', centerValue: String(st.complete), centerLabel: 'read'
  };
}

// ---------------------------------------------------------------------
// one number per reading (for comparing readings)
// ---------------------------------------------------------------------
function valueOfSession(st, metric) {
  if (metric === 'avgUnits') { return st.avgUnits; }
  if (metric === 'bill') { return st.totalBill; }
  if (metric === 'avgBill') { return st.avgBill; }
  if (metric === 'customers') { return st.customers; }
  if (metric === 'rate') { return st.rate; }
  return st.totalUnits;
}

function metricName(metric) {
  for (var i = 0; i < SESSION_METRICS.length; i++) {
    if (SESSION_METRICS[i][0] === metric) { return SESSION_METRICS[i][1]; }
  }
  return metric;
}

function valueTypeOfMetric(metric) {
  if (metric === 'bill' || metric === 'rate') { return 'naira'; }
  if (metric === 'avgBill') { return 'nairaAvg'; }
  if (metric === 'avgUnits') { return 'avg'; }
  if (metric === 'customers') { return 'count'; }
  return 'units';
}

function specSessions(statsList, metric, type) {
  var spec = {
    type: type || 'bar', labels: [],
    series: [{ name: metricName(metric), data: [], est: [], note: [] }],
    valueType: valueTypeOfMetric(metric), yTitle: ''
  };
  for (var i = 0; i < statsList.length; i++) {
    var st = statsList[i];
    var canBeEstimated = (metric !== 'customers' && metric !== 'rate');
    var isEst = canBeEstimated && st.estimated > 0;
    spec.labels.push(st.sess.name);
    spec.series[0].data.push(valueOfSession(st, metric));
    spec.series[0].est.push(isEst);
    var note = null;
    if (isEst) {
      note = st.estimated + ' estimated record(s)';
      if (metric === 'units') { note += '; calculated total ' + formatNumber(st.totalOrigUnits); }
      if (metric === 'bill') { note += '; calculated total ' + formatNaira(st.totalOrigBill); }
    }
    spec.series[0].note.push(note);
  }
  return spec;
}

// ---------------------------------------------------------------------
// one customer across readings
// ---------------------------------------------------------------------
function specHistory(history, metric, type) {
  var spec = {
    type: type || 'bar', labels: [],
    series: [{ name: metric === 'bill' ? 'Bill (₦)' : 'Units', data: [], est: [], note: [] }],
    valueType: metric === 'bill' ? 'naira' : 'units', yTitle: metric === 'bill' ? '₦' : 'Units'
  };
  for (var i = 0; i < history.length; i++) {
    var calc = history[i].calc;
    spec.labels.push(history[i].sess.name);
    if (!calc.complete) {
      spec.series[0].data.push(null);
      spec.series[0].est.push(false);
      spec.series[0].note.push(null);
    } else if (metric === 'bill') {
      spec.series[0].data.push(calc.bill);
      spec.series[0].est.push(calc.estimated);
      spec.series[0].note.push(calc.estimated ? 'Calculated bill: ' + formatNaira(calc.originalBill) : null);
    } else {
      spec.series[0].data.push(calc.billedUnits);
      spec.series[0].est.push(calc.unitsEstimated);
      spec.series[0].note.push(calc.unitsEstimated ? 'Calculated: ' + formatNumber(calc.units) + ' units' : null);
    }
  }
  return spec;
}

// ---------------------------------------------------------------------
// selected customers across selected readings
// bar  = one group of bars per customer, one bar per reading
// line = one line per customer, one point per reading
// ---------------------------------------------------------------------
function valueFromCell(cell, metric) {
  if (!cell || !cell.calc.complete) { return null; }
  return metric === 'bill' ? cell.calc.bill : cell.calc.billedUnits;
}

function estFromCell(cell, metric) {
  if (!cell || !cell.calc.complete) { return false; }
  return metric === 'bill' ? cell.calc.estimated : cell.calc.unitsEstimated;
}

function specCompare(cmp, cids, metric, type, anon) {
  var rows = [];
  for (var i = 0; i < cmp.rows.length; i++) {
    if (!cids || cids.indexOf(cmp.rows[i].cid) !== -1) { rows.push(cmp.rows[i]); }
  }
  var spec = {
    type: type === 'line' ? 'line' : 'bar', labels: [], series: [],
    valueType: metric === 'bill' ? 'naira' : 'units', yTitle: metric === 'bill' ? '₦' : 'Units'
  };

  if (type === 'line') {
    for (var s = 0; s < cmp.sessions.length; s++) { spec.labels.push(cmp.sessions[s].name); }
    for (var r = 0; r < rows.length && r < 8; r++) {
      var line = { name: nameToShow(rows[r].cid, rows[r].name, anon), data: [], est: [], note: [] };
      for (var c = 0; c < cmp.sessions.length; c++) {
        line.data.push(valueFromCell(rows[r].cells[c], metric));
        line.est.push(estFromCell(rows[r].cells[c], metric));
      }
      spec.series.push(line);
    }
    return spec;
  }

  for (var k = 0; k < rows.length; k++) {
    spec.labels.push(nameToShow(rows[k].cid, rows[k].name, anon));
  }
  for (var j = 0; j < cmp.sessions.length; j++) {
    var bars = { name: cmp.sessions[j].name, data: [], est: [], note: [] };
    for (var m = 0; m < rows.length; m++) {
      var cell = rows[m].cells[j];
      bars.data.push(valueFromCell(cell, metric));
      bars.est.push(estFromCell(cell, metric));
      var note = null;
      if (cell && cell.calc.unitsEstimated && metric !== 'bill') {
        note = 'Calculated: ' + formatNumber(cell.calc.units);
      }
      bars.note.push(note);
    }
    spec.series.push(bars);
  }
  return spec;
}
