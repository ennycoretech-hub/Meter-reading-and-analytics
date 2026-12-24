// =====================================================================
// storage.js  -  saving and loading everything in the phone/browser
//
// All data lives in ONE variable called "data":
//   data.sessions  = list of readings (January, February ...)
//   each reading has: id, name, date, rate, records[]
//   each record is one customer: id, cid, name, prev, curr, outstanding,
//                                estUnits, estAmount, note
//   cid = customer id. The same customer in two readings has the same cid.
// =====================================================================

var STORAGE_KEY = 'mrb99_v2';
var OLD_KEY = 'data';                         // where the old MRB99 saved records
var OLD_BACKUP_KEY = 'mrb99_legacy_backup';   // untouched copy of the old records
var SNAPSHOT_KEY = 'mrb99_autosnapshot';      // safety copy before risky actions

var data = null;

// ---------------------------------------------------------------------
// start-up
// ---------------------------------------------------------------------
function newEmptyData() {
  return {
    app: 'MRB99',
    version: 2,
    savedAt: null,
    settings: { businessName: '', logo: null, spikePct: 100, forecast: true, reportColor: BRAND_BLUE, fontName: 'comfortaa', fontSize: 16, textColor: '' },
    sessions: [],
    meta: { legacyMigrated: false }
  };
}

function loadData() {
  var saved = null;
  var text = localStorage.getItem(STORAGE_KEY);
  if (text) {
    try {
      saved = JSON.parse(text);
    } catch (error) {
      // keep the broken text so nothing is lost, then start fresh
      localStorage.setItem('mrb99_corrupt_' + Date.now(), text);
      toast('Saved data could not be read. A copy was kept.', 'error');
    }
  }
  data = fixData(saved);
  migrateOldRecords();
  saveData();
}

function saveData() {
  data.savedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    toast('Could not save. Phone storage is full. Download a backup now.', 'error');
    return false;
  }
}

// ---------------------------------------------------------------------
// make sure loaded data has every field (also used for imported backups)
// ---------------------------------------------------------------------
function fixData(raw) {
  var result = newEmptyData();
  if (!raw || typeof raw !== 'object') {
    return result;
  }
  if (raw.settings) {
    result.settings.businessName = String(raw.settings.businessName || '');
    result.settings.logo = raw.settings.logo || null;
    result.settings.spikePct = isNumber(raw.settings.spikePct) ? raw.settings.spikePct : 100;
    result.settings.forecast = raw.settings.forecast !== false;
    result.settings.reportColor = raw.settings.reportColor || BRAND_BLUE;
    if (result.settings.reportColor === '#0e7490') { result.settings.reportColor = BRAND_BLUE; }   // the old teal default
    result.settings.fontName = raw.settings.fontName || 'comfortaa';
    result.settings.fontSize = isNumber(raw.settings.fontSize) ? raw.settings.fontSize : 16;
    result.settings.textColor = /^#[0-9a-f]{6}$/i.test(raw.settings.textColor || '') ? raw.settings.textColor : '';
  }
  if (raw.meta) {
    result.meta = raw.meta;
  }
  if (raw.sessions && raw.sessions.length) {
    for (var i = 0; i < raw.sessions.length; i++) {
      result.sessions.push(fixSession(raw.sessions[i]));
    }
  }
  return result;
}

function numberOrNull(value) {
  if (typeof value === 'number' && !isNaN(value) && isFinite(value)) {
    return value;
  }
  return null;
}

function fixSession(s) {
  var rate = numberOrNull(s.rate);
  if (rate === null || rate < 0) {
    rate = DEFAULT_RATE;
  }
  var session = {
    id: s.id || makeId('s'),
    name: String(s.name || 'Untitled reading'),
    date: /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') ? s.date : todayString(),
    createdAt: s.createdAt || new Date().toISOString(),
    rate: rate,
    origin: s.origin || 'blank',
    sourceName: s.sourceName || '',
    note: String(s.note || ''),
    records: []
  };
  if (s.records) {
    for (var i = 0; i < s.records.length; i++) {
      session.records.push(fixRecord(s.records[i]));
    }
  }
  return session;
}

function fixRecord(r) {
  var record = {
    id: r.id || makeId('r'),
    cid: r.cid || makeId('c'),
    name: String(r.name === undefined || r.name === null ? '' : r.name),
    prev: numberOrNull(r.prev),
    curr: numberOrNull(r.curr),
    outstanding: numberOrNull(r.outstanding) || 0,
    estUnits: numberOrNull(r.estUnits),
    estAmount: numberOrNull(r.estAmount),
    note: String(r.note || '')
  };
  if (numberOrNull(r.rate) !== null) {
    record.rate = r.rate;          // an original rate kept from the old app
  }
  if (r.legacy) {
    record.legacy = r.legacy;
  }
  return record;
}

