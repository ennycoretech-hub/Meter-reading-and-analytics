// =====================================================================
// calc.js  -  all the maths: bills, totals, averages, checks, forecast
// =====================================================================

// ---------------------------------------------------------------------
// ONE customer record
//   units         = current - previous   (exact, never rounded)
//   billedUnits   = the estimate if you made one, otherwise units
//   originalBill  = units x rate         (always kept)
//   bill          = estimated amount if set, otherwise billedUnits x rate
// ---------------------------------------------------------------------
function calculateRecord(rec, sess) {
  var calc = {};

  // a customer can keep an old rate from the previous app version
  calc.rate = sess.rate;
  calc.ownRate = false;
  if (rec.rate !== undefined && rec.rate !== null) {
    calc.rate = rec.rate;
    calc.ownRate = true;
  }

  calc.units = null;
  if (rec.prev !== null && rec.curr !== null) {
    calc.units = subtractExact(rec.curr, rec.prev);
  }

  calc.invalid = (calc.units !== null && calc.units < 0);     // current is below previous
  calc.complete = (calc.units !== null && calc.units >= 0);   // usable for statistics

  calc.unitsEstimated = (calc.complete && rec.estUnits !== null);
  calc.amountEstimated = (calc.complete && rec.estAmount !== null);
  calc.estimated = calc.unitsEstimated || calc.amountEstimated;

  calc.billedUnits = null;
  calc.originalBill = null;
  calc.bill = null;
  calc.balance = null;
  calc.owed = rec.outstanding || 0;

  if (calc.complete) {
    calc.billedUnits = calc.unitsEstimated ? rec.estUnits : calc.units;
    calc.originalBill = multiplyExact(calc.units, calc.rate);
    if (calc.amountEstimated) {
      calc.bill = rec.estAmount;
    } else {
      calc.bill = multiplyExact(calc.billedUnits, calc.rate);
    }
    calc.balance = addExact(calc.bill, calc.owed);
  }
  return calc;
}

// A plain sentence describing the bill (shown in the PNG table)
function recordSummary(rec, sess, calc) {
  var text = rec.name + ': previous ' + formatNumber(rec.prev) + ', ';
  if (rec.curr === null) {
    return text + 'current reading not entered yet.';
  }
  text += 'current ' + formatNumber(rec.curr) + '. ';
  if (calc.invalid) {
    return text + 'Current is below previous - needs checking.';
  }
  text += 'Calculated consumption ' + formatNumber(calc.units) + ' units x ₦' + formatNumber(calc.rate);
  text += ' = ' + formatNaira(calc.originalBill) + '.';
  if (calc.estimated) {
    text += ' ESTIMATED';
    if (calc.unitsEstimated) {
      text += ' to ' + formatNumber(rec.estUnits) + ' units';
    }
    if (calc.amountEstimated) {
      text += ', bill set to ' + formatNaira(rec.estAmount);
    }
    text += ' (bill ' + formatNaira(calc.bill) + ').';
  }
  if (calc.owed) {
    text += ' Previous outstanding ' + formatNaira(calc.owed) + '; balance ' + formatNaira(calc.balance) + '.';
  }
  return text;
}

// ---------------------------------------------------------------------
// readings in date order (oldest first)
// ---------------------------------------------------------------------
function sortedSessions(list) {
  var copy = (list || data.sessions).slice();
  copy.sort(function (a, b) {
    if (a.date < b.date) { return -1; }
    if (a.date > b.date) { return 1; }
    if (a.createdAt < b.createdAt) { return -1; }
    if (a.createdAt > b.createdAt) { return 1; }
    return 0;
  });
  return copy;
}

function sessionIsInRange(sess, from, to) {
  if (from && sess.date < from) { return false; }
  if (to && sess.date > to) { return false; }
  return true;
}

// ---------------------------------------------------------------------
// what happened to each customer in EARLIER readings?
// ---------------------------------------------------------------------
function getEarlierInfo(sess) {
  var info = { units: {}, lastCurr: {} };
  var all = sortedSessions();
  for (var i = 0; i < all.length; i++) {
    if (all[i].id === sess.id) {
      break;                                   // stop when we reach this reading
    }
    for (var j = 0; j < all[i].records.length; j++) {
      var rec = all[i].records[j];
      var calc = calculateRecord(rec, all[i]);
      if (calc.complete) {
        info.units[rec.cid] = { units: calc.billedUnits, sessionName: all[i].name };
      }
      if (rec.curr !== null) {
        info.lastCurr[rec.cid] = { curr: rec.curr, sessionName: all[i].name };
      }
    }
  }
  return info;
}

