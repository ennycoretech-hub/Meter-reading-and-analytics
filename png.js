// =====================================================================
// png.js  -  makes the PNG pictures
//   1. makeBillTablePngs()   all customers of one reading in a table
//   2. makeCustomerBillPng() one customer's bill
//   3. makeReportPng()       the custom reports
// Everything is drawn straight on a <canvas>. Nothing is a screenshot.
// Every picture shows the period, the rate and any estimates.
// =====================================================================

var BRAND_TEXT = 'Powered by MRB99  ·  Making meter reading easier  ·  mrb99.vercel.app';
var AVERAGE_NOTE = 'Averages are shown to 2 decimal places; every other figure is exact and unrounded.';

// ---------- small drawing helpers ----------
function pngFont(weight, size) {
  return weight + ' ' + size + 'px ' + CHART_FONT;
}

function drawText(ctx, text, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.fillText(text, x, y);
}

function roundedRect(ctx, x, y, w, h, radius) {
  radius = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// cut text with "..." so it fits
function fitText(ctx, text, maxWidth) {
  text = String(text);
  if (ctx.measureText(text).width <= maxWidth) { return text; }
  while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) {
    text = text.slice(0, -1);
  }
  return text + '…';
}

// break a long sentence into lines that fit (set ctx.font before calling)
function wrapText(ctx, text, maxWidth) {
  var words = String(text).split(' ');
  var lines = [];
  var line = '';
  for (var i = 0; i < words.length; i++) {
    if (words[i] === '') { continue; }
    var test = line === '' ? words[i] : line + ' ' + words[i];
    if (ctx.measureText(test).width <= maxWidth || line === '') {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  if (line !== '') { lines.push(line); }
  if (lines.length === 0) { lines.push(''); }
  return lines;
}

// scratch canvas used only for measuring text
function measuringContext() {
  return document.createElement('canvas').getContext('2d');
}

// make a canvas W x H (in "css pixels") drawn at a sharper scale
function makeCanvas(W, H, scale) {
  var canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  var ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';
  return { canvas: canvas, ctx: ctx };
}

// phones cannot make huge pictures, so lower the sharpness if the picture is very big
function pickScale(W, H, wanted) {
  var scale = wanted || 2;
  scale = Math.min(scale, 8192 / Math.max(W, H));
  scale = Math.min(scale, Math.sqrt(36000000 / (W * H)));
  if (scale < 0.75) { scale = 0.75; }
  return Math.round(scale * 100) / 100;
}

function loadImage(source, done) {
  if (!source) { done(null); return; }
  var img = new Image();
  img.onload = function () { done(img); };
  img.onerror = function () { done(null); };
  img.src = source;
}

function isDarkColor(hex) {
  var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) { return false; }
  var n = parseInt(m[1], 16);
  var brightness = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return brightness < 0.5;
}

// colours for a picture: light, dark or custom background
function makeTheme(primary, mode, background) {
  var okColor = /^#[0-9a-f]{6}$/i;
  if (!okColor.test(primary || '')) { primary = BRAND_BLUE; }
  var bg = '#ffffff';
  if (mode === 'dark') { bg = '#0a1030'; }
  if (mode === 'custom' && okColor.test(background || '')) { bg = background; }
  var dark = isDarkColor(bg);
  var colors = CHART_COLORS.slice();
  colors[0] = primary;
  return {
    background: bg, dark: dark, primary: primary, colors: colors,
    text: dark ? '#f2f4fb' : '#0b1233',
    muted: dark ? '#a3acc8' : '#5b6586',
    line: dark ? '#2e3654' : '#e3e8f2',
    grid: dark ? '#2e3654' : '#e6ebf5',
    tile: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.035)',
    rowAlt: dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.025)',
    estimate: dark ? '#f59e0b' : '#b45309',
    estimateBg: dark ? 'rgba(245,158,11,0.14)' : '#fef3c7',
    good: dark ? '#4ade80' : '#15803d',
    bad: dark ? '#f87171' : '#b91c1c',
    onPrimary: isDarkColor(primary) ? '#ffffff' : '#0b1233'
  };
}

