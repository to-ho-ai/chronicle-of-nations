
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

  /* ---------- region names on the map ---------- */
  var REG_COL = { mountains: '#efe4cc', desert: '#f6dca6', forest: '#d2ebc2', jungle: '#c8eab8', lake: '#d4ecff', sea: '#cfe4ff', ocean: '#bcd8ff' };
  function drawRegionNames(ctx, S, exp, z, wx0, wx1, wy0, wy1) {
    if (!wildOn || !S.regions || z > 1.15) return;
    var px = 1 / z;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.regions.forEach(function (rg) {
      if (exp && !exp[rg.i]) return;
      if (z > 0.75 && rg.z < 60) return;                    // small places only when zoomed out a little
      var x = Engine.xOf(rg.i), y = Engine.yOf(rg.i), p = worldOf(x, y);
      if (p[0] < wx0 - 200 || p[0] > wx1 + 200 || p[1] < wy0 - 40 || p[1] > wy1 + 40) return;
      var big = rg.k === 'ocean' || rg.z >= 200, fs = (big ? 15 : 12.5) * px, water = rg.k === 'lake' || rg.k === 'sea' || rg.k === 'ocean';
      ctx.font = (water ? 'italic ' : '') + (big ? '600 ' : '500 ') + fs + 'px Georgia, "Times New Roman", serif';
      var txt = water || rg.k === 'mountains' ? rg.n.toUpperCase().split('').join('\u2009') : rg.n;
      ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(10,14,20,.55)'; ctx.strokeText(txt, p[0], p[1]);
      ctx.fillStyle = REG_COL[rg.k] || '#eee'; ctx.globalAlpha = 0.85; ctx.fillText(txt, p[0], p[1]); ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  /* ---------- smoke and scars ---------- */
  function drawScars(ctx, S, exp, vis, now, wx0, wx1, wy0, wy1) {
    if (!S.scars || !S.scars.length) return;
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
