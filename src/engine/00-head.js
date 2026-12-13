/* Chronicle of Nations — engine.js
   Game state and rules. No DOM, no drawing: render.js and ui.js read this state.
   Built from the parts in src/engine/ by tools/build.js: edit those, then run  node tools/build.js
*/
var Engine = (function () {
  'use strict';
  var R = RULES, T = R.TERRAIN, U = R.UNITS, B = R.BUILDINGS;
  // unique buildings carry the culture of the building they replace; wonders without a value get the default
  for (var bk in B) { if (B[bk].replaces && B[bk].cult == null) B[bk].cult = B[B[bk].replaces].cult || 0; if (B[bk].wonder && B[bk].cult == null) B[bk].cult = R.CULTURE.wonder; }
  var TECH = {};
  R.TECHS.forEach(function (t) { TECH[t.id] = t; });

  var S = null;            // the whole game state (serialisable)
  var cmap = {};           // city id -> city (rebuilt, not saved)
  var listeners = [];

  var DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
  var RAD = [];            // city work radius: 21-tile "fat cross"
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
    RAD.push([dx, dy]);
  }

