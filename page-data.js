// =====================================================================
// page-data.js  -  Data Management (backup/restore) and Settings
// =====================================================================

var checkedBackup = null;      // the backup file that was just checked

function pageData() {
  var html = pageHeader('Data Management', 'Your data is saved only on this device. Back it up regularly.');
  var records = 0;
  for (var i = 0; i < data.sessions.length; i++) { records += data.sessions[i].records.length; }
  var size = Math.round(JSON.stringify(data).length * 2 / 102.4) / 10;

  html += '<div class="kpi-grid">';
  html += kpiCard('Reading sessions', String(data.sessions.length));
  html += kpiCard('Customer records', String(records));
  html += kpiCard('Storage used', size + ' KB', 'about 5,000 KB available');
  html += kpiCard('Last saved', data.savedAt ? new Date(data.savedAt).toLocaleString() : '—');
  html += '</div>';

  html += '<section class="card pad"><h3 class="card-title">Backup</h3>';
  html += '<p class="muted">Download everything (readings, estimates, rates and settings) as one file. Keep a copy somewhere safe, such as your email or Google Drive.</p>';
  html += '<button class="btn primary" onclick="downloadBackupClick()">Download backup (.json)</button></section>';

  html += '<section class="card pad"><h3 class="card-title">Restore / import</h3>';
  html += '<p class="muted">Choose a MRB99 backup file. It is checked first and nothing changes until you decide. A safety copy is taken before importing.</p>';
  html += '<input type="file" id="backupFile" accept=".json,application/json" onchange="backupFileChosen()" aria-label="Choose backup file"></section>';

  var snapshot = getSnapshotInfo();
  html += '<section class="card pad"><h3 class="card-title">Undo last import or deletion</h3>';
  if (snapshot) {
    html += '<p class="muted">A safety copy from ' + esc(new Date(snapshot.at).toLocaleString()) + ' (' + snapshot.sessions + ' reading(s)) is available. It is replaced each time you confirm a new import, clear or delete.</p>';
    html += '<button class="btn ghost" onclick="restoreSnapshotClick()">Restore this safety copy</button>';
  } else {
    html += '<p class="muted">No safety copy yet. One is made automatically before imports and deletions.</p>';
  }
  html += '</section>';

  if (localStorage.getItem(OLD_BACKUP_KEY)) {
    html += '<section class="card pad"><h3 class="card-title">Records from the previous version</h3>';
    html += '<p class="muted">Your earlier records were moved into a reading called "Imported records". An untouched copy of the original data is kept on this device.</p>';
    html += '<button class="btn ghost" onclick="downloadOldRecordsClick()">Download original old records</button></section>';
  }

  html += '<section class="card pad danger-zone"><h3 class="card-title">Delete all data</h3>';
  html += '<p class="muted">Removes every reading and customer from this device. Download a backup first. A safety copy is kept for undo.</p>';
  html += '<button class="btn danger" onclick="deleteAllClick()">Delete all data…</button></section>';
  return html;
}

function downloadBackupClick() {
  downloadText(JSON.stringify(makeBackupObject(), null, 1), 'mrb99-backup-' + todayString() + '.json');
  toast('Backup downloaded.');
}

function downloadOldRecordsClick() {
  downloadText(localStorage.getItem(OLD_BACKUP_KEY), 'mrb99-old-records-' + todayString() + '.json');
}

function backupFileChosen() {
  var file = $('backupFile').files[0];
  if (!file) { return; }
  var reader = new FileReader();
  reader.onload = function () {
    var parsed = null;
    try { parsed = JSON.parse(reader.result); } catch (error) {
      openModal('Import failed', '<p>This file is not valid JSON, so it cannot be a MRB99 backup. Nothing was changed.</p>',
        '<button class="btn primary" onclick="closeModal()">OK</button>');
      $('backupFile').value = '';
      return;
    }
    var result = checkBackup(parsed);
    if (!result.ok) {
      var list = '';
      for (var i = 0; i < result.errors.length && i < 12; i++) { list += '<li class="error">' + esc(result.errors[i]) + '</li>'; }
      openModal('Import blocked', '<p>The file has problems, so nothing was imported:</p><ul class="flag-list">' + list + '</ul>',
        '<button class="btn primary" onclick="closeModal()">OK</button>');
      $('backupFile').value = '';
      return;
    }
    checkedBackup = result;
    var body = '<p>The file contains <strong>' + result.sessions + ' reading(s)</strong> and <strong>' + result.records + ' customer record(s)</strong>';
    if (result.exportedAt) { body += ' (exported ' + esc(new Date(result.exportedAt).toLocaleString()) + ')'; }
    body += '.</p>';
    if (result.warnings.length > 0) {
      body += '<ul class="flag-list">';
      for (var w = 0; w < result.warnings.length; w++) { body += '<li class="warn">' + esc(result.warnings[w]) + '</li>'; }
      body += '</ul>';
    }
    body += '<p class="muted">Merge adds readings that are not here yet (matched by id) and keeps everything you have. Replace swaps all current data for the file\'s data.</p>';
    var buttons = '<button class="btn ghost" onclick="closeModal()">Cancel</button>';
    buttons += '<button class="btn ghost" onclick="importClick(\'merge\')">Merge</button>';
    buttons += '<button class="btn danger-solid" onclick="importClick(\'replace\')">Replace all data</button>';
    openModal('Import backup', body, buttons);
  };
  reader.onerror = function () { toast('The file could not be read.', 'error'); };
  reader.readAsText(file);
}

