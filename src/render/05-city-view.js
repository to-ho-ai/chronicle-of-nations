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
  function seasonOf(turn) { return Math.floor(turn / 2) % 4; }    // 0 spring, 1 summer, 2 autumn, 3 winter (north)
  function stormsOf(S) {
    if (cache.storms && cache.storms.t === S.turn && cache.storms.S === S) return cache.storms.v;
    var seed = S.turn * 9301 + (S.seed || 7), rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, v = [];
    var n = 2 + Math.floor(rnd() * 3);
    for (var k = 0; k < n; k++) { var ti = Math.floor(rnd() * S.tiles.length); v.push({ x: Engine.xOf(ti), y: Engine.yOf(ti), rx: 3 + rnd() * 5, ry: 2 + rnd() * 3, heavy: rnd() < 0.35 }); }
    cache.storms = { t: S.turn, S: S, v: v }; return v;
  }
  function drawWeather(ctx, S, exp, wx0, wx1, wy0, wy1) {
    var sea = seasonOf(S.turn);
    stormsOf(S).forEach(function (st) {
      var c = worldOf(st.x, st.y); if (c[0] < wx0 - 300 || c[0] > wx1 + 300 || c[1] < wy0 - 200 || c[1] > wy1 + 200) return;
      if (exp && !exp[Engine.idx(st.x, st.y)]) return;
      var lat0 = Engine.latOf(st.x, st.y), lat = Math.abs(lat0), north = lat0 < 0, snow = lat > 0.45 && ((sea === 3 && north) || (sea === 1 && !north));
      var W0 = st.rx * 40, H0 = st.ry * 22;
      ctx.globalAlpha = st.heavy ? 0.32 : 0.2; ctx.fillStyle = st.heavy ? '#5a6068' : '#9aa2aa';
      for (var b = 0; b < 7; b++) { var bx = c[0] + Math.cos(b * 2.1) * W0 * 0.45, by = c[1] - 40 + Math.sin(b * 1.7) * H0 * 0.35; ctx.beginPath(); ctx.ellipse(bx, by, W0 * 0.28, H0 * 0.3, 0, 0, 7); ctx.fill(); }
      ctx.globalAlpha = st.heavy ? 0.45 : 0.28; ctx.strokeStyle = snow ? '#ffffff' : '#bcd2e6'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 0.8;
      var seed = Math.floor(st.x * 131 + st.y * 71);
      for (var r = 0; r < (st.heavy ? 90 : 45); r++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff; var rx = c[0] + ((seed % 1000) / 1000 - 0.5) * W0 * 0.9;
        seed = (seed * 1103515245 + 12345) & 0x7fffffff; var ry = c[1] - 30 + ((seed % 1000) / 1000 - 0.4) * H0 * 0.9;
        if (snow) { circ(ctx, rx, ry, 0.9); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 2, ry + 7); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    });
  }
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


