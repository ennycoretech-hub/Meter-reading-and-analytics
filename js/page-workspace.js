// =====================================================================
// page-workspace.js  -  the screen where you enter customers and readings
// =====================================================================

var openSessionId = '';        // the reading that is open
var workspaceSearch = '';      // text typed in the search box
var nextFocusId = '';          // after saving, put the cursor in this customer's box
var editingRecordId = '';      // customer being edited in the popup
var currentBillPng = null;     // the bill picture shown in the popup

// ---------------------------------------------------------------------
// BUILD THE PAGE
// ---------------------------------------------------------------------
function pageWorkspace(id) {
  var sess = findSession(id);
  if (!sess) {
    return emptyBox('Reading not found', 'It may have been deleted.', '<a class="btn primary" href="#/sessions">Back to readings</a>');
  }
  openSessionId = id;
  var st = getSessionStats(sess);
  var flagsById = getAllFlags(sess);

  var html = '<header class="page-head"><div><h1>' + esc(sess.name) + '</h1>';
  html += '<p class="muted">' + esc(formatDate(sess.date)) + ' · Rate ₦' + esc(formatNumber(sess.rate)) + ' per unit · ' +
    st.customers + ' customer' + (st.customers === 1 ? '' : 's') + '</p></div>';
  html += '<div class="head-actions">';
  html += '<a class="btn ghost" href="#/session/' + id + '/dashboard">Dashboard</a>';
  html += '<button class="btn ghost" onclick="downloadAllBills()">Download PNG</button>';
  html += '<button class="btn ghost" onclick="shareAllBills()">Share</button>';
  html += '<button class="btn ghost" onclick="openMoreMenu()">More…</button>';
  html += '</div></header>';

  html += workspaceSettingsHtml(sess);
  html += addCustomerHtml();

  if (sess.records.length === 0) {
    html += emptyBox('No customers in this reading', 'Add your first customer above. Enter the previous reading now and the current reading whenever it is taken.');
  } else {
    html += '<div class="toolbar"><input type="search" placeholder="Search customers in this reading" value="' + esc(workspaceSearch) +
      '" aria-label="Search customers" oninput="filterWorkspaceRows(this.value)"></div>';
    html += workspaceTableHtml(sess, st, flagsById);
    html += workspaceTotalsHtml(st);
  }

  afterRenderTasks.push(function () {
    filterWorkspaceRows(workspaceSearch);
    if (nextFocusId !== '' && $('cur_' + nextFocusId)) {
      $('cur_' + nextFocusId).focus();
    }
    nextFocusId = '';
  });
  return html;
}

function workspaceSettingsHtml(sess) {
  var html = '<section class="card pad"><div class="form-grid three">';
  html += '<label class="field"><span>Reading date</span><input type="date" value="' + esc(sess.date) + '" onchange="saveSessionDate(this.value)"></label>';
  html += '<div class="field"><span>Rate per unit (₦)</span><div class="inline-btn">';
  html += '<input type="number" step="any" min="0" inputmode="decimal" id="rateBox" value="' + esc(sess.rate) + '" aria-label="Rate per unit" onkeydown="if(event.key===\'Enter\'){applyRateClick();}">';
  html += '<button class="btn ghost" onclick="applyRateClick()">Apply</button></div>';
  if (sess.rate === DEFAULT_RATE) {
    html += '<small class="muted">Default rate. Changing it affects this reading only.</small>';
  } else {
    html += '<small class="muted">Custom rate for this reading (default is ₦' + DEFAULT_RATE + '). Other readings are not affected.</small>';
  }
  html += '</div>';
  if (sess.origin === 'copy') {
    html += '<div class="field"><span>Started from</span><div class="static">' + esc(sess.sourceName || 'an earlier reading') + '</div>';
    html += '<small class="muted">Previous readings were carried forward from it.</small></div>';
  } else {
    html += '<div></div>';
  }
  return html + '</div></section>';
}

