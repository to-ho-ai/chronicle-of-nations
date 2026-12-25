  /* ---------- barbarians ---------- */
  /* pirates: fight weak ships next to them, sit on sea trade routes (which robs them), raid farms and mines on the
     shore, and otherwise prowl the waters near their cove */
  function pirateTurn(u) {
    u.age = (u.age || 0) + 1;
    if (tryAdjacentAttack(u, 0.6) && (!Engine.unitById(u.id) || u.mv <= 0)) return;
    if (!Engine.unitById(u.id)) return;
    var here = Engine.idx(u.x, u.y), rt = Engine.seaRouteNear(u, 0);
    if (rt === here) { u.sit = (u.sit || 0) + 1; if (u.sit <= 5) return; }
    u.sit = 0;
    var tgt = Engine.seaRouteNear(u, 9);
    if (tgt >= 0 && tgt !== here) { u.path = Engine.findPath(u, Engine.xOf(tgt), Engine.yOf(tgt), 2500); if (u.path && u.path.length) { Engine.followPath(u); return; } }
    var loot = (S().turn - (u.raidAt || -99) >= R.PIRATES.raidEvery) ? Engine.shoreLoot(u, 7) : null;
    if (loot) {
      if (Engine.dist(u.x, u.y, loot.x, loot.y) <= 1) { if (Math.random() < 0.5) { Engine.pirateRaid(u, loot.x, loot.y); u.raidAt = S().turn; u.mv = 0; return; } u.raidAt = S().turn - R.PIRATES.raidEvery + 2; }
      u.path = Engine.findPath(u, loot.sea[0], loot.sea[1], 2500); if (u.path && u.path.length) { Engine.followPath(u); return; }
    }
    if (u.age > 60 && Math.random() < 0.1) { Engine.removeUnit(u); return; }
    // prowl: a step or two in a random direction, staying near the cove
    var cove = u.from >= 0 ? [Engine.xOf(u.from), Engine.yOf(u.from)] : [u.x, u.y];
    var opts = Engine.DIR8.map(function (d) { return [u.x + d[0], u.y + d[1]]; }).filter(function (p) { return Engine.inb(p[0], p[1]) && Engine.isWater(p[0], p[1]) && !Engine.unitsAt(p[0], p[1]).length && Engine.dist(p[0], p[1], cove[0], cove[1]) <= 8; });
    if (opts.length) { var p0 = opts[Math.floor(Math.random() * opts.length)]; Engine.step(u, p0[0], p0[1]); }
  }
  function barbTurn(cv) {
    var s = S();
    Engine.unitsOf(cv.id).slice().forEach(function (u) {
      if (!Engine.unitById(u.id)) return;
      if (Engine.isAlien(u) || U[u.type].hunter) { alienTurn(u); return; }
      if (u.camp) { campGuard(u); return; }
      if (u.mv > 0 && Engine.pillageTarget(u) && Math.random() < 0.5) Engine.pillage(u);   // barbarians burn what they can
      if (u.pirate) { pirateTurn(u); return; }
      u.age = (u.age || 0) + 1;
      if (u.age > 40) { Engine.removeUnit(u); return; }
      var tgt = u.raid && Engine.cityById(u.raid);
      if (Engine.isShip(u)) {
        var cargo = Engine.cargoOf(u);
        if (!cargo.length) { if (u.age > 6) Engine.removeUnit(u); else tryAdjacentAttack(u, 0.5); return; }
        if (!tgt) { Engine.removeUnit(u); return; }
        var spot = landingSite(tgt, cv.id);
        if (spot && Engine.dist(u.x, u.y, spot[0], spot[1]) === 1) return;   // cargo lands this turn
        if (spot) { u.path = waterNear(u, spot); if (u.path) Engine.followPath(u); }
        else Engine.removeUnit(u);
        return;
      }
      if (u.on) {
        var sp = tgt && landingSite(tgt, cv.id);
        if (sp && Engine.dist(u.x, u.y, sp[0], sp[1]) === 1) Engine.step(u, sp[0], sp[1]);
        return;
      }
      // some raiders go after the caravans on a trade route instead of a city
      if (u.rt == null) u.rt = Math.random() < 0.25 ? Engine.nearRouteTile(u, 7) : -1;
      if (u.rt >= 0) {
        var rx = Engine.xOf(u.rt), ry = Engine.yOf(u.rt);
        if (u.x === rx && u.y === ry) { u.rtT = (u.rtT || 0) + 1; if (u.rtT <= 5) { u.fort = 1; return; } u.rt = -1; }
        else { u.path = Engine.findPath(u, rx, ry, 2000); if (u.path) { Engine.followPath(u); return; } u.rt = -1; }
      }
      var comp = compOf(u.x, u.y);
      if (!tgt || compOf(tgt.x, tgt.y) !== comp) {
        tgt = null; var bd = 13;
        s.cities.forEach(function (c) { var d = Engine.dist(c.x, c.y, u.x, u.y); if (d < bd && compOf(c.x, c.y) === comp) { bd = d; tgt = c; } });
        u.raid = tgt ? tgt.id : 0;
      }
      if (tryAdjacentAttack(u, 0.5) && (!Engine.unitById(u.id) || u.mv <= 0)) return;
      if (!tgt) { if (u.age > 15) Engine.removeUnit(u); return; }
      if (Engine.dist(u.x, u.y, tgt.x, tgt.y) === 1) {
        var o = Engine.odds(u, tgt.x, tgt.y);
        if (o >= 0.25 || Math.random() < 0.35) Engine.step(u, tgt.x, tgt.y); else u.fort = 1;
        return;
      }
      u.path = Engine.findPath(u, tgt.x, tgt.y, 3000);
      if (u.path && u.path.length > 1) { u.path = u.path.slice(0, -1); Engine.followPath(u); }
    });
  }

  /* the Visitors: the ship stays where it landed; saucers go for their prey's cities (raiders) or the nearest city on the
     landmass (invaders), striking at what they can beat on the way */
  function alienTurn(u) {
    if (U[u.type].mother || U[u.type].still) return;          // the ship (or the Machine Core) never moves
    if (tryAdjacentAttack(u, 0.45) && (!Engine.unitById(u.id) || u.mv <= 0)) return;
    if (!Engine.unitById(u.id)) return;
    var s = S(), comp = compOf(u.x, u.y), tgt = u.raid && Engine.cityById(u.raid);
    if (tgt && (compOf(tgt.x, tgt.y) !== comp || (u.prey != null && tgt.civ !== u.prey))) tgt = null;
    if (!tgt) {
      var bd = 999;
      s.cities.forEach(function (c) { if (u.prey != null && c.civ !== u.prey) return; var d = Engine.dist(c.x, c.y, u.x, u.y); if (d < bd && compOf(c.x, c.y) === comp) { bd = d; tgt = c; } });
      u.raid = tgt ? tgt.id : 0;
    }
    if (!tgt) { if (u.prey != null) Engine.removeUnit(u); else u.fort = 1; return; }     // raiders with nothing left to raid fly home
    if (Engine.dist(u.x, u.y, tgt.x, tgt.y) === 1) {
      var o = Engine.odds(u, tgt.x, tgt.y);
      if (o >= 0.3 || Math.random() < 0.3) Engine.step(u, tgt.x, tgt.y); else u.fort = 1;
      return;
    }
    u.path = Engine.findPath(u, tgt.x, tgt.y, 4000);
    if (u.path && u.path.length > 1) { u.path = u.path.slice(0, -1); Engine.followPath(u); }
  }
  /* a camp's guard never leaves; it strikes at anything next to the camp it can beat */
  function campGuard(u) {
    if (!Engine.campAt(u.x, u.y)) { u.camp = 0; return; }
    var best = null, bo = 0.65;
    Engine.DIR8.forEach(function (d) {
      var x = u.x + d[0], y = u.y + d[1];
      if (!Engine.inb(x, y) || Engine.isWater(x, y) || Engine.cityAt(x, y)) return;
      if (!Engine.unitsAt(x, y).some(function (v) { return v.civ !== u.civ && !v.on; })) return;
      var o = Engine.odds(u, x, y); if (o > bo) { bo = o; best = [x, y]; }
    });
    if (best && u.mv > 0) Engine.step(u, best[0], best[1]);
    u.fort = 1;
  }

  /* ---------- city-states ---------- */
  function csBuild(c) {
    var cv = Engine.civ(c.civ), s = S();
    var here = Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ && landMil(u) && !u.on; });
    var war = wars(cv).length > 0, threat = enemyNear(c, 3), era = Engine.eraOf(cv);
    var want = 2 + (era >= 2 ? 1 : 0) + (c.size >= 8 ? 1 : 0) + (war || threat ? 1 : 0);
    if (here.length < want) return bestUnit(c, (war || threat) && here.length >= 2 && here.length % 2 ? 'atk' : 'def');
    var hasWorker = s.units.some(function (u) { return u.civ === c.civ && U[u.type].kind === 'worker'; });
    var wk = bestOfKind(c, 'worker');
    if (!hasWorker && wk && c.size >= 3 && !threat) return wk;
    var y = Engine.cityYield(c);
    var order = ['walls', 'temple', 'granary', 'library', 'market', 'harbour', 'aqueduct', 'courthouse', 'amphitheatre', 'university', 'bank', 'coastalfort', 'supermarket'];
    if (y.rawP >= 6) order.push('factory');
    if (war || cv.techs.flight) order.push('sam');
    order = order.map(function (id) { return Engine.ownB(c.civ, id); });
    for (var i = 0; i < order.length; i++) if (Engine.canBuild(c, order[i])) {
      if (B[order[i]].up >= 2 && cv.lastNet < 2 && cv.gold < 60) continue;
      return order[i];
    }
    if (here.length < want + 1) return bestUnit(c, 'def');
    return 'wealth';
  }
  function csTurn(cv) {
    var c = Engine.citiesOf(cv.id)[0];
    cv.sci = 40; cv.lux = 0;
    if (!cv.research) cv.research = chooseTech(cv);
    if (!c) return;
    if (!c.build || R.PROJECTS[c.build] || !Engine.canBuild(c, c.build) || (U[c.build] && U[c.build].kind === 'settler')) c.build = csBuild(c);
    var here = Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === cv.id && landMil(u); });
    if (U[c.build] && U[c.build].a > 0 && enemyNear(c, 3) && Engine.buyCost(c) <= cv.gold) Engine.buy(c);
    else if (cv.gold > 160 && !c.bought && !R.PROJECTS[c.build] && Engine.buyCost(c) < cv.gold - 100) Engine.buy(c);
    if (cv.gold > 120) Engine.unitsOf(cv.id).filter(function (u) { return Engine.isMil(u) && !Engine.canUpgrade(u); }).forEach(function (u) { if (cv.gold - Engine.upgradeCost(u) > 80) Engine.upgrade(u); });
    Engine.unitsOf(cv.id).slice().forEach(function (u) {
      if (!Engine.unitById(u.id)) return;
      var k = U[u.type].kind;
      if (k === 'worker') { workerTurn(u); return; }
      if (k === 'ship' || k === 'air') { u.fort = 1; return; }
      if (!Engine.isMil(u)) { Engine.removeUnit(u); return; }       // settlers, caravans and the like have no use here
      if (u.on) { disembark(u); return; }
      // strike enemies close to the city when the odds are good, but never leave the city empty
      var best = null, bo = 0.6;
      Engine.DIR8.forEach(function (d) {
        var x = u.x + d[0], y = u.y + d[1];
        if (!Engine.inb(x, y) || Engine.isWater(x, y) || Engine.cityAt(x, y) || Engine.dist(x, y, c.x, c.y) > 3) return;
        var foe = Engine.unitsAt(x, y).filter(function (v) { return v.civ !== u.civ && !v.on; });
        if (!foe.length || !Engine.atWar(u.civ, foe[0].civ)) return;
        var o = Engine.odds(u, x, y); if (o > bo) { bo = o; best = [x, y]; }
      });
      var home = u.x === c.x && u.y === c.y;
      if (best && u.mv > 0 && !(home && here.length <= 1)) { Engine.step(u, best[0], best[1]); if (!Engine.unitById(u.id)) return; }
      // fighting at its ally's side: spare troops go out after enemies within reach
      if (u.mv > 0 && Object.keys(cv.joined || {}).length && U[u.type].a > 0 && (!home || here.length > 2) && csSortie(u, cv, c)) { if (home) here = here.filter(function (v) { return v !== u; }); return; }
      if (!home && u.mv > 0) { u.path = Engine.findPath(u, c.x, c.y, 2500); if (u.path) Engine.followPath(u); else u.fort = 1; }
      else u.fort = 1;
    });
  }
  function csSortie(u, cv, c) {
    var comp = compOf(u.x, u.y), tgt = null, td = 9;
    S().units.forEach(function (v) {
      if (v.on || !Engine.atWar(cv.id, v.civ) || Engine.isBarb(v.civ) || Engine.isWater(v.x, v.y) || compOf(v.x, v.y) !== comp) return;
      var d = Engine.dist(c.x, c.y, v.x, v.y); if (d >= td || Engine.cityAt(v.x, v.y)) return;
      if (Engine.odds(u, v.x, v.y) < 0.55) return;
      td = d; tgt = v;
    });
    if (!tgt) return false;
    if (Engine.dist(u.x, u.y, tgt.x, tgt.y) === 1) { Engine.step(u, tgt.x, tgt.y); return true; }
    var p = Engine.findPath(u, tgt.x, tgt.y, 2000); if (!p || p.length < 2) return false;
    u.path = p.slice(0, -1); Engine.followPath(u);
    if (Engine.unitById(u.id) && u.mv > 0 && Engine.dist(u.x, u.y, tgt.x, tgt.y) === 1 && Engine.unitById(tgt.id)) Engine.step(u, tgt.x, tgt.y);
    return true;
  }
  /* a city-state makes peace once a war has run a few turns, unless it is fighting for its ally */
  function csPeace(cs, other) { return (cs.joined || {})[other] == null && S().turn - (cs.war[other] || S().turn) >= 4; }
  /* nations court the city-states: gifts to win or keep an alliance, and now and then a war of conquest */
  var CS_TASTE = { maritime: 1, mercantile: 1.1, cultured: 0.9, militaristic: 1 };
  function csDiplomacy(cv) {
    var s = S(); if (s.turn < 12) return;
    var myP = Engine.militaryPower(cv.id), aggrMul = { peaceful: 0.4, normal: 1, aggressive: 1.8 }[s.aggr || 'normal'] || 1;
    s.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive || !cv.met[cs.id]) return;
      var my = Engine.csInf(cs, cv.id);
      if (Engine.atWar(cv.id, cs.id)) {
        if ((cs.joined || {})[cv.id] != null) return;     // it fights for its ally; peace comes through the ally
        var since = s.turn - (cv.war[cs.id] || s.turn);
        var cc = Engine.csCity(cs), near = cc && S().units.some(function (u) { return u.civ === cv.id && landMil(u) && Engine.dist(u.x, u.y, cc.x, cc.y) <= 3; });
        if (since > 12 && !near && Math.random() < 0.1) Engine.makePeace(cv.id, cs.id);
        return;
      }
      // the strong and greedy lean on weak neighbours
      if (cv.aggr > 0.55 && cv.gold < 120 && my < R.CS.friend && cs.csAlly !== cv.id && !Engine.canBully(cv.id, cs.id) && Math.random() < 0.06 * aggrMul) {
        Engine.bully(cv.id, cs.id, Math.random() < 0.3 && cv.techs.pottery ? 'worker' : 'gold'); return;
      }
      // an ally under attack: come to its defence if strong enough
      var h0 = cs.help;
      if (cs.csAlly === cv.id && h0 && h0.vs != null && h0.vs !== cv.id && !Engine.atWar(cv.id, h0.vs) && Engine.isNation(Engine.civ(h0.vs))) {
        var foe = Engine.civ(h0.vs);
        if (!Engine.allied(cv.id, foe.id) && !(Engine.hasPact && Engine.hasPact(cv.id, foe.id)) && Engine.militaryPower(cv.id) > Engine.militaryPower(foe.id) * 0.9 && wars(cv).length < 2 && !Engine.ceasefireBlocks(cv.id, foe.id) && Math.random() < 0.2) {
          Engine.whyHint('they came to the defence of their ally, ' + cs.name); Engine.declareWar(cv.id, foe.id); return;
        }
      }
      if (cv.gold < 100 || (cv.csGiftAt || -99) > s.turn - 4) return;
      var taste = (CS_TASTE[cs.cs.type] || 1) * (cs.cs.type === 'militaristic' ? 0.7 + cv.aggr : 1);
      var allyId = cs.csAlly, target;
      if (allyId === cv.id) target = Engine.csInf(cs, allyId) < R.CS.ally + 10 ? R.CS.ally + 18 : 0;
      else if (allyId >= 0) target = Engine.csInf(cs, allyId) + 2;
      else target = R.CS.ally + 2;
      var need = target - my, per = Engine.giftValue(cv.id, 100);
      if (need <= 0 || per <= 0) return;
      var gold = Math.ceil(need / per * 2) * 50;
      var contest = allyId >= 0 && allyId !== cv.id ? 1.3 : 1;
      if (gold <= Math.min(450, cv.gold - 40) && Math.random() < 0.35 * taste * contest) { Engine.giftGold(cv.id, cs.id, gold); cv.csGiftAt = s.turn; }
      else if (my < R.CS.friend && my >= 0 && cv.gold >= 150 && Math.random() < 0.15 * taste) { Engine.giftGold(cv.id, cs.id, 100); cv.csGiftAt = s.turn; }
    });
    // the ambitious swallow a weak neighbouring city-state now and then
    if (cv.aggr > 0.6 && s.turn > 70 && !wars(cv).length && Math.random() < 0.012 * aggrMul) {
      var mine = Engine.citiesOf(cv.id), prey = null;
      s.civs.forEach(function (cs) {
        if (prey || !cs.cs || !cs.alive || !cv.met[cs.id] || cs.csAlly === cv.id || Engine.csInf(cs, cv.id) >= R.CS.friend) return;
        var cc = Engine.csCity(cs); if (!cc) return;
        if (!mine.some(function (k) { return Engine.dist(k.x, k.y, cc.x, cc.y) <= 8 && compOf(k.x, k.y) === compOf(cc.x, cc.y); })) return;
        if (myP < Engine.militaryPower(cs.id) * 3) return;
        if (cs.csAlly >= 0 && Engine.allied(cv.id, cs.csAlly)) return;
        prey = cs;
      });
      if (prey) Engine.declareWar(cv.id, prey.id);
    }
  }

  return { counterOffer: counterOffer, balanceDeal: balanceDeal, considerTerms: considerTerms, considerPact: considerPact, considerNap: considerNap, cancelPlan: function (cv) { if (cv.wp && cv.wp.stage === 'muster') { endPlan(cv); cv.tired = S().turn; return true; } return false; }, considerOpenBorders: considerOpenBorders, joinEmergency: joinEmergency, governors: governors, choosePromotions: choosePromotions, chooseDedications: chooseDedications, congressVote: congressVote, choosePantheon: choosePantheon, polScore: polScore, takeTurn: takeTurn, barbTurn: barbTurn, csTurn: csTurn, csPeace: csPeace, csBuild: csBuild, considerTrade: considerTrade, resValue: resValue, pickResSwap: pickResSwap, considerAlliance: considerAlliance,
    considerTribute: considerTribute, tributeRefused: tributeRefused, pickSwap: pickSwap, GOV_RANK: GOV_RANK, workerTurn: workerTurn, chooseBuild: chooseBuild, chooseTech: chooseTech, considerSurrender: considerSurrender, considerResearchDeal: considerResearchDeal, considerPeace: considerPeace, bestUnit: bestUnit };
})();
