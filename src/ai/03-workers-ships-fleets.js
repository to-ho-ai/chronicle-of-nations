  /* ---------- workers ---------- */
  /* gentle: the player's own work is left alone (no new farm or mine where they improved by hand) and no forest is felled */
  function jobValue(cid, x, y, c, need, gentle) {
    var t = Engine.tile(x, y), best = null, bv = 0, mine0 = gentle && t.hand === cid;
    function opt(k, v) { if (gentle && (k === 'clear' || (mine0 && (k === 'farm' || k === 'mine')))) return; if (v > bv && !Engine.canImproveAt(cid, x, y, k)) { bv = v; best = k; } }
    if (t.pol) { opt('clean', 6); return best ? [best, bv] : null; }
    var sv = Engine.spSeen(t, cid);
    if (sv && RULES.SPECIALS[sv].kind !== 'food' && !t.road && !t.mine && !t.farm) {   // hook up strategic and luxury resources
      var fresh = !Engine.resOf(cid)[sv] ? 4 : 1.6;
      opt('mine', fresh); opt('road', fresh * 0.95);
    }
    if ((t.t === 'jungle' || t.t === 'swamp') && need && !t.sp) opt('clear', 1.2);
    if (!t.mine) opt('farm', t.t === 'hills' ? 0.8 : need ? 2.4 : 1.5);
    if (!t.farm) opt('mine', t.t === 'hills' ? 2.6 : t.t === 'mountains' ? 1.0 : 0.7);
    if (t.t === 'grass' || t.t === 'plains' || t.t === 'desert') opt('road', 1.3);
    if (t.road) opt('rail', 1.1);
    if (t.t === 'mountains' && !t.tunnel) {                                   // a tunnel where the mountain parts two stretches of our own land
      var link = [[1, 0], [0, 1], [1, 1], [1, -1]].some(function (d) {
        var a = [x + d[0], y + d[1]], b = [x - d[0], y - d[1]];
        return [a, b].every(function (q) { if (!Engine.inb(q[0], q[1])) return false; var tq = Engine.tile(q[0], q[1]); return !Engine.isWater(q[0], q[1]) && (tq.t !== 'mountains' || tq.tunnel) && Engine.tileOwner(q[0], q[1]) === cid; });
      });
      if (link) opt('tunnel', 1.7);
    }
    if (t.t === 'forest' && need && !t.sp) opt('clear', 1.0);
    if (!t.resort && !t.sp && !need && Engine.resortSpot(x, y)) opt('resort', t.t === 'mountains' ? 1.9 : 1.4);
    return best ? [best, bv] : null;
  }
  function workerTurn(u) {
    if (u.job || u.mv <= 0) return;
    if (u.on) { disembark(u); return; }
    var cid = u.civ, comp = compOf(u.x, u.y), taken = {};
    S().units.forEach(function (w) {
      if (w === u || w.civ !== cid) return;
      if (w.wt) taken[w.wt[0] + ',' + w.wt[1]] = 1;
      if (w.job) taken[w.x + ',' + w.y] = 1;
    });
    if (u.wt && (taken[u.wt[0] + ',' + u.wt[1]] || Engine.canImproveAt(cid, u.wt[0], u.wt[1], u.wk))) u.wt = null;
    if (!u.wt) {
      var bs = 0;
      Engine.citiesOf(cid).forEach(function (c) {
        if (compOf(c.x, c.y) !== comp || Engine.dist(c.x, c.y, u.x, u.y) > 14) return;
        var need = Engine.cityYield(c).surplus < 4;
        var tiles = c.worked.map(function (i) { return [Engine.xOf(i), Engine.yOf(i), 1]; });
        Engine.RAD.forEach(function (d) {
          var X = c.x + d[0], Y = c.y + d[1]; if (!Engine.inb(X, Y)) return;
          var tt = Engine.tile(X, Y), sv = Engine.spSeen(tt, cid);
          if (tt.pol || (sv && tt.own === c.id && RULES.SPECIALS[sv].kind !== 'food' && !tt.road && !tt.mine && !tt.farm)) tiles.push([X, Y, 1]);
        });
        Engine.DIR8.forEach(function (d) { tiles.push([c.x + d[0], c.y + d[1], 0.6]); });
        tiles.forEach(function (p) {
          if (!Engine.inb(p[0], p[1]) || taken[p[0] + ',' + p[1]] || compOf(p[0], p[1]) !== comp) return;
          var ap = Engine.civ(cid).autoPrefs || {};
          if (ap.workBorders && Engine.tileOwner(p[0], p[1]) !== cid) return;                 // stay inside our borders
          var jv = jobValue(cid, p[0], p[1], c, need, u.gentle || ap.keepForests); if (!jv) return;
          if (ap.roadsFirst && (jv[0] === 'road' || jv[0] === 'rail')) jv = [jv[0], jv[1] * 2.2];
          var sc = jv[1] * p[2] * 10 / (Engine.jobTime(jv[0], Engine.tile(p[0], p[1]).t, Engine.tile(p[0], p[1])) / Engine.workRate(u, jv[0]) + 1.5 * Engine.dist(u.x, u.y, p[0], p[1]));
          if (sc > bs) { bs = sc; u.wt = [p[0], p[1]]; u.wk = jv[0]; }
        });
      });
    }
    if (!u.wt && !Engine.civ(cid).human && Engine.civ(cid).techs.naturalhistory) {     // nothing better to do: set aside a national park
      var pb = 99;
      Engine.citiesOf(cid).forEach(function (c) {
        if (c.size < 4 || Engine.parkStats(c).n >= 2 || compOf(c.x, c.y) !== comp) return;
        Engine.RAD.forEach(function (d) {
          var X = c.x + d[0], Y = c.y + d[1]; if (!Engine.inb(X, Y) || taken[X + ',' + Y]) return;
          var tt = Engine.tile(X, Y); if (tt.own !== c.id || c.worked.indexOf(Engine.idx(X, Y)) >= 0 || tt.sp) return;
          if (Engine.canImproveAt(cid, X, Y, 'park')) return;
          var dd = Engine.dist(u.x, u.y, X, Y) - (tt.nw ? 3 : 0); if (dd < pb) { pb = dd; u.wt = [X, Y]; u.wk = 'park'; }
        });
      });
    }
    if (!u.wt) {
      var home = Engine.citiesOf(cid).filter(function (c) { return compOf(c.x, c.y) === comp; })[0];
      if (home && (home.x !== u.x || home.y !== u.y)) { u.path = Engine.findPath(u, home.x, home.y); if (u.path) Engine.followPath(u); }
      return;
    }
    if (u.x !== u.wt[0] || u.y !== u.wt[1]) {
      u.path = Engine.findPath(u, u.wt[0], u.wt[1]);
      if (!u.path) { u.wt = null; return; }
      Engine.followPath(u);
    }
    if (Engine.unitById(u.id) && u.x === u.wt[0] && u.y === u.wt[1]) { Engine.startJob(u, u.wk); u.wt = null; }
  }

  /* ---------- ships ---------- */
  function waterNear(u, tg) {
    var opts = Engine.DIR8.map(function (d) { return [tg[0] + d[0], tg[1] + d[1]]; })
      .filter(function (p) { return Engine.inb(p[0], p[1]) && Engine.isWater(p[0], p[1]); })
      .sort(function (a, b) { return Engine.dist(a[0], a[1], u.x, u.y) - Engine.dist(b[0], b[1], u.x, u.y); });
    for (var i = 0; i < opts.length; i++) { var p = Engine.findPath(u, opts[i][0], opts[i][1], 5000); if (p) return p; }
    return null;
  }
  /* a Great Admiral: raises a fleet in wartime, otherwise sails on a famous voyage */
  function admiralTurn(u, cv) {
    var acts = Engine.greatActs(u);
    if (wars(cv).length && acts.indexOf('fleet') >= 0 && !Engine.greatAct(u, 'fleet').err) return;
    if (Engine.S.turn - (u.born || 0) < 4) return;          // stay with the fleet a little first
    if (Math.random() < 0.5 && !Engine.greatAct(u, 'voyage').err) return;
    if (!Engine.greatAct(u, 'fleet').err) return;
    Engine.greatAct(u, 'golden');
  }
  /* a storm is forecast where the ship is: run for the nearest friendly port within reach */
  function dodgeStorm(u, cv) {
    if (!Engine.opt('weather') || Engine.cityAt(u.x, u.y)) return false;
    var f = Engine.weatherAt(u.x, u.y, S().turn + 1); if (!f || f.kind !== 'storm') return false;
    var port = Engine.citiesOf(cv.id).filter(function (c) { return Engine.coastal(c); }).sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); })[0];
    if (port && Engine.dist(port.x, port.y, u.x, u.y) <= 8) { u.path = Engine.findPath(u, port.x, port.y, 2500); if (u.path && u.path.length) { Engine.followPath(u); return true; } }
    // no port near: sail out of the storm's reach if a step does it
    var out = Engine.DIR8.map(function (d) { return [u.x + d[0], u.y + d[1]]; }).filter(function (p) { return Engine.inb(p[0], p[1]) && Engine.isWater(p[0], p[1]) && !Engine.unitsAt(p[0], p[1]).some(function (v) { return v.civ !== u.civ; }) && !Engine.inFront(f, p[0], p[1]); })[0];
    if (out) { Engine.step(u, out[0], out[1]); return true; }
    return false;
  }
  function shipTurn(u, cv) {
    if (u.type === 'gadmiral') { admiralTurn(u, cv); return; }
    if (!wars(cv).length && !u.cargo && dodgeStorm(u, cv)) return;
    var ut = U[u.type], foes = wars(cv);
    if (u.inv && invShipTurn(u, cv)) return;
    if (foes.length && Engine.rangeOf(u) && !ut.cap && tryRangedShot(u)) return;
    if (ut.a > 0 && foes.length && tryAdjacentAttack(u, 0.6) && (!Engine.unitById(u.id) || u.mv <= 0)) return;
    if (ut.cap > 0) {
      var pax = Engine.cargoOf(u).filter(function (c) { return c.sea; });
      if (pax.length) {
        var tg = pax[0].sea;
        if (Engine.isWater(u.x, u.y) && Engine.dist(u.x, u.y, tg[0], tg[1]) <= 1) { u.fort = 0; return; }
        u.path = waterNear(u, tg);
        if (!u.path) { pax.forEach(function (p) { p.sea = null; }); return; }
        Engine.followPath(u); return;
      }
      var waiting = S().units.filter(function (w) { var c = Engine.cityAt(w.x, w.y); return w.civ === u.civ && w.sea && !w.on && c && c.civ === u.civ && Engine.coastal(c); })[0];
      if (waiting) {
        if (u.x !== waiting.x || u.y !== waiting.y) { u.path = Engine.findPath(u, waiting.x, waiting.y, 5000); if (u.path) Engine.followPath(u); }
        if (Engine.unitById(u.id) && u.x === waiting.x && u.y === waiting.y) Engine.board(waiting);
        return;
      }
    }
    if (ut.a > 0 && foes.length) {
      var prey = null, pd = 11;
      S().units.forEach(function (v) { if (foes.indexOf(v.civ) >= 0 && Engine.isShip(v) && Engine.isWater(v.x, v.y)) { var d = Engine.dist(u.x, u.y, v.x, v.y); if (d < pd) { pd = d; prey = v; } } });
      if (prey) {
        u.path = Engine.findPath(u, prey.x, prey.y, 4000);
        if (u.path && u.path.length > 1) { u.path = u.path.slice(0, -1); Engine.followPath(u); }
        if (Engine.unitById(u.id) && u.mv > 0) tryAdjacentAttack(u, 0.5);
        return;
      }
    }
    if (navyStrike(u, cv)) return;
    if (!foes.length && !ut.cap && cv.techs[R.WRECK.tech] && S().wrecks && S().wrecks.length) {       // salvage a wreck nearby
      var wk = S().wrecks.filter(function (w) { return Engine.dist(w.x, w.y, u.x, u.y) <= 8 && !Engine.unitsAt(w.x, w.y).some(function (v) { return v.civ !== u.civ; }); })
        .sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); })[0];
      if (wk) {
        if (u.x !== wk.x || u.y !== wk.y) { u.path = Engine.findPath(u, wk.x, wk.y, 3000); if (u.path) Engine.followPath(u); }
        if (Engine.unitById(u.id) && u.x === wk.x && u.y === wk.y && !Engine.salvageBlock(u)) Engine.salvage(u);
        if (u.path || (u.x === wk.x && u.y === wk.y)) return;
      }
    }
    var here = Engine.cityAt(u.x, u.y);
    if (here && here.civ === u.civ) { if (Engine.shipObsolete(u) && !Engine.museumBlock(u)) { Engine.museumShip(u); return; } u.fort = 1; return; }
    var ports = Engine.citiesOf(u.civ).filter(Engine.coastal).sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); });
    if (ports[0]) { u.path = Engine.findPath(u, ports[0].x, ports[0].y, 5000); if (u.path) Engine.followPath(u); else u.fort = 1; }
    else u.fort = 1;
  }

  /* ---------- sea invasion fleets ----------
     cv.inv = { t: target city, p: port city, ships: [transport ids], esc: [escort ids], units: [ids],
                want, nShips, nEsc, stage: gather|sail|land, land: [x,y], start } */
  function landingSite(tc, cid) {
    var best = null, bs = -1e9;
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
      var x = tc.x + dx, y = tc.y + dy;
      if ((!dx && !dy) || !Engine.inb(x, y) || Engine.isWater(x, y) || Engine.cityAt(x, y)) continue;
      if (Engine.unitsAt(x, y).some(function (v) { return v.civ !== cid; })) continue;
      if (!Engine.DIR8.some(function (d) { return Engine.inb(x + d[0], y + d[1]) && Engine.isWater(x + d[0], y + d[1]); })) continue;
      if (compOf(x, y) !== compOf(tc.x, tc.y)) continue;
      var sc = RULES.TERRAIN[Engine.tile(x, y).t].def * 10 - (Engine.tile(x, y).t === 'mountains' ? 6 : 0) - Engine.dist(x, y, tc.x, tc.y) * 8;
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    return best;
  }
  function fleetOf(inv) {
    return (inv.ships || []).concat(inv.esc || []).map(function (id) { return Engine.unitById(id); }).filter(Boolean);
  }
  function endInvasion(cv) {
    if (!cv.inv) return;
    S().units.forEach(function (u) { if (u.civ === cv.id && u.inv) u.inv = 0; });
    cv.inv = null; cv.invEnd = S().turn;
  }
  function planInvasion(cv) {
    var s = S();
    if (cv.inv || s.turn - (cv.invEnd || -99) < 12) return;
    var foes = wars(cv); if (!foes.length) return;
    var mine = Engine.citiesOf(cv.id); if (mine.length < 3) return;
    var comps = {}; mine.forEach(function (c) { comps[compOf(c.x, c.y)] = 1; });
    var targets = s.cities.filter(function (c) { return foes.indexOf(c.civ) >= 0; });
    if (!targets.length || targets.some(function (c) { return comps[compOf(c.x, c.y)]; })) return;   // a land war is possible
    var ports = mine.filter(function (c) { var b = bestShip(c, 'cargo'); return Engine.coastal(c) && b && U[b].cap >= 2; });
    if (!ports.length) return;
    var best = null, bd = 1e9;
    targets.forEach(function (t) {
      if (!Engine.coastal(t) || !landingSite(t, cv.id)) return;
      ports.forEach(function (p) { var d = Engine.dist(p.x, p.y, t.x, t.y) + t.size * 0.5; if (d < bd) { bd = d; best = [t, p]; } });
    });
    if (!best || bd > 40) return;
    var n = mine.length, nShips = n >= 9 ? 3 : n >= 5 ? 2 : 1;
    cv.inv = { t: best[0].id, p: best[1].id, ships: [], esc: [], units: [], nShips: nShips, nEsc: nShips > 1 ? 2 : 1,
               want: Math.min(10, 3 + Math.floor(n / 2)), stage: 'gather', start: s.turn, land: null };
  }
  function manageInvasion(cv) {
    var inv = cv.inv, s = S(); if (!inv) return;
    if (inv.ship && !inv.ships) { inv.ships = [inv.ship]; inv.esc = []; inv.nShips = 1; inv.nEsc = 1; delete inv.ship; }   // older saves
    var tc = Engine.cityById(inv.t), port = Engine.cityById(inv.p);
    if (!tc || !Engine.atWar(cv.id, tc.civ) || !port || port.civ !== cv.id || s.turn - inv.start > 80) { endInvasion(cv); return; }
    inv.ships = inv.ships.filter(function (id) { return Engine.unitById(id); });
    inv.esc = inv.esc.filter(function (id) { return Engine.unitById(id); });
    if (inv.stage !== 'gather' && !inv.ships.length) { endInvasion(cv); return; }
    if (inv.stage === 'gather') {
      var free = s.units.filter(function (u) { return u.civ === cv.id && Engine.isShip(u) && !u.inv && !Engine.cargoOf(u).length && Engine.findPath(u, port.x, port.y, 3000); })
        .sort(function (a, b) { return Engine.dist(a.x, a.y, port.x, port.y) - Engine.dist(b.x, b.y, port.x, port.y); });
      free.forEach(function (u) {
        var ut = U[u.type];
        if (ut.cap >= 2 && inv.ships.length < inv.nShips) { u.inv = 1; inv.ships.push(u.id); }
        else if (ut.a >= 4 && inv.esc.length < inv.nEsc) { u.inv = 1; inv.esc.push(u.id); }
      });
    }
    var cap = 0; inv.ships.forEach(function (id) { cap += U[Engine.unitById(id).type].cap; });
    inv.cap = cap;
    inv.units = inv.units.filter(function (id) { var u = Engine.unitById(id); return u && u.inv; });
    var want = Math.min(inv.want, cap || inv.want);
    if (inv.stage === 'gather' && inv.units.length < want) {
      var pc = compOf(port.x, port.y);
      s.units.filter(function (u) { return u.civ === cv.id && landMil(u) && !u.inv && !u.on && compOf(u.x, u.y) === pc && U[u.type].a >= U[u.type].d; })
        .sort(function (a, b) { return U[b.type].a - U[a.type].a; })
        .forEach(function (u) {
          if (inv.units.length >= want) return;
          var gc = u.g && Engine.cityById(u.g);
          if (gc && garrisonAt(gc).length <= garrisonNeed(gc)) return;    // never strip a garrison
          u.inv = 1; u.g = 0; inv.units.push(u.id);
        });
    }
    if (inv.stage === 'land') {
      var aboard = 0; fleetOf(inv).forEach(function (f) { aboard += Engine.cargoOf(f).length; });
      if (!aboard) {
        emitAI({ type: 'landing', civ: cv.id, other: tc.civ, text: 'The ' + cv.name + ' have landed an army near ' + tc.name + '!', x: inv.land[0], y: inv.land[1] });
        cv.invCount = (cv.invCount || 0) + 1;
        endInvasion(cv);
      }
    }
  }
  function emitAI(e) { if (Engine.notify) Engine.notify(e); }
  function invUnitTurn(u, cv) {
    var inv = cv.inv;
    if (!inv) { u.inv = 0; return false; }
    var port = Engine.cityById(inv.p);
    if (u.on) {
      if (inv.stage === 'land' && Engine.isWater(u.x, u.y) && inv.land) {
        var spot = inv.land, tc = Engine.cityById(inv.t);
        if (Engine.dist(u.x, u.y, spot[0], spot[1]) !== 1 || Engine.unitsAt(spot[0], spot[1]).some(function (v) { return v.civ !== u.civ; })) {
          spot = null;
          Engine.DIR8.forEach(function (d) { var x = u.x + d[0], y = u.y + d[1]; if (!spot && Engine.inb(x, y) && !Engine.isWater(x, y) && !Engine.cityAt(x, y) && !Engine.unitsAt(x, y).some(function (v) { return v.civ !== u.civ; }) && tc && compOf(x, y) === compOf(tc.x, tc.y)) spot = [x, y]; });
        }
        if (spot && u.mv > 0) { Engine.step(u, spot[0], spot[1]); if (!u.on) { u.inv = 0; u.fort = 1; } }
      }
      return true;
    }
    if (inv.stage !== 'gather' || !port) { u.inv = 0; return false; }     // missed the boat
    if (u.x === port.x && u.y === port.y) { if (Engine.shipWithRoom(u.civ, u.x, u.y)) Engine.board(u); else u.fort = 1; return true; }
    u.path = Engine.findPath(u, port.x, port.y);
    if (u.path) Engine.followPath(u); else { u.inv = 0; return false; }
    if (Engine.unitById(u.id) && u.x === port.x && u.y === port.y && Engine.shipWithRoom(u.civ, u.x, u.y)) Engine.board(u);
    return true;
  }
  /* the first transport leads; the whole fleet moves as one stack so escorts can defend it */
  function invShipTurn(u, cv) {
    var inv = cv.inv;
    if (!inv || (inv.ships.indexOf(u.id) < 0 && inv.esc.indexOf(u.id) < 0)) { u.inv = 0; return false; }
    var port = Engine.cityById(inv.p), tc = Engine.cityById(inv.t);
    if (!port || port.civ !== cv.id || !tc) { endInvasion(cv); return false; }     // home port lost, or the target city is gone
    var leader = Engine.unitById(inv.ships[0]);
    if (inv.stage === 'gather') {
      if (u.x !== port.x || u.y !== port.y) { u.path = Engine.findPath(u, port.x, port.y, 6000); if (u.path) Engine.followPath(u); return true; }
      u.fort = 1;
      if (u !== leader) return true;
      inv.units.forEach(function (id) { var w = Engine.unitById(id); if (w && !w.on && w.x === port.x && w.y === port.y) Engine.board(w); });
      var aboard = 0; fleetOf(inv).forEach(function (f) { aboard += Engine.cargoOf(f).length; });
      var fleet = fleetOf(inv), inPort = fleet.every(function (f) { return f.x === port.x && f.y === port.y; });
      var waited = S().turn - inv.start, want = Math.min(inv.want, inv.cap || inv.want);
      var ready = (aboard >= want && inPort && (inv.esc.length >= inv.nEsc || waited > 20)) ||
                  (aboard >= Math.max(2, Math.ceil(want / 2)) && waited > 28) || (aboard >= 1 && waited > 45);
      if (!ready) return true;
      // ships not yet in port are left behind
      inv.ships = inv.ships.filter(function (id) { var f = Engine.unitById(id); return f.x === port.x && f.y === port.y; });
      inv.esc = inv.esc.filter(function (id) { var f = Engine.unitById(id); if (f.x !== port.x || f.y !== port.y) { f.inv = 0; return false; } return true; });
      inv.stage = 'sail'; inv.land = landingSite(tc, cv.id); inv.warned = 0;
    }
    if (u !== leader) return true;   // the leader moves everyone
    if (inv.stage === 'sail') {
      if (!inv.land || Engine.unitsAt(inv.land[0], inv.land[1]).some(function (v) { return v.civ !== u.civ; })) inv.land = landingSite(tc, cv.id);
      if (!inv.land) { endInvasion(cv); return false; }
      var fleet2 = fleetOf(inv);
      // escorts clear enemy ships next to the fleet first
      fleet2.forEach(function (f) { if (inv.esc.indexOf(f.id) >= 0 && f.mv > 0) tryAdjacentAttack(f, 0.55); });
      fleet2 = fleetOf(inv).filter(function (f) { return f.x === u.x && f.y === u.y; });
      if (!Engine.unitById(u.id)) return true;
      if (Engine.isWater(u.x, u.y) && Engine.dist(u.x, u.y, inv.land[0], inv.land[1]) === 1) { inv.stage = 'land'; inv.landTurn = S().turn; return true; }
      var path = waterNear(u, inv.land);
      if (!path) { endInvasion(cv); return false; }
      var steps = Math.min.apply(null, fleet2.map(function (f) { return Math.floor(f.mv / 3); }));
      for (var k = 0; k < steps && k < path.length; k++) {
        var nx = path[k][0], ny = path[k][1];
        if (Engine.unitsAt(nx, ny).some(function (v) { return v.civ !== u.civ; })) {
          // an enemy blocks the way: the strongest escort attacks, the fleet waits
          var esc = fleet2.filter(function (f) { return inv.esc.indexOf(f.id) >= 0 && f.mv > 0; }).sort(function (a, b) { return Engine.odds(b, nx, ny) - Engine.odds(a, nx, ny); })[0];
          if (esc && Engine.atWar(u.civ, Engine.unitsAt(nx, ny)[0].civ)) Engine.step(esc, nx, ny);
          break;
        }
        var moved = true;
        fleet2.forEach(function (f) { if (Engine.unitById(f.id)) { var r = Engine.step(f, nx, ny); if (!r.moved) moved = false; } });
        if (!moved) break;
      }
      warnTarget(cv, inv, u);
      if (Engine.unitById(u.id) && Engine.isWater(u.x, u.y) && Engine.dist(u.x, u.y, inv.land[0], inv.land[1]) === 1) { inv.stage = 'land'; inv.landTurn = S().turn; }
      return true;
    }
    // landing: wait while troops go ashore; if they can't, find another beach
    var cargo = 0; fleetOf(inv).forEach(function (f) { cargo += Engine.cargoOf(f).length; });
    if (cargo && S().turn - (inv.landTurn || 0) > 1) { inv.stage = 'sail'; inv.land = landingSite(tc, cv.id); return invShipTurn(u, cv); }
    return true;
  }
  function warnTarget(cv, inv, lead) {
    if (inv.warned) return;
    var tc = Engine.cityById(inv.t); if (!tc) return;
    var near = Engine.citiesOf(tc.civ).some(function (c) { return Engine.dist(c.x, c.y, lead.x, lead.y) <= 5; });
    if (!near) return;
    inv.warned = 1;
    var n = fleetOf(inv).length;
    emitAI({ type: 'fleet', civ: cv.id, other: tc.civ, text: (/^[AEIOU]/.test(cv.name) ? 'An ' : 'A ') + cv.name.replace(/s$/, '') + ' fleet of ' + n + ' ship' + (n > 1 ? 's' : '') + ' has been sighted off your coast near ' + tc.name + '!', x: lead.x, y: lead.y });
  }

