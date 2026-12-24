// =====================================================================
// appearance.js  -  lets the person choose the font, text size and text colour
// The choices are saved in data.settings and applied every time the app starts.
// (PNG pictures always keep the MRB99 brand font, so every bill looks the same.)
// =====================================================================

// [key, name shown to the person, CSS font list]
var FONT_CHOICES = [
  ['comfortaa', 'Comfortaa (MRB99 brand font)', '"Comfortaa", "Inter", "Segoe UI", Roboto, Arial, sans-serif'],
  ['inter', 'Inter (clean and simple)', '"Inter", "Segoe UI", Roboto, Arial, sans-serif'],
  ['system', 'My device\'s own font', 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'],
  ['verdana', 'Verdana (wide and easy to read)', 'Verdana, Geneva, sans-serif'],
  ['trebuchet', 'Trebuchet MS', '"Trebuchet MS", Tahoma, sans-serif'],
  ['georgia', 'Georgia (with serifs)', 'Georgia, "Times New Roman", serif']
];

// [pixels, name]
var SIZE_CHOICES = [[14, 'Small'], [16, 'Normal'], [18, 'Large'], [20, 'Extra large']];

// [colour, name]
var TEXT_COLORS = [['', 'Navy (default)'], ['#111111', 'Black'], ['#0048c0', 'Blue'], ['#14532d', 'Dark green'], ['#7f1d1d', 'Dark red'], ['#3b0764', 'Dark purple']];
var DEFAULT_TEXT_COLOR = '#0b1233';

function fontStackFor(key) {
  for (var i = 0; i < FONT_CHOICES.length; i++) {
    if (FONT_CHOICES[i][0] === key) { return FONT_CHOICES[i][2]; }
  }
  return FONT_CHOICES[0][2];
}

// put the saved choices onto the page
function applyAppearance() {
  var s = data.settings;
  var root = document.documentElement;
  root.style.setProperty('--font', fontStackFor(s.fontName));
  root.style.fontSize = s.fontSize + 'px';
  root.style.setProperty('--ink', s.textColor ? s.textColor : DEFAULT_TEXT_COLOR);
}

// how easy is this colour to read on a white card? (1 = invisible, 21 = black on white)
function contrastOnWhite(hex) {
  var n = parseInt(hex.replace('#', ''), 16);
  var parts = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  var light = [];
  for (var i = 0; i < 3; i++) {
    var c = parts[i] / 255;
    light.push(c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  }
  var luminance = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
  return 1.05 / (luminance + 0.05);
}

function changeFontName(key) {
  data.settings.fontName = key;
  saveData();
  applyAppearance();
  renderPage();
}

function changeFontSize(pixels) {
  data.settings.fontSize = Number(pixels);
  saveData();
  applyAppearance();
  renderPage();
}

function changeTextColor(hex) {
  if (hex !== '' && contrastOnWhite(hex) < 4.5) {
    toast('That colour is too light to read on white. Please choose a darker one.', 'error');
    renderPage();
    return;
  }
  data.settings.textColor = hex;
  saveData();
  applyAppearance();
  renderPage();
}

function resetAppearance() {
  data.settings.fontName = 'comfortaa';
  data.settings.fontSize = 16;
  data.settings.textColor = '';
  saveData();
  applyAppearance();
  renderPage();
  toast('Font, size and colour reset.');
}

// HTML for the "Appearance" card on the Settings page
function appearanceCardHtml() {
  var s = data.settings;
  var html = '<section class="card pad"><h3 class="card-title">Appearance</h3>';
  html += '<p class="muted small">Change how the app looks for you. This is saved on this device. PNG bills and reports always keep the MRB99 brand font so every bill looks the same.</p>';
  html += '<div class="form-grid two">';

  var fontOptions = [];
  for (var i = 0; i < FONT_CHOICES.length; i++) { fontOptions.push([FONT_CHOICES[i][0], FONT_CHOICES[i][1]]); }
  html += '<label class="field"><span>Font</span>' + selectHtml(fontOptions, s.fontName, 'changeFontName(this.value)', 'Font') + '</label>';
  html += '<label class="field"><span>Text size</span>' + selectHtml(SIZE_CHOICES, s.fontSize, 'changeFontSize(this.value)', 'Text size') + '</label>';
  html += '</div>';

  html += '<div class="field"><span>Text colour</span><div class="swatches">';
  for (var c = 0; c < TEXT_COLORS.length; c++) {
    var value = TEXT_COLORS[c][0];
    var shown = value === '' ? DEFAULT_TEXT_COLOR : value;
    var on = (s.textColor === value) ? ' on' : '';
    html += '<button type="button" class="swatch' + on + '" style="background:' + shown + '" title="' + esc(TEXT_COLORS[c][1]) +
      '" aria-label="' + esc(TEXT_COLORS[c][1]) + '" onclick="changeTextColor(\'' + value + '\')"></button>';
  }
  html += '</div><label class="inline-btn" style="max-width:330px"><input type="color" value="' + (s.textColor || DEFAULT_TEXT_COLOR) +
    '" aria-label="Pick your own text colour" onchange="changeTextColor(this.value)"><span class="muted small" style="align-self:center">Or pick your own dark colour</span></label></div>';

  html += '<div class="font-preview"><strong>Preview</strong>Meter reading made easy. John used 150 units, so the bill is ₦37,500.</div>';
  html += '<div class="form-actions"><button class="btn ghost" onclick="resetAppearance()">Reset to MRB99 default</button></div>';
  return html + '</section>';
}