function addCustomerHtml() {
  var html = '<section class="card pad"><h3 class="card-title">Add customer</h3>';
  html += '<div class="form-grid add">';
  html += '<label class="field"><span>Customer name</span><input type="text" id="addName" placeholder="e.g. Ada Okonkwo" autocomplete="off" onkeydown="addKeyDown(event)"></label>';
  html += '<label class="field"><span>Previous reading</span><input type="number" step="any" min="0" inputmode="decimal" id="addPrev" placeholder="0" onkeydown="addKeyDown(event)"><small class="muted">Blank = 0</small></label>';
  html += '<label class="field"><span>Current reading</span><input type="number" step="any" min="0" inputmode="decimal" id="addCurr" placeholder="optional" onkeydown="addKeyDown(event)"><small class="muted">Can be added later</small></label>';
  html += '<label class="field"><span>Previous outstanding (₦)</span><input type="number" step="any" min="0" inputmode="decimal" id="addOwed" placeholder="0" onkeydown="addKeyDown(event)"></label>';
  html += '<button class="btn primary add-btn" onclick="addCustomerClick()">Add</button>';
  html += '</div><p class="form-msg" id="addMessage" role="alert"></p></section>';
  return html;
}

function workspaceTableHtml(sess, st, flagsById) {
  var html = '<div class="table-wrap"><table class="rtable"><thead><tr>';
  var heads = ['S/N', 'Customer', 'Previous', 'Current', 'Consumption (units)', 'Bill (₦)', 'Balance (₦)', 'Status', ''];
  for (var h = 0; h < heads.length; h++) { html += '<th>' + heads[h] + '</th>'; }
  html += '</tr></thead><tbody>';
  for (var i = 0; i < st.rows.length; i++) {
    html += workspaceRowHtml(st.rows[i], i, flagsById[st.rows[i].rec.id]);
  }
  return html + '</tbody></table></div>';
}

function workspaceRowHtml(row, index, flags) {
  var rec = row.rec;
  var calc = row.calc;
  var id = rec.id;

  // consumption cell
  var consumption = '—';
  if (calc.complete) {
    consumption = '<strong>' + esc(formatNumber(calc.billedUnits)) + '</strong>';
    if (calc.unitsEstimated) {
      consumption += ' ' + badge('Estimated', 'est') + '<div class="small est-text">calculated ' + esc(formatNumber(calc.units)) + '</div>';
    }
  } else if (calc.invalid) {
    consumption = '<strong>' + esc(formatNumber(calc.units)) + '</strong>';
  }

  // bill cell
  var bill = calc.complete ? esc(formatNaira(calc.bill)) : '—';
  if (calc.estimated) { bill += '<div class="small est-text">calculated ' + esc(formatNaira(calc.originalBill)) + '</div>'; }
  if (calc.ownRate) { bill += '<div class="small muted">rate ₦' + esc(formatNumber(calc.rate)) + ' (original)</div>'; }

  // balance cell
  var balance = calc.complete ? esc(formatNaira(calc.balance)) : '—';
  if (calc.owed) { balance += '<div class="small muted">incl. owed ' + esc(formatNaira(calc.owed)) + '</div>'; }

  // status cell: badges and warning messages
  var status = statusBadges(flags, calc);
  for (var f = 0; f < flags.length; f++) {
    if (flags[f].level === 'error' || flags[f].level === 'warn') {
      status += '<div class="flag-msg ' + flags[f].level + '">' + esc(flags[f].msg) + '</div>';
    }
  }

  var html = '<tr class="' + (calc.estimated ? 'is-est' : '') + '" data-name="' + esc(cleanName(rec.name)) + '">';
  html += '<td data-label="S/N" class="idx">' + (index + 1) + '</td>';
  html += '<td data-label="Customer" class="name"><button class="link" onclick="openEditCustomer(\'' + id + '\', false)">' + esc(rec.name || '(no name)') + '</button></td>';
  html += '<td data-label="Previous" class="num">' + esc(formatNumber(rec.prev)) + '</td>';
  html += '<td data-label="Current" class="num"><input type="number" step="any" min="0" inputmode="decimal" class="cell-input" id="cur_' + id + '"' +
    ' value="' + (rec.curr === null ? '' : esc(rec.curr)) + '" placeholder="enter" aria-label="Current reading for ' + esc(rec.name) + '"' +
    ' onchange="saveCurrentReading(\'' + id + '\', this.value)" onkeydown="currentKeyDown(event, \'' + id + '\')"></td>';
  html += '<td data-label="Consumption" class="num">' + consumption + '</td>';
  html += '<td data-label="Bill" class="num amt">' + bill + '</td>';
  html += '<td data-label="Balance" class="num amt">' + balance + '</td>';
  html += '<td data-label="Status" class="stat">' + status + '</td>';
  html += '<td data-label="" class="acts">';
  html += '<button class="btn ghost sm" onclick="openEditCustomer(\'' + id + '\', true)">Estimate</button>';
  html += '<button class="btn ghost sm" onclick="openBillPreview(\'' + id + '\')">Bill</button>';
  html += '<button class="row-del" aria-label="Delete customer" onclick="deleteCustomerClick(\'' + id + '\')">&times;</button>';
  html += '</td></tr>';
  return html;
}

