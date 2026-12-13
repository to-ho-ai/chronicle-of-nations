/* Chronicle of Nations — ui.js
   Input, camera, panels and screens. Talks to Engine for rules and Render for pictures.
   Built from the parts in src/ui/ by tools/build.js: edit those, then run  node tools/build.js
*/
(function () {
  'use strict';
  var E = Engine, R = RULES, U = R.UNITS, B = R.BUILDINGS;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('map'), ctx = cv.getContext('2d'), mini = $('mini');
  var view = { cx: 0, cy: 0, z: 1.1, W: 0, H: 0, dpr: 1 }, camT = null;
  var me = 0, started = false, sel = null, hover = null, info = null, vis = null;
  var dirty = true, miniDirty = true, lastDraw = 0, inputLock = false, gotoMode = false;
  var group = false, rallyFor = null, distPick = null, overlay = null, multi = [], undoSnap = null, evCount = 0, sizesBefore = null, ovCache = null;
  var skipped = {}, pathPrev = null, pathAttack = false, pendingTap = null, nextTimer = 0;
  var queue = [], modalQueue = [], modalOpen = false, modalOnClose = null, overShown = false;
  var SAVE = 'chronicle-of-nations-save-v1';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function myCiv() { return E.civ(me); }
  function idx(x, y) { return E.idx(x, y); }