// ---------------------------------------------------------------------
// bring over records saved by the OLD version of MRB99 (key "data")
// ---------------------------------------------------------------------
function migrateOldRecords() {
  if (data.meta.legacyMigrated) {
    return;
  }
  var text = localStorage.getItem(OLD_KEY);
  var oldList = null;
  if (text) {
    try { oldList = JSON.parse(text); } catch (error) { oldList = null; }
  }
  if (oldList && oldList.length) {
    if (!localStorage.getItem(OLD_BACKUP_KEY)) {
      localStorage.setItem(OLD_BACKUP_KEY, text);   // safety copy, never changed
    }
    var session = convertOldRecords(oldList, 'Imported records');
    data.sessions.push(session);
    data.meta.legacyCount = oldList.length;
  }
  data.meta.legacyMigrated = true;
  // The original "data" key is left exactly as it was.
}

// old records look like { name, oldunit, newunit, diff, costh, outstanding ... }
function convertOldRecords(oldList, sessionName) {
  // work out the rate used before: bill / units. The most common one wins.
  var rates = [];
  var best = DEFAULT_RATE;
  var bestCount = 0;
  var counts = {};
  for (var i = 0; i < oldList.length; i++) {
    var units = Number(oldList[i].diff);
    var cost = Number(oldList[i].costh);
    var rate = DEFAULT_RATE;
    if (units > 0 && !isNaN(cost)) {
      rate = Math.round((cost / units) * 1000000) / 1000000;
    }
    rates.push(rate);
    counts[rate] = (counts[rate] || 0) + 1;
    if (counts[rate] > bestCount) {
      bestCount = counts[rate];
      best = rate;
    }
  }
  var session = fixSession({
    name: sessionName, rate: best, origin: 'legacy',
    note: 'Created from the records saved by the previous version of MRB99.', records: []
  });
  for (var j = 0; j < oldList.length; j++) {
    var old = oldList[j];
    var record = fixRecord({
      name: old.name,
      prev: Number(old.oldunit),
      curr: Number(old.newunit),
      outstanding: Number(old.outstanding) || 0,
      legacy: { cost: old.cost, payable: old.payable, balance: old.balance, remark: old.remark }
    });
    if (rates[j] !== best) {
      record.rate = rates[j];      // keep that customer's original rate
    }
    session.records.push(record);
  }
  return session;
}

// ---------------------------------------------------------------------
// readings (sessions)
// ---------------------------------------------------------------------
function findSession(id) {
  for (var i = 0; i < data.sessions.length; i++) {
    if (data.sessions[i].id === id) {
      return data.sessions[i];
    }
  }
  return null;
}

function findRecord(session, recordId) {
  for (var i = 0; i < session.records.length; i++) {
    if (session.records[i].id === recordId) {
      return session.records[i];
    }
  }
  return null;
}

// no two readings should have the same name
function makeNameUnique(name, ignoreId) {
  var base = String(name).replace(/^\s+|\s+$/g, '');
  if (base === '') {
    base = 'Untitled reading';
  }
  var candidate = base;
  var number = 2;
  while (nameIsTaken(candidate, ignoreId)) {
    candidate = base + ' (' + number + ')';
    number++;
  }
  return candidate;
}

function nameIsTaken(name, ignoreId) {
  for (var i = 0; i < data.sessions.length; i++) {
    var s = data.sessions[i];
    if (s.id !== ignoreId && cleanName(s.name) === cleanName(name)) {
      return true;
    }
  }
  return false;
}

// mode is 'blank' (start over) or 'copy' (start from an existing reading)
function createSession(name, date, mode, sourceId, carryOutstanding) {
  var session = fixSession({
    name: makeNameUnique(name), date: date || todayString(),
    rate: DEFAULT_RATE,                       // ALWAYS starts at 250
    origin: mode === 'copy' ? 'copy' : 'blank', records: []
  });
  if (mode === 'copy') {
    var source = findSession(sourceId);
    if (!source) {
      return null;
    }
    session.sourceName = source.name;
    for (var i = 0; i < source.records.length; i++) {
      session.records.push(copyRecordForward(source.records[i], source, carryOutstanding));
    }
  }
  data.sessions.push(session);
  saveData();
  return session;
}

// January current reading becomes February previous reading.
// The original record is only read, never changed.
function copyRecordForward(old, sourceSession, carryOutstanding) {
  var newPrev = null;
  var note = '';
  if (old.curr !== null) {
    newPrev = old.curr;
  } else {
    newPrev = old.prev;
    note = 'The earlier reading had no current value, so the previous reading was kept unchanged.';
  }
  var owed = 0;
  if (carryOutstanding) {
    var calc = calculateRecord(old, sourceSession);
    if (calc.balance !== null) {
      owed = calc.balance;
    }
  }
  return fixRecord({ cid: old.cid, name: old.name, prev: newPrev, curr: null, outstanding: owed, note: note });
}