function workspaceTotalsHtml(st) {
  var estimated = st.estimated > 0;
  var html = '<div class="totals">';
  html += kpiCard('Customers', String(st.customers), st.pending ? st.pending + ' pending' : 'all read');
  html += kpiCard('Billed units', formatNumber(st.totalUnits), estimated ? 'calculated ' + formatNumber(st.totalOrigUnits) : '', estimated ? 'est' : '');
  html += kpiCard('Total bills', formatNaira(st.totalBill), estimated ? 'calculated ' + formatNaira(st.totalOrigBill) : '', estimated ? 'est' : '');
  html += kpiCard('Total owed', formatNaira(st.totalOwed));
  html += kpiCard('Total due', formatNaira(st.totalBalance));
  return html + '</div>';
}

// ---------------------------------------------------------------------
// SEARCH: hide rows that do not match
// ---------------------------------------------------------------------
function filterWorkspaceRows(text) {
  workspaceSearch = text;
  var search = cleanName(text);
  var rows = document.querySelectorAll('.rtable tbody tr');
  for (var i = 0; i < rows.length; i++) {
    var name = rows[i].getAttribute('data-name') || '';
    rows[i].style.display = (search === '' || name.indexOf(search) !== -1) ? '' : 'none';
  }
}

// ---------------------------------------------------------------------
// DATE AND RATE
// ---------------------------------------------------------------------
function saveSessionDate(value) {
  if (value === '') { return; }
  findSession(openSessionId).date = value;
  saveData();
  renderPage();
}

function applyRateClick() {
  var sess = findSession(openSessionId);
  var rate = readNumber($('rateBox').value);
  if (rate === null || isNaN(rate) || rate < 0) {
    toast('Enter a valid rate (0 or more).', 'error');
    $('rateBox').value = sess.rate;
    return;
  }
  if (rate === sess.rate) { return; }

  // customers that keep an original rate from the old app
  var oldRates = 0;
  for (var i = 0; i < sess.records.length; i++) {
    if (sess.records[i].rate !== undefined && sess.records[i].rate !== null) { oldRates++; }
  }
  var applyToAll = false;
  if (oldRates > 0) {
    applyToAll = confirm(oldRates + ' customer(s) keep an original rate from your older data.\n\nOK = apply the new rate to them too.\nCancel = keep their original rates.');
  }
  setSessionRate(openSessionId, rate, applyToAll);
  toast('Rate for this reading is now ₦' + formatNumber(rate) + '.');
  renderPage();
}

// ---------------------------------------------------------------------
// ADD A CUSTOMER
// ---------------------------------------------------------------------
function addKeyDown(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    addCustomerClick();
  }
}

function showAddMessage(text) {
  $('addMessage').textContent = text;
}

