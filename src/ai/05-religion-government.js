  /* ---------- religion ---------- */
  var PAN_TASTE = { sun: 3, craftsmen: 3, sea: 2, war: 1, messenger: 2.5, oral: 2, festivals: 2.5, peaks: 1.5, monuments: 2, ancestors: 2 };
  function choosePantheon(cv) {
    var free = Engine.freePantheons(); if (!free.length) return;
    var coast = Engine.citiesOf(cv.id).filter(function (c) { return Engine.coastal(c); }).length;
    var best = null, bv = -1;
    free.forEach(function (k) {
      var v = (PAN_TASTE[k] || 1) + Math.random() * 1.5;
      if (k === 'war') v += cv.aggr * 3; if (k === 'sea') v += coast; if (k === 'monuments' && (R.CIVS[cv.ci] || {}).name === 'Egyptians') v += 3;
      if (v > bv) { bv = v; best = k; }
    });
    Engine.choosePantheon(cv.id, best);
  }
  function pickBelief(kind, cv) {
    var free = Engine.freeBeliefs(kind); if (!free.length) return null;
    var w = kind === 'fb' ? { tithe: 3, holyland: 2, pilgrimage: 2, interfaith: 2, worldchurch: 2, scripture: 2.5, council: 1.5, papal: S().civs.some(function (o) { return o.cs && o.alive; }) ? 2 : 0.2 }
                          : { feed: 3, guruship: 3, zakat: 2, monastic: 2.5, choral: 2, ascetic: 2.5, holywar: 1 + cv.aggr * 3, hospitals: 1 + cv.aggr * 2, almshouses: 2.5, scriptoria: 2.5 };
    var best = null, bv = -1;
    free.forEach(function (k) { var v = (w[k] || 1) + Math.random() * 1.5; if (v > bv) { bv = v; best = k; } });
    return best;
  }
  function prophetTurn(u, cv) {
    var c = Engine.cityAt(u.x, u.y);
    if (!Engine.canFoundReligion(u)) {
      var pref = R.RELIGION.PREFER[cv.name], names = Engine.freeNames();
      var nmx = names.filter(function (n) { return n.name === pref; })[0] || names[0];
      var fr = Engine.foundReligion(u, { name: nmx ? nmx.name : cv.name + ' Faith', look: S().rels.length, fb: pickBelief('fb', cv), fl: pickBelief('fl', cv) });
      if (fr.err && Engine.unitById(u.id)) Engine.greatAct(u, 'golden');
      return;
    }
    if (cv.rel == null && S().rels.length < Engine.relMax()) {      // walk home to found it
      var home = Engine.citiesOf(cv.id).filter(function (k) { return !S().rels.some(function (r) { return r.holy === k.id; }); })
        .sort(function (a, b) { return Engine.dist(a.x, a.y, u.x, u.y) - Engine.dist(b.x, b.y, u.x, u.y); })[0];
      if (home) { u.path = Engine.findPath(u, home.x, home.y, 3000); if (u.path) { Engine.followPath(u); if (Engine.unitById(u.id) && !Engine.canFoundReligion(u)) prophetTurn(u, cv); return; } }
    }
    if (!Engine.canEnhance(u)) { var b = pickBelief('fl', cv); if (b) { Engine.enhanceReligion(u, b); return; } }
    if (cv.rel != null && preach(u, cv, 12)) return;
    Engine.greatAct(u, 'golden');
  }
  /* walk a missionary (or prophet) to the nearest city that does not follow its religion, and preach there */
  function preach(u, cv, range) {
    var t0 = Engine.spreadTargets(u);
    if (t0.length) { t0.sort(function (a, b) { return (b.civ === cv.id) - (a.civ === cv.id) || b.size - a.size; }); Engine.spreadReligion(u, t0[0]); return true; }
    var r = Engine.unitRel(u), comp = compOf(u.x, u.y), best = null, bd = range + 1;
    S().cities.forEach(function (c) {
      if (c.rel === r || Engine.isBarb(c.civ) || Engine.atWar(cv.id, c.civ) || compOf(c.x, c.y) !== comp) return;
      if (S().rels.some(function (q) { return q.holy === c.id; })) return;
      var d = Engine.dist(u.x, u.y, c.x, c.y) - (c.civ === cv.id ? 3 : 0) - c.size / 4;
      if (d < bd) { bd = d; best = c; }
    });
    if (!best) return false;
    var spot = best.civ === cv.id ? [best.x, best.y] : null;
    if (!spot) Engine.DIR8.forEach(function (d) { var x = best.x + d[0], y = best.y + d[1]; if (!spot && Engine.inb(x, y) && !Engine.isWater(x, y) && !Engine.cityAt(x, y) && !Engine.unitsAt(x, y).some(function (v) { return v.civ !== u.civ; })) spot = [x, y]; });
    if (!spot) return false;
    u.path = Engine.findPath(u, spot[0], spot[1], 2500); if (!u.path) return false;
    Engine.followPath(u);
    if (Engine.unitById(u.id) && Engine.spreadTargets(u).indexOf(best) >= 0) Engine.spreadReligion(u, best);
    return true;
  }
  function missionaryTurn(u, cv) {
    if (!preach(u, cv, 16)) { u.idle = (u.idle || 0) + 1; if (u.idle > 12) Engine.removeUnit(u); else u.fort = 1; }
  }
  function aiReligion(cv) {
    if (!cv.pantheon && (cv.faith || 0) >= R.RELIGION.pantheon) choosePantheon(cv);
    var mc = Engine.citiesOf(cv.id);
    mc.forEach(function (c) { var fc = Engine.faithBuyCost(c); if (fc && !c.bought && (cv.faith || 0) >= fc + (cv.rel != null ? Engine.missionaryCost(cv) : 0)) Engine.buyWithFaith(c); });
    if (cv.rel == null) {      // no religion of its own: spread the faith its people already hold to the rest of its cities
      var held = mc.filter(function (c) { return c.rel != null; }).sort(function (a, b) { return b.size - a.size; })[0];
      var bare = mc.filter(function (c) { return held && c.rel !== held.rel; }).length;
      var out0 = S().units.filter(function (u) { return u.civ === cv.id && U[u.type].kind === 'missionary'; }).length;
      var noSlot = S().rels.length >= Engine.relMax();
      if (held && bare && !out0 && (cv.faith || 0) >= Engine.missionaryCost(cv) + 20 && (noSlot || (cv.faith || 0) > Engine.prophetCost(cv) * 2)) Engine.buyMissionary(held);
      if (noSlot && !Engine.canFestival(cv.id) && (cv.faith || 0) > Engine.festivalCost(cv) + 100) Engine.holyFestival(cv.id);
      return;
    }
    if (!Engine.canFestival(cv.id) && (cv.faith || 0) > Engine.festivalCost(cv) + Engine.prophetCost(cv)) Engine.holyFestival(cv.id);
    var mine = S().units.filter(function (u) { return u.civ === cv.id && U[u.type].kind === 'missionary'; }).length;
    var targets = S().cities.filter(function (c) { return c.rel !== cv.rel && !Engine.atWar(cv.id, c.civ) && !Engine.isBarb(c.civ); }).length;
    if (mine < Math.max(1, Math.round(fl(cv, 'faith') / 3)) && targets && (cv.faith || 0) >= Engine.missionaryCost(cv) + 15 && Math.random() < 0.5) {
      var src = Engine.citiesOf(cv.id).filter(function (c) { return c.rel === cv.rel; }).sort(function (a, b) { return b.size - a.size; })[0];
      if (src) Engine.buyMissionary(src);
    }
  }

  function greatTurn(u, cv) {
    if (U[u.type].gp === 'faith') { prophetTurn(u, cv); return; }
    // a city-state nearby asked for a great person: walk over and hand it in
    if (u.toCS == null && Math.random() < 0.5) {
      u.toCS = -1;
      S().civs.forEach(function (cs) {
        var cc = cs.cs && cs.alive && cs.q && cs.q.k === 'gp' && cv.met[cs.id] && !Engine.atWar(cv.id, cs.id) ? Engine.csCity(cs) : null;
        if (cc && u.toCS < 0 && compOf(cc.x, cc.y) === compOf(u.x, u.y) && Engine.dist(cc.x, cc.y, u.x, u.y) <= 16) u.toCS = cs.id;
      });
    }
    if (u.toCS >= 0) {
      var tcs = Engine.civ(u.toCS), tc = tcs && tcs.alive && tcs.q && tcs.q.k === 'gp' ? Engine.csCity(tcs) : null;
      if (!tc) u.toCS = -1;
      else {
        if (Engine.giftUnitTo(u) === tcs.id) { Engine.giftUnit(u); return; }
        var spot = null;
        Engine.DIR8.forEach(function (d) { var x = tc.x + d[0], y = tc.y + d[1]; if (!spot && Engine.inb(x, y) && !Engine.isWater(x, y) && Engine.tileOwner(x, y) === tcs.id && !Engine.unitsAt(x, y).some(function (v) { return v.civ !== u.civ; })) spot = [x, y]; });
        u.path = spot ? Engine.findPath(u, spot[0], spot[1], 2500) : null;
        if (u.path) { Engine.followPath(u); if (Engine.unitById(u.id) && Engine.giftUnitTo(u) === tcs.id) Engine.giftUnit(u); return; }
        u.toCS = -1;
      }
    }
    var g = U[u.type].gp, acts = Engine.greatActs(u), c = Engine.cityAt(u.x, u.y);
    if (g === 'war') { generalTurn(u, cv); return; }
    if (!(cv.golden > 0) && Math.random() < 0.12) { Engine.greatAct(u, 'golden'); return; }
    if (g === 'science') { Engine.greatAct(u, acts.indexOf('academy') >= 0 && Math.random() < 0.35 ? 'academy' : 'discover'); return; }
    if (g === 'gold') { Engine.greatAct(u, acts[0]); return; }
    if (g === 'culture') {
      if (acts.indexOf('work') >= 0) { Engine.greatAct(u, 'work'); return; }
      var wk = U[u.type].work, room = null, rd = 1e9;
      if (wk) Engine.citiesOf(cv.id).forEach(function (k) { if (Engine.workRoom(k, wk) && compOf(k.x, k.y) === compOf(u.x, u.y)) { var d = Engine.dist(k.x, k.y, u.x, u.y); if (d < rd) { rd = d; room = k; } } });
      if (room && rd > 0) { u.path = Engine.findPath(u, room.x, room.y); if (u.path) { Engine.followPath(u); return; } }
      if (acts.indexOf('masterpiece') >= 0) { Engine.greatAct(u, 'masterpiece'); return; }
      var home = Engine.cityById(u.home); if (!home || home.civ !== u.civ) { Engine.greatAct(u, 'golden'); return; }
      u.path = Engine.findPath(u, home.x, home.y); if (u.path) Engine.followPath(u); else Engine.greatAct(u, 'golden');
      return;
    }
    if (g === 'production') {
      var tgt = null, bd = 99;
      Engine.citiesOf(cv.id).forEach(function (k) { if (B[k.build] && B[k.build].wonder && compOf(k.x, k.y) === compOf(u.x, u.y)) { var d = Engine.dist(k.x, k.y, u.x, u.y); if (d < bd) { bd = d; tgt = k; } } });
      if (!tgt && c && c.civ === u.civ && c.build && !R.PROJECTS[c.build]) tgt = c;
      if (tgt && tgt === c) { Engine.greatAct(u, 'hurry'); return; }
      if (tgt) { u.path = Engine.findPath(u, tgt.x, tgt.y); if (u.path) { Engine.followPath(u); return; } }
      Engine.greatAct(u, 'golden'); return;
    }

  }
  function maybeLaunch(cv) {
    var sp = cv.ship; if (!sp || sp.launched || !Engine.spaceReady(cv)) return;
    var enough = sp.s >= 8 && sp.c >= 4 && sp.m >= 2;
    var rival = S().civs.some(function (o) { return o !== cv && o.ship && o.ship.launched && !o.ship.lost; });
    if (enough || rival || Engine.maxTurns() - S().turn < Engine.spaceTravel(cv) + 8) Engine.launch(cv);
  }

  /* ---------- governments ---------- */
  var GOV_RANK = { anarchy: -1, despotism: 0, chiefdom: 0.5, monarchy: 1, theocracy: 1.5, republic: 2, merchant: 2.2, federation: 2.4, communism: 2.5, fascism: 2.5, autocracy: 2.6, democracy: 3, technocracy: 3.2 };
  /* how much a leader would like each government: later ones are better, and temperament tips the balance */
  function govScore(cv, g, war) {
    var p = Engine.persOf(cv), s = GOV_RANK[g] * 2;
    if (g === 'chiefdom' || g === 'monarchy' || g === 'autocracy' || g === 'fascism') s += (p.war - 5) * 0.35 + (war ? 1 : 0);
    if (g === 'communism') s += (p.wonder - 5) * 0.25 + (p.war - 5) * 0.15 - (p.trade - 5) * 0.2;
    if (g === 'technocracy') s += (p.science - 5) * 0.4 - (p.war - 5) * 0.15;
    if (g === 'federation') s += (Engine.citiesOf(cv.id).length - 8) * 0.15 + (p.expand - 5) * 0.2;
    if (g === 'theocracy') s += (p.faith - 5) * 0.5;
    if (g === 'merchant') s += (p.trade - 5) * 0.45 + (p.navy - 5) * 0.15;
    if (g === 'republic' || g === 'democracy') s += (p.science - 5) * 0.2 - (p.war - 5) * 0.25 - (war ? 1.5 : 0);
    return s;
  }
  function chooseGov(cv) {
    if (cv.gov === 'anarchy' || S().turn - (cv.govAt || -99) < 40) return;
    var war = wars(cv).length > 0, want = cv.gov || 'despotism', best = govScore(cv, want, war) + 1.5;     // changing costs anarchy: only for a clear gain
    Object.keys(R.GOVS).forEach(function (g) {
      if (g === 'anarchy' || g === cv.gov || !Engine.canGov(cv, g)) return;
      var sc = govScore(cv, g, war); if (sc > best) { best = sc; want = g; }
    });
    if (want !== cv.gov) Engine.revolution(cv, want);
  }

