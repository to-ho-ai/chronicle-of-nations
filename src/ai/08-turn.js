  /* ---------- turn ---------- */
  function takeTurn(cv) {
    var s = S();
    chooseGov(cv);
    if (cv.gov !== 'anarchy') choosePolicies(cv);
    aiReligion(cv);
    var rate = Engine.govOf(cv).rate || 60;
    if (cv.gold < 40 && cv.lastNet < 0) cv.sci = Math.max(20, cv.sci - 10);
    else if (cv.gold > 150 && cv.lastNet >= 0) cv.sci = Math.min(cv.gold > 300 ? 100 : 80, cv.sci + 10);
    cv.sci = Math.min(cv.sci, rate);
    var ents = 0; Engine.citiesOf(cv.id).forEach(function (c) { ents += c.ent || 0; });
    cv.lux = ents > Engine.citiesOf(cv.id).length * 1.2 ? Math.min(20, 100 - cv.sci) : 0;
    if (!cv.research) cv.research = chooseTech(cv);
    diplomacy(cv);
    // rationing: in a hard war, for a while; and an end to it when the people grow too restless
    if (!cv.cs && !cv.barb) {
      var nw = wars(cv).filter(function (o) { return Engine.isNation(s.civs[o]); });
      if (!cv.ration && nw.length && !Engine.rationBlock(cv) && nw.some(function (o) { return Engine.militaryPower(o) > Engine.militaryPower(cv.id) * 1.2; }) && !(cv.rationEnd && s.turn - cv.rationEnd < 40) && (cv.id * 3 + s.turn) % 7 === 0) Engine.setRation(cv.id, true);
      else if (cv.ration && s.turn - cv.ration >= R.RATION.every * 1.5) Engine.setRation(cv.id, false);
    }
    csDiplomacy(cv);
    maybeLaunch(cv);
    planInvasion(cv); manageInvasion(cv);
    // at war without a plan: gather a counter-offensive against the nearest enemy we can reach by land
    if (!cv.wp && !cv.cs && wars(cv).length && !(cv.tired && S().turn - cv.tired < 10) && Math.random() < 0.15) { var fo = wars(cv).slice().sort(function (a, b) { return Engine.militaryPower(a) - Engine.militaryPower(b); }); for (var fi = 0; fi < fo.length && !cv.wp; fi++) startPlan(cv, fo[fi]); }
    planTurn(cv); shoreUp(cv);
    Engine.citiesOf(cv.id).forEach(function (c) {
      var here = Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ && landMil(u) && !u.on; });
      if (!c.build || (R.PROJECTS[c.build] && (S().turn + c.id) % 3 === 0) || (!here.length && !(U[c.build] && U[c.build].a > 0))) c.build = chooseBuild(c);
      if (U[c.build] && U[c.build].a > 0 && enemyNear(c, 2) && here.length < 2 && Engine.buyCost(c) <= cv.gold) Engine.buy(c);
    });
    // spend surplus gold on the closest-to-done project
    for (var n = 0; n < 2 && cv.gold > 120; n++) {
      var best = null, bc = 1e9;
      Engine.citiesOf(cv.id).forEach(function (c) {
        if (R.PROJECTS[c.build] || c.bought) return;
        var bcost = Engine.buyCost(c);
        if (bcost > 0 && bcost < bc) { bc = bcost; best = c; }
      });
      if (!best || bc > cv.gold - 60) break;
      Engine.buy(best);
    }
    // modernise old troops sitting in cities
    if (cv.gold > 150) {
      var olds = Engine.unitsOf(cv.id).filter(function (u) { return Engine.isMil(u) && !Engine.canUpgrade(u); })
        .sort(function (a, b) { return Engine.upgradeCost(a) - Engine.upgradeCost(b); });
      for (var oi = 0; oi < olds.length && cv.gold - Engine.upgradeCost(olds[oi]) > 100; oi++) Engine.upgrade(olds[oi]);
    }
    manageAgents(cv); if ((s.turn + cv.id) % 20 === 0) chooseFocus(cv);
    if (Engine.corpFoundable(cv.id).length && cv.gold > R.CORP.cost + 120 && Math.random() < 0.1) {
      var hq = Engine.citiesOf(cv.id).filter(function (c) { return Engine.corpsIn(c).length < R.CORP.perCity; }).sort(function (a, b) { return b.size - a.size; })[0];
      if (hq) Engine.foundCorp(hq, Engine.corpFoundable(cv.id)[0]);
    }
    var units = Engine.unitsOf(cv.id).slice();
    var order = { settler: 0, worker: 1, caravan: 1, ship: 3, air: 4 };
    units.sort(function (a, b) { return (order[U[a.type].kind] || 2) - (order[U[b.type].kind] || 2); });
    units.forEach(function (u) {
      if (!Engine.unitById(u.id) || s.over) return;
      var k = U[u.type].kind;
      if (k === 'settler') settlerTurn(u);
      else if (k === 'worker') workerTurn(u);
      else if (U[u.type].boat) boatTurn(u, cv);
      else if (k === 'ship') shipTurn(u, cv);
      else if (k === 'caravan') caravanTurn(u, cv);
      else if (k === 'explorer') explorerTurn(u, cv);
      else if (k === 'diplomat') diplomatTurn(u, cv);
      else if (k === 'air') airTurn(u, cv);
      else if (k === 'great') greatTurn(u, cv);
      else if (k === 'missionary') missionaryTurn(u, cv);
      else if (k === 'archaeologist') archaeologistTurn(u, cv);
      else if (k === 'missile') nukeTurn(u, cv);
      else milTurn(u, cv);
    });
  }

  /* sea resources in our borders that want fishing boats, not already someone's goal */
  function boatSites(cv) {
    var s = S(), out = [], goals = {};
    s.units.forEach(function (o) { if (o.civ === cv.id && U[o.type].boat && o.goal) goals[o.goal] = 1; });
    Engine.citiesOf(cv.id).forEach(function (c) {
      Engine.RAD.forEach(function (d) {
        var X = c.x + d[0], Y = c.y + d[1]; if (!Engine.inb(X, Y)) return;
        var t = Engine.tile(X, Y); if (!t.sp || !RULES.BOATS[t.sp] || t.boats || Engine.tileOwner(X, Y) !== cv.id || Engine.spSeen(t, cv.id) !== t.sp) return;
        if (!goals[X + ',' + Y]) out.push([X, Y, c]);
      });
    });
    return out;
  }
  /* work boats sail to the nearest sea resource without boats and build them */
  function boatTurn(u, cv) {
    if (!Engine.canBuildBoats(u)) { Engine.buildBoats(u); return; }
    var best = null, bd = 1e9;
    boatSites(cv).concat(u.goal ? [u.goal.split(',').map(Number)] : []).forEach(function (p) { var d = Engine.dist(u.x, u.y, p[0], p[1]); if (d < bd && !Engine.canBuildBoatsAt(u, p[0], p[1])) { bd = d; best = p; } });
    if (!best) { Engine.removeUnit(u); return; }
    var g = best[0] + ',' + best[1];
    if (!u.path || !u.path.length || u.goal !== g) { u.path = Engine.findPath(u, best[0], best[1]); u.goal = g; }
    if (u.path) Engine.followPath(u); else { u.goal = null; u.mv = 0; }
    if (Engine.unitById(u.id) && u.mv >= 0 && !Engine.canBuildBoats(u)) Engine.buildBoats(u);
  }

  /* archaeologists dig the nearest site in their own or unclaimed land (or a friend's), then retire when done */
  function archaeologistTurn(u, cv) {
    var s = S();
    if (Engine.digAt(u.x, u.y)) { var r = Engine.excavate(u); if (r.ok || !Engine.unitById(u.id)) return; }
    if (!s.digs) return;
    var best = null, bd = 1e9;
    Object.keys(s.digs).forEach(function (k) {
      var i = +k, x = Engine.xOf(i), y = Engine.yOf(i), own = Engine.tileOwner(x, y);
      if (own >= 0 && own !== cv.id && (Engine.atWar(own, cv.id) || Engine.att(own, cv.id) < 20)) return;
      if (Engine.unitsAt(x, y).some(function (o) { return o.civ !== cv.id; })) return;
      var d = Engine.dist(u.x, u.y, x, y) + (own === cv.id ? 0 : 4); if (d < bd) { bd = d; best = [x, y]; }
    });
    if (!best) { Engine.disband ? Engine.disband(u) : Engine.removeUnit(u); return; }
    if (!u.path || !u.path.length || u.goal !== best[0] + ',' + best[1]) { u.path = Engine.findPath(u, best[0], best[1]); u.goal = best[0] + ',' + best[1]; }
    if (u.path) Engine.followPath(u); else u.mv = 0;
    if (Engine.unitById(u.id) && Engine.digAt(u.x, u.y) && u.mv > 0) Engine.excavate(u);
  }

  /* agents: steal from those ahead of us, stir unrest or sabotage in wartime, rig votes otherwise */
  function manageAgents(cv) {
    (cv.agents || []).forEach(function (a) {
      var c = Engine.cityById(a.city); if (!c || c.civ === cv.id || a.m !== 'intel') return;
      var war = Engine.atWar(cv.id, c.civ), m;
      if (Engine.isCS(c.civ)) { var cs = Engine.civ(c.civ); m = cs.csAlly != null && cs.csAlly >= 0 && cs.csAlly !== cv.id && Engine.att(cv.id, cs.csAlly) < 0 ? 'coup' : 'intel'; }
      else if (war && Engine.greatNear(c) && Math.random() < 0.6) m = 'assassin';
      else if (Engine.techsOnlyA(c.civ, cv.id).length) m = 'steal';
      else if ((cv.aggr || 0.5) > 0.5 && (Engine.S.works || []).some(function (w) { return w.c === c.id; }) && Math.random() < 0.3) m = 'artheft';
      else if (war) m = B[c.build] && B[c.build].wonder ? 'wonder' : Math.random() < 0.5 ? 'unrest' : 'sabotage';
      else if (B[c.build] && B[c.build].wonder) m = 'wonder';
      else m = Engine.S.wc ? 'rig' : 'intel';
      if (Engine.missionChance(cv.id, { m: m, rank: a.rank }, c) > 0.3) Engine.setMission(cv.id, a.id, m);
    });
  }
  /* city focus: wonders and buildings in the best producer, war cities when fighting, learning or trade in big cities */
  function chooseFocus(cv) {
    var cs = Engine.citiesOf(cv.id); if (!cs.length) return;
    var top = prodOrder(cv.id), war = wars(cv).length > 0;
    cs.forEach(function (c, i) {
      var k = 'none';
      if (c === top[0]) k = 'industry';
      else if (war && c === top[1]) k = 'war';
      else if (c.size >= 8) k = fl(cv, 'science') >= fl(cv, 'trade') ? 'learning' : 'trade';
      else if (c.size <= 3 && Engine.cityYield(c).surplus <= 1) k = 'growth';
      else if (fl(cv, 'faith') >= 7 && c.size >= 5) k = 'faith';
      Engine.setFocus(c, k);
    });
  }

