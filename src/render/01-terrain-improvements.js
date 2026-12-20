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

