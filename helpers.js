// =====================================================================
// helpers.js  -  small tools used everywhere (numbers, dates, popups)
// =====================================================================

var DEFAULT_RATE = 250;   // every new reading starts at 250 Naira per unit

// ---------- short names for document.getElementById ----------
function $(id) {
  return document.getElementById(id);
}

// ---------- make text safe before putting it inside HTML ----------
function esc(text) {
  if (text === null || text === undefined) {
    return '';
  }
  text = String(text);
  text = text.replace(/&/g, '&amp;');
  text = text.replace(/</g, '&lt;');
  text = text.replace(/>/g, '&gt;');
  text = text.replace(/"/g, '&quot;');
  text = text.replace(/'/g, '&#39;');
  return text;
}

// ---------- unique id, for example makeId('s') gives s_k3j2h1ab ----------
function makeId(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// =====================================================================
// EXACT MATH
// JavaScript says 1150.3 - 1000 = 150.29999999999995.
// These functions give the exact answer (150.3). They never round your data.
// =====================================================================

// how many digits are after the decimal point?
function countDecimals(n) {
  var text = String(n);
  var dot = text.indexOf('.');
  if (dot === -1) {
    return 0;
  }
  return text.length - dot - 1;
}

function addExact(a, b) {
  var places = Math.max(countDecimals(a), countDecimals(b));
  var factor = Math.pow(10, places);
  return (Math.round(a * factor) + Math.round(b * factor)) / factor;
}

function subtractExact(a, b) {
  var places = Math.max(countDecimals(a), countDecimals(b));
  var factor = Math.pow(10, places);
  return (Math.round(a * factor) - Math.round(b * factor)) / factor;
}

function multiplyExact(a, b) {
  var placesA = countDecimals(a);
  var placesB = countDecimals(b);
  var wholeA = Math.round(a * Math.pow(10, placesA));
  var wholeB = Math.round(b * Math.pow(10, placesB));
  return (wholeA * wholeB) / Math.pow(10, placesA + placesB);
}

// add up a list of numbers exactly
function sumList(list) {
  var total = 0;
  for (var i = 0; i < list.length; i++) {
    total = addExact(total, list[i]);
  }
  return total;
}

// =====================================================================
// SHOWING NUMBERS
// =====================================================================

// shows the number exactly (259.7 stays 259.7)
function formatNumber(n) {
  if (n === null || n === undefined || isNaN(n)) {
    return '—';
  }
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

// averages never end neatly, so they are shown with 2 decimals (and labelled that way)
function formatAverage(n) {
  if (n === null || n === undefined || isNaN(n)) {
    return '—';
  }
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function formatNaira(n) {
  if (n === null || n === undefined || isNaN(n)) {
    return '—';
  }
  if (n < 0) {
    return '-₦' + formatNumber(Math.abs(n));
  }
  return '₦' + formatNumber(n);
}

function formatNairaAverage(n) {
  if (n === null || n === undefined || isNaN(n)) {
    return '—';
  }
  return '₦' + formatAverage(n);
}

// +5 or -5 or 0
function formatSigned(n) {
  if (n === null || n === undefined || isNaN(n)) {
    return '—';
  }
  if (n > 0) {
    return '+' + formatNumber(n);
  }
  return formatNumber(n);
}

// percent change from old to new (returns null if it cannot be worked out)
function percentChange(newValue, oldValue) {
  if (oldValue === null || oldValue === undefined || oldValue === 0 || newValue === null) {
    return null;
  }
  return ((newValue - oldValue) / Math.abs(oldValue)) * 100;
}

// "+12.5%" or "-3%"
function formatPercent(p) {
  if (p === null || p === undefined) {
    return '';
  }
  var text = Number(p).toLocaleString('en-US', { maximumFractionDigits: 1 });
  if (p > 0) {
    text = '+' + text;
  }
  return text + '%';
}

// Reads what the user typed in a box.
// returns: null = box is empty,  NaN = not a valid number,  otherwise the number
function readNumber(text) {
  text = String(text === null || text === undefined ? '' : text);
  text = text.replace(/,/g, '').replace(/^\s+|\s+$/g, '');
  if (text === '') {
    return null;
  }
  var okPattern = /^-?(\d+\.?\d*|\.\d+)$/;
  if (!okPattern.test(text)) {
    return NaN;
  }
  return Number(text);
}

// true when the value is a real number (not null, not NaN)
function isNumber(value) {
  return typeof value === 'number' && !isNaN(value);
}

// =====================================================================
// DATES
// =====================================================================

// today as 2026-11-22
function todayString() {
  var d = new Date();
  var month = String(d.getMonth() + 1);
  var day = String(d.getDate());
  if (month.length === 1) { month = '0' + month; }
  if (day.length === 1) { day = '0' + day; }
  return d.getFullYear() + '-' + month + '-' + day;
}

// 2026-11-22 becomes 22 Nov 2026
function formatDate(iso) {
  if (!iso) {
    return '—';
  }
  var parts = String(iso).split('-');
  if (parts.length < 3) {
    return iso;
  }
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var monthName = months[Number(parts[1]) - 1];
  return Number(parts[2]) + ' ' + monthName + ' ' + parts[0];
}

// suggested name for a new reading, for example "November 2026 reading"
function defaultReadingName() {
  var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var d = new Date();
  return months[d.getMonth()] + ' ' + d.getFullYear() + ' reading';
}

// make a name safe for a file name
function safeFileName(text) {
  text = String(text).replace(/[^A-Za-z0-9\-]+/g, '_');
  text = text.replace(/^_+|_+$/g, '');
  if (text === '') {
    text = 'file';
  }
  return text.slice(0, 60);
}

// small, forgiving name compare: "  John  " equals "john"
function cleanName(name) {
  return String(name === null || name === undefined ? '' : name).replace(/\s+/g, ' ').replace(/^ | $/g, '').toLowerCase();
}

// =====================================================================
// POPUPS: toast message and modal window
// =====================================================================

function toast(message, type) {
  // while the guided tour is open, only show errors (other messages would cover its buttons)
  if (type !== 'error' && $('tourBox')) { return; }
  // show one message at a time
  var old = document.querySelectorAll('.toast');
  for (var i = 0; i < old.length; i++) { old[i].parentNode.removeChild(old[i]); }
  var box = document.createElement('div');
  box.className = 'toast';
  if (type === 'error') { box.className += ' is-error'; }
  if (type === 'warn') { box.className += ' is-warn'; }
  box.textContent = message;
  document.body.appendChild(box);
  setTimeout(function () { box.className += ' is-visible'; }, 10);
  setTimeout(function () { if (box.parentNode) { box.parentNode.removeChild(box); } }, type === 'error' ? 4500 : 2600);
}

// Opens a window on top of the page.
// bodyHtml and buttonsHtml are normal HTML. Wide = true makes it bigger.
function openModal(title, bodyHtml, buttonsHtml, wide) {
  closeModal();
  var html = '';
  html += '<div class="modal-back" id="modalBack">';
  html += '  <div class="modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">';
  html += '    <div class="modal-head"><h3>' + esc(title) + '</h3>';
  html += '      <button class="icon-btn" onclick="closeModal()" aria-label="Close">&times;</button></div>';
  html += '    <div class="modal-body">' + bodyHtml + '</div>';
  if (buttonsHtml) {
    html += '  <div class="modal-foot">' + buttonsHtml + '</div>';
  }
  html += '  </div>';
  html += '</div>';
  var holder = document.createElement('div');
  holder.id = 'modalHolder';
  holder.innerHTML = html;
  document.body.appendChild(holder);
}

function closeModal() {
  var holder = $('modalHolder');
  if (holder) {
    holder.parentNode.removeChild(holder);
  }
}

// =====================================================================
// SAVING FILES AND SHARING
// =====================================================================

// saves a Blob as a file download (this never redirects anywhere)
function downloadBlob(blob, filename) {
  var url = URL.createObjectURL(blob);
  var link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

function downloadText(text, filename) {
  downloadBlob(new Blob([text], { type: 'application/json' }), filename);
}

// canvas to PNG blob, then call done(blob)
function canvasToBlob(canvas, done) {
  canvas.toBlob(function (blob) {
    if (blob) {
      done(blob);
    } else {
      toast('The image could not be created.', 'error');
    }
  }, 'image/png');
}

// items = list of { canvas: ..., name: 'file.png' }  -> saves every image
function downloadPngs(items) {
  tourDownloaded = true;           // lets the guided tour know
  var finished = 0;
  for (var i = 0; i < items.length; i++) {
    saveOnePng(items[i]);
  }
  function saveOnePng(item) {
    canvasToBlob(item.canvas, function (blob) {
      downloadBlob(blob, item.name);
      finished++;
      if (finished === items.length) {
        toast(items.length > 1 ? items.length + ' images saved.' : 'Image saved.');
      }
    });
  }
}

// share the images with other apps (WhatsApp...). If the phone cannot share, download instead.
function sharePngs(items, title) {
  tourDownloaded = true;           // lets the guided tour know
  var files = [];
  var finished = 0;
  for (var i = 0; i < items.length; i++) {
    makeFile(items[i]);
  }
  function makeFile(item) {
    canvasToBlob(item.canvas, function (blob) {
      files.push(new File([blob], item.name, { type: 'image/png' }));
      finished++;
      if (finished === items.length) {
        shareFiles(files, title, items);
      }
    });
  }
}

function shareFiles(files, title, items) {
  var canShare = false;
  if (navigator.canShare) {
    canShare = navigator.canShare({ files: files });
  }
  if (canShare) {
    navigator.share({ files: files, title: title }).catch(function () {
      // the user closed the share sheet - nothing to do
    });
  } else {
    downloadPngs(items);
    toast('Sharing is not available here, so the image was downloaded.');
  }
}

// ---------- "please wait" screen while a picture is being made ----------
function showBusy(text) {
  hideBusy();
  var box = document.createElement('div');
  box.id = 'busy';
  box.innerHTML = '<img src="logo.png" alt=""><div>' + esc(text) + '</div>';
  document.body.appendChild(box);
}

function hideBusy() {
  var box = $('busy');
  if (box) { box.parentNode.removeChild(box); }
}
