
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