// ---------------------------------------------------------------------
// CHECKS: we flag suspicious values, we never silently fix them
// each flag is { level: 'error' | 'warn' | 'info' | 'est', code, msg }
// ---------------------------------------------------------------------
function countNames(sess) {
  var counts = {};
  for (var i = 0; i < sess.records.length; i++) {
    var key = cleanName(sess.records[i].name);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function getRecordFlags(rec, sess, info, nameCounts) {
  var flags = [];
  var calc = calculateRecord(rec, sess);

  if (cleanName(rec.name) === '') {
    flags.push({ level: 'error', msg: 'Customer name is missing.' });
  }
  if (rec.prev === null) {
    flags.push({ level: 'error', msg: 'Previous reading is missing.' });
  }
  if ((rec.prev !== null && rec.prev < 0) || (rec.curr !== null && rec.curr < 0)) {
    flags.push({ level: 'error', msg: 'Readings cannot be negative.' });
  }
  if (rec.curr === null) {
    flags.push({ level: 'info', code: 'pending', msg: 'Current reading not entered yet.' });
  }
  if (calc.invalid) {
    flags.push({ level: 'error', msg: 'Current (' + formatNumber(rec.curr) + ') is below previous (' +
      formatNumber(rec.prev) + '). Check for a typing mistake or a meter reset. Left out of the statistics until fixed.' });
  }
  if (calc.complete && calc.units === 0) {
    flags.push({ level: 'info', msg: 'No consumption (current equals previous).' });
  }
  if (nameCounts[cleanName(rec.name)] > 1) {
    flags.push({ level: 'warn', msg: 'Another customer in this reading has the same name.' });
  }

  // does the previous reading match last time's current reading?
  var last = info.lastCurr[rec.cid];
  if (last && rec.prev !== null && rec.prev !== last.curr) {
    flags.push({ level: 'warn', msg: 'Previous (' + formatNumber(rec.prev) + ') is different from the last current reading (' +
      formatNumber(last.curr) + ' in "' + last.sessionName + '").' });
  }

  // unusually big change compared with the last time
  var before = info.units[rec.cid];
  if (calc.complete && before && before.units >= 1) {
    var limit = data.settings.spikePct / 100;
    var now = calc.billedUnits;
    var lowLimit = Math.min(limit, 0.8);
    if (now > before.units * (1 + limit)) {
      flags.push({ level: 'warn', msg: 'Unusually high: ' + formatNumber(now) + ' units, last time ' + formatNumber(before.units) + '.' });
    } else if (now < before.units * (1 - lowLimit)) {
      flags.push({ level: 'warn', msg: 'Unusually low: ' + formatNumber(now) + ' units, last time ' + formatNumber(before.units) + '.' });
    }
  }

  if (calc.estimated) {
    var text = 'Estimated';
    if (calc.unitsEstimated) {
      text += ' (calculated ' + formatNumber(calc.units) + ' to ' + formatNumber(rec.estUnits) + ')';
    }
    flags.push({ level: 'est', msg: text + '.' });
  }
  return flags;
}

// flags for every customer of a reading: { recordId: [flags] }
function getAllFlags(sess) {
  var info = getEarlierInfo(sess);
  var names = countNames(sess);
  var result = {};
  for (var i = 0; i < sess.records.length; i++) {
    result[sess.records[i].id] = getRecordFlags(sess.records[i], sess, info, names);
  }
  return result;
}

function hasFlagLevel(flags, level) {
  for (var i = 0; i < flags.length; i++) {
    if (flags[i].level === level) { return true; }
  }
  return false;
}

function hasPendingFlag(flags) {
  for (var i = 0; i < flags.length; i++) {
    if (flags[i].code === 'pending') { return true; }
  }
  return false;
}

// ---------------------------------------------------------------------
// STATISTICS FOR ONE READING
// ---------------------------------------------------------------------
function getSessionStats(sess) {
  var info = getEarlierInfo(sess);
  var st = {
    sess: sess, rows: [], good: [],
    customers: sess.records.length, complete: 0, pending: 0, invalid: 0, estimated: 0,
    rate: sess.rate, mixedRates: false,
    up: 0, down: 0, same: 0, noEarlier: 0,
    max: null, min: null
  };

  var units = [], origUnits = [], bills = [], origBills = [], owed = [], balances = [];

  for (var i = 0; i < sess.records.length; i++) {
    var rec = sess.records[i];
    var calc = calculateRecord(rec, sess);
    var row = { rec: rec, calc: calc, earlierUnits: null };
    st.rows.push(row);
    owed.push(calc.owed);
    if (calc.ownRate) { st.mixedRates = true; }
    if (rec.curr === null) { st.pending++; }
    if (calc.invalid) { st.invalid++; }
    if (!calc.complete) { continue; }

    st.good.push(row);
    if (calc.estimated) { st.estimated++; }
    units.push(calc.billedUnits);
    origUnits.push(calc.units);
    bills.push(calc.bill);
    origBills.push(calc.originalBill);
    balances.push(calc.balance);

    if (st.max === null || calc.billedUnits > st.max.calc.billedUnits) { st.max = row; }
    if (st.min === null || calc.billedUnits < st.min.calc.billedUnits) { st.min = row; }

    // compare with this customer's last reading
    var before = info.units[rec.cid];
    if (!before) {
      st.noEarlier++;
    } else {
      row.earlierUnits = before.units;
      if (calc.billedUnits > before.units) { st.up++; }
      else if (calc.billedUnits < before.units) { st.down++; }
      else { st.same++; }
    }
  }

  st.complete = st.good.length;
  st.totalUnits = sumList(units);
  st.totalOrigUnits = sumList(origUnits);
  st.totalBill = sumList(bills);
  st.totalOrigBill = sumList(origBills);
  st.totalOwed = sumList(owed);
  st.totalBalance = sumList(balances);
  st.avgUnits = st.complete > 0 ? st.totalUnits / st.complete : null;
  st.avgBill = st.complete > 0 ? st.totalBill / st.complete : null;
  return st;
}

// split numbers into equal-width bands (for the distribution chart)
function makeBins(values, wanted) {
  if (values.length === 0) { return []; }
  var low = Math.min.apply(null, values);
  var high = Math.max.apply(null, values);
  if (low === high) {
    return [{ low: low, high: high, count: values.length }];
  }
  var count = Math.min(wanted || 5, values.length);
  var width = (high - low) / count;
  var bins = [];
  for (var i = 0; i < count; i++) {
    bins.push({ low: low + i * width, high: low + (i + 1) * width, count: 0 });
  }
  for (var j = 0; j < values.length; j++) {
    var index = Math.floor((values[j] - low) / width);
    if (index >= count) { index = count - 1; }
    bins[index].count++;
  }
  return bins;
}

// ---------------------------------------------------------------------
// CUSTOMERS across all readings (matched by cid, never by similar names)
// ---------------------------------------------------------------------
function getCustomerList() {
  var byCid = {};
  var order = [];
  var all = sortedSessions();
  for (var i = 0; i < all.length; i++) {
    for (var j = 0; j < all[i].records.length; j++) {
      var rec = all[i].records[j];
      if (!byCid[rec.cid]) {
        byCid[rec.cid] = { cid: rec.cid, name: rec.name, readings: 0, lastDate: '', sameNameOthers: 0 };
        order.push(rec.cid);
      }
      byCid[rec.cid].name = rec.name;
      byCid[rec.cid].readings++;
      byCid[rec.cid].lastDate = all[i].date;
    }
  }
  var list = [];
  var nameCounts = {};
  for (var k = 0; k < order.length; k++) {
    list.push(byCid[order[k]]);
    var key = cleanName(byCid[order[k]].name);
    nameCounts[key] = (nameCounts[key] || 0) + 1;
  }
  for (var m = 0; m < list.length; m++) {
    list[m].sameNameOthers = nameCounts[cleanName(list[m].name)] - 1;
  }
  list.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return list;
}

// one customer's readings, oldest first, with change from the previous reading
function getHistory(cid, from, to) {
  var list = [];
  var all = sortedSessions();
  for (var i = 0; i < all.length; i++) {
    if (!sessionIsInRange(all[i], from, to)) { continue; }
    for (var j = 0; j < all[i].records.length; j++) {
      var rec = all[i].records[j];
      if (rec.cid === cid) {
        list.push({ sess: all[i], rec: rec, calc: calculateRecord(rec, all[i]), change: null, changePct: null });
      }
    }
  }
  var last = null;
  for (var k = 0; k < list.length; k++) {
    if (!list[k].calc.complete) { continue; }
    if (last !== null) {
      list[k].change = subtractExact(list[k].calc.billedUnits, last.calc.billedUnits);
      list[k].changePct = percentChange(list[k].calc.billedUnits, last.calc.billedUnits);
    }
    last = list[k];
  }
  return list;
}

function getHistoryStats(history) {
  var s = { entries: history.length, complete: 0, up: 0, down: 0, same: 0, estimated: 0, max: null, min: null };
  var units = [], bills = [];
  for (var i = 0; i < history.length; i++) {
    var e = history[i];
    if (!e.calc.complete) { continue; }
    units.push(e.calc.billedUnits);
    bills.push(e.calc.bill);
    if (e.calc.estimated) { s.estimated++; }
    if (s.max === null || e.calc.billedUnits > s.max.calc.billedUnits) { s.max = e; }
    if (s.min === null || e.calc.billedUnits < s.min.calc.billedUnits) { s.min = e; }
    if (e.change !== null) {
      if (e.change > 0) { s.up++; }
      else if (e.change < 0) { s.down++; }
      else { s.same++; }
    }
  }
  s.complete = units.length;
  s.total = sumList(units);
  s.totalBill = sumList(bills);
  s.avg = s.complete > 0 ? s.total / s.complete : null;
  s.avgBill = s.complete > 0 ? s.totalBill / s.complete : null;
  return s;
}

// ---------------------------------------------------------------------
// ALL READINGS TOGETHER (general dashboard)
// ---------------------------------------------------------------------
function getGeneralStats(from, to) {
  var g = { sessions: [], stats: [], max: null, min: null };
  var all = sortedSessions();
  var cids = {};
  var rateTotal = 0;
  var units = [], bills = [];
  g.totalEntries = 0;
  g.completeEntries = 0;
  g.estimated = 0;

  for (var i = 0; i < all.length; i++) {
    if (!sessionIsInRange(all[i], from, to)) { continue; }
    var st = getSessionStats(all[i]);
    g.sessions.push(all[i]);
    g.stats.push(st);
    g.totalEntries += st.customers;
    g.completeEntries += st.complete;
    g.estimated += st.estimated;
    rateTotal += all[i].rate;
    units.push(st.totalUnits);
    bills.push(st.totalBill);
    for (var j = 0; j < all[i].records.length; j++) {
      cids[all[i].records[j].cid] = true;
    }
    for (var k = 0; k < st.good.length; k++) {
      var row = st.good[k];
      if (g.max === null || row.calc.billedUnits > g.max.row.calc.billedUnits) { g.max = { row: row, sess: all[i] }; }
      if (g.min === null || row.calc.billedUnits < g.min.row.calc.billedUnits) { g.min = { row: row, sess: all[i] }; }
    }
  }

  var uniqueCount = 0;
  for (var key in cids) { uniqueCount++; }
  g.totalSessions = g.sessions.length;
  g.uniqueCustomers = uniqueCount;
  g.totalUnits = sumList(units);
  g.totalBill = sumList(bills);
  g.avgUnits = g.completeEntries > 0 ? g.totalUnits / g.completeEntries : null;
  g.avgBill = g.completeEntries > 0 ? g.totalBill / g.completeEntries : null;
  g.avgRate = g.totalSessions > 0 ? rateTotal / g.totalSessions : null;
  return g;
}

// ---------------------------------------------------------------------
// COMPARE several readings
// result.rows = one line per customer, cells[i] belongs to sessions[i]
// ---------------------------------------------------------------------
function getComparison(ids) {
  var chosen = [];
  for (var i = 0; i < data.sessions.length; i++) {
    if (ids.indexOf(data.sessions[i].id) !== -1) { chosen.push(data.sessions[i]); }
  }
  chosen = sortedSessions(chosen);
  var result = { sessions: chosen, stats: [], rows: [] };
  var byCid = {};
  for (var s = 0; s < chosen.length; s++) {
    result.stats.push(getSessionStats(chosen[s]));
    for (var j = 0; j < chosen[s].records.length; j++) {
      var rec = chosen[s].records[j];
      if (!byCid[rec.cid]) {
        byCid[rec.cid] = { cid: rec.cid, name: rec.name, cells: [] };
        for (var c = 0; c < chosen.length; c++) { byCid[rec.cid].cells.push(null); }
        result.rows.push(byCid[rec.cid]);
      }
      byCid[rec.cid].name = rec.name;
      byCid[rec.cid].cells[s] = { rec: rec, calc: calculateRecord(rec, chosen[s]) };
    }
  }
  result.rows.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return result;
}

// ---------------------------------------------------------------------
// FORECAST: a simple straight-line trend. Needs at least 3 real values.
// ---------------------------------------------------------------------
var MIN_FOR_FORECAST = 3;

function forecastNext(values) {
  var n = values.length;
  if (n < MIN_FOR_FORECAST) {
    return null;
  }
  var sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (var i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  var bottom = n * sumXX - sumX * sumX;
  var slope = bottom === 0 ? 0 : (n * sumXY - sumX * sumY) / bottom;
  var start = (sumY - slope * sumX) / n;
  var next = start + slope * n;
  if (next < 0) { next = 0; }
  return { next: next, count: n };
}
