  /* ---------- climate ----------
     S.co2: carbon in the air; S.cstage: climate stage 0-7; cv.co2: a nation's lifetime emissions, cv.ept: this turn's.
     tile.low: lowland level 1-3 (floods at the stage given in CLIMATE.flood). */
  var CL = R.CLIMATE;
  var LOWLAND = { grass: 1, plains: 1, desert: 1, tundra: 1, swamp: 1, jungle: 1 };
  function markLowlands() {
    for (var li = 0; li < S.tiles.length; li++) {
      var x = xOf(li), y = yOf(li), t = S.tiles[li]; if (!LOWLAND[t.t] || t.nw || t.low || t.pole) continue;
      var coast = DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && T[tile(X, Y).t].water; });
      if (coast && Math.random() < CL.lowland) t.low = 1 + Math.floor(Math.random() * 3);
    }
    S.lowDone = 1;
  }
  function cityEmission(c) {
    var e = pollutionChance(c) * CL.perPol;
    if (hasB(c, 'powerplant')) e += CL.power;
    if (hasB(c, 'factory') || hasB(c, 'mfgplant')) e += CL.factory;
    return e * (1 - (fx(c.civ).cleanAir || 0));
  }
  function protectedBy(x, y) {
    var t = tile(x, y), c = t.own >= 0 ? cityById(t.own) : null;
    return !!(c && hasB(c, 'floodbarrier'));
  }
  /* the stage at which the sea reaches lowland level L */
  function floodStage(L) { for (var k in CL.flood) if (CL.flood[k] === L) return +k; return 99; }
  /* tiles of city c that the sea will take, by level: { 1: n, 2: n, 3: n, center: level or 0 } */
  function cityFloodRisk(c) {
    var o = { 1: 0, 2: 0, 3: 0, center: tile(c.x, c.y).low || 0 };
    RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y) || (X === c.x && Y === c.y)) return; var t = tile(X, Y); if (t.low && t.own === c.id) o[t.low]++; });
    return o;
  }
  function floodLevel(L) {
    var lost = {}, flooded = 0;
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i]; if (!t.low || t.low > L) continue;
      var x = xOf(i), y = yOf(i), c0 = cityAt(x, y);
      if (protectedBy(x, y)) continue;
      if (c0) {                                        // a city centre is not drowned, but its people flee
        if (!c0.flooded) { c0.flooded = L; var n = Math.max(1, Math.floor(c0.size / 4)); if (c0.size > 1) c0.size = Math.max(1, c0.size - n); (lost[c0.civ] = lost[c0.civ] || []).push(c0.name + ' (−' + n + ' pop)'); assign(c0); }
        continue;
      }
      if (t.dk) { var dc = cityById(t.dc); if (dc && dc.d) { delete dc.d[t.dk]; delete dc.b['d_' + t.dk]; } t.dk = null; t.dc = null; }
      t.t = 'ocean'; t.low = 0; t.farm = 0; t.mine = 0; t.road = 0; t.rail = 0; t.hut = 0; t.pol = 0; t.fortress = 0; t.airbase = 0; fixTile(t);
      if (t.camp) { t.camp = 0; }
      flooded++;
      unitsAt(x, y).forEach(function (u) {
        if (isShip(u) || isAir(u)) return;
        var dry = DIR8.map(function (d) { return [x + d[0], y + d[1]]; }).filter(function (p) { return inb(p[0], p[1]) && !isWater(p[0], p[1]) && !unitsAt(p[0], p[1]).some(function (v) { return v.civ !== u.civ; }); })[0];
        if (dry) { dry = canon(dry[0], dry[1]); u.x = dry[0]; u.y = dry[1]; UV++; } else removeUnit(u);
      });
      if (t.own >= 0 && cityById(t.own)) assign(cityById(t.own));
    }
    if (S.camps) S.camps = S.camps.filter(function (k) { return S.tiles[k] && S.tiles[k].camp; });
    return { flooded: flooded, lost: lost };
  }
  function droughtWave() {
    var SHIFT = { grass: 'plains', plains: 'desert', forest: 'plains', tundra: 'plains', jungle: 'grass', glacier: 'tundra' };
    var changed = 0, want = Math.round(S.tiles.length / 70);
    for (var tries = 0; tries < want * 6 && changed < want; tries++) {
      var k = Math.floor(Math.random() * S.tiles.length), t = S.tiles[k];
      if (T[t.t].water || !SHIFT[t.t] || t.nw) continue;
      t.t = SHIFT[t.t]; fixTile(t); changed++;
    }
    return changed;
  }
  function climateTick() {
    if (!S.lowDone) markLowlands();
    var total = 0, pol = 0;
    S.civs.forEach(function (cv) { cv.ept = 0; });
    S.cities.forEach(function (c) { var e = cityEmission(c); if (e > 0) { civ(c.civ).ept += e; total += e; } });
    for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].pol) pol++;
    S.polCount = pol; total += pol * CL.polTile;
    S.civs.forEach(function (cv) { if (cv.ept) cv.co2 = (cv.co2 || 0) + cv.ept; });
    S.co2 = (S.co2 || 0) + total; S.cpt = total;
    captureTick();
    var st = S.cstage || 0;
    if (st >= CL.stages.length - 1 || S.co2 < CL.stages[st + 1]) return;
    S.cstage = ++st;
    var text = 'The world grows warmer: climate stage ' + st + ', ' + CL.names[st] + '.';
    if (CL.drought.indexOf(st) >= 0) text += ' Droughts dried out ' + droughtWave() + ' tiles of farmland and forest.';
    if (CL.flood[st]) {
      var f = floodLevel(CL.flood[st]);
      text += ' The sea rose over ' + f.flooded + ' tiles of coastal lowland.';
      for (var cid in f.lost) emit({ type: 'flood', civ: +cid, quiet: !civ(+cid).human, text: 'Rising seas forced people out of ' + f.lost[cid].join(', ') + '.' });
    }
    text += ' Floods, droughts and storms will be more frequent.';
    emit({ type: 'climate', civ: -1, stage: st, text: text });
  }
  function climateStage() { return S.cstage || 0; }
  /* turns until the next stage at the current rate, or null */
  function climateEta() { var st = S.cstage || 0; if (st >= CL.stages.length - 1 || !S.cpt) return null; return Math.ceil((CL.stages[st + 1] - (S.co2 || 0)) / S.cpt); }

  /* ---------- visible trade routes ----------
     S.rp = { 'a-b': [tile indices from city a to city b] } (a < b); S.rpl = { 'a-b': turn last plundered }. */
  var TRR = R.TRADE;
  function rkey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }
  /* the cheapest way for goods to travel between two cities: along roads, over open land, or by sea */
  function routePath(a, b) {
    var W = S.w, N = S.tiles.length, start = idx(a.x, a.y), goal = idx(b.x, b.y);
    var dist0 = new Float64Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), heap = [[0, start]];
    dist0[start] = 0;
    function cost(i) {
      var t = S.tiles[i];
      if (T[t.t].water) return t.deep ? 1.6 : 1.2;
      if (cityAt(xOf(i), yOf(i))) return 0.4;
      if (t.rail || t.road) return 0.5;
      return t.t === 'mountains' ? 3 : (t.t === 'hills' || t.t === 'forest' || t.t === 'jungle' || t.t === 'swamp') ? 1.6 : 1;
    }
    var pops = 0;
    while (heap.length && pops < 40000) {
      var top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; var tmp = heap[k]; heap[k] = heap[m]; heap[m] = tmp; k = m; } }
      pops++;
      var d = top[0], i = top[1]; if (d > dist0[i]) continue; if (i === goal) break;
      var x = xOf(i), y = yOf(i), wi = T[S.tiles[i].t].water;
      for (var q = 0; q < 8; q++) {
        var X = x + DIR8[q][0], Y = y + DIR8[q][1]; if (!inb(X, Y)) continue;
        var j = idx(X, Y), wj = T[S.tiles[j].t].water;
        var nd = d + cost(j) + (wi !== wj ? 1.5 : 0);           // loading and unloading at the shore
        if (nd < dist0[j]) { dist0[j] = nd; prev[j] = i; var h = heap, n = h.length; h.push([nd, j]); while (n > 0) { var p0 = (n - 1) >> 1; if (h[p0][0] <= h[n][0]) break; var t0 = h[p0]; h[p0] = h[n]; h[n] = t0; n = p0; } }
      }
    }
    if (prev[goal] < 0 && goal !== start) return [start, goal];
    var path = [], c0 = goal; while (c0 >= 0) { path.push(c0); if (c0 === start) break; c0 = prev[c0]; }
    return path.reverse();
  }
  function routeOf(a, b) {
    S.rp = S.rp || {};
    var k = rkey(a.id, b.id);
    if (!S.rp[k]) { var p = routePath(a.id < b.id ? a : b, a.id < b.id ? b : a); S.rp[k] = p; }
    return S.rp[k];
  }
  /* every trade route in the world: [{ a, b, key, path, value }] */
  function routePairs() {
    return tc('routes', function () {
      var out = [];
      S.cities.forEach(function (c) { (c.routes || []).forEach(function (id) { var o = cmap[id]; if (o && c.id < o.id) out.push({ a: c, b: o, key: rkey(c.id, o.id), path: routeOf(c, o) }); }); });
      return out;
    });
  }
  function plundered(a, b) { var t = (S.rpl || {})[rkey(a.id, b.id)]; return t != null && S.turn - t <= 1; }
  var routeTileCache = {};
  function routeTiles() {
    return tc('rtiles', function () { var m = {}; routePairs().forEach(function (r) { r.path.forEach(function (i) { (m[i] = m[i] || []).push(r); }); }); return m; });
  }
  /* the nearest land tile on a route within r tiles of unit u that it could stand on to raid */
  function nearRouteTile(u, r) {
    var m = routeTiles(), best = -1, bd = r + 1;
    for (var k in m) {
      var i = +k, x = xOf(i), y = yOf(i), d = dist(x, y, u.x, u.y);
      if (d >= bd || isWater(x, y) || cityAt(x, y)) continue;
      if (!m[k].some(function (rt) { return atWar(u.civ, rt.a.civ) || atWar(u.civ, rt.b.civ); })) continue;
      best = i; bd = d;
    }
    return best;
  }
  function routeTick() {
    S.rpl = S.rpl || {};
    var tiles = routeTiles();
    // raiders: an enemy military unit standing on a route cuts it
    S.units.forEach(function (u) {
      if (!isMil(u) || isAir(u)) return;
      var here = tiles[idx(u.x, u.y)]; if (!here) return;
      here.forEach(function (rt) {
        if (!atWar(u.civ, rt.a.civ) && !atWar(u.civ, rt.b.civ)) return;
        var was = plundered(rt.a, rt.b);
        S.rpl[rt.key] = S.turn;
        if (was) return;
        var v = routeValue(rt.a, rt.b), loot = v * TRR.loot;
        if (!isBarb(u.civ)) civ(u.civ).gold += loot;
        [rt.a.civ, rt.b.civ].forEach(function (cid, n) {
          if (n === 1 && cid === rt.a.civ) return;
          emit({ type: 'plunder', civ: cid, other: u.civ, x: u.x, y: u.y, quiet: !civ(cid).human,
            text: (isBarb(u.civ) ? 'Barbarians' : 'The ' + civ(u.civ).name) + ' are raiding the trade route between ' + rt.a.name + ' and ' + rt.b.name + '. It earns nothing while they hold the road.' });
        });
        if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, x: u.x, y: u.y, text: 'Your ' + U[u.type].name + ' plundered the trade route between ' + rt.a.name + ' and ' + rt.b.name + ' (+' + loot + ' gold).' });
      });
    });
    routePairs().forEach(function (rt) {
      // caravans wear roads into the land they cross
      if ((S.turn + rt.a.id) % TRR.roadEvery === 0) {
        for (var n = 0; n < rt.path.length; n++) {
          var i = rt.path[n], t = S.tiles[i];
          if (T[t.t].water || t.road || cityAt(xOf(i), yOf(i))) continue;
          var ow = t.own >= 0 && cityById(t.own) ? cityById(t.own).civ : -1;
          if (ow >= 0 && (atWar(ow, rt.a.civ) || atWar(ow, rt.b.civ))) continue;
          t.road = 1; break;
        }
      }
      // ideas travel with goods between nations
      if (rt.a.civ !== rt.b.civ && !plundered(rt.a, rt.b)) {
        var v = routeValue(rt.a, rt.b);
        [[rt.a.civ, rt.b.civ], [rt.b.civ, rt.a.civ]].forEach(function (pr) {
          var me0 = civ(pr[0]), them = civ(pr[1]);
          if (!isNation(me0) || !me0.research || !them.techs[me0.research]) return;
          me0.beakers = (me0.beakers || 0) + Math.ceil(v * TRR.techShare);
        });
      }
    });
  }

