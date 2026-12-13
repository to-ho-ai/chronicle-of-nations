/* Chronicle of Nations — render.js
   All art is drawn in code into cached sprites, then blitted to an isometric map.
   To use real artwork later, replace the sprite factories (baseSprite, decorSprite,
   specialSprite, unitSprite, citySprite) with functions that return loaded images
   of the same size and anchor. Nothing else needs to change.
   Built from the parts in src/render/ by tools/build.js: edit those, then run  node tools/build.js
*/
var Render = (function () {
  'use strict';
  var TW = 64, TH = 32, SS = 2;
  var R = RULES, T = R.TERRAIN, U = R.UNITS;
  var cache = {};