function importClick(mode) {
  if (mode === 'replace' && !confirm('Replace ALL current data with the backup? A safety copy is taken first so you can undo.')) { return; }
  var result = importBackup(checkedBackup, mode);
  closeModal();
  if (mode === 'replace') { toast('Backup restored.'); }
  else { toast(result.added + ' reading(s) added' + (result.skipped ? ', ' + result.skipped + ' already here' : '') + '.'); }
  renderPage();
}

function restoreSnapshotClick() {
  if (!confirm('Replace your current data with the safety copy?')) { return; }
  if (restoreSnapshot()) { toast('Safety copy restored.'); renderPage(); }
  else { toast('The safety copy could not be restored.', 'error'); }
}

function deleteAllClick() {
  var typed = prompt('This permanently deletes ALL readings and customers from this device.\n\nType DELETE to confirm:');
  if (typed === null) { return; }
  if (typed.replace(/^\s+|\s+$/g, '') !== 'DELETE') { toast('Nothing was deleted. You must type DELETE exactly.', 'error'); return; }
  deleteEverything();
  toast('All data deleted.');
  renderPage();
}

// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
function pageSettings() {
  var s = data.settings;
  var html = pageHeader('Settings', 'Preferences saved on this device.');

  html += '<section class="card pad"><h3 class="card-title">Business</h3><div class="form-grid two">';
  html += '<label class="field"><span>Business name (shown on exports)</span><input type="text" value="' + esc(s.businessName) + '" placeholder="e.g. Okonkwo Power Supply" onchange="saveBusinessName(this.value)"></label>';
  html += '<label class="field"><span>Default report colour</span><input type="color" value="' + esc(s.reportColor) + '" onchange="saveReportColor(this.value)"></label>';
  html += '</div><div class="field"><span>Logo (optional, shown on reports)</span><div class="logo-box">';
  if (s.logo) {
    html += '<img class="logo-img" src="' + s.logo + '" alt="Your logo"><button class="btn ghost sm" onclick="removeLogoClick()">Remove logo</button>';
  } else {
    html += '<p class="muted">No logo set.</p>';
  }
  html += '</div><input type="file" accept="image/*" onchange="logoChosen(this)" aria-label="Upload logo"></div></section>';

  html += appearanceCardHtml();

  html += '<section class="card pad"><h3 class="card-title">Billing</h3>';
  html += '<p>Default rate for every new reading: <strong>₦' + DEFAULT_RATE + ' per unit</strong>. Each reading can change its own rate; that never affects other readings.</p>';
  html += '<p class="muted small">Nothing is rounded automatically. Consumption and bills are shown exactly; estimates are only applied when you choose them.</p></section>';

  html += '<section class="card pad"><h3 class="card-title">Checks and projections</h3><div class="form-grid two">';
  html += '<label class="field"><span>Flag unusual changes above (%)</span><input type="number" min="10" max="1000" step="5" value="' + esc(s.spikePct) + '" onchange="saveSpikeLimit(this.value)">';
  html += '<small class="muted">A reading is flagged for review when it is this much higher than the customer\'s last reading (and by a similar margin lower).</small></label></div>';
  html += '<label class="check"><input type="checkbox"' + (s.forecast ? ' checked' : '') + ' onchange="saveForecastSetting(this.checked)"><span>Show projections (needs at least 3 real readings; always labelled as estimates)</span></label></section>';

  html += '<section class="card pad"><h3 class="card-title">Help</h3>';
  html += '<p><button class="btn ghost" onclick="startTour()">Take the tour again</button></p>';
  html += '<p><a href="docs.html">How to use MRB99</a> · <a href="mailto:etsolution.tech@gmail.com?subject=Feedback">Send feedback</a></p>';
  html += '<p class="muted small">MRB99 keeps everything on this device and works offline. There is no account, no server and no advertising.</p></section>';
  return html;
}

function saveBusinessName(value) { data.settings.businessName = value.replace(/^\s+|\s+$/g, ''); saveData(); toast('Saved.'); }
function saveReportColor(value) { data.settings.reportColor = value; saveData(); toast('Saved.'); }
function saveForecastSetting(checked) { data.settings.forecast = checked; saveData(); }
function removeLogoClick() { data.settings.logo = null; saveData(); renderPage(); }

function saveSpikeLimit(value) {
  var number = readNumber(value);
  if (number === null || isNaN(number) || number < 10) {
    toast('Enter a value of 10 or more.', 'error');
    renderPage();
    return;
  }
  data.settings.spikePct = number;
  saveData();
  toast('Saved.');
}

// shrink the logo so it stays small in storage
function logoChosen(input) {
  var file = input.files[0];
  if (!file) { return; }
  var reader = new FileReader();
  reader.onload = function () {
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, 240 / Math.max(img.width, img.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      data.settings.logo = canvas.toDataURL('image/png');
      saveData();
      toast('Logo saved.');
      renderPage();
    };
    img.onerror = function () { toast('That image could not be read.', 'error'); };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