function addCustomerClick() {
  showAddMessage('');
  var sess = findSession(openSessionId);
  var name = $('addName').value.replace(/^\s+|\s+$/g, '');
  var prev = readNumber($('addPrev').value);
  var curr = readNumber($('addCurr').value);
  var owed = readNumber($('addOwed').value);

  if (name === '') { showAddMessage('Enter the customer name.'); $('addName').focus(); return; }
  if ((prev !== null && isNaN(prev)) || (curr !== null && isNaN(curr)) || (owed !== null && isNaN(owed))) {
    showAddMessage('Readings and amounts must be valid numbers.');
    return;
  }
  if ((prev !== null && prev < 0) || (curr !== null && curr < 0)) { showAddMessage('Readings cannot be negative.'); return; }
  if (owed !== null && owed < 0) { showAddMessage('The outstanding amount cannot be negative.'); return; }

  // the same name twice in this reading?
  for (var i = 0; i < sess.records.length; i++) {
    if (cleanName(sess.records[i].name) === cleanName(name)) {
      if (!confirm('A customer called "' + name + '" is already in this reading.\n\nOK = add another, separate customer with the same name.\nCancel = go back.')) {
        return;
      }
      break;
    }
  }

  // the same name in an older reading? offer to link them
  var cid = null;
  var matches = findCustomersByName(name, openSessionId);
  var usable = [];
  for (var m = 0; m < matches.length; m++) {
    var alreadyHere = false;
    for (var r = 0; r < sess.records.length; r++) {
      if (sess.records[r].cid === matches[m].cid) { alreadyHere = true; }
    }
    if (!alreadyHere) { usable.push(matches[m]); }
  }
  if (usable.length > 0) {
    usable.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var found = usable[0];
    var question = '"' + found.name + '" already exists in "' + found.sessionName + '"' +
      (found.curr !== null ? ' (last current reading ' + formatNumber(found.curr) + ')' : '') + '.\n\n' +
      'OK = link to that customer, so history and analytics connect' +
      ((prev === null && found.curr !== null) ? ' (previous reading starts at ' + formatNumber(found.curr) + ')' : '') + '.\n' +
      'Cancel = treat as a different, new customer.';
    if (confirm(question)) {
      cid = found.cid;
      if (prev === null && found.curr !== null) { prev = found.curr; }
    }
  }

  addRecord(openSessionId, { cid: cid, name: name, prev: prev === null ? 0 : prev, curr: curr, outstanding: owed || 0 });
  renderPage();
  $('addName').focus();
}

// ---------------------------------------------------------------------
// TYPE A CURRENT READING IN THE TABLE
// ---------------------------------------------------------------------
function saveCurrentReading(recordId, text) {
  var sess = findSession(openSessionId);
  var rec = findRecord(sess, recordId);
  var value = readNumber(text);
  if (value !== null && isNaN(value)) {
    toast('Enter a valid number.', 'error');
    renderPage();
    return;
  }
  if (value !== null && value < 0) {
    toast('Readings cannot be negative.', 'error');
    renderPage();
    return;
  }
  if (value === rec.curr) { return; }
  updateRecord(openSessionId, recordId, { curr: value });
  renderPage();
}

// Enter moves to the next customer
function currentKeyDown(event, recordId) {
  if (event.key !== 'Enter') { return; }
  event.preventDefault();
  var sess = findSession(openSessionId);
  nextFocusId = '';
  for (var i = 0; i < sess.records.length; i++) {
    if (sess.records[i].id === recordId && i + 1 < sess.records.length) {
      nextFocusId = sess.records[i + 1].id;
    }
  }
  event.target.blur();               // saves the value (the "change" event runs)
  if (nextFocusId !== '' && $('cur_' + nextFocusId)) {
    $('cur_' + nextFocusId).focus(); // nothing changed, so just move
    nextFocusId = '';
  }
}

function deleteCustomerClick(recordId) {
  var sess = findSession(openSessionId);
  var rec = findRecord(sess, recordId);
  if (!confirm('Delete "' + rec.name + '" from this reading? This cannot be undone.')) { return; }
  deleteRecord(openSessionId, recordId);
  renderPage();
}

