// =====================================================================
// charts.js  -  draws bar, line and doughnut charts on a <canvas>
//
// A chart "spec" is a plain object:
//   {
//     type: 'bar' | 'line' | 'doughnut',
//     labels: ['John', 'Mary'],
//     series: [ { name: 'Units', data: [150, 120], est: [false, true], note: [null, 'Calculated: 119.7'] } ],
//     valueType: 'units' | 'naira' | 'count' | 'avg' | 'nairaAvg',
//     yTitle: 'Units',
//     centerValue: '12', centerLabel: 'customers'     (doughnut only)
//   }
// The same code draws charts on the screen AND inside the PNG reports.
// =====================================================================

var CHART_FONT = 'Comfortaa, Inter, "Segoe UI", Roboto, Arial, sans-serif';   // PNG pictures always use the brand font
var CHART_COLORS = ['#0060f0', '#001860', '#00a8f0', '#64748b', '#4d8df5', '#94a3b8', '#7cc8f7', '#cbd5e1'];

var LIGHT_THEME = {
  text: '#0b1233', muted: '#5b6586', grid: '#e6ebf5', estimate: '#b45309',
  background: '#ffffff', colors: CHART_COLORS
};

var pageCharts = [];      // charts waiting to be painted on the current page
var chartHits = {};       // hover areas, one entry per canvas id

// ---------------------------------------------------------------------
// text for a value, depending on what the chart shows
// ---------------------------------------------------------------------
function formatByType(value, type) {
  if (type === 'naira') { return formatNaira(value); }
  if (type === 'nairaAvg') { return formatNairaAverage(value); }
  if (type === 'avg') { return formatAverage(value); }
  if (type === 'count') { return formatNumber(value); }
  return formatNumber(value);
}

// short text for the side axis: 12,000 becomes 12k
function shortNumber(v) {
  var a = Math.abs(v);
  if (a >= 1000000000) { return formatAverage(v / 1000000000) + 'B'; }
  if (a >= 1000000) { return formatAverage(v / 1000000) + 'M'; }
  if (a >= 10000) { return formatAverage(v / 1000) + 'k'; }
  return formatAverage(v);
}

// cuts long text so it fits a width
function shortenText(ctx, text, maxWidth) {
  text = String(text);
  if (ctx.measureText(text).width <= maxWidth) { return text; }
  while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) {
    text = text.slice(0, -1);
  }
  return text + '…';
}

// picks a neat top and bottom for the side axis
function makeScale(minValue, maxValue) {
  if (minValue === maxValue) {
    maxValue = maxValue + 1;
  }
  var range = maxValue - minValue;
  var rough = range / 5;
  var power = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10));
  var fraction = rough / power;
  var step = 10 * power;
  if (fraction <= 1) { step = power; }
  else if (fraction <= 2) { step = 2 * power; }
  else if (fraction <= 5) { step = 5 * power; }
  var low = Math.floor(minValue / step) * step;
  var high = Math.ceil(maxValue / step) * step;
  var ticks = [];
  for (var v = low; v <= high + step / 2; v += step) {
    ticks.push(Math.round(v / step) * step);
  }
  return { low: low, high: high, ticks: ticks };
}

function seriesColor(spec, theme, index) {
  if (spec.series[index].color) { return spec.series[index].color; }
  return theme.colors[index % theme.colors.length];
}

function chartHasEstimates(spec) {
  for (var i = 0; i < spec.series.length; i++) {
    var est = spec.series[i].est;
    if (!est) { continue; }
    for (var j = 0; j < est.length; j++) {
      if (est[j]) { return true; }
    }
  }
  return false;
}

function chartHasData(spec) {
  for (var i = 0; i < spec.series.length; i++) {
    for (var j = 0; j < spec.series[i].data.length; j++) {
      var v = spec.series[i].data[j];
      if (v !== null && v !== undefined && !isNaN(v)) { return true; }
    }
  }
  return false;
}

