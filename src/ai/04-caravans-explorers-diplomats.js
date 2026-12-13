  /* ---------- caravans ---------- */
  function caravanTurn(u, cv) {
    if (u.on) { disembark(u); return; }
    var comp = compOf(u.x, u.y), home = Engine.cityById(u.home);
    if (!home) { u.home = (Engine.citiesOf(u.civ)[0] || {}).id; home = Engine.cityById(u.home); if (!home) return; }
    var here = Engine.cityAt(u.x, u.y);
    if (here && u.dest === here.id) {
      if (here.civ === u.civ && B[here.build] && B[here.build].wonder && u.wonder) { Engine.helpWonder(u, here); return; }
      if (!Engine.establishRoute(u, here).err) return;
      u.dest = null;
    }
    var dest = u.dest && Engine.cityById(u.dest);
    if (!dest) {
      var best = null, bv = 0;
      Engine.citiesOf(u.civ).forEach(function (c) {
        if (c.civ === u.civ && B[c.build] && B[c.build].wonder && compOf(c.x, c.y) === comp && Engine.dist(c.x, c.y, u.x, u.y) < 12) { var w = 30 - Engine.dist(c.x, c.y, u.x, u.y); if (w > bv) { bv = w; best = c; u.wonder = 1; } }
      });
      S().cities.forEach(function (c) {
        if (compOf(c.x, c.y) !== comp || Engine.canRoute(u, c)) return;
        var v = Engine.routeValue(home, c) * 10 / (6 + Engine.dist(c.x, c.y, u.x, u.y));
        if (Engine.isCS(c.civ)) { var qs = Engine.civ(c.civ).q; v *= qs && qs.k === 'route' ? 2.5 : 1.3; }
        if (v > bv) { bv = v; best = c; u.wonder = 0; }
      });
      if (!best) { u.fort = 1; return; }
      u.dest = best.id; dest = best;
    }
    if (u.x === dest.x && u.y === dest.y) return caravanTurn(u, cv);
    u.path = Engine.findPath(u, dest.x, dest.y, 4000);
    if (!u.path) { u.dest = null; u.fort = 1; return; }
    var r = Engine.followPath(u);
    if (Engine.unitById(u.id) && u.x === dest.x && u.y === dest.y) caravanTurn(u, cv);
  }

  /* ---------- explorers, diplomats, aircraft ---------- */
  function explorerTurn(u, cv) {
    if (u.on) { disembark(u); return; }
    var ex = cv.exploredAI || (cv.exploredAI = {}), best = null, bd = 99;
    for (var tries = 0; tries < 40; tries++) {
      var x = u.x + Math.floor(Math.random() * 25) - 12, y = u.y + Math.floor(Math.random() * 25) - 12;
      if (!Engine.inb(x, y) || Engine.isWater(x, y) || ex[x + ',' + y] || compOf(x, y) !== compOf(u.x, u.y)) continue;
      var d = Engine.dist(x, y, u.x, u.y); if (d > 3 && d < bd) { bd = d; best = [x, y]; }
    }
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) ex[(u.x + dx) + ',' + (u.y + dy)] = 1;
    u.age = (u.age || 0) + 1;
    if (!best || u.age > 60) { Engine.removeUnit(u); return; }
    u.path = Engine.findPath(u, best[0], best[1], 3000); if (u.path) Engine.followPath(u);
  }
  function diplomatTurn(u, cv) {
    if (u.on) { disembark(u); return; }
    var tgt = u.dest && Engine.cityById(u.dest);
    if (!tgt || tgt.civ === u.civ) {
      tgt = null; var bv = 0;
      S().cities.forEach(function (c) {
        if (c.civ === u.civ || S().civs[c.civ].barb || compOf(c.x, c.y) !== compOf(u.x, u.y)) return;
        var d = Engine.dist(c.x, c.y, u.x, u.y); if (d > 24) return;
        var war = Engine.atWar(u.civ, c.civ), v = 0;
        if (!(cv.emb || {})[c.civ]) v = 3;
        if (Engine.techsOnlyA(c.civ, u.civ).length && !(c.stolen || {})[u.civ] && (war || (!Engine.isCS(c.civ) && (Engine.att(u.civ, c.civ) < 0 || cv.aggr > 0.6)))) v = 5;
        if (war && !c.b.palace && Engine.inciteCost(c, u.civ) < cv.gold * 0.6) v = 8;
        v = v * 10 / (5 + d);
        if (v > bv) { bv = v; tgt = c; }
      });
      if (!tgt) { u.fort = 1; return; }
      u.dest = tgt.id;
    }
    if (Engine.dist(u.x, u.y, tgt.x, tgt.y) === 1) {
      var o = Engine.diploOptions(u, tgt), war2 = Engine.atWar(u.civ, tgt.civ), act;
      // a spy may settle in as an agent instead of acting at once
      if (o.indexOf('station') >= 0 && !Engine.isCS(tgt.civ) && Engine.agentsOf(u.civ).length < 3 && Math.random() < (U[u.type].spy ? 0.6 : 0.3)) { Engine.diploAction(u, tgt, 'station'); return; }
      if (o.indexOf('incite') >= 0 && war2 && Engine.inciteCost(tgt, u.civ) < cv.gold * 0.6) act = 'incite';
      else if (o.indexOf('steal') >= 0 && (war2 || !Engine.isCS(tgt.civ))) act = 'steal';
      else if (o.indexOf('embassy') >= 0) act = 'embassy';
      else if (war2) act = 'sabotage';
      if (act) Engine.diploAction(u, tgt, act); else u.dest = null;
      return;
    }
    u.path = Engine.findPath(u, tgt.x, tgt.y, 4000);
    if (u.path && u.path.length > 1) { u.path = u.path.slice(0, -1); Engine.followPath(u); }
    else u.dest = null;
  }
  function airTurn(u, cv) {
    var ut = U[u.type], range = Math.floor(Engine.fullMv(u) / 3), fuel = ut.fuel;
    var bases = Engine.citiesOf(cv.id).map(function (c) { return [c.x, c.y]; });
    S().units.forEach(function (s) { if (s.civ === cv.id && U[s.type].aircap) bases.push([s.x, s.y]); });
    function nearBase(x, y) { var bd = 99; bases.forEach(function (b) { bd = Math.min(bd, Engine.dist(b[0], b[1], x, y)); }); return bd; }
    if (ut.a > 0 && wars(cv).length + (S().barb != null ? 1 : 0)) {
      var best = null, bs = 0;
      S().units.forEach(function (v) {
        if (!Engine.atWar(u.civ, v.civ) || v.on) return;
        var d = Engine.dist(u.x, u.y, v.x, v.y);
        var budget = fuel ? range * fuel - nearBase(v.x, v.y) : range;
        if (d > Math.min(range, budget) || d === 0) return;
        if (Engine.aloft(v) && !ut.a2a) return;
        var o = Engine.odds(u, v.x, v.y); if (o < 0.6) return;
        var sc = o * (U[v.type].cost + (Engine.cityAt(v.x, v.y) ? 30 : 0)) / (3 + d);
        if (sc > bs) { bs = sc; best = v; }
      });
      if (best) {
        var p = Engine.findPath(u, best.x, best.y);
        if (p && p.length) { u.path = p.slice(0, -1); Engine.followPath(u); if (Engine.unitById(u.id) && u.mv > 0 && Engine.dist(u.x, u.y, best.x, best.y) === 1) Engine.step(u, best.x, best.y); }
      }
    }
    if (!Engine.unitById(u.id) || !fuel || Engine.canRefuel(u)) return;
    var home = null, hd = 99;
    bases.forEach(function (b) { var d = Engine.dist(b[0], b[1], u.x, u.y); if (d < hd) { hd = d; home = b; } });
    if (home) { u.path = Engine.findPath(u, home[0], home[1]); if (u.path) Engine.followPath(u); }
  }