// ---------------------------------------------------------------------
// EDIT A CUSTOMER (and estimate) - popup window
// ---------------------------------------------------------------------
function numberBoxHtml(id, value, placeholder) {
  var text = '';
  if (value !== null && value !== undefined) {
    text = String(value);
  }
  if (id === 'editOwed' && value === 0) {
    text = '';                       // show an empty box instead of 0
  }
  return '<input type="number" step="any" min="0" inputmode="decimal" id="' + id + '" value="' + esc(text) +
    '" placeholder="' + placeholder + '" oninput="updateEditPreview()">';
}

function openEditCustomer(recordId, focusEstimate) {
  var sess = findSession(openSessionId);
  var rec = findRecord(sess, recordId);
  editingRecordId = recordId;

  var body = '<div class="form-grid two">';
  body += '<label class="field"><span>Customer name</span><input type="text" id="editName" value="' + esc(rec.name) + '"></label>';
  body += '<label class="field"><span>Note</span><input type="text" id="editNote" value="' + esc(rec.note) + '" placeholder="Optional note"></label>';
  body += '<label class="field"><span>Previous reading</span>' + numberBoxHtml('editPrev', rec.prev, '') + '</label>';
  body += '<label class="field"><span>Current reading</span>' + numberBoxHtml('editCurr', rec.curr, '') + '</label>';
  body += '<label class="field"><span>Previous outstanding (₦)</span>' + numberBoxHtml('editOwed', rec.outstanding, '0') + '</label>';
  body += '</div>';

  body += '<fieldset class="est-box"><legend>Manual estimate (optional)</legend>';
  body += '<p class="muted small">Nothing is rounded or estimated automatically. If you estimate, the original calculated value is always kept and shown on every export.</p>';
  body += '<div id="editPreview"></div>';
  body += '<div class="form-grid two">';
  body += '<label class="field"><span>Estimated consumption (units)</span>' + numberBoxHtml('editEstUnits', rec.estUnits, 'none') + '</label>';
  body += '<label class="field"><span>Estimated bill amount (₦)</span>' + numberBoxHtml('editEstAmount', rec.estAmount, 'none') + '<small class="muted">Only if you want to set the bill directly</small></label>';
  body += '</div>';
  body += '<div class="row-gap"><button type="button" class="btn ghost sm" onclick="fillWholeEstimate()">Use nearest whole unit</button>';
  body += '<button type="button" class="btn ghost sm" onclick="clearEstimateFields()">Remove estimate (restore original)</button></div>';
  body += '</fieldset><p class="form-msg" id="editError" role="alert"></p>';

  var buttons = '<button class="btn ghost" onclick="closeModal()">Cancel</button>';
  buttons += '<button class="btn primary" onclick="saveEditCustomer()">Save</button>';
  openModal('Edit customer', body, buttons, true);
  updateEditPreview();
  if (focusEstimate) { $('editEstUnits').focus(); }
}

// a temporary record built from what is typed in the popup
function recordFromEditBoxes(sess, original) {
  var temp = { prev: readNumber($('editPrev').value), curr: readNumber($('editCurr').value),
    estUnits: readNumber($('editEstUnits').value), estAmount: readNumber($('editEstAmount').value),
    outstanding: 0, rate: original.rate };
  var keys = ['prev', 'curr', 'estUnits', 'estAmount'];
  for (var i = 0; i < keys.length; i++) {
    if (temp[keys[i]] !== null && isNaN(temp[keys[i]])) { temp[keys[i]] = null; }
  }
  return temp;
}