// the small "Powered by MRB99" label at the bottom, with the logo
function drawBrandLabel(ctx, theme, centerX, y) {
  ctx.font = pngFont(400, 12);
  var logoSize = 22;
  var textWidth = ctx.measureText(BRAND_TEXT).width;
  var width = textWidth + 40 + (brandLogoImage ? logoSize + 8 : 0);
  var left = centerX - width / 2;
  ctx.fillStyle = theme.tile;
  roundedRect(ctx, left, y, width, 30, 15);
  ctx.fill();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  ctx.stroke();
  var textX = left + 20;
  if (brandLogoImage) {
    ctx.drawImage(brandLogoImage, left + 14, y + 4, logoSize, logoSize);
    textX = left + 14 + logoSize + 8;
  }
  drawText(ctx, BRAND_TEXT, textX, y + 19, pngFont(400, 12), theme.muted, 'left');
}

// the MRB99 logo in a top corner of a picture
function drawCornerLogo(ctx, x, y, size) {
  if (brandLogoImage) {
    ctx.drawImage(brandLogoImage, x, y, size, size);
  }
}

// the lines of text at the bottom of every picture
function disclosureLines(estimatedCount, extraLines) {
  var lines = [];
  if (estimatedCount > 0) {
    var word = estimatedCount === 1 ? 'record is' : 'records are';
    lines.push(estimatedCount + ' ' + word + ' ESTIMATED. Estimated values are marked, and the original calculated value is shown beside each one.');
  } else {
    lines.push('No estimates were applied: every value is the exact calculated figure.');
  }
  for (var i = 0; i < extraLines.length; i++) {
    lines.push(extraLines[i]);
  }
  lines.push(AVERAGE_NOTE);
  return lines;
}

function pngFileName(text) {
  return safeFileName(text) + '-' + todayString() + '.png';
}

// =====================================================================
// 1. BILL TABLE  (all customers of one reading)
// =====================================================================
var BILL_COLUMNS = [
  { key: 'no', title: 'S/N', width: 44 },
  { key: 'name', title: 'Customer', width: 150 },
  { key: 'prev', title: 'Previous', width: 80 },
  { key: 'curr', title: 'Current', width: 80 },
  { key: 'units', title: 'Calculated', width: 98 },
  { key: 'billed', title: 'Billed Units', width: 104 },
  { key: 'bill', title: 'Bill (₦)', width: 104 },
  { key: 'owed', title: 'Owed (₦)', width: 86 },
  { key: 'balance', title: 'Balance (₦)', width: 104 },
  { key: 'summary', title: 'Summary', width: 300 }
];
var BILL_PAGE_SIZE = 45;     // customers per picture (long readings are split in parts)
var PAGE_PADDING = 32;

function billTableWidth() {
  var total = 0;
  for (var i = 0; i < BILL_COLUMNS.length; i++) { total += BILL_COLUMNS[i].width; }
  return total;
}

// returns a list of { canvas, name, scale }
function makeBillTablePngs(sess, scale) {
  var st = getSessionStats(sess);
  var pictures = [];
  if (st.rows.length === 0) { return pictures; }
  var parts = Math.ceil(st.rows.length / BILL_PAGE_SIZE);
  for (var p = 0; p < parts; p++) {
    var rows = st.rows.slice(p * BILL_PAGE_SIZE, (p + 1) * BILL_PAGE_SIZE);
    pictures.push(drawBillTablePart(sess, st, rows, p, parts, scale));
  }
  return pictures;
}

