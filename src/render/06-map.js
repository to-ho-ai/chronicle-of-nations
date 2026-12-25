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