function duplicateSession(id) {
  var original = findSession(id);
  if (!original) { return null; }
  var copy = fixSession(JSON.parse(JSON.stringify(original)));
  copy.id = makeId('s');
  copy.name = makeNameUnique(original.name + ' (copy)');
  copy.createdAt = new Date().toISOString();
  copy.origin = 'duplicate';
  copy.sourceName = original.name;
  for (var i = 0; i < copy.records.length; i++) {
    copy.records[i].id = makeId('r');    // new record ids, same customer ids
  }
  data.sessions.push(copy);
  saveData();
  return copy;
}

function renameSession(id, newName) {
  var session = findSession(id);
  if (session) {
    session.name = makeNameUnique(newName, id);
    saveData();
  }
}

function deleteSession(id) {
  var keep = [];
  for (var i = 0; i < data.sessions.length; i++) {
    if (data.sessions[i].id !== id) { keep.push(data.sessions[i]); }
  }
  data.sessions = keep;
  saveData();
}

// changes the rate of ONE reading. Other readings are never touched.
function setSessionRate(id, rate, alsoOldRates) {
  var session = findSession(id);
  if (!session) { return; }
  session.rate = rate;
  if (alsoOldRates) {
    for (var i = 0; i < session.records.length; i++) {
      delete session.records[i].rate;
    }
  }
  saveData();
}

// ---------------------------------------------------------------------
// customers inside a reading
// ---------------------------------------------------------------------
function addRecord(sessionId, fields) {
  var session = findSession(sessionId);
  if (!session) { return null; }
  var record = fixRecord({
    cid: fields.cid, name: fields.name, prev: fields.prev, curr: fields.curr, outstanding: fields.outstanding
  });
  session.records.push(record);
  saveData();
  return record;
}

// patch is an object such as { curr: 1200 }
function updateRecord(sessionId, recordId, patch) {
  var session = findSession(sessionId);
  if (!session) { return null; }
  var record = findRecord(session, recordId);
  if (!record) { return null; }
  for (var key in patch) {
    record[key] = patch[key];
  }
  saveData();
  return record;
}

function deleteRecord(sessionId, recordId) {
  var session = findSession(sessionId);
  var keep = [];
  for (var i = 0; i < session.records.length; i++) {
    if (session.records[i].id !== recordId) { keep.push(session.records[i]); }
  }
  session.records = keep;
  saveData();
}

function clearRecords(sessionId) {
  findSession(sessionId).records = [];
  saveData();
}

// ---------------------------------------------------------------------
// estimates (the original reading is never changed)
// ---------------------------------------------------------------------
function estimateAllToWholeUnits(sessionId) {
  var session = findSession(sessionId);
  var count = 0;
  for (var i = 0; i < session.records.length; i++) {
    var record = session.records[i];
    var calc = calculateRecord(record, session);
    if (calc.complete && record.estUnits === null && Math.round(calc.units) !== calc.units) {
      record.estUnits = Math.round(calc.units);
      count++;
    }
  }
  saveData();
  return count;
}

function removeAllEstimates(sessionId) {
  var session = findSession(sessionId);
  var count = 0;
  for (var i = 0; i < session.records.length; i++) {
    var record = session.records[i];
    if (record.estUnits !== null || record.estAmount !== null) {
      record.estUnits = null;
      record.estAmount = null;
      count++;
    }
  }
  saveData();
  return count;
}

// customers in OTHER readings with exactly the same name (used to offer linking)
function findCustomersByName(name, skipSessionId) {
  var found = [];
  var seen = {};
  for (var i = 0; i < data.sessions.length; i++) {
    var session = data.sessions[i];
    if (session.id === skipSessionId) { continue; }
    for (var j = 0; j < session.records.length; j++) {
      var r = session.records[j];
      if (cleanName(r.name) === cleanName(name) && !seen[r.cid]) {
        seen[r.cid] = true;
        found.push({ cid: r.cid, name: r.name, sessionName: session.name, curr: r.curr, date: session.date });
      }
    }
  }
  return found;
}

// ---------------------------------------------------------------------
// backup, restore, undo
// ---------------------------------------------------------------------
function makeBackupObject() {
  return { app: 'MRB99', kind: 'backup', version: 2, exportedAt: new Date().toISOString(), data: data };
}

