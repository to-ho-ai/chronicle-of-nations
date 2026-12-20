
  /* ---------- seasons and weather on the map (pictures only: nothing here changes the game) ----------
     Seasons: snow cover and sea ice in winter far from the equator, blossom in spring, dry grass in the hot
     summer, red and gold woods in autumn. Each is a small speckled texture laid over the tile, so the ground
     still shows through.
     Weather: fronts that live for a few turns and drift with the wind from turn to turn, and slowly while you
     watch. Each is a sea storm (dark cloud, heavy rain, lightning), rain, snow, a desert sandstorm, or morning
     fog along coasts and rivers. The rain and snow fall continuously; nothing is drawn where you have never been. */
  var weatherOn = true, WX = { live: false };
  function seasonOf(turn) { return Math.floor(turn / 2) % 4; }    // 0 spring, 1 summer, 2 autumn, 3 winter (north)
  function hemiSeason(sea, lat0) { return lat0 < 0 ? sea : (sea + 2) % 4; }    // the south has the opposite season
  function lcg(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  /* speckled textures, one 64x32 diamond each, a few variants so neighbouring tiles differ */
  function seasonTex(kind, v) {
    var key = 'stex:' + kind + v; if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = 64; c.height = 32; var x = c.getContext('2d'), r = lcg(97 + v * 131 + kind.length * 7);
    dia(x, 32, 16, 64, 32); x.save(); x.clip();
    var dots = function (n, cols, s0, s1) { for (var i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; var px = r() * 64, py = r() * 32, s = s0 + r() * (s1 - s0); x.beginPath(); x.ellipse(px, py, s, s * 0.6, 0, 0, 7); x.fill(); } };
    if (kind === 'snow') { x.fillStyle = 'rgba(244,248,252,.78)'; x.fillRect(0, 0, 64, 32); dots(26, ['rgba(255,255,255,.9)', 'rgba(205,220,235,.7)'], 1.5, 4.5); dots(10, ['rgba(150,170,190,.28)'], 2, 5); }
    else if (kind === 'frost') { dots(40, ['rgba(244,248,252,.75)', 'rgba(255,255,255,.6)'], 1, 3.2); }
    else if (kind === 'ice') { x.fillStyle = 'rgba(226,238,246,.82)'; x.fillRect(0, 0, 64, 32); x.strokeStyle = 'rgba(150,180,205,.55)'; x.lineWidth = 0.8; for (var k = 0; k < 6; k++) { x.beginPath(); x.moveTo(r() * 64, r() * 32); x.lineTo(r() * 64, r() * 32); x.stroke(); } dots(8, ['rgba(255,255,255,.8)'], 2, 5); }
    else if (kind === 'autumn') { dots(46, ['rgba(214,104,34,.75)', 'rgba(196,58,32,.7)', 'rgba(228,170,48,.75)', 'rgba(160,82,30,.6)'], 1.4, 3.6); }
    else if (kind === 'blossom') { dots(26, ['rgba(255,190,214,.85)', 'rgba(255,255,255,.85)', 'rgba(250,214,120,.75)'], 1, 2.2); }
    else if (kind === 'dry') { x.fillStyle = 'rgba(196,170,96,.22)'; x.fillRect(0, 0, 64, 32); dots(18, ['rgba(214,188,110,.45)'], 1.5, 4); }
    x.restore();
    cache[key] = c; return c;
  }
  function drawSeasons(ctx, S, list, vis) {
    var sea = seasonOf(S.turn);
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
      var p = worldOf(x, y);
      ctx.globalAlpha = a * (vis && !vis[i] ? 0.6 : 1);
      ctx.drawImage(seasonTex(tex, v), p[0] - 32, p[1] - 16, 64, 32);
    }
    ctx.globalAlpha = 1;
  }
  function isLakeish(S, x, y) {      // shallow water with land on most sides: lakes and narrow bays freeze first
    var land = 0; for (var d = 0; d < 8; d++) { var X = x + [1, -1, 0, 0, 1, 1, -1, -1][d], Y = y + [0, 0, 1, -1, 1, -1, 1, -1][d]; if (Engine.inb(X, Y) && !T[Engine.tile(X, Y).t].water) land++; }
    return land >= 5;
  }

  /* weather fronts: each lives for an "epoch" of 6 turns, then a new set forms; within it the front moves with the wind */
  function frontsOf(S) {
    if (cache.fronts && cache.fronts.t === S.turn && cache.fronts.S === S) return cache.fronts.v;
    var ep = Math.floor(S.turn / 6), r = lcg((ep * 9301 + (S.seed || 7) * 49297) % 2147483646 + 1), v = [], sea = seasonOf(S.turn);
    var n = Math.max(3, Math.round(S.tiles.length / 380));
    var wind = [(r() - 0.5) * 1.6 + 0.9, (r() - 0.5) * 1.6 - 0.4];     // tiles per turn, mostly from the west
    for (var k = 0; k < n; k++) {
      var ti = Math.floor(r() * S.tiles.length), x0 = Engine.xOf(ti), y0 = Engine.yOf(ti), age = S.turn - ep * 6;
      var x = Math.round(x0 + wind[0] * age), y = Math.round(y0 + wind[1] * age);
      if (!Engine.inb(x, y)) { x = x0; y = y0; }
      var cx = Engine.canon ? Engine.canon(x, y) : [x, y]; x = cx[0]; y = cx[1];
      var t = Engine.tile(x, y); if (!t) continue;
      var lat0 = Engine.latOf(x, y), lat = Math.abs(lat0), s = hemiSeason(sea, lat0), water = T[t.t].water, roll = r();
      var kind = water ? (roll < 0.55 ? 'storm' : 'rain') : t.t === 'desert' ? (s === 1 || roll < 0.4 ? 'sand' : null) : (s === 3 && lat > 0.38) || lat > 0.7 ? 'snow' : roll < 0.22 ? 'fog' : 'rain';
      if (!kind) continue;
      v.push({ x: x, y: y, kind: kind, rx: 3 + r() * (kind === 'storm' ? 5 : 4), ry: 2 + r() * 3, ph: r() * 1000, wind: wind });
    }
    cache.fronts = { t: S.turn, S: S, v: v }; return v;
  }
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
      if (heavy) {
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