function updateEditPreview() {
  var sess = findSession(openSessionId);
  var original = findRecord(sess, editingRecordId);
  var calc = calculateRecord(recordFromEditBoxes(sess, original), sess);
  var html = '';
  if (calc.invalid) {
    html += '<p class="note bad">Current is below previous. This record will be flagged and left out of the statistics.</p>';
  }
  if (calc.complete) {
    html += '<div class="est-grid">';
    html += '<div><span class="muted small">Calculated consumption (original)</span><strong>' + esc(formatNumber(calc.units)) + ' units</strong></div>';
    html += '<div><span class="muted small">Calculated bill (original)</span><strong>' + esc(formatNaira(calc.originalBill)) + '</strong></div>';
    html += '<div class="' + (calc.unitsEstimated ? 'est-text' : '') + '"><span class="muted small">Billed consumption</span><strong>' +
      esc(formatNumber(calc.billedUnits)) + ' units' + (calc.unitsEstimated ? ' · Estimated' : '') + '</strong></div>';
    html += '<div class="' + (calc.estimated ? 'est-text' : '') + '"><span class="muted small">Bill</span><strong>' +
      esc(formatNaira(calc.bill)) + (calc.estimated ? ' · Estimated' : '') + '</strong></div>';
    html += '</div>';
  } else {
    html += '<p class="muted small">Enter both readings to see the calculated values.</p>';
  }
  $('editPreview').innerHTML = html;
}

function fillWholeEstimate() {
  var sess = findSession(openSessionId);
  var original = findRecord(sess, editingRecordId);
  var calc = calculateRecord(recordFromEditBoxes(sess, original), sess);
  if (!calc.complete) { toast('Enter both readings first.', 'error'); return; }
  $('editEstUnits').value = Math.round(calc.units);
  updateEditPreview();
}

function clearEstimateFields() {
  $('editEstUnits').value = '';
  $('editEstAmount').value = '';
  updateEditPreview();
}

function saveEditCustomer() {
  var sess = findSession(openSessionId);
  var name = $('editName').value.replace(/^\s+|\s+$/g, '');
  var prev = readNumber($('editPrev').value);
  var curr = readNumber($('editCurr').value);
  var owed = readNumber($('editOwed').value);
  var estUnits = readNumber($('editEstUnits').value);
  var estAmount = readNumber($('editEstAmount').value);
  var error = $('editError');

  if (name === '') { error.textContent = 'Customer name is required.'; return; }
  var all = [prev, curr, owed, estUnits, estAmount];
  for (var i = 0; i < all.length; i++) {
    if (all[i] !== null && isNaN(all[i])) { error.textContent = 'All numbers must be valid.'; return; }
    if (all[i] !== null && all[i] < 0) { error.textContent = 'Values cannot be negative.'; return; }
  }
  if (prev === null) { error.textContent = 'Previous reading is required (use 0 for a new customer).'; return; }
  if (curr !== null && curr < prev) {
    if (!confirm('Current (' + formatNumber(curr) + ') is below previous (' + formatNumber(prev) + ').\n\nSave anyway? It will be flagged and left out of the statistics.')) {
      return;
    }
  }
  // an "estimate" equal to the calculated value is not an estimate
  if (estUnits !== null && curr !== null && estUnits === subtractExact(curr, prev)) {
    estUnits = null;
  }
  updateRecord(openSessionId, editingRecordId, {
    name: name, note: $('editNote').value.replace(/^\s+|\s+$/g, ''), prev: prev, curr: curr,
    outstanding: owed || 0, estUnits: estUnits, estAmount: estAmount
  });
  closeModal();
  renderPage();
}

// ---------------------------------------------------------------------
// ONE CUSTOMER'S BILL PICTURE (popup with download and share)
// ---------------------------------------------------------------------
function openBillPreview(recordId) {
  var sess = findSession(openSessionId);
  var rec = findRecord(sess, recordId);
  var picture = makeCustomerBillPng(sess, rec, 1);
  if (!picture) {
    toast('Enter a valid current reading first (current must not be below previous).', 'error');
    return;
  }
  currentBillPng = { sess: sess, rec: rec };
  var buttons = '<button class="btn ghost" onclick="closeModal()">Close</button>';
  buttons += '<button class="btn ghost" onclick="shareCustomerBill()">Share</button>';
  buttons += '<button class="btn primary" onclick="downloadCustomerBill()">Download PNG</button>';
  openModal('Bill - ' + rec.name, '<div class="preview-wrap" id="billPreview"></div>', buttons, true);
  picture.canvas.className = 'preview-canvas';
  $('billPreview').appendChild(picture.canvas);
}

function downloadCustomerBill() {
  var picture = makeCustomerBillPng(currentBillPng.sess, currentBillPng.rec, 2);
  if (picture) { downloadPngs([picture]); }
}

