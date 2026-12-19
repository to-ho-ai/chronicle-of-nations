
  /* ---------- aids drawn on the map: reach, ranges, the land a new city would claim, pins, pollution,
     overlays for religion, loyalty, mood, trade and pollution, grid lines and the flat map ---------- */
  var animSpeed = 1, gridOn = false, flatOn = false;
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
      else if (m === 'loyalty') { var L = c.loy == null ? 100 : c.loy; v = [L >= 75 ? '#6fcf6a' : L >= 40 ? '#e8c24a' : '#e0543e', L >= 75 ? 0.22 : 0.42]; }
      else if (m === 'mood') { var h = E.happiness(c); v = [c.riot || h.disorder ? '#e0543e' : h.happy > h.unhappy ? '#ffd34d' : h.unhappy > h.happy ? '#e8a24a' : '#9ab8c8', c.riot || h.disorder ? 0.45 : 0.28]; }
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