function drawBillTablePart(sess, st, rows, partIndex, partCount, wantedScale) {
  var theme = makeTheme(BRAND_BLUE, 'light', '');
  var pad = PAGE_PADDING;
  var tableWidth = billTableWidth();
  var summaryWidth = BILL_COLUMNS[9].width - 20;

  // ----- measure first: how tall is every row? -----
  var measure = measuringContext();
  measure.font = pngFont(400, 11.5);
  var rowLines = [];
  var rowHeights = [];
  var tableHeight = 44;
  for (var i = 0; i < rows.length; i++) {
    var lines = wrapText(measure, recordSummary(rows[i].rec, sess, rows[i].calc), summaryWidth);
    var height = Math.max(48, lines.length * 16 + 24);
    rowLines.push(lines);
    rowHeights.push(height);
    tableHeight += height;
  }
  measure.font = pngFont(400, 12);
  var noteLines = [];
  var notes = disclosureLines(st.estimated, []);
  for (var n = 0; n < notes.length; n++) {
    var wrapped = wrapText(measure, notes[n], tableWidth);
    for (var w = 0; w < wrapped.length; w++) { noteLines.push(wrapped[w]); }
  }

  var headerHeight = 118;
  var W = tableWidth + pad * 2;
  var H = pad + headerHeight + tableHeight + 26 + noteLines.length * 18 + 20 + 28 + pad;
  var scale = pickScale(W, H, wantedScale);
  var pack = makeCanvas(W, H, scale);
  var ctx = pack.ctx;

  // ----- background and heading -----
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = theme.primary;
  ctx.fillRect(0, 0, W, 5);

  drawCornerLogo(ctx, W - pad - 60, pad - 4, 60);
  var title = data.settings.businessName || 'Meter Reading & Billing Records';
  drawText(ctx, title, pad, pad + 22, pngFont(700, 22), theme.text);
  var line2 = sess.name + '  ·  Reading date ' + formatDate(sess.date);
  if (partCount > 1) { line2 += '  ·  Part ' + (partIndex + 1) + ' of ' + partCount; }
  drawText(ctx, line2, pad, pad + 46, pngFont(600, 14), theme.primary);

  var line3 = 'Rate ₦' + formatNumber(sess.rate) + ' per unit';
  if (st.mixedRates) { line3 += ' (some customers keep an original rate)'; }
  line3 += '  ·  ' + st.customers + ' customer' + (st.customers === 1 ? '' : 's');
  line3 += '  ·  Billed units ' + formatNumber(st.totalUnits);
  line3 += '  ·  Total bills ' + formatNaira(st.totalBill);
  line3 += '  ·  Total owed ' + formatNaira(st.totalOwed);
  line3 += '  ·  Total due ' + formatNaira(st.totalBalance);
  drawText(ctx, line3, pad, pad + 68, pngFont(400, 13), theme.muted);
  if (st.estimated > 0) {
    var line4 = st.estimated + ' estimated record' + (st.estimated === 1 ? '' : 's');
    line4 += ' (calculated total ' + formatNumber(st.totalOrigUnits) + ' units, billed ' + formatNumber(st.totalUnits) + ' units)';
    drawText(ctx, line4, pad, pad + 88, pngFont(600, 13), theme.estimate);
  }

  // ----- table -----
  var top = pad + headerHeight;
  ctx.save();
  roundedRect(ctx, pad, top, tableWidth, tableHeight, 10);
  ctx.clip();
  ctx.fillStyle = theme.primary;
  ctx.fillRect(pad, top, tableWidth, 44);
  var x = pad;
  for (var c = 0; c < BILL_COLUMNS.length; c++) {
    drawText(ctx, BILL_COLUMNS[c].title.toUpperCase(), x + 10, top + 26, pngFont(700, 10), theme.onPrimary);
    x += BILL_COLUMNS[c].width;
  }
  var y = top + 44;
  for (var r = 0; r < rows.length; r++) {
    drawBillRow(ctx, theme, rows[r], partIndex * BILL_PAGE_SIZE + r + 1, rowLines[r], y, rowHeights[r], pad, tableWidth, r);
    y += rowHeights[r];
  }
  ctx.restore();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  roundedRect(ctx, pad + 0.5, top + 0.5, tableWidth - 1, tableHeight - 1, 10);
  ctx.stroke();

  // ----- notes and brand -----
  var noteY = top + tableHeight + 26;
  for (var k = 0; k < noteLines.length; k++) {
    var color = (k === 0 && st.estimated > 0) ? theme.estimate : theme.muted;
    drawText(ctx, noteLines[k], pad, noteY + k * 18, pngFont(400, 12), color);
  }
  drawBrandLabel(ctx, theme, W / 2, noteY + noteLines.length * 18 + 6);

  var name = safeFileName(sess.name) + '-' + todayString();
  if (partCount > 1) { name += '-part' + (partIndex + 1); }
  return { canvas: pack.canvas, name: name + '.png', scale: scale };
}