// ---------------------------------------------------------------------
// MAIN: draw a chart inside the box (0,0) to (W,H) of ctx.
// Returns the hover areas.
// ---------------------------------------------------------------------
function drawChart(ctx, W, H, spec, theme) {
  var hits = { type: spec.type, columns: [], arcs: [], plot: null };
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  if (!chartHasData(spec) || spec.labels.length === 0) {
    ctx.fillStyle = theme.muted;
    ctx.font = '400 13px ' + CHART_FONT;
    ctx.textAlign = 'center';
    ctx.fillText('No data to chart yet', W / 2, H / 2);
    ctx.restore();
    return hits;
  }

  var top = 10;
  if (spec.type !== 'doughnut') {
    top = drawLegend(ctx, W, spec, theme);
  }

  if (spec.type === 'doughnut') {
    drawDoughnut(ctx, W, H, spec, theme, hits);
  } else {
    drawBarOrLine(ctx, W, H, top, spec, theme, hits);
  }
  ctx.restore();
  return hits;
}

// the small colour key above the chart. Returns the y where the chart starts.
function drawLegend(ctx, W, spec, theme) {
  var items = [];
  if (spec.series.length > 1) {
    for (var i = 0; i < spec.series.length; i++) {
      items.push({ text: spec.series[i].name, color: seriesColor(spec, theme, i), ring: false });
    }
  }
  if (chartHasEstimates(spec)) {
    items.push({ text: 'Estimated value', color: theme.estimate, ring: true });
  }
  if (items.length === 0) {
    return 10;
  }
  ctx.font = '400 11px ' + CHART_FONT;
  ctx.textAlign = 'left';
  var x = 8;
  var y = 14;
  for (var k = 0; k < items.length; k++) {
    var width = ctx.measureText(items[k].text).width + 26;
    if (x + width > W - 8) {
      x = 8;
      y += 16;
    }
    if (items[k].ring) {
      ctx.strokeStyle = items[k].color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 5, y - 4, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = items[k].color;
      ctx.fillRect(x, y - 9, 10, 10);
    }
    ctx.fillStyle = theme.muted;
    ctx.fillText(items[k].text, x + 16, y);
    x += width;
  }
  return y + 10;
}

