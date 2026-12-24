// =====================================================================
// tour.js  -  the guided first bill
//
// The tour does not just explain. It walks the person through doing it:
//   1. tap New Reading
//   2. create the reading
//   3. add a customer
//   4. type the current reading
//   5. download the whole reading as one PNG (all customers)
// Each step highlights the right button and WAITS for the real action.
// When the action is done, the tour moves to the next step by itself.
// =====================================================================

var TOUR_KEY = 'mrb99_tour_done';
var tourIndex = -1;            // -1 = welcome screen, 0... = the real steps
var tourTimer = null;
var tourSessionId = '';        // the reading created during the tour
var tourDownloaded = false;    // becomes true when a PNG is downloaded or shared
var tourLastScroll = '';

// ---------------------------------------------------------------------
// helper: find things on the page
// ---------------------------------------------------------------------
function tourVisible(element) {
  return element && element.offsetParent !== null;
}

// the menu link that is really visible (side menu on computer, bottom menu on phone)
function findVisibleMenuItem(menuName) {
  var links = document.querySelectorAll('[data-menu="' + menuName + '"]');
  for (var i = 0; i < links.length; i++) {
    if (tourVisible(links[i])) { return links[i]; }
  }
  return null;
}

// find a button by the words written on it, inside some part of the page
function findButtonByText(areaSelector, text) {
  var buttons = document.querySelectorAll(areaSelector + ' button');
  for (var i = 0; i < buttons.length; i++) {
    if (buttons[i].textContent.replace(/^\s+|\s+$/g, '') === text && tourVisible(buttons[i])) {
      return buttons[i];
    }
  }
  return null;
}

function tourSession() {
  return tourSessionId ? findSession(tourSessionId) : null;
}