function shareCustomerBill() {
  var picture = makeCustomerBillPng(currentBillPng.sess, currentBillPng.rec, 2);
  if (picture) { sharePngs([picture], currentBillPng.rec.name + ' bill'); }
}

// ---------------------------------------------------------------------
// BILL TABLE FOR THE WHOLE READING
// ---------------------------------------------------------------------
function downloadAllBills() {
  var pictures = makeBillTablePngs(findSession(openSessionId), 2);
  if (pictures.length === 0) { toast('There are no customers to export yet.', 'error'); return; }
  if (pictures[0].scale < 1.2) { toast('Large reading: the picture was made less sharp to fit your phone.', 'warn'); }
  downloadPngs(pictures);
}

function shareAllBills() {
  var sess = findSession(openSessionId);
  var pictures = makeBillTablePngs(sess, 2);
  if (pictures.length === 0) { toast('There are no customers to export yet.', 'error'); return; }
  sharePngs(pictures, sess.name);
}

// ---------------------------------------------------------------------
// "More..." menu
// ---------------------------------------------------------------------
function openMoreMenu() {
  var body = '<div class="menu-list">';
  body += '<button class="menu-item" onclick="closeModal(); renameSessionClick(openSessionId)">Rename reading</button>';
  body += '<button class="menu-item" onclick="closeModal(); estimateAllClick()">Estimate all to nearest whole unit…</button>';
  body += '<button class="menu-item" onclick="closeModal(); removeEstimatesClick()">Remove all estimates (restore originals)…</button>';
  body += '<button class="menu-item" onclick="closeModal(); duplicateThenOpen()">Duplicate reading</button>';
  body += '<button class="menu-item danger" onclick="closeModal(); clearRecordsClick()">Clear all customer records…</button>';
  body += '<button class="menu-item danger" onclick="closeModal(); deleteSessionClick(openSessionId)">Delete this reading…</button>';
  body += '</div>';
  openModal('Reading actions', body, '<button class="btn ghost" onclick="closeModal()">Close</button>');
}

function duplicateThenOpen() {
  var copy = duplicateSession(openSessionId);
  toast('Duplicated.');
  goTo('/session/' + copy.id);
}

function estimateAllClick() {
  var sess = findSession(openSessionId);
  var count = 0;
  for (var i = 0; i < sess.records.length; i++) {
    var calc = calculateRecord(sess.records[i], sess);
    if (calc.complete && sess.records[i].estUnits === null && Math.round(calc.units) !== calc.units) { count++; }
  }
  if (count === 0) { toast('No customer has a fractional consumption to estimate.'); return; }
  if (!confirm(count + ' customer(s) with fractional consumption will be ESTIMATED to the nearest whole unit.\n\n' +
    'Original calculated values are kept and shown beside every estimate. You can remove any estimate later.')) { return; }
  estimateAllToWholeUnits(openSessionId);
  toast(count + ' record(s) estimated.');
  renderPage();
}

function removeEstimatesClick() {
  var sess = findSession(openSessionId);
  var count = 0;
  for (var i = 0; i < sess.records.length; i++) {
    if (sess.records[i].estUnits !== null || sess.records[i].estAmount !== null) { count++; }
  }
  if (count === 0) { toast('There are no estimates in this reading.'); return; }
  if (!confirm('Remove the estimates on ' + count + ' record(s) and restore the original calculated values?')) { return; }
  removeAllEstimates(openSessionId);
  toast('Original values restored.');
  renderPage();
}

function clearRecordsClick() {
  var sess = findSession(openSessionId);
  if (sess.records.length === 0) { toast('There are no records to clear.'); return; }
  if (!confirm('Remove all ' + sess.records.length + ' customer record(s) from "' + sess.name + '"?\n\n' +
    'The reading, its date and rate stay. A safety copy is kept so you can undo it in Data Management.')) { return; }
  saveSnapshot();
  clearRecords(openSessionId);
  toast('Records cleared.');
  renderPage();
}