function drawBarOrLine(ctx, W, H, top, spec, theme, hits) {
  // ----- find the smallest and biggest value -----
  var smallest = 0;
  var biggest = 0;
  for (var i = 0; i < spec.series.length; i++) {
    for (var j = 0; j < spec.series[i].data.length; j++) {
      var v = spec.series[i].data[j];
      if (v === null || v === undefined || isNaN(v)) { continue; }
      if (v < smallest) { smallest = v; }
      if (v > biggest) { biggest = v; }
    }
  }
  var scale = makeScale(smallest, biggest);

  // ----- space for the labels -----
  ctx.font = '400 10px ' + CHART_FONT;
  var axisWidth = 0;
  for (var t = 0; t < scale.ticks.length; t++) {
    axisWidth = Math.max(axisWidth, ctx.measureText(shortNumber(scale.ticks[t])).width);
  }
  var left = Math.ceil(axisWidth) + (spec.yTitle ? 24 : 12);
  var right = 10;
  var count = spec.labels.length;
  var plotWidth = W - left - right;
  var band = plotWidth / count;                // width given to each label
  var tilt = band < 54;                        // tilt labels when crowded
  var longest = 0;
  for (var L = 0; L < count; L++) {
    longest = Math.max(longest, ctx.measureText(String(spec.labels[L])).width);
  }
  var labelHeight = tilt ? Math.min(78, longest * 0.72 + 8) : 16;
  var plotTop = top + 4;
  var plotBottom = H - labelHeight - 8;
  var plotHeight = plotBottom - plotTop;
  if (plotHeight < 40) {
    return;
  }

  function yOf(value) {
    return plotTop + (scale.high - value) / (scale.high - scale.low) * plotHeight;
  }

  // ----- grid lines and side numbers -----
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  for (var g = 0; g < scale.ticks.length; g++) {
    var gy = Math.round(yOf(scale.ticks[g])) + 0.5;
    ctx.beginPath();
    ctx.moveTo(left, gy);
    ctx.lineTo(W - right, gy);
    ctx.stroke();
    ctx.fillText(shortNumber(scale.ticks[g]), left - 6, gy + 3.5);
  }
  if (spec.yTitle) {
    ctx.save();
    ctx.translate(10, plotTop + plotHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText(spec.yTitle, 0, 0);
    ctx.restore();
  }

  // ----- names under the chart (some are skipped when there are too many) -----
  var skip = 1;
  var needed = tilt ? 13 : longest + 8;
  while (skip * band < needed) { skip++; }
  ctx.fillStyle = theme.muted;
  for (var n = 0; n < count; n++) {
    if (n % skip !== 0) { continue; }
    var cx = left + band * n + band / 2;
    if (tilt) {
      ctx.save();
      ctx.translate(cx, plotBottom + 12);
      ctx.rotate(-Math.PI / 4);
      ctx.textAlign = 'right';
      ctx.fillText(shortenText(ctx, spec.labels[n], 80), 0, 0);
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(shortenText(ctx, spec.labels[n], band - 4), cx, plotBottom + 14);
    }
  }

  // ----- hover areas: one per label -----
  for (var c = 0; c < count; c++) {
    var items = [];
    for (var s = 0; s < spec.series.length; s++) {
      var value = spec.series[s].data[c];
      if (value === null || value === undefined || isNaN(value)) { continue; }
      items.push({
        name: spec.series[s].name,
        color: seriesColor(spec, theme, s),
        text: formatByType(value, spec.valueType),
        est: !!(spec.series[s].est && spec.series[s].est[c]),
        note: spec.series[s].note ? spec.series[s].note[c] : null
      });
    }
    hits.columns.push({ x0: left + band * c, x1: left + band * (c + 1), label: spec.labels[c], items: items });
  }

  var zeroY = yOf(0);
  if (spec.type === 'bar') {
    drawBars(ctx, spec, theme, left, band, yOf, zeroY);
  } else {
    drawLines(ctx, spec, theme, left, band, yOf);
  }

  // line for zero
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, Math.round(zeroY) + 0.5);
  ctx.lineTo(W - right, Math.round(zeroY) + 0.5);
  ctx.stroke();
  hits.plot = { top: plotTop - 6, bottom: plotBottom + 30 };
}

function drawBars(ctx, spec, theme, left, band, yOf, zeroY) {
  var seriesCount = spec.series.length;
  var barWidth = Math.max(2, Math.min(46, band * 0.76 / seriesCount));
  var showNumbers = (spec.labels.length * seriesCount <= 10 && barWidth >= 18);

  for (var s = 0; s < seriesCount; s++) {
    for (var i = 0; i < spec.labels.length; i++) {
      var value = spec.series[s].data[i];
      if (value === null || value === undefined || isNaN(value)) { continue; }
      var x = left + band * i + band / 2 - (barWidth * seriesCount) / 2 + s * barWidth;
      var y = yOf(value);
      var height = Math.max(1, Math.abs(zeroY - y));
      var yTop = Math.min(y, zeroY);
      ctx.fillStyle = seriesColor(spec, theme, s);
      ctx.fillRect(x, yTop, Math.max(1, barWidth - (barWidth > 6 ? 1 : 0)), height);

      // estimated bars get an amber outline
      if (spec.series[s].est && spec.series[s].est[i]) {
        ctx.strokeStyle = theme.estimate;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, yTop + 1, Math.max(1, barWidth - 3), Math.max(1, height - 2));
      }
      if (showNumbers) {
        ctx.fillStyle = theme.text;
        ctx.font = '600 10px ' + CHART_FONT;
        ctx.textAlign = 'center';
        ctx.fillText(shortNumber(value), x + barWidth / 2, value >= 0 ? y - 4 : y + height + 11);
      }
    }
  }
}