// one customer row of the bill table
function drawBillRow(ctx, theme, row, number, lines, y, height, pad, tableWidth, rowIndex) {
  var rec = row.rec;
  var calc = row.calc;
  var pending = (rec.curr === null);

  // row background
  if (calc.estimated) {
    ctx.fillStyle = theme.estimateBg;
    ctx.fillRect(pad, y, tableWidth, height);
  } else if (rowIndex % 2 === 1) {
    ctx.fillStyle = theme.rowAlt;
    ctx.fillRect(pad, y, tableWidth, height);
  }
  ctx.fillStyle = theme.line;
  ctx.fillRect(pad, y + height - 1, tableWidth, 1);

  // the text of each cell
  var billedText = 'Check';
  if (calc.complete) { billedText = formatNumber(calc.billedUnits); }
  else if (pending) { billedText = 'Pending'; }
  var cells = {
    no: String(number),
    name: rec.name,
    prev: formatNumber(rec.prev),
    curr: pending ? '—' : formatNumber(rec.curr),
    units: (calc.complete || calc.invalid) ? formatNumber(calc.units) : '—',
    billed: billedText,
    bill: calc.complete ? formatNaira(calc.bill) : '—',
    owed: calc.owed ? formatNaira(calc.owed) : '—',
    balance: calc.complete ? formatNaira(calc.balance) : '—'
  };

  var textY = y + 22;
  var x = pad;
  for (var c = 0; c < BILL_COLUMNS.length; c++) {
    var column = BILL_COLUMNS[c];
    if (column.key === 'summary') {
      ctx.font = pngFont(400, 11.5);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      for (var l = 0; l < lines.length; l++) {
        ctx.fillText(lines[l], x + 10, textY + l * 16);
      }
    } else {
      var weight = 400;
      var color = theme.text;
      if (column.key === 'name') { weight = 600; }
      if (column.key === 'no') { color = theme.muted; }
      if (column.key === 'bill' || column.key === 'balance') { weight = 700; color = theme.primary; }
      if (calc.invalid && (column.key === 'units' || column.key === 'billed')) { color = theme.bad; }
      ctx.font = pngFont(weight, 12);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(fitText(ctx, cells[column.key], column.width - 20), x + 10, textY);

      // the word ESTIMATED under estimated values
      if (column.key === 'billed' && calc.unitsEstimated) {
        drawText(ctx, 'ESTIMATED', x + 10, textY + 15, pngFont(700, 9.5), theme.estimate);
      }
      if (column.key === 'bill' && calc.amountEstimated) {
        drawText(ctx, 'ESTIMATED · calc ' + formatNaira(calc.originalBill), x + 10, textY + 15, pngFont(700, 9), theme.estimate);
      } else if (column.key === 'bill' && calc.unitsEstimated) {
        drawText(ctx, 'from estimated units', x + 10, textY + 15, pngFont(400, 9.5), theme.estimate);
      }
    }
    x += column.width;
  }
}

