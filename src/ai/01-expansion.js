  /* ---------- expansion ---------- */
  function siteOK(x, y, cid, minD) {
    if (!Engine.inb(x, y)) return false;
    var t = Engine.tile(x, y);
    if (Engine.isWater(x, y) || t.t === 'mountains') return false;
    if (t.own >= 0 && Engine.tileOwner(x, y) !== cid) return false;
    if (minD === 4) return !cityNear(x, y);
    var cs = S().cities;
    for (var i = 0; i < cs.length; i++) if (Engine.dist(cs[i].x, cs[i].y, x, y) < minD) return false;
    return true;
  }
  function hasSites(cv) {
    if (cv._sitesTurn === S().turn) return cv._sites;
    var cs = Engine.citiesOf(cv.id), found = false;
    var origin = cs.length ? cs : (cv.start ? [{ x: cv.start[0], y: cv.start[1] }] : []);
    for (var k = 0; k < origin.length && !found; k++) {
      for (var dy = -8; dy <= 8 && !found; dy++) for (var dx = -8; dx <= 8; dx++) {
        var x = origin[k].x + dx, y = origin[k].y + dy;
        if (siteOK(x, y, cv.id, 4) && Engine.siteScore(x, y, true) > 16) { found = true; break; }
      }
    }
    cv._sitesTurn = S().turn; cv._sites = found;
    return found;
  }
  /* a city site on another landmass, reachable by ship from one of our ports */
  function seaSite(cv) {
    if (cv._seaTurn === S().turn) return cv._seaSite;
    cv._seaTurn = S().turn; cv._seaSite = null;
    var ports = Engine.citiesOf(cv.id).filter(Engine.coastal), best = null, bd = 1e9;
    ports.forEach(function (c) {
      var home = compOf(c.x, c.y);
      for (var dy = -14; dy <= 14; dy++) for (var dx = -14; dx <= 14; dx++) {
        var x = c.x + dx, y = c.y + dy;
        if (!siteOK(x, y, cv.id, 4) || compOf(x, y) === home) continue;
        var coast = Engine.DIR8.some(function (d) { return Engine.inb(x + d[0], y + d[1]) && Engine.isWater(x + d[0], y + d[1]); });
        if (!coast || Engine.siteScore(x, y, true) < 16) continue;
        var dd = Math.max(Math.abs(dx), Math.abs(dy)) - Engine.siteScore(x, y, true) * 0.15;
        if (dd < bd) { bd = dd; best = [x, y]; }
      }
    });
    cv._seaSite = best; return best;
  }
  function hasCarrier(cid) { return S().units.some(function (u) { return u.civ === cid && Engine.isShip(u) && U[u.type].cap > 0; }); }
  /* aboard a ship: step ashore toward the target once the ship is close */
  function disembark(u) {
    if (!Engine.isWater(u.x, u.y)) { if (!u.sea) Engine.unload(u); return; }
    var tg = u.sea || u.site, best = null, bd = 1e9;
    Engine.DIR8.forEach(function (d) {
      var x = u.x + d[0], y = u.y + d[1];
      if (!Engine.inb(x, y) || Engine.isWater(x, y) || Engine.unitsAt(x, y).some(function (v) { return v.civ !== u.civ; })) return;
      if (tg && compOf(x, y) !== compOf(tg[0], tg[1])) return;
      var dd = tg ? Engine.dist(x, y, tg[0], tg[1]) : 0;
      if (dd < bd) { bd = dd; best = [x, y]; }
    });
    if (!best || u.mv <= 0) return;
    Engine.step(u, best[0], best[1]);
    if (!u.on && u.sea) { u.site = u.sea; u.sea = null; }
    if (u.site && u.x === u.site[0] && u.y === u.site[1] && U[u.type].kind === 'settler') { var r = Engine.foundCity(u); if (r.err) u.site = null; }
  }
  function findSite(u) {
    var cv = Engine.civ(u.civ), taken = {};
    S().units.forEach(function (o) { if (o !== u && o.civ === u.civ && o.site) taken[o.site[0] + ',' + o.site[1]] = 1; });
    var comp = Engine.tile(u.x, u.y).c, best = null, bs = -1e9, R0 = 11;
    var cs = Engine.citiesOf(u.civ);
    for (var minD = 4; minD >= 3 && !best; minD--) {
      for (var dy = -R0; dy <= R0; dy++) for (var dx = -R0; dx <= R0; dx++) {
        var x = u.x + dx, y = u.y + dy;
        if (!siteOK(x, y, u.civ, minD) || taken[x + ',' + y]) continue;
        var t = Engine.tile(x, y);
        if (t.c !== comp) continue;
        var near = taken;
        var tooClose = false;
        for (var key in near) { var p = key.split(','); if (Engine.dist(+p[0], +p[1], x, y) < 4) { tooClose = true; break; } }
        if (tooClose) continue;
        var sc = Engine.siteScore(x, y, true);
        if (sc < 14) continue;
        var d = Engine.dist(u.x, u.y, x, y);
        var home = 0;
        if (cs.length) { home = 99; cs.forEach(function (c) { home = Math.min(home, Engine.dist(c.x, c.y, x, y)); }); }
        var v = sc - d * 1.4 - Math.max(0, home - 6) * 2;
        if (v > bs) { bs = v; best = [x, y]; }
      }
    }
    return best;
  }
  function settlerTurn(u) {
    var cv = Engine.civ(u.civ);
    if (u.on) { disembark(u); return; }
    if (u.sea) {   // waiting for a ship in a port
      if (!siteOK(u.sea[0], u.sea[1], u.civ, 3) || !hasCarrier(u.civ)) { u.sea = null; u.noSea = S().turn; }
      else {
        var pc = Engine.cityAt(u.x, u.y);
        if (pc && pc.civ === u.civ && Engine.coastal(pc)) { Engine.board(u); return; }
        var ports = Engine.citiesOf(u.civ).filter(function (c) { return Engine.coastal(c) && compOf(c.x, c.y) === compOf(u.x, u.y); });
        ports.sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); });
        if (ports[0]) { u.path = Engine.findPath(u, ports[0].x, ports[0].y); if (u.path) { Engine.followPath(u); return; } }
        u.sea = null; u.noSea = S().turn;
      }
    }
    if (!Engine.citiesOf(u.civ).length && !u.site) {
      if (!Engine.canFound(u)) { Engine.foundCity(u); return; }
    }
    for (var tries = 0; tries < 3; tries++) {
      if (!u.site || !siteOK(u.site[0], u.site[1], u.civ, 3)) u.site = findSite(u);
      if (!u.site && u.noSea !== S().turn && seaSite(cv) && hasCarrier(u.civ)) { u.sea = seaSite(cv); return settlerTurn(u); }
      if (!u.site) {
        // no room left: join the nearest city
        var cs = Engine.citiesOf(u.civ);
        if (!cs.length) { if (!Engine.canFound(u)) Engine.foundCity(u); return; }
        cs.sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); });
        var c = cs[0];
        if (c.x === u.x && c.y === u.y) { if (c.size < Engine.sizeCap(c)) { c.size++; Engine.removeUnit(u); } return; }
        u.path = Engine.findPath(u, c.x, c.y); Engine.followPath(u); return;
      }
      if (u.x === u.site[0] && u.y === u.site[1]) { var r = Engine.foundCity(u); if (r.err) { u.site = null; continue; } return; }
      u.path = Engine.findPath(u, u.site[0], u.site[1]);
      if (!u.path) { u.site = null; continue; }
      Engine.followPath(u);
      if (Engine.unitById(u.id) && u.x === u.site[0] && u.y === u.site[1]) { var r2 = Engine.foundCity(u); if (r2.err) u.site = null; }
      return;
    }
  }

