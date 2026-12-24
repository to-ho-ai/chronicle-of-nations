
  /* ---------- the nuclear age ----------
     Once anyone builds the Manhattan Project, nations with Rocketry and Uranium can build Nuclear Missiles.
     A missile stays in its city and can be launched once at any tile within its range: every unit on and
     around the target is destroyed, a city there loses half its people, the land is left polluted with
     fallout, carbon is thrown into the air, and every nation thinks far less of whoever launched it.
     The World Congress can pass Non-Proliferation, which forbids building or launching them. */
  var NK = R.NUKE;
  function nukesOf(cid) { var n = 0; for (var i = 0; i < S.units.length; i++) if (S.units[i].civ === cid && U[S.units[i].type].kind === 'missile') n++; return n; }
  function nukeBanned() { return !!(S.wc && (S.wc.active || []).some(function (r) { return r.id === 'nonprolif'; })); }
  function canLaunch(u, x, y) {
    if (!u || U[u.type].kind !== 'missile') return 'Only nuclear missiles can be launched.';
    if (nukeBanned()) return 'The World Congress has banned nuclear weapons.';
    if (!inb(x, y)) return 'Off the map.';
    if (dist(u.x, u.y, x, y) > (U[u.type].range || 12)) return 'Out of range (' + (U[u.type].range || 12) + ' tiles).';
    if (u.x === x && u.y === y) return 'Not on your own launch site.';
    return null;
  }
  /* what a strike on x,y would do: { units, cities: [{ city, loss }], civs: [ids hit] } */
  function nukePreview(u, x, y) {
    var out = { units: 0, own: 0, cities: [], civs: [] }, seenC = {};
    for (var dy = -NK.radius; dy <= NK.radius; dy++) for (var dx = -NK.radius; dx <= NK.radius; dx++) {
      var X = x + dx, Y = y + dy; if (!inb(X, Y)) continue;
      unitsAt(X, Y).forEach(function (v) { if (v === u) return; out.units++; if (v.civ === u.civ) out.own++; else if (!seenC[v.civ]) { seenC[v.civ] = 1; out.civs.push(v.civ); } });
      var c = cityAt(X, Y); if (c) { out.cities.push({ city: c, loss: Math.max(0, c.size - Math.max(1, Math.floor(c.size * (1 - NK.cityLoss)))) }); if (c.civ !== u.civ && !seenC[c.civ]) { seenC[c.civ] = 1; out.civs.push(c.civ); } }
      var ow = tileOwner(X, Y); if (ow >= 0 && ow !== u.civ && !seenC[ow]) { seenC[ow] = 1; out.civs.push(ow); }
    }
    return out;
  }
  function launchNuke(u, x, y) {
    var err = canLaunch(u, x, y); if (err) return { err: err };
    var by = u.civ, cv = civ(by), pv = nukePreview(u, x, y);
    if (S.aliens && alienActive()) { var sh0 = unitById(S.aliens.ship); if (sh0 && Math.abs(sh0.x - x) <= NK.radius && Math.abs(sh0.y - y) <= NK.radius) S.aliens.hit = by; }
    removeUnit(u);
    for (var dy = -NK.radius; dy <= NK.radius; dy++) for (var dx = -NK.radius; dx <= NK.radius; dx++) {
      var X = x + dx, Y = y + dy; if (!inb(X, Y)) continue;
      unitsAt(X, Y).forEach(function (v) { removeUnit(v); });
      var c = cityAt(X, Y);
      if (c) { c.size = Math.max(1, Math.floor(c.size * (1 - NK.cityLoss))); c.shields = 0; c.nuked = S.turn; if (c.b.walls) delete c.b.walls; assign(c); }
    }
    for (dy = -NK.fallout; dy <= NK.fallout; dy++) for (dx = -NK.fallout; dx <= NK.fallout; dx++) {
      X = x + dx; Y = y + dy; if (!inb(X, Y) || Math.abs(dx) + Math.abs(dy) > NK.fallout + 1) continue;
      var t = tile(X, Y); if (!T[t.t].water && !cityAt(X, Y)) { t.pol = 1; t.fallout = S.turn; }
    }
    S.co2 = (S.co2 || 0) + NK.co2;
    S.nukes = (S.nukes || 0) + 1; cv.launched = (cv.launched || 0) + 1;
    pv.civs.forEach(function (v) {
      if (!civ(v).alive || civ(v).barb) return;
      if (!atWar(by, v)) declareWar(by, v);
      grieve(v, by, NK.grievance, 'used a nuclear weapon on us');
      var vc = civ(v); vc.nukedBy = vc.nukedBy || {}; vc.nukedBy[by] = S.turn;
    });
    S.civs.forEach(function (o) { if (o.id !== by && o.alive && isNation(o)) adjAtt(o.id, by, NK.attitude * (pv.civs.indexOf(o.id) >= 0 ? 1 : 0.5)); });
    var where = pv.cities.length ? pv.cities.map(function (q) { return q.city.name; }).join(' and ') : 'the ' + (pv.civs.length ? civ(pv.civs[0]).name + ' lands' : 'open country');
    emit({ type: 'nuke', civ: by, other: pv.civs.length ? pv.civs[0] : -1, x: x, y: y, text: 'The ' + cv.name + ' launched a nuclear missile at ' + where + '. ' + pv.units + ' units were destroyed' + (pv.cities.length ? ', and the city lost half its people' : '') + '. The world is horrified.' });
    return { ok: 1, units: pv.units, cities: pv.cities.length };
  }

  /* ---------- Carbon Capture: the climate can recover ---------- */
  function captureTick() {
    var n = 0; S.cities.forEach(function (c) { if (hasB(c, 'carboncap')) n++; });
    if (!n) return;
    S.co2 = Math.max(0, (S.co2 || 0) - n * CL.capture);
    var st = S.cstage || 0;
    if (st > 0 && S.co2 < CL.stages[st] * CL.recover) {
      S.cstage = st - 1; S.cstageAt = S.turn;
      emit({ type: 'warming', civ: -1, text: 'Carbon capture is working: the climate eases back to stage ' + (st - 1) + ', ' + CL.names[st - 1] + '. Land already lost to the sea stays lost.' });
    }
  }