// =====================================================================
// 2. ONE CUSTOMER'S BILL
// returns { canvas, name, scale } or null when the bill cannot be made yet
// =====================================================================
function makeCustomerBillPng(sess, rec, wantedScale) {
  var calc = calculateRecord(rec, sess);
  if (!calc.complete) { return null; }
  var theme = makeTheme(BRAND_BLUE, 'light', '');
  var pad = PAGE_PADDING;
  var W = 640;

  // the lines of the bill: [label, value, isEstimate]
  var lines = [];
  lines.push(['Previous reading', formatNumber(rec.prev), false]);
  lines.push(['Current reading', formatNumber(rec.curr), false]);
  if (calc.unitsEstimated) {
    lines.push(['Calculated consumption (original)', formatNumber(calc.units) + ' units', false]);
    lines.push(['Estimated consumption', formatNumber(rec.estUnits) + ' units', true]);
  } else {
    lines.push(['Consumption', formatNumber(calc.units) + ' units', false]);
  }
  lines.push(['Rate per unit', '₦' + formatNumber(calc.rate), false]);
  if (calc.estimated) {
    lines.push(['Calculated bill (original)', formatNaira(calc.originalBill), false]);
    lines.push(['Estimated bill', formatNaira(calc.bill), true]);
  } else {
    lines.push(['Bill amount', formatNaira(calc.bill), false]);
  }
  if (calc.owed) {
    lines.push(['Previous outstanding', formatNaira(calc.owed), false]);
  }

  // the amber note for estimated bills
  var measure = measuringContext();
  measure.font = pngFont(400, 12.5);
  var noteLines = [];
  if (calc.estimated) {
    var note = 'ESTIMATED BILL - ';
    if (calc.unitsEstimated) {
      note += 'Original calculated consumption was ' + formatNumber(calc.units) + ' units; it was manually estimated to ' + formatNumber(rec.estUnits) + ' units. ';
    }
    if (calc.amountEstimated) {
      note += 'The bill amount was manually set to ' + formatNaira(rec.estAmount) + ' (calculated: ' + formatNaira(calc.originalBill) + '). ';
    }
    note += 'No value has been changed automatically.';
    noteLines = wrapText(measure, note, W - pad * 2 - 24);
  }

  var H = 150 + lines.length * 40 + 86 + 70;
  if (noteLines.length > 0) { H += noteLines.length * 18 + 36; }
  var scale = pickScale(W, H, wantedScale);
  var pack = makeCanvas(W, H, scale);
  var ctx = pack.ctx;

  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = theme.primary;
  ctx.fillRect(0, 0, W, 6);
  drawCornerLogo(ctx, W - pad - 44, 18, 44);
  var business = data.settings.businessName || 'MRB99';
  drawText(ctx, business + '  ·  Meter Reading Bill', pad, 44, pngFont(600, 13), theme.muted);
  ctx.font = pngFont(700, 28);
  drawText(ctx, fitText(ctx, rec.name, W - pad * 2), pad, 82, pngFont(700, 28), theme.text);
  drawText(ctx, sess.name + '  ·  ' + formatDate(sess.date), pad, 106, pngFont(400, 14), theme.primary);

  var y = 130;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i][2]) {
      ctx.fillStyle = theme.estimateBg;
      ctx.fillRect(pad, y, W - pad * 2, 40);
    } else if (i % 2 === 1) {
      ctx.fillStyle = theme.rowAlt;
      ctx.fillRect(pad, y, W - pad * 2, 40);
    }
    drawText(ctx, lines[i][0], pad + 12, y + 25, pngFont(400, 14), theme.muted);
    var valueColor = lines[i][2] ? theme.estimate : theme.text;
    drawText(ctx, lines[i][1], W - pad - 12, y + 25, pngFont(600, 15), valueColor, 'right');
    if (lines[i][2]) {
      ctx.font = pngFont(600, 15);
      var valueWidth = ctx.measureText(lines[i][1]).width;
      drawText(ctx, 'ESTIMATED', W - pad - 12 - valueWidth - 12, y + 24, pngFont(700, 9.5), theme.estimate, 'right');
    }
    y += 40;
  }

  // total box
  y += 10;
  ctx.fillStyle = theme.primary;
  roundedRect(ctx, pad, y, W - pad * 2, 66, 10);
  ctx.fill();
  drawText(ctx, calc.owed ? 'TOTAL BALANCE DUE' : 'TOTAL DUE', pad + 18, y + 28, pngFont(700, 12), theme.onPrimary);
  drawText(ctx, formatNaira(calc.balance), W - pad - 18, y + 44, pngFont(700, 28), theme.onPrimary, 'right');
  y += 66 + 20;

  if (noteLines.length > 0) {
    ctx.fillStyle = theme.estimateBg;
    roundedRect(ctx, pad, y, W - pad * 2, noteLines.length * 18 + 18, 8);
    ctx.fill();
    for (var n = 0; n < noteLines.length; n++) {
      drawText(ctx, noteLines[n], pad + 12, y + 24 + n * 18, pngFont(n === 0 ? 600 : 400, 12.5), theme.estimate);
    }
    y += noteLines.length * 18 + 36;
  }
  drawBrandLabel(ctx, theme, W / 2, y + 6);
  return { canvas: pack.canvas, name: pngFileName(sess.name + '-' + rec.name), scale: scale };
}
