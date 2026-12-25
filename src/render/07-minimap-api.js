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
