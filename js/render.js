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

  /* ---------- small drawing helpers ---------- */
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS; var x = c.getContext('2d'); x.scale(SS, SS); c.lw = w; c.lh = h; return [c, x]; }
  function prng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function shade(hex, a) { var c = rgb(hex), t = a < 0 ? 0 : 255, p = Math.abs(a); return '#' + c.map(function (v) { var n = Math.max(0, Math.min(255, Math.round(v + (t - v) * p))); return (n < 16 ? '0' : '') + n.toString(16); }).join(''); }
  function lum(hex) { var c = rgb(hex); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function dia(x, cx, cy, w, h) { x.beginPath(); x.moveTo(cx, cy - h / 2); x.lineTo(cx + w / 2, cy); x.lineTo(cx, cy + h / 2); x.lineTo(cx - w / 2, cy); x.closePath(); }
  function poly(x, pts) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); }
  function line(x, a, b, c, d) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  function circ(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); }
  function rrect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function dim(c) {
    if (c._dim) return c._dim;
    var d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
    var x = d.getContext('2d'); x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(14,18,28,0.5)'; x.fillRect(0, 0, d.width, d.height);
    d.lw = c.lw; d.lh = c.lh; c._dim = d; return d;
  }

  var GROUND = { grass: '#78a444', plains: '#b8a95a', desert: '#e2cb8c', tundra: '#a8ae9e', forest: '#5f8f3c', hills: '#93a35c', mountains: '#958d77', ocean: '#1f5579', shallow: '#3a8fae', jungle: '#3f7a2e', swamp: '#5e7a52', glacier: '#e4ecef' };

  /* ---------- terrain: flat ground (64x32, centre 32,16) ---------- */
  function baseSprite(t, v, shallow) {
    var key = 'b' + t + v + (shallow ? 's' : '');
    if (cache[key]) return cache[key];
    var o = mk(64, 32), c = o[0], x = o[1], r = prng(hash(key));
    var col = t === 'ocean' ? (shallow ? GROUND.shallow : GROUND.ocean) : GROUND[t];
    dia(x, 32, 16, 65, 33); x.save(); x.clip();
    var g = x.createLinearGradient(0, 0, 0, 32); g.addColorStop(0, shade(col, 0.06)); g.addColorStop(1, shade(col, -0.08));
    x.fillStyle = g; x.fillRect(0, 0, 64, 32);
    for (var i = 0; i < 46; i++) {
      x.fillStyle = shade(col, (r() - 0.5) * 0.26); x.globalAlpha = 0.55;
      x.fillRect(r() * 64, r() * 32, 1 + r() * 2.2, 0.8 + r());
    }
    x.globalAlpha = 1;
    if (t === 'grass' || t === 'forest' || t === 'hills') {
      x.strokeStyle = shade(col, 0.22); x.lineWidth = 0.7;
      for (i = 0; i < 14; i++) { var px = 8 + r() * 48, py = 5 + r() * 22; line(x, px, py, px - 1, py - 2.2); line(x, px, py, px + 1, py - 2.4); }
    } else if (t === 'plains') {
      x.strokeStyle = shade(col, 0.2); x.lineWidth = 0.6;
      for (i = 0; i < 9; i++) { px = 8 + r() * 46; py = 6 + r() * 20; line(x, px, py, px + 5 + r() * 4, py + 2.5); }
    } else if (t === 'desert') {
      x.strokeStyle = shade(col, -0.13); x.lineWidth = 0.9;
      for (i = 0; i < 4; i++) { px = 8 + r() * 36; py = 8 + r() * 16; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 8, py - 4, px + 16, py + 1); x.stroke(); }
    } else if (t === 'tundra') {
      for (i = 0; i < 6; i++) { x.fillStyle = r() < 0.5 ? '#c9cdbf' : '#8c9480'; x.beginPath(); x.ellipse(10 + r() * 44, 6 + r() * 20, 3 + r() * 3, 1.4 + r(), 0, 0, 7); x.fill(); }
    } else if (t === 'mountains') {
      x.fillStyle = 'rgba(60,55,45,.25)'; for (i = 0; i < 8; i++) x.fillRect(r() * 64, r() * 32, 2, 1);
    } else if (t === 'swamp') {
      for (i = 0; i < 7; i++) { x.fillStyle = 'rgba(50,90,100,.55)'; x.beginPath(); x.ellipse(8 + r() * 48, 6 + r() * 20, 3 + r() * 5, 1.2 + r() * 1.5, 0, 0, 7); x.fill(); }
      x.strokeStyle = '#3e5a2e'; x.lineWidth = 0.8; for (i = 0; i < 16; i++) { px = 6 + r() * 52; py = 6 + r() * 22; line(x, px, py, px - 0.6, py - 3.5); line(x, px + 1, py, px + 1.6, py - 3); }
    } else if (t === 'glacier') {
      x.strokeStyle = 'rgba(140,170,190,.6)'; x.lineWidth = 0.7; for (i = 0; i < 6; i++) { px = 6 + r() * 44; py = 5 + r() * 22; line(x, px, py, px + 6 + r() * 8, py + (r() - 0.5) * 4); }
      x.fillStyle = 'rgba(255,255,255,.7)'; for (i = 0; i < 10; i++) x.fillRect(r() * 64, r() * 32, 2, 1);
    } else if (t === 'jungle') {
      x.fillStyle = 'rgba(20,60,20,.3)'; for (i = 0; i < 18; i++) { x.beginPath(); x.ellipse(r() * 64, r() * 32, 2, 1, 0, 0, 7); x.fill(); }
    } else if (t === 'ocean') {
      x.strokeStyle = 'rgba(255,255,255,' + (shallow ? 0.22 : 0.13) + ')'; x.lineWidth = 0.8;
      for (i = 0; i < 4; i++) { px = 10 + r() * 40; py = 7 + r() * 18; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 3, py - 1.6, px + 6, py); x.quadraticCurveTo(px + 9, py + 1.6, px + 12, py); x.stroke(); }
    }
    x.restore();
    cache[key] = c; return c;
  }

  /* beach strip along an edge facing water; dir 0=E 1=S 2=W 3=N */
  var EDGE = [[32, 0, 0, 16], [0, 16, -32, 0], [-32, 0, 0, -16], [0, -16, 32, 0]];
  function beachSprite(d) {
    var key = 'beach' + d; if (cache[key]) return cache[key];
    var o = mk(64, 32), c = o[0], x = o[1], e = EDGE[d], k = 0.2;
    poly(x, [32 + e[0], 16 + e[1], 32 + e[2], 16 + e[3], 32 + e[2] * (1 - k), 16 + e[3] * (1 - k), 32 + e[0] * (1 - k), 16 + e[1] * (1 - k)]);
    x.fillStyle = '#e6d59c'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 0.9; line(x, 32 + e[0], 16 + e[1], 32 + e[2], 16 + e[3]);
    cache[key] = c; return c;
  }
  /* earth face under land that meets water to the south (E or S edge). 64x40, centre 32,16 */
  function cliffSprite(d) {
    var key = 'cliff' + d; if (cache[key]) return cache[key];
    var o = mk(64, 40), c = o[0], x = o[1], e = EDGE[d], h = 6;
    poly(x, [32 + e[0], 16 + e[1], 32 + e[2], 16 + e[3], 32 + e[2], 16 + e[3] + h, 32 + e[0], 16 + e[1] + h]);
    x.fillStyle = d === 0 ? '#6c5236' : '#8a6a45'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1; line(x, 32 + e[0], 16 + e[1] + h, 32 + e[2], 16 + e[3] + h);
    cache[key] = c; return c;
  }

  /* ---------- tile improvements ---------- */
  function farmSprite() {
    if (cache.farm) return cache.farm;
    var o = mk(64, 32), c = o[0], x = o[1];
    // a patchwork of ploughed fields: golden and green crop rows, with a ditch and hedges round the edge
    dia(x, 32, 16, 54, 27); x.save(); x.clip();
    x.fillStyle = 'rgba(120,96,48,.55)'; x.fillRect(0, 0, 64, 32);
    for (var k = -8; k < 10; k++) {
      x.strokeStyle = k % 2 ? 'rgba(232,200,92,.95)' : 'rgba(118,168,56,.95)'; x.lineWidth = 2.3;
      line(x, 32 + k * 4.2 - 22, 16 - 11, 32 + k * 4.2 + 22, 16 + 11);
    }
    x.strokeStyle = 'rgba(90,64,30,.55)'; x.lineWidth = 0.9; line(x, 32 - 27, 16, 32 + 27, 16);
    x.restore();
    x.strokeStyle = '#4f9fcf'; x.lineWidth = 1.6; line(x, 32 - 27, 16, 32, 16 + 13.5);
    x.strokeStyle = 'rgba(52,84,30,.95)'; x.lineWidth = 1.4; dia(x, 32, 16, 54, 27); x.stroke();
    cache.farm = c; return c;
  }
  function hutSprite() {
    if (cache.hut) return cache.hut;
    var o = mk(40, 36), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(20, 30, 15, 4.5, 0, 0, 7); x.fill();
    [[12, 27, 7, '#b98d55'], [27, 25, 6, '#a77c48'], [20, 31, 8, '#c59a60']].forEach(function (h) {
      var cx = h[0], cy = h[1], r = h[2];
      x.fillStyle = shade(h[3], -0.15); x.fillRect(cx - r * 0.75, cy - r * 0.9, r * 1.5, r * 0.9);
      poly(x, [cx - r, cy - r * 0.8, cx, cy - r * 2, cx + r, cy - r * 0.8]); x.fillStyle = '#d8b46a'; x.fill();
      poly(x, [cx, cy - r * 2, cx + r, cy - r * 0.8, cx + r * 0.2, cy - r * 0.8]); x.fillStyle = '#b8924d'; x.fill();
      x.fillStyle = '#3a2a1c'; x.fillRect(cx - 1.4, cy - r * 0.6, 2.8, r * 0.6);
    });
    x.fillStyle = 'rgba(150,150,150,.6)'; circ(x, 24, 8, 2); x.fill(); circ(x, 22, 4.5, 2.6); x.fill();
    cache.hut = c; return c;
  }
  /* a barbarian camp: a ring of stakes around hide tents, a fire and a skull banner */
  function campSprite() {
    if (cache.camp) return cache.camp;
    var o = mk(48, 40), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(24, 32, 20, 6.5, 0, 0, 7); x.fill();
    x.fillStyle = '#5a4430'; x.beginPath(); x.ellipse(24, 31, 18, 5.5, 0, 0, 7); x.fill();
    function stakes(back) {
      for (var k = 0; k < 18; k++) {
        var a = Math.PI * 2 * k / 18, sx = 24 + Math.cos(a) * 18, sy = 30 + Math.sin(a) * 6.5;
        if ((Math.sin(a) < 0) !== back) continue;
        var hgt = back ? 8 : 5;
        x.fillStyle = k % 2 ? '#6b4a2a' : '#7d5733'; x.fillRect(sx - 1.1, sy - hgt, 2.2, hgt);
        poly(x, [sx - 1.1, sy - hgt, sx, sy - hgt - 2.5, sx + 1.1, sy - hgt]); x.fill();
      }
    }
    stakes(true);
    [[15, 30, 8, '#9a7a52'], [31, 29, 7, '#86653f']].forEach(function (h) {
      var cx = h[0], cy = h[1], r = h[2];
      poly(x, [cx - r, cy, cx, cy - r * 1.7, cx + r, cy]); x.fillStyle = h[3]; x.fill();
      poly(x, [cx, cy - r * 1.7, cx + r, cy, cx + r * 0.25, cy]); x.fillStyle = shade(h[3], -0.25); x.fill();
      x.strokeStyle = '#3a2716'; x.lineWidth = 0.8; line(x, cx - 1.5, cy - r * 1.9, cx + 1.5, cy - r * 1.5); line(x, cx + 1.5, cy - r * 1.9, cx - 1.5, cy - r * 1.5);
      x.fillStyle = '#2a1c12'; poly(x, [cx - 1.6, cy, cx, cy - 3.5, cx + 1.6, cy]); x.fill();
    });
    x.fillStyle = '#ff9a3c'; x.beginPath(); x.ellipse(24, 33, 3, 1.4, 0, 0, 7); x.fill();
    x.fillStyle = '#ffd36a'; poly(x, [22, 33, 24, 28, 26, 33]); x.fill();
    x.fillStyle = 'rgba(120,120,120,.55)'; circ(x, 25, 24, 1.8); x.fill(); circ(x, 23.5, 20.5, 2.4); x.fill();
    x.strokeStyle = '#3a2716'; x.lineWidth = 1; line(x, 38, 31, 38, 8);
    x.fillStyle = '#7a1f17'; poly(x, [38, 8, 47, 10.5, 38, 15]); x.fill();
    x.fillStyle = '#efe6d2'; circ(x, 41.5, 11, 1.7); x.fill(); x.fillStyle = '#7a1f17'; x.fillRect(40.6, 10.6, 0.8, 0.8); x.fillRect(41.9, 10.6, 0.8, 0.8);
    stakes(false);
    cache.camp = c; return c;
  }
  /* natural wonders: one hand-drawn picture per kind of landform, on a 64x56 canvas centred on the tile */
  function nwSprite(k) {
    var key = 'nw' + k; if (cache[key]) return cache[key];
    var N = RULES.NATURAL[k], o = mk(64, 56), c = o[0], x = o[1], art = N.art;
    var g = x.createRadialGradient(32, 44, 2, 32, 44, 30); g.addColorStop(0, 'rgba(255,230,140,.45)'); g.addColorStop(1, 'rgba(255,230,140,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(32, 44, 30, 11, 0, 0, 7); x.fill();
    function snow(px) { x.fillStyle = '#f4f7fb'; poly(x, px); x.fill(); }
    if (art === 'peak') {
      var tall = k === 'everest';
      poly(x, [6, 48, tall ? 30 : 26, tall ? 4 : 12, 58, 48]); x.fillStyle = '#6d6a66'; x.fill();
      poly(x, [tall ? 30 : 26, tall ? 4 : 12, 58, 48, 34, 48]); x.fillStyle = '#504c49'; x.fill();
      snow(tall ? [22, 18, 30, 4, 38, 17, 34, 15, 30, 19, 26, 16] : [19, 23, 26, 12, 34, 22, 30, 20, 26, 24, 22, 21]);
      if (k === 'kilimanjaro') { x.fillStyle = '#6f8f45'; poly(x, [2, 50, 14, 38, 50, 38, 62, 50]); x.fill(); }
      poly(x, [36, 48, 46, 30, 62, 48]); x.fillStyle = '#5d5955'; x.fill();
    } else if (art === 'cone') {
      poly(x, [4, 48, 25, 12, 39, 12, 60, 48]); x.fillStyle = '#5a6a86'; x.fill();
      poly(x, [32, 12, 39, 12, 60, 48, 36, 48]); x.fillStyle = '#46546d'; x.fill();
      snow([20, 21, 25, 12, 39, 12, 44, 21, 40, 19, 36, 23, 32, 19, 28, 23, 24, 19]);
      x.fillStyle = '#e3a7b4'; [[10, 44], [16, 42], [50, 43], [56, 45]].forEach(function (p) { circ(x, p[0], p[1], 3); x.fill(); });
    } else if (art === 'horn') {
      var twin = k === 'paine';
      poly(x, [8, 48, twin ? 20 : 26, twin ? 14 : 6, twin ? 28 : 34, twin ? 20 : 14, 40, 48]); x.fillStyle = twin ? '#8a7a6a' : '#6c6863'; x.fill();
      poly(x, [twin ? 28 : 26, 48, twin ? 38 : 30, twin ? 8 : 6, 56, 48]); x.fillStyle = twin ? '#6f6153' : '#4f4c48'; x.fill();
      snow(twin ? [18, 18, 20, 14, 23, 17] : [22, 14, 26, 6, 31, 12, 28, 11]); snow(twin ? [35, 13, 38, 8, 41, 13] : [27, 10, 30, 6, 33, 13]);
      if (twin) { x.fillStyle = '#5fa9c9'; x.beginPath(); x.ellipse(32, 50, 20, 3.5, 0, 0, 7); x.fill(); }
    } else if (art === 'volcano') {
      x.fillStyle = '#2f2a27'; poly(x, [10, 48, 26, 20, 38, 20, 54, 48]); x.fill();
      x.fillStyle = '#ff6a2a'; poly(x, [26, 20, 38, 20, 34, 26, 30, 26]); x.fill();
      x.strokeStyle = '#ff8b3d'; x.lineWidth = 1.5; line(x, 31, 24, 27, 36); line(x, 34, 25, 38, 34);
      x.fillStyle = 'rgba(160,160,160,.75)'; [[32, 14, 6], [27, 8, 5], [35, 4, 4]].forEach(function (p) { circ(x, p[0], p[1], p[2]); x.fill(); });
      x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(32, 49, 24, 3, 0, 0, 7); x.fill();
    } else if (art === 'reef') {
      x.fillStyle = '#4fd0c8'; x.beginPath(); x.ellipse(32, 42, 26, 10, 0, 0, 7); x.fill();
      [['#ff7a6b', 18, 40], ['#ffb347', 28, 44], ['#d96bd1', 38, 39], ['#ff7a6b', 46, 45], ['#f4e04d', 24, 36], ['#ff9fb2', 40, 47]].forEach(function (r) {
        x.fillStyle = r[0]; for (var i = 0; i < 5; i++) { circ(x, r[1] + Math.cos(i * 1.3) * 3, r[2] + Math.sin(i * 1.3) * 2, 2.2); x.fill(); }
      });
      x.fillStyle = '#ffd34d'; poly(x, [12, 34, 17, 32, 17, 36]); x.fill(); poly(x, [50, 34, 55, 32, 55, 36]); x.fill();
    } else if (art === 'karst') {
      [[14, 20, 9], [26, 10, 10], [40, 16, 9], [51, 26, 7], [33, 26, 7]].forEach(function (p) {
        x.fillStyle = '#b9b3a5'; x.beginPath(); x.moveTo(p[0] - p[2] / 2, 48); x.quadraticCurveTo(p[0] - p[2] / 2 - 2, p[1], p[0], p[1] - 2); x.quadraticCurveTo(p[0] + p[2] / 2 + 2, p[1], p[0] + p[2] / 2, 48); x.fill();
        x.fillStyle = '#4e8a3e'; x.beginPath(); x.ellipse(p[0], p[1], p[2] / 2 + 1, 3, 0, 0, 7); x.fill();
      });
      x.fillStyle = 'rgba(80,170,160,.6)'; x.fillRect(4, 46, 56, 4);
      x.fillStyle = '#8a3b2a'; poly(x, [40, 42, 48, 42, 46, 45, 42, 45]); x.fill(); x.fillStyle = '#e8c27a'; poly(x, [43, 34, 43, 42, 49, 41]); x.fill();
    } else if (art === 'islets') {
      [[18, 40, 10], [42, 36, 12], [32, 47, 7]].forEach(function (p) { x.fillStyle = '#d8c48a'; x.beginPath(); x.ellipse(p[0], p[1], p[2], p[2] / 3, 0, 0, 7); x.fill(); x.fillStyle = '#5c7a3a'; x.beginPath(); x.ellipse(p[0], p[1] - 2, p[2] * 0.7, p[2] / 4, 0, 0, 7); x.fill(); });
      x.fillStyle = '#6b5a3a'; x.beginPath(); x.ellipse(42, 30, 5, 3.5, 0, 0, 7); x.fill(); x.fillStyle = '#7d6b48'; circ(x, 47, 29, 1.8); x.fill();
      x.strokeStyle = '#3f5f2a'; x.lineWidth = 1.2; line(x, 18, 38, 18, 28); x.fillStyle = '#3f7a2a'; poly(x, [18, 28, 12, 30, 18, 27, 24, 30]); x.fill();
    } else if (art === 'mesa') {
      x.fillStyle = '#b5482a'; x.beginPath(); x.moveTo(6, 46); x.quadraticCurveTo(8, 24, 20, 22); x.lineTo(46, 21); x.quadraticCurveTo(58, 24, 59, 46); x.fill();
      x.fillStyle = '#8f3620'; x.beginPath(); x.moveTo(36, 46); x.lineTo(46, 21); x.quadraticCurveTo(58, 24, 59, 46); x.fill();
      x.strokeStyle = 'rgba(80,25,10,.5)'; x.lineWidth = 1; [16, 24, 30].forEach(function (lx) { line(x, lx, 26, lx - 2, 44); });
      x.fillStyle = '#e0b061'; x.fillRect(2, 45, 60, 4);
    } else if (art === 'canyon') {
      ['#c8693a', '#e09a55', '#b4542e', '#d9874a'].forEach(function (col, i) { x.fillStyle = col; x.fillRect(4, 18 + i * 7, 56, 7); });
      x.fillStyle = '#5b2a17'; x.beginPath(); x.moveTo(22, 18); x.lineTo(30, 32); x.lineTo(27, 46); x.lineTo(40, 46); x.lineTo(36, 32); x.lineTo(44, 18); x.fill();
      x.strokeStyle = '#4fa3c9'; x.lineWidth = 2; x.beginPath(); x.moveTo(30, 46); x.quadraticCurveTo(34, 40, 33, 32); x.stroke();
    } else if (art === 'falls') {
      var lush = k === 'iguazu' ? '#2f7a3a' : '#5d8a3a';
      x.fillStyle = lush; x.fillRect(4, 14, 56, 10);
      x.fillStyle = '#6d5a45'; x.fillRect(4, 22, 56, 22);
      var gw = x.createLinearGradient(0, 22, 0, 44); gw.addColorStop(0, '#e9f6ff'); gw.addColorStop(1, '#9fd3f0');
      x.fillStyle = gw; (k === 'iguazu' ? [[8, 8], [20, 7], [32, 9], [46, 8]] : [[10, 44]]).forEach(function (f) { x.fillRect(f[0], 22, f[1], 22); });
      x.fillStyle = '#4f9fd6'; x.fillRect(4, 12, 56, 3);
      x.fillStyle = 'rgba(255,255,255,.75)'; [[14, 45, 7], [30, 46, 8], [48, 45, 7], [22, 40, 4], [40, 41, 4]].forEach(function (m) { circ(x, m[0], m[1], m[2]); x.fill(); });
    } else if (art === 'columns') {
      for (var i = 0; i < 9; i++) {
        var cx2 = 8 + i * 6, h = 10 + ((i * 7) % 5) * 4 + (i < 5 ? i * 2 : (8 - i) * 2), top = 46 - h;
        x.fillStyle = '#3b3f44'; x.fillRect(cx2 - 3, top, 6, h); x.fillStyle = '#5a6067'; poly(x, [cx2 - 3, top, cx2, top - 2, cx2 + 3, top, cx2, top + 2]); x.fill();
      }
      x.fillStyle = 'rgba(90,150,200,.6)'; x.fillRect(40, 44, 22, 5);
    } else if (art === 'terraces') {
      for (var j = 0; j < 4; j++) {
        var yy = 20 + j * 7, ww = 18 + j * 8;
        x.fillStyle = '#f5f2ea'; x.beginPath(); x.ellipse(32, yy + 3, ww, 4.5, 0, 0, 7); x.fill();
        x.fillStyle = '#7fd2e6'; x.beginPath(); x.ellipse(32, yy + 2, ww - 3, 2.6, 0, 0, 7); x.fill();
      }
      x.fillStyle = '#e6e1d3'; x.fillRect(8, 46, 48, 3);
    } else if (art === 'lake') {
      var salt = k === 'deadsea';
      x.fillStyle = salt ? '#d9cfae' : '#5d7a4a'; x.beginPath(); x.ellipse(32, 40, 28, 11, 0, 0, 7); x.fill();
      var lg = x.createLinearGradient(0, 30, 0, 50); lg.addColorStop(0, salt ? '#7fd6d0' : '#3f86b8'); lg.addColorStop(1, salt ? '#4fb0b0' : '#1f5a86');
      x.fillStyle = lg; x.beginPath(); x.ellipse(31, 40, 23, 8, -0.08, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1; [[22, 38, 8], [34, 42, 10], [28, 45, 6]].forEach(function (q) { x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(q[0] + q[2], q[1]); x.stroke(); });
      if (salt) { x.fillStyle = '#f4f1e6'; [[12, 40], [50, 37], [46, 46]].forEach(function (q) { x.beginPath(); x.ellipse(q[0], q[1], 4, 1.6, 0, 0, 7); x.fill(); }); }
      else { x.fillStyle = '#2f5a3a'; [[8, 34], [14, 31], [52, 33], [57, 38]].forEach(function (q) { poly(x, [q[0] - 3, q[1] + 6, q[0], q[1] - 4, q[0] + 3, q[1] + 6]); x.fill(); }); }
    } else if (art === 'saltflat') {
      x.fillStyle = '#f2efe6'; x.beginPath(); x.ellipse(32, 41, 29, 11, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(160,150,130,.55)'; x.lineWidth = 0.8;
      for (var hx = 0; hx < 7; hx++) for (var hy = 0; hy < 3; hy++) { var cx0 = 12 + hx * 7 + (hy % 2) * 3.5, cy0 = 35 + hy * 5; x.beginPath(); for (var a6 = 0; a6 < 6; a6++) { var an = a6 * Math.PI / 3; x.lineTo(cx0 + Math.cos(an) * 3.4, cy0 + Math.sin(an) * 1.8); } x.closePath(); x.stroke(); }
      x.fillStyle = 'rgba(140,190,230,.35)'; x.beginPath(); x.ellipse(36, 40, 12, 3.5, 0, 0, 7); x.fill();
      x.fillStyle = '#8a7a6a'; poly(x, [44, 32, 52, 22, 60, 32]); x.fill();
    } else if (art === 'mounds') {
      [[14, 42, 8], [26, 38, 9], [40, 41, 9], [52, 38, 7], [20, 48, 7], [34, 48, 8], [47, 48, 7], [30, 31, 7]].forEach(function (q) {
        var mg = x.createRadialGradient(q[0] - 2, q[1] - q[2] * 0.8, 1, q[0], q[1] - q[2] * 0.4, q[2]); mg.addColorStop(0, '#b0844a'); mg.addColorStop(1, '#6e4a26');
        x.fillStyle = mg; x.beginPath(); x.ellipse(q[0], q[1] - q[2] * 0.4, q[2], q[2] * 0.75, 0, Math.PI, 0); x.lineTo(q[0] + q[2], q[1]); x.lineTo(q[0] - q[2], q[1]); x.fill();
      });
    } else if (art === 'eye') {
      ['#c89a5a', '#a87a42', '#d8b070', '#9a6a3a', '#e0c088', '#b8864a'].forEach(function (cl, i) { x.fillStyle = cl; x.beginPath(); x.ellipse(32, 40, 28 - i * 4.5, 11 - i * 1.75, 0, 0, 7); x.fill(); });
      x.fillStyle = '#6a4a2a'; x.beginPath(); x.ellipse(32, 40, 2.5, 1.2, 0, 0, 7); x.fill();
    }
    cache[key] = c; return c;
  }
  /* a religion's symbol, drawn in cream on a disc of its colour */
  function relGlyph(glyph, color, size) {
    var key = 'rg' + glyph + color + size; if (cache[key]) return cache[key];
    var o = mk(size, size), c = o[0], x = o[1], k = size / 32;
    x.scale(k, k);
    x.fillStyle = shade(color, -0.25); circ(x, 16, 16, 15.5); x.fill();
    x.fillStyle = color; circ(x, 16, 16, 13.5); x.fill();
    x.strokeStyle = '#fbf3dd'; x.fillStyle = '#fbf3dd'; x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round';
    if (glyph === 'wheel') { circ(x, 16, 16, 7.5); x.stroke(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; line(x, 16, 16, 16 + Math.cos(a) * 9.5, 16 + Math.sin(a) * 9.5); } circ(x, 16, 16, 2); x.fill(); }
    else if (glyph === 'cross') { x.lineWidth = 3.2; line(x, 16, 6, 16, 26); line(x, 10, 12, 22, 12); }
    else if (glyph === 'lotus') { [[16, 9, 0], [10, 13, -0.6], [22, 13, 0.6]].forEach(function (p) { x.beginPath(); x.ellipse(p[0], p[1] + 3, 3.2, 7, p[2], 0, 7); x.fill(); }); x.fillRect(8, 21, 16, 2.4); }
    else if (glyph === 'crescent') { circ(x, 15, 16, 9); x.fill(); x.fillStyle = color; circ(x, 18.5, 14.5, 7.6); x.fill(); x.fillStyle = '#fbf3dd'; star(x, 22.5, 13, 2.8, 1.2, 5); }
    else if (glyph === 'star') { x.lineWidth = 2; poly(x, [16, 6.5, 24.5, 21, 7.5, 21]); x.stroke(); poly(x, [16, 25.5, 7.5, 11, 24.5, 11]); x.stroke(); }
    else if (glyph === 'torii') { x.lineWidth = 2.8; line(x, 7, 10, 25, 10); line(x, 9, 14.5, 23, 14.5); line(x, 11.5, 10, 11.5, 25); line(x, 20.5, 10, 20.5, 25); }
    else if (glyph === 'taiji') { circ(x, 16, 16, 9); x.fill(); x.fillStyle = shade(color, -0.45); x.beginPath(); x.arc(16, 16, 9, -Math.PI / 2, Math.PI / 2); x.arc(16, 20.5, 4.5, Math.PI / 2, -Math.PI / 2, true); x.arc(16, 11.5, 4.5, Math.PI / 2, -Math.PI / 2); x.fill(); circ(x, 16, 11.5, 1.4); x.fill(); x.fillStyle = '#fbf3dd'; circ(x, 16, 20.5, 1.4); x.fill(); }
    else { x.beginPath(); x.moveTo(16, 6); x.quadraticCurveTo(25, 15, 21, 22); x.quadraticCurveTo(16, 27, 11, 22); x.quadraticCurveTo(8, 16, 13, 13); x.quadraticCurveTo(13, 18, 16, 18); x.quadraticCurveTo(14, 12, 16, 6); x.fill(); }
    cache[key] = c; return c;
  }
  function star(x, cx, cy, ro, ri, n) { x.beginPath(); for (var i = 0; i < n * 2; i++) { var r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fill(); }
  /* a city-state's emblem: anchor (maritime), coins (mercantile), lyre (cultured) or crossed swords (militaristic) */
  function csEmblem(type, color, size) {
    var key = 'cse' + type + color + size; if (cache[key]) return cache[key];
    var o = mk(size, size), c = o[0], x = o[1], k = size / 96;
    x.scale(k, k);
    var g = x.createRadialGradient(48, 40, 8, 48, 48, 70); g.addColorStop(0, shade(color, 0.3)); g.addColorStop(1, shade(color, -0.4));
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    x.fillStyle = 'rgba(0,0,0,.18)'; circ(x, 48, 50, 33); x.fill();
    x.strokeStyle = '#f4ecd8'; x.fillStyle = '#f4ecd8'; x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round';
    if (type === 'maritime') {
      line(x, 48, 26, 48, 74); line(x, 36, 36, 60, 36); circ(x, 48, 22, 5); x.stroke();
      x.beginPath(); x.arc(48, 52, 22, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
      poly(x, [24, 60, 30, 54, 32, 63]); x.fill(); poly(x, [72, 60, 66, 54, 64, 63]); x.fill();
    } else if (type === 'mercantile') {
      [[36, 62], [60, 62], [48, 42]].forEach(function (p) { x.beginPath(); x.ellipse(p[0], p[1], 13, 13, 0, 0, 7); x.fill(); x.strokeStyle = shade(color, -0.3); x.lineWidth = 2; x.beginPath(); x.ellipse(p[0], p[1], 8.5, 8.5, 0, 0, 7); x.stroke(); });
    } else if (type === 'cultured') {
      x.beginPath(); x.moveTo(32, 26); x.quadraticCurveTo(22, 50, 38, 72); x.lineTo(58, 72); x.quadraticCurveTo(74, 50, 64, 26); x.stroke();
      line(x, 30, 30, 66, 30); x.lineWidth = 2; for (var i = 0; i < 4; i++) line(x, 41 + i * 5, 30, 41 + i * 5, 70);
    } else {
      x.lineWidth = 6; line(x, 28, 26, 66, 70); line(x, 68, 26, 30, 70);
      x.lineWidth = 5; line(x, 58, 58, 72, 58); line(x, 24, 58, 38, 58);
      circ(x, 70, 74, 3.5); x.fill(); circ(x, 26, 74, 3.5); x.fill();
    }
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 93, 93);
    cache[key] = c; return c;
  }
  function mineSprite() {
    if (cache.mine) return cache.mine;
    var o = mk(32, 32), c = o[0], x = o[1];
    x.fillStyle = '#8a8070'; x.beginPath(); x.ellipse(22, 25, 6, 3, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#a99f8c'; circ(x, 20, 23.6, 1.4); x.fill(); circ(x, 24, 23.2, 1.2); x.fill();
    x.fillStyle = '#6b4a2c'; x.fillRect(6, 14, 2, 12); x.fillRect(16, 14, 2, 12); x.fillRect(5, 13, 14, 2.4);
    x.fillStyle = '#17120e'; x.beginPath(); x.moveTo(8, 26); x.lineTo(8, 17.5); x.quadraticCurveTo(12, 14.5, 16, 17.5); x.lineTo(16, 26); x.fill();
    x.strokeStyle = '#7d6b55'; x.lineWidth = 0.8; line(x, 2, 27.5, 18, 27.5);
    cache.mine = c; return c;
  }

  /* ---------- terrain features standing on a tile (64x96, centre 32,64) ---------- */
  function conifer(x, cx, cy, s, r) {
    x.strokeStyle = '#4a3222'; x.lineWidth = 1.4 * s; line(x, cx, cy, cx, cy - 3 * s);
    for (var k = 0; k < 3; k++) {
      var w = (6.5 - k * 1.6) * s, y0 = cy - 2 * s - k * 4.2 * s, h = 7 * s;
      poly(x, [cx - w, y0, cx, y0 - h, cx, y0]); x.fillStyle = '#3f7d39'; x.fill();
      poly(x, [cx + w, y0, cx, y0 - h, cx, y0]); x.fillStyle = '#2b5b2b'; x.fill();
    }
  }
  function broadleaf(x, cx, cy, s) {
    x.strokeStyle = '#4f3625'; x.lineWidth = 1.6 * s; line(x, cx, cy, cx, cy - 5 * s);
    x.fillStyle = '#356628'; circ(x, cx, cy - 8 * s, 5.2 * s); x.fill();
    x.fillStyle = '#477f32'; circ(x, cx - 1.6 * s, cy - 9.5 * s, 3.8 * s); x.fill();
    x.fillStyle = '#62a043'; circ(x, cx - 2.4 * s, cy - 10.5 * s, 1.9 * s); x.fill();
  }
  function peak(x, cx, cy, w, h, snow) {
    poly(x, [cx - w, cy, cx, cy - h, cx + w * 0.15, cy]); x.fillStyle = '#a49b86'; x.fill();
    poly(x, [cx + w * 0.15, cy, cx, cy - h, cx + w, cy]); x.fillStyle = '#6f6757'; x.fill();
    if (snow) {
      var sh = h * 0.34;
      poly(x, [cx, cy - h, cx - w * sh / h, cy - h + sh, cx - w * 0.12, cy - h + sh * 0.75, cx + w * 0.03, cy - h + sh * 1.05, cx + w * sh / h * 0.95, cy - h + sh * 0.9]);
      x.fillStyle = '#f4f1ea'; x.fill();
    }
    x.strokeStyle = 'rgba(40,35,28,.35)'; x.lineWidth = 0.7; line(x, cx, cy - h, cx + w * 0.15, cy);
  }
  function mound(x, cx, cy, w, h) {
    var g = x.createLinearGradient(cx - w, 0, cx + w, 0); g.addColorStop(0, '#b4bf74'); g.addColorStop(0.55, '#8b9a52'); g.addColorStop(1, '#5f6e38');
    x.beginPath(); x.ellipse(cx, cy, w, h, 0, Math.PI, 0); x.closePath(); x.fillStyle = g; x.fill();
    x.strokeStyle = 'rgba(50,60,30,.35)'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(cx, cy, w, h, 0, Math.PI * 1.05, Math.PI * 1.6); x.stroke();
  }
  function decorSprite(t, v) {
    var key = 'd' + t + v; if (cache[key] !== undefined) return cache[key];
    var o = mk(64, 96), c = o[0], x = o[1], r = prng(hash(key) + 7), any = true;
    if (t === 'forest') {
      var pts = [];
      for (var i = 0; i < 7; i++) {
        var a = (r() - 0.5) * 1.5, b = (r() - 0.5) * 1.5;   // inside diamond
        if (Math.abs(a) + Math.abs(b) > 0.85) { i--; continue; }
        pts.push([32 + a * 32 * 0.85, 64 + b * 16 * 0.85 + 4]);
      }
      pts.sort(function (p, q) { return p[1] - q[1]; });
      pts.forEach(function (p) { var s = 0.8 + r() * 0.35; if (v % 2) conifer(x, p[0], p[1], s, r); else if (r() < 0.75) broadleaf(x, p[0], p[1], s); else conifer(x, p[0], p[1], s, r); });
    } else if (t === 'hills') {
      mound(x, 22 + r() * 4, 62, 14, 10 + r() * 3);
      mound(x, 40 + r() * 4, 70, 15, 9 + r() * 3);
      if (v > 1) mound(x, 30, 76, 9, 5);
    } else if (t === 'mountains') {
      peak(x, 20 + r() * 4, 64, 13, 22 + r() * 6, r() < 0.7);
      peak(x, 36 + r() * 4, 72, 17, 30 + r() * 8, true);
      if (v === 3) peak(x, 50, 74, 9, 15, false);
    } else if (t === 'jungle') {
      var jp = [];
      for (var j = 0; j < 8; j++) { var ja = (r() - 0.5) * 1.5, jb = (r() - 0.5) * 1.5; if (Math.abs(ja) + Math.abs(jb) > 0.85) { j--; continue; } jp.push([32 + ja * 27, 68 + jb * 13]); }
      jp.sort(function (p, q) { return p[1] - q[1]; });
      jp.forEach(function (p) { if (r() < 0.45) palm(x, p[0], p[1], 0.8 + r() * 0.3); else { broadleaf(x, p[0], p[1], 0.75 + r() * 0.25); x.fillStyle = 'rgba(30,90,30,.35)'; x.beginPath(); x.arc(p[0], p[1] - 9, 5, 0, 7); x.fill(); } });
    } else if (t === 'swamp') {
      if (v > 0) { x.strokeStyle = '#47613a'; x.lineWidth = 1.1; for (var sj = 0; sj < 6; sj++) { var sx = 20 + sj * 4 + r() * 3, sy = 70 + r() * 4; line(x, sx, sy, sx - 1 + r() * 2, sy - 7 - r() * 4); } x.fillStyle = '#6b4a2c'; x.fillRect(29, 60, 1.6, 5); x.fillRect(35, 62, 1.6, 4); }
      if (v === 3) broadleaf(x, 42, 72, 0.7);
    } else if (t === 'glacier') {
      if (v % 2) { x.fillStyle = '#f7fbfc'; poly(x, [22, 72, 28, 60, 36, 58, 42, 72]); x.fill(); x.fillStyle = '#bcd3de'; poly(x, [36, 58, 42, 72, 34, 72]); x.fill(); }
      else { x.fillStyle = '#eef5f8'; poly(x, [30, 74, 34, 66, 40, 68, 44, 76]); x.fill(); x.fillStyle = '#b5ccd8'; poly(x, [40, 68, 44, 76, 39, 76]); x.fill(); }
    } else if (t === 'plains' && v === 2) { broadleaf(x, 38, 66, 0.9); }
    else if (t === 'grass' && v === 3) {
      x.fillStyle = '#4f8030'; x.beginPath(); x.ellipse(26, 66, 4.5, 3, 0, 0, 7); x.fill();
      ['#e7d36a', '#f1f0e6', '#d88a9a'].forEach(function (col, k) { x.fillStyle = col; circ(x, 36 + k * 5, 62 + (k % 2) * 4, 0.9); x.fill(); });
    } else if (t === 'tundra' && v > 1) {
      x.fillStyle = '#8a8c84'; x.beginPath(); x.ellipse(28, 66, 4, 2.6, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#b2b4ab'; x.beginPath(); x.ellipse(27, 65.6, 2.4, 1.6, 0, Math.PI, 0); x.fill();
      if (v === 3) conifer(x, 40, 70, 0.7, r);
    } else if (t === 'desert' && v === 3) {
      x.fillStyle = '#9b8a5e'; x.beginPath(); x.ellipse(36, 66, 4, 2.5, 0, Math.PI, 0); x.fill();
    } else any = false;
    cache[key] = any ? c : null; return cache[key];
  }

  function palm(x, px, py, s) {
    x.strokeStyle = '#6d4f2c'; x.lineWidth = 1.6 * s; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px - 2 * s, py - 8 * s, px + 1 * s, py - 15 * s); x.stroke();
    x.strokeStyle = '#2f7a2a'; x.lineWidth = 1.8 * s;
    [[-7, 3], [7, 4], [-5, -2], [5, -2], [0, -4]].forEach(function (d) { x.beginPath(); x.moveTo(px + s, py - 15 * s); x.quadraticCurveTo(px + s + d[0] * s * 0.5, py - 18 * s, px + s + d[0] * s, py - 15 * s + d[1] * s); x.stroke(); });
  }
  /* ---------- leader portraits: stylised busts in period dress (no likenesses) ---------- */
  var DRESS = {
    Romans: ['laurel', '#f1ede4', '#8b2a22'], Egyptians: ['nemes', '#f2e6c2', '#c79a2a', 1], Chinese: ['mianguan', '#202020', '#b8862a'], Persians: ['tiara', '#8a63c4', '#d9b24a'],
    Malians: ['turbancrown', '#f3f0e6', '#d9a72a'], English: ['crown', '#2a2440', '#e2c045', 1], Japanese: ['eboshi', '#1b1b1b', '#5a6f8f'], Aztecs: ['feathers', '#1b8f7a', '#d9b24a'],
    Greeks: ['helmet', '#b88b3a', '#9a2b22'], Mongols: ['furhat', '#6d4a2a', '#2f5f8a'], Vikings: ['vhelm', '#8a8f96', '#6b3a22'], Zulus: ['headband', '#2b2b2b', '#c9a040'],
    Ottomans: ['turban', '#f5f2ea', '#2a6a3a'], Russians: ['crown', '#30264a', '#e2c045', 1], Incas: ['llautu', '#b8352b', '#e2b440'], Arabs: ['keffiyeh', '#f3f0e6', '#2f6a4a'],
    French: ['bicorne', '#1d1d24', '#2b3f8f'], Germans: ['pickelhaube', '#2b2b2b', '#5a5f66'], Spanish: ['crown', '#3a1f24', '#e2c045', 1], Indians: ['turban', '#e0a33a', '#7a2a5a'],
    Koreans: ['gat', '#111111', '#3a7a9a'], Babylonians: ['tiara', '#3a5ea0', '#d9b24a'], Americans: ['tophat', '#151515', '#2a2a2a'], Ethiopians: ['crown', '#5a3a22', '#e2c045'],
    Dutch: ['crown', '#e8781e', '#2a2a2a'], Portuguese: ['crown', '#2a5a3a', '#e2c045'], Polish: ['furhat', '#b82a3a', '#e2c045'], Byzantines: ['crown', '#5a2a7a', '#e2c045', 1],
    Khmer: ['tiara', '#c8963a', '#e2c045'], Celts: ['headband', '#2f6a44', '#c9a040', 1],
    Maya: ['feathers', '#e8c040', '#2a7a6a', 1], Carthaginians: ['tiara', '#d9b24a', '#5a1f5f', 1], Vietnamese: ['headband', '#e8c040', '#c8302a', 1], Polynesians: ['feathers', '#e8d8a0', '#c0582a'],
    Swahili: ['turban', '#c9a040', '#f0ece0'], Hungarians: ['crown', '#d9b24a', '#3a5a20'], Swedes: ['crown', '#e8c840', '#1a3a7a', 1], Mapuche: ['headband', '#d8d8d8', '#3a4a8a'],
    Hittites: ['helmet', '#c9a040', '#8a3a10'], Venetians: ['turbancrown', '#e8d8a0', '#b01838'], Kush: ['crown', '#c9a040', '#e0c088', 1], Brazilians: ['tophat', '#1a1a1a', '#1a3a2a']
  };
  var LEADER_SKIN = { Maya: '#a8714a', Polynesians: '#a8714a', Swahili: '#6e4a2e', Kush: '#5a3a24', Vietnamese: '#e0b896', Mapuche: '#a8714a', Carthaginians: '#c09068', Egyptians: '#b07a4f', Malians: '#6b4428', Zulus: '#5a3a24', Ethiopians: '#6e4a2e', Aztecs: '#a8714a', Incas: '#a8714a', Indians: '#a06e48', Arabs: '#b8875c', Persians: '#c09068', Babylonians: '#b8875c', Ottomans: '#c79a72', Khmer: '#a8714a', Byzantines: '#d0a07a' };
  var HATS = ['laurel', 'crown', 'tiara', 'turban', 'turbancrown', 'helmet', 'vhelm', 'furhat', 'feathers', 'headband', 'nemes', 'mianguan', 'eboshi', 'gat', 'keffiyeh', 'llautu', 'bicorne', 'tophat', 'pickelhaube'];
  /* a nation of your own: how its leader looks, and the style of its cities */
  /* alternative leaders change a nation's portrait for one game; leaderLooks puts every nation back first */
  var DRESS0 = null, SKIN0 = null;
  function leaderLooks(list) {
    if (!DRESS0) { DRESS0 = JSON.parse(JSON.stringify(DRESS)); SKIN0 = JSON.parse(JSON.stringify(LEADER_SKIN)); }
    for (var k in DRESS0) DRESS[k] = DRESS0[k].slice();
    (list || []).forEach(function (q) { if (q.look) DRESS[q.name] = q.look.slice(); });
    for (var c in cache) if (c.indexOf('pt') === 0) delete cache[c];
  }
  function addLook(name, look, style) {
    look = look || {};
    DRESS[name] = [HATS.indexOf(look.hat) >= 0 ? look.hat : 'crown', look.trim || '#c9a040', look.robe || '#444444', look.female ? 1 : 0];     // [headwear, its colour, robe, long hair]
    if (look.skin) LEADER_SKIN[name] = look.skin; else delete LEADER_SKIN[name];
    if (style) CULTURE[name] = style;
    for (var k in cache) if (k.indexOf('pt' + name) === 0) delete cache[k];
  }
  function skinOf(civName) { return LEADER_SKIN[civName] || '#e0b896'; }
  /* mood: 'happy' | 'neutral' | 'angry' | 'sad' changes the brows and mouth */
  function portrait(civName, color, size, mood, age) {
    if (age == null) age = window.Engine && Engine.S && Engine.leaderAgeByName ? Engine.leaderAgeByName(civName) : 0;
    var key = 'pt' + civName + color + size + (mood || '') + 'a' + age; if (cache[key]) return cache[key];
    var o = mk(size, size), c = o[0], x = o[1], k = size / 96, d = DRESS[civName] || ['crown', '#444', '#c9a040'];
    x.scale(k, k);
    var g = x.createRadialGradient(48, 40, 8, 48, 48, 70); g.addColorStop(0, shade(color, 0.25)); g.addColorStop(1, shade(color, -0.35));
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    var skin = skinOf(civName);
    var female = d[3];
    // shoulders and robe
    x.fillStyle = d[2]; x.beginPath(); x.moveTo(8, 96); x.quadraticCurveTo(14, 66, 48, 62); x.quadraticCurveTo(82, 66, 88, 96); x.fill();
    x.fillStyle = shade(d[2], -0.25); x.beginPath(); x.moveTo(40, 64); x.lineTo(48, 82); x.lineTo(56, 64); x.fill();
    if (female) { x.fillStyle = '#f4efe4'; x.beginPath(); x.ellipse(48, 63, 17, 5, 0, 0, 7); x.fill(); }
    // neck and head
    x.fillStyle = shade(skin, -0.12); x.fillRect(42, 50, 12, 14);
    x.fillStyle = skin; x.beginPath(); x.ellipse(48, 40, 14, 17, 0, 0, 7); x.fill();
    if (female) { x.fillStyle = '#5a3a22'; x.beginPath(); x.ellipse(48, 34, 16, 14, 0, Math.PI, 0); x.fill(); x.fillRect(32, 32, 5, 18); x.fillRect(59, 32, 5, 18); }
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.ellipse(42.5, 40, 1.8, 1.3, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(53.5, 40, 1.8, 1.3, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(80,40,30,.6)'; x.lineWidth = 1.2;
    if (mood === 'happy') { x.beginPath(); x.moveTo(44, 49); x.quadraticCurveTo(48, 53, 52, 49); x.stroke(); }
    else if (mood === 'angry' || mood === 'sad') { x.beginPath(); x.moveTo(44.5, 51.5); x.quadraticCurveTo(48, 48.5, 51.5, 51.5); x.stroke(); }
    else line(x, 45, 50, 51, 50);
    x.strokeStyle = 'rgba(40,24,16,.75)'; x.lineWidth = 1.5;
    if (mood === 'angry') { line(x, 39.5, 35.5, 45, 37.5); line(x, 56.5, 35.5, 51, 37.5); }
    else if (mood === 'sad') { line(x, 40, 37, 45, 35.5); line(x, 56, 37, 51, 35.5); }
    else if (mood === 'happy') { x.beginPath(); x.arc(42.5, 37.5, 3, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); x.beginPath(); x.arc(53.5, 37.5, 3, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); }
    else { line(x, 40, 36.5, 45, 36.5); line(x, 51, 36.5, 56, 36.5); }
    if (!female && /Persians|Babylonians|Vikings|Ottomans|Americans|Mongols|Ethiopians|Arabs|Greeks/.test(civName)) { x.fillStyle = civName === 'Vikings' ? '#b5652a' : '#2b2018'; x.beginPath(); x.moveTo(35, 44); x.quadraticCurveTo(48, 70, 61, 44); x.quadraticCurveTo(48, 52, 35, 44); x.fill(); }
    // the years of the reign: lines on the face, then grey at the temples and in the beard, then white
    if (age > 0) {
      x.strokeStyle = 'rgba(70,35,25,' + (0.18 + age * 0.1) + ')'; x.lineWidth = 0.8;
      line(x, 37.5, 41.5, 39.5, 43); line(x, 58.5, 41.5, 56.5, 43);                 // crow's feet
      if (age >= 2) { line(x, 42, 31, 54, 31); line(x, 44, 33.2, 52, 33.2); line(x, 43.5, 45.5, 42, 49); line(x, 52.5, 45.5, 54, 49); }
      if (age >= 2) {
        var grey = age >= 3 ? 'rgba(240,240,236,.95)' : 'rgba(196,196,192,.9)';
        x.fillStyle = grey; x.beginPath(); x.ellipse(34.6, 39, 2.8, 8, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(61.4, 39, 2.8, 8, 0, 0, 7); x.fill();
        if (!female && /Persians|Babylonians|Vikings|Ottomans|Americans|Mongols|Ethiopians|Arabs|Greeks/.test(civName)) {
          x.globalAlpha = age >= 3 ? 0.85 : 0.55; x.fillStyle = '#dcdcd8';
          x.beginPath(); x.moveTo(36, 45); x.quadraticCurveTo(48, 69, 60, 45); x.quadraticCurveTo(48, 56, 36, 45); x.fill(); x.globalAlpha = 1;
        }
        if (female) { x.strokeStyle = grey; x.lineWidth = 1.6; line(x, 34, 33, 34, 48); line(x, 62, 33, 62, 48); line(x, 41, 22, 46, 21); }
      }
      if (age >= 3) { x.fillStyle = 'rgba(255,250,240,.08)'; x.beginPath(); x.ellipse(48, 40, 14, 17, 0, 0, 7); x.fill(); }
    }
    // headgear
    var h = d[0], a = d[1], b = d[2];
    x.fillStyle = a;
    if (h === 'laurel') { x.strokeStyle = '#4f8a3a'; x.lineWidth = 3; x.beginPath(); x.arc(48, 34, 14, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); x.fillStyle = '#6b4a2a'; x.beginPath(); x.ellipse(48, 28, 13, 6, 0, Math.PI, 0); x.fill(); }
    else if (h === 'nemes') { x.beginPath(); x.moveTo(30, 58); x.lineTo(33, 26); x.quadraticCurveTo(48, 14, 63, 26); x.lineTo(66, 58); x.lineTo(58, 44); x.lineTo(38, 44); x.fill(); x.strokeStyle = b; x.lineWidth = 2; for (var i = 0; i < 4; i++) line(x, 33 + i * 0.6, 30 + i * 7, 38, 30 + i * 7); for (i = 0; i < 4; i++) line(x, 63 - i * 0.6, 30 + i * 7, 58, 30 + i * 7); x.fillStyle = b; x.fillRect(46, 20, 4, 8); }
    else if (h === 'mianguan') { x.fillRect(32, 18, 32, 5); x.fillRect(40, 22, 16, 9); x.fillStyle = b; for (i = 0; i < 7; i++) { x.fillRect(33 + i * 5, 23, 1, 9); circ(x, 33.5 + i * 5, 32, 1.3); x.fill(); } }
    else if (h === 'tiara') { x.beginPath(); x.moveTo(35, 30); x.lineTo(37, 6); x.lineTo(59, 6); x.lineTo(61, 30); x.fill(); x.fillStyle = b; for (i = 0; i < 4; i++) x.fillRect(37, 10 + i * 5, 22, 1.5); }
    else if (h === 'crown' || h === 'turbancrown') {
      if (h === 'turbancrown') { x.beginPath(); x.ellipse(48, 28, 17, 10, 0, Math.PI, 0); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.moveTo(35, 27); x.lineTo(35, 15); x.lineTo(40, 21); x.lineTo(44, 12); x.lineTo(48, 20); x.lineTo(52, 12); x.lineTo(56, 21); x.lineTo(61, 15); x.lineTo(61, 27); x.fill();
      x.fillStyle = '#b8352b'; circ(x, 48, 23, 2); x.fill(); x.fillStyle = '#2f6aa8'; circ(x, 40, 24, 1.5); x.fill(); circ(x, 56, 24, 1.5); x.fill();
    }
    else if (h === 'eboshi') { x.beginPath(); x.moveTo(36, 30); x.quadraticCurveTo(40, 6, 56, 10); x.lineTo(60, 30); x.fill(); }
    else if (h === 'feathers') { var cols = ['#1b8f7a', '#2fb89a', '#d9b24a', '#1b8f7a', '#b8352b', '#1b8f7a', '#2fb89a']; for (i = 0; i < 7; i++) { var an = Math.PI * (1.15 + i * 0.117); x.fillStyle = cols[i]; x.save(); x.translate(48 + Math.cos(an) * 12, 30 + Math.sin(an) * 12); x.rotate(an + Math.PI / 2); x.beginPath(); x.ellipse(0, -10, 4, 13, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = b; x.fillRect(34, 26, 28, 5); }
    else if (h === 'helmet') { x.beginPath(); x.ellipse(48, 32, 16, 15, 0, Math.PI, 0); x.fill(); x.fillRect(32, 32, 6, 16); x.fillRect(58, 32, 6, 16); x.fillStyle = b; x.beginPath(); x.ellipse(48, 13, 4, 12, 0, 0, 7); x.fill(); x.fillRect(30, 10, 36, 5); }
    else if (h === 'furhat') { x.beginPath(); x.ellipse(48, 26, 19, 10, 0, 0, 7); x.fill(); x.fillStyle = b; x.beginPath(); x.ellipse(48, 18, 11, 9, 0, Math.PI, 0); x.fill(); }
    else if (h === 'vhelm') { x.beginPath(); x.ellipse(48, 31, 15, 14, 0, Math.PI, 0); x.fill(); x.fillRect(46.5, 30, 3, 14); x.fillStyle = shade(a, -0.3); x.fillRect(33, 29, 30, 3); }
    else if (h === 'headband') { x.fillRect(34, 26, 28, 5); x.fillStyle = b; x.beginPath(); x.ellipse(40, 16, 2.5, 9, -0.3, 0, 7); x.fill(); x.beginPath(); x.ellipse(56, 16, 2.5, 9, 0.3, 0, 7); x.fill(); x.fillStyle = '#d8c7a0'; x.beginPath(); x.ellipse(48, 82, 20, 6, 0, 0, 7); x.fill(); }
    else if (h === 'turban') { x.beginPath(); x.ellipse(48, 25, 18, 12, 0, Math.PI * 0.95, Math.PI * 2.05); x.fill(); x.strokeStyle = shade(a, -0.15); x.lineWidth = 1.2; for (i = 0; i < 3; i++) { x.beginPath(); x.ellipse(48, 25 + i * 2, 16, 7, -0.25, Math.PI, 0); x.stroke(); } x.fillStyle = b; circ(x, 48, 24, 2.6); x.fill(); }
    else if (h === 'llautu') { x.fillRect(34, 26, 28, 4); x.fillStyle = b; for (i = 0; i < 7; i++) x.fillRect(38 + i * 3, 30, 2, 7); x.fillStyle = '#222'; x.beginPath(); x.ellipse(48, 14, 3, 9, 0, 0, 7); x.fill(); }
    else if (h === 'keffiyeh') { x.beginPath(); x.moveTo(30, 60); x.lineTo(32, 28); x.quadraticCurveTo(48, 14, 64, 28); x.lineTo(66, 60); x.lineTo(58, 46); x.lineTo(60, 30); x.lineTo(36, 30); x.lineTo(38, 46); x.fill(); x.fillStyle = '#222'; x.fillRect(33, 27, 30, 3.5); }
    else if (h === 'bicorne') { x.beginPath(); x.moveTo(24, 30); x.quadraticCurveTo(48, 6, 72, 30); x.quadraticCurveTo(48, 22, 24, 30); x.fill(); x.fillStyle = '#d84a3a'; circ(x, 56, 21, 2.6); x.fill(); }
    else if (h === 'pickelhaube') { x.beginPath(); x.ellipse(48, 30, 15, 12, 0, Math.PI, 0); x.fill(); x.fillStyle = '#c9a040'; poly(x, [46, 18, 48, 6, 50, 18]); x.fill(); x.fillRect(33, 29, 30, 2); }
    else if (h === 'gat') { x.globalAlpha = 0.85; x.beginPath(); x.ellipse(48, 27, 24, 5, 0, 0, 7); x.fill(); x.fillRect(40, 14, 16, 13); x.globalAlpha = 1; }
    else if (h === 'tophat') { x.fillRect(36, 6, 24, 20); x.beginPath(); x.ellipse(48, 26, 18, 3.5, 0, 0, 7); x.fill(); x.fillStyle = '#444'; x.fillRect(36, 21, 24, 3); }
    // frame
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 93, 93);
    cache[key] = c; return c;
  }

  /* drawn art for resources with no Freeciv sprite: each draws on a 24x24 canvas, standing on (12, 19) */
  function ln(x, c, w, pts) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.stroke(); }
  function blob(x, c, cx, cy, rx, ry, rot) { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, 7); x.fill(); }
  var RES_ART = {
    rice: function (x) { [[-4, 0], [-1, -2], [2, -1], [5, 0]].forEach(function (d) { ln(x, '#6f9a3a', 1, [12 + d[0], 19, 12 + d[0] + 1.5, 9 + d[1]]); x.save(); x.translate(12 + d[0] + 1.5, 9 + d[1]); x.rotate(0.5); blob(x, '#e9dfb0', 1.6, 2.5, 1.2, 2.6); x.restore(); }); blob(x, 'rgba(90,160,200,.55)', 12, 19, 8, 1.6); },
    maize: function (x) { ln(x, '#5d8a2a', 1.2, [12, 20, 12, 6]); blob(x, '#f0c63a', 12, 11, 2.4, 4.8); x.fillStyle = '#c99a1e'; for (var i = 0; i < 4; i++) x.fillRect(10.4, 8 + i * 2, 3.2, 0.6); ln(x, '#6fa83a', 1.3, [12, 16, 7, 12]); ln(x, '#6fa83a', 1.3, [12, 14, 17, 10]); },
    cattle: function (x) { blob(x, '#f2ede4', 12, 13, 6.5, 3.6); blob(x, '#3a2a20', 10, 12, 2, 1.6); blob(x, '#3a2a20', 14.5, 14, 1.6, 1.2); ['8', '15.5'].forEach(function (lx) { ln(x, '#e6ded0', 1.6, [+lx, 15.5, +lx, 19]); }); blob(x, '#f2ede4', 19, 11, 2.6, 2.2); ln(x, '#d8c9a6', 0.9, [18, 9, 17, 7]); ln(x, '#d8c9a6', 0.9, [20, 9, 21, 7]); blob(x, '#d89a8a', 20.6, 12.3, 1, 0.8); },
    sheep: function (x) { [[9, 12], [12, 11], [15, 12], [10.5, 14.5], [13.5, 14.5]].forEach(function (p) { blob(x, '#f4f1ea', p[0], p[1], 3, 2.6); }); blob(x, '#3d342c', 18.5, 12, 1.8, 1.5); ln(x, '#3d342c', 1.2, [10, 16, 10, 19]); ln(x, '#3d342c', 1.2, [14.5, 16, 14.5, 19]); },
    deer: function (x) { blob(x, '#b07a45', 11, 13, 5.2, 2.6); ln(x, '#b07a45', 1.2, [8, 15, 7.5, 19]); ln(x, '#b07a45', 1.2, [14, 15, 14.5, 19]); ln(x, '#b07a45', 1.6, [15.5, 12, 17.5, 8]); blob(x, '#b07a45', 18.3, 7.6, 1.6, 1.2); ln(x, '#6b4a2a', 0.8, [17.8, 6.5, 16, 2.5]); ln(x, '#6b4a2a', 0.8, [16.8, 4.4, 14.8, 3.6]); ln(x, '#6b4a2a', 0.8, [18.8, 6.5, 20.8, 2.5]); ln(x, '#6b4a2a', 0.8, [19.8, 4.4, 21.8, 3.8]); x.fillStyle = '#f4ead8'; circ(x, 10, 12.2, 0.5); x.fill(); circ(x, 12, 12.6, 0.5); x.fill(); },
    stone: function (x) { [[7, 17, 5, 4], [14, 17, 6, 5], [11, 12, 5, 4]].forEach(function (b, i) { x.fillStyle = ['#a8a39a', '#bdb8ae', '#cfcac0'][i]; x.fillRect(b[0] - b[2] / 2, b[1] - b[3], b[2], b[3]); x.strokeStyle = 'rgba(60,55,50,.6)'; x.lineWidth = 0.6; x.strokeRect(b[0] - b[2] / 2, b[1] - b[3], b[2], b[3]); }); },
    copper: function (x) { [[8, 16, 3.6], [14, 15.5, 3.2], [11, 11.5, 2.8]].forEach(function (n) { poly(x, [n[0] - n[2], n[1] + 1, n[0] - n[2] * 0.4, n[1] - n[2] * 0.8, n[0] + n[2] * 0.7, n[1] - n[2] * 0.6, n[0] + n[2], n[1] + 1.2]); x.fillStyle = '#c8733a'; x.fill(); x.fillStyle = '#5fb09a'; circ(x, n[0] + n[2] * 0.3, n[1] - n[2] * 0.2, 0.9); x.fill(); }); },
    bananas: function (x) { ln(x, '#6b4a2a', 1.2, [12, 6, 12, 9]); [-4, -1.5, 1, 3.5].forEach(function (d) { x.strokeStyle = '#f2d23a'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(12, 9); x.quadraticCurveTo(12 + d * 1.6, 12, 12 + d * 1.2, 18); x.stroke(); }); },
    rubber: function (x) { ln(x, '#7a5a3a', 2, [12, 20, 12, 7]); blob(x, '#2f7a3a', 12, 6, 6, 3.4); ln(x, '#e8e4d8', 1, [12, 13, 15.5, 14]); x.fillStyle = '#7a5a3a'; x.fillRect(14.6, 14, 3, 4); x.fillStyle = '#f2efe6'; x.fillRect(15.1, 15.6, 2, 2); },
    ivory: function (x) { [[-1, 0], [1, 1]].forEach(function (d) { x.strokeStyle = '#f3ead2'; x.lineWidth = 2.4 - d[1] * 0.4; x.beginPath(); x.moveTo(6 + d[0] * 2, 18 - d[1]); x.quadraticCurveTo(10, 7, 19 + d[0], 7 + d[1] * 2); x.stroke(); }); },
    incense: function (x) { x.fillStyle = '#9a6a3a'; x.beginPath(); x.moveTo(7, 15); x.lineTo(17, 15); x.lineTo(15, 19); x.lineTo(9, 19); x.fill(); x.fillStyle = '#c99a5a'; x.fillRect(7, 14, 10, 1.4); x.strokeStyle = 'rgba(230,230,240,.85)'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(12, 13); x.bezierCurveTo(9, 10, 15, 8, 12, 5); x.bezierCurveTo(10, 3, 13, 2, 13, 1); x.stroke(); },
    dyes: function (x) { [['#c4283a', 7], ['#2a4fb8', 12], ['#e0b020', 17]].forEach(function (d) { x.fillStyle = '#7a5a3a'; x.fillRect(d[1] - 2.6, 13, 5.2, 6); blob(x, d[0], d[1], 13, 2.6, 1); }); },
    cotton: function (x) { ln(x, '#6b8a3a', 1, [12, 20, 12, 10]); ln(x, '#6b8a3a', 1, [12, 15, 8, 11]); ln(x, '#6b8a3a', 1, [12, 14, 16, 10]); [[12, 9], [8, 10.5], [16, 9.5]].forEach(function (p) { blob(x, '#fbfaf6', p[0], p[1], 2.6, 2.3); blob(x, '#e6e2d6', p[0] + 0.8, p[1] + 1, 1.2, 0.9); }); },
    tea: function (x) { [[8, 13, -0.6], [12, 9, 0], [16, 13, 0.6], [12, 15, 0]].forEach(function (l) { x.save(); x.translate(l[0], l[1]); x.rotate(l[2]); blob(x, '#3f8f3a', 0, 0, 2.2, 4); ln(x, '#2a6a2a', 0.6, [0, -3.4, 0, 3.4]); x.restore(); }); },
    coffee: function (x) { [[9, 12], [14, 11], [11.5, 16]].forEach(function (p) { blob(x, '#5a3320', p[0], p[1], 3, 3.8, 0.4); ln(x, '#2a160c', 0.8, [p[0] - 1, p[1] - 3, p[0] + 1, p[1] + 3]); }); },
    sugar: function (x) { [8, 12, 16].forEach(function (cx, i) { x.fillStyle = '#8fb84a'; x.fillRect(cx - 1, 6 + i, 2, 13 - i); x.fillStyle = '#5f8a2a'; for (var k = 0; k < 3; k++) x.fillRect(cx - 1, 9 + i + k * 3.5, 2, 0.7); ln(x, '#6fa83a', 1, [cx, 6 + i, cx + 3, 3 + i]); }); },
    cocoa: function (x) { blob(x, '#a35a26', 12, 13, 4.2, 6.5, 0.2); x.strokeStyle = '#6a3410'; x.lineWidth = 0.7; for (var i = -2; i <= 2; i++) { x.beginPath(); x.ellipse(12 + i * 1.3, 13, 0.4, 5.8, 0.2, 0, 7); x.stroke(); } ln(x, '#4a3a20', 1.1, [12, 6.5, 13, 4]); },
    marble: function (x) { x.fillStyle = '#f2efe8'; x.fillRect(6, 9, 12, 10); x.fillStyle = '#ffffff'; x.fillRect(6, 9, 12, 2); x.strokeStyle = '#9aa0aa'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(7, 12); x.quadraticCurveTo(11, 15, 9, 18); x.moveTo(13, 10); x.quadraticCurveTo(17, 13, 15, 18); x.stroke(); x.strokeStyle = 'rgba(60,60,70,.5)'; x.strokeRect(6, 9, 12, 10); },
    silver: function (x) { [[7, 17], [12, 17], [9.5, 13.5], [14.5, 13.5]].forEach(function (p) { poly(x, [p[0] - 2.5, p[1], p[0] + 2.5, p[1], p[0] + 2, p[1] - 3, p[0] - 2, p[1] - 3]); x.fillStyle = '#c9ced6'; x.fill(); x.fillStyle = '#f4f7fb'; x.fillRect(p[0] - 1.6, p[1] - 3, 3.2, 0.8); }); },
    jade: function (x) { poly(x, [12, 5, 18, 11, 15, 19, 9, 19, 6, 11]); x.fillStyle = '#2f9a6a'; x.fill(); poly(x, [12, 5, 15, 11, 12, 19, 9, 11]); x.fillStyle = '#6fd0a0'; x.fill(); x.fillStyle = '#d8ffe8'; circ(x, 10.5, 9, 0.8); x.fill(); },
    tobacco: function (x) { [[9, 12, -0.5], [15, 12, 0.5], [12, 9, 0]].forEach(function (l) { x.save(); x.translate(l[0], l[1]); x.rotate(l[2]); blob(x, '#8a9a3a', 0, 0, 2.8, 5.5); ln(x, '#5a6a20', 0.6, [0, -5, 0, 5]); x.restore(); }); blob(x, '#a7783a', 12, 16, 3, 2.6); },
    turtles: function (x) { blob(x, '#8a6a3a', 7, 13, 1.6, 1.2); blob(x, '#8a6a3a', 17, 13, 1.6, 1.2); blob(x, '#8a6a3a', 12, 7.6, 1.6, 1.4); blob(x, '#3f7a4a', 12, 13, 5.4, 4.2); x.strokeStyle = '#a7c86a'; x.lineWidth = 0.7; x.beginPath(); x.ellipse(12, 13, 2.4, 1.9, 0, 0, 7); x.moveTo(12, 9); x.lineTo(12, 11); x.moveTo(12, 15); x.lineTo(12, 17); x.stroke(); },
    kelp: function (x) { [[8, '#3f6a2a'], [12, '#5a8a2a'], [16, '#3f6a2a']].forEach(function (k, i) { x.strokeStyle = k[1]; x.lineWidth = 1.8; x.beginPath(); x.moveTo(k[0], 20); x.bezierCurveTo(k[0] - 3, 15, k[0] + 3, 10, k[0] - 1, 4 + i); x.stroke(); }); },
    salmon: function (x) { x.save(); x.translate(12, 12); x.rotate(-0.45); blob(x, '#e0806a', 0, 0, 6.5, 2.8); blob(x, '#c9d4dc', 0, 1.2, 5.5, 1.3); poly(x, [5.5, 0, 9.5, -3, 9.5, 3]); x.fillStyle = '#e0806a'; x.fill(); x.fillStyle = '#222'; circ(x, -4, -0.6, 0.6); x.fill(); x.restore(); blob(x, 'rgba(120,180,220,.6)', 12, 19, 7, 1.4); },
    crabs: function (x) { blob(x, '#d0502a', 12, 14, 5, 3.4); ln(x, '#d0502a', 1, [8, 15, 5, 18]); ln(x, '#d0502a', 1, [16, 15, 19, 18]); ln(x, '#d0502a', 1, [8.5, 16, 7, 19]); ln(x, '#d0502a', 1, [15.5, 16, 17, 19]); ln(x, '#d0502a', 1.2, [9, 12, 6, 8]); ln(x, '#d0502a', 1.2, [15, 12, 18, 8]); blob(x, '#e0683a', 5.6, 7, 1.8, 1.4, -0.6); blob(x, '#e0683a', 18.4, 7, 1.8, 1.4, 0.6); x.fillStyle = '#222'; circ(x, 10.5, 11.2, 0.6); x.fill(); circ(x, 13.5, 11.2, 0.6); x.fill(); },
    coral: function (x) { x.strokeStyle = '#ef7a6a'; x.lineCap = 'round'; x.lineWidth = 1.8; [[12, 19, 12, 7], [12, 14, 7, 9], [12, 12, 17, 6], [7, 9, 5.5, 5.5], [17, 6, 19, 3.5], [12, 10, 10, 5]].forEach(function (q) { x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); x.stroke(); }); blob(x, '#ffb0a0', 12, 7, 0.9, 0.9); },
    saltpeter: function (x) { [[8, 17, 3.6], [15, 17, 3], [11.5, 13.5, 3]].forEach(function (n) { blob(x, '#ebe6d6', n[0], n[1], n[2], n[2] * 0.7); blob(x, '#ffffff', n[0] - 1, n[1] - 1, n[2] * 0.4, n[2] * 0.3); }); },
    aluminium: function (x) { [[7, 18], [13, 18], [10, 14]].forEach(function (p) { poly(x, [p[0] - 3, p[1], p[0] + 3, p[1], p[0] + 4, p[1] - 3, p[0] - 2, p[1] - 3]); x.fillStyle = '#b9c3cc'; x.fill(); x.fillStyle = '#e6edf3'; x.fillRect(p[0] - 1.6, p[1] - 3, 4.6, 0.9); }); },
    uranium: function (x) { poly(x, [12, 4, 17, 9, 15.5, 18, 8.5, 18, 7, 9]); x.fillStyle = '#4a8a2a'; x.fill(); x.fillStyle = 'rgba(190,255,120,.85)'; circ(x, 12, 12, 2.2); x.fill(); x.strokeStyle = 'rgba(190,255,120,.35)'; x.lineWidth = 1.2; circ(x, 12, 12, 5.5); x.stroke(); },
    amber: function (x) { [[9, 14, 3.4], [15, 15, 2.8], [12, 10, 2.6]].forEach(function (a) { blob(x, '#d98a1a', a[0], a[1], a[2], a[2] * 0.85, 0.4); blob(x, '#f8c04a', a[0] - a[2] * 0.25, a[1] - a[2] * 0.25, a[2] * 0.45, a[2] * 0.35, 0.4); }); }
  };
  /* a tunnel through a mountain: two stone portals with the road between them (36x20) */
  function tunnelSprite() {
    var key = 'tunnel'; if (cache[key]) return cache[key];
    var o = mk(36, 20), c = o[0], x = o[1];
    [[7, 12], [29, 9]].forEach(function (q) {
      x.fillStyle = '#8f8678'; x.beginPath(); x.moveTo(q[0] - 6, q[1] + 6); x.lineTo(q[0] - 6, q[1] - 1); x.arc(q[0], q[1] - 1, 6, Math.PI, 0); x.lineTo(q[0] + 6, q[1] + 6); x.fill();
      x.fillStyle = '#1c1814'; x.beginPath(); x.moveTo(q[0] - 3.6, q[1] + 6); x.lineTo(q[0] - 3.6, q[1] - 0.5); x.arc(q[0], q[1] - 0.5, 3.6, Math.PI, 0); x.lineTo(q[0] + 3.6, q[1] + 6); x.fill();
      x.strokeStyle = '#b3aa9a'; x.lineWidth = 0.8; x.beginPath(); x.arc(q[0], q[1] - 1, 6, Math.PI, 0); x.stroke();
    });
    x.strokeStyle = 'rgba(150,120,80,.8)'; x.lineWidth = 1.6; x.setLineDash([2, 2]); x.beginPath(); x.moveTo(10, 17); x.quadraticCurveTo(18, 10, 26, 14); x.stroke(); x.setLineDash([]);
    cache[key] = c; return c;
  }
  /* a victory monument: a triumphal arch (before the industrial age) or a victory column (36x40) */
  function monumentSprite(era) {
    var key = 'monu' + (era >= 4 ? 1 : 0); if (cache[key]) return cache[key];
    var o = mk(36, 40), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(18, 35, 13, 3.5, 0, 0, 7); x.fill();
    if (era >= 4) {
      x.fillStyle = '#b9b2a2'; x.fillRect(12, 31, 12, 4);
      var g = x.createLinearGradient(15, 0, 21, 0); g.addColorStop(0, '#ece6d6'); g.addColorStop(1, '#a8a090');
      x.fillStyle = g; x.fillRect(15.5, 8, 5, 23);
      x.fillStyle = '#d9b44a'; x.beginPath(); x.moveTo(18, 1); x.lineTo(21, 7); x.lineTo(15, 7); x.fill(); x.fillRect(14.5, 7, 7, 1.6);
    } else {
      x.fillStyle = '#d8ccae'; x.fillRect(5, 12, 26, 23);
      x.fillStyle = '#b5a888'; x.fillRect(4, 10, 28, 3.4); x.fillRect(5, 32, 26, 3);
      x.fillStyle = '#3a3226'; x.beginPath(); x.moveTo(12, 35); x.lineTo(12, 23); x.arc(18, 23, 6, Math.PI, 0); x.lineTo(24, 35); x.fill();
      x.fillStyle = '#c9a14a'; x.fillRect(9, 6, 18, 4);
    }
    cache[key] = c; return c;
  }
  /* a resort: parasols on the sand, or a chalet and a ski lift on the snow (32x24) */
  function resortSprite(ski) {
    var key = 'resort' + (ski ? 1 : 0); if (cache[key]) return cache[key];
    var o = mk(32, 24), c = o[0], x = o[1];
    if (ski) {
      x.fillStyle = '#7a5a3a'; x.fillRect(6, 13, 10, 7); x.fillStyle = '#c0392b'; x.beginPath(); x.moveTo(4, 14); x.lineTo(11, 8); x.lineTo(18, 14); x.fill();
      x.fillStyle = '#ffe9a8'; x.fillRect(8.5, 15, 2, 2); x.fillRect(12.5, 15, 2, 2);
      x.strokeStyle = '#3a3a3a'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(18, 20); x.lineTo(30, 4); x.stroke();
      [[21, 16], [25, 11], [28, 7]].forEach(function (q) { x.fillStyle = '#d23a2a'; x.fillRect(q[0] - 1, q[1], 2.4, 2.4); });
    } else {
      x.fillStyle = 'rgba(240,220,160,.7)'; x.beginPath(); x.ellipse(16, 18, 13, 4, 0, 0, 7); x.fill();
      [[8, '#e74c3c'], [16, '#f1c40f'], [24, '#2e86c1']].forEach(function (q) {
        x.strokeStyle = '#6a5a4a'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(q[0], 18); x.lineTo(q[0], 9); x.stroke();
        x.fillStyle = q[1]; x.beginPath(); x.moveTo(q[0] - 5, 10); x.quadraticCurveTo(q[0], 4, q[0] + 5, 10); x.fill();
      });
    }
    cache[key] = c; return c;
  }
  /* an open barrow mound with a dark doorway and a sickly glow (32x24) */
  function barrowSprite() {
    var key = 'barrow'; if (cache[key]) return cache[key];
    var o = mk(32, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(120,255,160,.18)'; x.beginPath(); x.ellipse(16, 16, 15, 7, 0, 0, 7); x.fill();
    x.fillStyle = '#5b6a48'; x.beginPath(); x.ellipse(16, 17, 12, 7, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#7c7364'; x.fillRect(12, 10, 2, 8); x.fillRect(18, 10, 2, 8); x.fillRect(11, 9, 10, 2);
    x.fillStyle = '#0d120c'; x.fillRect(14, 11, 4, 7);
    x.fillStyle = 'rgba(150,255,170,.75)'; x.fillRect(15, 13, 0.9, 0.9); x.fillRect(16.6, 13, 0.9, 0.9);
    cache[key] = c; return c;
  }
  /* a smoking caldera (40x24) and a crater (36x20) */
  function calderaSprite() {
    var key = 'caldera'; if (cache[key]) return cache[key];
    var o = mk(40, 24), c = o[0], x = o[1];
    x.fillStyle = '#4a3a30'; x.beginPath(); x.ellipse(20, 15, 17, 7, 0, 0, 7); x.fill();
    x.fillStyle = '#ff6a1e'; x.beginPath(); x.ellipse(20, 15, 8, 3.2, 0, 0, 7); x.fill();
    x.fillStyle = '#ffc04a'; x.beginPath(); x.ellipse(20, 15, 4, 1.4, 0, 0, 7); x.fill();
    [[20, 9, 3, .4], [23, 5, 4, .3], [19, 1, 4.4, .2]].forEach(function (p) { x.fillStyle = 'rgba(110,105,100,' + p[3] + ')'; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); });
    cache[key] = c; return c;
  }
  function craterSprite() {
    var key = 'crater'; if (cache[key]) return cache[key];
    var o = mk(36, 20), c = o[0], x = o[1];
    x.fillStyle = 'rgba(60,45,35,.75)'; x.beginPath(); x.ellipse(18, 11, 15, 6.5, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(200,170,140,.6)'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(18, 11, 15, 6.5, 0, Math.PI, 2 * Math.PI); x.stroke();
    x.fillStyle = 'rgba(30,20,15,.6)'; x.beginPath(); x.ellipse(18, 12, 8, 3.2, 0, 0, 7); x.fill();
    cache[key] = c; return c;
  }
  /* the wreck of a pillaged improvement: scattered beams and smoke (28x24) */
  function ruinSprite() {
    var key = 'ruin'; if (cache[key]) return cache[key];
    var o = mk(28, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(40,30,20,.35)'; x.beginPath(); x.ellipse(14, 19, 11, 3.6, 0, 0, 7); x.fill();
    [[6, 17, 0.5, '#5a3a22'], [15, 18, -0.4, '#6a4528'], [10, 15, 0.1, '#3a2a1c'], [19, 16, 0.9, '#4a3220']].forEach(function (b) { x.save(); x.translate(b[0], b[1]); x.rotate(b[2]); x.fillStyle = b[3]; x.fillRect(-5, -1, 10, 2.2); x.restore(); });
    x.fillStyle = '#d0581e'; x.beginPath(); x.ellipse(13, 15.5, 2, 1.3, 0, 0, 7); x.fill();
    [[13, 11, 3, .45], [15, 7, 4, .32], [12, 3, 4.6, .2]].forEach(function (p) { x.fillStyle = 'rgba(90,90,95,' + p[3] + ')'; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); });
    cache[key] = c; return c;
  }
  /* fishing boats on an improved sea resource (28x20) */
  function boatsSprite() {
    var key = 'boats'; if (cache[key]) return cache[key];
    var o = mk(28, 20), c = o[0], x = o[1];
    [[9, 14, 1], [20, 11, 0.8]].forEach(function (b) {
      var bx = b[0], by = b[1], k = b[2];
      x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(bx, by + 2, 7 * k, 1.6 * k, 0, 0, 7); x.fill();
      x.fillStyle = '#8a5a32'; x.beginPath(); x.moveTo(bx - 7 * k, by - 2 * k); x.lineTo(bx + 7 * k, by - 2 * k); x.lineTo(bx + 5 * k, by + 1.5 * k); x.lineTo(bx - 5 * k, by + 1.5 * k); x.fill();
      x.fillStyle = '#b07a48'; x.fillRect(bx - 7 * k, by - 2.6 * k, 14 * k, 1 * k);
      x.strokeStyle = '#4a3222'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(bx, by - 2 * k); x.lineTo(bx, by - 10 * k); x.stroke();
      x.fillStyle = '#efe6d0'; x.beginPath(); x.moveTo(bx + 0.5, by - 10 * k); x.lineTo(bx + 5.5 * k, by - 3.2 * k); x.lineTo(bx + 0.5, by - 3.2 * k); x.fill();
    });
    x.strokeStyle = 'rgba(230,230,220,.7)'; x.lineWidth = 0.5; x.setLineDash([1, 1]); x.beginPath(); x.moveTo(3, 15); x.quadraticCurveTo(9, 19, 15, 15.5); x.stroke(); x.setLineDash([]);
    cache[key] = c; return c;
  }
  /* ---------- resources (24x24, anchor 12,18) ---------- */
  function specialSprite(sp) {
    var key = 's' + sp; if (cache[key]) return cache[key];
    var o = mk(24, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(12, 19, 7, 2.6, 0, 0, 7); x.fill();
    x.lineCap = 'round';
    var drawnIcon = function (bg, glyph, fg) {
      x.fillStyle = 'rgba(0,0,0,.35)'; circ(x, 12, 12.6, 7.4); x.fill();
      x.fillStyle = bg; circ(x, 12, 12, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; circ(x, 12, 12, 7); x.stroke();
      x.fillStyle = fg || '#fff'; x.font = 'bold 9px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(glyph, 12, 12.5);
    };
    var simple = { whales: ['#2d5d7a', 'Wh'], fruit: ['#d35a2a', 'Fr'], buffalo: ['#7a5232', 'Bu'], peat: ['#4c3b26', 'Pe'], coal: ['#2b2b2b', 'Co'], oil: ['#151515', 'Oil'],
      saltpeter: ['#d9d4c3', 'Sa', '#5a4a2a'], aluminium: ['#9aa7b3', 'Al', '#1c2833'], uranium: ['#3f8f2f', 'U', '#eaffd0'], gems: ['#8a3dbf', 'Ge'], silk: ['#d8a7c4', 'Si', '#4a1f38'],
      spices: ['#b8471f', 'Sp'], wine: ['#6e1f3a', 'Wi'], furs: ['#8e6a43', 'Fu'], crabs: ['#c4502a', 'Cr'], coral: ['#e07a6a', 'Co', '#4a1a14'] };
    if (RES_ART[sp]) RES_ART[sp](x);
    else if (simple[sp]) { drawnIcon(simple[sp][0], simple[sp][1], simple[sp][2]); }
    else if (sp === 'pearls') {
      x.fillStyle = '#7a6a8a'; x.beginPath(); x.ellipse(12, 15, 7.5, 4.5, 0, 0, Math.PI); x.fill();
      x.fillStyle = '#9a8aaa'; x.beginPath(); x.ellipse(12, 11, 7.5, 4.5, 0, Math.PI, 0); x.fill();
      [[9.5, 13.5], [12.5, 13], [15, 14]].forEach(function (p) { x.fillStyle = '#f4f2ee'; circ(x, p[0], p[1], 1.7); x.fill(); x.fillStyle = '#fff'; circ(x, p[0] - 0.5, p[1] - 0.6, 0.5); x.fill(); });
    }
    else if (sp === 'wheat') {
      [[-3, 0], [0, -1], [3, 0]].forEach(function (d) {
        x.strokeStyle = '#a7842f'; x.lineWidth = 0.9; line(x, 12 + d[0], 19, 12 + d[0] * 1.3, 8 + d[1]);
        x.fillStyle = '#e6c04f'; for (var k = 0; k < 4; k++) { x.beginPath(); x.ellipse(12 + d[0] * 1.3, 9 + d[1] + k * 2, 1.4, 1, 0, 0, 7); x.fill(); }
      });
    } else if (sp === 'fish') {
      x.fillStyle = '#dfe9ee'; x.beginPath(); x.ellipse(11, 14, 6, 3, -0.2, 0, 7); x.fill();
      poly(x, [16, 12.5, 20.5, 9.5, 20, 16.5]); x.fill();
      x.fillStyle = '#244'; circ(x, 7.5, 13, 0.8); x.fill();
      x.strokeStyle = '#8fb3c2'; x.lineWidth = 0.6; line(x, 9, 11.8, 9, 16);
    } else if (sp === 'game') {
      x.fillStyle = '#8b5a33'; x.beginPath(); x.ellipse(11, 13, 5.5, 2.8, 0, 0, 7); x.fill();
      x.strokeStyle = '#8b5a33'; x.lineWidth = 1.2; line(x, 8, 15, 7.5, 19); line(x, 14, 15, 14.5, 19); line(x, 15.5, 12, 18, 8);
      x.fillStyle = '#8b5a33'; circ(x, 18.5, 7.5, 1.6); x.fill();
      x.strokeStyle = '#4b3522'; x.lineWidth = 0.7; line(x, 18, 6, 16.5, 2.5); line(x, 17.2, 4.4, 15.4, 4); line(x, 19, 6, 20.5, 2.6);
    } else if (sp === 'oasis') {
      x.fillStyle = '#4fa3c7'; x.beginPath(); x.ellipse(12, 17.5, 7, 2.6, 0, 0, 7); x.fill();
      x.strokeStyle = '#7b5a35'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(10, 17); x.quadraticCurveTo(9, 10, 12, 5); x.stroke();
      x.strokeStyle = '#3f8a3a'; x.lineWidth = 1.4; [[-6, 2], [6, 3], [-4, -1], [5, -1]].forEach(function (d) { x.beginPath(); x.moveTo(12, 5); x.quadraticCurveTo(12 + d[0] / 2, 3, 12 + d[0], 5 + d[1]); x.stroke(); });
    } else if (sp === 'gold') {
      [[8, 16, 4], [14, 15, 3.4], [11, 12, 3]].forEach(function (n) {
        poly(x, [n[0] - n[2], n[1] + 1, n[0] - n[2] * 0.4, n[1] - n[2] * 0.8, n[0] + n[2] * 0.7, n[1] - n[2] * 0.6, n[0] + n[2], n[1] + 1.2]);
        x.fillStyle = '#e8b830'; x.fill(); x.fillStyle = '#fff2a8'; circ(x, n[0] - n[2] * 0.25, n[1] - n[2] * 0.3, 0.8); x.fill();
      });
    } else if (sp === 'iron') {
      [[6, 15], [12, 15], [9, 11.5]].forEach(function (p) {
        poly(x, [p[0], p[1], p[0] + 6, p[1], p[0] + 5, p[1] - 3, p[0] + 1, p[1] - 3]); x.fillStyle = '#7d8590'; x.fill();
        x.fillStyle = '#b8c0c8'; x.fillRect(p[0] + 1.2, p[1] - 3, 3.6, 0.9);
      });
    } else if (sp === 'horses') {
      horse(x, 12, 20, { color: null, coat: '#9a6a3e', scale: 0.8 });
    }
    cache[key] = c; return c;
  }


  /* ---------- a sunken ship ---------- */
  var _wreck = null;
  function wreckSprite() {
    if (_wreck) return _wreck;
    var cv = document.createElement('canvas'); cv.width = 56; cv.height = 52; var x = cv.getContext('2d'); x.scale(2, 2);
    x.fillStyle = 'rgba(20,40,52,.45)'; x.beginPath(); x.ellipse(14, 20, 12, 4, 0, 0, 7); x.fill();
    x.strokeStyle = '#5a4630'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(10, 21); x.lineTo(15, 5); x.stroke();
    x.lineWidth = 1.2; x.beginPath(); x.moveTo(11, 11); x.lineTo(19, 13); x.stroke();
    x.fillStyle = 'rgba(220,210,190,.6)'; x.beginPath(); x.moveTo(15, 6); x.lineTo(20, 11); x.lineTo(14, 10); x.fill();
    x.strokeStyle = 'rgba(230,240,245,.7)'; x.lineWidth = 1; x.beginPath(); x.ellipse(13, 21, 7, 2, 0, 0, 7); x.stroke();
    _wreck = cv; return cv;
  }
  /* ---------- a nation's flag: fl = { a, b, p: pattern, e: emblem } in the box x, y, w, h ---------- */
  function drawFlag(x, X, Y, w, h, fl, col) {
    fl = fl || { a: col || '#888', b: '#f2ead8', p: 'plain', e: 'none' };
    var a = fl.a, b = fl.b, p = fl.p, e = fl.e, cx = X + w / 2, cy = Y + h / 2, ec = b;
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    x.fillStyle = a; x.fillRect(X, Y, w, h); x.fillStyle = b; x.strokeStyle = b;
    if (p === 'hband') { x.fillRect(X, Y + h / 3, w, h / 3); ec = a; }
    else if (p === 'vband') { x.fillRect(X + w / 3, Y, w / 3, h); ec = a; }
    else if (p === 'cross') { x.fillRect(X + w * 0.3, Y, w * 0.14, h); x.fillRect(X, Y + h * 0.42, w, h * 0.16); ec = null; }
    else if (p === 'saltire') { x.lineWidth = h / 5; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y + h); x.moveTo(X + w, Y); x.lineTo(X, Y + h); x.stroke(); ec = a; }
    else if (p === 'canton') { x.fillRect(X, Y, w / 2, h / 2); cx = X + w / 4; cy = Y + h / 4; ec = a; }
    else if (p === 'border') { x.lineWidth = Math.max(1, h / 7); x.strokeRect(X + x.lineWidth / 2, Y + x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth); }
    else if (p === 'diagonal') { x.beginPath(); x.moveTo(X + w, Y); x.lineTo(X + w, Y + h); x.lineTo(X, Y + h); x.fill(); ec = null; }
    if (e && e !== 'none') {
      var r = (p === 'canton' ? h / 6 : h / 4);
      if (ec == null) { ec = a; x.fillStyle = b; x.beginPath(); x.arc(cx, cy, r * 1.35, 0, 7); x.fill(); }
      x.fillStyle = ec; x.strokeStyle = ec; x.lineWidth = Math.max(0.6, r / 3);
      if (e === 'star') { x.beginPath(); for (var i = 0; i < 10; i++) { var rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); } x.fill(); }
      else if (e === 'sun') { x.beginPath(); x.arc(cx, cy, r * 0.55, 0, 7); x.fill(); for (var k = 0; k < 8; k++) { var q = k * Math.PI / 4; x.beginPath(); x.moveTo(cx + Math.cos(q) * r * 0.7, cy + Math.sin(q) * r * 0.7); x.lineTo(cx + Math.cos(q) * r * 1.05, cy + Math.sin(q) * r * 1.05); x.stroke(); } }
      else if (e === 'moon') { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = ec === a ? b : a; x.beginPath(); x.arc(cx + r * 0.4, cy - r * 0.15, r * 0.82, 0, 7); x.fill(); }
      else if (e === 'circle') { x.beginPath(); x.arc(cx, cy, r * 0.8, 0, 7); x.fill(); }
      else if (e === 'diamond') { x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r * 0.75, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r * 0.75, cy); x.fill(); }
      else if (e === 'tower') { x.fillRect(cx - r * 0.5, cy - r * 0.5, r, r * 1.4); for (var m = 0; m < 3; m++) x.fillRect(cx - r * 0.5 + m * r * 0.4, cy - r * 0.85, r * 0.2, r * 0.4); }
      else if (e === 'crown') { x.beginPath(); x.moveTo(cx - r, cy + r * 0.6); x.lineTo(cx - r, cy - r * 0.4); x.lineTo(cx - r * 0.5, cy + r * 0.1); x.lineTo(cx, cy - r * 0.7); x.lineTo(cx + r * 0.5, cy + r * 0.1); x.lineTo(cx + r, cy - r * 0.4); x.lineTo(cx + r, cy + r * 0.6); x.fill(); }
    }
    x.restore();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 0.6; x.strokeRect(X, Y, w, h);
  }
  /* ---------- units ---------- */
  var SKIN = '#c8946a';
  function helmet(x, cx, cy, kind, color) {
    if (kind === 'bronze') { x.fillStyle = '#c38c3f'; x.beginPath(); x.arc(cx, cy, 2.6, Math.PI, 0); x.fill(); x.strokeStyle = '#8c2f22'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy - 1.4, 2.4, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
    else if (kind === 'plume') { x.fillStyle = '#9aa1a8'; x.beginPath(); x.arc(cx, cy, 2.6, Math.PI, 0); x.fill(); x.fillStyle = '#c0392b'; x.beginPath(); x.ellipse(cx, cy - 3, 3, 1.2, 0, 0, 7); x.fill(); }
    else if (kind === 'kettle') { x.fillStyle = '#8f969c'; x.beginPath(); x.arc(cx, cy, 2.2, Math.PI, 0); x.fill(); x.beginPath(); x.ellipse(cx, cy, 4, 0.9, 0, 0, 7); x.fill(); }
    else if (kind === 'great') { x.fillStyle = '#a7aeb5'; rrect(x, cx - 2.6, cy - 2.8, 5.2, 5.4, 1.2); x.fill(); x.fillStyle = '#2a2a2a'; x.fillRect(cx - 1.8, cy - 0.4, 3.6, 0.7); x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy - 3.4, 2.2, 1, 0, 0, 7); x.fill(); }
    else if (kind === 'tricorn') { x.fillStyle = '#26231f'; poly(x, [cx - 3.6, cy - 0.4, cx, cy - 3.6, cx + 3.6, cy - 0.4, cx, cy + 0.4]); x.fill(); }
    else if (kind === 'kepi') { x.fillStyle = '#2a3550'; x.fillRect(cx - 2.2, cy - 3, 4.4, 2.8); x.fillRect(cx - 0.4, cy - 0.6, 3.4, 0.8); }
    else if (kind === 'brodie') { x.fillStyle = '#5d6640'; x.beginPath(); x.ellipse(cx, cy - 0.6, 3.8, 1.1, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, cy - 0.6, 2.3, Math.PI, 0); x.fill(); }
    else if (kind === 'straw') { x.fillStyle = '#d9bf73'; x.beginPath(); x.ellipse(cx, cy - 0.4, 4.4, 1.2, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, cy - 0.6, 2, Math.PI, 0); x.fill(); }
    else { x.fillStyle = '#3a2a1e'; x.beginPath(); x.arc(cx, cy - 0.3, 2.5, Math.PI * 0.95, Math.PI * 2.05); x.fill(); }
  }
  function figure(x, px, py, o) {
    var dark = '#2c2520';
    x.lineCap = 'round';
    x.strokeStyle = o.legs || '#3d3229'; x.lineWidth = 1.7;
    line(x, px - 1.5, py, px - 1.1, py - 6); line(x, px + 1.5, py, px + 1.1, py - 6);
    if (o.shield) { x.fillStyle = shade(o.color, -0.35); x.beginPath(); x.ellipse(px - 3.6, py - 8.5, 2.6, 3.8, 0, 0, 7); x.fill(); x.strokeStyle = '#c9a25a'; x.lineWidth = 0.6; x.stroke(); }
    x.fillStyle = o.color; rrect(x, px - 3.1, py - 12.8, 6.2, 7.6, 1.6); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 0.5; x.stroke();
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(px - 3.1, py - 7.2, 6.2, 1);
    x.fillStyle = SKIN; circ(x, px, py - 15.3, 2.3); x.fill();
    helmet(x, px, py - 15.6, o.helm, o.color);
    var arm = o.arm;
    x.lineWidth = 1.1;
    if (arm === 'club') { x.strokeStyle = '#6b4a2c'; x.lineWidth = 1.9; line(x, px + 3.4, py - 8, px + 6, py - 15); }
    else if (arm === 'spear' || arm === 'pike') {
      var top = arm === 'pike' ? 30 : 23;
      x.strokeStyle = '#7a5532'; line(x, px + 4, py + 1, px + 4.8, py - top);
      x.fillStyle = '#c9ccd0'; poly(x, [px + 4.1, py - top + 1, px + 4.9, py - top - 3.5, px + 5.6, py - top + 1]); x.fill();
    } else if (arm === 'sword') { x.strokeStyle = '#d7dbe0'; x.lineWidth = 1.2; line(x, px + 3.8, py - 9, px + 8, py - 17); x.strokeStyle = '#8a6a3a'; line(x, px + 2.8, py - 10, px + 5, py - 8.2); }
    else if (arm === 'shovel') { x.strokeStyle = '#7a5532'; x.lineWidth = 1.2; line(x, px + 3.6, py - 12, px + 6, py + 0.5); x.fillStyle = '#9aa1a8'; poly(x, [px + 5, py - 0.5, px + 7.6, py - 1, px + 7.4, py + 2.6, px + 5.4, py + 2.8]); x.fill(); }
    else if (arm === 'pick') { x.strokeStyle = '#7a5532'; x.lineWidth = 1.2; line(x, px + 3.4, py - 8, px + 6.6, py - 17); x.strokeStyle = '#9aa1a8'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px + 3.4, py - 17.4); x.quadraticCurveTo(px + 6.6, py - 19.4, px + 10, py - 15.6); x.stroke(); }
    else if (arm === 'musket' || arm === 'rifle') {
      x.strokeStyle = '#5b3f26'; x.lineWidth = 1.3; line(x, px + 3.2, py - 5, px + 4.8, py - 20);
      if (arm === 'rifle') { x.strokeStyle = '#c9ccd0'; x.lineWidth = 0.8; line(x, px + 4.8, py - 20, px + 5.1, py - 24); }
    }
    x.strokeStyle = SKIN; x.lineWidth = 1.2; line(x, px + 2.6, py - 11, px + 3.8, py - 8.5);
  }
  function horse(x, px, py, o) {
    var s = o.scale || 1, coat = o.coat || '#7a5534', dk = '#3e2a1a';
    x.save(); x.translate(px, py); x.scale(s, s);
    x.strokeStyle = shade(coat, -0.2); x.lineWidth = 1.5; x.lineCap = 'round';
    line(x, -6, -7, -7, 0); line(x, -3.5, -7, -3, 0); line(x, 4, -7, 3.6, 0); line(x, 6.5, -7, 7.5, 0);
    x.fillStyle = coat; x.beginPath(); x.ellipse(0, -9, 8.6, 4, 0, 0, 7); x.fill();
    poly(x, [5, -11.5, 8, -18.5, 11.6, -17.6, 12.4, -15.2, 9, -14, 8.5, -9.5]); x.fill();
    x.strokeStyle = dk; x.lineWidth = 1.2; line(x, 5.6, -12.5, 8.2, -18.3);
    x.beginPath(); x.moveTo(-8.2, -10); x.quadraticCurveTo(-11.5, -8, -10.4, -3.5); x.stroke();
    if (o.color) {
      x.fillStyle = o.color; rrect(x, -3.4, -13.6, 6.8, 4.4, 1); x.fill();
      x.fillStyle = shade(o.color, -0.2); x.fillRect(-3.4, -10.2, 6.8, 1);
      // rider
      x.fillStyle = o.color; rrect(x, -2.4, -20, 4.8, 7, 1.4); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.5; x.stroke();
      x.fillStyle = SKIN; circ(x, 0, -22.4, 2.2); x.fill();
      helmet(x, 0, -22.7, o.helm, o.color);
      x.lineWidth = 1.1;
      if (o.arm === 'lance') { x.strokeStyle = '#8a6a3a'; line(x, -4, -14, 14, -27); x.fillStyle = o.color; poly(x, [11, -24.8, 14, -27, 12.6, -22.4]); x.fill(); }
      else if (o.arm === 'spear') { x.strokeStyle = '#7a5532'; line(x, 2.5, -13, 5.5, -30); }
      else if (o.arm === 'saber') { x.strokeStyle = '#d7dbe0'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(2.5, -18); x.quadraticCurveTo(6, -22, 7, -27); x.stroke(); }
    }
    x.restore();
  }
  function wheel(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = 1.1; circ(x, cx, cy, r); x.stroke(); x.lineWidth = 0.6; for (var k = 0; k < 3; k++) { var a = k * Math.PI / 3; line(x, cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r); } }
  function siege(x, px, py, o) {
    if (o.arm === 'catapult') {
      x.fillStyle = '#7b5634'; x.fillRect(px - 9, py - 6, 17, 3);
      x.strokeStyle = '#6a4a2c'; x.lineWidth = 1.4; line(x, px - 3, py - 6, px - 1, py - 13); line(x, px + 2, py - 6, px - 1, py - 13);
      x.strokeStyle = '#8b6640'; x.lineWidth = 1.6; line(x, px - 7, py - 7, px + 9, py - 19);
      x.fillStyle = '#5c4026'; circ(x, px + 9.5, py - 19.5, 2); x.fill();
      x.fillStyle = '#9a9a92'; circ(x, px + 9.5, py - 21, 1.3); x.fill();
      wheel(x, px - 6, py - 2.2, 2.8, '#4e3620'); wheel(x, px + 5, py - 2.2, 2.8, '#4e3620');
    } else {
      var art = o.arm === 'artillery';
      x.fillStyle = art ? '#5a6044' : '#6e4c2e';
      poly(x, [px - 10, py - 1, px - 2, py - 6, px + 2, py - 6, px - 6, py - 1]); x.fill();
      x.save(); x.translate(px - 1, py - 8); x.rotate(-0.42);
      x.fillStyle = art ? '#4b5138' : '#2e2f33'; rrect(x, -2, -2, art ? 18 : 14, art ? 3.2 : 4, 1.4); x.fill();
      x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(0, -1.8, art ? 15 : 11, 0.9);
      x.restore();
      if (art) { x.fillStyle = '#4b5138'; poly(x, [px - 3, py - 16, px + 3, py - 18, px + 3, py - 8, px - 3, py - 6]); x.fill(); }
      wheel(x, px, py - 4.5, 4.4, art ? '#2b2d24' : '#4e3620');
    }
    figure(x, px - 12, py + 1, { color: o.color, helm: o.arm === 'catapult' ? 'none' : o.arm === 'cannon' ? 'tricorn' : 'brodie', arm: 'none' });
  }
  function tank(x, px, py, o) {
    x.fillStyle = '#2f3428'; rrect(x, px - 12, py - 6, 24, 6, 3); x.fill();
    x.fillStyle = '#596038'; for (var k = 0; k < 5; k++) { circ(x, px - 9 + k * 4.5, py - 3, 1.5); x.fill(); }
    x.fillStyle = '#66703f'; poly(x, [px - 11, py - 6, px + 11, py - 6, px + 8, py - 11, px - 9, py - 11]); x.fill();
    x.fillStyle = '#7b8650'; rrect(x, px - 5, py - 16, 10, 5.5, 2); x.fill();
    x.fillStyle = o.color; x.fillRect(px - 5, py - 13, 10, 1.6);
    x.strokeStyle = '#3d4329'; x.lineWidth = 1.8; line(x, px + 4.5, py - 13.6, px + 16, py - 15);
  }
  function wagon(x, px, py, o) {
    x.fillStyle = '#7c5735'; x.fillRect(px - 7, py - 10, 13, 5);
    x.fillStyle = '#efe6cf'; x.beginPath(); x.moveTo(px - 7, py - 10); x.bezierCurveTo(px - 7, py - 20, px + 6, py - 20, px + 6, py - 10); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(90,70,40,.5)'; x.lineWidth = 0.6; line(x, px - 3, py - 17.5, px - 3, py - 10); line(x, px + 1.5, py - 17.6, px + 1.5, py - 10);
    wheel(x, px - 4.5, py - 3.6, 3.4, '#4e3620'); wheel(x, px + 3.6, py - 3.6, 3.4, '#4e3620');
    figure(x, px + 11, py + 1, { color: o.color, helm: 'none', arm: 'club' });
  }
  function hullShape(x, px, py, len, h, col, stern) {
    var a = px - len / 2, b = px + len / 2;
    poly(x, [a, py - h - (stern || 0), b + 4, py - h - 1.5, b - 1, py, a + 3, py]); x.fillStyle = col; x.fill();
    x.fillStyle = 'rgba(255,255,255,.14)'; poly(x, [a, py - h - (stern || 0), b + 4, py - h - 1.5, b + 3, py - h + 0.6, a + 0.4, py - h + 1 - (stern || 0)]); x.fill();
    x.fillStyle = 'rgba(0,0,0,.25)'; poly(x, [a + 2, py - 1.6, b - 0.4, py - 1.6, b - 1, py, a + 3, py]); x.fill();
  }
  function sail(x, cx, top, w, h, col) {
    x.fillStyle = col; x.beginPath(); x.moveTo(cx - w / 2, top); x.lineTo(cx + w / 2, top); x.quadraticCurveTo(cx + w / 2 + 2, top + h / 2, cx + w / 2, top + h); x.lineTo(cx - w / 2, top + h); x.quadraticCurveTo(cx - w / 2 + 2, top + h / 2, cx - w / 2, top); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 0.5; x.stroke();
  }
  function mast(x, cx, bot, top) { x.strokeStyle = '#4a3222'; x.lineWidth = 1; line(x, cx, bot, cx, top); }
  function flag(x, cx, top, col) { x.fillStyle = col; poly(x, [cx, top, cx + 6, top + 1.5, cx, top + 3]); x.fill(); }
  function funnel(x, cx, top, bot, col) { x.fillStyle = '#2b2d30'; x.fillRect(cx - 1.8, top, 3.6, bot - top); x.fillStyle = col; x.fillRect(cx - 1.8, top + 1.4, 3.6, 1.8); }
  function smoke(x, cx, top) { x.fillStyle = 'rgba(120,120,120,.55)'; circ(x, cx - 2, top - 3, 2.2); x.fill(); circ(x, cx - 5.5, top - 5.5, 2.8); x.fill(); circ(x, cx - 10, top - 7, 3.2); x.fill(); }
  function turret(x, cx, cy, dir, col) { x.fillStyle = col; rrect(x, cx - 2.6, cy - 2.2, 5.2, 2.6, 1); x.fill(); x.strokeStyle = '#2b2d30'; x.lineWidth = 0.9; line(x, cx + dir * 2, cy - 1.2, cx + dir * 7, cy - 1.8); }
  function ship(x, px, py, hullType, color) {
    var wy = py - 1;
    if (hullType === 'workboat') {
      hullShape(x, px, wy, 18, 4, '#8a5a32', 1);
      mast(x, px - 1, wy - 4, wy - 18); sail(x, px + 2.5, wy - 17, 7, 10, color);
      x.strokeStyle = 'rgba(235,230,215,.8)'; x.lineWidth = 0.6; x.setLineDash([1, 1.2]); x.beginPath(); x.moveTo(px + 9, wy - 3); x.quadraticCurveTo(px + 13, wy + 1, px + 15, wy + 3); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#5a4030'; circ(x, px - 6, wy - 6, 1.6); x.fill();
    } else if (hullType === 'trireme') {
      x.strokeStyle = '#5a3c24'; x.lineWidth = 0.8; for (var k = 0; k < 6; k++) line(x, px - 10 + k * 4, wy - 3, px - 12 + k * 4, wy + 2.5);
      hullShape(x, px, wy, 28, 5, '#7a5232', 2);
      x.fillStyle = '#f2ead6'; circ(x, px + 13.5, wy - 4, 0.9); x.fill();
      mast(x, px, wy - 5, wy - 24); sail(x, px, wy - 22, 13, 12, color);
      x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(px - 6.5, wy - 17, 13, 1.4);
    } else if (hullType === 'galleon' || hullType === 'frigate') {
      var fr = hullType === 'frigate';
      hullShape(x, px, wy, 30, fr ? 7 : 8, fr ? '#3b3530' : '#6b4528', fr ? 1 : 4);
      if (fr) { x.fillStyle = '#d9b44a'; x.fillRect(px - 14, wy - 5, 28, 1.1); x.fillStyle = '#111'; for (k = 0; k < 6; k++) x.fillRect(px - 11 + k * 4.4, wy - 3.6, 1.6, 1.4); }
      [-9, 1, 10].forEach(function (mx, n) { var hgt = n === 1 ? 30 : 25; mast(x, px + mx, wy - 6, wy - hgt); sail(x, px + mx, wy - hgt + 3, n === 1 ? 11 : 9, 8, '#f3ede0'); sail(x, px + mx, wy - hgt + 12, n === 1 ? 12 : 10, 7, '#e8e0cf'); });
      flag(x, px + 1, wy - 33, color);
      if (!fr) { x.fillStyle = '#5a3a20'; x.fillRect(px - 15, wy - 13, 7, 5); x.fillStyle = color; x.fillRect(px - 15, wy - 10.6, 7, 1.2); }
    } else if (hullType === 'ironclad') {
      hullShape(x, px, wy, 32, 4.5, '#3a3f45', 0);
      x.fillStyle = '#4b5158'; poly(x, [px - 9, wy - 4.5, px + 7, wy - 4.5, px + 5, wy - 10, px - 7, wy - 10]); x.fill();
      x.fillStyle = '#16181a'; for (k = 0; k < 3; k++) x.fillRect(px - 5 + k * 4, wy - 7.6, 1.6, 1.4);
      funnel(x, px, wy - 18, wy - 10, color); smoke(x, px, wy - 18);
    } else if (hullType === 'transport') {
      hullShape(x, px, wy, 34, 7, '#6e767d', 1);
      x.fillStyle = '#e9ecee'; x.fillRect(px - 14, wy - 14, 9, 7); x.fillStyle = '#3b4f63'; x.fillRect(px - 13, wy - 12.4, 7, 1.4);
      funnel(x, px - 10, wy - 20, wy - 14, color);
      ['#a5683d', '#7d8b5a', '#8a5a4a'].forEach(function (col, n) { x.fillStyle = col; x.fillRect(px - 2 + n * 5, wy - 11, 4.4, 4); });
    } else {
      var big = hullType === 'battleship';
      hullShape(x, px, wy, big ? 40 : 36, big ? 6.5 : 4.5, big ? '#6f7880' : '#7d8892', 0);
      x.fillStyle = big ? '#7e878f' : '#8c97a0';
      if (big) { poly(x, [px - 6, wy - 6.5, px + 6, wy - 6.5, px + 4, wy - 16, px - 3, wy - 16]); x.fill(); x.fillRect(px - 1, wy - 22, 2.4, 6); funnel(x, px - 8, wy - 14, wy - 6.5, color); turret(x, px + 13, wy - 6.5, 1, '#6a737b'); turret(x, px + 7.5, wy - 9, 1, '#6a737b'); turret(x, px - 15, wy - 6.5, -1, '#6a737b'); }
      else { x.fillRect(px - 3, wy - 10, 7, 5.5); x.fillStyle = '#3b4f63'; x.fillRect(px - 2, wy - 9, 5, 1.2); funnel(x, px - 7, wy - 12, wy - 4.5, color); funnel(x, px - 11, wy - 11, wy - 4.5, color); turret(x, px + 11, wy - 4.5, 1, '#6c767f'); turret(x, px - 16, wy - 4.5, -1, '#6c767f'); }
    }
  }
  /* hand-drawn looks (the Freeciv art uses each unit's `art` sprite instead) */
  var LOOK = {
    crossbowman: { arm: 'spear', helm: 'kettle' }, machinegun: { arm: 'rifle', helm: 'brodie' }, antitank: { arm: 'rifle', helm: 'brodie' }, specialforces: { arm: 'rifle', helm: 'brodie' },
    gaesatae: { arm: 'sword', helm: 'none', shield: 1 }, cataphract: { arm: 'lance', helm: 'great' }, wingedhussar: { arm: 'lance', helm: 'kettle' },
    trebuchet: { arm: 'catapult' }, domrey: { arm: 'catapult' }, privateer: { hull: 'frigate' }, seabeggar: { hull: 'frigate' }, nau: { hull: 'galleon' },
    warrior: { arm: 'club', helm: 'none' }, jaguar: { arm: 'club', helm: 'plume' }, archer: { arm: 'spear', helm: 'none' }, slinger: { arm: 'club', helm: 'straw' }, bowman: { arm: 'spear', helm: 'bronze' },
    spearman: { arm: 'spear', helm: 'bronze', shield: 1 }, hoplite: { arm: 'spear', helm: 'plume', shield: 1 }, swordsman: { arm: 'sword', helm: 'bronze', shield: 1 }, legion: { arm: 'sword', helm: 'plume', shield: 1 }, immortal: { arm: 'spear', helm: 'kettle', shield: 1 },
    pikeman: { arm: 'pike', helm: 'kettle' }, chukonu: { arm: 'spear', helm: 'kettle' }, samurai: { arm: 'sword', helm: 'kettle' }, impi: { arm: 'spear', helm: 'none', shield: 1 },
    musketman: { arm: 'musket', helm: 'tricorn' }, janissary: { arm: 'musket', helm: 'great' }, minuteman: { arm: 'musket', helm: 'tricorn' },
    rifleman: { arm: 'rifle', helm: 'kepi' }, guard: { arm: 'rifle', helm: 'great' }, mehalsefari: { arm: 'rifle', helm: 'kepi' }, infantry: { arm: 'rifle', helm: 'brodie' }, marines: { arm: 'rifle', helm: 'brodie' }, paratroopers: { arm: 'rifle', helm: 'brodie' },
    horseman: { arm: 'spear', helm: 'none' }, chariot: { arm: 'spear', helm: 'bronze' }, warchariot: { arm: 'spear', helm: 'bronze' }, elephant: { arm: 'spear', helm: 'none' }, knight: { arm: 'lance', helm: 'great' }, crusader: { arm: 'saber', helm: 'great' },
    mandekalu: { arm: 'lance', helm: 'kettle' }, keshik: { arm: 'saber', helm: 'kettle' }, camelarcher: { arm: 'saber', helm: 'none' }, conquistador: { arm: 'saber', helm: 'kettle' },
    dragoon: { arm: 'saber', helm: 'tricorn' }, cavalry: { arm: 'saber', helm: 'kepi' }, cossack: { arm: 'saber', helm: 'kepi' },
    catapult: { arm: 'catapult' }, cannon: { arm: 'cannon' }, artillery: { arm: 'artillery' }, howitzer: { arm: 'artillery' },
    gadmiral: { hull: 'galleon' }, workboat: { hull: 'workboat' }, trireme: { hull: 'trireme' }, longship: { hull: 'trireme' }, caravel: { hull: 'galleon' }, galleon: { hull: 'galleon' }, frigate: { hull: 'frigate' }, shipline: { hull: 'frigate' }, turtleship: { hull: 'frigate' },
    ironclad: { hull: 'ironclad' }, transport: { hull: 'transport' }, destroyer: { hull: 'destroyer' }, cruiser: { hull: 'destroyer' }, submarine: { hull: 'ironclad' }, aegis: { hull: 'destroyer' }, battleship: { hull: 'battleship' }, carrier: { hull: 'battleship' }
  };
  function plane(x, px, py, type, color) {
    var heli = type === 'helicopter', big = /bomber/.test(type), stealth = /stealth/.test(type), body = stealth ? '#2b2f36' : '#8f989f';
    x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(px, py + 1, big ? 15 : 11, 3.5, 0, 0, 7); x.fill();
    var ay = py - 18;
    if (type === 'zeppelin') {                       // a long silver envelope with a gondola beneath
      var zg = x.createLinearGradient(0, ay - 7, 0, ay + 6); zg.addColorStop(0, '#e4e6e2'); zg.addColorStop(1, '#8e948f');
      x.fillStyle = zg; x.beginPath(); x.ellipse(px, ay - 2, 17, 6.5, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(80,80,80,.45)'; x.lineWidth = 0.6; for (var zr = -10; zr <= 10; zr += 5) line(x, px + zr, ay - 8, px + zr, ay + 4);
      x.fillStyle = '#7a8078'; poly(x, [px - 15, ay - 2, px - 20, ay - 8, px - 18, ay - 2, px - 20, ay + 4]); x.fill();
      x.fillStyle = '#5a4a3a'; rrect(x, px - 4, ay + 4, 8, 3, 1); x.fill();
      x.fillStyle = color; x.fillRect(px + 4, ay - 4, 6, 3);
      return;
    }
    if (type === 'spyplane') {                       // long glider wings, all black
      x.fillStyle = '#23262c'; x.beginPath(); x.ellipse(px, ay, 13, 2.2, 0, 0, 7); x.fill();
      poly(x, [px + 1, ay - 1, px - 2, ay - 15, px - 4, ay - 15, px - 3, ay - 1, px - 3, ay + 1, px - 4, ay + 15, px - 2, ay + 15, px + 1, ay + 1]); x.fill();
      poly(x, [px - 11, ay, px - 14, ay - 5, px - 12, ay - 5, px - 8, ay]); x.fill();
      x.fillStyle = color; circ(x, px - 3, ay - 11, 1.3); x.fill(); circ(x, px - 3, ay + 11, 1.3); x.fill();
      return;
    }
    if (heli) {
      x.fillStyle = body; x.beginPath(); x.ellipse(px, ay, 8, 4.4, 0, 0, 7); x.fill();
      x.fillRect(px - 16, ay - 1, 10, 2); x.fillStyle = '#3b4f63'; x.beginPath(); x.ellipse(px + 3.5, ay - 1, 3, 2.2, 0, 0, 7); x.fill();
      x.strokeStyle = '#222'; x.lineWidth = 1.2; line(x, px - 15, ay - 7, px + 15, ay - 5); line(x, px, ay - 4, px, ay - 6.5);
      x.fillStyle = color; x.fillRect(px - 5, ay + 1.5, 7, 1.6);
      return;
    }
    var span = big ? 17 : 12, len = big ? 15 : 11;
    x.fillStyle = body;
    if (stealth) { poly(x, [px + len, ay, px - len * 0.4, ay - span * 0.6, px - len * 0.7, ay, px - len * 0.4, ay + span * 0.6]); x.fill(); }
    else {
      x.beginPath(); x.ellipse(px, ay, len, 2.6, 0, 0, 7); x.fill();
      poly(x, [px + 2, ay - 1, px - 4, ay - span * 0.55, px - 7, ay - span * 0.55, px - 3, ay - 1, px - 3, ay + 1, px - 7, ay + span * 0.55, px - 4, ay + span * 0.55, px + 2, ay + 1]); x.fill();
      poly(x, [px - len + 2, ay, px - len - 1, ay - 5, px - len + 1, ay - 5, px - len + 5, ay]); x.fill();
      x.fillStyle = '#3b4f63'; x.beginPath(); x.ellipse(px + len * 0.55, ay - 0.8, 2.6, 1.3, 0, 0, 7); x.fill();
    }
    x.fillStyle = color; circ(x, px - 3, ay - span * 0.4, 1.6); x.fill(); circ(x, px - 3, ay + span * 0.4, 1.6); x.fill();
  }
  /* the creatures of the strange worlds: the walking dead, wights, a minotaur, a cyclops, machine drones and the Core */
  function strangeCreature(x, type, px, py) {
    x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 10, 3, 0, 0, 7); x.fill();
    if (type === 'zombie' || type === 'wight') {
      var w = type === 'wight', skin = w ? '#c9d6e2' : '#8fa47a', cloth = w ? '#2a2f3a' : '#5a4a3a';
      if (w) { x.fillStyle = 'rgba(160,220,255,.25)'; x.beginPath(); x.ellipse(px, py - 14, 11, 17, 0, 0, 7); x.fill(); }
      x.fillStyle = cloth; x.fillRect(px - 4, py - 10, 3, 10); x.fillRect(px + 1, py - 10, 3, 10);
      x.fillStyle = cloth; poly(x, [px - 6, py - 22, px + 6, py - 22, px + 5, py - 9, px - 5, py - 9]); x.fill();
      x.strokeStyle = skin; x.lineWidth = 2.4; line(x, px + 4, py - 20, px + 12, py - 18); line(x, px - 4, py - 20, px + 6, py - 16);   // arms reaching out
      x.fillStyle = skin; circ(x, px, py - 26, 4.2); x.fill();
      x.fillStyle = w ? '#7fdcff' : '#d23a2a'; x.fillRect(px - 2.4, py - 27, 1.4, 1.4); x.fillRect(px + 1, py - 27, 1.4, 1.4);
      if (w) { x.fillStyle = '#c9a14a'; poly(x, [px - 4, py - 30, px - 3, py - 33, px - 1, py - 31, px, py - 34, px + 1, py - 31, px + 3, py - 33, px + 4, py - 30]); x.fill(); }
    } else if (type === 'minotaur') {
      x.fillStyle = '#6a3e24'; x.fillRect(px - 5, py - 11, 4, 11); x.fillRect(px + 1, py - 11, 4, 11);
      x.fillStyle = '#8a5432'; rrect(x, px - 8, py - 26, 16, 16, 4); x.fill();
      x.fillStyle = '#5a3420'; circ(x, px, py - 30, 5.5); x.fill();
      x.strokeStyle = '#efe6cf'; x.lineWidth = 2; x.beginPath(); x.arc(px - 6, py - 33, 4, Math.PI * 0.2, Math.PI * 1.1, true); x.stroke(); x.beginPath(); x.arc(px + 6, py - 33, 4, Math.PI * 0.8, Math.PI * 1.9); x.stroke();
      x.strokeStyle = '#8a8a8a'; x.lineWidth = 2; line(x, px + 9, py - 30, px + 9, py - 6); x.fillStyle = '#b0b0b0'; poly(x, [px + 9, py - 30, px + 15, py - 26, px + 9, py - 22]); x.fill();
    } else if (type === 'cyclops') {
      x.fillStyle = '#9a8a6a'; x.fillRect(px - 6, py - 12, 5, 12); x.fillRect(px + 1, py - 12, 5, 12);
      x.fillStyle = '#b9a47e'; rrect(x, px - 10, py - 30, 20, 19, 6); x.fill();
      x.fillStyle = '#7a5a3a'; x.fillRect(px - 10, py - 16, 20, 4);
      x.fillStyle = '#b9a47e'; circ(x, px, py - 35, 6.5); x.fill();
      x.fillStyle = '#fff'; circ(x, px, py - 36, 2.8); x.fill(); x.fillStyle = '#2a2a2a'; circ(x, px, py - 36, 1.4); x.fill();
      x.fillStyle = '#6a5a4a'; x.beginPath(); x.ellipse(px - 13, py - 20, 3, 9, 0.3, 0, 7); x.fill();     // a club
    } else if (type === 'drone') {
      x.fillStyle = 'rgba(255,60,60,.25)'; x.beginPath(); x.ellipse(px, py - 2, 12, 3, 0, 0, 7); x.fill();
      x.fillStyle = '#2b2f36'; rrect(x, px - 7, py - 22, 14, 8, 3); x.fill();
      x.strokeStyle = '#4a4f58'; x.lineWidth = 1.6; line(x, px - 7, py - 18, px - 15, py - 22); line(x, px + 7, py - 18, px + 15, py - 22); line(x, px - 7, py - 16, px - 15, py - 12); line(x, px + 7, py - 16, px + 15, py - 12);
      [[-15, -22], [15, -22], [-15, -12], [15, -12]].forEach(function (q) { x.fillStyle = 'rgba(200,210,220,.5)'; x.beginPath(); x.ellipse(px + q[0], py + q[1], 5, 1.6, 0, 0, 7); x.fill(); });
      x.fillStyle = '#ff3a3a'; circ(x, px, py - 18, 2); x.fill();
    } else {                                                   // the Machine Core: a black obelisk with a red eye
      var g = x.createLinearGradient(px - 9, 0, px + 9, 0); g.addColorStop(0, '#3a3f48'); g.addColorStop(1, '#101216');
      x.fillStyle = g; poly(x, [px - 9, py, px - 6, py - 40, px + 6, py - 40, px + 9, py]); x.fill();
      x.strokeStyle = 'rgba(255,60,60,.7)'; x.lineWidth = 0.8; for (var k = 8; k < 38; k += 6) line(x, px - 7, py - k, px + 7, py - k);
      x.fillStyle = 'rgba(255,40,40,.35)'; circ(x, px, py - 28, 6); x.fill(); x.fillStyle = '#ff2a2a'; circ(x, px, py - 28, 2.6); x.fill();
    }
  }
  /* the Visitors' craft: a silver saucer with a glowing dome, or the great dark mothership with its ring of lights */
  function visitorCraft(x, px, mother) {
    var cy = mother ? 26 : 24, rw = mother ? 23 : 15, rh = mother ? 8 : 5;
    x.fillStyle = 'rgba(120,230,255,.22)'; x.beginPath(); x.moveTo(px - rw * 0.35, cy + 2); x.lineTo(px + rw * 0.35, cy + 2); x.lineTo(px + rw * 0.7, 46); x.lineTo(px - rw * 0.7, 46); x.fill();   // the beam
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(px, 44, rw * 0.8, 3.5, 0, 0, 7); x.fill();
    var g = x.createLinearGradient(0, cy - rh, 0, cy + rh);
    g.addColorStop(0, mother ? '#6a7480' : '#e8eef4'); g.addColorStop(0.5, mother ? '#3a424c' : '#a9b6c2'); g.addColorStop(1, mother ? '#1e242a' : '#6a7682');
    x.fillStyle = g; x.beginPath(); x.ellipse(px, cy, rw, rh, 0, 0, 7); x.fill();
    x.strokeStyle = mother ? '#8a96a2' : '#ffffff'; x.lineWidth = 0.8; x.stroke();
    x.fillStyle = mother ? 'rgba(120,255,170,.85)' : 'rgba(140,235,255,.9)';            // the dome
    x.beginPath(); x.ellipse(px, cy - rh * 0.4, rw * 0.38, rh * (mother ? 1.3 : 1.6), 0, Math.PI, 0); x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(px - rw * 0.12, cy - rh * 1.1, rw * 0.1, rh * 0.35, 0, 0, 7); x.fill();
    var n = mother ? 10 : 6;
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; if (Math.sin(a) < -0.2) continue; x.fillStyle = i % 2 ? '#ffd54a' : '#7af0ff'; circ(x, px + Math.cos(a) * rw * 0.82, cy + Math.sin(a) * rh * 0.6 + 1, mother ? 1.4 : 1); x.fill(); }
  }
  function unitSprite(type, color) {
    var key = 'u' + type + color; if (cache[key]) return cache[key];
    var o = mk(48, 48), c = o[0], x = o[1], ut = U[type], px = 24, py = 40;
    if (ut.alien) { visitorCraft(x, px, ut.mother); cache[key] = c; return c; }
    if (ut.undead || ut.beast || ut.machine) { strangeCreature(x, type, px, py); cache[key] = c; return c; }
    if (ut.skim) {                                   // a hovercraft: a hull on a black skirt, with a big fan at the back
      x.fillStyle = 'rgba(220,240,255,.35)'; x.beginPath(); x.ellipse(px, py, 17, 5, 0, 0, 7); x.fill();
      x.fillStyle = '#26282c'; rrect(x, px - 15, py - 7, 30, 6, 3); x.fill();
      x.fillStyle = '#8d9aa4'; rrect(x, px - 13, py - 13, 24, 7, 2); x.fill();
      x.fillStyle = '#3b4f63'; x.fillRect(px + 2, py - 12, 7, 3);
      x.strokeStyle = '#3a3e44'; x.lineWidth = 1.4; x.beginPath(); x.arc(px - 11, py - 18, 5.5, 0, 7); x.stroke();
      x.lineWidth = 0.8; line(x, px - 16, py - 18, px - 6, py - 18); line(x, px - 11, py - 23, px - 11, py - 13);
      x.fillStyle = color; x.fillRect(px - 6, py - 11, 6, 2);
      cache[key] = c; return c;
    }
    if (ut.robot) {                                  // a giant robot: steel body, glowing visor, cannon arm
      x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 12, 3.6, 0, 0, 7); x.fill();
      x.fillStyle = '#5c636b'; x.fillRect(px - 7, py - 12, 5, 12); x.fillRect(px + 2, py - 12, 5, 12);          // legs
      x.fillStyle = '#3a3f45'; x.fillRect(px - 8, py - 2, 7, 3); x.fillRect(px + 1, py - 2, 7, 3);               // feet
      var rg = x.createLinearGradient(px - 10, 0, px + 10, 0); rg.addColorStop(0, '#a9b3bc'); rg.addColorStop(1, '#5f6870');
      x.fillStyle = rg; rrect(x, px - 10, py - 30, 20, 19, 3); x.fill();                                         // body
      x.fillStyle = color; x.fillRect(px - 10, py - 22, 20, 2.4);
      x.fillStyle = '#7f8992'; rrect(x, px - 5, py - 38, 10, 8, 2); x.fill();                                    // head
      x.fillStyle = '#ff4a3a'; x.fillRect(px - 4, py - 35.5, 8, 2);                                               // visor
      x.fillStyle = '#5c636b'; x.fillRect(px - 15, py - 29, 5, 13);                                               // arm
      x.fillStyle = '#3a3f45'; x.fillRect(px + 10, py - 28, 10, 5); x.fillRect(px + 18, py - 27, 6, 3);           // cannon arm
      x.fillStyle = 'rgba(120,220,255,.9)'; circ(x, px, py - 26, 2); x.fill();
      cache[key] = c; return c;
    }
    if (ut.kind === 'ship') {
      x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.ellipse(px, py + 1, 19, 4, 0, 0, 7); x.fill();
      x.strokeStyle = color; x.lineWidth = 1.6; x.globalAlpha = 0.9; x.beginPath(); x.ellipse(px, py + 1, 19, 4, 0, 0, 7); x.stroke(); x.globalAlpha = 1;
      ship(x, px - 1, py + 1, (LOOK[type] || {}).hull || 'destroyer', color);
      cache[key] = c; return c;
    }
    x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 13, 4.6, 0, 0, 7); x.fill();
    x.strokeStyle = color; x.lineWidth = 1.6; x.globalAlpha = 0.9; x.beginPath(); x.ellipse(px, py + 1, 13, 4.6, 0, 0, 7); x.stroke(); x.globalAlpha = 1;
    var lk = LOOK[type] || {}, opt = { color: color, arm: lk.arm || (ut.gun ? 'rifle' : 'spear'), helm: lk.helm || (ut.gun ? 'brodie' : 'none'), shield: lk.shield };
    if (ut.kind === 'air') { plane(x, px, py, type, color); cache[key] = c; return c; }
    if (ut.kind === 'missile') {    // a missile upright on its launch stand
      x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py, 13, 3.5, 0, 0, 7); x.fill();
      x.fillStyle = '#4a4f55'; x.fillRect(px - 10, py - 4, 20, 4);
      x.fillStyle = '#e8e6df'; x.beginPath(); x.moveTo(px - 3.5, py - 4); x.lineTo(px - 3.5, py - 26); x.quadraticCurveTo(px, py - 36, px + 3.5, py - 26); x.lineTo(px + 3.5, py - 4); x.fill();
      x.fillStyle = color; x.fillRect(px - 3.5, py - 20, 7, 4);
      x.fillStyle = '#5a5f66'; x.beginPath(); x.moveTo(px - 3.5, py - 10); x.lineTo(px - 8, py - 4); x.lineTo(px - 3.5, py - 4); x.fill(); x.beginPath(); x.moveTo(px + 3.5, py - 10); x.lineTo(px + 8, py - 4); x.lineTo(px + 3.5, py - 4); x.fill();
      x.fillStyle = '#f2c230'; circ(x, px, py - 14, 2.2); x.fill(); x.fillStyle = '#2b1f05'; circ(x, px, py - 14, 0.8); x.fill();
      cache[key] = c; return c;
    }
    if (ut.kind === 'explorer') { figure(x, px, py, { color: color, helm: 'straw', arm: 'club' }); cache[key] = c; return c; }
    if (ut.kind === 'diplomat') { figure(x, px, py, { color: color, helm: ut.spy ? 'kepi' : 'great', arm: 'none' }); cache[key] = c; return c; }
    if (ut.kind === 'missionary' || ut.gp === 'faith') {      // robed figure with a halo
      figure(x, px, py, { color: color, helm: 'none', arm: 'none' });
      x.strokeStyle = '#ffe08a'; x.lineWidth = 1.6; x.beginPath(); x.ellipse(px, py - 33, 6, 2.2, 0, 0, 7); x.stroke();
      if (ut.gp === 'faith') { x.fillStyle = 'rgba(255,224,138,.25)'; circ(x, px, py - 24, 13); x.fill(); }
      cache[key] = c; return c;
    }
    if (ut.kind === 'great') {
      figure(x, px, py, { color: color, helm: { war: 'great', science: 'none', culture: 'plume', gold: 'tricorn', production: 'brodie' }[ut.gp] || 'none', arm: ut.gp === 'war' ? 'saber' : 'none' });
      x.fillStyle = '#f2c94c'; x.strokeStyle = '#6b4a10'; x.lineWidth = 0.8; var sx = px + 9, sy = py - 30;
      x.beginPath(); for (var si = 0; si < 10; si++) { var rr = si % 2 ? 2.2 : 5, an = -Math.PI / 2 + si * Math.PI / 5; x.lineTo(sx + Math.cos(an) * rr, sy + Math.sin(an) * rr); } x.closePath(); x.fill(); x.stroke();
      cache[key] = c; return c;
    }
    if (ut.kind === 'foot') { figure(x, px - 5, py - 2, opt); figure(x, px + 4, py + 1, opt); }
    else if (ut.kind === 'horse') horse(x, px - 1, py + 1, opt);
    else if (ut.kind === 'siege') siege(x, px + 3, py + 1, { color: color, arm: lk.arm || 'artillery' });
    else if (ut.kind === 'tank') tank(x, px, py + 1, opt);
    else if (ut.kind === 'caravan') {
      horse(x, px + 2, py + 1, { color: null, coat: '#b08a5a', scale: 0.95 });
      x.fillStyle = '#8a5a34'; x.fillRect(px - 4, py - 15, 6, 5); x.fillStyle = '#c9a66b'; x.fillRect(px + 2.5, py - 14, 5, 4.5);
      x.fillStyle = color; x.fillRect(px - 4, py - 13, 11.5, 1.4);
      figure(x, px - 10, py + 1, { color: color, helm: 'straw', arm: 'club' });
    }
    else if (ut.kind === 'worker') { var hh = ut.work ? 'brodie' : 'straw'; figure(x, px - 5, py - 2, { color: color, helm: hh, arm: 'pick' }); figure(x, px + 4, py + 1, { color: color, helm: hh, arm: 'shovel' }); }
    else wagon(x, px - 3, py + 1, opt);
    cache[key] = c; return c;
  }

  /* ---------- cities (80x72, centre 40,48) ---------- */
  function box(x, cx, cy, hw, h, wall, roof, roofH) {
    var L = [cx - hw, cy], Bt = [cx, cy + hw / 2], Rt = [cx + hw, cy], Tp = [cx, cy - hw / 2];
    poly(x, [L[0], L[1], Bt[0], Bt[1], Bt[0], Bt[1] - h, L[0], L[1] - h]); x.fillStyle = shade(wall, 0.08); x.fill();
    poly(x, [Bt[0], Bt[1], Rt[0], Rt[1], Rt[0], Rt[1] - h, Bt[0], Bt[1] - h]); x.fillStyle = shade(wall, -0.2); x.fill();
    if (roofH) {
      var ax = cx, ay = cy - h - roofH;
      poly(x, [L[0], L[1] - h, Bt[0], Bt[1] - h, ax, ay]); x.fillStyle = shade(roof, 0.05); x.fill();
      poly(x, [Bt[0], Bt[1] - h, Rt[0], Rt[1] - h, ax, ay]); x.fillStyle = shade(roof, -0.25); x.fill();
      poly(x, [L[0], L[1] - h, Tp[0], Tp[1] - h, ax, ay]); x.fillStyle = shade(roof, 0.15); x.fill();
    } else { poly(x, [L[0], L[1] - h, Tp[0], Tp[1] - h, Rt[0], Rt[1] - h, Bt[0], Bt[1] - h]); x.fillStyle = roof || shade(wall, 0.18); x.fill(); }
    return [ax || cx, (ay || cy - h)];
  }
  var SLOTS = [[0, -10], [-13, -5], [13, -5], [-22, 1], [22, 1], [-8, 2], [8, 2], [0, 8], [-15, 9], [15, 9], [0, -1]];
  /* how each culture builds before the industrial age */
  var CITY_STYLE = {
    european: { wall: null },
    classical: { wall: '#efe7d6', roof: '#b9583a', rmul: 0.8 },
    babylonian: { wall: '#e2c996', roof: '#cdb27c', flat: true, dome: '#3c7a9a' },
    asian: { wall: '#ece2cc', roof: '#6e2f26', rmul: 1.1, eaves: true, tower: 'pagoda' },
    tropical: { wall: '#c89a68', roof: '#a8843e', rmul: 1.6, round: true },
    celtic: { wall: '#cbb68f', roof: '#5b4b3b', rmul: 1.3, beams: true }
  };
  /* ---------- what a city has built, shown around it on the map ----------
     Below the city: the star-shaped bastions of a Star Fort. Above it: a Castle keep, the dish of a Defence Grid,
     and a pier with a moored ship for a Harbour (on the side facing the water). */
  /* a wonder going up beside the city: a timber or steel frame that rises with the work done (f, 0 to 1), and a crane */
  function drawScaffold(ctx, p, f, seed) {
    var bx = p[0] + 16, by = p[1] + 6, w = 22, h = 8 + 26 * f, lv = Math.max(1, Math.round(h / 7));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(bx + w / 2, by + 1, w * 0.65, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(214,196,160,.9)'; ctx.fillRect(bx + 2, by - h * 0.82, w - 4, h * 0.82);                        // the walls rising inside
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 1.2;
    for (var i = 0; i <= 3; i++) { var xx = bx + i * w / 3; ctx.beginPath(); ctx.moveTo(xx, by); ctx.lineTo(xx, by - h); ctx.stroke(); }   // poles
    for (var j = 1; j <= lv; j++) { var yy = by - j * h / lv; ctx.beginPath(); ctx.moveTo(bx - 1, yy); ctx.lineTo(bx + w + 1, yy); ctx.stroke(); }   // planks
    ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + w / 3, by - h / lv); ctx.moveTo(bx + w / 3, by); ctx.lineTo(bx + 2 * w / 3, by - h / lv); ctx.stroke();   // braces
    // the crane: a mast and jib swinging slowly over the site
    var mx = bx + w + 5, top = by - h - 14, sw = Math.sin((Date.now() / 3000) + seed) * 0.25;
    ctx.strokeStyle = '#d8a83a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(mx, by); ctx.lineTo(mx, top); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(mx + 5, top); ctx.lineTo(mx - 20 * Math.cos(sw), top + 20 * Math.sin(sw) * 0.3); ctx.stroke();
    var hx = mx - 14 * Math.cos(sw), hy = top + 14 * Math.sin(sw) * 0.3;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + 9); ctx.stroke();
    ctx.fillStyle = '#9a8a6a'; ctx.fillRect(hx - 2, hy + 9, 4, 3);
    ctx.restore();
  }
  function cityExtrasBelow(ctx, c, p, seen) {
    if (!Engine.hasB(c, 'starfort')) return;
    ctx.save(); ctx.globalAlpha = seen ? 0.95 : 0.55;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 24 : 34; ctx.lineTo(p[0] + Math.cos(a) * r, p[1] + 2 + Math.sin(a) * r * 0.5); }
    ctx.closePath(); ctx.fillStyle = 'rgba(120,108,88,.55)'; ctx.fill(); ctx.strokeStyle = '#d8ccb0'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }
  function cityExtrasAbove(ctx, c, p, seen, color) {
    ctx.save(); if (!seen) ctx.globalAlpha = 0.6;
    var WB = RULES.BUILDINGS[c.build];
    if (WB && WB.wonder && c.shields > 0) drawScaffold(ctx, p, Math.min(1, c.shields / Math.max(1, Engine.itemCost(c.build, c.civ, c))), c.id);
    if (Engine.hasB(c, 'castle') && !Engine.hasB(c, 'defencegrid')) {          // a stone keep with a banner, at the back left
      ctx.save(); ctx.translate(p[0] - 19, p[1] - 6); ctx.scale(1.35, 1.35); var kx = 0, ky = 0;
      ctx.fillStyle = '#9a9184'; ctx.fillRect(kx - 5, ky - 14, 10, 16); ctx.fillStyle = '#b4ab9c'; ctx.fillRect(kx - 5, ky - 14, 4, 16);
      ctx.fillStyle = '#9a9184'; for (var b = 0; b < 3; b++) ctx.fillRect(kx - 6 + b * 4.5, ky - 17, 3, 3);
      ctx.fillStyle = '#3a3026'; ctx.fillRect(kx - 1.2, ky - 4, 2.4, 6);
      ctx.strokeStyle = '#3a3026'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(kx, ky - 17); ctx.lineTo(kx, ky - 26); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(kx, ky - 26); ctx.lineTo(kx + 7, ky - 23.5); ctx.lineTo(kx, ky - 21); ctx.fill();
      ctx.restore();
    }
    if (Engine.hasB(c, 'defencegrid')) {                                       // a radar dish on a mast, at the back right
      var rx = p[0] + 21, ry = p[1] - 14;
      ctx.strokeStyle = '#c8ccd2'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(rx, ry + 8); ctx.lineTo(rx, ry - 4); ctx.stroke();
      ctx.fillStyle = '#e6e9ee'; ctx.beginPath(); ctx.ellipse(rx, ry - 7, 7, 3.6, -0.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#7d848c'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#ff5a40'; ctx.beginPath(); ctx.arc(rx, ry - 4.5, 1.2, 0, 7); ctx.fill();
    }
    if (Engine.hasB(c, 'harbour')) {                                          // a pier out to the nearest water, with a ship tied up
      var d = null; [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(function (q) { var X = c.x + q[0], Y = c.y + q[1]; if (Engine.inb(X, Y) && Engine.isWater(X, Y)) { d = q; return true; } return false; });
      if (d) {
        var w = worldOf(c.x + d[0], c.y + d[1]), ex = p[0] + (w[0] - p[0]) * 0.62, ey = p[1] + (w[1] - p[1]) * 0.62, sx = p[0] + (w[0] - p[0]) * 0.28, sy = p[1] + (w[1] - p[1]) * 0.28;
        ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#b88a58'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(sx, sy - 0.8); ctx.lineTo(ex, ey - 0.8); ctx.stroke();
        ctx.save(); ctx.translate(ex + 9, ey + 2); ctx.scale(1.45, 1.45); var bx = 0, by = 0;
        ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.moveTo(bx - 8, by - 2); ctx.lineTo(bx + 8, by - 2); ctx.lineTo(bx + 5.5, by + 2); ctx.lineTo(bx - 5.5, by + 2); ctx.fill();
        ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(bx, by - 13); ctx.stroke();
        ctx.fillStyle = '#f0e8d4'; ctx.beginPath(); ctx.moveTo(bx + 0.6, by - 12.5); ctx.lineTo(bx + 6.5, by - 4); ctx.lineTo(bx + 0.6, by - 4); ctx.fill();
        ctx.fillStyle = color; ctx.fillRect(bx - 0.4, by - 15.5, 4, 2.4);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /* A city grows up as well as out: 80x96 (centre 40,72). Six sizes (the last, at 22, a great metropolis); from the
     industrial age buildings get taller the bigger the city; each era has its own landmark once a city reaches 12; and the
     Information age builds in glass with roof gardens. The sprite carries .lights: its windows and doorways, lit at night. */
  function citySprite(size, era, walls, color, capital, style) {
    var bucket = size >= 22 ? 5 : size >= 16 ? 4 : size >= 12 ? 3 : size >= 7 ? 2 : size >= 3 ? 1 : 0;
    style = style || 'european';
    var key = 'c' + bucket + era + (walls ? 1 : 0) + color + (capital ? 1 : 0) + style;
    if (cache[key]) return cache[key];
    var o = mk(80, 96), c = o[0], x = o[1], cx = 40, cy = 72, r = prng(hash(key)), lit = [];
    function win(wx, wy, ww, wh) { lit.push([wx, wy, ww || 1.4, wh || 1.2]); }
    dia(x, cx, cy, 58, 29); x.fillStyle = era >= 4 ? '#8f8b84' : '#b59c74'; x.fill();
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1; x.stroke();
    function wallRing(front) {
      var hw = 27, hh = 13.5, h = 5, pts = [[cx - hw, cy], [cx, cy - hh], [cx + hw, cy], [cx, cy + hh]];
      var segs = front ? [[3, 0], [2, 3]] : [[0, 1], [1, 2]];
      segs.forEach(function (sg) {
        var a = pts[sg[0]], b = pts[sg[1]];
        poly(x, [a[0], a[1], b[0], b[1], b[0], b[1] - h, a[0], a[1] - h]); x.fillStyle = front ? (sg[0] === 3 ? '#a59c8a' : '#857c6c') : '#8f8775'; x.fill();
        x.fillStyle = '#b7ae9b';
        for (var k = 0; k < 7; k++) { var t = (k + 0.3) / 7; x.fillRect(a[0] + (b[0] - a[0]) * t - 1, a[1] + (b[1] - a[1]) * t - h - 1.6, 2, 1.6); }
      });
      if (front) { box(x, cx - hw, cy, 3, 9, '#9a917e', '#6f6759', 0); box(x, cx + hw, cy, 3, 9, '#9a917e', '#6f6759', 0); box(x, cx, cy + hh, 3.4, 10, '#9a917e', '#6f6759', 0); }
    }
    if (walls) wallRing(false);
    var n = [3, 5, 8, 11, 11, 11][bucket], slots = SLOTS.slice(0, n).sort(function (a, b) { return a[1] - b[1]; });
    var styles = [
      { wall: '#dcc59b', roof: '#b5553a', h: [4, 6], rh: [3, 5] },
      { wall: '#e2d6bd', roof: '#a9452f', h: [5, 7], rh: [3, 5] },
      { wall: '#cfc8b8', roof: '#5a5f6c', h: [6, 9], rh: [5, 8] },
      { wall: '#d8cdb4', roof: '#4a6170', h: [7, 10], rh: [5, 7] },
      { wall: '#a9573d', roof: '#5b5e63', h: [8, 12], rh: [3, 5] },
      { wall: '#9fb2c3', roof: '#6c7b88', h: [12, 26], rh: [0, 0] },
      { wall: '#bcd9e2', roof: '#6f9c62', h: [14, 30], rh: [0, 0] }
    ];
    var grow = era >= 5 ? 1 + 0.22 * Math.max(0, bucket - 1) : era === 4 ? 1 + 0.1 * bucket : 1;     // taller the bigger the city
    var st = styles[Math.min(era, 6)], flagAt = null, CS = era < 4 ? CITY_STYLE[style] || {} : {};
    if (CS.wall) st = { wall: CS.wall, roof: CS.roof, h: st.h, rh: [st.rh[0] * (CS.rmul || 1), st.rh[1] * (CS.rmul || 1)] };
    slots.forEach(function (s, k) {
      var hw = 5 + r() * 2.5, h = (st.h[0] + r() * (st.h[1] - st.h[0])) * (k % 3 === 2 ? 1 : grow), rh = st.rh[0] + r() * (st.rh[1] - st.rh[0]);
      if (k === slots.length - 1 && era >= 5) h += 8;
      var top;
      if (capital && s[0] === 0 && s[1] === -10) {
        top = box(x, cx + s[0], cy + s[1], 8, h + 4, shade(st.wall, 0.1), era >= 2 ? '#c9a14a' : st.roof, 0);
        x.fillStyle = era >= 2 ? '#d7b25a' : shade(st.roof, 0.1); x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h - 4, 6, 4.5, 0, Math.PI, 0); x.fill();
        flagAt = [cx + s[0], cy + s[1] - h - 8];
      } else {
        if (CS.round && era < 2 && k % 2 === 0) {      // round huts with conical thatch
          x.fillStyle = shade(st.wall, -0.1); x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h / 2, hw * 0.8, h / 2 + 1, 0, 0, 7); x.fill();
          x.fillStyle = st.roof; poly(x, [cx + s[0] - hw - 1, cy + s[1] - h + 1, cx + s[0], cy + s[1] - h - rh - 2, cx + s[0] + hw + 1, cy + s[1] - h + 1]); x.fill();
          top = [cx + s[0], cy + s[1] - h - rh - 2];
        } else top = box(x, cx + s[0], cy + s[1], hw, h, shade(st.wall, (r() - 0.5) * 0.12), CS.flat ? shade(st.roof, (r() - 0.5) * 0.1) : st.roof, CS.flat ? 0 : rh);
        if (CS.flat && r() < 0.35) { x.fillStyle = r() < 0.5 ? CS.dome : '#d6b25e'; x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h - 0.5, hw * 0.55, hw * 0.55, 0, Math.PI, 0); x.fill(); }
        if (CS.eaves) { x.strokeStyle = st.roof; x.lineWidth = 1.1; line(x, cx + s[0] - hw - 2, cy + s[1] - h - 2, cx + s[0] - hw + 1, cy + s[1] - h); line(x, cx + s[0] + hw + 2, cy + s[1] - h - 2, cx + s[0] + hw - 1, cy + s[1] - h); }
        if (CS.beams) { x.strokeStyle = 'rgba(60,40,24,.55)'; x.lineWidth = 0.6; line(x, cx + s[0] - hw * 0.5, cy + s[1] - h + 1, cx + s[0] - hw * 0.5, cy + s[1] - 1); line(x, cx + s[0] + hw * 0.5, cy + s[1] - h + 1, cx + s[0] + hw * 0.5, cy + s[1] - 1); }
        if (era >= 5) {
          x.fillStyle = 'rgba(240,248,255,.55)';
          for (var w = 0; w < h - 3; w += 3) {
            x.fillRect(cx + s[0] - hw + 1.5, cy + s[1] - w - 3, 1.4, 1.2); x.fillRect(cx + s[0] + 1.6, cy + s[1] - w - 3 + 1, 1.4, 1.2);
            if (r() < 0.3) win(cx + s[0] - hw + 1.5, cy + s[1] - w - 3); if (r() < 0.3) win(cx + s[0] + 1.6, cy + s[1] - w - 2);
          }
          if (era >= 6) {                                   // roof gardens, and now and then a needle with a red light
            x.fillStyle = '#7fb06a'; poly(x, [cx + s[0] - hw + 1.5, cy + s[1] - h, cx + s[0], cy + s[1] - hw / 2 - h + 1.2, cx + s[0] + hw - 1.5, cy + s[1] - h, cx + s[0], cy + s[1] + hw / 2 - h - 1.2]); x.fill();
            if (k % 4 === 1) { x.strokeStyle = '#d8e4ea'; x.lineWidth = 0.8; line(x, cx + s[0], cy + s[1] - h, cx + s[0], cy + s[1] - h - 9); x.fillStyle = '#ff4a3a'; circ(x, cx + s[0], cy + s[1] - h - 9.5, 0.9); x.fill(); win(cx + s[0] - 0.9, cy + s[1] - h - 10.4, 1.8, 1.8); }
          }
        } else if (era === 4) { for (var w4 = 2; w4 < h - 2; w4 += 3.5) if (r() < 0.5) win(cx + s[0] - hw + 1.6 + r() * (hw - 3), cy + s[1] - w4 - 1); }
        else if (r() < 0.55) win(cx + s[0] + hw * 0.35, cy + s[1] - 2.4, 1.3, 1.6);         // a lamp in a doorway
        if (era === 4 && k % 3 === 1) { x.fillStyle = '#5b5e63'; x.fillRect(cx + s[0] + 2, cy + s[1] - h - 8, 2, 7); }
      }
      if (!flagAt && k === Math.floor(slots.length / 2)) flagAt = [top[0], top[1]];
    });
    if (era >= 2 && era < 5 && bucket >= 1) {
      var tw;
      if (CS.tower === 'pagoda') { box(x, cx + 4, cy - 4, 4, 6, '#c33b2c', '#2f2a26', 2); box(x, cx + 4, cy - 12, 3.2, 5, '#c33b2c', '#2f2a26', 2); tw = box(x, cx + 4, cy - 19, 2.4, 4, '#c33b2c', '#2f2a26', 4); }
      else if (CS.flat) { tw = box(x, cx + 4, cy - 4, 2, 20, '#efe2c4', '#d0a850', 4); }
      else tw = box(x, cx + 4, cy - 4, 3.6, 17, era >= 4 ? '#b9a98d' : '#cfc6b3', '#4d5260', 7);
      flagAt = [tw[0], tw[1]];
    }
    if (bucket >= 3) landmark(x, cx - 7, cy - 5, era, bucket, st, win);    // a city of 12 or more: the landmark of its age
    if (bucket >= 5 && era >= 6) {                                           // a metropolis of the information age: an arcology dome
      x.fillStyle = 'rgba(180,225,240,.55)'; x.beginPath(); x.ellipse(cx + 14, cy + 3, 12, 11, 0, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 0.7; x.stroke();
      for (var ar = 0; ar < 3; ar++) { x.beginPath(); x.ellipse(cx + 14, cy + 3, 12 - ar * 4, 11, 0, Math.PI, 0); x.stroke(); }
      for (var aw = 0; aw < 6; aw++) win(cx + 6 + aw * 3, cy - 2 - (aw % 2) * 3);
    }
    if (walls) wallRing(true);
    if (flagAt) {
      x.strokeStyle = '#2b2b2b'; x.lineWidth = 0.8; line(x, flagAt[0], flagAt[1], flagAt[0], flagAt[1] - 9);
      x.fillStyle = color; poly(x, [flagAt[0], flagAt[1] - 9, flagAt[0] + 7, flagAt[1] - 7.4, flagAt[0], flagAt[1] - 5.6]); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.4; x.stroke();
    }
    var lo = mk(80, 96), lx = lo[1];                       // the lit windows, drawn over the city at night
    lx.fillStyle = era >= 5 ? '#fff3c4' : '#ffc977';
    lit.forEach(function (q) { lx.fillRect(q[0], q[1], q[2], q[3]); });
    c.lights = lo[0];
    cache[key] = c; return c;
  }
  /* With the Freeciv artwork the city picture itself is fixed, so the skyline rises behind it: the landmark of the age for a
     city of 12 or more, a cluster of towers behind a big modern city (taller with every size step), and an arcology dome
     behind an information-age metropolis. Like citySprite it carries .lights. Drawn just before the city. */
  function skylineSprite(size, era) {
    var bucket = size >= 22 ? 5 : size >= 16 ? 4 : size >= 12 ? 3 : 0;
    if (!bucket) return null;
    var key = 'sky' + bucket + era; if (cache[key]) return cache[key];
    var o = mk(112, 132), c = o[0], x = o[1], cx = 40, cy = 66, lit = [], r = prng(hash(key));
    x.translate(56, 100); x.scale(1.2, 1.2); x.translate(-cx, -cy);        // drawn larger, to stand up behind the Freeciv city
    function win(wx, wy, ww, wh) { lit.push([wx, wy, ww || 1.4, wh || 1.2]); }
    if (era >= 5 && bucket >= 4) {
      var spots = [[6, -4], [-2, -2], [14, -1], [20, 1], [-10, 0]].slice(0, bucket === 5 ? 5 : 3);
      spots.forEach(function (q, k) {
        var h = (13 + r() * 9) * (bucket === 5 ? 1.3 : 1), wall = era >= 6 ? '#bcd9e2' : '#9fb2c3';
        box(x, cx + q[0], cy + q[1], 3.6 + r() * 1.2, h, shade(wall, (r() - 0.5) * 0.12), era >= 6 ? '#7fb06a' : null, 0);
        x.fillStyle = 'rgba(240,248,255,.5)';
        for (var w = 2; w < h - 2; w += 3) { x.fillRect(cx + q[0] - 3, cy + q[1] - w, 1.3, 1); if (r() < 0.3) win(cx + q[0] - 3, cy + q[1] - w, 1.3, 1); if (r() < 0.25) win(cx + q[0] + 1.2, cy + q[1] - w + 0.6, 1.3, 1); }
      });
    }
    if (era >= 6 && bucket >= 5) {
      x.fillStyle = 'rgba(180,225,240,.6)'; x.beginPath(); x.ellipse(cx + 18, cy + 4, 11, 12, 0, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 0.7; for (var ar = 0; ar < 3; ar++) { x.beginPath(); x.ellipse(cx + 18, cy + 4, 11 - ar * 4, 12, 0, Math.PI, 0); x.stroke(); }
      for (var aw = 0; aw < 5; aw++) win(cx + 11 + aw * 3, cy - 1 - (aw % 2) * 3);
    }
    landmark(x, cx - 13, cy - 3, era, bucket, { wall: era >= 4 ? '#cfc8b8' : '#e2d6bd' }, win);
    var lo = mk(112, 132); lo[1].translate(56, 100); lo[1].scale(1.2, 1.2); lo[1].translate(-cx, -cy); lo[1].fillStyle = era >= 5 ? '#fff3c4' : '#ffc977'; lit.forEach(function (q) { lo[1].fillRect(q[0], q[1], q[2], q[3]); });
    c.lights = lo[0];
    cache[key] = c; return c;
  }
  /* the landmark of each age, standing over a city of 12 or more (two in a metropolis of 22) */
  function landmark(x, px, py, era, bucket, st, win) {
    var stone = '#d9ccb0';
    if (era === 0) {                                           // a stepped ziggurat
      box(x, px, py, 9, 6, '#c9a874', '#d8ba84', 0); box(x, px, py - 6, 7, 6, '#c9a874', '#d8ba84', 0); box(x, px, py - 12, 5, 6, '#c9a874', '#d8ba84', 0); var zt = box(x, px, py - 18, 3, 5, '#c9a874', '#b5553a', 0);
      win(zt[0] - 0.6, zt[1] + 1, 1.2, 1.4);
    } else if (era === 1) {                                    // a temple with columns
      box(x, px, py, 9, 5, stone, stone, 0);
      x.fillStyle = '#f2ead8'; for (var cI = 0; cI < 5; cI++) x.fillRect(px - 8 + cI * 4, py - 17, 1.6, 12);
      x.fillStyle = '#e6dcc4'; x.fillRect(px - 10, py - 19, 20, 2.4);
      x.fillStyle = '#b9583a'; poly(x, [px - 10.5, py - 19, px, py - 25, px + 10.5, py - 19]); x.fill();
      win(px - 1, py - 10, 2, 4);
    } else if (era === 2) {                                    // a cathedral and its spire
      box(x, px, py, 6, 10, stone, '#5a5f6c', 6);
      var sp = box(x, px + 5, py - 2, 2.4, 16, stone, '#4a4f5c', 12);
      win(px - 3, py - 6, 1.4, 2.4); win(px + 4.4, py - 12, 1.2, 2);
    } else if (era === 3) {                                    // a great dome on a drum
      box(x, px, py, 7, 9, shade(st.wall, 0.08), null, 0); box(x, px, py - 9, 4.5, 4, '#e8e0cc', null, 0);
      x.fillStyle = '#c9a14a'; x.beginPath(); x.ellipse(px, py - 15, 5.5, 6.5, 0, Math.PI, 0); x.fill();
      x.strokeStyle = '#8a6a2a'; x.lineWidth = 0.8; line(x, px, py - 21.5, px, py - 25);
      win(px - 4, py - 4, 1.4, 2); win(px + 2, py - 4, 1.4, 2);
    } else if (era === 4) {                                    // a clock tower, and the chimneys of the mills
      box(x, px, py, 3.5, 22, '#b4785a', '#4d5260', 6);
      x.fillStyle = '#f4ecd4'; circ(x, px - 1.6, py - 17, 1.8); x.fill(); win(px - 2.8, py - 18.2, 2.4, 2.4);
      x.fillStyle = '#6a5048'; x.fillRect(px + 10, py - 14, 2.4, 16); x.fillRect(px + 15, py - 10, 2.2, 12);
      x.fillStyle = 'rgba(140,140,140,.5)'; circ(x, px + 10, py - 17, 2.4); x.fill(); circ(x, px + 7, py - 20, 3); x.fill();
    } else if (era === 5) {                                    // a skyscraper with a lit crown
      box(x, px, py, 4.5, 30 + (bucket - 3) * 5, '#b8c8d8', null, 0);
      x.fillStyle = 'rgba(255,255,255,.55)'; for (var gw = 0; gw < 28 + (bucket - 3) * 5; gw += 3) { x.fillRect(px - 4, py - 2 - gw, 3.5, 1); if (gw % 6 === 0) win(px - 4, py - 2 - gw, 3.5, 1); }
      x.strokeStyle = '#d8dee4'; x.lineWidth = 0.8; line(x, px, py - 30 - (bucket - 3) * 5, px, py - 37 - (bucket - 3) * 5);
    } else {                                                   // a needle tower with an observation deck
      var th = 32 + (bucket - 3) * 5;
      x.fillStyle = '#e4ecf0'; poly(x, [px - 2.6, py, px - 1, py - th, px + 1, py - th, px + 2.6, py]); x.fill();
      x.fillStyle = shade('#e4ecf0', -0.2); poly(x, [px, py, px + 1, py - th, px + 2.6, py]); x.fill();
      x.fillStyle = '#9fc3d4'; x.beginPath(); x.ellipse(px, py - th * 0.72, 5.5, 2.4, 0, 0, 7); x.fill();
      for (var dw = -4; dw <= 3; dw += 1.6) win(px + dw, py - th * 0.72 - 0.6, 1, 1);
      x.strokeStyle = '#d8e4ea'; x.lineWidth = 0.7; line(x, px, py - th, px, py - th - 8);
      x.fillStyle = '#ff4a3a'; circ(x, px, py - th - 8.5, 1); x.fill(); win(px - 1, py - th - 9.5, 2, 2);
    }
    if (bucket >= 5 && era < 6) {                              // a metropolis gets a second, lesser landmark of the same age
      x.save(); x.translate(px + 26, py + 6); x.scale(0.7, 0.7); x.translate(-px, -py);
      landmark(x, px, py, era, 3, st, function () {}); x.restore();
    }
  }

  /* ---------- Freeciv "Amplio2" artwork (GPL v2; artists listed in art/CREDITS.txt) ----------
     Freeciv tiles are 96x48; ours are 64x32 world units, so every sprite is drawn at 2/3 scale.
     Coastlines, hills, forests and mountains follow Freeciv's own matching rules. */
  var FC = { ready: false, on: true, spr: {}, k: 64 / 96, cls: null, clsFor: null, cell: {}, blend: {}, comp: {} };
  function composed(key, build) {     // one canvas per distinct tile look, so each tile is a single blit
    var c = FC.comp[key]; if (c) return c;
    c = document.createElement('canvas'); c.width = 96; c.height = 48; c.lw = 96; c.lh = 48;
    build(c.getContext('2d')); FC.comp[key] = c; return c;
  }
  var FCT = { grass: 'grassland', plains: 'plains', desert: 'desert', tundra: 'tundra', forest: 'forest', hills: 'hills', mountains: 'mountains', jungle: 'jungle', swamp: 'swamp', glacier: 'arctic' };
  var VIEWER = -1;   // whose eyes the map is drawn with (hidden resources stay hidden)
  function spv(t) { return Engine.spSeen(t, VIEWER); }
  /* an audience hall behind a leader: their colour, columns, a banner and a soft light; era 0..5 changes the hall */
  function audience(civName, color, era, mood, w, h, noBust) {
    var o = mk(w, h), c = o[0], x = o[1], dark = shade(color, -0.55), mid = shade(color, -0.25);
    var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, dark); g.addColorStop(1, '#0d0f0e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    var cols = era >= 4 ? '#5a6066' : era >= 2 ? '#6a5a48' : '#8a7a5a';
    for (var i = 0; i < 6; i++) { var cx = 12 + i * (w - 24) / 5; x.fillStyle = cols; x.globalAlpha = 0.55; x.fillRect(cx - 7, h * 0.08, 14, h); x.globalAlpha = 0.35; x.fillStyle = '#000'; x.fillRect(cx + 3, h * 0.08, 4, h); }
    x.globalAlpha = 1;
    x.fillStyle = mid; x.beginPath(); x.moveTo(w / 2 - 34, 0); x.lineTo(w / 2 + 34, 0); x.lineTo(w / 2 + 34, h * 0.7); x.lineTo(w / 2, h * 0.62); x.lineTo(w / 2 - 34, h * 0.7); x.fill();
    var lg = x.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.55);
    lg.addColorStop(0, mood === 'angry' ? 'rgba(255,90,60,.28)' : mood === 'happy' ? 'rgba(255,220,140,.3)' : 'rgba(255,240,210,.16)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    if (noBust) return c;
    var p = portrait(civName, color, 96, mood); x.save(); x.beginPath(); x.ellipse(w / 2, h * 0.52, h * 0.42, h * 0.46, 0, 0, 7); x.clip(); x.drawImage(p, w / 2 - h * 0.46, h * 0.06, h * 0.92, h * 0.92); x.restore();
    x.strokeStyle = '#c9a24a'; x.lineWidth = 3; x.beginPath(); x.ellipse(w / 2, h * 0.52, h * 0.42, h * 0.46, 0, 0, 7); x.stroke();
    return c;
  }
  /* a dig site: a mound of earth with a pick and a little flag */
  function digSprite() {
    if (cache.dig) return cache.dig;
    var o = mk(56, 56), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(28, 46, 20, 6, 0, 0, 7); x.fill();
    x.fillStyle = '#8a6238'; x.beginPath(); x.ellipse(28, 42, 18, 9, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#a9794a'; x.beginPath(); x.ellipse(24, 40, 9, 4, 0, Math.PI, 0); x.fill();
    x.strokeStyle = '#5a3d22'; x.lineWidth = 3; x.beginPath(); x.moveTo(20, 38); x.lineTo(38, 16); x.stroke();
    x.strokeStyle = '#c9ccd2'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(31, 13); x.quadraticCurveTo(38, 14, 44, 22); x.stroke();
    x.strokeStyle = '#3a2a1a'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(42, 40); x.lineTo(42, 18); x.stroke();
    x.fillStyle = '#e0b84a'; x.beginPath(); x.moveTo(42, 18); x.lineTo(52, 21); x.lineTo(42, 25); x.fill();
    cache.dig = c; return c;
  }
  var DRAWN_SP = { saltpeter: 1, aluminium: 1, uranium: 1, crabs: 1, pearls: 1, coral: 1 };   // no Freeciv sprite: drawn in code on top
  function drawnSp(sv) { return !!(DRAWN_SP[sv] || !FC.spr['sp.' + sv]); }      // ...and so is any resource the tileset has no picture for
  function loadArt(cb) {
    function fail() { FC.ready = false; if (cb) cb(false); }
    try {
      fetch('art/amplio2.json').then(function (r) { return r.json(); }).then(function (idx) {
        var img = new Image();
        img.onload = function () {
          for (var k in idx.sprites) {
            var r = idx.sprites[k], c = document.createElement('canvas');
            c.width = r[2]; c.height = r[3]; c.lw = r[2]; c.lh = r[3];
            c.getContext('2d').drawImage(img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
            FC.spr[k] = c;
          }
          FC.ready = true; if (cb) cb(true);
        };
        img.onerror = fail;
        img.src = 'art/amplio2.png';
      }).catch(fail);
    } catch (e) { fail(); }
  }
  function sub(src, sx, sy, w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.lw = w; c.lh = h; c.getContext('2d').drawImage(src, sx, sy, w, h, 0, 0, w, h); return c; }
  // a coast quarter: cut from a cellgroup sprite and masked to the tile diamond (as Freeciv's crop_sprite does)
  var CELL_CROP = { N: [24, 24], S: [24, 0], E: [0, 12], W: [48, 12] }, CELL_AT = { N: [24, 0], S: [24, 24], E: [48, 12], W: [0, 12] };
  function coastCell(code, dir) {
    var key = code + dir; if (FC.cell[key]) return FC.cell[key];
    var src = FC.spr['cg.' + code]; if (!src) return null;
    var cr = CELL_CROP[dir], at = CELL_AT[dir], c = sub(src, cr[0], cr[1], 48, 24), x = c.getContext('2d');
    x.globalCompositeOperation = 'destination-in';
    x.beginPath(); x.moveTo(48 - at[0], 0 - at[1]); x.lineTo(96 - at[0], 24 - at[1]); x.lineTo(48 - at[0], 48 - at[1]); x.lineTo(0 - at[0], 24 - at[1]); x.closePath(); x.fill();
    FC.cell[key] = c; return c;
  }
  // a neighbour's ground faded in along one edge (Freeciv's dithered terrain blending)
  var BLEND_AT = { N: [48, 0], S: [0, 24], E: [48, 24], W: [0, 0] };
  function blendCell(terr, dir) {
    var key = terr + dir; if (FC.blend[key]) return FC.blend[key];
    var at = BLEND_AT[dir], c = sub(FC.spr['base.' + terr], at[0], at[1], 48, 24), x = c.getContext('2d');
    x.globalCompositeOperation = 'destination-in'; x.drawImage(FC.spr.dither, at[0], at[1], 48, 24, 0, 0, 48, 24);
    FC.blend[key] = c; return c;
  }
  function waterClass(S) {
    if (FC.clsFor === S.tiles) return FC.cls;
    var cls = new Uint8Array(S.w * S.h);   // 0 land, 1 shallow, 2 deep
    for (var i = 0; i < S.tiles.length; i++) {
      var x = Engine.xOf(i), y = Engine.yOf(i); if (!T[S.tiles[i].t].water) continue;
      var near = false;
      for (var q = 0; q < 8 && !near; q++) { var X = x + Engine.DIR8[q][0], Y = y + Engine.DIR8[q][1]; if (Engine.inb(X, Y) && !T[S.tiles[Engine.idx(X, Y)].t].water) near = true; }
      cls[i] = S.tiles[i].deep ? 2 : 1;
    }
    FC.cls = cls; FC.clsFor = S.tiles; return cls;
  }
  function fcBlit(ctx, c, p, lx, ly, seen) {
    if (!c) return;
    var k = FC.k; ctx.drawImage(seen ? c : dim(c), p[0] - 32 + lx * k, p[1] - 16 + ly * k, c.lw * k, c.lh * k);
  }
  var LET = ['l', 's', 'd'];
  function fcGround(ctx, S, x, y, t, p, seen, exp) {
    var cls = waterClass(S);
    function L(dx, dy, me) { var X = x + dx, Y = y + dy; if (!Engine.inb(X, Y)) return me; return LET[cls[Engine.idx(X, Y)]]; }
    if (T[t.t].water) {
      var me = LET[cls[Engine.idx(x, y)]];
      var cells = { N: L(-1, -1, me) + L(0, -1, me) + me + L(-1, 0, me), S: me + L(1, 0, me) + L(1, 1, me) + L(0, 1, me),
                    E: L(0, -1, me) + L(1, -1, me) + L(1, 0, me) + me, W: L(-1, 0, me) + me + L(0, 1, me) + L(-1, 1, me) };
      var wk = 'w' + cells.N + cells.S + cells.E + cells.W, outs = '';
      [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]].forEach(function (o) { var X = x + o[1], Y = y + o[2]; if (Engine.inb(X, Y) && S.tiles[Engine.idx(X, Y)].river) outs += o[0]; });
      if (outs) wk += 'o' + outs;
      fcBlit(ctx, composed(wk, function (g) {
        for (var d in cells) { var at = CELL_AT[d], cc = coastCell(cells[d], d); if (cc) g.drawImage(cc, at[0], at[1]); }
        for (var oi = 0; oi < outs.length; oi++) { var os = FC.spr['river.out.' + outs[oi]]; if (os) g.drawImage(os, 0, 0); }
      }), p, 0, 0, seen);
      return;
    }
    var terr = FCT[t.t], NB4 = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }, nb = {}, key = 'l' + terr;
    for (var dir in NB4) {
      var X = x + NB4[dir][0], Y = y + NB4[dir][1];
      if (!Engine.inb(X, Y) || (exp && !exp[Engine.idx(X, Y)])) { key += '-'; continue; }
      var o = S.tiles[Engine.idx(X, Y)].t; if (T[o].water || o === t.t) { key += '-'; continue; }
      nb[dir] = FCT[o]; key += o[0] + o[1];
    }
    if (t.farm) key += 'F';
    var rv = t.river ? riverMask(S, x, y) : -1;
    if (rv >= 0) key += 'R' + rv;
    var city = Engine.cityAt(x, y), l1 = null, extras = [];
    if (!city && (t.t === 'forest' || t.t === 'hills' || t.t === 'jungle')) { l1 = 'l1.' + terr + '.' + l1mask(S, x, y, t); key += l1; }
    var sv = spv(t);
    if (!city && t.t !== 'mountains') {
      if (t.mine) extras.push('imp.mine');
      if (sv && !drawnSp(sv)) extras.push('sp.' + (sv === 'game' ? (t.t === 'tundra' ? 'game.tundra' : 'game.forest') : sv === 'oil' && t.t === 'glacier' ? 'oil.glacier' : sv));
      if (t.hut) extras.push('imp.hut');
      if (t.pol) extras.push('imp.pollution');
      key += extras.join('');
    }
    fcBlit(ctx, composed(key, function (g) {
      g.drawImage(FC.spr['base.' + terr], 0, 0);
      for (var d in nb) { var at2 = BLEND_AT[d]; g.drawImage(blendCell(nb[d], d), at2[0], at2[1]); }
      if (t.farm) g.drawImage(farmSprite(), 0, 0, 96, 48);
      if (rv >= 0 && FC.spr['river.' + rv]) g.drawImage(FC.spr['river.' + rv], 0, 0);
      if (l1 && FC.spr[l1]) g.drawImage(FC.spr[l1], 0, 0);
      extras.forEach(function (e) { if (FC.spr[e]) g.drawImage(FC.spr[e], 0, 0); });
    }), p, 0, 0, seen);
  }
  /* river connections: n=1 e=2 s=4 w=8, to other river tiles or the sea */
  function riverMask(S, x, y) {
    var m = 0, D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var k = 0; k < 4; k++) { var X = x + D[k][0], Y = y + D[k][1]; if (!Engine.inb(X, Y)) continue; var o = S.tiles[Engine.idx(X, Y)]; if (o.river || T[o.t].water) m |= 1 << k; }
    return m;
  }
  var ROAD_DIRS = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
  /* Freeciv railroad sprites (roads themselves are drawn as bold tracks for both art styles) */
  function fcRoads(ctx, S, x, y, t, p, seen) {
    var city = Engine.cityAt(x, y);
    var rail = t.rail || (city && Engine.civ(city.civ).techs.railroad);
    if (!rail) return;
    var any = false;
    for (var d in ROAD_DIRS) {
      var X = x + ROAD_DIRS[d][0], Y = y + ROAD_DIRS[d][1];
      if (!Engine.inb(X, Y)) continue;
      var o = S.tiles[Engine.idx(X, Y)];
      if (!(o.rail || (t.rail && Engine.cityAt(X, Y) && Engine.hasRail(X, Y)))) continue;
      fcBlit(ctx, FC.spr['rail.' + d], p, 0, 0, seen); any = true;
    }
    if (!any && t.rail) fcBlit(ctx, FC.spr['rail.isolated'], p, 0, 0, seen);
  }
  var HILLY = { hills: 1, mountains: 1 };
  function l1mask(S, x, y, t) {
    function same(X, Y) { if (!Engine.inb(X, Y)) return 1; var o = S.tiles[Engine.idx(X, Y)].t; return t.t === 'forest' || t.t === 'jungle' ? (o === 'forest' || o === 'jungle' ? 1 : 0) : (HILLY[o] ? 1 : 0); }
    return same(x, y - 1) | (same(x + 1, y) << 1) | (same(x, y + 1) << 2) | (same(x - 1, y) << 3);
  }
  // only mountains rise above their tile; everything else is baked into the ground image
  function fcStanding(ctx, S, x, y, t, p, seen, city) {
    if (!city) fcBases(ctx, t, p, seen, false);
    if (city || t.t !== 'mountains') return;
    fcBlit(ctx, FC.spr['l1.mountains.' + l1mask(S, x, y, t)], p, 0, -18, seen);
    if (t.mine) fcBlit(ctx, FC.spr['imp.mine'], p, 0, 0, seen);
    var sv2 = spv(t); if (sv2 && !drawnSp(sv2)) fcBlit(ctx, FC.spr['sp.' + sv2], p, 0, 0, seen);
    if (t.hut) fcBlit(ctx, FC.spr['imp.hut'], p, 0, 0, seen);
    if (t.pol) fcBlit(ctx, FC.spr['imp.pollution'], p, 0, 0, seen);
  }
  /* a district: a paved plaza in the district's colour with a few small buildings and its symbol */
  function shadeM(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; r = Math.min(255, Math.round(r * f)); g = Math.min(255, Math.round(g * f)); b = Math.min(255, Math.round(b * f)); return 'rgb(' + r + ',' + g + ',' + b + ')'; }
  function isoBox(ctx, x, y, w, d, h, col) {
    ctx.fillStyle = shadeM(col, 0.72); ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y + d); ctx.lineTo(x, y + d - h); ctx.lineTo(x - w, y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeM(col, 0.55); ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x, y + d); ctx.lineTo(x, y + d - h); ctx.lineTo(x + w, y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeM(col, 1.12); ctx.beginPath(); ctx.moveTo(x, y - d - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x, y + d - h); ctx.lineTo(x - w, y - h); ctx.closePath(); ctx.fill();
  }
  /* Districts are drawn like small quarters of the city: each kind with its own buildings, in the style of the era */
  function drawDistrict(ctx, t, p, seen) {
    var D = RULES.DISTRICTS[t.dk]; if (!D) return;
    var c = t.own >= 0 ? Engine.cityById(t.own) : null, cv = c ? Engine.S.civs[c.civ] : null;
    var era = cv ? Engine.eraOf(cv) : 0, spr = districtSprite(t.dk, era < 2 ? 0 : era < 4 ? 1 : era < 5 ? 2 : 3, cv ? cv.color : '#c8c0a8', cv ? CULTURE[cv.name] || 'european' : 'european');
    ctx.drawImage(seen ? spr : dim(spr), p[0] - 40, p[1] - 50, 80, 72);
  }
  function districtSprite(kind, b, color, style) {
    var key = 'dst' + kind + b + color + style; if (cache[key]) return cache[key];
    var o = mk(80, 72), cvs = o[0], x = o[1], cx = 40, cy = 50, r = prng(hash(key)), D = RULES.DISTRICTS[kind], acc = D.color;
    var stone = b >= 3 ? '#b9b8b2' : b === 2 ? '#a99c86' : '#cdbb95';
    function plaza(col) { dia(x, cx, cy, 56, 28); x.fillStyle = col; x.fill(); x.strokeStyle = 'rgba(40,30,20,.35)'; x.lineWidth = 1; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 0.6; for (var k = -3; k <= 3; k++) { line(x, cx - 26 + Math.abs(k) * 0, cy + k * 3.5, cx + 26, cy + k * 3.5); } }
    function tree(tx, ty, s0) { x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(tx + 1, ty + 1, 3 * s0, 1.4 * s0, 0, 0, 7); x.fill(); x.fillStyle = '#5a3c22'; x.fillRect(tx - 0.5, ty - 3 * s0, 1, 3 * s0); x.fillStyle = '#4f8a36'; circ(x, tx, ty - 4.5 * s0, 3.2 * s0); x.fill(); x.fillStyle = '#6aa548'; circ(x, tx - 0.8, ty - 5.3 * s0, 1.8 * s0); x.fill(); }
    function flag(fx, fy, col) { x.strokeStyle = '#2b2b2b'; x.lineWidth = 0.8; line(x, fx, fy, fx, fy - 10); x.fillStyle = col; poly(x, [fx, fy - 10, fx + 7, fy - 8.2, fx, fy - 6.4]); x.fill(); }
    function columns(x0, y0, w, h, n) { x.fillStyle = 'rgba(255,255,255,.55)'; for (var k = 0; k < n; k++) x.fillRect(x0 + k * w / n, y0 - h, 0.9, h); }
    var roofs = { classical: '#b5553a', babylonian: '#c9a46a', asian: '#8f2f2a', tropical: '#9a7a3c', celtic: '#5a4a3a', european: '#9a4a36' }, roof = roofs[style] || '#9a4a36';
    if (kind === 'port') {
      // jetties on the water, a warehouse, a boat at the quay; cranes later, a lighthouse early
      x.fillStyle = 'rgba(20,40,60,.25)'; dia(x, cx, cy, 58, 29); x.fill();
      x.fillStyle = '#8a6440'; poly(x, [cx - 24, cy + 2, cx + 2, cy - 11, cx + 6, cy - 9, cx - 20, cy + 4]); x.fill();
      poly(x, [cx - 6, cy + 10, cx + 20, cy - 3, cx + 24, cy - 1, cx - 2, cy + 12]); x.fill();
      x.strokeStyle = 'rgba(50,30,15,.6)'; x.lineWidth = 0.5; for (var pk = 0; pk < 6; pk++) { line(x, cx - 22 + pk * 4.4, cy + 2.6 - pk * 2.2, cx - 18 + pk * 4.4, cy + 4.4 - pk * 2.2); }
      box(x, cx - 8, cy - 2, 7, 6, b >= 2 ? '#9a8070' : '#b69a74', acc, b >= 2 ? 0 : 4);
      if (b >= 2) { x.fillStyle = acc; poly(x, [cx - 15, cy - 8, cx - 8, cy - 11.5, cx - 1, cy - 8, cx - 8, cy - 4.5]); x.fill(); }
      x.save(); x.translate(cx + 13, cy + 7); x.scale(0.55, 0.55); ship(x, 0, 0, b >= 2 ? 'transport' : b === 1 ? 'galleon' : 'trireme', color); x.restore();
      if (b >= 2) { x.strokeStyle = '#3b3f45'; x.lineWidth = 1.2; line(x, cx + 14, cy - 4, cx + 14, cy - 26); line(x, cx + 14, cy - 26, cx + 2, cy - 20); x.lineWidth = 0.6; line(x, cx + 4, cy - 21, cx + 4, cy - 14); }
      else { box(x, cx + 18, cy - 6, 2.8, 16, '#efe9dc', '#c8402e', 3); x.fillStyle = 'rgba(255,240,170,.85)'; circ(x, cx + 18, cy - 23, 1.6); x.fill(); }
    } else {
      plaza(kind === 'industrial' ? (b >= 2 ? '#7e776c' : '#a08a6a') : kind === 'encampment' ? '#a59468' : kind === 'holy' ? '#c8bda0' : stone);
      if (kind === 'campus') {
        // a library hall, an observatory dome and a quiet courtyard; a glass laboratory in the modern age
        tree(cx - 18, cy + 6, 1); tree(cx + 20, cy + 4, 0.9);
        var hall = box(x, cx - 6, cy + 2, 10, b >= 2 ? 10 : 7, '#ece2c8', b >= 3 ? '#6c88b8' : '#3f6fb8', 5);
        columns(cx - 15, cy + 3, 9, b >= 2 ? 9 : 6, 5);
        box(x, cx + 12, cy - 3, 5.5, b >= 2 ? 12 : 9, '#f1ebdc', null, 0);
        var dy0 = cy - 3 - (b >= 2 ? 12 : 9); x.fillStyle = '#e9eef4'; x.beginPath(); x.ellipse(cx + 12, dy0, 5.6, 5, 0, Math.PI, 0); x.fill(); x.strokeStyle = 'rgba(60,80,110,.5)'; x.lineWidth = 0.6; x.stroke();
        x.fillStyle = '#2f3a4a'; x.fillRect(cx + 11.4, dy0 - 4.6, 1.2, 4.6);
        if (b >= 1) { box(x, cx - 2, cy - 10, 3.4, b >= 2 ? 18 : 14, '#e4d9bf', acc, 4); x.fillStyle = '#f7f2e4'; circ(x, cx - 2, cy - 10 - (b >= 2 ? 13 : 10), 1.6); x.fill(); }
        if (b >= 3) { box(x, cx - 18, cy - 2, 6, 16, '#9fc4e8', null, 0); x.fillStyle = 'rgba(255,255,255,.5)'; for (var g1 = 0; g1 < 14; g1 += 3) x.fillRect(cx - 23, cy - 3 - g1, 4, 1); }
      } else if (kind === 'holy') {
        // a stepped shrine with a golden finial, a sacred grove and a pool
        x.fillStyle = '#4f8fbf'; x.beginPath(); x.ellipse(cx + 14, cy + 6, 7, 3, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 0.6; x.stroke();
        tree(cx - 20, cy + 4, 1.1); tree(cx - 15, cy + 9, 0.9); tree(cx + 22, cy - 2, 0.9);
        box(x, cx - 2, cy + 2, 13, 3, '#d9cfb6', null, 0);
        box(x, cx - 2, cy - 1, 10, 3, '#e6dcc2', null, 0);
        var top2;
        if (style === 'asian') { top2 = box(x, cx - 2, cy - 4, 6, 6, '#c33b2c', '#2f2a26', 3); box(x, cx - 2, cy - 13, 4.5, 4, '#c33b2c', '#2f2a26', 3); top2 = box(x, cx - 2, cy - 20, 3, 3, '#c33b2c', '#2f2a26', 4); }
        else if (style === 'babylonian') { top2 = box(x, cx - 2, cy - 4, 7, 8, '#e8d6ae', null, 0); x.fillStyle = b >= 1 ? '#3c7a9a' : '#d0a850'; x.beginPath(); x.ellipse(cx - 2, cy - 12, 6.4, 6, 0, Math.PI, 0); x.fill(); top2 = [cx - 2, cy - 18]; if (b >= 1) box(x, cx + 8, cy - 6, 1.8, 18, '#efe2c4', '#d0a850', 3); }
        else { top2 = box(x, cx - 2, cy - 4, 7, 8, '#ece3cc', acc, 6); if (b >= 1) top2 = box(x, cx + 6, cy - 6, 2.8, 16, '#e7dcc2', '#7a5aa8', 9); }
        x.fillStyle = '#f2c84b'; circ(x, top2[0], top2[1] - 1.5, 1.6); x.fill(); x.fillRect(top2[0] - 0.4, top2[1] - 6, 0.8, 4);
      } else if (kind === 'commercial') {
        // market stalls under striped awnings, a counting house with columns; a trading tower later
        var aw = ['#d9433a', '#e8c14a', '#3f7fc9', '#4e9a52'];
        [[-18, 6], [-10, 10], [14, 8], [20, 3]].forEach(function (q, k) {
          box(x, cx + q[0], cy + q[1], 4.5, 3, '#c8a878', null, 0);
          x.fillStyle = aw[k]; poly(x, [cx + q[0] - 5.5, cy + q[1] - 3, cx + q[0], cy + q[1] - 6.5, cx + q[0] + 5.5, cy + q[1] - 3, cx + q[0], cy + q[1] + 0.5]); x.fill();
          x.fillStyle = 'rgba(255,255,255,.65)'; poly(x, [cx + q[0] - 2.8, cy + q[1] - 4.7, cx + q[0] - 0.4, cy + q[1] - 6.1, cx + q[0] + 1.5, cy + q[1] - 5.2, cx + q[0] - 0.9, cy + q[1] - 3.6]); x.fill();
        });
        if (b >= 3) { box(x, cx + 2, cy - 4, 7, 28, '#c9b37a', null, 0); x.fillStyle = 'rgba(255,240,190,.6)'; for (var g2 = 0; g2 < 26; g2 += 3) { x.fillRect(cx - 4, cy - 6 - g2, 5, 1); x.fillRect(cx + 3, cy - 4 - g2, 5, 1); } }
        else { box(x, cx + 1, cy - 2, 9, b >= 2 ? 12 : 8, '#efe4c6', b >= 1 ? '#c99a2e' : roof, b >= 2 ? 3 : 5); columns(cx - 7, cy - 1, 8, b >= 2 ? 11 : 7, 4); }
        x.fillStyle = '#f2c84b'; circ(x, cx - 4, cy + 12, 1.6); x.fill(); circ(x, cx - 1.6, cy + 12.6, 1.3); x.fill();
      } else if (kind === 'industrial') {
        if (b <= 1) {
          // workshops, a forge and a windmill
          box(x, cx - 10, cy + 3, 8, 6, '#b8946a', roof, 4);
          box(x, cx + 10, cy + 4, 7, 5, '#a8865e', roof, 3);
          box(x, cx + 3, cy - 3, 3, 12, '#cdbfa2', null, 0);
          var mx = cx + 3, my = cy - 16; x.strokeStyle = '#6b5030'; x.lineWidth = 1.2;
          for (var bl = 0; bl < 4; bl++) { var an = bl * Math.PI / 2 + 0.4; line(x, mx, my, mx + Math.cos(an) * 10, my + Math.sin(an) * 10); }
          x.fillStyle = '#efe7d0'; for (bl = 0; bl < 4; bl++) { var an2 = bl * Math.PI / 2 + 0.4; x.save(); x.translate(mx + Math.cos(an2) * 6, my + Math.sin(an2) * 6); x.rotate(an2); x.fillRect(-4, 0, 8, 2.4); x.restore(); }
          x.fillStyle = '#3a2a1c'; circ(x, cx - 10, cy - 7, 2); x.fill(); smoke(x, cx - 10, cy - 9);
        } else {
          // brick halls with saw-tooth roofs and smoking chimneys
          for (var h2 = 0; h2 < 3; h2++) {
            var hx = cx - 14 + h2 * 9, hy = cy + 4 - h2 * 2;
            box(x, hx, hy, 6, 7, b >= 3 ? '#b8bcc0' : '#a9573d', null, 0);
            x.fillStyle = b >= 3 ? '#7f8a94' : '#5b5e63'; for (var st2 = 0; st2 < 3; st2++) poly(x, [hx - 6 + st2 * 4, hy - 7, hx - 2 + st2 * 4, hy - 11, hx - 2 + st2 * 4, hy - 7]), x.fill();
          }
          [[cx + 10, cy - 2, 22], [cx + 16, cy + 2, 18]].forEach(function (ch) { box(x, ch[0], ch[1], 2, ch[2], b >= 3 ? '#d0d4d8' : '#8a4a34', null, 0); x.fillStyle = '#c8402e'; x.fillRect(ch[0] - 2, ch[1] - ch[2] + 2, 4, 1.4); if (b < 3) smoke(x, ch[0], ch[1] - ch[2]); });
        }
      } else if (kind === 'theater') {
        // an amphitheatre of stone tiers around a stage; an opera house in later ages
        for (var tr = 0; tr < 4; tr++) { x.strokeStyle = tr % 2 ? '#d8ccb0' : '#c2b496'; x.lineWidth = 3; x.beginPath(); x.ellipse(cx - 4, cy + 2, 22 - tr * 4, 10 - tr * 2, 0, Math.PI * 0.95, Math.PI * 2.05); x.stroke(); }
        x.fillStyle = '#8a5a3a'; poly(x, [cx - 12, cy + 6, cx - 4, cy + 2, cx + 4, cy + 6, cx - 4, cy + 10]); x.fill();
        x.fillStyle = acc; x.fillRect(cx - 7, cy + 2, 1, -8); x.fillRect(cx - 1, cy + 2, 1, -8);
        x.fillStyle = acc; poly(x, [cx - 7, cy - 6, cx - 1, cy - 6, cx - 1, cy - 3, cx - 7, cy - 3]); x.fill();
        if (b >= 2) { box(x, cx + 16, cy - 4, 7, 10, '#efe6d2', null, 0); x.fillStyle = '#5f8a7a'; x.beginPath(); x.ellipse(cx + 16, cy - 14, 6.6, 6, 0, Math.PI, 0); x.fill(); columns(cx + 9, cy - 3, 7, 9, 4); }
        else { tree(cx + 18, cy + 2, 1); tree(cx + 22, cy - 4, 0.8); }
      } else if (kind === 'encampment') {
        // tents and a drill ground inside a palisade (brick barracks later)
        x.fillStyle = 'rgba(120,96,60,.6)'; dia(x, cx, cy + 1, 30, 15); x.fill();
        if (b >= 2) { box(x, cx - 8, cy - 2, 9, 7, '#9a5a42', '#4e5a4a', 0); box(x, cx + 10, cy + 2, 7, 6, '#9a5a42', '#4e5a4a', 0); }
        else [[-12, 0], [-4, -6], [6, -4], [12, 4]].forEach(function (q) { x.fillStyle = '#e6dcc0'; poly(x, [cx + q[0] - 5, cy + q[1] + 2, cx + q[0], cy + q[1] - 6, cx + q[0] + 5, cy + q[1] + 2]); x.fill(); x.fillStyle = '#b9ad90'; poly(x, [cx + q[0], cy + q[1] - 6, cx + q[0] + 5, cy + q[1] + 2, cx + q[0] + 2, cy + q[1] + 3]); x.fill(); x.fillStyle = '#3a2e22'; poly(x, [cx + q[0] - 1, cy + q[1] + 2, cx + q[0], cy + q[1] - 2, cx + q[0] + 1, cy + q[1] + 2]); x.fill(); });
        // palisade or wall around the edge
        var pts = [[cx - 27, cy], [cx, cy - 13.5], [cx + 27, cy], [cx, cy + 13.5]];
        for (var sg = 0; sg < 4; sg++) { var A = pts[sg], B2 = pts[(sg + 1) % 4]; for (var st3 = 0; st3 <= 9; st3++) { var f3 = st3 / 9, px = A[0] + (B2[0] - A[0]) * f3, py = A[1] + (B2[1] - A[1]) * f3; x.fillStyle = b >= 2 ? '#8c8478' : '#7a5632'; x.fillRect(px - 0.8, py - (b >= 2 ? 3.5 : 5), 1.6, b >= 2 ? 3.5 : 5); if (b < 2) { x.fillStyle = '#9a7246'; x.fillRect(px - 0.8, py - 5.6, 1.6, 0.8); } } }
        flag(cx + 2, cy - 8, color); flag(cx - 20, cy - 2, acc);
      }
    }
    // a small badge in the district's colour so it can be told apart at a glance
    var di = districtIcon(kind, 32); if (di) x.drawImage(di, cx + 13, cy - 32, 20, 20);
    cache[key] = cvs; return cvs;
  }
  /* ---------- district icons: a drawn symbol in a disc of the district's colour, `px` pixels across ---------- */
  var DICON = {
    campus: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 11); x.quadraticCurveTo(11, 8, 6, 9.5); x.lineTo(6, 22); x.quadraticCurveTo(11, 20.5, 16, 23.5); x.quadraticCurveTo(21, 20.5, 26, 22); x.lineTo(26, 9.5); x.quadraticCurveTo(21, 8, 16, 11); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(16, 11); x.lineTo(16, 23.5); x.stroke(); x.lineWidth = 0.8; [13, 15.5, 18].forEach(function (yy) { x.beginPath(); x.moveTo(8.5, yy - 1.2); x.lineTo(14, yy); x.moveTo(18, yy); x.lineTo(23.5, yy - 1.2); x.stroke(); }); },
    holy: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 5.5); x.lineTo(25.5, 12); x.lineTo(6.5, 12); x.closePath(); x.fill(); x.fillRect(7.5, 12.5, 17, 1.8); [9, 13, 17, 21].forEach(function (cx) { x.fillRect(cx, 14.8, 2.2, 7); }); x.fillRect(6.5, 22.2, 19, 2.4); },
    commercial: function (x) { [[12, 21], [12, 17.5], [12, 14], [21, 21], [21, 17.5]].forEach(function (c) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(c[0], c[1], 5.2, 2.2, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.8; x.stroke(); }); x.fillStyle = '#fff'; x.font = '700 9px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 21, 11.5); },
    port: function (x) { x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.arc(16, 8.5, 2.4, 0, 7); x.stroke(); x.beginPath(); x.moveTo(16, 11); x.lineTo(16, 25); x.moveTo(11, 14); x.lineTo(21, 14); x.stroke(); x.beginPath(); x.moveTo(7.5, 18); x.quadraticCurveTo(9, 25, 16, 25); x.quadraticCurveTo(23, 25, 24.5, 18); x.stroke(); x.fillStyle = '#fff'; [[7.5, 18, 5.5, 20], [24.5, 18, 26.5, 20]].forEach(function (q) { x.beginPath(); x.moveTo(q[0] - 2, q[1] + 0.5); x.lineTo(q[0], q[1] - 2.5); x.lineTo(q[0] + 2, q[1] + 0.5); x.fill(); }); },
    industrial: function (x) { x.fillStyle = '#fff'; x.beginPath(); for (var i = 0; i < 16; i++) { var a0 = i / 16 * Math.PI * 2, r0 = i % 2 ? 7 : 10; x.lineTo(16 + Math.cos(a0) * r0, 16 + Math.sin(a0) * r0); } x.closePath(); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(16, 16, 3.4, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; },
    theater: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(7, 8); x.quadraticCurveTo(16, 5.5, 25, 8); x.quadraticCurveTo(25.5, 22, 16, 26); x.quadraticCurveTo(6.5, 22, 7, 8); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(12, 13, 2.4, 1.6, 0.2, 0, 7); x.ellipse(20, 13, 2.4, 1.6, -0.2, 0, 7); x.fill(); x.lineWidth = 2; x.beginPath(); x.moveTo(11, 18.5); x.quadraticCurveTo(16, 23, 21, 18.5); x.stroke(); x.globalCompositeOperation = 'source-over'; },
    encampment: function (x) { x.strokeStyle = '#fff'; x.lineCap = 'round'; [[1, 0], [-1, 0]].forEach(function (s0) { var d = s0[0]; x.lineWidth = 2.6; x.beginPath(); x.moveTo(16 - 9 * d, 7); x.lineTo(16 + 7 * d, 23); x.stroke(); x.lineWidth = 2.2; x.beginPath(); x.moveTo(16 + 3 * d, 22.5); x.lineTo(16 + 9.5 * d, 18); x.stroke(); x.beginPath(); x.arc(16 + 8.6 * d, 24.6, 1.6, 0, 7); x.fillStyle = '#fff'; x.fill(); }); }
  };
  function districtIcon(kind, px) {
    var D = RULES.DISTRICTS[kind]; if (!D) return null;
    var key = 'dicon.' + kind + '.' + px; if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = c.height = px; var x = c.getContext('2d'), k = px / 32;
    x.scale(k, k);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(16, 17, 15, 0, 7); x.fill();
    x.fillStyle = D.color; x.beginPath(); x.arc(16, 16, 14.5, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6; x.stroke();
    var lay = document.createElement('canvas'); lay.width = lay.height = 32; var lx = lay.getContext('2d');
    if (DICON[kind]) DICON[kind](lx); else { lx.fillStyle = '#fff'; lx.font = '700 16px sans-serif'; lx.textAlign = 'center'; lx.textBaseline = 'middle'; lx.fillText(D.glyph || '?', 16, 17); }
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 1.5 / k; x.drawImage(lay, 0, 0);
    cache[key] = c; return c;
  }
  var DICON_URL = {};
  function districtIconUrl(kind) { if (!DICON_URL[kind]) { var c = districtIcon(kind, 40); DICON_URL[kind] = c ? c.toDataURL() : ''; } return DICON_URL[kind]; }
  function citadelFlag(ctx, p) {
    ctx.strokeStyle = '#3b3328'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p[0] + 10, p[1] - 4); ctx.lineTo(p[0] + 10, p[1] - 20); ctx.stroke();
    ctx.fillStyle = '#c8402e'; ctx.beginPath(); ctx.moveTo(p[0] + 10, p[1] - 20); ctx.lineTo(p[0] + 19, p[1] - 17); ctx.lineTo(p[0] + 10, p[1] - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.font = '700 5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('\u2605', p[0] + 13.5, p[1] - 15.5);
  }
  function fcBases(ctx, t, p, seen, front) {
    if (t.fortress) fcBlit(ctx, FC.spr[front ? 'base.fortress_fg' : 'base.fortress_bg'], p, 0, 0, seen);
    if (t.citadel && front) citadelFlag(ctx, p);
    if (t.airbase && !front) fcBlit(ctx, FC.spr['base.airbase'], p, 0, 0, seen);
  }
  var CULTURE = {}; RULES.CIVS.concat(RULES.CITY_STATES).forEach(function (c) { CULTURE[c.name] = c.style || 'european'; });
  function fcCityStyle(cv) {
    var era = Engine.eraOf(cv);
    if (cv.techs.computers) return 'modern';
    if (era >= 5) return 'electricage';
    if (era >= 4) return 'industrial';
    var st = CULTURE[cv.name] || (RULES.CIVS[cv.ci] || {}).style || 'european';
    if (era >= 2 && (st === 'celtic' || st === 'classical')) return 'european';
    return st;
  }
  function fcCity(ctx, c, p) {
    var cv = Engine.S.civs[c.civ], n = c.size <= 2 ? 0 : c.size <= 5 ? 1 : c.size <= 8 ? 2 : c.size <= 12 ? 3 : 4;
    fcBlit(ctx, FC.spr[(Engine.hasWalls(c) ? 'wall.' : 'city.') + fcCityStyle(cv) + '.' + n], p, 0, -24, true);
  }
  function fcUnit(ctx, u, up) {
    var cv = Engine.S.civs[u.civ];
    if (U[u.type].alien || U[u.type].undead || U[u.type].beast || U[u.type].machine) { var ak = U[u.type].mother ? 1.6 : U[u.type].still ? 1.4 : 1; ctx.drawImage(unitSprite(u.type, cv.color), up[0] - 24 * ak, up[1] - 40 * ak + 4, 48 * ak, 48 * ak); return; }      // the Visitors fly no flag
    if (cv.flMine && cv.fl) { var fsp = FC.spr['flag.' + cv.name], fk = FC.k; drawFlag(ctx, up[0] - 32 + 25 * fk, up[1] - 16 - 8 * fk, (fsp ? fsp.lw : 14) * fk, (fsp ? fsp.lh : 10) * fk, cv.fl, cv.color); }   // a flag of the player's own design
    else if (FC.spr['flag.' + cv.name]) fcBlit(ctx, FC.spr['flag.' + cv.name], up, 25, -8, true);
    else { var fk = FC.k; ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 0.8; line(ctx, up[0] - 32 + 27 * fk, up[1] - 16 - 6 * fk, up[0] - 32 + 27 * fk, up[1] - 16 + 6 * fk); ctx.fillStyle = cv.color; ctx.fillRect(up[0] - 32 + 27 * fk, up[1] - 16 - 6 * fk, 9 * fk, 6 * fk); }
    var usp = FC.spr['unit.' + (U[u.type].art || u.type)];
    if (usp) fcBlit(ctx, usp, up, 19, -6, true); else ctx.drawImage(unitSprite(u.type, cv.color), up[0] - 24, up[1] - 36, 48, 48);
    if (u.fort) fcBlit(ctx, FC.spr.fortified, up, 19, 18, true);
  }


  /* ---------- living leader portraits ----------
     liveLeader(canvas, civName, color, era, mood, opt) animates a leader on a canvas until the canvas leaves
     the page: the torch light flickers, the leader breathes, blinks and speaks a greeting, and the mood shows
     in the light: warm motes when pleased, a red glow when angry, embers and a war-red sky at war.
     opt: { talk: ms of speaking at the start (default 1800), war: true } */
  var live = [], liveRaf = 0;
  function liveLeader(canvas, civName, color, era, mood, opt) {
    opt = opt || {};
    var w = canvas.width, h = canvas.height, s = Math.round(h * 0.92), war = !!opt.war;
    var m = mood === 'war' ? 'angry' : mood;
    var L = { cv: canvas, w: w, h: h, s: s, t0: performance.now(), talk: opt.talk == null ? 1800 : opt.talk, war: war || mood === 'war', mood: m,
      bg: audience(civName, color, era, m, w, h, true), bust: portrait(civName, color, s, m), skin: skinOf(civName),
      seed: Math.random() * 100, blinkAt: 900 + Math.random() * 2000, motes: [] };
    for (var i = 0; i < 14; i++) L.motes.push([Math.random(), Math.random(), 0.4 + Math.random() * 0.8, Math.random() * 6.3]);
    live = live.filter(function (l) { return l.cv !== canvas; }); live.push(L);
    drawLive(performance.now(), L);
    if (!liveRaf) liveRaf = requestAnimationFrame(liveTick);
    return L;
  }
  /* make an already-running portrait speak again (a new line of dialogue) */
  function leaderSpeak(canvas, ms) { live.forEach(function (l) { if (l.cv === canvas) { l.talk = (performance.now() - l.t0) + (ms || 1400); } }); }
  function liveTick(now) {
    live = live.filter(function (l) { return l.cv.isConnected; });
    live.forEach(function (l) { drawLive(now, l); });
    liveRaf = live.length ? requestAnimationFrame(liveTick) : 0;
  }
  function drawLive(now, L) {
    var x = L.cv.getContext('2d'), w = L.w, h = L.h, s = L.s, t = (now - L.t0) / 1000, ms = now - L.t0;
    x.clearRect(0, 0, w, h);
    x.drawImage(L.bg, 0, 0);
    if (L.war) {   // the sky beyond the columns burns
      var wg = x.createLinearGradient(0, 0, 0, h); wg.addColorStop(0, 'rgba(200,50,20,' + (0.28 + 0.08 * Math.sin(t * 2.1)) + ')'); wg.addColorStop(1, 'rgba(60,10,0,0)');
      x.fillStyle = wg; x.fillRect(0, 0, w, h);
    }
    // torch light: flickers, coloured by mood
    var fl = 0.82 + 0.1 * Math.sin(t * 7.3 + L.seed) + 0.06 * Math.sin(t * 13.7 + L.seed * 2);
    var col = L.war ? '255,110,60' : L.mood === 'angry' ? '255,90,60' : L.mood === 'happy' ? '255,214,140' : '255,232,200';
    var lg = x.createRadialGradient(w * 0.5, h * 0.45, 4, w * 0.5, h * 0.5, w * 0.62);
    lg.addColorStop(0, 'rgba(' + col + ',' + (0.22 * fl).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    // the bust: breathing, a slight sway, blinking and speaking
    var breath = Math.sin(t * 1.7) * 0.012, sway = Math.sin(t * 0.6 + L.seed) * s * 0.006;
    var cx = w / 2, cy = h * 0.52, rx = h * 0.42, ry = h * 0.46;
    x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.clip();
    var ox = w / 2 - s / 2 + sway, oy = h * 0.06 - s * breath * 0.5;
    x.translate(ox, oy); x.scale(1, 1 + breath); x.drawImage(L.bust, 0, 0, s, s);
    var k = s / 96;
    // blink every few seconds (a quick double blink now and then)
    if (ms > L.blinkAt) { L.blinkEnd = ms + 130; L.blinkAt = ms + 2200 + Math.random() * 3200; if (Math.random() < 0.2) L.blinkAt = ms + 260; }
    if (L.blinkEnd && ms < L.blinkEnd) {
      x.fillStyle = L.skin;
      [42.5, 53.5].forEach(function (ex) { x.beginPath(); x.ellipse(ex * k, 40 * k, 2.7 * k, 2 * k, 0, 0, 7); x.fill(); });
      x.strokeStyle = 'rgba(40,24,16,.6)'; x.lineWidth = 0.8 * k;
      [42.5, 53.5].forEach(function (ex) { x.beginPath(); x.moveTo((ex - 2.2) * k, 40.4 * k); x.lineTo((ex + 2.2) * k, 40.4 * k); x.stroke(); });
    }
    // speaking: the mouth opens and closes in syllables
    if (ms < L.talk) {
      var open = Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 6.1) * 0.5);
      if (open > 0.05) {
        x.fillStyle = L.skin; x.beginPath(); x.ellipse(48 * k, 50.2 * k, 4.2 * k, 2 * k, 0, 0, 7); x.fill();
        x.fillStyle = 'rgba(60,20,16,.85)'; x.beginPath(); x.ellipse(48 * k, 50.4 * k, 2.8 * k, (0.5 + open * 1.4) * k, 0, 0, 7); x.fill();
      }
    }
    x.restore();
    // drifting motes: golden when pleased, embers at war
    if (L.war || L.mood === 'happy') {
      L.motes.forEach(function (p) {
        var py = (p[1] - t * 0.05 * p[2]) % 1; if (py < 0) py += 1;
        var px = p[0] + Math.sin(t * p[2] + p[3]) * 0.02;
        x.globalAlpha = (L.war ? 0.75 : 0.5) * Math.sin(py * Math.PI);
        x.fillStyle = L.war ? (p[2] > 0.8 ? '#ffcf6a' : '#ff6a2a') : '#ffe7a0';
        x.beginPath(); x.arc(px * w, py * h, (L.war ? 1.6 : 1.3) * (w / 140), 0, 7); x.fill();
      });
      x.globalAlpha = 1;
    }
    x.strokeStyle = L.war ? '#c9502a' : '#c9a24a'; x.lineWidth = Math.max(2, w / 50);
    x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.stroke();
  }
  /* ---------- frame ---------- */
  var anims = {}, effects = [];
  function animate(u, fx, fy) { if (animSpeed <= 0) return; anims[u.id] = { fx: fx, fy: fy, tx: u.x, ty: u.y, t0: performance.now(), dur: 170 * animSpeed }; }
  function glory(x, y) { effects.push({ k: 'glory', x: x, y: y, t0: performance.now(), dur: 2600 }); }
  /* ---------- the city view: a panorama of a city, its houses, buildings and wonders, in its era and culture ---------- */
  function skyline(c, W0, H0) {
    var B = RULES.BUILDINGS, E = Engine, S = E.S, cv = S.civs[c.civ], era = E.eraOf(cv), style = CULTURE[cv.name] || 'european';
    var o = mk(W0, H0), cvs = o[0], x = o[1], r = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(c.id * 7919 + 13);
    var gy = H0 - 22, coastal = E.coastal(c), smog = c.b.factory || c.b.powerplant;
    // sky and hills
    var g = x.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, smog && era >= 4 ? '#8a9aa4' : '#79b4dc'); g.addColorStop(1, smog && era >= 4 ? '#cfc8b8' : '#e8eedf');
    x.fillStyle = g; x.fillRect(0, 0, W0, H0);
    x.fillStyle = 'rgba(255,245,210,.8)'; circ(x, W0 * 0.82, 24, 10); x.fill();
    x.fillStyle = '#8fa88a'; x.beginPath(); x.moveTo(0, gy - 18); for (var X = 0; X <= W0; X += 16) x.lineTo(X, gy - 26 - Math.sin(X / 47 + c.id) * 10 - Math.sin(X / 19) * 4); x.lineTo(W0, gy); x.lineTo(0, gy); x.fill();
    // water on the left for a coastal city
    var left = 0;
    if (coastal) {
      left = 70; x.fillStyle = '#4f8fb8'; x.fillRect(0, gy - 10, left, H0); x.fillStyle = 'rgba(255,255,255,.25)'; for (var wv = 0; wv < 8; wv++) x.fillRect(4 + wv * 8, gy - 4 + (wv % 3) * 5, 5, 1);
      if (c.b.harbour || era >= 1) { x.fillStyle = '#5a3a20'; x.fillRect(left - 12, gy - 8, 14, 4); }
      var bx = 26, by = gy - 6;
      if (era >= 4) { x.fillStyle = '#3a3a40'; x.fillRect(bx - 14, by - 4, 30, 6); x.fillRect(bx, by - 12, 6, 8); x.fillStyle = 'rgba(80,80,80,.5)'; circ(x, bx + 4, by - 18, 4); x.fill(); }
      else { x.fillStyle = '#5a3a20'; x.beginPath(); x.moveTo(bx - 12, by - 2); x.lineTo(bx + 12, by - 2); x.lineTo(bx + 8, by + 3); x.lineTo(bx - 8, by + 3); x.fill(); x.strokeStyle = '#3a2410'; x.lineWidth = 1; line(x, bx, by - 2, bx, by - 20); x.fillStyle = '#f2e8d0'; x.beginPath(); x.moveTo(bx + 1, by - 19); x.lineTo(bx + 11, by - 6); x.lineTo(bx + 1, by - 6); x.fill(); }
    }
    // ground
    x.fillStyle = era >= 4 ? '#7a7468' : '#9a8a64'; x.fillRect(left, gy, W0 - left, H0 - gy);
    x.fillStyle = era >= 4 ? '#5a5650' : '#b8a678'; x.fillRect(left, gy + 6, W0 - left, 5);
    // landmarks: wonders first, then notable buildings
    var marks = [];
    Object.keys(c.b).forEach(function (k) { var b = B[k]; if (b && b.wonder) marks.push(k); });
    ['palace', 'cathedral', 'temple', 'university', 'library', 'amphitheatre', 'marketplace', 'bank', 'factory', 'powerplant', 'nuclearplant', 'airport', 'researchlab', 'stockexchange', 'granary', 'aqueduct', 'barracks', 'courthouse', 'museum'].forEach(function (k) { if (c.b[k] || (B[k] && B[k].replaces && c.b[k])) marks.push(k); });
    for (var bk in c.b) if (B[bk] && B[bk].replaces && marks.indexOf(B[bk].replaces) < 0 && !B[bk].wonder) marks.push(B[bk].replaces);
    marks = marks.slice(0, 9);
    var span = W0 - left - 20, slots = [], n = marks.length;
    for (var m = 0; m < n; m++) slots.push(left + 18 + (m + 0.5) * span / Math.max(n, 1));
    // houses behind and between landmarks
    var nh = Math.min(34, 4 + Math.round(c.size * 1.6)), rowY = gy;
    var houses = [];
    for (var h = 0; h < nh; h++) houses.push({ x: left + 8 + r() * (W0 - left - 20), w: 10 + r() * 10, hh: 9 + r() * 9, back: r() < 0.5 });
    houses.sort(function (a, b) { return (a.back ? 0 : 1) - (b.back ? 0 : 1); });
    var wall = era >= 4 ? ['#a8584a', '#8a4a3a', '#b8a088', '#9a8a7a'] : style === 'classical' ? ['#efe8da', '#e4dccb'] : style === 'babylonian' ? ['#d8b888', '#c8a474'] : style === 'asian' ? ['#c8b8a0', '#b8a890'] : style === 'tropical' ? ['#b89a6a', '#a88a5a'] : ['#e0d4bc', '#c8b89a'];
    houses.forEach(function (q) {
      var hx = q.x, hb = rowY - (q.back ? 6 : 0), hh = q.hh * (era >= 5 ? 2.6 : era >= 4 ? 1.4 : 1), hw = q.w;
      x.fillStyle = q.back ? shadeC(wall[0], -0.12) : wall[Math.floor(hx) % wall.length];
      if (era >= 5) { x.fillStyle = q.back ? '#7d8a98' : '#9eb0c2'; x.fillRect(hx, hb - hh, hw, hh); x.fillStyle = 'rgba(255,255,255,.35)'; for (var wy = hb - hh + 3; wy < hb - 3; wy += 4) for (var wx = hx + 2; wx < hx + hw - 2; wx += 3) x.fillRect(wx, wy, 1.4, 2); return; }
      x.fillRect(hx, hb - hh, hw, hh);
      x.fillStyle = 'rgba(40,30,20,.55)'; x.fillRect(hx + hw * 0.4, hb - 5, 2.5, 5); if (hw > 13) x.fillRect(hx + 2, hb - hh + 3, 2, 2);
      if (era >= 4) { x.fillStyle = '#5a3a2a'; x.fillRect(hx, hb - hh - 2, hw, 2); x.fillRect(hx + hw - 4, hb - hh - 6, 2, 4); return; }
      if (style === 'babylonian' && era < 3) { x.fillStyle = shadeC(wall[0], -0.2); x.fillRect(hx - 1, hb - hh - 1.5, hw + 2, 1.5); return; }
      if (style === 'tropical' && era < 3) { x.fillStyle = '#9a7a3a'; x.beginPath(); x.moveTo(hx - 2, hb - hh + 1); x.lineTo(hx + hw / 2, hb - hh - 8); x.lineTo(hx + hw + 2, hb - hh + 1); x.fill(); return; }
      if (style === 'asian') { x.fillStyle = '#3a3a44'; x.beginPath(); x.moveTo(hx - 3, hb - hh); x.quadraticCurveTo(hx + hw / 2, hb - hh - 2, hx + hw / 2, hb - hh - 6); x.quadraticCurveTo(hx + hw / 2, hb - hh - 2, hx + hw + 3, hb - hh); x.fill(); return; }
      x.fillStyle = style === 'classical' ? '#b8553a' : era >= 2 ? '#6a4a3a' : '#8a6a4a';
      x.beginPath(); x.moveTo(hx - 1.5, hb - hh); x.lineTo(hx + hw / 2, hb - hh - (era >= 2 && style !== 'classical' ? 8 : 5)); x.lineTo(hx + hw + 1.5, hb - hh); x.fill();
    });
    // the landmarks in front
    marks.forEach(function (k, mi) { drawMark(x, k, slots[mi], rowY, era, style, cv.color); });
    // walls in front
    if (c.b.walls || E.hasWonder(c.civ, 'greatwall')) { x.fillStyle = era >= 3 ? '#8a8478' : '#b0a088'; x.fillRect(left, gy - 10, W0 - left, 12); for (var cx0 = left; cx0 < W0; cx0 += 8) x.fillRect(cx0, gy - 14, 4, 4); x.fillStyle = 'rgba(0,0,0,.15)'; x.fillRect(left, gy - 2, W0 - left, 4); }
    // the city's path shows in its skyline
    var pth = c.path, px0 = Math.round(W0 * 0.78);
    if (pth === 'scholar') { x.fillStyle = '#d8d0bc'; x.fillRect(px0 - 10, gy - 26, 20, 26); x.fillStyle = '#9fb7c8'; x.beginPath(); x.arc(px0, gy - 26, 10, Math.PI, 0); x.fill(); x.fillStyle = '#3a3a3a'; x.fillRect(px0 - 1, gy - 40, 2, 6); }
    else if (pth === 'holy') { x.fillStyle = '#e6dcc4'; x.fillRect(px0 - 6, gy - 40, 12, 40); x.beginPath(); x.moveTo(px0 - 8, gy - 40); x.lineTo(px0, gy - 64); x.lineTo(px0 + 8, gy - 40); x.fill(); x.fillStyle = '#c9a040'; x.fillRect(px0 - 1, gy - 70, 2, 7); x.fillRect(px0 - 3, gy - 68, 6, 2); }
    else if (pth === 'fortress') { x.fillStyle = '#8f8778'; [px0 - 16, px0 + 8].forEach(function (tx) { x.fillRect(tx, gy - 38, 10, 38); for (var q = 0; q < 3; q++) x.fillRect(tx - 1 + q * 4, gy - 42, 3, 4); }); x.fillRect(px0 - 8, gy - 26, 18, 26); }
    else if (pth === 'port') { x.strokeStyle = '#5a4630'; x.lineWidth = 2; [px0 - 10, px0 + 6].forEach(function (mx) { x.beginPath(); x.moveTo(mx, gy); x.lineTo(mx, gy - 44); x.stroke(); x.fillStyle = 'rgba(240,236,224,.9)'; x.beginPath(); x.moveTo(mx + 1, gy - 42); x.lineTo(mx + 13, gy - 26); x.lineTo(mx + 1, gy - 14); x.fill(); }); }
    else if (pth === 'market') { ['#c8432a', '#e2b440', '#2a7a6a'].forEach(function (cl, q) { var ax = px0 - 18 + q * 13; x.fillStyle = cl; x.beginPath(); x.moveTo(ax, gy - 16); x.lineTo(ax + 12, gy - 16); x.lineTo(ax + 14, gy - 10); x.lineTo(ax - 2, gy - 10); x.fill(); x.fillStyle = '#6a5030'; x.fillRect(ax, gy - 10, 1.5, 10); x.fillRect(ax + 10, gy - 10, 1.5, 10); }); }
    else if (pth === 'industry') { x.fillStyle = '#6a5a50'; x.fillRect(px0 - 14, gy - 22, 28, 22); [px0 - 8, px0 + 6].forEach(function (sx) { x.fillRect(sx, gy - 46, 5, 24); x.fillStyle = 'rgba(120,120,120,.45)'; x.beginPath(); x.arc(sx + 3, gy - 52, 6, 0, 7); x.arc(sx + 9, gy - 60, 8, 0, 7); x.fill(); x.fillStyle = '#6a5a50'; }); }
    // memorials: a statue on a plinth for each great figure the city remembers
    (c.mems || []).slice(-4).forEach(function (m, mi) {
      var sx = W0 - 16 - mi * 20, sy = gy + 16, bronze = m.g === 'war' || m.g === 'navy' ? '#6f7a5a' : '#cfc6b0';
      x.fillStyle = '#8f8778'; x.fillRect(sx - 5, sy - 6, 10, 6); x.fillStyle = '#a8a090'; x.fillRect(sx - 6, sy - 7, 12, 2);
      x.fillStyle = bronze; x.fillRect(sx - 2, sy - 16, 4, 9); circ(x, sx, sy - 18.5, 2.4); x.fill();
      if (m.g === 'war') { x.fillRect(sx + 2, sy - 16, 1.2, 7); } else if (m.g === 'navy') { x.fillRect(sx - 4, sy - 15, 2, 1.2); } else { x.fillRect(sx + 2, sy - 14, 2.5, 1.5); }
    });
    // people in the street
    for (var pp = 0; pp < Math.min(14, c.size); pp++) { var px = left + 10 + r() * (W0 - left - 20), py = gy + 13 + r() * 5; x.fillStyle = ['#5a3a2a', '#3a4a6a', '#7a2a2a', '#2a5a3a'][pp % 4]; x.fillRect(px - 1, py - 4, 2.4, 4); circ(x, px + 0.2, py - 5.5, 1.3); x.fill(); }
    // smoke over industry
    if (smog && era >= 4) { x.fillStyle = 'rgba(70,70,70,.25)'; for (var sm = 0; sm < 6; sm++) { circ(x, W0 * 0.5 + sm * 22, 20 + sm * 3, 12 + sm * 2); x.fill(); } }
    return cvs;
  }
  function shadeC(hex, a) { return shade(hex, a); }
  /* one landmark building or wonder, standing on the street at sx */
  function drawMark(x, k, sx, gy, era, style, color) {
    var stone = '#e8e0cc', dark = '#a89c84', gold = '#d8b04a';
    function cols(x0, w, h, n) { x.fillStyle = stone; for (var i = 0; i < n; i++) x.fillRect(x0 + i * w / (n - 1) - 1.5, gy - h, 3, h); }
    function roofTri(x0, w, y0, hh, col) { x.fillStyle = col; x.beginPath(); x.moveTo(x0 - 2, y0); x.lineTo(x0 + w / 2, y0 - hh); x.lineTo(x0 + w + 2, y0); x.fill(); }
    function dome(cx, cy, rr, col) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, rr, Math.PI, 0); x.fill(); }
    switch (k) {
      // wonders added with the wider tech tree
      case 'machupicchu': x.fillStyle = '#4a6a3a'; x.beginPath(); x.moveTo(sx - 26, gy); x.lineTo(sx, gy - 40); x.lineTo(sx + 26, gy); x.fill(); for (var mq = 0; mq < 4; mq++) { x.fillStyle = '#6f9a46'; x.fillRect(sx - 18 + mq * 4, gy - 8 - mq * 7, 36 - mq * 8, 3); } x.fillStyle = '#c8bca0'; x.fillRect(sx - 6, gy - 34, 5, 4); x.fillRect(sx + 1, gy - 32, 5, 4); return;
      case 'stonehenge': x.fillStyle = '#9a968c'; for (var sh = 0; sh < 5; sh++) { x.fillRect(sx - 22 + sh * 10, gy - 20, 5, 20); } x.fillRect(sx - 23, gy - 24, 18, 4); x.fillRect(sx + 3, gy - 24, 18, 4); return;
      case 'mausoleum': x.fillStyle = stone; x.fillRect(sx - 18, gy - 10, 36, 10); cols(sx - 14, 28, 24, 6); x.fillStyle = stone; x.fillRect(sx - 15, gy - 28, 30, 4); x.beginPath(); x.moveTo(sx - 14, gy - 28); x.lineTo(sx, gy - 42); x.lineTo(sx + 14, gy - 28); x.fill(); x.fillStyle = gold; x.fillRect(sx - 3, gy - 47, 6, 5); return;
      case 'zeus': x.fillStyle = stone; x.fillRect(sx - 16, gy - 6, 32, 6); x.fillStyle = '#d8c8a0'; x.fillRect(sx - 6, gy - 30, 12, 24); circ(x, sx, gy - 34, 5); x.fill(); x.fillStyle = gold; x.fillRect(sx + 6, gy - 40, 2, 22); circ(x, sx - 9, gy - 22, 3); x.fill(); return;
      case 'oracle': x.fillStyle = '#8a7a5a'; x.fillRect(sx - 22, gy - 6, 44, 6); cols(sx - 14, 28, 20, 5); x.fillStyle = stone; x.fillRect(sx - 15, gy - 24, 30, 4); x.fillStyle = 'rgba(220,220,230,.5)'; circ(x, sx, gy - 34, 6); x.fill(); circ(x, sx + 6, gy - 40, 4); x.fill(); return;
      case 'colosseum': x.fillStyle = '#c8a878'; x.beginPath(); x.ellipse(sx, gy - 14, 26, 14, 0, Math.PI, 0); x.fill(); x.fillRect(sx - 26, gy - 14, 52, 14); x.fillStyle = '#7a5a3a'; for (var ca = 0; ca < 7; ca++) { x.fillRect(sx - 22 + ca * 7, gy - 10, 3, 6); x.fillRect(sx - 20 + ca * 6.5, gy - 20, 3, 5); } return;
      case 'terracotta': x.fillStyle = '#b06a42'; for (var tr = 0; tr < 3; tr++) for (var tc = 0; tc < 5; tc++) { x.fillRect(sx - 20 + tc * 9 + tr * 2, gy - 12 - tr * 5, 4, 9); circ(x, sx - 18 + tc * 9 + tr * 2, gy - 14 - tr * 5, 2.2); x.fill(); } return;
      case 'petra': x.fillStyle = '#c47a5a'; x.fillRect(sx - 22, gy - 44, 44, 44); x.fillStyle = '#e09a78'; cols(sx - 16, 32, 18, 6); x.fillStyle = '#a05a3a'; x.fillRect(sx - 4, gy - 14, 8, 14); x.fillRect(sx - 14, gy - 34, 28, 3); roofTri(sx - 14, 28, gy - 34, 6, '#e09a78'); return;
      case 'angkor': x.fillStyle = '#9a8a6a'; x.fillRect(sx - 26, gy - 8, 52, 8); for (var an = -1; an <= 1; an++) { var ah = an === 0 ? 46 : 30; x.beginPath(); x.moveTo(sx + an * 16 - 7, gy - 8); x.quadraticCurveTo(sx + an * 16 - 6, gy - ah + 6, sx + an * 16, gy - ah); x.quadraticCurveTo(sx + an * 16 + 6, gy - ah + 6, sx + an * 16 + 7, gy - 8); x.fill(); } return;
      case 'forbidden': x.fillStyle = '#b03a2a'; x.fillRect(sx - 20, gy - 18, 40, 18); x.fillStyle = '#d8a83a'; x.beginPath(); x.moveTo(sx - 28, gy - 18); x.quadraticCurveTo(sx, gy - 30, sx + 28, gy - 18); x.lineTo(sx + 22, gy - 26); x.quadraticCurveTo(sx, gy - 34, sx - 22, gy - 26); x.fill(); x.fillRect(sx - 12, gy - 36, 24, 6); return;
      case 'notredame': x.fillStyle = '#b8b0a0'; x.fillRect(sx - 18, gy - 36, 12, 36); x.fillRect(sx + 6, gy - 36, 12, 36); x.fillRect(sx - 6, gy - 24, 12, 24); x.fillStyle = '#4a5a8a'; circ(x, sx, gy - 16, 4); x.fill(); x.fillStyle = '#8a8070'; x.beginPath(); x.moveTo(sx - 2, gy - 24); x.lineTo(sx, gy - 52); x.lineTo(sx + 2, gy - 24); x.fill(); return;
      case 'bazaar': x.fillStyle = '#c8a070'; x.fillRect(sx - 24, gy - 14, 48, 14); for (var bz = 0; bz < 4; bz++) dome(sx - 18 + bz * 12, gy - 14, 6, '#d8c09a'); x.fillStyle = '#a05a3a'; for (var bd = 0; bd < 4; bd++) x.fillRect(sx - 20 + bd * 12, gy - 9, 4, 9); return;
      case 'hagiasophia': x.fillStyle = '#c89a7a'; x.fillRect(sx - 20, gy - 18, 40, 18); dome(sx, gy - 18, 16, '#a8b0b8'); x.fillStyle = '#d8c0a0'; x.fillRect(sx - 30, gy - 42, 4, 42); x.fillRect(sx + 26, gy - 42, 4, 42); x.beginPath(); x.moveTo(sx - 30, gy - 42); x.lineTo(sx - 28, gy - 50); x.lineTo(sx - 26, gy - 42); x.moveTo(sx + 26, gy - 42); x.lineTo(sx + 28, gy - 50); x.lineTo(sx + 30, gy - 42); x.fill(); return;
      case 'porcelain': for (var pt = 0; pt < 7; pt++) { var pw = 18 - pt * 1.6; x.fillStyle = '#f0ece4'; x.fillRect(sx - pw / 2, gy - 8 - pt * 8, pw, 7); x.fillStyle = '#3a7a6a'; x.fillRect(sx - pw / 2 - 3, gy - 9 - pt * 8, pw + 6, 2); } x.fillStyle = gold; x.fillRect(sx - 1, gy - 66, 2, 8); return;
      case 'uffizi': x.fillStyle = '#d8c8a8'; x.fillRect(sx - 26, gy - 22, 14, 22); x.fillRect(sx + 12, gy - 22, 14, 22); x.fillRect(sx - 12, gy - 22, 24, 6); x.fillStyle = '#8a6a4a'; for (var uf = 0; uf < 3; uf++) { x.fillRect(sx - 24 + uf * 4, gy - 18, 2, 6); x.fillRect(sx + 14 + uf * 4, gy - 18, 2, 6); } return;
      case 'versailles': x.fillStyle = '#e0d4b8'; x.fillRect(sx - 30, gy - 18, 60, 18); x.fillStyle = '#5a6a8a'; x.fillRect(sx - 30, gy - 22, 60, 4); x.fillStyle = gold; for (var vs = 0; vs < 9; vs++) x.fillRect(sx - 27 + vs * 6.5, gy - 14, 3, 7); x.fillRect(sx - 4, gy - 28, 8, 6); return;
      case 'brandenburg': x.fillStyle = '#d8d0b8'; x.fillRect(sx - 24, gy - 30, 48, 5); for (var bg = 0; bg < 6; bg++) x.fillRect(sx - 23 + bg * 9, gy - 25, 4, 25); x.fillStyle = '#5a7a6a'; x.fillRect(sx - 8, gy - 38, 16, 8); circ(x, sx, gy - 41, 3); x.fill(); return;
      case 'louvre': x.fillStyle = '#d8ccb0'; x.fillRect(sx - 30, gy - 16, 60, 16); x.fillStyle = 'rgba(160,200,230,.85)'; x.beginPath(); x.moveTo(sx - 14, gy); x.lineTo(sx, gy - 24); x.lineTo(sx + 14, gy); x.fill(); x.strokeStyle = '#6a8aa0'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(sx - 7, gy - 12); x.lineTo(sx + 7, gy - 12); x.moveTo(sx, gy - 24); x.lineTo(sx, gy); x.stroke(); return;
      case 'panama': x.fillStyle = '#7a8a90'; x.fillRect(sx - 28, gy - 10, 56, 10); x.fillStyle = '#4a7aa0'; x.fillRect(sx - 24, gy - 8, 48, 6); x.fillStyle = '#5a5a5a'; x.fillRect(sx - 30, gy - 22, 4, 22); x.fillRect(sx + 26, gy - 22, 4, 22); x.fillStyle = '#c04a3a'; x.fillRect(sx - 8, gy - 16, 18, 6); return;
      case 'broadway': x.fillStyle = '#3a2a3a'; x.fillRect(sx - 16, gy - 40, 32, 40); x.fillStyle = '#ffd36a'; for (var bw = 0; bw < 8; bw++) { circ(x, sx - 14 + bw * 4, gy - 22, 1.3); x.fill(); } x.fillStyle = '#e04a6a'; x.fillRect(sx - 12, gy - 36, 24, 10); return;
      case 'exchange': x.fillStyle = '#8aa0b4'; x.fillRect(sx - 10, gy - 64, 20, 64); x.fillStyle = '#6a8098'; x.fillRect(sx + 10, gy - 44, 14, 44); x.fillStyle = 'rgba(255,255,255,.35)'; for (var ex = gy - 62; ex < gy - 2; ex += 4) x.fillRect(sx - 8, ex, 16, 1.5); return;
      case 'cern': x.strokeStyle = '#8aa8c0'; x.lineWidth = 3; x.beginPath(); x.ellipse(sx, gy - 6, 30, 7, 0, 0, 7); x.stroke(); x.fillStyle = '#d0d4d8'; x.fillRect(sx - 8, gy - 22, 16, 16); dome(sx, gy - 22, 8, '#b0b8c0'); return;
      case 'pyramids': x.fillStyle = '#d8b070'; x.beginPath(); x.moveTo(sx - 24, gy); x.lineTo(sx, gy - 40); x.lineTo(sx + 24, gy); x.fill(); x.fillStyle = '#b08848'; x.beginPath(); x.moveTo(sx, gy - 40); x.lineTo(sx + 24, gy); x.lineTo(sx + 4, gy); x.fill(); return;
      case 'colossus': x.fillStyle = '#b87a3a'; x.fillRect(sx - 3, gy - 44, 6, 30); circ(x, sx, gy - 48, 4); x.fill(); x.fillRect(sx + 2, gy - 58, 2, 14); x.fillStyle = '#ffd36a'; circ(x, sx + 3, gy - 60, 2.5); x.fill(); x.fillStyle = dark; x.fillRect(sx - 8, gy - 14, 16, 14); return;
      case 'lighthouse': x.fillStyle = stone; x.fillRect(sx - 8, gy - 26, 16, 26); x.fillRect(sx - 5, gy - 44, 10, 18); x.fillRect(sx - 3, gy - 54, 6, 10); x.fillStyle = '#ffcf5a'; circ(x, sx, gy - 57, 3.5); x.fill(); return;
      case 'greatwall': x.fillStyle = '#b8a888'; x.fillRect(sx - 26, gy - 16, 52, 16); for (var q = -26; q < 26; q += 6) x.fillRect(sx + q, gy - 20, 3, 4); x.fillRect(sx - 6, gy - 30, 12, 14); return;
      case 'gardens': for (var t = 0; t < 3; t++) { x.fillStyle = '#c99a5e'; x.fillRect(sx - 20 + t * 6, gy - 12 - t * 10, 40 - t * 12, 10); x.fillStyle = '#4a8a3a'; for (var gq = 0; gq < 5 - t; gq++) { circ(x, sx - 16 + t * 6 + gq * 8, gy - 12 - t * 10, 3.5); x.fill(); } } return;
      case 'artemis': case 'greatlib': case 'temple': case 'bank': case 'courthouse': case 'museum': {
        var big = k === 'artemis' || k === 'greatlib', w = big ? 46 : 26, h = big ? 22 : 15;
        x.fillStyle = dark; x.fillRect(sx - w / 2, gy - 3, w, 3); cols(sx - w / 2 + 2, w - 4, h, big ? 8 : 5); x.fillStyle = stone; x.fillRect(sx - w / 2, gy - h - 3, w, 3); roofTri(sx - w / 2, w, gy - h - 3, big ? 10 : 7, k === 'bank' ? '#c8c0a8' : stone);
        if (k === 'museum') { x.fillStyle = '#8a6a3a'; x.fillRect(sx - 3, gy - h - 11, 6, 3); }
        return;
      }
      case 'palace': x.fillStyle = stone; x.fillRect(sx - 18, gy - 22, 36, 22); dome(sx, gy - 22, 9, gold); x.fillStyle = 'rgba(60,40,20,.5)'; for (var pw = -14; pw < 16; pw += 7) x.fillRect(sx + pw, gy - 16, 3, 6); x.strokeStyle = '#3a2a1a'; x.lineWidth = 1; line(x, sx, gy - 31, sx, gy - 44); x.fillStyle = color; x.fillRect(sx, gy - 44, 9, 6); return;
      case 'cathedral': case 'bach': case 'michelangelo':
        if (k === 'michelangelo') { x.fillStyle = stone; x.fillRect(sx - 18, gy - 20, 36, 20); dome(sx, gy - 20, 13, '#8a9aa8'); x.fillStyle = stone; x.fillRect(sx - 2, gy - 38, 4, 6); return; }
        x.fillStyle = '#b8b0a0'; x.fillRect(sx - 14, gy - 24, 28, 24); x.fillRect(sx - 5, gy - 44, 10, 20); x.beginPath(); x.moveTo(sx - 6, gy - 44); x.lineTo(sx, gy - 60); x.lineTo(sx + 6, gy - 44); x.fill();
        x.fillStyle = '#ffcf7a'; circ(x, sx, gy - 16, 4); x.fill(); return;
      case 'university': case 'newton': case 'observatory':
        x.fillStyle = '#c8a882'; x.fillRect(sx - 16, gy - 18, 32, 18); x.fillRect(sx - 4, gy - 36, 8, 18); x.fillStyle = '#efe6d2'; circ(x, sx, gy - 30, 2.6); x.fill();
        if (k === 'observatory') dome(sx, gy - 36, 7, '#8a8f96'); return;
      case 'library': x.fillStyle = stone; x.fillRect(sx - 12, gy - 16, 24, 16); dome(sx, gy - 16, 8, '#7a9a8a'); return;
      case 'amphitheatre': case 'shakespeare': x.strokeStyle = stone; x.lineWidth = 2; for (var ar = 0; ar < 3; ar++) { x.beginPath(); x.arc(sx, gy, 12 + ar * 5, Math.PI, 0); x.stroke(); } return;
      case 'marketplace': ['#c0392b', '#e0b040', '#2a7ab8'].forEach(function (col, i) { x.fillStyle = col; x.beginPath(); x.moveTo(sx - 18 + i * 12, gy - 12); x.lineTo(sx - 12 + i * 12, gy - 17); x.lineTo(sx - 6 + i * 12, gy - 12); x.fill(); x.fillStyle = '#6a4a2a'; x.fillRect(sx - 17 + i * 12, gy - 12, 10, 12); }); return;
      case 'granary': x.fillStyle = '#c8a070'; x.fillRect(sx - 6, gy - 18, 12, 18); dome(sx, gy - 18, 6, '#a87a4a'); return;
      case 'aqueduct': x.fillStyle = '#c8bca0'; x.fillRect(sx - 28, gy - 26, 56, 5); for (var aq = -26; aq < 28; aq += 11) { x.fillRect(sx + aq, gy - 21, 3, 21); } return;
      case 'barracks': x.fillStyle = '#7a6a4a'; x.fillRect(sx - 14, gy - 10, 28, 10); x.strokeStyle = '#3a2a1a'; x.lineWidth = 1; line(x, sx, gy - 10, sx, gy - 24); x.fillStyle = color; x.fillRect(sx, gy - 24, 8, 5); return;
      case 'factory': case 'powerplant': case 'nuclearplant':
        if (k === 'nuclearplant' || k === 'powerplant') { x.fillStyle = '#b0b0aa'; x.beginPath(); x.moveTo(sx - 10, gy); x.quadraticCurveTo(sx - 5, gy - 16, sx - 8, gy - 30); x.lineTo(sx + 8, gy - 30); x.quadraticCurveTo(sx + 5, gy - 16, sx + 10, gy); x.fill(); x.fillStyle = 'rgba(230,230,230,.6)'; circ(x, sx, gy - 36, 6); x.fill(); return; }
        x.fillStyle = '#8a4a3a'; x.fillRect(sx - 18, gy - 16, 36, 16); for (var fz = -18; fz < 18; fz += 9) { x.beginPath(); x.moveTo(sx + fz, gy - 16); x.lineTo(sx + fz + 9, gy - 22); x.lineTo(sx + fz + 9, gy - 16); x.fill(); }
        x.fillStyle = '#5a3a2a'; x.fillRect(sx + 10, gy - 38, 4, 22); x.fillStyle = 'rgba(80,80,80,.45)'; circ(x, sx + 13, gy - 44, 5); x.fill(); circ(x, sx + 18, gy - 50, 6); x.fill(); return;
      case 'airport': x.fillStyle = '#9aa2aa'; x.fillRect(sx - 3, gy - 28, 6, 28); x.fillRect(sx - 7, gy - 32, 14, 5); x.fillStyle = '#e8eef2'; x.beginPath(); x.moveTo(sx + 16, gy - 40); x.lineTo(sx + 34, gy - 44); x.lineTo(sx + 16, gy - 38); x.fill(); x.fillRect(sx + 22, gy - 46, 3, 8); return;
      case 'researchlab': case 'stockexchange': x.fillStyle = '#9eb0c2'; x.fillRect(sx - 9, gy - 40, 18, 40); x.fillStyle = 'rgba(255,255,255,.4)'; for (var ry = gy - 37; ry < gy - 3; ry += 5) x.fillRect(sx - 7, ry, 14, 2); if (k === 'researchlab') dome(sx, gy - 40, 7, '#c8d2dc'); return;
      case 'eiffel': x.fillStyle = '#3a2a2a'; x.beginPath(); x.moveTo(sx - 14, gy); x.quadraticCurveTo(sx - 3, gy - 30, sx - 1.5, gy - 66); x.lineTo(sx + 1.5, gy - 66); x.quadraticCurveTo(sx + 3, gy - 30, sx + 14, gy); x.lineTo(sx + 8, gy); x.quadraticCurveTo(sx, gy - 14, sx - 8, gy); x.fill(); return;
      case 'liberty': x.fillStyle = '#9a8f78'; x.fillRect(sx - 7, gy - 16, 14, 16); x.fillStyle = '#6fae9a'; x.fillRect(sx - 3, gy - 38, 6, 22); circ(x, sx, gy - 41, 3); x.fill(); x.fillRect(sx + 2, gy - 50, 2, 10); x.fillStyle = '#ffcf5a'; circ(x, sx + 3, gy - 52, 2); x.fill(); return;
      case 'apollo': x.fillStyle = '#f2f0ea'; x.fillRect(sx - 3, gy - 50, 6, 46); x.beginPath(); x.moveTo(sx - 3, gy - 50); x.lineTo(sx, gy - 58); x.lineTo(sx + 3, gy - 50); x.fill(); x.fillStyle = '#c0442c'; x.fillRect(sx + 6, gy - 54, 3, 54); return;
      case 'internet': case 'un': x.fillStyle = '#7fa8c0'; x.fillRect(sx - 8, gy - 52, 16, 52); x.fillStyle = 'rgba(255,255,255,.35)'; for (var iy = gy - 50; iy < gy - 2; iy += 3) x.fillRect(sx - 7, iy, 14, 1); return;
      case 'hoover': x.fillStyle = '#dcd6c8'; x.beginPath(); x.moveTo(sx - 22, gy - 24); x.quadraticCurveTo(sx, gy - 18, sx + 22, gy - 24); x.lineTo(sx + 16, gy); x.lineTo(sx - 16, gy); x.fill(); return;
      default: // other wonders: a tall golden-topped monument
        x.fillStyle = stone; x.fillRect(sx - 8, gy - 8, 16, 8); x.fillRect(sx - 4, gy - 40, 8, 32); x.beginPath(); x.moveTo(sx - 4, gy - 40); x.lineTo(sx, gy - 48); x.lineTo(sx + 4, gy - 40); x.fill(); x.fillStyle = gold; circ(x, sx, gy - 49, 2.5); x.fill();
    }
  }
  var seasonsOn = true;
  function nukeFx(x, y) { effects.push({ k: 'nuke', x: x, y: y, t0: performance.now(), dur: 3200 }); }
  function boom(x, y) { effects.push({ k: 'boom', x: x, y: y, t0: performance.now(), dur: 650 }); }
  /* a fight: the attacker lunges at the defender, blades clash, sparks fly, and each side's losses float up */
  function clash(fx0, fy0, x, y, o) {
    if (animSpeed <= 0) return;
    var e0 = effects.length; clash0(fx0, fy0, x, y, o);
    if (animSpeed !== 1) { for (var i = e0; i < effects.length; i++) effects[i].dur *= animSpeed; if (o && o.aId != null && anims[o.aId] && anims[o.aId].lunge) anims[o.aId].dur *= animSpeed; }
  }
  function clash0(fx0, fy0, x, y, o) {
    o = o || {}; var t0 = performance.now();
    if (o.ranged) {
      effects.push({ k: 'volley', x: x, y: y, fx: fx0, fy: fy0, t0: t0, dur: 700 });
      if (o.dLoss) effects.push({ k: 'text', x: x, y: y, text: '\u2212' + o.dLoss, col: '#ff7a5a', t0: t0 + 450, dur: 1200 });
      return;
    }
    effects.push({ k: 'clash', x: x, y: y, fx: fx0, fy: fy0, t0: t0, dur: 900, win: o.win });
    if (o.aId != null && o.aLives) anims[o.aId] = { lunge: true, fx: fx0, fy: fy0, tx: x, ty: y, t0: t0, dur: 520 };
    if (o.dLoss) effects.push({ k: 'text', x: x, y: y, text: '\u2212' + o.dLoss, col: '#ff7a5a', t0: t0 + 250, dur: 1200 });
    if (o.aLoss) effects.push({ k: 'text', x: fx0, y: fy0, text: '\u2212' + o.aLoss, col: '#ff9a6a', t0: t0 + 330, dur: 1200 });
  }
  function floatText(x, y, text, col) { effects.push({ k: 'text', x: x, y: y, text: text, col: col, t0: performance.now(), dur: 1400 }); }
  function busy() { var now = performance.now(); for (var k in anims) if (now - anims[k].t0 < anims[k].dur) return true; return effects.length > 0; }



  /* ---------- seasons and weather on the map (pictures only: nothing here changes the game) ----------
     Seasons: snow cover and sea ice in winter far from the equator, blossom in spring, dry grass in the hot
     summer, red and gold woods in autumn. Each is a small speckled texture laid over the tile, so the ground
     still shows through.
     Weather: fronts that live for a few turns and drift with the wind from turn to turn, and slowly while you
     watch. Each is a sea storm (dark cloud, heavy rain, lightning), rain, snow, a desert sandstorm, or morning
     fog along coasts and rivers. The rain and snow fall continuously; nothing is drawn where you have never been. */
  var weatherOn = true, WX = { live: false };
  var PHOTO = { dn: null, sea: null, hide: false };        // photo mode: a chosen time of day and season, and no labels
  function seasonOf(turn) { return Math.floor(turn / 2) % 4; }    // 0 spring, 1 summer, 2 autumn, 3 winter (north)
  function hemiSeason(sea, lat0) { return lat0 < 0 ? sea : (sea + 2) % 4; }    // the south has the opposite season
  function lcg(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  /* speckled textures, one 64x32 diamond each, a few variants so neighbouring tiles differ */
  function seasonTex(kind, v) {
    var key = 'stex:' + kind + v; if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = 64; c.height = 32; var x = c.getContext('2d'), r = lcg(97 + v * 131 + kind.length * 7);
    dia(x, 32, 16, 64, 32); x.save(); x.clip();
    var dots = function (n, cols, s0, s1) { for (var i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; var px = r() * 64, py = r() * 32, s = s0 + r() * (s1 - s0); x.beginPath(); x.ellipse(px, py, s, s * 0.6, 0, 0, 7); x.fill(); } };
    if (kind === 'snow') { x.fillStyle = 'rgba(244,248,252,.6)'; x.fillRect(0, 0, 64, 32); dots(26, ['rgba(255,255,255,.9)', 'rgba(205,220,235,.7)'], 1.5, 4.5); dots(10, ['rgba(150,170,190,.28)'], 2, 5); }
    else if (kind === 'frost') { dots(40, ['rgba(244,248,252,.75)', 'rgba(255,255,255,.6)'], 1, 3.2); }
    else if (kind === 'ice') { x.fillStyle = 'rgba(226,238,246,.82)'; x.fillRect(0, 0, 64, 32); x.strokeStyle = 'rgba(150,180,205,.55)'; x.lineWidth = 0.8; for (var k = 0; k < 6; k++) { x.beginPath(); x.moveTo(r() * 64, r() * 32); x.lineTo(r() * 64, r() * 32); x.stroke(); } dots(8, ['rgba(255,255,255,.8)'], 2, 5); }
    else if (kind === 'autumn') { dots(46, ['rgba(214,104,34,.75)', 'rgba(196,58,32,.7)', 'rgba(228,170,48,.75)', 'rgba(160,82,30,.6)'], 1.4, 3.6); }
    else if (kind === 'blossom') { dots(26, ['rgba(255,190,214,.85)', 'rgba(255,255,255,.85)', 'rgba(250,214,120,.75)'], 1, 2.2); }
    else if (kind === 'dry') { x.fillStyle = 'rgba(196,170,96,.22)'; x.fillRect(0, 0, 64, 32); dots(18, ['rgba(214,188,110,.45)'], 1.5, 4); }
    x.restore();
    cache[key] = c; return c;
  }
  function drawSeasons(ctx, S, list, vis) {
    var sea = PHOTO.sea != null ? PHOTO.sea : seasonOf(S.turn);
    for (var k = 0; k < list.length; k++) {
      var i = list[k], x = LX[k], y = LY[k], t = S.tiles[i], lat0 = Engine.latOf(x, y), lat = Math.abs(lat0), s = hemiSeason(sea, lat0);
      var water = T[t.t].water, hi = t.t === 'mountains' || t.t === 'hills', tex = null, a = 1, v = i % 3;
      if (s === 3) {          // winter
        if (water) { if (lat > 0.62 || (lat > 0.45 && !t.deep && isLakeish(S, x, y))) { tex = 'ice'; a = Math.min(0.72, (lat - 0.42) * 2.5); } }
        else if (t.t !== 'glacier') { if (lat > 0.44 || (hi && lat > 0.26)) { tex = 'snow'; a = Math.min(1, (lat - (hi ? 0.24 : 0.4)) * 3.2); } else if (lat > 0.26) { tex = 'frost'; a = Math.min(1, (lat - 0.24) * 5); } }
      } else if (water) continue;
      else if (s === 2) { if ((t.t === 'forest' || t.t === 'grass' || t.t === 'plains') && lat > 0.22 && lat < 0.7) { tex = 'autumn'; a = t.t === 'forest' ? 1 : 0.55; } }
      else if (s === 0) { if ((t.t === 'grass' || t.t === 'forest' || t.t === 'plains') && lat > 0.18 && lat < 0.6) { tex = 'blossom'; a = t.t === 'grass' ? 0.9 : 0.6; } else if (hi && lat > 0.4) { tex = 'snow'; a = 0.5; } }
      else if (s === 1) { if ((t.t === 'plains' || t.t === 'grass') && lat < 0.4 && !t.river) { tex = 'dry'; a = t.t === 'plains' ? 1 : 0.7; } }
      if (!tex || a <= 0) continue;
      // a tile someone has worked (farm, mine, plantation, fort...) only gets a light frost, so what was built there stays clear
      if ((tex === 'snow' || tex === 'frost') && (t.farm || t.mine || t.plant || t.fortress || t.airbase || t.polder || t.park || t.boats)) { tex = 'frost'; a = Math.min(a, 0.45); }
      var p = worldOf(x, y);
      ctx.globalAlpha = a * (vis && !vis[i] ? 0.6 : 1);
      ctx.drawImage(seasonTex(tex, v), p[0] - 32, p[1] - 16, 64, 32);
    }
    ctx.globalAlpha = 1;
  }
  /* the night sky: auroras as long wavy ribbons over the far north and south, and moonlight glinting on the sea
     (drawn with 'lighter'). Ribbons follow every third row of tiles past 62 degrees, across the explored part. */
  function drawNightSky(ctx, S, list, exp, now) {
    var rows = {};
    for (var k = 0; k < list.length; k++) {
      var i = list[k], x = LX[k], y = LY[k], t = S.tiles[i];
      if (exp && !exp[i]) continue;
      var lat = Math.abs(Engine.latOf(x, y)), p = worldOf(x, y);
      if (lat > 0.62 && ((y % 3) + 3) % 3 === 0) { var r0 = rows[y] = rows[y] || { y: y, x0: 1e9, x1: -1e9, py: 0, n: 0, lat: lat }; r0.x0 = Math.min(r0.x0, p[0]); r0.x1 = Math.max(r0.x1, p[0]); r0.py += p[1]; r0.n++; }
      if (T[t.t].water && lat < 0.7) {                         // moonlight on the water: a few glints on some tiles
        var r = lcg(i * 131 + 7); if (r() > 0.3) continue;
        for (var g2 = 0; g2 < 3; g2++) {
          var gx2 = p[0] - 20 + r() * 40, gy2 = p[1] - 8 + r() * 16, al = 0.25 + 0.25 * Math.sin(now / 650 + i + g2 * 2);
          ctx.fillStyle = 'rgba(220,230,255,' + Math.max(0.05, al) + ')'; ctx.fillRect(gx2, gy2, 4 + r() * 4, 0.9);
        }
      }
    }
    for (var key in rows) {
      var R0 = rows[key]; if (R0.n < 3) continue;
      var base = R0.py / R0.n - 30, a = Math.min(1, (R0.lat - 0.62) * 4) * 0.34, ph = now / 3200 + R0.y * 0.9, step = 18;
      var top = [], bot = [];
      for (var xx = R0.x0 - 30; xx <= R0.x1 + 30; xx += step) {
        var w = Math.sin(xx / 90 + ph) * 12 + Math.sin(xx / 37 - ph * 1.3) * 5, hgt = 34 + 14 * Math.sin(xx / 55 + ph * 0.8);
        bot.push([xx, base + w]); top.push([xx, base + w - hgt]);
      }
      var g = ctx.createLinearGradient(0, base - 60, 0, base + 14);
      g.addColorStop(0, 'rgba(160,100,230,0)'); g.addColorStop(0.45, 'rgba(150,110,235,' + (a * 0.55) + ')'); g.addColorStop(0.8, 'rgba(90,255,170,' + a + ')'); g.addColorStop(1, 'rgba(90,255,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bot[0][0], bot[0][1]);
      for (var q = 1; q < bot.length; q++) ctx.lineTo(bot[q][0], bot[q][1]);
      for (q = top.length - 1; q >= 0; q--) ctx.lineTo(top[q][0], top[q][1]);
      ctx.closePath(); ctx.fill();
    }
  }
  function isLakeish(S, x, y) {      // shallow water with land on most sides: lakes and narrow bays freeze first
    var land = 0; for (var d = 0; d < 8; d++) { var X = x + [1, -1, 0, 0, 1, 1, -1, -1][d], Y = y + [0, 0, 1, -1, 1, -1, 1, -1][d]; if (Engine.inb(X, Y) && !T[Engine.tile(X, Y).t].water) land++; }
    return land >= 5;
  }

  /* weather fronts: each lives for an "epoch" of 6 turns, then a new set forms; within it the front moves with the wind */
  function frontsOf(S) { return Engine.weatherFronts(S.turn); }     // the engine decides the weather, so what is drawn is what happens
  /* a cloud: soft puffs, lit from above and shaded beneath; storm clouds dark, snow clouds pale */
  function cloudSprite(kind, v) {
    var key = 'cloud:' + kind + v; if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = 240; c.height = 120; var x = c.getContext('2d'), r = lcg(311 + v * 977 + kind.length * 13);
    var base = kind === 'storm' ? [52, 58, 68] : kind === 'snow' ? [196, 204, 214] : [138, 148, 160], top = kind === 'storm' ? [120, 128, 140] : kind === 'snow' ? [246, 248, 252] : [226, 232, 238];
    for (var pass = 0; pass < 2; pass++) for (var b = 0; b < 11; b++) {
      var px = 40 + r() * 160, py = 40 + r() * 40 - (pass ? 8 : 0), rad = 22 + r() * 26, col = pass ? top : base;
      var g = x.createRadialGradient(px, py - rad * 0.3, rad * 0.1, px, py, rad);
      g.addColorStop(0, 'rgba(' + col + ',' + (pass ? 0.75 : 0.85) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    }
    cache[key] = c; return c;
  }
  function drawWeather(ctx, S, exp, wx0, wx1, wy0, wy1, now) {
    WX.live = false;
    if (!weatherOn) return;
    var fronts = frontsOf(S), dn = S.turn % 8, secs = now / 1000;
    fronts.forEach(function (f) {
      if (f.kind === 'fog' && dn !== 7 && dn !== 0) return;          // morning fog
      var c = worldOf(f.x, f.y), drift = (secs * 3 + f.ph) % 120 - 60;  // a slow drift while you watch
      var cx = c[0] + drift * f.wind[0] * 0.8, cy = c[1] + drift * f.wind[1] * 0.4;
      var W0 = f.rx * 40, H0 = f.ry * 22;
      if (cx + W0 < wx0 || cx - W0 > wx1 || cy + H0 < wy0 || cy - H0 - 60 > wy1) return;
      if (exp && !exp[Engine.idx(f.x, f.y)]) return;
      WX.live = true;
      var r = lcg(Math.floor(f.ph * 1000) + 1), b, i;
      if (f.kind === 'sand') {
        ctx.globalAlpha = 0.22; ctx.fillStyle = '#c99a58';
        for (b = 0; b < 8; b++) { ctx.beginPath(); ctx.ellipse(cx + (r() - 0.5) * W0, cy - 10 + (r() - 0.5) * H0 * 0.6, W0 * (0.25 + r() * 0.2), H0 * 0.25, 0, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 0.4; ctx.strokeStyle = '#e3c189'; ctx.lineWidth = 1;
        for (i = 0; i < 40; i++) { var sx = cx + ((r() * W0 + secs * 60) % W0) - W0 / 2, sy = cy - 20 + (r() - 0.5) * H0 * 0.8; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 7, sy + 1); ctx.stroke(); }
        ctx.globalAlpha = 1; return;
      }
      if (f.kind === 'fog') {
        ctx.fillStyle = '#e8edf0';
        for (b = 0; b < 9; b++) { ctx.globalAlpha = 0.1 + r() * 0.08; ctx.beginPath(); ctx.ellipse(cx + (r() - 0.5) * W0 * 1.2 + Math.sin(secs * 0.3 + b) * 8, cy + (r() - 0.5) * H0 * 0.8, W0 * (0.3 + r() * 0.25), H0 * 0.22, 0, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1; return;
      }
      var heavy = f.kind === 'storm', snow = f.kind === 'snow';
      // the shadow on the ground, then the cloud above
      ctx.globalAlpha = heavy ? 0.16 : 0.1; ctx.fillStyle = '#0c1218';
      ctx.beginPath(); ctx.ellipse(cx + 20, cy + 12, W0 * 0.55, H0 * 0.45, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = heavy ? 0.9 : 0.72;
      ctx.drawImage(cloudSprite(f.kind, Math.floor(f.ph) % 3), cx - W0 * 0.75, cy - 46 - H0 * 0.55, W0 * 1.5, H0 * 1.1);
      // falling rain or snow: each drop has a fixed place and falls on a loop, so it moves smoothly frame to frame
      var nDrop = heavy ? 110 : snow ? 80 : 60, fallH = H0 * 0.9 + 46;
      ctx.globalAlpha = heavy ? 0.5 : snow ? 0.75 : 0.36; ctx.strokeStyle = '#c4d8ea'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 0.9;
      for (i = 0; i < nDrop; i++) {
        var dx = (r() - 0.5) * W0 * 0.9, spd = snow ? 14 + r() * 10 : 110 + r() * 60, off = r() * fallH;
        var dy = ((off + secs * spd) % fallH) - 46, wob = snow ? Math.sin(secs * 1.5 + i) * 4 : 0;
        var px = cx + dx + wob - (snow ? 0 : dy * 0.18), py = cy - 30 + dy * 0.8;
        if (snow) { ctx.beginPath(); ctx.arc(px, py, 1.1 + (i % 3) * 0.35, 0, 7); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 2.4, py + 9); ctx.stroke(); }
      }
      // lightning in sea storms: a brief flash now and then
      if (heavy && !calmFx) {
        var cyc = (secs + f.ph) % 7;
        if (cyc < 0.16) {
          ctx.globalAlpha = 0.85 - cyc * 4; ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = 2;
          var lx = cx + (Math.floor(f.ph + secs / 7) % 5 - 2) * W0 * 0.12, ly = cy - 40; ctx.beginPath(); ctx.moveTo(lx, ly);
          for (var z2 = 1; z2 <= 4; z2++) ctx.lineTo(lx + ((z2 * 37 + Math.floor(secs / 7)) % 13 - 6), ly + z2 * 14);
          ctx.stroke();
          ctx.globalAlpha = 0.12 - cyc * 0.5; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(cx, cy - 20, W0 * 0.6, H0 * 0.6, 0, 0, 7); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    });
  }

  /* ---------- wildlife (pictures only) ----------
     Birds wheel over forests, whales surface in the open ocean, herds graze the open plains and tundra. Each tile has
     its own fixed chance of holding them; they thin out near cities, inside borders and as the world industrialises. */
  var wildOn = true;
  function wildHash(i) { var h = (i * 2654435761) >>> 0; h ^= h >>> 13; h = (h * 1274126177) >>> 0; return (h >>> 0) / 4294967296; }
  function drawWildlife(ctx, S, list, vis, now, z) {
    if (!wildOn || z < 0.55) return;
    var era = 0, n0 = 0; S.civs.forEach(function (c) { if (c.alive && Engine.isNation(c)) { era += Engine.eraOf(c); n0++; } }); era = n0 ? era / n0 : 0;
    var tame = Math.max(0.15, 1 - era * 0.14), secs = now / 1000, drawn = 0;
    for (var k = 0; k < list.length && drawn < 70; k++) {
      var i = list[k]; if (vis && !vis[i]) continue;
      var t = S.tiles[i], h = wildHash(i), x = LX[k], y = LY[k], kind = null, ch = 0;
      if (t.t === 'forest' || t.t === 'jungle') { kind = 'birds'; ch = 0.07; }
      else if (T[t.t].water && t.deep) { kind = 'whale'; ch = 0.025; }
      else if (t.t === 'plains' || t.t === 'grass' || t.t === 'tundra' || t.t === 'desert') { kind = t.t === 'desert' ? 'camels' : 'herd'; ch = t.t === 'desert' ? 0.02 : 0.05; }
      if (!kind) continue;
      ch *= tame; if (t.own >= 0) ch *= kind === 'birds' ? 0.6 : 0.25; if (t.farm || t.mine || t.road) ch *= 0.2;
      if (h > ch) continue;
      if (kind !== 'whale' && kind !== 'birds' && S.cities.some(function (c) { return Math.abs(c.x - x) <= 2 && Math.abs(c.y - y) <= 2; })) continue;
      var p = worldOf(x, y), r = lcg(i + 7);
      drawn++;
      if (kind === 'birds') {
        ctx.strokeStyle = 'rgba(30,30,36,.75)'; ctx.lineWidth = 1;
        for (var b = 0; b < 4; b++) {
          var a = secs * (0.5 + r() * 0.3) + b * 1.6 + h * 40, rx = 14 + r() * 8, bx = p[0] + Math.cos(a) * rx, by = p[1] - 26 + Math.sin(a) * rx * 0.4, fl = Math.sin(secs * 9 + b) * 1.5;
          ctx.beginPath(); ctx.moveTo(bx - 3, by - 1 - fl); ctx.lineTo(bx, by); ctx.lineTo(bx + 3, by - 1 - fl); ctx.stroke();
        }
      } else if (kind === 'whale') {
        var cyc = (secs + h * 50) % 9;
        if (cyc < 3) {
          ctx.fillStyle = 'rgba(30,40,56,.85)'; ctx.beginPath(); ctx.ellipse(p[0] + 4, p[1] + 2, 9, 2.6, 0, Math.PI, 0); ctx.fill();
          if (cyc < 1.2) { ctx.strokeStyle = 'rgba(235,245,255,' + (0.9 - cyc * 0.6) + ')'; ctx.lineWidth = 1.2; for (var sp = -1; sp <= 1; sp++) { ctx.beginPath(); ctx.moveTo(p[0], p[1] - 1); ctx.quadraticCurveTo(p[0] + sp * 3, p[1] - 8 - cyc * 6, p[0] + sp * 6, p[1] - 6 - cyc * 4); ctx.stroke(); } }
        } else if (cyc < 4) { ctx.fillStyle = 'rgba(30,40,56,.8)'; ctx.beginPath(); ctx.moveTo(p[0] + 10, p[1] + 1); ctx.lineTo(p[0] + 15, p[1] - 4); ctx.lineTo(p[0] + 13, p[1] + 1); ctx.fill(); }   // the tail as it dives
      } else {
        var col = kind === 'camels' ? '#a8885a' : t.t === 'tundra' ? '#8a8478' : '#6a4a2e', nh = kind === 'camels' ? 2 : 3 + Math.floor(r() * 3);
        for (var q = 0; q < nh; q++) {
          var dx = (r() - 0.5) * 30 + Math.sin(secs * 0.15 + q + h * 9) * 3, dy = (r() - 0.5) * 10, hx = p[0] + dx, hy = p[1] + dy;
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(hx, hy, 2.6, 1.5, 0, 0, 7); ctx.fill();
          ctx.fillRect(hx + 1.8, hy - 2, 1.2, 1.6);                                          // the head, down to graze
          ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(hx - 1.6, hy + 1.2, 1, 1.6); ctx.fillRect(hx + 1, hy + 1.2, 1, 1.6);
          if (kind === 'camels') { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(hx - 0.4, hy - 1.4, 1.2, Math.PI, 0); ctx.fill(); }
        }
      }
    }
    if (drawn) WX.live = true;
  }

  /* ---------- trade traffic ----------
     Every trade route you can see is a faint track on the map, with caravans on land and merchant ships at sea
     going back and forth along it. */
  function strHash(str) { var h = 2166136261; str = String(str); for (var q = 0; q < str.length; q++) { h ^= str.charCodeAt(q); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function drawTraffic(ctx, S, exp, vis, now, z, wx0, wx1, wy0, wy1) {
    if (!wildOn || z < 0.55 || !Engine.routePairs) return;
    var secs = now / 1000, any = false;
    Engine.routePairs().forEach(function (r) {
      var path = r.path; if (!path || path.length < 2) return;
      if (exp && (!exp[Engine.idx(r.a.x, r.a.y)] || !exp[Engine.idx(r.b.x, r.b.y)])) return;
      var pts = path.map(function (i) { return worldOf(Engine.xOf(i), Engine.yOf(i)); });
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      pts.forEach(function (q) { if (q[0] < minx) minx = q[0]; if (q[0] > maxx) maxx = q[0]; if (q[1] < miny) miny = q[1]; if (q[1] > maxy) maxy = q[1]; });
      if (maxx < wx0 - 40 || minx > wx1 + 40 || maxy < wy0 - 40 || miny > wy1 + 40) return;
      ctx.strokeStyle = 'rgba(255,226,150,.22)'; ctx.lineWidth = 1.6; ctx.setLineDash([3, 5]);
      ctx.beginPath(); pts.forEach(function (q, n) { if (n) ctx.lineTo(q[0], q[1] + 3); else ctx.moveTo(q[0], q[1] + 3); }); ctx.stroke(); ctx.setLineDash([]);
      var n0 = path.length > 9 ? 2 : 1, h0 = strHash(r.key);
      for (var m = 0; m < n0; m++) {
        var ph = (secs / (path.length * 1.8) + h0 + m / n0) % 1, f = ph < 0.5 ? ph * 2 : 2 - ph * 2, back = ph >= 0.5;
        var fi = f * (path.length - 1), j = Math.min(path.length - 2, Math.floor(fi)), u0 = fi - j;
        if (vis && !vis[path[j]] && !vis[path[j + 1]]) continue;
        var A = pts[j], B0 = pts[j + 1], x = A[0] + (B0[0] - A[0]) * u0, y = A[1] + (B0[1] - A[1]) * u0 + 3, dir = (B0[0] - A[0]) * (back ? -1 : 1) >= 0 ? 1 : -1;
        var tt = S.tiles[path[u0 < 0.5 ? j : j + 1]];
        any = true;
        if (T[tt.t].water) {        // a little merchant ship
          var bob = Math.sin(secs * 2.4 + h0 * 20) * 0.6;
          ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.moveTo(x - 6 * dir, y - 1 + bob); ctx.lineTo(x + 7 * dir, y - 1 + bob); ctx.lineTo(x + 4 * dir, y + 2 + bob); ctx.lineTo(x - 5 * dir, y + 2 + bob); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f2ead8'; ctx.beginPath(); ctx.moveTo(x, y - 9 + bob); ctx.lineTo(x + 5 * dir, y - 2 + bob); ctx.lineTo(x, y - 2 + bob); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x, y - 10 + bob); ctx.lineTo(x, y - 1 + bob); ctx.stroke();
        } else {                    // a caravan: a wagon and its beasts
          var step = Math.sin(secs * 8 + h0 * 30) * 0.5;
          ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 9, 2, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#e8dcc0'; ctx.fillRect(x - 4 - 2 * dir, y - 5, 6, 4); ctx.fillStyle = '#6a4a2e'; ctx.fillRect(x - 4 - 2 * dir, y - 1.5, 6, 1.4);
          ctx.fillStyle = '#7a5a3a'; ctx.beginPath(); ctx.ellipse(x + 5 * dir, y - 2 + step, 2.6, 1.5, 0, 0, 7); ctx.fill(); ctx.fillRect(x + 7 * dir - 0.6, y - 4.4 + step, 1.2, 2);
        }
      }
    });
    if (any) WX.live = true;
  }

  /* ---------- suburbs ----------
     As a city grows, houses spread onto the land around it: a few tiles at size 6, a full ring by size 20, and a
     second ring beyond that. The houses change with the era: thatch, then tiled roofs, then brick and concrete. */
  var subCache = { key: null, map: null };
  function suburbMap(S) {
    var key = S.turn + ':' + S.cities.length + ':' + S.cities.reduce(function (a, c) { return a + c.size; }, 0);
    if (subCache.key === key) return subCache.map;
    var map = {}, E = Engine;
    S.cities.forEach(function (c) {
      if (c.size < 6) return;
      var era = E.eraOf(S.civs[c.civ]), ring = function (d, want, houses) {
        var cand = [];
        for (var dy = -d; dy <= d; dy++) for (var dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
          var x = c.x + dx, y = c.y + dy; if (!E.inb(x, y)) continue;
          var t = E.tile(x, y), i = E.idx(x, y);
          if (t.own !== c.id || T[t.t].water || t.pole || t.dk || t.nw || t.canal || /^(mountains|forest|jungle|swamp|glacier)$/.test(t.t) || E.cityAt(x, y) || map[i]) continue;
          cand.push(i);
        }
        cand.sort(function (a, b) { return wildHash(a + c.id) - wildHash(b + c.id); });
        cand.slice(0, want).forEach(function (i) { map[i] = { n: houses, era: era, c: c.id }; });
      };
      ring(1, Math.min(8, Math.floor((c.size - 4) / 2)), Math.min(6, 2 + Math.floor(c.size / 5)));
      if (c.size >= 18) ring(2, Math.min(14, Math.floor((c.size - 16) / 1.5)), 2 + Math.floor((c.size - 18) / 8));
    });
    subCache = { key: key, map: map };
    return map;
  }
  function drawSuburb(ctx, sb, p, seen, i) {
    var r = lcg(i * 13 + 5), era = sb.era;
    var wall = era < 2 ? '#9a7a52' : era < 4 ? '#d2bc94' : era < 6 ? '#a8584a' : '#b8b6b0',
        roof = era < 2 ? '#c2a05a' : era < 4 ? '#a8452e' : era < 6 ? '#4a4a52' : '#6a7686';
    if (!seen) { wall = '#6a6a6a'; roof = '#555'; }
    var hs = [];
    for (var q = 0; q < sb.n; q++) hs.push([p[0] + (r() - 0.5) * 34, p[1] + (r() - 0.5) * 12]);
    hs.sort(function (a, b) { return a[1] - b[1]; });
    hs.forEach(function (h, q) {
      var tall = era >= 6 && q % 3 === 0 ? 7 : 0, w = 6, hh = 4 + tall;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(h[0] - w / 2 + 1, h[1] + 0.5, w, 1.6);
      ctx.fillStyle = wall; ctx.fillRect(h[0] - w / 2, h[1] - hh, w, hh);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(h[0], h[1] - hh, w / 2, hh);
      ctx.fillStyle = roof;
      if (tall) ctx.fillRect(h[0] - w / 2 - 0.5, h[1] - hh - 1.2, w + 1, 1.4);
      else { ctx.beginPath(); ctx.moveTo(h[0] - w / 2 - 1, h[1] - hh); ctx.lineTo(h[0], h[1] - hh - 3.2); ctx.lineTo(h[0] + w / 2 + 1, h[1] - hh); ctx.closePath(); ctx.fill(); }
    });
  }

  /* ---------- spring floods: a sheet of water over the river fields ---------- */
  function drawFloods(ctx, S, list, exp, now) {
    var secs = now / 1000, any = false;
    for (var k = 0; k < list.length; k++) {
      var i = list[k], t = S.tiles[i]; if (!t.flood || t.flood <= S.turn || (exp && !exp[i])) continue;
      var p = worldOf(LX[k], LY[k]); any = true;
      ctx.fillStyle = 'rgba(96,150,180,.32)'; dia(ctx, p[0], p[1], 56, 26); ctx.fill();
      ctx.strokeStyle = 'rgba(230,245,255,.35)'; ctx.lineWidth = 0.8;
      var sh = Math.sin(secs * 1.5 + i) * 3;
      ctx.beginPath(); ctx.moveTo(p[0] - 12 + sh, p[1] - 2); ctx.lineTo(p[0] - 2 + sh, p[1] - 2); ctx.moveTo(p[0] + 2 - sh, p[1] + 4); ctx.lineTo(p[0] + 12 - sh, p[1] + 4); ctx.stroke();
    }
    if (any) WX.live = true;
  }

  /* calmer effects (an accessibility setting): no lightning flashes or fireworks */
  var calmFx = false;
  function setCalm(on) { calmFx = !!on; }
  /* the pirates' black flag: a pole, a flag and a little white skull */
  function jollyRoger(ctx, x, y, k) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.stroke();
    var fl = Math.sin(performance.now() / 300 + x) * 0.8;
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 1 + fl); ctx.lineTo(11 + fl * 0.5, 8); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2f2ea'; ctx.beginPath(); ctx.arc(5.8, 3.6, 1.7, 0, 7); ctx.fill(); ctx.fillRect(5, 5, 1.6, 1.2);
    ctx.strokeStyle = '#f2f2ea'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(3, 5); ctx.lineTo(8.6, 7); ctx.moveTo(8.6, 5); ctx.lineTo(3, 7); ctx.stroke();
    ctx.restore();
  }

  /* ---------- celebrations ----------
     During a golden age (or just after a nation's historic moment) its cities fly banners and fill with crowds;
     at night strings of lanterns glow over the streets and fireworks go up now and then. */
  function drawCelebrations(ctx, S, exp, vis, now, z, wx0, wx1, wy0, wy1) {
    if (z < 0.5) return;
    var secs = now / 1000, dn = S.turn % 8, night = dayNight && (dn === 5 || dn === 6), any = false;
    S.cities.forEach(function (c) {
      var cv = S.civs[c.civ]; if (!cv || !(cv.golden > 0 || (cv.hist0 != null && S.turn - cv.hist0 < 3))) return;
      var i = Engine.idx(c.x, c.y); if (exp && !exp[i]) return;
      var p = worldOf(c.x, c.y); if (p[0] < wx0 - 60 || p[0] > wx1 + 60 || p[1] < wy0 - 90 || p[1] > wy1 + 40) return;
      any = true;
      var r = lcg(c.id * 31 + 3), col = cv.color || '#ffd34d';
      // banners on poles, fluttering
      [[-30, -6], [28, -4], [-14, 10], [16, 12]].forEach(function (o, k) {
        var bx = p[0] + o[0], by = p[1] + o[1], fl = Math.sin(secs * 4 + k * 1.7) * 2;
        ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 18); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(bx, by - 18); ctx.lineTo(bx + 9, by - 16 + fl * 0.4); ctx.lineTo(bx + 8 + fl * 0.3, by - 11.5 + fl * 0.5); ctx.lineTo(bx, by - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,140,.85)'; ctx.fillRect(bx + 1, by - 17, 2, 4.5);
      });
      // the crowd
      for (var q = 0; q < 10; q++) {
        var cx = p[0] + (r() - 0.5) * 50, cy = p[1] + 8 + r() * 8 + Math.sin(secs * 3 + q) * 0.6;
        ctx.fillStyle = ['#c84a3a', '#3a6ac8', '#e8c050', '#4aa860', '#f0f0e8'][q % 5]; ctx.fillRect(cx - 0.8, cy - 3, 1.6, 2.6);
        ctx.fillStyle = '#e0b896'; ctx.fillRect(cx - 0.7, cy - 4.4, 1.4, 1.4);
      }
      if (night) {
        ctx.globalCompositeOperation = 'lighter';
        for (var s = 0; s < 2; s++) {        // two strings of lanterns across the streets
          var x0 = p[0] - 26, x1 = p[0] + 26, y0 = p[1] - 2 + s * 10;
          for (var l = 0; l <= 9; l++) {
            var f = l / 9, lx = x0 + (x1 - x0) * f, ly = y0 + Math.sin(f * Math.PI) * 5, tw = 0.6 + 0.4 * Math.sin(secs * 3 + l + s * 2);
            var g = ctx.createRadialGradient(lx, ly, 0.3, lx, ly, 4); g.addColorStop(0, 'rgba(255,' + (180 + l * 6) + ',110,' + (0.8 * tw).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,160,80,0)');
            ctx.fillStyle = g; ctx.fillRect(lx - 4, ly - 4, 8, 8);
          }
        }
        // a firework every few seconds
        var ph = (secs + c.id * 1.37) % 4.2;
        if (ph < 1.6 && !calmFx) {
          var fx = p[0] + ((c.id * 37) % 30 - 15), fy = p[1] - 60 - ((c.id * 11) % 14), rad = 4 + ph * 12, al = Math.max(0, 1 - ph / 1.6);
          var hue = ['255,120,90', '255,220,120', '140,200,255', '200,140,255'][(Math.floor((secs + c.id) / 4.2)) % 4];
          for (var sp = 0; sp < 14; sp++) { var an = sp / 14 * Math.PI * 2; ctx.fillStyle = 'rgba(' + hue + ',' + al.toFixed(2) + ')'; ctx.fillRect(fx + Math.cos(an) * rad, fy + Math.sin(an) * rad + ph * ph * 3, 1.8, 1.8); }
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    });
    if (any) WX.live = true;
  }

  /* ---------- the map editor: numbered start positions ---------- */
  function drawEditorMarks(ctx, S) {
    if (!S.edit || !S.edStarts) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // placed cities (for a start) and city-states: a little walled town with a label
    function town(x, y, col, label) {
      var q = worldOf(x, y);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(q[0], q[1] + 4, 22, 8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#d8c8a0'; ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2;
      [[-12, -10, 9, 12], [-2, -16, 10, 18], [9, -9, 9, 11]].forEach(function (b0) { ctx.fillRect(q[0] + b0[0], q[1] + b0[1], b0[2], b0[3]); ctx.strokeRect(q[0] + b0[0], q[1] + b0[1], b0[2], b0[3]); });
      ctx.fillStyle = col; ctx.fillRect(q[0] - 1, q[1] - 26, 9, 6); ctx.strokeStyle = '#3a2a1a'; ctx.beginPath(); ctx.moveTo(q[0] - 1, q[1] - 26); ctx.lineTo(q[0] - 1, q[1] - 16); ctx.stroke();
      ctx.font = '700 11px sans-serif'; var w = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(20,16,10,.8)'; ctx.fillRect(q[0] - w / 2, q[1] + 6, w, 15); ctx.fillStyle = '#f2e6c8'; ctx.fillText(label, q[0], q[1] + 14);
    }
    (S.edCities || []).forEach(function (c) { town(c.x, c.y, '#ffd34d', 'City \u00b7 start ' + (c.slot + 1) + ' \u00b7 size ' + c.size); });
    (S.edCS || []).forEach(function (p) { town(p[0], p[1], '#b0b8c8', 'City-state'); });
    S.edStarts.forEach(function (p, i) {
      var q = worldOf(p[0], p[1]);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(q[0], q[1] + 4, 14, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q[0], q[1] - 12, 11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a1d08'; ctx.font = '800 12px sans-serif'; ctx.fillText(String(i + 1), q[0], q[1] - 11.5);
    });
    ctx.restore();
  }

  /* ---------- famous battles: crossed swords and a name where they were fought ---------- */
  function drawBattleNames(ctx, S, exp, z, wx0, wx1, wy0, wy1) {
    if (!S.famous || !S.famous.length || z < 0.85) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.famous.forEach(function (f) {
      if (exp && !exp[Engine.idx(f.x, f.y)]) return;
      var p = worldOf(f.x, f.y); if (p[0] < wx0 - 80 || p[0] > wx1 + 80 || p[1] < wy0 - 40 || p[1] > wy1 + 40) return;
      var y0 = p[1] + (Engine.cityAt(f.x, f.y) ? 38 : 13);      // below a city's name and what it is building
      ctx.strokeStyle = 'rgba(60,20,10,.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p[0] - 5, y0 - 13); ctx.lineTo(p[0] + 5, y0 - 3); ctx.moveTo(p[0] + 5, y0 - 13); ctx.lineTo(p[0] - 5, y0 - 3); ctx.stroke();
      ctx.strokeStyle = '#e8d8b0'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.font = 'italic 700 10px Georgia, serif';
      var lab = f.name + ', ' + Engine.yearOf(f.t0), w = ctx.measureText(lab).width + 10;
      ctx.fillStyle = 'rgba(40,18,10,.62)'; ctx.fillRect(p[0] - w / 2, y0 + 1, w, 13);
      ctx.fillStyle = '#f2dcb0'; ctx.fillText(lab, p[0], y0 + 8);
    });
    ctx.restore();
  }

  /* ---------- region names on the map ---------- */
  var REG_COL = { continent: '#f3ead8', mountains: '#efe4cc', desert: '#f6dca6', forest: '#d2ebc2', jungle: '#c8eab8', lake: '#d4ecff', sea: '#cfe4ff', ocean: '#bcd8ff' };
  function drawRegionNames(ctx, S, exp, z, wx0, wx1, wy0, wy1) {
    if (!wildOn || !S.regions || z > 1.15) return;
    var px = 1 / z;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.regions.forEach(function (rg) {
      if (exp && !exp[rg.i]) return;
      if (z > 0.75 && rg.z < 60) return;                    // small places only when zoomed out a little
      var x = Engine.xOf(rg.i), y = Engine.yOf(rg.i), p = worldOf(x, y);
      if (p[0] < wx0 - 200 || p[0] > wx1 + 200 || p[1] < wy0 - 40 || p[1] > wy1 + 40) return;
      if (rg.k === 'continent' && z > 0.6) return;          // a continent's name only from far out
      if (z <= 0.6 && S.regions.some(function (q) { return q.k === 'continent'; }) && rg.k !== 'continent' && rg.k !== 'sea' && rg.k !== 'ocean') return;   // from far out: continents and seas, like an atlas
      var big = rg.k === 'ocean' || rg.k === 'continent' || rg.z >= 200, fs = (big ? 15 : 12.5) * px, water = rg.k === 'lake' || rg.k === 'sea' || rg.k === 'ocean';
      if (rg.k === 'continent') fs = 22 * px;
      ctx.font = (water ? 'italic ' : '') + (big ? '600 ' : '500 ') + fs + 'px Georgia, "Times New Roman", serif';
      var txt = water || rg.k === 'mountains' || rg.k === 'continent' ? rg.n.toUpperCase().split('').join('\u2009') : rg.n;
      ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(10,14,20,.55)'; ctx.strokeText(txt, p[0], p[1]);
      ctx.fillStyle = REG_COL[rg.k] || '#eee'; ctx.globalAlpha = rg.k === 'continent' ? 0.45 : 0.85; ctx.fillText(txt, p[0], p[1]); ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  /* ---------- the names of realms, written large across each nation's land ---------- */
  var realmOn = true, realmCache = null;
  function drawEmpireNames(ctx, S, exp, z, wx0, wx1, wy0, wy1) {
    if (!realmOn || z > 0.95 || !Engine.realmName) return;
    if (!realmCache || realmCache.t !== S.turn || realmCache.n !== S.cities.length) {
      var list = [], cOf = {};
      S.cities.forEach(function (c) { cOf[c.id] = c.civ; });
      S.civs.forEach(function (cv) {
        if (!cv.alive || !Engine.isNation(cv)) return;
        var cap = S.cities.filter(function (c) { return c.civ === cv.id && c.b.palace; })[0] || S.cities.filter(function (c) { return c.civ === cv.id; })[0];
        if (!cap) return;
        var p0 = worldOf(cap.x, cap.y), sx = 0, sy = 0, n = 0, ids = [];
        for (var i = 0; i < S.tiles.length; i++) {
          var ow = S.tiles[i].own; if (ow == null || ow < 0 || cOf[ow] !== cv.id) continue;
          var x = Engine.xOf(i), y = Engine.yOf(i); if (Engine.dist(x, y, cap.x, cap.y) > 14) continue;
          var p = worldOf(x, y); if (Math.abs(p[0] - p0[0]) > 1400 || Math.abs(p[1] - p0[1]) > 900) continue;
          sx += p[0]; sy += p[1]; n++; ids.push(i);
        }
        if (n >= 12) list.push({ civ: cv.id, x: sx / n, y: sy / n, n: n, ids: ids, name: Engine.realmName(cv.id), col: cv.color });
      });
      realmCache = { t: S.turn, n: S.cities.length, list: list };
    }
    var px = 1 / z;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    realmCache.list.forEach(function (r) {
      if (r.x < wx0 - 400 || r.x > wx1 + 400 || r.y < wy0 - 100 || r.y > wy1 + 100) return;
      if (exp) { var seen = 0; for (var k = 0; k < r.ids.length; k++) if (exp[r.ids[k]]) seen++; if (seen < r.ids.length * 0.4) return; }
      var fs = Math.min(30, 13 + Math.sqrt(r.n) * 1.3) * px;
      ctx.font = '600 ' + fs + 'px Georgia, "Times New Roman", serif';
      var txt = r.name.toUpperCase().split('').join('\u2009');
      ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(10,14,20,.45)'; ctx.globalAlpha = 0.7; ctx.strokeText(txt, r.x, r.y);
      ctx.fillStyle = r.col; ctx.globalAlpha = 0.62; ctx.fillText(txt, r.x, r.y); ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  /* ---------- smoke and scars ---------- */
  function drawScars(ctx, S, exp, vis, now, wx0, wx1, wy0, wy1) {
    if (!wildOn || !S.scars || !S.scars.length) return;
    var secs = now / 1000, any = false;
    S.scars.forEach(function (q, qi) {
      if (q.until <= S.turn) return;
      var i = Engine.idx(q.x, q.y); if (exp && !exp[i]) return;
      var p = worldOf(q.x, q.y); if (p[0] < wx0 - 60 || p[0] > wx1 + 60 || p[1] < wy0 - 120 || p[1] > wy1 + 60) return;
      var left = (q.until - S.turn) / Math.max(1, q.until - q.t), r = lcg(qi * 97 + q.t + 1); any = true;
      if (q.k === 'battle') {
        ctx.globalAlpha = 0.45 * left; ctx.fillStyle = '#2a2016';
        for (var b = 0; b < 6; b++) { ctx.beginPath(); ctx.ellipse(p[0] + (r() - 0.5) * 34, p[1] + (r() - 0.5) * 12, 4 + r() * 5, 2 + r() * 2, 0, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1; return;
      }
      if (q.k === 'ruin') {
        ctx.fillStyle = 'rgba(60,52,44,.8)';
        for (var w = 0; w < 7; w++) { var rx = p[0] - 18 + r() * 36, ry = p[1] - 4 + r() * 10; ctx.fillRect(rx, ry - 6 - r() * 6, 3 + r() * 5, 6 + r() * 6); }
      }
      // rising smoke: puffs that drift up and away, fewer as the fire dies
      var n = Math.ceil((q.k === 'ruin' ? 6 : 9) * left) + 2;
      for (var s = 0; s < n; s++) {
        var ph = (secs * 0.35 + s / n) % 1, sx = p[0] - 10 + (s % 3) * 10 + ph * 14 + Math.sin(secs + s) * 2, sy = p[1] - 10 - ph * 70;
        ctx.globalAlpha = (1 - ph) * 0.55 * Math.max(0.35, left); ctx.fillStyle = q.k === 'burn' && ph < 0.15 ? '#d0602a' : '#4a4644';
        ctx.beginPath(); ctx.arc(sx, sy, 4 + ph * 11, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    if (any) WX.live = true;
  }
  /* ---------- the old-map backdrop, the edge of the known world, water and borders ---------- */
  var PARCH = '#2f281d', waterAnim = true, dayNight = true;
  function parchment() {
    if (cache.parch) return cache.parch;
    var c = document.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'), r = prng(77);
    x.fillStyle = PARCH; x.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 26; i++) {      // stains and worn patches
      var cx = r() * 512, cy = r() * 512, rad = 40 + r() * 120, g = x.createRadialGradient(cx, cy, 2, cx, cy, rad);
      g.addColorStop(0, r() < 0.5 ? 'rgba(78,64,42,.38)' : 'rgba(20,16,11,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      for (var ox = -512; ox <= 512; ox += 512) for (var oy = -512; oy <= 512; oy += 512) { x.save(); x.translate(ox, oy); x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); x.restore(); }
    }
    for (i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(110,92,62,.16)' : 'rgba(0,0,0,.16)'; x.fillRect(r() * 512, r() * 512, 1 + r() * 1.5, 1); }
    x.strokeStyle = 'rgba(170,140,95,.13)'; x.lineWidth = 1;          // the faint grid of an old chart
    for (i = 0; i <= 512; i += 128) { x.beginPath(); x.moveTo(i + 0.5, 0); x.lineTo(i + 0.5, 512); x.stroke(); x.beginPath(); x.moveTo(0, i + 0.5); x.lineTo(512, i + 0.5); x.stroke(); }
    cache.parch = c; return c;
  }
  function fogPuff() {
    if (cache.fogPuff) return cache.fogPuff;
    var c = document.createElement('canvas'); c.width = 200; c.height = 100; var x = c.getContext('2d');
    x.translate(100, 50); x.scale(1, 0.5);
    var g = x.createRadialGradient(0, 0, 8, 0, 0, 100);
    g.addColorStop(0, 'rgba(47,40,29,.97)'); g.addColorStop(0.42, 'rgba(47,40,29,.9)'); g.addColorStop(0.75, 'rgba(47,40,29,.42)'); g.addColorStop(1, 'rgba(47,40,29,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 100, 0, 7); x.fill();
    cache.fogPuff = c; return c;
  }
  /* how far each sea tile is from land (1, 2, 3+), for shallows that fade into the deep */
  function shoreDist(S) {
    if (cache.shore && cache.shore.S === S && cache.shore.t === S.turn) return cache.shore.d;
    var N = S.tiles.length, d = new Uint8Array(N), q = [], k;
    for (k = 0; k < N; k++) if (!T[S.tiles[k].t].water) { d[k] = 0; } else d[k] = 9;
    for (k = 0; k < N; k++) if (d[k] === 9) { var x = Engine.xOf(k), y = Engine.yOf(k); for (var n = 0; n < 8; n++) { var X = x + Engine.DIR8[n][0], Y = y + Engine.DIR8[n][1]; if (Engine.inb(X, Y) && !T[S.tiles[Engine.idx(X, Y)].t].water) { d[k] = 1; q.push(k); break; } } }
    for (var h = 0; h < q.length; h++) { var i = q[h]; if (d[i] >= 3) continue; var x2 = Engine.xOf(i), y2 = Engine.yOf(i); for (n = 0; n < 8; n++) { var X2 = x2 + Engine.DIR8[n][0], Y2 = y2 + Engine.DIR8[n][1]; if (!Engine.inb(X2, Y2)) continue; var j = Engine.idx(X2, Y2); if (d[j] === 9) { d[j] = d[i] + 1; q.push(j); } } }
    cache.shore = { S: S, t: S.turn, d: d }; return d;
  }
  /* a soft band of colour just inside a border edge */
  function borderGlow(col, q) {
    var key = 'bg' + col + q; if (cache[key]) return cache[key];
    var o = mk(64, 32), c = o[0], x = o[1], e = EDGE[q], k = 0.55;
    var ax = 32 + e[0], ay = 16 + e[1], bx = 32 + e[2], by = 16 + e[3];
    poly(x, [ax, ay, bx, by, 32 + e[2] * k, 16 + e[3] * k, 32 + e[0] * k, 16 + e[1] * k]);
    var mx = (ax + bx) / 2, my = (ay + by) / 2, g = x.createLinearGradient(mx, my, mx + (32 - mx) * 0.5, my + (16 - my) * 0.5);
    g.addColorStop(0, hexA(col, 0.55)); g.addColorStop(1, hexA(col, 0));
    x.fillStyle = g; x.fill();
    cache[key] = c; return c;
  }
  function blendEdge(terr, q) {
    var key = 'be' + terr + q; if (cache[key]) return cache[key];
    var o = mk(64, 32), c = o[0], x = o[1], e = EDGE[q], k = 0.5, col = GROUND[terr] || '#888888';
    var ax = 32 + e[0], ay = 16 + e[1], bx = 32 + e[2], by = 16 + e[3];
    poly(x, [ax, ay, bx, by, 32 + e[2] * k, 16 + e[3] * k, 32 + e[0] * k, 16 + e[1] * k]);
    var mx = (ax + bx) / 2, my = (ay + by) / 2, g = x.createLinearGradient(mx, my, mx + (32 - mx) * 0.5, my + (16 - my) * 0.5);
    g.addColorStop(0, hexA(col, 0.62)); g.addColorStop(1, hexA(col, 0));
    x.fillStyle = g; x.fill();
    var r = prng(hash(key)); x.save(); x.clip();       // a few speckles of the neighbour's ground
    for (var i = 0; i < 14; i++) { x.fillStyle = hexA(shade(col, (r() - 0.5) * 0.3), 0.7); var t0 = r(), d0 = r() * 0.35; x.fillRect(ax + (bx - ax) * t0 + (32 - ax - (bx - ax) * t0) * d0, ay + (by - ay) * t0 + (16 - ay - (by - ay) * t0) * d0, 1.6, 1); }
    x.restore();
    cache[key] = c; return c;
  }
  function hexA(col, a) {
    var h = col.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
  }
  /* shallows, surf on the shore and slow glints of light on the open sea */
  function drawWater(ctx, S, list, vis, fc, z, now) {
    var sd = shoreDist(S), NB4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], shoreB = {}, surfB = {};
    for (var k = 0; k < list.length; k++) {
      var i = list[k], t = S.tiles[i]; if (!T[t.t].water) continue;
      var d = sd[i]; if (d > 2) continue;
      var p = worldOf(LX[k], LY[k]), ak = (d === 1 ? 0.26 : 0.12) * (fc ? 0.6 : 1) * (vis && !vis[i] ? 0.6 : 1);
      (shoreB[ak] = shoreB[ak] || []).push(p[0], p[1]);
    }
    // shallow water near the shore, filled in a few batches by strength
    ctx.fillStyle = '#6fd6d0';
    Object.keys(shoreB).forEach(function (ak) { var l = shoreB[ak]; ctx.globalAlpha = +ak; ctx.beginPath(); for (var n = 0; n < l.length; n += 2) { ctx.moveTo(l[n], l[n + 1] - 16); ctx.lineTo(l[n] + 32, l[n + 1]); ctx.lineTo(l[n], l[n + 1] + 16); ctx.lineTo(l[n] - 32, l[n + 1]); ctx.closePath(); } ctx.fill(); });
    ctx.globalAlpha = 1;
    // surf: a broken white line along the shore, drifting slowly
    ctx.lineCap = 'round'; ctx.setLineDash([5, 6]); ctx.lineDashOffset = waterAnim ? -(now / 160) % 11 : 0;
    for (k = 0; k < list.length; k++) {
      i = list[k]; t = S.tiles[i]; if (!T[t.t].water || sd[i] !== 1) continue;
      var x = LX[k], y = LY[k]; p = worldOf(x, y);
      for (var q = 0; q < 4; q++) {
        var X = x + NB4[q][0], Y = y + NB4[q][1]; if (!Engine.inb(X, Y) || T[S.tiles[Engine.idx(X, Y)].t].water) continue;
        var e = EDGE[q], in0 = 0.8, pulse = waterAnim ? 0.5 + 0.5 * Math.sin(now / 900 + x * 1.7 + y * 0.9) : 0.6;
        // the pulse is rounded to a few steps so the surf can be stroked in batches
        var sk = (Math.round((0.35 + 0.3 * pulse) * 12) / 12 * (vis && !vis[i] ? 0.5 : 1)).toFixed(3);
        (surfB[sk] = surfB[sk] || []).push(p[0] + e[0] * in0, p[1] + e[1] * in0, p[0] + e[2] * in0, p[1] + e[3] * in0, p[0] + e[0] * 0.62, p[1] + e[1] * 0.62, p[0] + e[2] * 0.62, p[1] + e[3] * 0.62);
      }
    }
    ctx.strokeStyle = '#f4fbff';
    Object.keys(surfB).forEach(function (sk) {
      var l = surfB[sk], n;
      ctx.globalAlpha = +sk; ctx.lineWidth = 1.4; ctx.beginPath(); for (n = 0; n < l.length; n += 8) { ctx.moveTo(l[n], l[n + 1]); ctx.lineTo(l[n + 2], l[n + 3]); } ctx.stroke();
      ctx.globalAlpha = +sk * 0.5; ctx.lineWidth = 1; ctx.beginPath(); for (n = 0; n < l.length; n += 8) { ctx.moveTo(l[n + 4], l[n + 5]); ctx.lineTo(l[n + 6], l[n + 7]); } ctx.stroke();
    });
    ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1;
    if (!waterAnim || z < 0.6) return;
    ctx.fillStyle = '#ffffff';
    for (k = 0; k < list.length; k++) {
      i = list[k]; t = S.tiles[i]; if (!T[t.t].water || (vis && !vis[i])) continue;
      p = worldOf(LX[k], LY[k]);
      for (var g = 0; g < 2; g++) {
        var h = ((i * 2654435761 + g * 97) >>> 0) % 1000, a = Math.sin(now / 1100 + h);
        if (a < 0.55) continue;
        ctx.globalAlpha = (a - 0.55) * 0.9;
        ctx.beginPath(); ctx.ellipse(p[0] - 18 + (h % 36), p[1] - 7 + ((h / 36) | 0) % 14, 3.2, 0.7, 0, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  /* On a globe the world repeats every S.w * TW pixels across: worldOf gives the copy nearest the camera,
     worldRaw the canonical one (for the minimap). */
  var VCX = 0, LX = [], LY = [];
  function bandW() { var S = Engine.S; return S && S.topo === 'band' ? S.w * TW : 0; }
  function worldRaw(x, y) { return [(x - y) * TW / 2, (x + y) * TH / 2]; }
  function worldOf(x, y) {
    var p = [(x - y) * TW / 2, (x + y) * TH / 2], PW = bandW();
    if (PW) p[0] -= Math.round((p[0] - VCX) / PW) * PW;
    return p;
  }
  function drawRiver(ctx, S, x, y, p, seen) {
    var m = riverMask(S, x, y), MID = [[16, -8], [16, 8], [-16, 8], [-16, -8]];   // edge midpoints n e s w
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? (seen ? '#5fa8d8' : '#3d6680') : 'rgba(30,50,70,.7)'; ctx.lineWidth = pass ? 3 : 5;
      if (!m) { ctx.beginPath(); ctx.ellipse(p[0], p[1], 5, 2.5, 0, 0, 7); ctx.stroke(); continue; }
      for (var k = 0; k < 4; k++) if (m & (1 << k)) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(p[0] + MID[k][0] * 0.4 + (k % 2 ? 3 : -3), p[1] + MID[k][1] * 0.4, p[0] + MID[k][0], p[1] + MID[k][1]); ctx.stroke(); }
    }
  }
  function pick(view, sx, sy) {
    var wx = (sx - view.W / 2) / view.z + view.cx, wy = (sy - view.H / 2) / view.z + view.cy;
    var a = wx / (TW / 2), b = wy / (TH / 2);
    var X = Math.round((a + b) / 2), Y = Math.round((b - a) / 2);
    if (bandW() && Engine.inb(X, Y)) return Engine.canon(X, Y);
    return [X, Y];
  }

  /* map overlays: yields, resources, political borders, danger, city sites */
  function drawOverlay(ctx, st, list, exp, vis) {
    var E = Engine, S = E.S, o = st.overlay, m = o.mode;
    ctx.textAlign = 'center';
    if (m === 'yields' || m === 'res' || m === 'borders') {
      for (var k = 0; k < list.length; k++) {
        var i = list[k]; if (exp && !exp[i]) continue;
        var x = LX[k], y = LY[k], t = S.tiles[i], p = worldOf(x, y);
        if (m === 'yields') {
          if (E.cityAt(x, y)) continue;
          var yy = E.tileYield(x, y), parts = [[yy.f, cbc('food', '#8fe07a')], [yy.p, cbc('prod', '#f0a050')], [yy.t, cbc('trade', '#ffd34d')]];
          ctx.fillStyle = 'rgba(10,14,12,.62)'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 6 + parts.length * 5, 7, 0, 0, 7); ctx.fill();
          ctx.font = '700 10px sans-serif';
          parts.forEach(function (q, n) { ctx.globalAlpha = q[0] ? 1 : 0.35; ctx.fillStyle = q[1]; ctx.fillText(q[0], p[0] + (n - 1) * 10, p[1] + 3.5); }); ctx.globalAlpha = 1;
        } else if (m === 'res') {
          if (!t.sp) { ctx.fillStyle = 'rgba(8,10,12,.5)'; dia(ctx, p[0], p[1], 64, 32); ctx.fill(); continue; }
          var SP = RULES.SPECIALS[t.sp], kc = SP && SP.kind === 'luxury' ? cbc('lux', '#e0a0ff') : SP && SP.kind === 'strategic' ? cbc('strat', '#ff9a5a') : cbc('food', '#9be07a');
          ctx.strokeStyle = kc; ctx.lineWidth = 2; dia(ctx, p[0], p[1], 58, 29); ctx.stroke();
          ctx.font = '700 9.5px sans-serif'; ctx.fillStyle = 'rgba(10,14,12,.75)'; var tw = ctx.measureText(SP ? SP.name : t.sp).width + 8; ctx.fillRect(p[0] - tw / 2, p[1] + 6, tw, 12);
          ctx.fillStyle = kc; ctx.fillText(SP ? SP.name : t.sp, p[0], p[1] + 15);
        } else {
          var ow = E.tileOwner(x, y);
          if (ow < 0) continue;
          ctx.globalAlpha = 0.42; ctx.fillStyle = S.civs[ow].color || '#888'; dia(ctx, p[0], p[1], 64, 32); ctx.fill(); ctx.globalAlpha = 1;
        }
      }
      if (m === 'borders') {
        var done = {};
        S.cities.forEach(function (c) {
          if (exp && !exp[Engine.idx(c.x, c.y)]) return;
          var cv = S.civs[c.civ]; if (done[cv.id]) return;
          var cap = E.citiesOf(cv.id).filter(function (q) { return q.b.palace; })[0] || c; done[cv.id] = 1;
          if (exp && !exp[Engine.idx(cap.x, cap.y)]) cap = c;
          var pw = worldOf(cap.x, cap.y), lbl = cv.name + (st.me >= 0 && cv.id !== st.me && !cv.cs && !cv.barb ? (E.atWar(st.me, cv.id) ? ' \u00b7 at war' : E.allied(st.me, cv.id) ? ' \u00b7 ally' : E.bordersOpen(st.me, cv.id) ? ' \u00b7 open borders' : ' \u00b7 borders closed') : '');
          ctx.font = '700 12px sans-serif'; var lw = ctx.measureText(lbl).width + 12;
          ctx.fillStyle = 'rgba(10,14,12,.8)'; ctx.fillRect(pw[0] - lw / 2, pw[1] + 22, lw, 17); ctx.fillStyle = '#fff'; ctx.fillText(lbl, pw[0], pw[1] + 34.5);
        });
      }
    }
    if (m === 'risk' && o.risk) {
      o.risk.threats.forEach(function (q) { var w = worldOf(q.x, q.y); ctx.strokeStyle = 'rgba(255,90,60,.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.ellipse(w[0], w[1], q.reach * 32, q.reach * 16, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); });
      o.risk.units.forEach(function (q) {
        var w = worldOf(q.x, q.y), col = q.p > 0.6 ? '#ff4a3a' : q.p > 0.35 ? '#ff9a3c' : '#ffd34d';
        ctx.fillStyle = col; ctx.globalAlpha = 0.35; dia(ctx, w[0], w[1], 64, 32); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(10,14,12,.85)'; ctx.fillRect(w[0] - 17, w[1] + 8, 34, 14); ctx.fillStyle = col; ctx.font = '700 11px sans-serif'; ctx.fillText(Math.round(q.p * 100) + '%', w[0], w[1] + 19);
      });
    }
    if (m === 'sites' && o.sites) {
      o.sites.forEach(function (q, n) {
        var w = worldOf(q.x, q.y), best = n === 0;
        ctx.fillStyle = best ? 'rgba(120,230,120,.38)' : 'rgba(120,230,120,.2)'; dia(ctx, w[0], w[1], 64, 32); ctx.fill();
        ctx.strokeStyle = best ? '#9cf08a' : '#6fc06a'; ctx.lineWidth = best ? 2.4 : 1.5; dia(ctx, w[0], w[1], 64, 32); ctx.stroke();
        ctx.fillStyle = 'rgba(10,14,12,.85)'; circ(ctx, w[0], w[1], 10); ctx.fill();
        ctx.fillStyle = '#c8ffb8'; ctx.font = '700 11px sans-serif'; ctx.fillText(q.rank, w[0], w[1] + 4);
      });
    }
  }
  /* one tile of ground: the terrain, its blends with the neighbours, beaches, farms, rivers, and a wash of
     the owner's colour (through tintTile). Used for drawing straight to the map and into cached chunks. */
  function groundTile(ctx, S, x, y, i, t, p, seen, exp, fc, tintTile) {
    var E = Engine, q, NB = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    function water(X, Y) { return E.inb(X, Y) && T[S.tiles[Engine.idx(X, Y)].t].water; }
    if (flatOn) {       // the flat map: plain colours, borders and what stands on the land, nothing else
      ctx.fillStyle = t.pole ? '#e8eef0' : T[t.t].water && !t.deep ? '#2f6f92' : MINI[t.t]; dia(ctx, p[0], p[1], 64.6, 32.6); ctx.fill();
      if (!seen) { ctx.fillStyle = 'rgba(0,0,0,.3)'; dia(ctx, p[0], p[1], 64, 32); ctx.fill(); }
      if (t.river) drawRiver(ctx, S, x, y, p, seen);
      if (t.own >= 0) { var ocf = E.cityById(t.own); if (ocf) tintTile(S.civs[ocf.civ].color, p); }
      return;
    }
    if (fc) {
      fcGround(ctx, S, x, y, t, p, seen, exp);
      if (t.own >= 0) { var oc0 = E.cityById(t.own); if (oc0) tintTile(S.civs[oc0.civ].color, p); }
      return;
    }
    var isW = T[t.t].water, shallow = false;
    if (isW) shallow = !t.deep;
    var spr = baseSprite(t.t, t.v, shallow);
    ctx.drawImage(seen ? spr : dim(spr), p[0] - 32, p[1] - 16, 64, 32);
    if (!isW) for (q = 0; q < 4; q++) {      // neighbouring ground bleeds softly across the edge
      var bX = x + NB[q][0], bY = y + NB[q][1]; if (!E.inb(bX, bY)) continue;
      var nt = S.tiles[Engine.idx(bX, bY)].t; if (nt === t.t || T[nt].water || (exp && !exp[Engine.idx(bX, bY)])) continue;
      var be = blendEdge(nt, q); ctx.drawImage(seen ? be : dim(be), p[0] - 32, p[1] - 16, 64, 32);
    }
    if (!isW) for (q = 0; q < 4; q++) if (water(x + NB[q][0], y + NB[q][1])) { var bs = beachSprite(q); ctx.drawImage(seen ? bs : dim(bs), p[0] - 32, p[1] - 16, 64, 32); }
    if (t.farm) { var fs = farmSprite(); ctx.drawImage(seen ? fs : dim(fs), p[0] - 32, p[1] - 16, 64, 32); }
    if (t.river) drawRiver(ctx, S, x, y, p, seen);
    // (pollution is drawn in pass 2, over any farm or mine)
    if (t.own >= 0) { var oc = E.cityById(t.own); if (oc) tintTile(S.civs[oc.civ].color, p); }
  }
  function draw(ctx, view, st) {
    var E = Engine, S = E.S, W = view.W, H = view.H, z = view.z, dpr = view.dpr;
    var me = st.me, exp = st.explored, vis = st.vis, now = performance.now();
    var digsOn = !!(S.digs && VIEWER != null && VIEWER >= 0 && Engine.canSeeDigs(VIEWER));
    VIEWER = me;
    var q, X, Y, t, p, seen;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - view.cx * z), dpr * (H / 2 - view.cy * z));
    VCX = view.cx;
    if (strategicOn(z, view)) { VIEWER = me; drawStrategic(ctx, view, st); return; }
    if (!cache.parchPat) cache.parchPat = ctx.createPattern(parchment(), 'repeat');
    ctx.fillStyle = cache.parchPat; ctx.fillRect(view.cx - W / 2 / z - 2, view.cy - H / 2 / z - 2, W / z + 4, H / z + 4);
    var wx0 = view.cx - W / 2 / z - 40, wx1 = view.cx + W / 2 / z + 40;
    var wy0 = view.cy - H / 2 / z - 30, wy1 = view.cy + H / 2 / z + 80;
    var band = S.topo === 'band';
    var s0 = Math.max(0, Math.floor(wy0 / 16)), s1 = Math.min(band ? S.h - 1 : S.w + S.h - 2, Math.ceil(wy1 / 16));
    var d0 = Math.floor(wx0 / 32), d1 = Math.ceil(wx1 / 32);
    var list = [], fringe = [], eraCache = {}; LX.length = 0; LY.length = 0;
    for (var s = s0; s <= s1; s++) for (var d = d0; d <= d1; d++) {
      if ((s + d) & 1) continue;
      var x = (s + d) / 2, y = (s - d) / 2;
      if (!Engine.inb(x, y)) continue;
      var i = Engine.idx(x, y);
      if (exp && !exp[i]) {
        if ((Engine.inb(x + 1, y) && exp[Engine.idx(x + 1, y)]) || (Engine.inb(x - 1, y) && exp[Engine.idx(x - 1, y)]) || (Engine.inb(x, y + 1) && exp[Engine.idx(x, y + 1)]) || (Engine.inb(x, y - 1) && exp[Engine.idx(x, y - 1)])) fringe.push(x, y);
        continue;
      }
      list.push(i); LX.push(x); LY.push(y);
    }
    function water(X, Y) { return E.inb(X, Y) && T[S.tiles[Engine.idx(X, Y)].t].water; }
    var fc = FC.ready && FC.on;
    var NB = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    // pass 1: ground (each nation's land gets a faint wash of its colour, filled in one batch per nation).
    // Away from close zoom the ground comes from cached blocks of tiles, redrawn only when they change.
    var tintB = {}, tintA = flatOn ? 0.16 : fc ? 0.07 : 0.08;
    function tintTile(col, p) { (tintB[col] = tintB[col] || []).push(p[0], p[1]); }
    var gsc = groundScale(z * dpr);
    if (gsc) drawGroundCached(ctx, S, list, exp, vis, fc, gsc, me, tintA);
    else for (var k = 0; k < list.length; k++) {
      i = list[k]; x = LX[k]; y = LY[k];
      groundTile(ctx, S, x, y, i, S.tiles[i], worldOf(x, y), !vis || vis[i], exp, fc, tintTile);
    }
    ctx.globalAlpha = tintA;
    Object.keys(tintB).forEach(function (col) { var l = tintB[col]; ctx.fillStyle = col; ctx.beginPath(); for (var n = 0; n < l.length; n += 2) { ctx.moveTo(l[n], l[n + 1] - 16); ctx.lineTo(l[n] + 32, l[n + 1]); ctx.lineTo(l[n], l[n + 1] + 16); ctx.lineTo(l[n] - 32, l[n + 1]); ctx.closePath(); } ctx.fill(); });
    ctx.globalAlpha = 1;
    if (gridOn || flatOn) drawGrid(ctx, list);
    // seasons: snow and sea ice in winter, blossom in spring, dry grass in summer, red and gold woods in autumn
    if ((seasonsOn || PHOTO.sea != null) && !flatOn) drawSeasons(ctx, S, list, vis);
    drawWater(ctx, S, list, vis, fc, z, now);
    if (!flatOn) drawFloods(ctx, S, list, exp, now);
    // canals dug by the Panama Canal: a channel of water across the land
    for (k = 0; k < list.length; k++) {
      i = list[k]; var ct = S.tiles[i]; if (!ct.canal || T[ct.t].water) continue;
      p = worldOf(LX[k], LY[k]);
      ctx.fillStyle = '#6a5a44'; dia(ctx, p[0], p[1], 46, 22); ctx.fill();
      ctx.fillStyle = '#3f86b8'; dia(ctx, p[0], p[1], 38, 17); ctx.fill();
      ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(p[0] - 10, p[1] - 1); ctx.lineTo(p[0] + 8, p[1] - 1); ctx.moveTo(p[0] - 4, p[1] + 3); ctx.lineTo(p[0] + 12, p[1] + 3); ctx.stroke(); ctx.globalAlpha = 1;
    }
    var gwo = E.gwOwner ? E.gwOwner() : -1, gwEdges = [];
    // Machu Picchu, on its mountain: terraces and stone houses on the slope
    var mpT = S.wonderTile && S.wonderTile.machupicchu;
    if (mpT != null && (!exp || exp[mpT])) {
      var mpk = list.indexOf(mpT);
      if (mpk >= 0) {
        var mp = worldOf(LX[mpk], LY[mpk]);
        for (var tq = 0; tq < 4; tq++) { ctx.fillStyle = tq % 2 ? '#5f8a3c' : '#6f9a46'; ctx.fillRect(mp[0] - 22 + tq * 3, mp[1] + 4 - tq * 5, 30 - tq * 4, 4); ctx.fillStyle = '#8a8070'; ctx.fillRect(mp[0] - 22 + tq * 3, mp[1] + 8 - tq * 5, 30 - tq * 4, 1); }
        ctx.fillStyle = '#c8bca0'; [[-6, -16], [2, -18], [9, -14], [-12, -12]].forEach(function (h) { ctx.fillRect(mp[0] + h[0], mp[1] + h[1], 6, 5); ctx.fillStyle = '#7a6a4a'; ctx.beginPath(); ctx.moveTo(mp[0] + h[0] - 1, mp[1] + h[1]); ctx.lineTo(mp[0] + h[0] + 3, mp[1] + h[1] - 4); ctx.lineTo(mp[0] + h[0] + 7, mp[1] + h[1]); ctx.fill(); ctx.fillStyle = '#c8bca0'; });
      }
    }
    // borders: a soft glow of the nation's colour inside the edge, a crisp line on it, heavier where two nations meet
    ctx.lineCap = 'round'; var bEdges = {};
    for (k = 0; k < list.length; k++) {
      i = list[k]; x = LX[k]; y = LY[k];
      var ow = E.tileOwner(x, y); if (ow < 0) continue;
      p = worldOf(x, y);
      var bcol = S.civs[ow].color;
      for (q = 0; q < 4; q++) {
        X = x + NB[q][0]; Y = y + NB[q][1];
        var ow2 = E.inb(X, Y) ? E.tileOwner(X, Y) : -1; if (ow2 === ow) continue;
        var e = EDGE[q], ix = 0.92, meet = ow2 >= 0;
        ctx.drawImage(borderGlow(bcol, q), p[0] - 32, p[1] - 16, 64, 32);
        // edges are gathered and stroked together, one path per colour and weight (far fewer canvas calls)
        var bk = ow + (meet ? '|1' : '|0'); (bEdges[bk] = bEdges[bk] || []).push(p[0] + e[0] * ix, p[1] + e[1] * ix, p[0] + e[2] * ix, p[1] + e[3] * ix);
        if (ow === gwo && !T[S.tiles[i].t].water && E.inb(X, Y) && !T[E.tile(X, Y).t].water) gwEdges.push(p[0] + e[0] * 0.8, p[1] + e[1] * 0.8, p[0] + e[2] * 0.8, p[1] + e[3] * 0.8);
      }
    }
    // the Great Wall along its owner's land border: a stone wall with battlements and towers
    if (gwEdges.length) {
      ctx.lineCap = 'butt';
      for (var gn = 0; gn < gwEdges.length; gn += 4) {
        var ax = gwEdges[gn], ay = gwEdges[gn + 1], bx2 = gwEdges[gn + 2], by2 = gwEdges[gn + 3];
        ctx.strokeStyle = '#6e6656'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ax, ay + 1.5); ctx.lineTo(bx2, by2 + 1.5); ctx.stroke();
        ctx.strokeStyle = '#c8bc9c'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(ax, ay - 1); ctx.lineTo(bx2, by2 - 1); ctx.stroke();
        ctx.fillStyle = '#a89c80'; for (var gs = 0.15; gs < 1; gs += 0.25) { var mx = ax + (bx2 - ax) * gs, my = ay + (by2 - ay) * gs; ctx.fillRect(mx - 1.2, my - 5, 2.4, 2.6); }
        ctx.fillStyle = '#b8ac8c'; ctx.fillRect(ax - 2.6, ay - 7, 5.2, 7); ctx.fillStyle = '#8a7e64'; ctx.fillRect(ax - 3, ay - 8, 6, 1.6);
      }
      ctx.lineCap = 'round';
    }
    Object.keys(bEdges).forEach(function (bk) {
      var l = bEdges[bk], meet = bk.slice(-1) === '1', cid = +bk.split('|')[0], col = S.civs[cid].color;
      ctx.beginPath(); for (var n = 0; n < l.length; n += 4) { ctx.moveTo(l[n], l[n + 1]); ctx.lineTo(l[n + 2], l[n + 3]); }
      ctx.globalAlpha = 0.45; ctx.strokeStyle = '#0b0d0c'; ctx.lineWidth = meet ? 4.6 : 3.6; ctx.stroke();
      // patterned borders: each nation's line has its own dash, so borders can be told apart without colour
      if (borderPat) { var pt = BORDER_PATS[cid % BORDER_PATS.length]; ctx.setLineDash(pt); ctx.lineCap = pt.length ? 'butt' : 'round'; ctx.lineWidth = meet ? 3.4 : 2.8; }
      else ctx.lineWidth = meet ? 2.8 : 2;
      ctx.globalAlpha = meet ? 1 : 0.9; ctx.strokeStyle = col; ctx.stroke();
      if (borderPat) { ctx.setLineDash([]); ctx.lineCap = 'round'; }
    });
    ctx.globalAlpha = 1;
    // roads
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {   // bold dirt tracks with a dark edge, easy to spot on any terrain
      ctx.strokeStyle = pass ? '#cfae78' : 'rgba(58,40,20,.8)'; ctx.lineWidth = pass ? 2 : 4.2;
      var rseg = { 0: [], 1: [] };      // road pieces, stroked in one go per surface (dirt, paved)
      for (k = 0; k < list.length; k++) {
        i = list[k]; x = LX[k]; y = LY[k]; t = S.tiles[i];
        if (!t.road && !E.cityAt(x, y)) continue;
        var rown = E.tileOwner(x, y), paved = rown >= 0 && (eraCache[rown] != null ? eraCache[rown] : (eraCache[rown] = E.eraOf(S.civs[rown]))) >= 4;   // paved roads in the industrial age
        ctx.strokeStyle = paved ? (pass ? '#a4a39c' : 'rgba(40,40,38,.85)') : (pass ? '#cfae78' : 'rgba(58,40,20,.8)');
        p = worldOf(x, y); var any = false;
        for (q = 0; q < 8; q++) {
          X = x + E.DIR8[q][0]; Y = y + E.DIR8[q][1];
          if (!E.inb(X, Y) || !(S.tiles[Engine.idx(X, Y)].road || E.cityAt(X, Y))) continue;
          if (!t.road && !S.tiles[Engine.idx(X, Y)].road) continue;
          var p2 = worldOf(X, Y); any = true;
          rseg[paved ? 1 : 0].push(p[0], p[1], (p[0] + p2[0]) / 2, (p[1] + p2[1]) / 2);
        }
        if (!any && t.road) { ctx.beginPath(); ctx.ellipse(p[0], p[1], pass ? 4 : 5.6, pass ? 2 : 2.8, 0, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); }
      }
      [0, 1].forEach(function (pv) {
        var l = rseg[pv]; if (!l.length) return;
        ctx.strokeStyle = pv ? (pass ? '#a4a39c' : 'rgba(40,40,38,.85)') : (pass ? '#cfae78' : 'rgba(58,40,20,.8)');
        ctx.beginPath(); for (var n = 0; n < l.length; n += 4) { ctx.moveTo(l[n], l[n + 1]); ctx.lineTo(l[n + 2], l[n + 3]); } ctx.stroke();
      });
    }
    if (fc) for (k = 0; k < list.length; k++) { i = list[k]; x = LX[k]; y = LY[k]; fcRoads(ctx, S, x, y, S.tiles[i], worldOf(x, y), !vis || vis[i]); }
    if (!fc) for (k = 0; k < list.length; k++) {
      i = list[k]; x = LX[k]; y = LY[k]; t = S.tiles[i];
      if (!t.rail && !(E.cityAt(x, y) && E.hasRail(x, y))) continue;
      p = worldOf(x, y);
      for (q = 0; q < 8; q++) {
        X = x + E.DIR8[q][0]; Y = y + E.DIR8[q][1];
        if (!E.inb(X, Y) || !E.hasRail(X, Y) || (!t.rail && !S.tiles[Engine.idx(X, Y)].rail)) continue;
        var p3 = worldOf(X, Y), mx = (p[0] + p3[0]) / 2, my = (p[1] + p3[1]) / 2;
        // a railway: wooden sleepers under two steel rails
        var ddx = mx - p[0], ddy = my - p[1], len = Math.sqrt(ddx * ddx + ddy * ddy) || 1, nx0 = -ddy / len, ny0 = ddx / len;
        ctx.strokeStyle = '#4a3624'; ctx.lineWidth = 1.3;
        for (var sl = 1.5; sl < len; sl += 3.2) { var sx0 = p[0] + ddx * sl / len, sy0 = p[1] + ddy * sl / len; line(ctx, sx0 - nx0 * 2.6, sy0 - ny0 * 2.6, sx0 + nx0 * 2.6, sy0 + ny0 * 2.6); }
        ctx.strokeStyle = '#c9ccd0'; ctx.lineWidth = 0.7;
        line(ctx, p[0] - nx0 * 1.4, p[1] - ny0 * 1.4, mx - nx0 * 1.4, my - ny0 * 1.4); line(ctx, p[0] + nx0 * 1.4, p[1] + ny0 * 1.4, mx + nx0 * 1.4, my + ny0 * 1.4);
      }
    }
    if (!fc) for (k = 0; k < list.length; k++) {
      i = list[k]; t = S.tiles[i]; if (!t.fortress && !t.airbase && !t.dk) continue;
      p = worldOf(LX[k], LY[k]);
      if (t.dk) continue;
      if (t.airbase) { ctx.fillStyle = 'rgba(60,64,70,.85)'; dia(ctx, p[0], p[1], 46, 10); ctx.fill(); ctx.strokeStyle = '#e8e2c9'; ctx.lineWidth = 0.8; ctx.setLineDash([3, 3]); line(ctx, p[0] - 18, p[1], p[0] + 18, p[1]); ctx.setLineDash([]); }
      if (t.fortress) { ctx.strokeStyle = '#8f8778'; ctx.lineWidth = 3; dia(ctx, p[0], p[1], 50, 25); ctx.stroke(); ctx.strokeStyle = '#5b554b'; ctx.lineWidth = 1; dia(ctx, p[0], p[1], 50, 25); ctx.stroke(); }
      if (t.citadel) citadelFlag(ctx, p);
    }
    // fords: stepping stones across the river (when rivers are crossed at fords and bridges)
    if (Engine.fordsOn && Engine.fordsOn()) for (k = 0; k < list.length; k++) {
      i = list[k]; t = S.tiles[i]; if (!t.ford) continue;
      p = worldOf(LX[k], LY[k]); ctx.fillStyle = 'rgba(214,206,186,.9)';
      [[-10, 2], [-3, -1], [4, 2], [11, -1]].forEach(function (q) { ctx.beginPath(); ctx.ellipse(p[0] + q[0], p[1] + 8 + q[1], 3, 2, 0, 0, 7); ctx.fill(); });
    }
    // national parks: a little green sign with a tree
    for (k = 0; k < list.length; k++) {
      i = list[k]; t = S.tiles[i]; if (!t.park) continue;
      p = worldOf(LX[k], LY[k]); parkSign(ctx, p[0] + 14, p[1] + 4);
    }
    // the edge of the known world fades into the old map, and on a globe the ice caps close the top and bottom
    if (band) {        // ice shelves above the top row and below the bottom one, where the poles are known
      [0, S.h - 1].forEach(function (rw) {
        var xs = [];
        for (var k2 = 0; k2 < list.length; k2++) if (LX[k2] + LY[k2] === rw) xs.push(worldOf(LX[k2], LY[k2])[0]);
        if (!xs.length) return;
        xs.sort(function (a, b) { return a - b; });
        var top = rw === 0, y0 = rw * 16, gi = ctx.createLinearGradient(0, top ? y0 - 170 : y0 + 170, 0, top ? y0 + 10 : y0 - 10);
        gi.addColorStop(0, 'rgba(47,40,29,0)'); gi.addColorStop(0.45, 'rgba(198,214,228,.75)'); gi.addColorStop(0.85, 'rgba(236,243,248,.98)'); gi.addColorStop(1, 'rgba(236,243,248,.0)');
        ctx.fillStyle = gi;
        for (var a0 = 0; a0 < xs.length;) {
          var b0 = a0; while (b0 + 1 < xs.length && xs[b0 + 1] - xs[b0] < 65) b0++;
          ctx.fillRect(xs[a0] - 32, top ? y0 - 170 : y0 - 10, xs[b0] - xs[a0] + 64, 180);
          a0 = b0 + 1;
        }
      });
    }
    if (fringe.length) { var fp = fogPuff(); for (k = 0; k < fringe.length; k += 2) { var fw = worldOf(fringe[k], fringe[k + 1]); ctx.drawImage(fp, fw[0] - 76, fw[1] - 38, 152, 76); } }
    // ground overlays
    if (E.routePairs && st.explored) {
      E.routePairs().forEach(function (rt) {
        var mine = rt.a.civ === me || rt.b.civ === me, cut = E.plundered(rt.a, rt.b);
        var col = cut ? 'rgba(255,106,74,.95)' : mine ? 'rgba(242,193,78,.95)' : 'rgba(235,225,200,.55)';
        ctx.fillStyle = col;
        for (var n = 0; n + 1 < rt.path.length; n++) {
          var i0 = rt.path[n], i1 = rt.path[n + 1];
          if (!exp[i0] && !exp[i1]) continue;
          var p0 = worldOf(Engine.xOf(i0), Engine.yOf(i0)), p1 = worldOf(Engine.xOf(i1), Engine.yOf(i1));
          for (var f = 0; f < 3; f++) { var tt = (f + ((n + rt.a.id) % 2) * 0.5) / 3; ctx.beginPath(); ctx.ellipse(p0[0] + (p1[0] - p0[0]) * tt, p0[1] + (p1[1] - p0[1]) * tt, mine ? 2.4 : 1.8, mine ? 1.3 : 1, 0, 0, 7); ctx.fill(); }
        }
      });
    }
    if (st.sites) {
      var SD = RULES.DISTRICTS[st.sites.k];
      st.sites.list.forEach(function (q0) {
        var w0 = worldOf(q0[0], q0[1]), best = q0[0] === st.sites.best[0] && q0[1] === st.sites.best[1];
        ctx.fillStyle = best ? 'rgba(255,215,90,.38)' : 'rgba(255,255,255,.16)'; dia(ctx, w0[0], w0[1], 92, 46); ctx.fill();
        ctx.strokeStyle = best ? '#ffd75a' : SD.color; ctx.lineWidth = best ? 2.4 : 1.6; dia(ctx, w0[0], w0[1], 92, 46); ctx.stroke();
        if (SD.y) { ctx.fillStyle = 'rgba(14,18,16,.85)'; circ(ctx, w0[0], w0[1], 11); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('+' + q0[2], w0[0], w0[1] + 4); }
        else { var sdi = districtIcon(st.sites.k, 32); if (sdi) ctx.drawImage(sdi, w0[0] - 12, w0[1] - 12, 24, 24); }
      });
    }
    if (st.overlay) { if (/^(religion|loyalty|mood|routes|pollution)$/.test(st.overlay.mode)) drawOverlay2(ctx, st, list, exp); else drawOverlay(ctx, st, list, exp, vis); }
    drawAids(ctx, st, list, exp);
    if (st.multi && st.multi.length > 1) st.multi.forEach(function (id) { var mu = E.unitById(id); if (!mu) return; var mw = worldOf(mu.x, mu.y); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); dia(ctx, mw[0], mw[1], 54, 27); ctx.stroke(); ctx.setLineDash([]); });
    if (st.path && st.pathT && st.pathFrom) {
      // the move ruler: a line along the route, with the turn number wherever a turn's move ends
      var pts = [st.pathFrom].concat(st.path), wp = [worldOf(pts[0][0], pts[0][1])];
      for (var q = 1; q < pts.length; q++) { var d0 = relD(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]); wp.push([wp[q - 1][0] + (d0[0] - d0[1]) * TW / 2, wp[q - 1][1] + (d0[0] + d0[1]) * TH / 2]); }
      ctx.strokeStyle = 'rgba(20,16,8,.55)'; ctx.lineWidth = 4.5; ctx.beginPath(); wp.forEach(function (w, n) { if (n) ctx.lineTo(w[0], w[1]); else ctx.moveTo(w[0], w[1]); }); ctx.stroke();
      ctx.strokeStyle = st.pathAttack ? 'rgba(255,110,80,.95)' : 'rgba(255,243,196,.95)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
      st.pathT.forEach(function (tn, n) {
        var last = n === st.pathT.length - 1; if (!last && st.pathT[n + 1] === tn) return;
        var w = wp[n + 1]; ctx.fillStyle = last ? (st.pathAttack ? '#c8402a' : '#2a6a3a') : 'rgba(20,16,8,.85)'; circ(ctx, w[0], w[1] - 2, 8); ctx.fill();
        ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.2; circ(ctx, w[0], w[1] - 2, 8); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '800 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(tn, w[0], w[1] + 1.5);
      });
    } else if (st.path) {
      st.path.forEach(function (pt, n) {
        var w = worldOf(pt[0], pt[1]);
        ctx.fillStyle = n === st.path.length - 1 ? (st.pathAttack ? '#ff5a3c' : '#fff3c4') : 'rgba(255,243,196,.85)';
        ctx.beginPath(); ctx.ellipse(w[0], w[1], n === st.path.length - 1 ? 6 : 3, n === st.path.length - 1 ? 3 : 1.6, 0, 0, 7); ctx.fill();
      });
    }
    if (st.battle) {                         // the target of an attack: a ring in the verdict's colour and the odds
      var bp = worldOf(st.battle.x, st.battle.y), bpp = st.battle.p, bcol = st.battle.ranged ? '#ffb347' : bpp >= 0.7 ? cbc('good', '#6fcf6a') : bpp >= 0.4 ? cbc('mid', '#e8c24a') : cbc('bad', '#e0543e');
      ctx.save(); ctx.strokeStyle = bcol; ctx.lineWidth = 3; dia(ctx, bp[0], bp[1], 62, 31); ctx.stroke();
      ctx.globalAlpha = 0.18; ctx.fillStyle = bcol; dia(ctx, bp[0], bp[1], 62, 31); ctx.fill(); ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (st.hover && E.inb(st.hover[0], st.hover[1])) { p = worldOf(st.hover[0], st.hover[1]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; dia(ctx, p[0], p[1], 60, 30); ctx.stroke(); }
    if (S.twist && S.twist.k === 'mars') {           // the red planet: a rust wash over the ground
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(255,170,128)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    // pass 2: things that stand up, back to front
    var sel = st.sel, unitsByTile = {}, SUB = !flatOn ? suburbMap(S) : {};
    S.units.forEach(function (u) { var j = Engine.idx(u.x, u.y); (unitsByTile[j] = unitsByTile[j] || []).push(u); });
    var labels = [];
    for (k = 0; k < list.length; k++) {
      i = list[k]; x = LX[k]; y = LY[k]; t = S.tiles[i]; p = worldOf(x, y); seen = !vis || vis[i];
      var c = E.cityAt(x, y);
      if (fc) {
        if (!flatOn) fcStanding(ctx, S, x, y, t, p, seen, c);
        if (c) { cityExtrasBelow(ctx, c, p, seen); var sks = skylineSprite(c.size, E.eraOf(S.civs[c.civ])); if (sks) { if (!seen) ctx.globalAlpha = 0.6; ctx.drawImage(sks, p[0] - 56, p[1] - 112, 112, 132); ctx.globalAlpha = 1; } fcCity(ctx, c, p); cityExtrasAbove(ctx, c, p, seen, S.civs[c.civ].color); labels.push(c); }
      }
      if (!fc && !flatOn && !T[t.t].water) {
        if (water(x + 1, y)) ctx.drawImage(cliffSprite(0), p[0] - 32, p[1] - 16, 64, 40);
        if (water(x, y + 1)) ctx.drawImage(cliffSprite(1), p[0] - 32, p[1] - 16, 64, 40);
      }
      if (t.dk && !c) drawDistrict(ctx, t, p, seen);
      var sb = SUB[i];
      var ds = (c || fc || t.dk || t.pole || flatOn || sb) ? null : decorSprite(t.t, t.v);
      if (ds) ctx.drawImage(seen ? ds : dim(ds), p[0] - 32, p[1] - 64, 64, 96);
      if (sb && !c) drawSuburb(ctx, sb, p, seen, i);
      if (fc) {} else if (t.hut && !c) { var hs = hutSprite(); ctx.drawImage(seen ? hs : dim(hs), p[0] - 20, p[1] - 28, 40, 36); }
      if (t.camp && !c) { var cs0 = campSprite(); ctx.drawImage(seen ? cs0 : dim(cs0), p[0] - 24, p[1] - 30, 48, 40); if (t.cove) jollyRoger(ctx, p[0] + 12, p[1] - 30, 1.2); }
      if (digsOn && S.digs[Engine.idx(x, y)] && !c) { var dgs = digSprite(); ctx.drawImage(seen ? dgs : dim(dgs), p[0] - 14, p[1] - 30, 28, 28); }
      if (t.nw && !c) { var nws = nwSprite(t.nw); ctx.drawImage(seen ? nws : dim(nws), p[0] - 32, p[1] - 44, 64, 56); labels.push({ nw: t.nw, at: [p[0], p[1] + 10] }); }
      if (!fc && t.mine && !c) { var ms = mineSprite(); ctx.drawImage(seen ? ms : dim(ms), p[0] - 26, p[1] - 22, 32, 32); }
      if (t.pol && !c) drawPollution(ctx, p, seen, now, x, y);
      if (t.resort && !c) { var rss = resortSprite(t.t === 'mountains'); ctx.drawImage(seen ? rss : dim(rss), p[0] - 16, p[1] - 14, 32, 24); }
      if (t.tunnel && !c) { var tns = tunnelSprite(); ctx.drawImage(seen ? tns : dim(tns), p[0] - 18, p[1] - 10, 36, 20); }
      if (t.crater && !c) { var crs = craterSprite(); ctx.drawImage(seen ? crs : dim(crs), p[0] - 18, p[1] - 8, 36, 20); }
      if (t.blight > S.turn && !T[t.t].water) { ctx.fillStyle = seen ? 'rgba(80,78,76,.45)' : 'rgba(60,58,56,.35)'; ctx.beginPath(); ctx.moveTo(p[0], p[1] - 16); ctx.lineTo(p[0] + 32, p[1]); ctx.lineTo(p[0], p[1] + 16); ctx.lineTo(p[0] - 32, p[1]); ctx.fill(); }
      if (t.caldera && !c) { var cls = calderaSprite(); ctx.drawImage(seen ? cls : dim(cls), p[0] - 20, p[1] - 14, 40, 24); }
      if (t.barrow && !c) { var brs = barrowSprite(); ctx.drawImage(seen ? brs : dim(brs), p[0] - 16, p[1] - 16, 32, 24); }
      if (t.peak && !c) {                    // the highest peak: a gleam of snow, and a flag once someone has climbed it
        ctx.fillStyle = seen ? 'rgba(255,255,255,.85)' : 'rgba(220,220,220,.5)'; ctx.beginPath(); ctx.moveTo(p[0], p[1] - 30); ctx.lineTo(p[0] + 6, p[1] - 22); ctx.lineTo(p[0] - 6, p[1] - 22); ctx.fill();
      }
      if (t.flag != null && S.civs[t.flag]) {   // a flag planted by the first to get here
        ctx.strokeStyle = '#3a3026'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p[0] + 4, p[1] - 4); ctx.lineTo(p[0] + 4, p[1] - (t.peak ? 40 : 24)); ctx.stroke();
        drawFlag(ctx, p[0] + 4, p[1] - (t.peak ? 40 : 24), 11, 7, S.civs[t.flag].fl, S.civs[t.flag].color);
      }
      if (t.monu && !c) { var mns = monumentSprite(t.monu.era); ctx.drawImage(seen ? mns : dim(mns), p[0] - 18, p[1] - 32, 36, 40); }
      if (t.ruin && !c && !T[t.t].water) { var rns = ruinSprite(); ctx.drawImage(seen ? rns : dim(rns), p[0] - 6, p[1] - 22, 28, 24); }
      if (t.wk && !c) { var wks = wreckSprite(); ctx.drawImage(seen ? wks : dim(wks), p[0] - 14, p[1] - 22, 28, 26); }
      if (c && c.besieged && seen) {         // under siege: a ring of red around the walls
        ctx.save(); ctx.strokeStyle = 'rgba(214,58,40,.85)'; ctx.lineWidth = 2.2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.ellipse(p[0], p[1] - 4, 40, 22, 0, 0, 7); ctx.stroke(); ctx.restore();
      }
      if (t.boats && !c) { var bts = boatsSprite(); ctx.drawImage(seen ? bts : dim(bts), p[0] - 26, p[1] - 14, 28, 20); }
      var svh = spv(t);
      if (svh && !c && (!fc || drawnSp(svh))) { var sps = specialSprite(svh); ctx.drawImage(seen ? sps : dim(sps), p[0] + 4, p[1] - 16, 24, 24); }
      if (c && !fc) {
        var cv = S.civs[c.civ];
        var csp = citySprite(c.size, E.eraOf(cv), E.hasWalls(c), cv.color, !!c.b.palace, CULTURE[cv.name]);
        cityExtrasBelow(ctx, c, p, seen); ctx.drawImage(csp, p[0] - 40, p[1] - 72, 80, 96); cityExtrasAbove(ctx, c, p, seen, cv.color);
        labels.push(c);
      }
      var us = unitsByTile[i];
      if (us && (seen || us[0].civ === me)) {
        var shown = us.filter(function (u) { return !u.on; }); if (!shown.length) shown = us;
        var top = shown.indexOf(sel) >= 0 ? sel : shown.slice().sort(function (a, b) { return U[b.type].d * b.hp - U[a.type].d * a.hp; })[0];
        var an = anims[top.id], ux = x, uy = y;
        if (an && an.lunge) { var lf = (now - an.t0) / an.dur; if (lf >= 1) delete anims[top.id]; else { var kk = lf < 0.35 ? lf / 0.35 : Math.max(0, 1 - (lf - 0.35) / 0.65); kk = kk * kk * (3 - 2 * kk) * 0.45; ux = x + (an.tx - an.fx) * kk; uy = y + (an.ty - an.fy) * kk; } }
        else if (an && an.pts) { var pp = pathPos(an, x, y, now); if (pp[2] >= 1) delete anims[top.id]; else { ux = pp[0]; uy = pp[1]; } }
        else if (an) { var f = (now - an.t0) / an.dur; if (f >= 1) delete anims[top.id]; else { f = f * f * (3 - 2 * f); ux = an.fx + (an.tx - an.fx) * f; uy = an.fy + (an.ty - an.fy) * f; } }
        var up = worldOf(ux, uy);
        if (c) up = [up[0] + 10, up[1] + 5];
        if (U[top.type].mother) {                // a pulsing ring of light on the ground under the Visitors' ship
          var pul = calmFx ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var mg = ctx.createRadialGradient(up[0], up[1], 2, up[0], up[1], 30); mg.addColorStop(0, 'rgba(120,240,255,' + (0.35 + 0.25 * pul) + ')'); mg.addColorStop(1, 'rgba(80,200,255,0)');
          ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(up[0], up[1], 30, 15, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(160,250,255,' + (0.4 + 0.4 * pul) + ')'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(up[0], up[1], 18 + 8 * pul, 9 + 4 * pul, 0, 0, 7); ctx.stroke();
          ctx.restore();
        }
        var isSel = us.indexOf(sel) >= 0;
        if (isSel && top.civ === me) {
          var age = now - (api.waitSince || 0), bounce = Math.abs(Math.sin(now / 260)) * 5, big = age < 900 ? 1 + (900 - age) / 900 : 1;
          ctx.save(); ctx.translate(up[0], up[1] - 50 - bounce); ctx.scale(big, big);
          ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = 'rgba(40,24,0,.85)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(6, -9); ctx.lineTo(6, -2); ctx.lineTo(10, -2); ctx.lineTo(0, 8); ctx.lineTo(-10, -2); ctx.lineTo(-6, -2); ctx.closePath();
          ctx.fill(); ctx.stroke(); ctx.restore();
          if (age < 900) { ctx.strokeStyle = 'rgba(255,211,77,' + (1 - age / 900) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(up[0], up[1] + 5, 16 + age / 25, 6.5 + age / 60, 0, 0, 7); ctx.stroke(); }
        }
        if (top.civ === me && me >= 0) {   // green ring: moves left; red ring: no moves left
          var mvUnit = isSel ? sel : top, ok = mvUnit.mv > 0, pul = isSel ? 0.5 + 0.5 * Math.sin(now / 220) : 0;
          ctx.fillStyle = ok ? 'rgba(70,210,90,' + (isSel ? 0.30 + pul * 0.15 : 0.22) + ')' : 'rgba(225,60,50,' + (isSel ? 0.30 + pul * 0.15 : 0.22) + ')';
          ctx.beginPath(); ctx.ellipse(up[0], up[1] + 5, 16 + pul * 2, 6.5 + pul, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = ok ? 'rgba(90,235,110,' + (isSel ? 0.75 + pul * 0.25 : 0.7) + ')' : 'rgba(240,80,70,' + (isSel ? 0.75 + pul * 0.25 : 0.7) + ')';
          ctx.lineWidth = isSel ? 2.4 : 1.5;
          ctx.beginPath(); ctx.ellipse(up[0], up[1] + 5, 16 + pul * 2, 6.5 + pul, 0, 0, 7); ctx.stroke();
        } else if (isSel) {
          var pulse = 0.5 + 0.5 * Math.sin(now / 220);
          ctx.strokeStyle = 'rgba(255,240,170,' + (0.5 + pulse * 0.5) + ')'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(up[0], up[1] + 5, 15 + pulse * 2, 6 + pulse, 0, 0, 7); ctx.stroke();
        }
        // a shadow on the ground, a slight rise and fall while waiting, and a step in the stride while marching
        var bob = 0, anw = anims[top.id];
        if (anw && !anw.lunge) { var fw0 = Math.min(1, (now - anw.t0) / anw.dur); bob = Math.abs(Math.sin(fw0 * Math.PI * 3)) * 2.4; }
        else if (waterAnim && !top.fort && !top.sentry && !E.isShip(top)) bob = (Math.sin(now / 560 + top.id * 1.7) + 1) * 0.55;
        else if (waterAnim && E.isShip(top)) bob = (Math.sin(now / 800 + top.id) + 1) * 0.9;
        ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.beginPath(); ctx.ellipse(up[0] + 2, up[1] + 5, 12 - bob * 0.8, 3.8 - bob * 0.25, 0, 0, 7); ctx.fill();
        var upb = [up[0], up[1] - bob];
        if (fc) {
          ctx.globalAlpha = 0.55; ctx.strokeStyle = S.civs[top.civ].color; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(up[0], up[1] + 4, 12, 4.4, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
          fcUnit(ctx, top, upb);
          if (!c && t.fortress) fcBases(ctx, t, p, seen, true);
        } else { var uk = U[top.type].mother ? 1.6 : U[top.type].still ? 1.4 : 1; ctx.drawImage(unitSprite(top.type, S.civs[top.civ].color), upb[0] - 24 * uk, upb[1] - 40 * uk + 4, 48 * uk, 48 * uk); }
        unitBadges(ctx, top, up);
        if (top.fort && !fc) { ctx.fillStyle = '#9b9283'; for (var b = 0; b < 4; b++) { ctx.beginPath(); ctx.ellipse(up[0] - 10 + b * 6.5, up[1] + 9 - Math.abs(b - 1.5) * 0.8, 3.6, 2, 0, 0, 7); ctx.fill(); } }
        var wkr = us.filter(function (u) { return u.job; })[0];
        labels.push({ unit: top, n: us.length, at: up, job: wkr ? (t.jp ? t.jp.n / E.jobTime(t.jp.k, t.t, t) : 0) : null, left: wkr && wkr.civ === me ? E.jobLeft(wkr) : null });
      }
    }
    // weather: a few storm fronts each turn, with clouds and rain (or snow in winter far from the equator)
    if (!flatOn) { drawWeather(ctx, S, exp, wx0, wx1, wy0, wy1, now); drawWildlife(ctx, S, list, vis, now, z); } else WX.live = false;
    drawScars(ctx, S, exp, vis, now, wx0, wx1, wy0, wy1);
    if (!flatOn) drawTraffic(ctx, S, exp, vis, now, z, wx0, wx1, wy0, wy1);
    if (!PHOTO.hide) { drawEmpireNames(ctx, S, exp, z, wx0, wx1, wy0, wy1); drawRegionNames(ctx, S, exp, z, wx0, wx1, wy0, wy1); drawBattleNames(ctx, S, exp, z, wx0, wx1, wy0, wy1); }
    drawEditorMarks(ctx, S);
    if (!flatOn) drawCelebrations(ctx, S, exp, vis, now, z, wx0, wx1, wy0, wy1);
    // a gentle day and night: most turns are day; dusk, night and dawn come round every eight turns
    var dn = PHOTO.dn != null ? PHOTO.dn : dayNight && st.showBuild ? S.turn % 8 : 0;
    if (dn >= 5) {
      ctx.fillStyle = dn === 5 ? 'rgba(255,128,48,.09)' : dn === 6 ? 'rgba(16,26,70,.26)' : 'rgba(255,196,150,.07)';
      ctx.fillRect(wx0 - 20, wy0 - 20, wx1 - wx0 + 40, wy1 - wy0 + 40);
      if (dn !== 7) {                     // lamps and lit windows: oil lamps early, electric light later
        ctx.globalCompositeOperation = 'lighter';
        if (dn === 6) drawNightSky(ctx, S, list, exp, calmFx ? 0 : now);
        labels.forEach(function (L) {
          if (!L.civ && L.civ !== 0 || L.unit || L.nw || L.size == null) return;
          var lp = worldOf(L.x, L.y), lera = E.eraOf(S.civs[L.civ]), lr = 10 + Math.min(16, L.size) * 1.2 + (lera >= 5 ? 8 : 0);
          var lg = ctx.createRadialGradient(lp[0], lp[1] - 8, 1, lp[0], lp[1] - 8, lr);
          lg.addColorStop(0, lera >= 5 ? 'rgba(255,236,170,.55)' : 'rgba(255,190,90,.42)'); lg.addColorStop(1, 'rgba(255,170,60,0)');
          ctx.fillStyle = lg; ctx.fillRect(lp[0] - lr, lp[1] - 8 - lr, lr * 2, lr * 2);
          if (!fc) {                     // the city's own windows and doorways
            var lcs = citySprite(L.size, lera, E.hasWalls(L), S.civs[L.civ].color, !!L.b.palace, CULTURE[S.civs[L.civ].name]);
            if (lcs.lights) { ctx.globalAlpha = 0.8; ctx.drawImage(lcs.lights, lp[0] - 40, lp[1] - 72, 80, 96); ctx.globalAlpha = 1; }
          } else {
            var lsk = skylineSprite(L.size, lera); if (lsk && lsk.lights) { ctx.globalAlpha = 0.8; ctx.drawImage(lsk.lights, lp[0] - 56, lp[1] - 112, 112, 132); ctx.globalAlpha = 1; }
            var wr = prng(L.id * 977 + 3), nwin = Math.min(14, 3 + L.size);
            ctx.fillStyle = lera >= 5 ? 'rgba(255,244,200,.9)' : 'rgba(255,200,110,.85)';
            for (var wi = 0; wi < nwin; wi++) ctx.fillRect(lp[0] - 18 + wr() * 36, lp[1] - 6 - wr() * 22, 1.1, 1.1);
          }
        });
        // street lamps along roads and railways near cities, once there is gas or electric light
        for (var lk = 0; lk < list.length; lk++) {
          var li = list[lk], lt = S.tiles[li]; if (!(lt.road || lt.rail) || (vis && !vis[li])) continue;
          var lo = lt.own >= 0 ? E.cityById(lt.own) : null; if (!lo || E.eraOf(S.civs[lo.civ]) < 4 || E.dist(lo.x, lo.y, LX[lk], LY[lk]) > 2) continue;
          var lq = worldOf(LX[lk], LY[lk]), lr2 = prng(li * 31 + 7);
          for (var lm = 0; lm < 3; lm++) { var lx2 = lq[0] - 14 + lm * 14 + lr2() * 4, ly2 = lq[1] - 3 + lr2() * 4; var lg2 = ctx.createRadialGradient(lx2, ly2, 0.5, lx2, ly2, 6); lg2.addColorStop(0, 'rgba(255,214,140,.55)'); lg2.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = lg2; ctx.fillRect(lx2 - 6, ly2 - 6, 12, 12); }
        }
        // lanterns on ships, and the beam of the Lighthouse sweeping the sea
        S.units.forEach(function (su) {
          if (!E.isShip(su) || su.on) return; var si = E.idx(su.x, su.y); if (vis && !vis[si] && su.civ !== me) return;
          var sp = worldOf(su.x, su.y); if (sp[0] < wx0 || sp[0] > wx1 || sp[1] < wy0 || sp[1] > wy1) return;
          var sg = ctx.createRadialGradient(sp[0], sp[1] - 6, 0.5, sp[0], sp[1] - 6, 7); sg.addColorStop(0, 'rgba(255,220,150,.7)'); sg.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = sg; ctx.fillRect(sp[0] - 7, sp[1] - 13, 14, 14);
        });
        var lhc = S.wonders.lighthouse != null && S.wonders.lighthouse >= 0 ? E.cityById(S.wonders.lighthouse) : null;
        if (lhc && (!exp || exp[E.idx(lhc.x, lhc.y)])) {
          var hp0 = worldOf(lhc.x, lhc.y), ang = (now / 2600) % (Math.PI * 2);
          ctx.fillStyle = 'rgba(255,236,170,.16)'; ctx.beginPath(); ctx.moveTo(hp0[0], hp0[1] - 20); ctx.arc(hp0[0], hp0[1] - 20, 230, ang - 0.09, ang + 0.09); ctx.closePath(); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // pass 3: labels, bars, effects
    if (st.battle) {                         // the odds above the target, over the units
      var bq = worldOf(st.battle.x, st.battle.y), bqp = st.battle.p, bqc = st.battle.ranged ? '#ffb347' : bqp >= 0.7 ? cbc('good', '#6fcf6a') : bqp >= 0.4 ? cbc('mid', '#e8c24a') : cbc('bad', '#e0543e');
      var lbl = st.battle.ranged ? '-' + st.battle.dmg.toFixed(1) : Math.round(bqp * 100) + '%';
      ctx.save(); ctx.font = '800 15px sans-serif'; var lw = ctx.measureText(lbl).width + 16, by0 = bq[1] - 62;
      ctx.fillStyle = 'rgba(14,16,14,.94)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bq[0] - lw / 2, by0, lw, 22, 11); else ctx.rect(bq[0] - lw / 2, by0, lw, 22); ctx.fill();
      ctx.strokeStyle = bqc; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = bqc; ctx.textAlign = 'center'; ctx.fillText(lbl, bq[0], by0 + 16); ctx.restore();
    }
    ctx.textBaseline = 'middle';
    labels.forEach(function (L) {
      if (PHOTO.hide) return;
      if (L.nw) {
        if (z < 0.8) return;
        ctx.font = 'italic 700 8px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        var nn = RULES.NATURAL[L.nw].name, nw = ctx.measureText(nn).width + 10;
        ctx.fillStyle = 'rgba(30,24,10,.72)'; ctx.fillRect(L.at[0] - nw / 2, L.at[1] - 6, nw, 12);
        ctx.fillStyle = '#ffe7a0'; ctx.fillText(nn, L.at[0], L.at[1] + 3);
        return;
      }
      if (L.unit) {
        var u = L.unit, at = L.at, hp = u.hp / 10;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(at[0] - 9, at[1] - 35, 18, 3.4);
        ctx.fillStyle = hp > 0.6 ? '#7ed36b' : hp > 0.3 ? '#f0c040' : '#ec5a3c'; ctx.fillRect(at[0] - 8.5, at[1] - 34.5, 17 * hp, 2.4);
        if (u.vet) { ctx.fillStyle = '#ffd34d'; ctx.font = '700 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', at[0] + 13, at[1] - 33.5); }
        if (u.corps) {      // a corps wears two chevrons, an army three
          ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
          for (var ch = 0; ch <= u.corps; ch++) { var cy0 = at[1] - 30 + ch * 3.4; ctx.beginPath(); ctx.moveTo(at[0] - 18, cy0 - 2); ctx.lineTo(at[0] - 14.5, cy0 + 0.6); ctx.lineTo(at[0] - 11, cy0 - 2); ctx.stroke(); }
          ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.5;
          for (var ch2 = 0; ch2 <= u.corps; ch2++) { var cy1 = at[1] - 30 + ch2 * 3.4; ctx.beginPath(); ctx.moveTo(at[0] - 18, cy1 - 2); ctx.lineTo(at[0] - 14.5, cy1 + 0.6); ctx.lineTo(at[0] - 11, cy1 - 2); ctx.stroke(); }
        }
        var npr = u.pr ? u.pr.filter(function (p) { return p !== 'veteran'; }).length : 0;
        if (npr) { ctx.fillStyle = '#ffd34d'; for (var pi = 0; pi < Math.min(npr, 5); pi++) ctx.fillRect(at[0] - 8.5 + pi * 3.6, at[1] - 38.6, 2.6, 2.2); }
        if (Engine.S.civs[u.civ].human && Engine.promoPending(u)) { ctx.fillStyle = '#7ed36b'; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('\u2191', at[0] + 13, at[1] - 25); }
        if (u.pirate) jollyRoger(ctx, at[0] + 4, at[1] - 44, 0.9);
        if (u.type === 'gadmiral') {     // the admiral's flag: a gold pennant, and the reach of the admiral's command
          ctx.strokeStyle = 'rgba(255,211,77,.5)'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); dia(ctx, at[0], at[1] - 4, 100, 50); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(at[0] + 2, at[1] - 44); ctx.lineTo(at[0] + 12, at[1] - 41); ctx.lineTo(at[0] + 2, at[1] - 38); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(at[0] + 2, at[1] - 45); ctx.lineTo(at[0] + 2, at[1] - 30); ctx.stroke();
        }
        if (u.type === 'ggeneral') { ctx.strokeStyle = 'rgba(255,211,77,.55)'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); dia(ctx, at[0], at[1] - 4, 100, 50); ctx.stroke(); ctx.setLineDash([]); }
        if (L.job != null) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(at[0] - 9, at[1] - 31, 18, 3); ctx.fillStyle = '#d8b76a'; ctx.fillRect(at[0] - 8.5, at[1] - 30.5, 17 * Math.max(0.08, L.job), 2);
          if (L.left != null) { ctx.fillStyle = 'rgba(20,16,8,.85)'; circ(ctx, at[0] + 14, at[1] - 30, 6.5); ctx.fill(); ctx.strokeStyle = '#d8b76a'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#ffe7a8'; ctx.font = '700 8.5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(L.left, at[0] + 14, at[1] - 27); } }
        if (L.n > 1) { ctx.fillStyle = '#10161c'; circ(ctx, at[0] - 13, at[1] - 33, 4.4); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 6.5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(L.n, at[0] - 13, at[1] - 32.8); }
        return;
      }
      var c = L, cv = S.civs[c.civ], p = worldOf(c.x, c.y);
      ctx.font = '700 9.5px "Alegreya Sans", system-ui, sans-serif';
      var label = c.name, w = ctx.measureText(label).width + 22, X0 = p[0] - w / 2, Y0 = p[1] + 15;
      ctx.fillStyle = 'rgba(12,16,20,.55)'; rrect(ctx, X0 + 1, Y0 + 1.5, w, 13, 6.5); ctx.fill();
      ctx.fillStyle = cv.color; rrect(ctx, X0, Y0, w, 13, 6.5); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.35)'; circ(ctx, X0 + 7, Y0 + 6.5, 5.4); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '800 8px "Alegreya Sans", system-ui, sans-serif'; ctx.fillText(c.size, X0 + 7, Y0 + 6.8);
      ctx.fillStyle = lum(cv.color) > 0.62 ? '#1d1a16' : '#fff'; ctx.textAlign = 'left'; ctx.font = '700 9.5px "Alegreya Sans", system-ui, sans-serif';
      ctx.fillText(label, X0 + 14.5, Y0 + 7);
      if (c.b.palace && cv.fl) drawFlag(ctx, X0 + w + (c.rel != null && S.rels && S.rels[c.rel] ? 13 : 2), Y0 + 3, 11, 7, cv.fl, cv.color);   // the capital flies the flag
      if (c.rel != null && S.rels && S.rels[c.rel]) { var rr0 = S.rels[c.rel]; ctx.drawImage(relGlyph(rr0.glyph, rr0.color, 28), X0 + w - 3, Y0 - 1, 14, 14); }
      if (c.loy != null && c.loy < 95 && !cv.cs && !cv.barb) {
        var lf = Math.max(0, c.loy) / 100;
        ctx.fillStyle = 'rgba(12,16,20,.7)'; ctx.fillRect(X0 + 6, Y0 + 13.5, w - 12, 3);
        ctx.fillStyle = c.loy < 30 ? '#ec5a3c' : c.loy < 60 ? '#f0b040' : '#7ed36b'; ctx.fillRect(X0 + 6.5, Y0 + 14, (w - 13) * lf, 2);
      }
      var gk0 = Engine.gvrAt ? Engine.gvrAt(c) : null;
      if (gk0) { var G0 = RULES.GOVERNORS[gk0]; ctx.fillStyle = 'rgba(12,16,20,.8)'; circ(ctx, X0 - 5, Y0 + 6.5, 5.6); ctx.fill(); ctx.fillStyle = G0.color; ctx.font = '700 7.5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(G0.icon, X0 - 5, Y0 + 9.2); }
      if (c.civ !== me) {   // whose city is it?
        ctx.font = '700 7px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        var nn = cv.barb ? 'Barbarians' : cv.cs ? RULES.CS.TYPES[cv.cs.type].name + ' city-state' + (me >= 0 && S.civs[me] && S.civs[me].met[cv.id] ? ' \u00b7 ' + ({ ally: 'your ally', friend: 'friend', angry: 'angry', war: 'at war', neutral: 'neutral' })[E.csStatus(cv, me)] : '') : cv.name + (Engine.nickOf && Engine.nickOf(c) ? ' \u00b7 ' + Engine.nickOf(c) : ''), nw = ctx.measureText(nn).width + 8;
        ctx.fillStyle = 'rgba(12,16,20,.78)'; rrect(ctx, p[0] - nw / 2, Y0 - 9.5, nw, 9, 4.5); ctx.fill();
        ctx.fillStyle = '#f3ead4'; ctx.fillText(nn, p[0], Y0 - 4.8);
      } else if (Engine.nickOf) {      // what your city is known for
        var nick = Engine.nickOf(c);
        if (nick) { ctx.font = 'italic 600 7.5px Georgia, serif'; ctx.textAlign = 'center'; var nkw = ctx.measureText(nick).width + 10;
          ctx.fillStyle = 'rgba(12,16,20,.7)'; rrect(ctx, p[0] - nkw / 2, Y0 - 9.5, nkw, 9, 4.5); ctx.fill(); ctx.fillStyle = '#f0d28a'; ctx.fillText(nick, p[0], Y0 - 4.8); }
      }
      var warn = c.riot ? 'In disorder' : (c.civ === me && st.unrest && st.unrest(c)) ? 'Riots next turn' : null;
      if (warn) {
        ctx.font = '700 7.5px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        var ww = ctx.measureText(warn).width + 10;
        ctx.fillStyle = c.riot ? '#c8432b' : '#c98a1e'; rrect(ctx, p[0] - ww / 2, Y0 + 14.5, ww, 10, 5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(warn, p[0], Y0 + 19.8);
      } else if (c.civ === me && c.build && st.showBuild) {
        var turnsLeft = st.turnsFor ? st.turnsFor(c) : '';
        ctx.font = '600 7.5px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        var bt = E.itemName(c.build) + (turnsLeft ? ' · ' + turnsLeft : '');
        var bw = ctx.measureText(bt).width + 10;
        ctx.fillStyle = 'rgba(16,22,28,.78)'; rrect(ctx, p[0] - bw / 2, Y0 + 14.5, bw, 10, 5); ctx.fill();
        ctx.fillStyle = '#efe7d6'; ctx.fillText(bt, p[0], Y0 + 19.8);
      }
    });
    effects = effects.filter(function (fx) {
      var f = (now - fx.t0) / fx.dur; if (f >= 1) return false; if (f < 0) return true;
      var p = worldOf(fx.x, fx.y);
      if (fx.k === 'volley') {     // arrows or shells arcing from the shooter to the target
        var v0 = worldOf(fx.fx, fx.fy), dd0 = Math.hypot(p[0] - v0[0], p[1] - v0[1]);
        for (var ar = 0; ar < 5; ar++) {
          var fa = (f - ar * 0.06) / 0.62; if (fa < 0 || fa > 1) continue;
          var ax = v0[0] + (p[0] - v0[0]) * fa + (ar - 2) * 3, ay = v0[1] - 14 + (p[1] - v0[1]) * fa - Math.sin(fa * Math.PI) * (18 + dd0 * 0.35) + (ar % 2) * 2;
          ctx.fillStyle = '#fff1c2'; circ(ctx, ax, ay, 1.8); ctx.fill();
          ctx.strokeStyle = 'rgba(255,241,194,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - (p[0] - v0[0]) * 0.05, ay + 3); ctx.stroke();
        }
        if (f > 0.62) { ctx.globalAlpha = Math.max(0, 1 - (f - 0.62) / 0.38); ctx.fillStyle = '#ffd36a'; for (var sp2 = 0; sp2 < 7; sp2++) { var a3 = sp2 / 7 * 6.283, r3 = 4 + (f - 0.62) * 40; circ(ctx, p[0] + Math.cos(a3) * r3, p[1] - 10 + Math.sin(a3) * r3 * 0.6, 1.3); ctx.fill(); } ctx.globalAlpha = 1; }
      } else if (fx.k === 'clash') {
        var q0 = worldOf(fx.fx, fx.fy), mx = q0[0] + (p[0] - q0[0]) * 0.72, my = q0[1] + (p[1] - q0[1]) * 0.72 - 14, hit = Math.max(0, Math.min(1, (f - 0.18) / 0.3));
        if (f < 0.4) { ctx.globalAlpha = 0.5 * (1 - f / 0.4); ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(q0[0], q0[1] - 14); ctx.lineTo(mx, my); ctx.stroke(); }
        if (hit > 0 && f < 0.75) {
          var a = 1 - Math.max(0, (f - 0.45) / 0.3); ctx.globalAlpha = Math.max(0, a);
          ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2.2; var sw = 9 * (0.6 + hit * 0.4);
          ctx.beginPath(); ctx.moveTo(mx - sw, my - sw); ctx.lineTo(mx + sw, my + sw); ctx.moveTo(mx + sw, my - sw); ctx.lineTo(mx - sw, my + sw); ctx.stroke();
          ctx.fillStyle = '#ffd36a'; for (var sp = 0; sp < 9; sp++) { var an2 = sp / 9 * Math.PI * 2 + fx.t0, rr = 4 + hit * 16; circ(ctx, mx + Math.cos(an2) * rr, my + Math.sin(an2) * rr * 0.7, 1.4); ctx.fill(); }
          var gl = ctx.createRadialGradient(mx, my, 1, mx, my, 18); gl.addColorStop(0, 'rgba(255,240,190,.9)'); gl.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = gl; ctx.fillRect(mx - 18, my - 18, 36, 36);
        }
        ctx.globalAlpha = 1;
      } else if (fx.k === 'boom') {
        for (var n = 0; n < 3; n++) { var ff = Math.max(0, f - n * 0.12); ctx.globalAlpha = Math.max(0, 1 - ff * 1.3); ctx.fillStyle = n === 0 ? '#fff0b0' : n === 1 ? '#ff9a3c' : '#c8432b'; circ(ctx, p[0] + (n - 1) * 5, p[1] - 10 - n * 3, 4 + ff * 18); ctx.fill(); }
        ctx.globalAlpha = Math.max(0, 0.6 - f * 0.6); ctx.fillStyle = '#6b6560'; circ(ctx, p[0], p[1] - 18 - f * 14, 6 + f * 12); ctx.fill(); ctx.globalAlpha = 1;
      } else if (fx.k === 'nuke') {      // a blinding flash, a shock ring, then a rising mushroom cloud
        if (f < 0.12) { ctx.globalAlpha = 1 - f / 0.12; ctx.fillStyle = '#fffbe8'; ctx.fillRect(p[0] - 900, p[1] - 600, 1800, 1200); ctx.globalAlpha = 1; }
        ctx.globalAlpha = Math.max(0, 1 - f * 1.6); ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p[0], p[1], 20 + f * 220, 10 + f * 110, 0, 0, 7); ctx.stroke();
        var rise = Math.min(1, f * 1.6), fadeN = f > 0.7 ? (1 - f) / 0.3 : 1, cy0 = p[1] - 10 - rise * 70;
        ctx.globalAlpha = 0.85 * fadeN; ctx.fillStyle = '#8a6a50'; ctx.fillRect(p[0] - 7, cy0, 14, p[1] - cy0);
        var mg = ctx.createRadialGradient(p[0], cy0, 4, p[0], cy0, 44); mg.addColorStop(0, '#ffcf7a'); mg.addColorStop(0.45, '#c86a3a'); mg.addColorStop(1, 'rgba(70,50,40,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(p[0], cy0, 30 + rise * 18, 18 + rise * 8, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      } else if (fx.k === 'glory') {     // a wonder is finished: a golden glow, rising light and fireworks over the city
        var fade = f < 0.15 ? f / 0.15 : f > 0.8 ? (1 - f) / 0.2 : 1, gg = ctx.createRadialGradient(p[0], p[1] - 10, 2, p[0], p[1] - 10, 70);
        gg.addColorStop(0, 'rgba(255,226,140,' + 0.75 * fade + ')'); gg.addColorStop(1, 'rgba(255,200,100,0)');
        ctx.fillStyle = gg; ctx.fillRect(p[0] - 80, p[1] - 90, 160, 160);
        ctx.globalAlpha = 0.35 * fade; ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.moveTo(p[0] - 10, p[1]); ctx.lineTo(p[0] - 3, p[1] - 160); ctx.lineTo(p[0] + 3, p[1] - 160); ctx.lineTo(p[0] + 10, p[1]); ctx.fill();
        if (!calmFx) for (var b = 0; b < 5; b++) {
          var bt0 = 0.12 + b * 0.13, bf = (f - bt0) / 0.35; if (bf < 0 || bf > 1) continue;
          var bx = p[0] + Math.sin(b * 2.4) * 44, by = p[1] - 70 - Math.cos(b * 1.7) * 22, cols = ['#ffd34d', '#ff7a6b', '#7ad0ff', '#b8ff8a', '#ff9fe0'];
          ctx.globalAlpha = Math.max(0, 1 - bf); ctx.fillStyle = cols[b];
          for (var sp = 0; sp < 12; sp++) { var an = sp / 12 * Math.PI * 2; circ(ctx, bx + Math.cos(an) * bf * 26, by + Math.sin(an) * bf * 26 + bf * bf * 10, 1.8); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = Math.min(1, (1 - f) * 2.2); ctx.font = '800 11px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,12,16,.85)'; ctx.strokeText(fx.text, p[0], p[1] - 40 - f * 22);
        ctx.fillStyle = fx.col || '#fff'; ctx.fillText(fx.text, p[0], p[1] - 40 - f * 22); ctx.globalAlpha = 1;
      }
      return true;
    });
  }


  function parkSign(ctx, x, y) {
    ctx.save();
    ctx.strokeStyle = '#4a3624'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.stroke();
    ctx.fillStyle = '#2f6a3a'; ctx.strokeStyle = '#e9dfbf'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.rect(x - 6, y - 17, 12, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e9dfbf'; ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 3.2, y - 11.5); ctx.lineTo(x - 3.2, y - 11.5); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 0.6, y - 11.5, 1.2, 2);
    ctx.restore();
  }

  /* ---------- aids drawn on the map: reach, ranges, the land a new city would claim, pins, pollution,
     overlays for religion, loyalty, mood, trade and pollution, grid lines and the flat map ---------- */
  var animSpeed = 1, gridOn = false, flatOn = false, borderPat = false;
  /* colour-blind-safe colours (Okabe-Ito): yields and the good / middling / bad scales of the map overlays */
  var cbSafe = false, CBC = { food: '#2ec4a0', prod: '#E69F00', trade: '#F0E442', good: '#56B4E9', mid: '#F0E442', bad: '#D55E00', lux: '#CC79A7', strat: '#E69F00' };
  function cbc(k, normal) { return cbSafe ? CBC[k] : normal; }
  function setCbSafe(on) { cbSafe = !!on; }
  var BORDER_PATS = [[], [12, 5], [3, 4], [12, 4, 3, 4], [7, 3, 2, 3, 2, 3], [18, 6], [2, 6], [9, 3, 9, 7], [5, 5], [14, 3, 3, 3, 3, 3]];
  /* the shortest way from canonical b to canonical a on a globe */
  function relD(dx, dy) { var S = Engine.S; if (S && S.topo === 'band') { var P = S.w, k = Math.round((dy - dx) / (2 * P)); dx += k * P; dy -= k * P; } return [dx, dy]; }
  function animPath(id, pts, dur) { if (!pts || pts.length < 2 || animSpeed <= 0) return; anims[id] = { pts: pts, t0: performance.now(), dur: Math.max(120, dur * animSpeed) }; }
  /* where a unit on a multi-step replay is now, relative to the tile it ends on */
  function pathPos(an, x, y, now) {
    var f = Math.min(1, (now - an.t0) / an.dur), n = an.pts.length - 1, s = f * n, i = Math.min(n - 1, Math.floor(s)), t = s - i;
    var a = an.pts[i], b = an.pts[i + 1], end = an.pts[n];
    var da = relD(a[0] - end[0], a[1] - end[1]), db = relD(b[0] - end[0], b[1] - end[1]);
    return [x + da[0] + (db[0] - da[0]) * t, y + da[1] + (db[1] - da[1]) * t, f];
  }
  function tint(ctx, x, y, col, a) { var p = worldOf(x, y); ctx.globalAlpha = a; ctx.fillStyle = col; dia(ctx, p[0], p[1], 64, 32); ctx.fill(); ctx.globalAlpha = 1; }
  function edgeRing(ctx, set, col, w, dash) {
    var E = Engine, NB = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    ctx.strokeStyle = col; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    Object.keys(set).forEach(function (k) {
      var i = +k, x = E.xOf(i), y = E.yOf(i), p = worldOf(x, y);
      for (var q = 0; q < 4; q++) { var X = x + NB[q][0], Y = y + NB[q][1]; if (E.inb(X, Y) && set[E.idx(X, Y)]) continue; var e = EDGE[q]; ctx.moveTo(p[0] + e[0], p[1] + e[1]); ctx.lineTo(p[0] + e[2], p[1] + e[3]); }
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  function drawAids(ctx, st, list, exp) {
    var E = Engine, S = E.S, k;
    // an enemy's reach: where it could stand (orange) and strike (red edge)
    if (st.reach) {
      var stand = {}, strike = {};
      st.reach.strike.forEach(function (i) { strike[i] = 1; if (st.reach.stand.indexOf(i) < 0) tint(ctx, E.xOf(i), E.yOf(i), '#ff3c28', 0.14); });
      st.reach.stand.forEach(function (i) { stand[i] = 1; tint(ctx, E.xOf(i), E.yOf(i), '#ff9a3c', 0.3); });
      edgeRing(ctx, stand, 'rgba(255,170,80,.9)', 1.6);
      edgeRing(ctx, strike, 'rgba(255,70,50,.95)', 2.4, [6, 4]);
    }
    // an aircraft's range: solid ring for this turn, dashed for the most it can fly before landing
    if (st.air) {
      var a = st.air, c0 = worldOf(a.x, a.y);
      [[a.now, 'rgba(120,200,255,.9)', null], [a.max, 'rgba(120,200,255,.55)', [6, 5]]].forEach(function (r) {
        if (r[0] <= 0) return; ctx.strokeStyle = r[1]; ctx.lineWidth = 2; if (r[2]) ctx.setLineDash(r[2]);
        ctx.beginPath(); ctx.moveTo(c0[0], c0[1] - r[0] * 32 - 16); ctx.lineTo(c0[0] + r[0] * 64 + 32, c0[1]); ctx.lineTo(c0[0], c0[1] + r[0] * 32 + 16); ctx.lineTo(c0[0] - r[0] * 64 - 32, c0[1]); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      });
      a.bases.forEach(function (b) { var p = worldOf(b[0], b[1]); ctx.strokeStyle = '#7ee0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p[0], p[1] + 4, 18, 7, 0, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(10,20,30,.8)'; ctx.fillRect(p[0] - 14, p[1] + 9, 28, 11); ctx.fillStyle = '#7ee0ff'; ctx.font = '700 8.5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FUEL', p[0], p[1] + 17.5); });
    }
    // the land a new city would claim
    if (st.found && st.found.length) {
      var fs = {}; st.found.forEach(function (i) { fs[i] = 1; tint(ctx, E.xOf(i), E.yOf(i), '#fff3c4', 0.13); });
      edgeRing(ctx, fs, 'rgba(255,243,196,.95)', 2.2, [6, 4]);
    }
    // pins
    if (st.pins) st.pins.forEach(function (pn) {
      if (exp && !exp[E.idx(pn.x, pn.y)]) return;
      var p = worldOf(pn.x, pn.y);
      ctx.fillStyle = '#e0473a'; ctx.strokeStyle = '#3a0d08'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p[0], p[1] - 6); ctx.bezierCurveTo(p[0] - 9, p[1] - 18, p[0] - 7, p[1] - 30, p[0], p[1] - 30); ctx.bezierCurveTo(p[0] + 7, p[1] - 30, p[0] + 9, p[1] - 18, p[0], p[1] - 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; circ(ctx, p[0], p[1] - 23, 2.6); ctx.fill();
      ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; var tw = ctx.measureText(pn.text).width + 10;
      ctx.fillStyle = 'rgba(40,14,10,.85)'; ctx.fillRect(p[0] - tw / 2, p[1] - 46, tw, 15); ctx.fillStyle = '#ffe6de'; ctx.fillText(pn.text, p[0], p[1] - 35);
    });
  }
  /* pollution stands out: a dark sludge over whatever is built there, a drifting smog and a hazard badge */
  function drawPollution(ctx, p, seen, now, x, y) {
    ctx.globalAlpha = seen ? 0.78 : 0.4;
    ctx.fillStyle = '#2b2416';
    for (var q = 0; q < 6; q++) { ctx.beginPath(); ctx.ellipse(p[0] - 16 + (q * 37 % 30), p[1] - 7 + (q * 23 % 14), 7.5, 3.2, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#5a6a2a'; for (q = 0; q < 4; q++) { ctx.beginPath(); ctx.ellipse(p[0] - 11 + (q * 29 % 24), p[1] - 4 + (q * 17 % 9), 3, 1.3, 0, 0, 7); ctx.fill(); }
    var drift = waterAnim ? Math.sin(now / 1400 + x * 1.3 + y) * 4 : 0;
    for (q = 0; q < 3; q++) {
      var gx = p[0] - 10 + q * 10 + drift, gy = p[1] - 20 - q * 3, g = ctx.createRadialGradient(gx, gy, 1, gx, gy, 13);
      g.addColorStop(0, seen ? 'rgba(96,88,60,.75)' : 'rgba(96,88,60,.35)'); g.addColorStop(1, 'rgba(96,88,60,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(gx - 13, gy - 13, 26, 26);
    }
    ctx.globalAlpha = seen ? 1 : 0.6;
    ctx.fillStyle = '#f2c230'; ctx.strokeStyle = '#2b1f05'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(p[0] + 18, p[1] - 30); ctx.lineTo(p[0] + 26, p[1] - 16); ctx.lineTo(p[0] + 10, p[1] - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b1f05'; ctx.fillRect(p[0] + 17.3, p[1] - 26.5, 1.4, 6); ctx.fillRect(p[0] + 17.3, p[1] - 19.3, 1.4, 1.5);
    ctx.globalAlpha = 1;
  }
  /* health bars and promotion pips under a unit */
  function unitBadges(ctx, u, up) {
    var mil = U[u.type].a > 0 || U[u.type].d > 1;
    if (u.hp < 10) {
      var w = 22, f = u.hp / 10, col = f > 0.6 ? '#79d36b' : f > 0.3 ? '#f0c040' : '#ec5a44';
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(up[0] - w / 2 - 1, up[1] + 12, w + 2, 4.4);
      ctx.fillStyle = col; ctx.fillRect(up[0] - w / 2, up[1] + 13, w * f, 2.4);
    }
    if (u.corps) {   // corps II, army III: a small banner beside the unit
      var tx = u.corps === 2 ? 'III' : 'II'; ctx.font = '800 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#2b1f05'; ctx.fillRect(up[0] - 22, up[1] - 8, 14, 11); ctx.fillStyle = '#ffd34d'; ctx.fillText(tx, up[0] - 15, up[1] + 1);
    }
    if (u.nosup) { ctx.fillStyle = '#c0392b'; circ(ctx, up[0] + 16, up[1] - 2, 5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', up[0] + 16, up[1] + 1); }
    var n = (u.pr || []).length + (u.vet && !(u.pr || []).length ? 1 : 0);
    if (mil && n) for (var i = 0; i < Math.min(5, n); i++) { var px = up[0] - (Math.min(5, n) - 1) * 3.5 + i * 7, py = up[1] + 20; ctx.fillStyle = '#2b1f05'; circ(ctx, px, py, 2.6); ctx.fill(); ctx.fillStyle = '#ffd34d'; circ(ctx, px, py, 1.8); ctx.fill(); }
  }
  /* overlays for religion, loyalty, mood, trade routes and pollution */
  function drawOverlay2(ctx, st, list, exp) {
    var E = Engine, S = E.S, m = st.overlay.mode, k;
    if (m === 'routes') {
      (E.routePairs ? E.routePairs() : []).forEach(function (r) {
        if (exp && !exp[E.idx(r.a.x, r.a.y)] && !exp[E.idx(r.b.x, r.b.y)]) return;
        ctx.strokeStyle = r.a.civ === st.me || r.b.civ === st.me ? 'rgba(255,211,77,.9)' : 'rgba(200,190,160,.6)'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]); ctx.lineDashOffset = waterAnim ? -(performance.now() / 90) % 12 : 0;
        ctx.beginPath(); r.path.forEach(function (i, n) { var p = worldOf(E.xOf(i), E.yOf(i)); if (n) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
      });
      return;
    }
    var cache0 = {};
    function cityCol(c) {
      if (cache0[c.id] !== undefined) return cache0[c.id];
      var v = null;
      if (m === 'religion') { var rel = c.rel != null && S.rels && S.rels[c.rel]; v = rel ? [rel.color || '#c8a0ff', 0.4] : null; }
      else if (m === 'loyalty') { var L = c.loy == null ? 100 : c.loy; v = [L >= 75 ? cbc('good', '#6fcf6a') : L >= 40 ? cbc('mid', '#e8c24a') : cbc('bad', '#e0543e'), L >= 75 ? 0.22 : 0.42]; }
      else if (m === 'mood') { var h = E.happiness(c); v = [c.riot || h.disorder ? cbc('bad', '#e0543e') : h.happy > h.unhappy ? cbc('good', '#ffd34d') : h.unhappy > h.happy ? cbc('mid', '#e8a24a') : '#9ab8c8', c.riot || h.disorder ? 0.45 : 0.28]; }
      return cache0[c.id] = v;
    }
    for (k = 0; k < list.length; k++) {
      var i = list[k], t = S.tiles[i];
      if (m === 'pollution') {
        if (t.pol) { tint(ctx, LX[k], LY[k], '#c84a2a', 0.5); }
        else if (t.own < 0 || T[t.t].water) { var p0 = worldOf(LX[k], LY[k]); ctx.fillStyle = 'rgba(8,10,12,.35)'; dia(ctx, p0[0], p0[1], 64, 32); ctx.fill(); }
        continue;
      }
      if (t.own < 0) continue;
      var c = E.cityById(t.own); if (!c) continue;
      var cc = cityCol(c); if (cc) tint(ctx, LX[k], LY[k], cc[0], cc[1]);
    }
    // labels on the cities: religion name, loyalty number, mood
    ctx.textAlign = 'center';
    S.cities.forEach(function (c) {
      if (exp && !exp[E.idx(c.x, c.y)]) return;
      var p = worldOf(c.x, c.y), txt = null;
      if (m === 'religion') txt = c.rel != null && S.rels && S.rels[c.rel] ? S.rels[c.rel].name : 'No religion';
      else if (m === 'loyalty') txt = 'Loyalty ' + Math.round(c.loy == null ? 100 : c.loy);
      else if (m === 'mood') { var h = E.happiness(c); txt = c.riot ? 'In disorder' : h.happy + ' happy \u00b7 ' + h.unhappy + ' unhappy'; }
      if (!txt) return;
      ctx.font = '700 11px sans-serif'; var tw = ctx.measureText(txt).width + 10;
      ctx.fillStyle = 'rgba(10,14,12,.85)'; ctx.fillRect(p[0] - tw / 2, p[1] + 40, tw, 15); ctx.fillStyle = '#fff'; ctx.fillText(txt, p[0], p[1] + 51);
    });
    if (m === 'pollution' && S.cstage != null) {
      // (the climate summary is shown in the overlay's notice)
    }
  }
  function drawGrid(ctx, list) {
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (var k = 0; k < list.length; k++) { var p = worldOf(LX[k], LY[k]); ctx.moveTo(p[0], p[1] - 16); ctx.lineTo(p[0] + 32, p[1]); ctx.lineTo(p[0], p[1] + 16); }
    ctx.stroke();
  }

  /* ---------- cached ground ----------
     The ground (terrain, blends, beaches, farms, rivers, the owner's wash) is drawn into blocks of 8x8 tiles
     at a fixed scale and kept. Each frame a block is reused if nothing it shows has changed: a quick
     fingerprint of its tiles and a ring around them (terrain, works, owner, explored and visible) is
     compared, and anything that changes the whole map (a new turn, the art set, the flat view, colours)
     clears the lot. Very close zoom draws straight to the map, where few tiles show anyway. */
  var GC = { key: '', blocks: new Map(), on: true, built: 0 }, GB = 8, GC_MAX = 90;
  var TT_ID = {}; Object.keys(T).forEach(function (k, n) { TT_ID[k] = n + 1; });
  function groundScale(zd) {
    if (!GC.on || zd > 2.05) return 0;
    return zd > 1.02 ? 2 : zd > 0.51 ? 1 : 0.5;
  }
  function blockSig(S, bx, by, exp, vis) {
    var E = Engine, h = 2166136261 >>> 0;
    for (var y = by * GB - 1; y <= by * GB + GB; y++) for (var x = bx * GB - 1; x <= bx * GB + GB; x++) {
      if (!E.inb(x, y)) { h = Math.imul(h ^ 7, 16777619); continue; }
      var i = E.idx(x, y), t = S.tiles[i];
      var v = (TT_ID[t.t] | 0) | ((t.v | 0) << 6) | (t.farm ? 1 << 10 : 0) | (t.mine ? 1 << 11 : 0) | (t.river ? 1 << 12 : 0) | (t.deep ? 1 << 13 : 0) | (t.pol ? 1 << 14 : 0) |
        (t.road ? 1 << 15 : 0) | (t.dk ? 1 << 16 : 0) | (t.hut ? 1 << 17 : 0) | (exp && exp[i] ? 1 << 18 : 0) | (!vis || vis[i] ? 1 << 19 : 0) | (t.fortress ? 1 << 20 : 0) | (t.camp ? 1 << 21 : 0);
      h = Math.imul(h ^ v, 16777619); h = Math.imul(h ^ ((t.own + 2) | 0), 16777619);
      if (t.res) h = Math.imul(h ^ (t.res.length * 31 + t.res.charCodeAt(0)), 16777619);
    }
    return h >>> 0;
  }
  function drawGroundCached(ctx, S, list, exp, vis, fc, sc, me, tintA) {
    var E = Engine, cv = S.civs[me] || {}, nt = cv.techs ? Object.keys(cv.techs).length : 0;
    var key = [S.turn, fc ? 1 : 0, flatOn ? 1 : 0, sc, nt, S.civs.map(function (c) { return c.color; }).join(''), S.cities.length, S.w, S.h, me].join('|');
    if (key !== GC.key || GC.S !== S) { GC.blocks.clear(); GC.key = key; GC.S = S; }
    // the blocks the visible tiles fall in, back to front
    var want = {}, order = [];
    for (var k = 0; k < list.length; k++) { var bx = Math.floor(LX[k] / GB), by = Math.floor(LY[k] / GB), bk = bx + ',' + by; if (!want[bk]) { want[bk] = 1; order.push([bx, by]); } }
    order.sort(function (a, b) { return (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]; });
    var W0 = (GB - 1) * 32 + 64 + 64, H0 = (2 * GB - 2) * 16 + 32 + 96;
    order.forEach(function (o) {
      var bx = o[0], by = o[1], bk = bx + ',' + by, sig = blockSig(S, bx, by, exp, vis), b = GC.blocks.get(bk);
      var ox = ((bx * GB) - (by * GB + GB - 1)) * 32 - 64, oy = (bx * GB + by * GB) * 16 - 16 - 64;
      if (!b || b.sig !== sig) {
        var c = b ? b.c : document.createElement('canvas'), w = Math.ceil((2 * GB - 1) * 32 + 128) * sc, h = Math.ceil(H0 * sc);
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        var g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(sc, 0, 0, sc, -ox * sc, -oy * sc);
        var tints = {};
        // tiles in painter's order: back rows first
        for (var s2 = 0; s2 <= 2 * GB - 2; s2++) for (var dx = 0; dx < GB; dx++) {
          var dy = s2 - dx; if (dy < 0 || dy >= GB) continue;
          var x = bx * GB + dx, y = by * GB + dy; if (!E.inb(x, y)) continue;
          var i = E.idx(x, y); if (exp && !exp[i]) continue;
          groundTile(g, S, x, y, i, S.tiles[i], [(x - y) * 32, (x + y) * 16], !vis || vis[i], exp, fc, function (col, p) { (tints[col] = tints[col] || []).push(p[0], p[1]); });
        }
        g.globalAlpha = tintA;
        Object.keys(tints).forEach(function (col) { var l = tints[col]; g.fillStyle = col; g.beginPath(); for (var n = 0; n < l.length; n += 2) { g.moveTo(l[n], l[n + 1] - 16); g.lineTo(l[n] + 32, l[n + 1]); g.lineTo(l[n], l[n + 1] + 16); g.lineTo(l[n] - 32, l[n + 1]); g.closePath(); } g.fill(); });
        g.globalAlpha = 1;
        GC.blocks.delete(bk); b = { c: c, sig: sig }; GC.blocks.set(bk, b); GC.built++;
        while (GC.blocks.size > Math.max(GC_MAX, order.length * 2)) GC.blocks.delete(GC.blocks.keys().next().value);
      } else { GC.blocks.delete(bk); GC.blocks.set(bk, b); }       // keep recently used blocks
      // on a globe the block is shifted by whole turns of the world, like every tile
      var w0 = worldOf(bx * GB, by * GB), shift = w0[0] - (bx * GB - by * GB) * 32;
      ctx.drawImage(b.c, ox + shift, oy, b.c.width / sc, b.c.height / sc);
    });
  }

  /* ---------- strategic view ----------
     Zoomed far out (or with F3), the map becomes a clean political map: each nation's land in its colour with a
     bold border, plain terrain elsewhere, cities as dots sized by population with their names, armies as small
     markers and your pins. The land is kept as one picture, redrawn only when borders, cities or what you have
     explored change; everything on top is drawn each frame at a fixed size on screen. */
  var STRAT_Z = 0.42, STRAT = { on: false };
  var SCOL = { grass: '#5f7f45', plains: '#8a8250', desert: '#b5a272', tundra: '#8b9086', forest: '#3f5e34', hills: '#6f7650', mountains: '#7d7566', ocean: '#1b3f5c', jungle: '#365f2e', swamp: '#4d6150', glacier: '#d4dde0' };
  function strategicOn(z, view) { return STRAT.on || z < ((view && view.stratZ) || STRAT_Z); }
  function stratGeom(S) {
    var band = S.topo === 'band';
    var ox = band ? 32 : S.h * 32 + 32, oy = 16, ww = band ? S.w * 64 + 64 : (S.w + S.h) * 32 + 64, wh = band ? S.h * 16 + 32 : (S.w + S.h) * 16 + 32;
    var ks = Math.min(0.5, 4096 / ww, 4096 / wh);
    return { ox: ox, oy: oy, ww: ww, wh: wh, ks: ks, band: band ? S.w * 64 : 0 };
  }
  function stratBase(S, st) {
    var ne = 0, ex = st.explored; if (ex) for (var e0 = 0; e0 < ex.length; e0++) ne += ex[e0];
    var own = 0; for (var o0 = 0; o0 < S.tiles.length; o0 += 7) own += S.tiles[o0].own + 1;
    var key = S.turn + ':' + ne + ':' + S.cities.length + ':' + own + ':' + S.tiles.length;
    var c = cache.strat;
    if (c && c.key === key && c.S === S) return c;
    var g = stratGeom(S), k = g.ks, cv = document.createElement('canvas');
    cv.width = Math.ceil(g.ww * k); cv.height = Math.ceil(g.wh * k);
    var b = cv.getContext('2d'), mix = {};
    for (var i = 0; i < S.tiles.length; i++) {
      if (ex && !ex[i]) continue;
      var tx = Engine.xOf(i), ty = Engine.yOf(i), t = S.tiles[i], p = worldRaw(tx, ty), X = (p[0] + g.ox) * k, Y = (p[1] + g.oy) * k;
      var water = T[t.t].water, ow = water ? -1 : Engine.tileOwner(tx, ty);
      var col = t.pole ? '#dfe7ea' : water ? (t.deep ? '#16344d' : '#235273') : SCOL[t.t] || '#666';
      if (ow >= 0) { var mk = ow + ':' + t.t; col = mix[mk] || (mix[mk] = mixHex(SCOL[t.t] || '#666', S.civs[ow].color, 0.62)); }
      b.fillStyle = col; b.beginPath();
      b.moveTo(X, Y - 16 * k - 0.6); b.lineTo(X + 32 * k + 0.6, Y); b.lineTo(X, Y + 16 * k + 0.6); b.lineTo(X - 32 * k - 0.6, Y); b.fill();
      if (t.river && !water) { b.strokeStyle = 'rgba(90,160,220,.7)'; b.lineWidth = Math.max(0.6, 3 * k); b.beginPath(); b.moveTo(X - 8 * k, Y); b.lineTo(X + 8 * k, Y); b.stroke(); }
    }
    // borders on top, so neighbouring lands do not paint over them
    for (i = 0; i < S.tiles.length; i++) {
      if (ex && !ex[i]) continue;
      var bx = Engine.xOf(i), by = Engine.yOf(i), bt = S.tiles[i];
      if (T[bt.t].water) continue;
      var bo = Engine.tileOwner(bx, by); if (bo < 0) continue;
      var bp = worldRaw(bx, by), BX = (bp[0] + g.ox) * k, BY = (bp[1] + g.oy) * k;
      b.strokeStyle = S.civs[bo].color; b.lineWidth = Math.max(1.2, 5 * k); b.lineCap = 'round';
      for (var q = 0; q < 4; q++) {
        var NX = bx + [1, 0, -1, 0][q], NY = by + [0, 1, 0, -1][q];
        if (Engine.inb(NX, NY) && Engine.tileOwner(NX, NY) === bo) continue;
        var e = EDGE[q]; b.beginPath(); b.moveTo(BX + e[0] * k * 0.92, BY + e[1] * k * 0.92); b.lineTo(BX + e[2] * k * 0.92, BY + e[3] * k * 0.92); b.stroke();
      }
    }
    c = cache.strat = { key: key, S: S, cv: cv, g: g };
    return c;
  }
  var stratDk = { S: null };
  function drawStrategic(ctx, view, st) {
    var S = Engine.S, z = view.z, W = view.W, H = view.H, base = stratBase(S, st), g = base.g, k = g.ks;
    ctx.fillStyle = '#081016'; ctx.fillRect(view.cx - W / 2 / z - 2, view.cy - H / 2 / z - 2, W / z + 4, H / z + 4);
    ctx.imageSmoothingEnabled = true;
    var offs = [0];
    if (g.band) { var n0 = Math.floor((view.cx - W / 2 / z) / g.band) - 1, n1 = Math.ceil((view.cx + W / 2 / z) / g.band) + 1; offs = []; for (var n = n0; n <= n1; n++) offs.push(n * g.band); }
    offs.forEach(function (o) { ctx.drawImage(base.cv, -g.ox + o, -g.oy, base.cv.width / k, base.cv.height / k); });
    var px = 1 / z, ex = st.explored, vis = st.vis, inView = function (p) { return p[0] > view.cx - W / 2 / z - 60 * px && p[0] < view.cx + W / 2 / z + 60 * px && p[1] > view.cy - H / 2 / z - 30 * px && p[1] < view.cy + H / 2 / z + 30 * px; };
    // armies: one marker per tile you can see, in the owner's colour, bigger for a bigger stack
    var stacks = {};
    S.units.forEach(function (u) {
      if (u.on) return; var i = Engine.idx(u.x, u.y);
      if (vis && !vis[i] && u.civ !== st.me) return;
      var s = stacks[i] || (stacks[i] = { x: u.x, y: u.y, civ: u.civ, n: 0, mil: 0 }); s.n++; if (Engine.isMil(u)) s.mil++;
    });
    Object.keys(stacks).forEach(function (key) {
      var s = stacks[key]; if (Engine.cityAt(s.x, s.y)) return;
      var p = worldOf(s.x, s.y); if (!inView(p)) return;
      var r = (s.mil ? 3 + Math.min(4, s.n) : 2.2) * px;
      ctx.fillStyle = '#0b0b0b'; ctx.fillRect(p[0] - r - px, p[1] - r - px, 2 * r + 2 * px, 2 * r + 2 * px);
      ctx.fillStyle = S.civs[s.civ].color; ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
      if (s.mil && s.n > 1) { ctx.fillStyle = '#fff'; ctx.font = 'bold ' + (9 * px) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.n, p[0], p[1] + 0.5 * px); }
    });
    // districts: their icons, so a city's districts can be told apart from far out
    if (z > 0.12) {
      if (stratDk.S !== S || stratDk.t !== S.turn || stratDk.n !== S.cities.length) { stratDk = { S: S, t: S.turn, n: S.cities.length, list: [] }; for (var di = 0; di < S.tiles.length; di++) if (S.tiles[di].dk) stratDk.list.push(di); }
      var dsz = 20 * px;                                                          // 20 pixels on screen at any zoom
      stratDk.list.forEach(function (i) {
        if (ex && !ex[i]) return; var t = S.tiles[i]; if (!t.dk) return;
        var p = worldOf(Engine.xOf(i), Engine.yOf(i)); if (!inView(p)) return;
        var ic = districtIcon(t.dk, 32); if (ic) ctx.drawImage(ic, p[0] - dsz / 2, p[1] - dsz / 2, dsz, dsz);
      });
    }
    // cities: a dot sized by population, capitals with a ring; names (capitals and big cities first) where they fit
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    var boxes = [];
    S.cities.slice().sort(function (a, b) { return ((b.b && b.b.palace ? 100 : 0) + b.size) - ((a.b && a.b.palace ? 100 : 0) + a.size); }).forEach(function (c) {
      var i = Engine.idx(c.x, c.y); if (ex && !ex[i]) return;
      var p = worldOf(c.x, c.y); if (!inView(p)) return;
      var r = (3 + Math.min(6, c.size / 3)) * px, cap = c.b && c.b.palace;
      ctx.beginPath(); ctx.arc(p[0], p[1], r + 1.6 * px, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fillStyle = S.civs[c.civ].color; ctx.fill();
      if (cap) { ctx.beginPath(); ctx.arc(p[0], p[1], r + 4 * px, 0, Math.PI * 2); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.6 * px; ctx.stroke(); }
      ctx.font = (cap ? 'bold ' : '') + (11.5 * px) + 'px sans-serif';
      var tw = ctx.measureText(c.name).width, bx0 = p[0] - tw / 2 - 3 * px, by0 = p[1] + r + 3 * px, bx1 = bx0 + tw + 6 * px, by1 = by0 + 15 * px;
      var clash = boxes.some(function (q) { return bx0 < q[2] && bx1 > q[0] && by0 < q[3] && by1 > q[1]; });
      if (!clash) {
        boxes.push([bx0, by0, bx1, by1]);
        ctx.fillStyle = 'rgba(8,12,16,.72)'; ctx.fillRect(p[0] - tw / 2 - 3 * px, p[1] + r + 3 * px, tw + 6 * px, 15 * px);
        ctx.fillStyle = '#f3ead4'; ctx.fillText(c.name, p[0], p[1] + r + 4.5 * px);
      }
    });
    drawRegionNames(ctx, S, ex, z, view.cx - W / 2 / z, view.cx + W / 2 / z, view.cy - H / 2 / z, view.cy + H / 2 / z);
    // pins
    (st.pins || []).forEach(function (pn) {
      var p = worldOf(pn.x, pn.y); if (!inView(p)) return;
      ctx.fillStyle = '#e8463a'; ctx.beginPath(); ctx.arc(p[0], p[1] - 9 * px, 4.5 * px, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8463a'; ctx.lineWidth = 1.8 * px; ctx.beginPath(); ctx.moveTo(p[0], p[1] - 5 * px); ctx.lineTo(p[0], p[1]); ctx.stroke();
      ctx.font = 'bold ' + (11 * px) + 'px sans-serif'; ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      var tw2 = ctx.measureText(pn.text).width; ctx.fillStyle = 'rgba(40,8,6,.8)'; ctx.fillRect(p[0] + 7 * px, p[1] - 21 * px, tw2 + 6 * px, 15 * px);
      ctx.fillStyle = '#ffe6dc'; ctx.fillText(pn.text, p[0] + 10 * px, p[1] - 7.5 * px);
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    });
    // the selected unit and the tile under the pointer
    function ring(x, y, col, w) {
      var p = worldOf(x, y); ctx.strokeStyle = col; ctx.lineWidth = w * px; ctx.beginPath();
      ctx.moveTo(p[0], p[1] - 16); ctx.lineTo(p[0] + 32, p[1]); ctx.lineTo(p[0], p[1] + 16); ctx.lineTo(p[0] - 32, p[1]); ctx.closePath(); ctx.stroke();
    }
    if (st.hover) ring(st.hover[0], st.hover[1], 'rgba(255,255,255,.8)', 1.5);
    if (st.sel && st.sel.x != null) { ring(st.sel.x, st.sel.y, '#ffd34d', 2.5); var sp = worldOf(st.sel.x, st.sel.y); ctx.beginPath(); ctx.arc(sp[0], sp[1], 9 * px, 0, Math.PI * 2); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2 * px; ctx.stroke(); }
    if (st.path && st.path.length && st.pathFrom) {
      ctx.strokeStyle = 'rgba(255,211,77,.85)'; ctx.lineWidth = 2 * px; ctx.setLineDash([5 * px, 4 * px]); ctx.beginPath();
      [st.pathFrom].concat(st.path).forEach(function (q, j) { var p = worldOf(q[0], q[1]); if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  /* ---------- minimap ---------- */
  var MINI = { grass: '#6f9a40', plains: '#ad9f55', desert: '#d6c084', tundra: '#9ea493', forest: '#3f6e2d', hills: '#86955a', mountains: '#8a826e', ocean: '#1d4c6e', jungle: '#2f6a25', swamp: '#56705a', glacier: '#e8eef0' };
  function miniGeom(cw, ch) {
    var S = Engine.S;
    if (S.topo === 'band') { var bw = S.w * TW, bh = S.h * 16, bk = Math.min(cw / bw, ch / bh); return { k: bk, ox: (cw - bw * bk) / 2 + 32 * bk, oy: (ch - bh * bk) / 2 + 8 * bk, band: bw }; }
    var ww = (S.w + S.h) * 32, wh = (S.w + S.h) * 16, k = Math.min(cw / ww, ch / wh);
    return { k: k, ox: (cw - ww * k) / 2 + S.h * 32 * k, oy: (ch - wh * k) / 2 + 16 * k };
  }
  /* The minimap: real terrain colours with each nation's land tinted and outlined, kept as an image that is
     redrawn only when the map changes; the view box is drawn on top every time. */
  function mixHex(a, b, f) { var A = rgb(a), B = rgb(b); return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * f) + ',' + Math.round(A[1] + (B[1] - A[1]) * f) + ',' + Math.round(A[2] + (B[2] - A[2]) * f) + ')'; }
  function drawMini(cv, view, st) {
    var S = Engine.S, x = cv.getContext('2d'), cw = cv.width, ch = cv.height, g = miniGeom(cw, ch), k = g.k;
    var ne = 0; if (st.explored) for (var e0 = 0; e0 < st.explored.length; e0++) ne += st.explored[e0] ? 1 : 0;
    var key = S.turn + ':' + ne + ':' + S.cities.length + ':' + S.tiles.length + ':' + cw + 'x' + ch + ':' + (S.topo || '');
    var base = cache.miniBase;
    if (!base || base.key !== key || base.S !== S) {
      base = document.createElement('canvas'); base.width = cw; base.height = ch; base.key = key; base.S = S;
      var b = base.getContext('2d'), pat = b.createPattern(parchment(), 'repeat');
      b.fillStyle = pat; b.fillRect(0, 0, cw, ch); b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(0, 0, cw, ch);
      var mixC = {};
      for (var i = 0; i < S.tiles.length; i++) {
        if (st.explored && !st.explored[i]) continue;
        var tx = Engine.xOf(i), ty = Engine.yOf(i), t = S.tiles[i], p = worldRaw(tx, ty);
        var ow = T[t.t].water ? -1 : Engine.tileOwner(tx, ty), col = t.pole ? '#e8eef0' : T[t.t].water && !t.deep ? '#2f6f92' : MINI[t.t];
        if (ow >= 0) { var mk0 = ow + t.t; col = mixC[mk0] || (mixC[mk0] = mixHex(MINI[t.t], S.civs[ow].color, 0.5)); }
        b.fillStyle = col;
        b.beginPath(); var X = g.ox + p[0] * k, Y = g.oy + p[1] * k;
        b.moveTo(X, Y - 16 * k - 0.5); b.lineTo(X + 32 * k + 0.5, Y); b.lineTo(X, Y + 16 * k + 0.5); b.lineTo(X - 32 * k - 0.5, Y); b.fill();
        if (ow >= 0) {         // the edge of each nation's land
          b.strokeStyle = S.civs[ow].color; b.lineWidth = Math.max(0.8, k * 3);
          for (var q = 0; q < 4; q++) {
            var NX = tx + [1, 0, -1, 0][q], NY = ty + [0, 1, 0, -1][q];
            if (Engine.inb(NX, NY) && Engine.tileOwner(NX, NY) === ow) continue;
            var e = EDGE[q]; b.beginPath(); b.moveTo(X + e[0] * k, Y + e[1] * k); b.lineTo(X + e[2] * k, Y + e[3] * k); b.stroke();
          }
        }
      }
      S.cities.forEach(function (c) {
        var i2 = Engine.idx(c.x, c.y); if (st.explored && !st.explored[i2]) return;
        var p2 = worldRaw(c.x, c.y); b.fillStyle = '#fff'; b.fillRect(g.ox + p2[0] * k - 2, g.oy + p2[1] * k - 2, 4, 4);
        b.fillStyle = S.civs[c.civ].color; b.fillRect(g.ox + p2[0] * k - 1.2, g.oy + p2[1] * k - 1.2, 2.4, 2.4);
      });
      (S.nws || []).forEach(function (w) {
        var i3 = Engine.idx(w.x, w.y); if (st.explored && !st.explored[i3]) return;
        var p3 = worldRaw(w.x, w.y); b.fillStyle = '#2a1f05'; b.fillRect(g.ox + p3[0] * k - 2.5, g.oy + p3[1] * k - 2.5, 5, 5); b.fillStyle = '#ffd34d'; b.fillRect(g.ox + p3[0] * k - 1.5, g.oy + p3[1] * k - 1.5, 3, 3);
      });
      (S.camps || []).forEach(function (i4) {
        if (st.explored && !st.explored[i4]) return;
        var p4 = worldRaw(Engine.xOf(i4), Engine.yOf(i4)); b.fillStyle = '#1a0c08'; b.fillRect(g.ox + p4[0] * k - 2, g.oy + p4[1] * k - 2, 4, 4); b.fillStyle = '#e0573a'; b.fillRect(g.ox + p4[0] * k - 1.2, g.oy + p4[1] * k - 1.2, 2.4, 2.4);
      });
      cache.miniBase = base;
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch); x.drawImage(base, 0, 0);
    (st.pins || []).forEach(function (pn) {      // your map pins
      var pp = worldRaw(pn.x, pn.y), PX = g.ox + pp[0] * k, PY = g.oy + pp[1] * k;
      x.fillStyle = '#1a0605'; x.beginPath(); x.arc(PX, PY - 3, 3.6, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ff5a45'; x.beginPath(); x.arc(PX, PY - 3, 2.4, 0, Math.PI * 2); x.fill();
    });
    // what is out of sight right now is shown a little darker
    var vx0 = view.cx - view.W / 2 / view.z, vy0 = view.cy - view.H / 2 / view.z, vw = view.W / view.z * k, vh = view.H / view.z * k;
    if (g.band) vx0 = ((vx0 % g.band) + g.band) % g.band;
    [0, g.band ? -g.band : null].forEach(function (off) {
      if (off == null) return;
      var X0 = g.ox + (vx0 + off) * k, Y0 = g.oy + vy0 * k;
      x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 3.2; x.strokeRect(X0, Y0, vw, vh);
      x.strokeStyle = '#ffd34d'; x.lineWidth = 1.6; x.strokeRect(X0, Y0, vw, vh);
    });
  }
  function miniToWorld(cv, mx, my) {
    var g = miniGeom(cv.width, cv.height), w = [(mx - g.ox) / g.k, (my - g.oy) / g.k];
    if (g.band) w[0] -= Math.round((w[0] - VCX) / g.band) * g.band;      // stay on the copy of the world we are looking at
    return w;
  }

  function paintUnit(canvas, type, color) {
    var x = canvas.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, canvas.width, canvas.height);
    var fk = 'unit.' + ((U[type] && U[type].art) || type); if (FC.ready && FC.on && FC.spr[fk]) { x.imageSmoothingEnabled = false; x.drawImage(FC.spr[fk], 0, 16, 128, 96); return; }
    x.drawImage(unitSprite(type, color), 0, 0, canvas.width, canvas.height);
  }

  var api = { photo: function (o) { if (o) { if ('dn' in o) PHOTO.dn = o.dn; if ('sea' in o) PHOTO.sea = o.sea; if ('hide' in o) PHOTO.hide = !!o.hide; } return PHOTO; }, leaderLooks: leaderLooks, addLook: addLook, hats: HATS, setCalm: setCalm, calm: function () { return calmFx; }, strat: STRAT, stratZ: STRAT_Z, strategicOn: strategicOn, waitSince: 0, loadArt: loadArt, art: FC, setArt: function (on) { FC.on = !!on; }, draw: draw, pick: pick, worldOf: worldOf, worldRaw: worldRaw, animate: animate, boom: boom, glory: glory, clash: clash, seasonOf: seasonOf, setSeasons: function (on) { seasonsOn = !!on; }, skyline: skyline, audience: audience, floatText: floatText, busy: busy, districtSprite: districtSprite, animPath: animPath, liveLeader: liveLeader, nukeFx: nukeFx, leaderSpeak: leaderSpeak, setSpeed: function (m) { animSpeed = m; }, setGrid: function (on) { gridOn = !!on; }, setRealms: function (on) { realmOn = !!on; }, drawFlag: drawFlag, isRealms: function () { return realmOn; }, setFlat: function (on) { flatOn = !!on; }, setBorderPatterns: function (on) { borderPat = !!on; }, setGroundCache: function (on) { GC.on = !!on; GC.blocks.clear(); }, groundStats: function () { return { blocks: GC.blocks.size, built: GC.built, on: GC.on }; }, BORDER_PATS: BORDER_PATS, isFlat: function () { return flatOn; }, isGrid: function () { return gridOn; }, parchmentURL: function () { return cache.parchURL || (cache.parchURL = parchment().toDataURL('image/png')); }, setDayNight: function (on) { dayNight = !!on; }, ambient: function () { return waterAnim || WX.live; }, weatherLive: function () { return WX.live; }, fronts: function () { return Engine.S ? frontsOf(Engine.S) : []; }, setWeather: function (on) { weatherOn = !!on; }, setWildlife: function (on) { wildOn = !!on; }, setWaterAnim: function (on) { waterAnim = !!on; },
    drawMini: drawMini, miniToWorld: miniToWorld, paintUnit: paintUnit, portrait: portrait, csEmblem: csEmblem, relGlyph: relGlyph, campSprite: campSprite, nwSprite: nwSprite, specialSprite: specialSprite, setCbSafe: setCbSafe, cbc: cbc, districtIcon: districtIcon, districtIconUrl: districtIconUrl, lum: lum, unitSprite: unitSprite, citySprite: citySprite };
  return api;
})();
