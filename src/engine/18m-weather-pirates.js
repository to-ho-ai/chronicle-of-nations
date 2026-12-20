  /* ---------- weather that matters ----------
     The storm fronts drawn on the map come from here, so what you see is what happens: a storm at sea batters ships
     in the open water (not in port), and a blizzard slows land units caught in it. A turn ahead, the player is told
     which of their units are in the path of the coming weather. The rule 'weather' (Advanced setup) turns the
     effects off; the clouds still drift by. */
  function wxLcg(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  var wxCache = { t: null, S: null, v: null };
  function weatherFronts(turn) {
    if (turn == null) turn = S.turn;
    if (wxCache.t === turn && wxCache.S === S) return wxCache.v;
    var ep = Math.floor(turn / 6), r = wxLcg((ep * 9301 + (S.seed || 7) * 49297) % 2147483646 + 1), v = [], sea = Math.floor(turn / 2) % 4;
    var n = Math.max(3, Math.round(S.tiles.length / 380));
    var wind = [(r() - 0.5) * 1.6 + 0.9, (r() - 0.5) * 1.6 - 0.4];     // tiles per turn, mostly from the west
    for (var k = 0; k < n; k++) {
      var ti = Math.floor(r() * S.tiles.length), x0 = xOf(ti), y0 = yOf(ti), age = turn - ep * 6;
      var x = Math.round(x0 + wind[0] * age), y = Math.round(y0 + wind[1] * age);
      if (!inb(x, y)) { x = x0; y = y0; }
      var cx = canon(x, y); x = cx[0]; y = cx[1];
      var t = tile(x, y); if (!t) continue;
      var lat0 = latOf(x, y), lat = Math.abs(lat0), s = lat0 < 0 ? sea : (sea + 2) % 4, water = T[t.t].water, roll = r();
      var kind = water ? (roll < 0.55 ? 'storm' : 'rain') : t.t === 'desert' ? (s === 1 || roll < 0.4 ? 'sand' : null) : (s === 3 && lat > 0.38) || lat > 0.7 ? 'snow' : roll < 0.22 ? 'fog' : 'rain';
      if (!kind) continue;
      v.push({ x: x, y: y, kind: kind, rx: 3 + r() * (kind === 'storm' ? 5 : 4), ry: 2 + r() * 3, ph: r() * 1000, wind: wind });
    }
    if (turn === S.turn) wxCache = { t: turn, S: S, v: v };
    return v;
  }
  function inFront(f, x, y) {
    var dx = x - f.x, dy = y - f.y;
    if (TP.band) { var k = Math.round((dy - dx) / (2 * TP.w)); dx += k * TP.w; dy -= k * TP.w; }    // the globe wraps east to west
    return (dx * dx) / (f.rx * f.rx) + (dy * dy) / (f.ry * f.ry) <= 1;
  }
  function weatherAt(x, y, turn) {
    var fs = weatherFronts(turn);
    for (var i = 0; i < fs.length; i++) if ((fs[i].kind === 'storm' || fs[i].kind === 'snow') && inFront(fs[i], x, y)) return fs[i];
    return null;
  }
  function stormHits(u, f) { return f && f.kind === 'storm' && !fx(u.civ).weatherProof && isShip(u) && isWater(u.x, u.y) && !cityAt(u.x, u.y); }
  function blizzardHits(u, f) { return f && f.kind === 'snow' && !fx(u.civ).weatherProof && !isShip(u) && !isAir(u) && !u.on && !isWater(u.x, u.y) && !cityAt(u.x, u.y); }
  function weatherTick() {
    if (!opt('weather')) return;
    var hurt = {}, slowed = {};
    S.units.forEach(function (u) {
      var f = weatherAt(u.x, u.y); if (!f) return;
      if (stormHits(u, f)) {
        var dmg = U[u.type].coast || /trireme|longship|galley/.test(u.type) ? WX0.stormOld : WX0.storm;
        u.hp = Math.max(1, u.hp - dmg); (hurt[u.civ] = hurt[u.civ] || []).push(u);
      } else if (blizzardHits(u, f)) {
        u.chill = S.turn; u.mv = Math.min(u.mv, fullMv(u)); (slowed[u.civ] = slowed[u.civ] || []).push(u);
      }
    });
    Object.keys(hurt).forEach(function (cid) { var l = hurt[cid], cv = civ(+cid); if (cv && cv.human) emit({ type: 'weather', civ: +cid, x: l[0].x, y: l[0].y, text: 'A storm at sea battered ' + l.length + ' of your ship' + (l.length > 1 ? 's' : '') + ' (-' + WX0.storm + ' health or more). Ships in port are safe.' }); });
    Object.keys(slowed).forEach(function (cid) { var l = slowed[cid], cv = civ(+cid); if (cv && cv.human) emit({ type: 'weather', civ: +cid, x: l[0].x, y: l[0].y, text: 'A blizzard slows ' + l.length + ' of your unit' + (l.length > 1 ? 's' : '') + ': one move less this turn.' }); });
    // the forecast: who is in the path of next turn's weather
    S.civs.forEach(function (cv) {
      if (!cv.human || !cv.alive) return;
      var ships = [], land = [];
      unitsOf(cv.id).forEach(function (u) { var f = weatherAt(u.x, u.y, S.turn + 1); if (stormHits(u, f)) ships.push(u); else if (blizzardHits(u, f)) land.push(u); });
      if (ships.length) emit({ type: 'weather', civ: cv.id, x: ships[0].x, y: ships[0].y, text: 'Storm warning: next turn a storm will cross the sea where ' + ships.length + ' of your ship' + (ships.length > 1 ? 's are' : ' is') + '. Sail to port or out of its path.' });
      if (land.length) emit({ type: 'weather', civ: cv.id, x: land[0].x, y: land[0].y, text: 'Blizzard warning: ' + land.length + ' of your unit' + (land.length > 1 ? 's' : '') + ' will be caught in snow next turn and move one tile less.' });
    });
  }
  var WX0 = R.WEATHER;

  /* ---------- pirates ----------
     From the age of seafaring, pirate coves appear on lonely coasts. Each sends out pirate ships that rob trade routes
     at sea, raid farms and mines along the shore, and attack weak ships. A land unit that takes a cove wins a rich
     reward. The rule 'pirates' (Advanced setup) turns them off. */
  var PIR = R.PIRATES;
  function pirateShipType(era) { return PIR.ships[Math.min(PIR.ships.length - 1, era)]; }
  function coves() { return (S.camps || []).filter(function (i) { return S.tiles[i].cove; }); }
  function pirateTick() {
    if (!opt('pirates') || S.barb == null || S.turn < PIR.start) return;
    if (!S.civs.some(function (cv) { return isNation(cv) && cv.alive && cv.techs[PIR.tech]; })) return;
    var era = worldEra(), want = Math.max(1, Math.round(S.tiles.length / PIR.tilesPerCove));
    var human = S.civs.filter(function (c) { return c.human; })[0], hv = human ? visibility(human.id).vis : null;
    // a new cove now and then
    if (coves().length < want && S.turn % PIR.every === 0) {
      for (var tries = 0; tries < 200; tries++) {
        var i = Math.floor(Math.random() * S.tiles.length), x = xOf(i), y = yOf(i), t = S.tiles[i];
        if (T[t.t].water || t.pole || t.own >= 0 || t.camp || t.hut || t.nw || t.t === 'mountains' || t.t === 'glacier' || unitsAt(x, y).length) continue;
        if (hv && hv[i]) continue;
        if (!DIR8.some(function (d) { return inb(x + d[0], y + d[1]) && isWater(x + d[0], y + d[1]); })) continue;
        if (S.cities.some(function (c) { return dist(c.x, c.y, x, y) < PIR.minDist; })) continue;
        t.camp = 1; t.cove = 1; t.cn = S.turn + 3; S.camps = (S.camps || []).concat([i]);
        var g = addUnit(S.barb, CAMP_DEF[barbEra(x, y)], x, y); g.camp = 1; g.fort = 1;
        break;
      }
    }
    // each cove sends out its ships
    coves().forEach(function (ci) {
      var t = S.tiles[ci], x = xOf(ci), y = yOf(ci);
      if (S.turn < (t.cn || 0)) return;
      t.cn = S.turn + PIR.sail + Math.floor(Math.random() * 6);
      var out = S.units.filter(function (u) { return u.pirate && u.from === ci; }).length; if (out >= PIR.perCove) return;
      var spot = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!spot && inb(X, Y) && isWater(X, Y) && !unitsAt(X, Y).length) spot = [X, Y]; });
      if (!spot) return;
      var sh = addUnit(S.barb, pirateShipType(Math.max(0, worldEra() - 1)), spot[0], spot[1]); sh.pirate = 1; sh.from = ci;
      var near = S.cities.slice().sort(function (a, b) { return dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y); })[0];
      if (near && dist(near.x, near.y, x, y) <= 10) emit({ type: 'barbs', civ: S.barb, other: near.civ, x: spot[0], y: spot[1], text: 'Pirates have put to sea near ' + near.name + '!' });
    });
  }
  /* a water tile on a trade route near u that pirates could sit on */
  function seaRouteNear(u, r) {
    var m = routeTiles(), best = -1, bd = r + 1;
    for (var k in m) { var i = +k, x = xOf(i), y = yOf(i); if (!isWater(x, y)) continue; var d = dist(x, y, u.x, u.y); if (d < bd && !unitsAt(x, y).some(function (v) { return v !== u; })) { best = i; bd = d; } }
    return best;
  }
  /* a farm or mine on the shore next to u's tile, owned by a nation */
  function shoreLoot(u, r) {
    var best = null, bd = r + 1;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var x = u.x + dx, y = u.y + dy; if (!inb(x, y) || isWater(x, y) || cityAt(x, y)) continue;
      var t = tile(x, y); if (!(t.farm || t.mine) || t.own < 0) continue;
      var c = cmap[t.own]; if (!c || !isNation(civ(c.civ))) continue;
      var sea = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!sea && inb(X, Y) && isWater(X, Y) && !cityAt(X, Y)) sea = [X, Y]; });
      if (!sea) continue;
      var dd = dist(x, y, u.x, u.y); if (dd < bd) { bd = dd; best = { x: x, y: y, sea: sea, c: c }; }
    }
    return best;
  }
  function pirateRaid(u, x, y) {
    var t = tile(x, y), c = cmap[t.own]; if (!c || dist(u.x, u.y, x, y) > 1) return false;
    var what = t.farm ? 'farm' : 'mine'; t.farm = 0; t.mine = 0;
    var cv = civ(c.civ), g = Math.min(cv.gold, PIR.loot + 5 * eraOf(cv)); cv.gold -= g;
    emit({ type: 'barbs', civ: c.civ, other: S.barb, x: x, y: y, quiet: !cv.human, text: 'Pirates raided the shore near ' + c.name + ', burned a ' + what + (g ? ' and carried off ' + g + ' gold' : '') + '.' });
    return true;
  }