// ---------------------------------------------------------------------
// THE STEPS
//   title / text : what the person reads
//   target()     : the button or box to light up (null = not on screen)
//   done()       : true when the person has done what was asked
//   goTo()       : takes them to the right screen (for the "Take me there" button)
// ---------------------------------------------------------------------
var tourSteps = [
  {
    title: 'Tap "New Reading"',
    text: 'A reading is one billing month, for example January. Tap the highlighted button to start your first one.',
    target: function () { return findVisibleMenuItem('new'); },
    done: function () { return location.hash === '#/new' || location.hash.indexOf('#/session/') === 0; },
    goTo: null
  },
  {
    title: 'Create your reading',
    text: 'We suggested a name for you. You can keep it or type your own, then press "Create reading". It starts at ₦250 per unit.',
    target: function () { return findButtonByText('.form-actions', 'Create reading'); },
    done: function () { return /^#\/session\/[^\/]+$/.test(location.hash); },
    goTo: function () { goTo('/new'); }
  },
  {
    title: 'Add your first customer',
    text: 'Type a name and the previous meter reading. You can also type the current reading now. Example: Ada, 1000, 1150. Then press "Add".',
    target: function () { return $('addName') ? $('addName').parentNode.parentNode.parentNode : null; },
    done: function () { var s = tourSession(); return s !== null && s.records.length > 0; },
    goTo: function () { if (tourSessionId) { goTo('/session/' + tourSessionId); } else { goTo('/new'); } }
  },
  {
    title: 'Type the current reading',
    text: 'Type the meter\'s current reading in the highlighted box and press Enter. The units used and the bill appear straight away.',
    target: function () {
      var boxes = document.querySelectorAll('.cell-input');
      for (var i = 0; i < boxes.length; i++) {
        if (boxes[i].value === '' && tourVisible(boxes[i])) { return boxes[i]; }
      }
      return null;
    },
    done: function () {
      var s = tourSession();
      if (!s) { return false; }
      for (var i = 0; i < s.records.length; i++) {
        if (s.records[i].curr !== null) { return true; }
      }
      return false;
    },
    goTo: function () { if (tourSessionId) { goTo('/session/' + tourSessionId); } }
  },
  {
    title: 'Download your reading as a PNG',
    text: 'Press "Download PNG" at the top. It saves ONE picture with all your customers and their bills. Press "Share" instead to send it on WhatsApp.',
    target: function () { return findButtonByText('.head-actions', 'Download PNG'); },
    done: function () { return tourDownloaded; },
    goTo: function () { if (tourSessionId) { goTo('/session/' + tourSessionId); } }
  }
];

// ---------------------------------------------------------------------
// START, STOP
// ---------------------------------------------------------------------
function startTour() {
  closeModal();
  endTour(false);
  tourIndex = -1;                 // welcome screen first
  tourSessionId = '';
  tourDownloaded = false;
  tourLastScroll = '';

  var holder = document.createElement('div');
  holder.id = 'tourHolder';
  holder.innerHTML = '<div id="tourLayer"></div><div id="tourSpot"></div><div id="tourBox" role="dialog" aria-label="MRB99 guided tour"></div>';
  document.body.appendChild(holder);
  window.addEventListener('resize', tourTick);
  tourTimer = setInterval(tourTick, 300);
  showTourStep();
}

function endTour(markDone) {
  var holder = $('tourHolder');
  if (holder) { holder.parentNode.removeChild(holder); }
  clearInterval(tourTimer);
  tourTimer = null;
  window.removeEventListener('resize', tourTick);
  if (markDone) { localStorage.setItem(TOUR_KEY, '1'); }
}

function tourSkip() {
  endTour(true);
}

function tourBegin() {                 // the "Start" button on the welcome screen
  tourIndex = 0;
  showTourStep();
}

function tourFinish() {                // the "Finish" button on the last screen
  endTour(true);
  closeModal();
  goTo('/dashboard');
}

function tourTakeMeThere() {
  var step = tourSteps[tourIndex];
  if (step && step.goTo) { step.goTo(); }
}

// ---------------------------------------------------------------------
// DRAW THE TEXT BOX FOR THE CURRENT STEP
// ---------------------------------------------------------------------
function showTourStep() {
  var box = $('tourBox');
  if (!box) { return; }
  var total = tourSteps.length;
  var html = '';

  if (tourIndex === -1) {
    html += '<img class="tour-cover" src="cover.jpg" alt="MRB99 - Making meter reading easier">';
    html += '<div class="tour-count">Guided tour · about 1 minute</div>';
    html += '<h3>Let\'s make your first bill</h3>';
    html += '<p>We will create a reading, add a customer and download all your bills as one PNG picture. Just follow the highlighted button each time.</p>';
    html += '<div class="tour-buttons"><button class="btn ghost sm" onclick="tourSkip()">Skip</button><span class="tour-spacer"></span>';
    html += '<button class="btn primary sm" onclick="tourBegin()">Start</button></div>';
  } else if (tourIndex >= total) {
    html += '<div class="tour-count">All done</div>';
    html += '<h3>You made your first bill!</h3>';
    html += '<p>Next month, press New Reading and choose "Start from existing reading". Your customers come across and last month\'s current readings become the new previous readings. To send one customer their own bill, press "Bill" on their row. Use Data Management now and then to download a backup.</p>';
    html += '<div class="tour-buttons"><span class="tour-spacer"></span><button class="btn primary sm" onclick="tourFinish()">Finish</button></div>';
  } else {
    var step = tourSteps[tourIndex];
    html += '<div class="tour-count">Step ' + (tourIndex + 1) + ' of ' + total + '</div>';
    html += '<h3>' + esc(step.title) + '</h3>';
    html += '<p>' + esc(step.text) + '</p>';
    html += '<div class="tour-buttons"><button class="btn ghost sm" onclick="tourSkip()">Skip tour</button><span class="tour-spacer"></span>';
    html += '<span id="tourLost"></span></div>';
  }
  box.innerHTML = html;
  tourTick();
}

// ---------------------------------------------------------------------
// RUNS EVERY 0.3 SECONDS: moves forward when the step is done,
// and keeps the highlight on the right button
// ---------------------------------------------------------------------
function tourTick() {
  if (!$('tourBox')) { return; }

  // remember the reading that is created during the tour
  var match = /^#\/session\/([^\/]+)$/.exec(location.hash);
  if (match && tourIndex >= 1 && tourSessionId === '') { tourSessionId = match[1]; }

  // move forward while the current step is already done
  if (tourIndex >= 0 && tourIndex < tourSteps.length && tourSteps[tourIndex].done()) {
    tourIndex++;
    while (tourIndex < tourSteps.length && tourSteps[tourIndex].done()) { tourIndex++; }
    showTourStep();
    return;
  }

  var target = null;
  if (tourIndex >= 0 && tourIndex < tourSteps.length) {
    target = tourSteps[tourIndex].target();
  }
  placeTour(target);
}

// the spotlight around the target, and the box above or below it
function placeTour(target) {
  var spot = $('tourSpot');
  var box = $('tourBox');
  var layer = $('tourLayer');
  var screenWidth = window.innerWidth;
  var screenHeight = window.innerHeight;
  var isPhone = screenWidth < 900;

  // box width and horizontal position
  var boxWidth = Math.min(380, screenWidth - 24);
  box.style.width = boxWidth + 'px';
  box.style.left = isPhone ? ((screenWidth - boxWidth) / 2) + 'px' : 'auto';
  box.style.right = isPhone ? 'auto' : '20px';

  if (!target) {
    // nothing to point at: dim the page and show the box in the middle
    spot.style.display = 'none';
    layer.className = 'tour-dim';
    box.style.top = Math.max(12, (screenHeight - box.offsetHeight) / 3) + 'px';
    box.style.bottom = 'auto';
    if (!isPhone) { box.style.left = ((screenWidth - boxWidth) / 2) + 'px'; box.style.right = 'auto'; }
    showLostButton(tourIndex >= 0 && tourIndex < tourSteps.length);
    return;
  }

  layer.className = '';
  showLostButton(false);

  // make sure the target is on screen (only once for each step, so we never fight the user's scrolling)
  var key = tourIndex + ':' + (target.id || target.className);
  var firstTime = (tourLastScroll !== key);
  var rect = target.getBoundingClientRect();
  if (firstTime) {
    tourLastScroll = key;
    if (rect.top < 60 || rect.bottom > screenHeight - 90) {
      target.scrollIntoView({ block: 'center' });
      rect = target.getBoundingClientRect();
    }
  }

  // tall target or target in the lower half: text box at the top. Otherwise at the bottom.
  var middle = rect.top + rect.height / 2;
  var boxAtTop = (rect.height > screenHeight * 0.45) || (middle >= screenHeight / 2);
  if (boxAtTop) {
    box.style.bottom = 'auto';
    box.style.top = '12px';
    // slide the page so the target starts just under the text box
    var neededTop = box.offsetHeight + 24;
    if (firstTime && rect.top < neededTop) {
      window.scrollBy(0, rect.top - neededTop);
      rect = target.getBoundingClientRect();
    }
  } else {
    box.style.top = 'auto';
    box.style.bottom = (isPhone ? 76 : 20) + 'px';
  }

  spot.style.display = 'block';
  spot.style.left = (rect.left - 4) + 'px';
  spot.style.top = (rect.top - 4) + 'px';
  spot.style.width = (rect.width + 8) + 'px';
  spot.style.height = (rect.height + 8) + 'px';
}

// when the button to press is not on this screen, offer a way back
function showLostButton(show) {
  var holder = $('tourLost');
  if (!holder) { return; }
  var step = tourSteps[tourIndex];
  if (show && step && step.goTo) {
    if (holder.innerHTML === '') {
      holder.innerHTML = '<button class="btn primary sm" onclick="tourTakeMeThere()">Take me there</button>';
    }
  } else {
    holder.innerHTML = '';
  }
}

// start by itself, but only for someone who has no readings yet
function startTourIfFirstVisit() {
  if (!localStorage.getItem(TOUR_KEY) && data.sessions.length === 0) {
    setTimeout(startTour, 700);
  }
}
