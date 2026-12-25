  /* ---------- war plans ----------
     Instead of declaring war on a whim and trickling units at the enemy, a rival picks a target city,
     gathers an army in its nearest city, declares when the army is ready, marches it together and
     softens the walls with siege and ranged units before the assault.
     cv.wp = { t: target civ, city: target city id, rally: own city id, want, stage: 'muster'|'march', since, warned } */

  function defendersAt(x, y, cid) { return Engine.unitsAt(x, y).filter(function (v) { return v.civ !== cid && Engine.isMil(v) && !Engine.isShip(v); }).length; }
  function armyOf(cv) { return Engine.unitsOf(cv.id).filter(function (u) { return u.wp; }); }
  /* an army's size counts a corps as two units and an army as three */
  function armySize(l) { var n = 0; l.forEach(function (u) { n += 1 + (u.corps | 0); }); return n; }

  /* the best enemy city to aim at, reachable over land from one of our cities */
  function pickTargetCity(cv, oid) {
    var mine = Engine.citiesOf(cv.id), best = null, bs = 1e9, rally = null;
    Engine.citiesOf(oid).forEach(function (tc) {
      mine.forEach(function (c) {
        if (compOf(c.x, c.y) !== compOf(tc.x, tc.y)) return;
        var d = Engine.dist(c.x, c.y, tc.x, tc.y), nd = defendersAt(tc.x, tc.y, cv.id); if (d > 24 || nd >= 6) return;
        var s = d + defendersAt(tc.x, tc.y, cv.id) * 3 + (Engine.hasWalls(tc) ? 4 : 0) + (tc.b.palace ? 3 : 0) - Math.min(6, tc.size * 0.5);
        if (s < bs) { bs = s; best = tc; rally = c; }
      });
    });
    return best ? { city: best, rally: rally } : null;
  }

  /* begin gathering an army against another nation; returns false if there is no land route to them */
  function startPlan(cv, oid) {
    if (cv.wp || cv.human) return !!cv.wp;
    var p = pickTargetCity(cv, oid); if (!p) return false;
    var era = Engine.eraOf(cv);
    var want = Math.max(4, Math.min(12, 3 + defendersAt(p.city.x, p.city.y, cv.id) * 2 + (Engine.hasWalls(p.city) ? 1 : 0) + Math.floor(era / 2)));
    cv.wp = { t: oid, city: p.city.id, rally: p.rally.id, want: want, stage: 'muster', since: S().turn };
    return true;
  }
  function endPlan(cv) {
    armyOf(cv).forEach(function (u) { u.wp = 0; u.path = null; u.wps = 0; u.wpd = null; });
    cv.wp = null;
  }
  /* can we still go to war with them? (treaties made since the plan began) */
  function mayDeclare(cv, oid) {
    var s = S(), o = s.civs[oid];
    if (!o || !o.alive || Engine.allied(cv.id, oid)) return false;
    if (Engine.napWith(cv.id, oid) && fl(cv, 'war') < 8) return false;
    if (cv.peaceAt && cv.peaceAt[oid] && s.turn - cv.peaceAt[oid] < 20) return false;
    if (Engine.masterOf(cv.id) != null || o.master === cv.id) return false;
    if (Engine.ceasefireBlocks(cv.id, oid) && Math.random() < 0.9) return false;
    return true;
  }

  function planTurn(cv) {
    var w = cv.wp; if (!w) return;
    var s = S(), o = s.civs[w.t];
    if (!o || !o.alive) { endPlan(cv); return; }
    var rally = Engine.cityById(w.rally);
    if (!rally || rally.civ !== cv.id) { var p0 = pickTargetCity(cv, w.t); if (!p0) { endPlan(cv); return; } w.rally = p0.rally.id; rally = p0.rally; }
    var tc = Engine.cityById(w.city);
    if (tc && tc.civ === cv.id) cv.goalMet = { civ: w.t, turn: s.turn };          // we took the city we came for
    if (!tc || tc.civ !== w.t) {
      // took it (or someone else did): aim at the next one while the army is still strong
      var p = pickTargetCity(cv, w.t);
      if (!p || armyOf(cv).length < 3) { endPlan(cv); return; }
      w.city = p.city.id; tc = p.city;
    }
    var army = armyOf(cv);
    if (w.stage === 'muster') {
      // enlist spare troops on the same landmass: anything not needed to hold a city
      Engine.unitsOf(cv.id).forEach(function (u) {
        if (armySize(army) >= w.want + 2) return;
        if (u.wp || !landMil(u) || u.on || u.inv || U[u.type].a <= 0 || compOf(u.x, u.y) !== compOf(rally.x, rally.y)) return;
        if (u.g) { var gc = Engine.cityById(u.g); if (gc && garrisonAt(gc).length <= garrisonNeed(gc)) return; u.g = 0; }
        u.wp = 1; u.fort = 0; army.push(u);
      });
      var age = s.turn - w.since, atWar = Engine.atWar(cv.id, w.t);
      // troops waiting in the rally city join up into corps and armies once that is known
      army.slice().forEach(function (u) { if (Engine.unitById(u.id) && Engine.dist(u.x, u.y, rally.x, rally.y) === 0 && !Engine.corpsMate(u).err) Engine.formCorps(u); });
      army = armyOf(cv);
      var n = armySize(army), ready = n >= w.want || ((age > 24 || atWar && age > 4) && n >= Math.ceil(w.want * 0.6));
      // against walls, bring something that can break them (unless the muster has dragged on)
      var tcw = Engine.cityById(w.city), shooters0 = army.filter(function (v) { return U[v.type].kind === 'siege' || Engine.rangeOf(v); }).length;
      if (ready && tcw && Engine.hasWalls && Engine.hasWalls(tcw) && shooters0 < 1 && age < 30) ready = false;
      // a nation we are planning against may notice troops piling up near its border
      if (!w.warned && o.human && armySize(army) >= Math.ceil(w.want * 0.5) && Engine.citiesOf(o.id).some(function (c) { return Engine.dist(c.x, c.y, rally.x, rally.y) <= 10; })) {
        w.warned = 1;
        Engine.emit({ type: 'muster', civ: o.id, other: cv.id, quiet: false, x: rally.x, y: rally.y, text: 'Scouts report the ' + cv.name + ' gathering an army at ' + rally.name + ', near our border.' });
        // sometimes the leader says it outright, and could be bought off
        if (Math.random() < 0.45) { s.pending = s.pending || []; s.pending.push({ from: cv.id, to: o.id, kind: 'warning', amount: Math.max(40, Math.round(cv.gold * 0.3 + 30)) }); }
      }
      if (ready) {
        if (!Engine.atWar(cv.id, w.t)) { if (!mayDeclare(cv, w.t)) { endPlan(cv); return; } Engine.declareWar(cv.id, w.t); }
        w.stage = 'march'; w.since = s.turn;
      } else if (age > 45) endPlan(cv);
      return;
    }
    // marching: stop if peace was made, the army has melted away, or the siege has dragged on with nothing to show
    if (!Engine.atWar(cv.id, w.t)) { endPlan(cv); return; }
    if (s.turn - w.since > 30) { endPlan(cv); cv.tired = s.turn; return; }
    if (armySize(army) < Math.max(2, Math.ceil(w.want * 0.3))) {
      if (s.turn - w.since > 4) { endPlan(cv); cv.tired = s.turn; }
    }
  }

  /* recruit for a plan: the attacking city mixes siege engines in with the line troops */
  function planBuild(c, cv) {
    var w = cv.wp; if (!w || w.stage !== 'muster') return null;
    var rally = Engine.cityById(w.rally); if (!rally || compOf(c.x, c.y) !== compOf(rally.x, rally.y)) return null;
    var army = armyOf(cv), queued = Engine.citiesOf(cv.id).filter(function (k) { return k !== c && U[k.build] && U[k.build].a > 0 && U[k.build].kind !== 'ship'; }).length;
    if (armySize(army) + queued >= w.want) return null;
    if (Math.random() > 0.7) return null;
    // about a third shooters and siege engines, the rest troops that can take the city
    var shooters = army.filter(function (u) { return U[u.type].kind === 'siege' || Engine.rangeOf(u); }).length;
    var role = shooters < Math.ceil(w.want / 3) ? 'siege' : 'melee', id = bestUnit(c, role);
    if (role === 'melee' && (Engine.rangeOf({ type: id }) || U[id].kind === 'siege')) id = bestUnit(c, 'atk');
    return id;
  }

  /* a unit in a war plan: gather, then march with the others and take the city */
  function armyTurn(u, cv) {
    var w = cv.wp; if (!w) { u.wp = 0; return false; }
    // badly hurt: fall back to the nearest of our cities to heal, and rejoin once mended
    if (u.mend) {
      if (u.hp >= 8) { u.mend = 0; }
      else {
        var hc = Engine.cityById(u.mend);
        if (!hc || hc.civ !== u.civ) { u.mend = 0; u.wp = 0; return false; }
        if (u.x !== hc.x || u.y !== hc.y) { u.path = Engine.findPath(u, hc.x, hc.y, 3000); if (u.path) Engine.followPath(u); else { u.mend = 0; u.wp = 0; return false; } }
        else u.fort = 1;
        return true;
      }
    }
    if (u.hp <= 4 && !Engine.cityAt(u.x, u.y) && w.stage === 'march') {
      var near = null, nd = 99;
      Engine.citiesOf(u.civ).forEach(function (k) { var dk = Engine.dist(k.x, k.y, u.x, u.y); if (dk < nd && compOf(k.x, k.y) === compOf(u.x, u.y)) { nd = dk; near = k; } });
      if (near && nd <= 12) { u.mend = near.id; u.fort = 0; return armyTurn(u, cv); }
      u.wp = 0; return false;
    }
    if (w.stage === 'muster') {
      var r = Engine.cityById(w.rally); if (!r) return false;
      if (Engine.dist(u.x, u.y, r.x, r.y) <= 1) { u.fort = 1; return true; }
      u.path = Engine.findPath(u, r.x, r.y, 3000);
      if (u.path) Engine.followPath(u); else { u.wp = 0; return false; }
      return true;
    }
    var tc = Engine.cityById(w.city); if (!tc) return false;
    // shoot first: ranged and siege units hit the city or whatever stands next to us
    if (Engine.rangeOf(u) && u.mv > 0) {
      if (Engine.canRanged(u, tc.x, tc.y)) { Engine.rangedAttack(u, tc.x, tc.y); return true; }
      if (tryRangedShot(u)) return true;
    }
    var d = Engine.dist(u.x, u.y, tc.x, tc.y);
    // a unit that has made no headway for several turns (blocked by borders or terrain) leaves the army
    if (d > 2) { u.wps = u.wpd != null && d >= u.wpd ? (u.wps || 0) + 1 : 0; u.wpd = d; if (u.wps >= 4) { u.wp = 0; u.wps = 0; u.wpd = null; return false; } }
    else { u.wps = 0; u.wpd = d; }
    // keep together: the front waits for stragglers until close to the walls
    var army = armyOf(cv), front = 1e9, back = 0;
    army.forEach(function (v) { var dv = Engine.dist(v.x, v.y, tc.x, tc.y); front = Math.min(front, dv); back = Math.max(back, dv); });
    var siege = U[u.type].kind === 'siege' || Engine.rangeOf(u);
    if (d === 1 && !siege) {
      var defs = defendersAt(tc.x, tc.y, u.civ);
      var o = defs ? Engine.odds(u, tc.x, tc.y) : 2;
      // storm once the defenders are worn down, or when the odds are fair and enough of the army is here
      var here = army.filter(function (v) { return Engine.dist(v.x, v.y, tc.x, tc.y) <= 1; }).length;
      if (o >= 0.5 || (o >= 0.35 && here >= 3) || !defs) { Engine.step(u, tc.x, tc.y); return true; }
      if (tryAdjacentAttack(u, 0.6)) return true;
      u.fort = 1; return true;
    }
    if (siege && d <= Engine.rangeOf(u) && d >= 1) { u.fort = 1; return true; }   // in range, already fired or out of moves
    if (front > 3 && d <= front && back - front > 3) { u.fort = 1; return true; }  // wait at the front for the rest
    if (focusFire(u, cv, tc) && (!Engine.unitById(u.id) || u.mv <= 0)) return true;
    if (tryAdjacentAttack(u, 0.65) && (!Engine.unitById(u.id) || u.mv <= 0)) return true;
    var stop = siege ? Math.max(1, Engine.rangeOf(u)) : 1;
    u.path = Engine.findPath(u, tc.x, tc.y, 3000);
    if (!u.path) { u.wp = 0; return false; }
    if (u.path.length > stop) { u.path = u.path.slice(0, u.path.length - stop); Engine.followPath(u); }
    if (Engine.unitById(u.id) && u.mv > 0 && Engine.rangeOf(u) && Engine.canRanged(u, tc.x, tc.y)) Engine.rangedAttack(u, tc.x, tc.y);
    return true;
  }

  /* the army picks one wounded enemy next to it and everyone in reach hits it, rather than each unit choosing alone */
  function focusFire(u, cv, tc) {
    if (U[u.type].a <= 0 || u.mv <= 0) return false;
    var best = null, bv = -1;
    for (var d = 0; d < 8; d++) {
      var X = u.x + Engine.DIR8[d][0], Y = u.y + Engine.DIR8[d][1]; if (!Engine.inb(X, Y)) continue;
      if (X === tc.x && Y === tc.y) continue;
      var defs = defendersAt(X, Y, u.civ); if (!defs || !defs.length) continue;
      var o = Engine.odds(u, X, Y), hurt = 10 - Math.min.apply(null, defs.map(function (v) { return v.hp; }));
      var v = o + hurt * 0.04 + (cv.focus && cv.focus.x === X && cv.focus.y === Y ? 0.3 : 0);
      if (o >= 0.55 && v > bv) { bv = v; best = [X, Y]; }
    }
    if (!best) return false;
    cv.focus = { x: best[0], y: best[1], t: S().turn };
    Engine.step(u, best[0], best[1]);
    return true;
  }

  /* in wartime, cities under threat call in spare defenders from safer cities nearby; the most endangered first */
  function threatAt(c, cv) {
    var t = 0;
    for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) {
      var X = c.x + dx, Y = c.y + dy; if (!Engine.inb(X, Y)) continue;
      Engine.unitsAt(X, Y).forEach(function (v) { if (v.civ !== cv.id && Engine.isMil(v) && Engine.atWar(cv.id, v.civ)) t += U[v.type].a * (v.hp / 10); });
    }
    return t;
  }
  /* fly a spare defender from a quiet city with an Airport to a threatened one */
  function airliftDefence(cv) {
    var ports = Engine.citiesOf(cv.id).filter(function (c) { return c.b.airport; }); if (ports.length < 2) return;
    var hot = ports.map(function (c) { return [c, threatAt(c, cv)]; }).filter(function (q) { return q[1] >= 12; }).sort(function (a, b) { return b[1] - a[1]; })[0];
    if (!hot) return;
    ports.forEach(function (c) {
      if (c === hot[0] || threatAt(c, cv) > 0) return;
      var here = Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === cv.id && landMil(u); });
      if (here.length < 2) return;
      var u = here.filter(function (v) { return !Engine.canAirlift(v, hot[0]); })[0];
      if (u) Engine.airlift(u, hot[0].id);
    });
  }
  function shoreUp(cv) {
    airliftDefence(cv);
    if (!wars(cv).length) return;
    var cs = Engine.citiesOf(cv.id).map(function (c) { return [c, threatAt(c, cv)]; }).sort(function (a, b) { return b[1] - a[1]; }).map(function (q) { return q[0]; });
    cs.forEach(function (c) {
      if (!enemyNear(c, 3)) return;
      var have = garrisonAt(c).length + Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === cv.id && landMil(u) && !u.g; }).length;
      var need = garrisonNeed(c) + 1 + Math.min(2, Math.floor(threatAt(c, cv) / 12));
      for (var n = have; n < need; n++) {
        var donor = null, dd = 9;
        cs.forEach(function (k) {
          if (k === c || enemyNear(k, 4) || compOf(k.x, k.y) !== compOf(c.x, c.y)) return;
          var g = garrisonAt(k); if (g.length <= 1) return;
          var d = Engine.dist(k.x, k.y, c.x, c.y); if (d < dd) { dd = d; donor = g[g.length - 1]; }
        });
        if (!donor) break;
        donor.g = c.id; donor.fort = 0; donor.wp = 0;
      }
    });
  }

  /* warships: bombard enemy ports and blockade them when there is no fleet to fight */
  function navyStrike(u, cv) {
    var foes = wars(cv); if (!foes.length || U[u.type].a <= 0 || U[u.type].cap) return false;
    if (Engine.rangeOf(u) && tryRangedShot(u)) return true;
    var best = null, bd = 16;
    S().cities.forEach(function (c) {
      if (foes.indexOf(c.civ) < 0 || !Engine.coastal(c)) return;
      var d = Engine.dist(u.x, u.y, c.x, c.y); if (d < bd) { bd = d; best = c; }
    });
    if (!best) return false;
    if (bd <= Math.max(1, Engine.rangeOf(u))) { u.fort = 1; return true; }
    var p = waterNear(u, [best.x, best.y]); if (!p) return false;
    u.path = p; Engine.followPath(u);
    if (Engine.unitById(u.id) && u.mv > 0 && Engine.rangeOf(u)) tryRangedShot(u);
    return true;
  }

  /* ---------- nuclear missiles ----------
     A rival keeps a small arsenal as a deterrent and launches only in answer to a nuclear attack, or when
     it is losing a war badly; it aims at the biggest enemy city in range. */
  function nukeTurn(u, cv) {
    if (Engine.nukeBanned()) return;
    var s = S(), foes = wars(cv); if (!foes.length) return;
    var target = null, bs = 0;
    foes.forEach(function (fid) {
      var struck = (cv.nukedBy || {})[fid] != null && s.turn - cv.nukedBy[fid] < 40;
      var losing = (cv.lostC || 0) >= 2 && Engine.militaryPower(cv.id) < Engine.militaryPower(fid) * 0.6;
      if (!struck && !(losing && Math.random() < 0.15)) return;
      Engine.citiesOf(fid).forEach(function (c) {
        if (Engine.canLaunch(u, c.x, c.y)) return;
        var pv = Engine.nukePreview(u, c.x, c.y); if (pv.own) return;          // never hit our own troops
        var v = c.size * 2 + pv.units + (c.b.palace ? 4 : 0);
        if (v > bs) { bs = v; target = c; }
      });
    });
    if (target) Engine.launchNuke(u, target.x, target.y);
  }
  /* build one or two missiles as a deterrent once they can */
  function nukeBuild(c, cv) {
    if (!Engine.canBuild(c, 'nuke') || Math.random() > 0.04) return null;
    if (Engine.nukeBanned() && (fl(cv, 'war') < 7 || Math.random() > 0.3)) return null;     // only the reckless build in breach of the treaty
    var have = Engine.nukesOf(cv.id), queued = Engine.citiesOf(cv.id).filter(function (k) { return k.build === 'nuke'; }).length;
    var want = 1 + (wars(cv).length ? 1 : 0) + (fl(cv, 'war') >= 7 ? 1 : 0);
    return have + queued < want ? 'nuke' : null;
  }
