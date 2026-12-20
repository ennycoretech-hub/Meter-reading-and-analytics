// =====================================================================
// pages-common.js  -  small pieces of HTML used by many pages
// Every page function returns a string of HTML. main.js puts it on screen.
// =====================================================================

// remembers choices made on the pages (search text, chosen chart type ...)
var ui = {
  sessionSearch: '', sessionSort: 'date-desc',
  genFrom: '', genTo: '', genMetric: 'units', genType: 'bar', genTrend: 'avgUnits',
  sdCustType: 'bar', sdCustMetric: 'units', sdCustIds: null, sdDistType: 'bar', sdBillType: 'bar',
  custSearch: '', custFrom: '', custTo: '', custMetric: 'units', custType: 'bar',
  cmpIds: [], cmpIds2: null, cmpFrom: '', cmpTo: '', cmpMetric: 'units', cmpType: 'bar', cmpCids: null, cmpTotalsMetric: 'units', cmpTotalsType: 'bar',
  newMode: 'blank', newSource: '', newCarry: false
};

var afterRenderTasks = [];     // functions to run once the page is on screen

// change one remembered choice and redraw the page
function setUi(key, value) {
  ui[key] = value;
  renderPage();
}

// ---------- building blocks ----------
function pageHeader(title, subtitle, actionsHtml) {
  var html = '<header class="page-head"><div><h1>' + esc(title) + '</h1>';
  if (subtitle) { html += '<p class="muted">' + esc(subtitle) + '</p>'; }
  html += '</div><div class="head-actions">' + (actionsHtml || '') + '</div></header>';
  return html;
}

function kpiCard(label, value, sub, tone) {
  var html = '<div class="kpi' + (tone ? ' ' + tone : '') + '">';
  html += '<div class="kpi-l">' + esc(label) + '</div>';
  html += '<div class="kpi-v">' + esc(value) + '</div>';
  if (sub) { html += '<div class="kpi-s">' + esc(sub) + '</div>'; }
  html += '</div>';
  return html;
}

function badge(text, tone) {
  return '<span class="badge ' + (tone || '') + '">' + esc(text) + '</span>';
}

function emptyBox(title, message, buttonHtml) {
  return '<div class="empty"><h3>' + esc(title) + '</h3><p>' + esc(message) + '</p>' + (buttonHtml || '') + '</div>';
}

// <select>. options = [[value, label], ...]. onchangeCode is JavaScript text.
function selectHtml(options, selectedValue, onchangeCode, label) {
  var html = '<select aria-label="' + esc(label || 'Choose') + '" onchange="' + onchangeCode + '">';
  for (var i = 0; i < options.length; i++) {
    var selected = (String(options[i][0]) === String(selectedValue)) ? ' selected' : '';
    html += '<option value="' + esc(options[i][0]) + '"' + selected + '>' + esc(options[i][1]) + '</option>';
  }
  return html + '</select>';
}

// two date boxes. fromKey and toKey are names inside the "ui" object
function dateRangeHtml(fromKey, toKey) {
  var html = '<div class="daterange">';
  html += '<label class="field inline"><span>From</span><input type="date" value="' + esc(ui[fromKey]) + '" onchange="setUi(\'' + fromKey + '\', this.value)"></label>';
  html += '<label class="field inline"><span>To</span><input type="date" value="' + esc(ui[toKey]) + '" onchange="setUi(\'' + toKey + '\', this.value)"></label>';
  if (ui[fromKey] || ui[toKey]) {
    html += '<button class="btn ghost sm" onclick="clearDates(\'' + fromKey + '\', \'' + toKey + '\')">Clear dates</button>';
  }
  return html + '</div>';
}

function clearDates(fromKey, toKey) {
  ui[fromKey] = '';
  ui[toKey] = '';
  renderPage();
}

// green for an increase, red for a decrease: "▲ +12 (+5%)"
function changeHtml(change, percent) {
  if (change === null || change === undefined) { return '<span class="muted">—</span>'; }
  var css = 'muted';
  var arrow = '';
  if (change > 0) { css = 'pos'; arrow = '▲ '; }
  if (change < 0) { css = 'neg'; arrow = '▼ '; }
  var text = arrow + formatSigned(change);
  if (percent !== null && percent !== undefined) { text += ' (' + formatPercent(percent) + ')'; }
  return '<span class="' + css + '">' + esc(text) + '</span>';
}

// small badges that describe a customer record (Pending, Check, Review, Estimated)
function statusBadges(flags, calc) {
  var html = '';
  if (hasPendingFlag(flags)) { html += badge('Pending', 'muted') + ' '; }
  if (hasFlagLevel(flags, 'error')) { html += badge('Check', 'bad') + ' '; }
  if (hasFlagLevel(flags, 'warn')) { html += badge('Review', 'warn') + ' '; }
  if (calc.estimated) { html += badge('Estimated', 'est'); }
  return html;
}

// open a page by changing the address
function goTo(hash) {
  location.hash = hash;
}

// ---------- customer picker window (used by dashboards, compare, reports) ----------
// items = [{cid, name}], selected = list of cids or null (= all).
// applyFunctionName = name of a function that receives the chosen list (or null for all)
var pickerItems = [];
var pickerApply = '';

function openCustomerPicker(items, selected, applyFunctionName) {
  pickerItems = items;
  pickerApply = applyFunctionName;
  var body = '<input type="search" id="pickerSearch" placeholder="Search customers" oninput="filterPicker()" aria-label="Search customers">';
  body += '<div class="row-gap"><button class="btn ghost sm" onclick="setAllPicker(true)">Select all</button>';
  body += '<button class="btn ghost sm" onclick="setAllPicker(false)">Select none</button></div>';
  body += '<div class="picker-list" id="pickerList">';
  for (var i = 0; i < items.length; i++) {
    var checked = (selected === null || selected.indexOf(items[i].cid) !== -1) ? ' checked' : '';
    body += '<label class="check" data-name="' + esc(cleanName(items[i].name)) + '">';
    body += '<input type="checkbox" class="pickBox" value="' + esc(items[i].cid) + '"' + checked + '><span>' + esc(items[i].name) + '</span></label>';
  }
  body += '</div>';
  var buttons = '<button class="btn ghost" onclick="closeModal()">Cancel</button>';
  buttons += '<button class="btn primary" onclick="applyPicker()">Apply</button>';
  openModal('Choose customers', body, buttons);
}

function filterPicker() {
  var text = cleanName($('pickerSearch').value);
  var labels = document.querySelectorAll('#pickerList label');
  for (var i = 0; i < labels.length; i++) {
    var name = labels[i].getAttribute('data-name');
    labels[i].style.display = (text === '' || name.indexOf(text) !== -1) ? '' : 'none';
  }
}

function setAllPicker(value) {
  var boxes = document.querySelectorAll('.pickBox');
  for (var i = 0; i < boxes.length; i++) { boxes[i].checked = value; }
}

function applyPicker() {
  var boxes = document.querySelectorAll('.pickBox');
  var chosen = [];
  for (var i = 0; i < boxes.length; i++) {
    if (boxes[i].checked) { chosen.push(boxes[i].value); }
  }
  closeModal();
  if (chosen.length === boxes.length) { chosen = null; }     // everyone chosen = no filter
  window[pickerApply](chosen);
}