function drawLines(ctx, spec, theme, left, band, yOf) {
  for (var s = 0; s < spec.series.length; s++) {
    var color = seriesColor(spec, theme, s);
    var data = spec.series[s].data;

    // the line (gaps where there is no value)
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < data.length; i++) {
      if (data[i] === null || data[i] === undefined || isNaN(data[i])) {
        started = false;
        continue;
      }
      var x = left + band * i + band / 2;
      var y = yOf(data[i]);
      if (!started) { ctx.moveTo(x, y); started = true; }
      else { ctx.lineTo(x, y); }
    }
    ctx.stroke();

    // the dots (estimated dots are hollow with an amber ring)
    for (var d = 0; d < data.length; d++) {
      if (data[d] === null || data[d] === undefined || isNaN(data[d])) { continue; }
      var dx = left + band * d + band / 2;
      var dy = yOf(data[d]);
      var isEst = !!(spec.series[s].est && spec.series[s].est[d]);
      ctx.beginPath();
      ctx.arc(dx, dy, isEst ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isEst ? theme.background : color;
      ctx.fill();
      if (isEst) {
        ctx.strokeStyle = theme.estimate;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
  }
}

function drawDoughnut(ctx, W, H, spec, theme, hits) {
  var values = spec.series[0].data;
  var total = 0;
  for (var i = 0; i < values.length; i++) {
    if (values[i] > 0) { total += values[i]; }
  }
  if (total === 0) {
    ctx.fillStyle = theme.muted;
    ctx.font = '400 13px ' + CHART_FONT;
    ctx.textAlign = 'center';
    ctx.fillText('No data to chart yet', W / 2, H / 2);
    return;
  }

  var narrow = W < 460;                              // phones: key goes below the ring
  var keyWidth = narrow ? 0 : Math.min(190, W * 0.4);
  var keyHeight = narrow ? Math.ceil(values.length / 2) * 17 + 6 : 0;
  var diameter = Math.min(W - keyWidth - 20, H - keyHeight - 16);
  var outer = diameter / 2;
  var inner = outer * 0.62;
  var cx = narrow ? W / 2 : (W - keyWidth) / 2;
  var cy = 8 + outer;

  var angle = -Math.PI / 2;
  for (var j = 0; j < values.length; j++) {
    if (!(values[j] > 0)) { continue; }
    var end = angle + (values[j] / total) * Math.PI * 2;
    var color = theme.colors[j % theme.colors.length];
    ctx.beginPath();
    ctx.arc(cx, cy, outer, angle, end);
    ctx.arc(cx, cy, inner, end, angle, true);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = theme.background;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    hits.arcs.push({
      cx: cx, cy: cy, inner: inner, outer: outer, start: angle, end: end, label: spec.labels[j],
      items: [{ name: spec.labels[j], color: color, est: false, note: null,
        text: formatByType(values[j], spec.valueType) + ' (' + formatAverage(values[j] / total * 100) + '%)' }]
    });
    angle = end;
  }

  if (spec.centerValue) {
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.text;
    ctx.font = '700 ' + Math.max(14, Math.min(24, inner / 2.2)) + 'px ' + CHART_FONT;
    ctx.fillText(spec.centerValue, cx, cy + 2);
    ctx.fillStyle = theme.muted;
    ctx.font = '400 11px ' + CHART_FONT;
    ctx.fillText(spec.centerLabel || '', cx, cy + 18);
  }

  // the colour key
  ctx.font = '400 11px ' + CHART_FONT;
  ctx.textAlign = 'left';
  for (var k = 0; k < spec.labels.length; k++) {
    var kx, ky;
    if (narrow) {
      kx = 8 + (k % 2) * (W / 2);
      ky = cy + outer + 20 + Math.floor(k / 2) * 17;
    } else {
      kx = W - keyWidth + 4;
      ky = 22 + k * 17;
      if (ky > H - 4) { continue; }
    }
    var percent = values[k] > 0 ? Math.round(values[k] / total * 100) : 0;
    ctx.fillStyle = theme.colors[k % theme.colors.length];
    ctx.fillRect(kx, ky - 9, 10, 10);
    ctx.fillStyle = theme.muted;
    var keyText = spec.labels[k] + ' · ' + percent + '%';
    ctx.fillText(shortenText(ctx, keyText, (narrow ? W / 2 : keyWidth) - 24), kx + 15, ky);
  }
}

// how tall a doughnut chart should be
function doughnutHeight(W, labelCount) {
  if (W < 460) {
    return Math.min(W, 300) + Math.ceil(labelCount / 2) * 17;
  }
  return Math.max(200, Math.min(260, W * 0.42));
}

// ---------------------------------------------------------------------
// CHARTS ON THE PAGE
// chartCard() returns the HTML of a card. paintAllCharts() draws them.
// ---------------------------------------------------------------------
function chartCard(id, title, controlsHtml, spec, extraHtml) {
  pageCharts.push({ id: id, spec: spec });
  var html = '';
  html += '<section class="card chart-card">';
  html += '  <div class="card-head"><h3>' + esc(title) + '</h3><div class="chart-controls">' + (controlsHtml || '') + '</div></div>';
  html += '  <div class="chart-body"><div class="chart" id="wrap_' + id + '">';
  html += '    <canvas id="' + id + '" onpointermove="chartPointer(event, \'' + id + '\')" onpointerdown="chartPointer(event, \'' + id + '\')" onpointerleave="hideChartTip(\'' + id + '\')"></canvas>';
  html += '    <div class="chart-tip" id="tip_' + id + '" hidden></div>';
  html += '  </div></div>';
  html += (extraHtml || '');
  html += '</section>';
  return html;
}

function paintAllCharts() {
  for (var i = 0; i < pageCharts.length; i++) {
    paintChart(pageCharts[i].id, pageCharts[i].spec);
  }
}

function paintChart(id, spec) {
  var canvas = $(id);
  var wrap = $('wrap_' + id);
  if (!canvas || !wrap) { return; }
  var W = Math.floor(wrap.clientWidth) || 300;
  var H = 270;
  if (spec.type === 'doughnut') {
    H = doughnutHeight(W, spec.labels.length);
  }
  var ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  var ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, W, H);
  chartHits[id] = drawChart(ctx, W, H, spec, LIGHT_THEME);
  chartHits[id].width = W;
}

// ---------------------------------------------------------------------
// HOVER / TAP TEXT
// ---------------------------------------------------------------------
function chartPointer(event, id) {
  var hits = chartHits[id];
  var tip = $('tip_' + id);
  var canvas = $(id);
  if (!hits || !tip) { return; }
  var box = canvas.getBoundingClientRect();
  var x = event.clientX - box.left;
  var y = event.clientY - box.top;
  var found = null;

  if (hits.type === 'doughnut') {
    for (var a = 0; a < hits.arcs.length; a++) {
      var arc = hits.arcs[a];
      var dx = x - arc.cx;
      var dy = y - arc.cy;
      var distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < arc.inner || distance > arc.outer) { continue; }
      var angle = Math.atan2(dy, dx);
      while (angle < -Math.PI / 2) { angle += Math.PI * 2; }
      if (angle >= arc.start && angle <= arc.end) { found = arc; }
    }
  } else if (hits.plot && y >= hits.plot.top && y <= hits.plot.bottom) {
    for (var c = 0; c < hits.columns.length; c++) {
      if (x >= hits.columns[c].x0 && x < hits.columns[c].x1) { found = hits.columns[c]; }
    }
  }

  if (!found || found.items.length === 0) {
    tip.hidden = true;
    return;
  }
  var html = '<strong>' + esc(found.label) + '</strong>';
  for (var i = 0; i < found.items.length; i++) {
    var item = found.items[i];
    html += '<div class="tt-row"><i style="background:' + item.color + '"></i><span>';
    if (hits.type !== 'doughnut' && item.name) { html += esc(item.name) + ': '; }
    html += esc(item.text) + '</span>';
    if (item.est) { html += '<b class="tt-est">Estimated</b>'; }
    html += '</div>';
    if (item.note) { html += '<div class="tt-sub">' + esc(item.note) + '</div>'; }
  }
  tip.innerHTML = html;
  tip.hidden = false;
  var left = Math.min(Math.max(4, x + 12), Math.max(4, hits.width - tip.offsetWidth - 4));
  var topPos = Math.max(0, y - tip.offsetHeight - 10);
  tip.style.left = left + 'px';
  tip.style.top = topPos + 'px';
}

function hideChartTip(id) {
  var tip = $('tip_' + id);
  if (tip) { tip.hidden = true; }
}
