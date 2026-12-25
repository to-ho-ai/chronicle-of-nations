  /* ---------- military ---------- */
  function garrisonNeed(c) { var cv = Engine.civ(c.civ); return (wars(cv).length ? 2 : 1) + (c.size >= 8 ? 1 : 0); }
  function garrisonAt(c) { return Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ && landMil(u) && u.g === c.id; }); }

  function huntShip(u, comp) {
    var s0 = S(), sh = s0.aliens && s0.aliens.ship != null && !s0.aliens.gone ? Engine.unitById(s0.aliens.ship) : (s0.twist && s0.twist.core ? Engine.unitById(s0.twist.core) : null), ut = U[u.type];
    if (!sh || u.id % 2 || ut.a < 3 || u.hp < 6 || compOf(sh.x, sh.y) !== comp || Engine.dist(u.x, u.y, sh.x, sh.y) > 24) return false;
    if (Engine.dist(u.x, u.y, sh.x, sh.y) === 1) {
      var o = Engine.odds(u, sh.x, sh.y);
      if (o >= 0.25 || sh.hp <= 5 || Math.random() < 0.35) Engine.step(u, sh.x, sh.y); else u.fort = 1;
      return true;
    }
    u.path = Engine.findPath(u, sh.x, sh.y, 4000);
    if (!u.path || u.path.length < 2) return false;
    u.path = u.path.slice(0, -1); Engine.followPath(u);
    if (Engine.unitById(u.id) && u.mv > 0) tryAdjacentAttack(u, 0.5);
    return true;
  }
  function tryAdjacentAttack(u, minOdds) {
    var best = null, bo = minOdds, ship = Engine.isShip(u);
    Engine.DIR8.forEach(function (d) {
      var x = u.x + d[0], y = u.y + d[1];
      if (!Engine.inb(x, y) || (!ship && Engine.isWater(x, y))) return;
      var foe = Engine.unitsAt(x, y).filter(function (v) { return v.civ !== u.civ && !v.on; });
      if (foe.length && foe.every(Engine.alienShielded)) return;
      var c = Engine.cityAt(x, y);
      if (ship && !foe.length) return;
      if (!foe.length && !(c && c.civ !== u.civ)) return;
      var fc = foe.length ? foe[0].civ : c.civ;
      if (!Engine.atWar(u.civ, fc)) return;
      var o = Engine.odds(u, x, y);
      if (c && !foe.length) o = 2;      // empty city: walk in
      if (c) o += 0.1;
      if (o > bo) { bo = o; best = [x, y]; }
    });
    if (best && u.mv > 0) { Engine.step(u, best[0], best[1]); return true; }
    return false;
  }

  /* archers, siege and gunships shoot first: no retaliation */
  function tryRangedShot(u) {
    var r = Engine.rangeOf(u), best = null, bv = 0;
    if (!r || u.mv <= 0) return false;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var x = u.x + dx, y = u.y + dy;
      if ((!dx && !dy) || !Engine.canRanged(u, x, y)) continue;
      var o = Engine.rangedOdds(u, x, y), v = o.kill * 3 + o.dmg / Math.max(1, o.d.hp) + (Engine.cityAt(x, y) ? 0.5 : 0);
      if (v > bv) { bv = v; best = [x, y]; }
    }
    if (!best || bv < 0.3) return false;
    Engine.rangedAttack(u, best[0], best[1]);
    return true;
  }
  function milTurn(u, cv, again) {
    var s = S();
    if (u.inv && invUnitTurn(u, cv)) return;
    if (u.on) { disembark(u); return; }
    if (u.wp && armyTurn(u, cv)) return;
    if (Engine.rangeOf(u) && tryRangedShot(u)) return;
    if (Engine.pillageTarget(u) && (u.hp <= 6 || Math.random() < 0.3 * (0.5 + (cv.aggr || 0.5)))) Engine.pillage(u);   // wreck the enemy's land: gold, and a little healing
    var comp = compOf(u.x, u.y);
    // garrison duty
    if (u.g) {
      var gc = Engine.cityById(u.g);
      if (!gc || gc.civ !== u.civ) u.g = 0;
      else if (u.x === gc.x && u.y === gc.y) {
        if (garrisonAt(gc).length > 1 || !enemyNear(gc, 1)) tryAdjacentAttack(u, 0.8);
        if (Engine.unitById(u.id) && u.x === gc.x && u.y === gc.y) u.fort = 1;
        return;
      } else { u.path = Engine.findPath(u, gc.x, gc.y); if (!u.path) { u.g = 0; if (again) { u.fort = 1; return; } } else { Engine.followPath(u); if (Engine.unitById(u.id) && u.x === gc.x && u.y === gc.y) u.fort = 1; return; } }
    }
    var cs = Engine.citiesOf(u.civ).filter(function (c) { return compOf(c.x, c.y) === comp; });
    var needy = cs.filter(function (c) { return garrisonAt(c).length < garrisonNeed(c); });
    var ut = U[u.type];
    if (needy.length && (ut.d >= ut.a || !wars(cv).length)) {
      needy.sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); });
      if (again) { u.fort = 1; return; }
      u.g = needy[0].id; return milTurn(u, cv, true);
    }
    if (Engine.worldTruce() && huntShip(u, comp)) return;       // the world against the Visitors: half the army goes for their ship
    var foes = wars(cv);
    if (barbNear(cv, 6)) foes.push(s.barb);
    if (foes.length) {
      if (tryAdjacentAttack(u, 0.55)) { if (!Engine.unitById(u.id) || u.mv <= 0) return; }
      // defend: enemy units near our cities
      var threat = null, td = 99;
      cs.forEach(function (c) {
        for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) {
          var X = c.x + dx, Y = c.y + dy; if (!Engine.inb(X, Y)) continue;
          var d = Math.max(Math.abs(dx), Math.abs(dy)); if (d >= td) continue;
          var l = Engine.unitsAt(X, Y);
          for (var q = 0; q < l.length; q++) { var v = l[q]; if (foes.indexOf(v.civ) >= 0 && landMil(v) && !v.on) { td = d; threat = v; break; } }
        }
      });
      var tgt = null;
      if (threat && Engine.dist(u.x, u.y, threat.x, threat.y) <= 6) tgt = [threat.x, threat.y];
      else {
        var bd = 1e9;
        s.cities.forEach(function (c) {
          if (foes.indexOf(c.civ) < 0 || compOf(c.x, c.y) !== comp) return;
          var d = Engine.dist(u.x, u.y, c.x, c.y);
          if (d < bd) { bd = d; tgt = [c.x, c.y]; }
        });
      }
      if (tgt) {
        var dd = Engine.dist(u.x, u.y, tgt[0], tgt[1]);
        if (dd === 1) {
          var o = Engine.odds(u, tgt[0], tgt[1]);
          var cc = Engine.cityAt(tgt[0], tgt[1]);
          if (o >= 0.4 || (cc && !Engine.enemyOn(u.civ, tgt[0], tgt[1])) || Math.random() < 0.15) Engine.step(u, tgt[0], tgt[1]);
          else u.fort = 1;
          return;
        }
        u.path = Engine.findPath(u, tgt[0], tgt[1], 3000);
        if (u.path && u.path.length > 1) { u.path = u.path.slice(0, -1); Engine.followPath(u); }
        if (Engine.unitById(u.id) && u.mv > 0) tryAdjacentAttack(u, 0.5);
        return;
      }
    }
    // clear barbarian camps near home when the odds are good
    if (!u.g && U[u.type].a > 0 && huntCamp(u, comp)) return;
    // peacetime: explore tribal villages nearby
    if (!u.g) {
      var hut = null, hd = 9;
      for (var dy = -8; dy <= 8; dy++) for (var dx = -8; dx <= 8; dx++) {
        var hx = u.x + dx, hy = u.y + dy;
        if (Engine.inb(hx, hy) && Engine.tile(hx, hy).hut && compOf(hx, hy) === comp && Math.max(Math.abs(dx), Math.abs(dy)) < hd) { hd = Math.max(Math.abs(dx), Math.abs(dy)); hut = [hx, hy]; }
      }
      if (hut) { u.path = Engine.findPath(u, hut[0], hut[1], 2000); if (u.path) { Engine.followPath(u); return; } }
    }
    // peacetime: park in the least-defended city
    if (cs.length) {
      var target = cs.slice().sort(function (a, b) {
        var na = Engine.unitsAt(a.x, a.y).length, nb = Engine.unitsAt(b.x, b.y).length;
        return na - nb || Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y);
      })[0];
      if (Engine.cityAt(u.x, u.y) && Engine.cityAt(u.x, u.y).civ === u.civ && Engine.unitsAt(u.x, u.y).length <= Engine.unitsAt(target.x, target.y).length + 1) { u.fort = 1; return; }
      u.path = Engine.findPath(u, target.x, target.y);
      if (u.path) Engine.followPath(u); else u.fort = 1;
    } else u.fort = 1;
  }

  function huntCamp(u, comp) {
    var s = S(), camp = null, cd = 99, cv0 = s.civs[u.civ];
    var quest = {}; s.civs.forEach(function (o) { if (o.cs && o.alive && o.q && o.q.k === 'camp' && cv0.met[o.id]) quest[Engine.idx(o.q.x, o.q.y)] = 1; });
    (s.camps || []).forEach(function (i) {
      var cx = Engine.xOf(i), cy = Engine.yOf(i); if (compOf(cx, cy) !== comp) return;
      var d = Engine.dist(u.x, u.y, cx, cy); if (d >= Math.min(cd, quest[i] ? 15 : 9)) return;     // a city-state's quest is worth a longer march
      var hunters = s.units.filter(function (o) { return o !== u && o.civ === u.civ && o.ct === i; }).length;
      if (hunters >= 2) return;
      if (Engine.enemyOn(u.civ, cx, cy) && Engine.odds(u, cx, cy) < 0.5) return;
      cd = d; camp = [cx, cy, i];
    });
    if (!camp) { u.ct = null; return false; }
    u.ct = camp[2];
    var guarded = Engine.enemyOn(u.civ, camp[0], camp[1]);
    if (cd === 1) { if (!guarded || Engine.odds(u, camp[0], camp[1]) >= 0.5) Engine.step(u, camp[0], camp[1]); else u.fort = 1; return true; }
    var p = Engine.findPath(u, camp[0], camp[1], 2500);
    if (!p) { u.ct = null; return false; }
    u.path = guarded ? p.slice(0, -1) : p;
    Engine.followPath(u);
    if (Engine.unitById(u.id) && u.mv > 0 && guarded && Engine.dist(u.x, u.y, camp[0], camp[1]) === 1 && Engine.odds(u, camp[0], camp[1]) >= 0.5) Engine.step(u, camp[0], camp[1]);
    return true;
  }

