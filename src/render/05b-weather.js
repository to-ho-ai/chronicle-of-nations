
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