// Looks at a loaded backup file and says if it is safe to import.
// returns { ok, errors[], warnings[], data, sessions, records }
function checkBackup(obj) {
  var result = { ok: false, errors: [], warnings: [], data: null, sessions: 0, records: 0, exportedAt: null };

  // an array means records from the old MRB99
  if (obj && obj.length !== undefined && typeof obj !== 'string') {
    var good = true;
    for (var a = 0; a < obj.length; a++) {
      if (!obj[a] || typeof obj[a].name !== 'string') { good = false; }
    }
    if (!good || obj.length === 0) {
      result.errors.push('The list of old records is empty or not valid.');
      return result;
    }
    var temp = newEmptyData();
    temp.sessions.push(convertOldRecords(obj, 'Imported legacy records'));
    result.data = temp;
    result.warnings.push('Old MRB99 records were found. They will be imported as one reading.');
    return finishCheck(result);
  }

  if (!obj || typeof obj !== 'object') {
    result.errors.push('This file is not a MRB99 backup.');
    return result;
  }
  if (obj.app && obj.app !== 'MRB99') {
    result.errors.push('This backup belongs to a different application.');
  }
  var source = obj.data ? obj.data : obj;
  if (!source.sessions || source.sessions.length === undefined) {
    result.errors.push('No readings were found in the file.');
    return result;
  }
  var seenIds = {};
  for (var i = 0; i < source.sessions.length; i++) {
    checkBackupSession(source.sessions[i], i, seenIds, result);
  }
  if (result.errors.length > 0) {
    return result;
  }
  result.exportedAt = obj.exportedAt || null;
  result.data = fixData(source);
  return finishCheck(result);
}

function checkBackupSession(s, index, seenIds, result) {
  var label = 'Reading ' + (index + 1) + (s && s.name ? ' "' + s.name + '"' : '');
  if (!s || typeof s !== 'object') {
    result.errors.push(label + ' is not valid.');
    return;
  }
  if (!s.id) { result.errors.push(label + ' has no id.'); }
  else if (seenIds[s.id]) { result.errors.push(label + ' has a repeated id.'); }
  else { seenIds[s.id] = true; }
  if (typeof s.name !== 'string' || s.name === '') { result.errors.push(label + ' has no name.'); }
  if (!isNumber(s.rate) || s.rate < 0) { result.errors.push(label + ' has an invalid rate.'); }
  if (!s.records || s.records.length === undefined) {
    result.errors.push(label + ' has no customer list.');
    return;
  }
  for (var j = 0; j < s.records.length; j++) {
    var r = s.records[j];
    var where = label + ', customer ' + (j + 1);
    if (!r || typeof r.name !== 'string') { result.errors.push(where + ' has no name.'); continue; }
    var fields = [r.prev, r.curr, r.estUnits, r.estAmount, r.outstanding];
    for (var k = 0; k < fields.length; k++) {
      if (fields[k] !== null && fields[k] !== undefined && !isNumber(fields[k])) {
        result.errors.push(where + ' has a value that is not a number.');
        break;
      }
    }
    if ((isNumber(r.prev) && r.prev < 0) || (isNumber(r.curr) && r.curr < 0)) {
      result.errors.push(where + ' has a negative reading.');
    }
  }
}

function finishCheck(result) {
  result.sessions = result.data.sessions.length;
  var total = 0;
  for (var i = 0; i < result.data.sessions.length; i++) {
    total += result.data.sessions[i].records.length;
  }
  result.records = total;
  result.ok = true;
  return result;
}

function saveSnapshot() {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ at: new Date().toISOString(), data: data }));
  } catch (error) {
    // not enough space for a snapshot - carry on
  }
}

function getSnapshotInfo() {
  var text = localStorage.getItem(SNAPSHOT_KEY);
  if (!text) { return null; }
  try {
    var snap = JSON.parse(text);
    return { at: snap.at, sessions: snap.data.sessions.length };
  } catch (error) {
    return null;
  }
}

function restoreSnapshot() {
  var text = localStorage.getItem(SNAPSHOT_KEY);
  if (!text) { return false; }
  try {
    data = fixData(JSON.parse(text).data);
    saveData();
    return true;
  } catch (error) {
    return false;
  }
}

// mode is 'replace' or 'merge'
function importBackup(checked, mode) {
  saveSnapshot();
  if (mode === 'replace') {
    data = checked.data;
    data.meta.legacyMigrated = true;
    saveData();
    return { added: data.sessions.length, skipped: 0 };
  }
  var added = 0;
  var skipped = 0;
  for (var i = 0; i < checked.data.sessions.length; i++) {
    var incoming = checked.data.sessions[i];
    if (findSession(incoming.id)) {
      skipped++;
    } else {
      data.sessions.push(incoming);
      added++;
    }
  }
  saveData();
  return { added: added, skipped: skipped };
}

function deleteEverything() {
  saveSnapshot();
  data = newEmptyData();
  data.meta.legacyMigrated = true;
  saveData();
}
