/* Chronicle of Nations — ai.js
   Computer opponents: expansion, production, research, war and peace. Uses Engine only.
   Built from the parts in src/ai/ by tools/build.js: edit those, then run  node tools/build.js
*/
var AI = (function () {
  'use strict';
  var R = RULES, U = R.UNITS, B = R.BUILDINGS;
  var E = function () { return Engine; };

  function S() { return Engine.S; }
  /* a leader's personality flavor, 1-10 (5 = average) */
  function fl(cv, k) { var p = Engine.persOf(cv); return p[k] == null ? 5 : p[k]; }
  function flm(cv, k, per) { return 1 + (fl(cv, k) - 5) * (per || 0.1); }
  function wars(cv) { var o = []; for (var k in cv.war) if (cv.war[k] && S().civs[k].alive && !S().civs[k].barb) o.push(+k); return o; }
  function barbNear(cv, r) {
    var b = S().barb; if (b == null) return false;
    var cs = Engine.citiesOf(cv.id);
    return S().units.some(function (u) { return u.civ === b && cs.some(function (c) { return Engine.dist(c.x, c.y, u.x, u.y) <= (r || 6); }); });
  }

  function landMil(u) { return Engine.isMil(u) && !Engine.isShip(u) && !Engine.isAir(u); }
  /* the civ's cities by production, best first (cached for the turn) */
  function prodOrder(cid) {
    var cv = S().civs[cid];
    if (cv._po && cv._po.t === S().turn && cv._po.n === Engine.citiesOf(cid).length) return cv._po.l;
    var l = Engine.citiesOf(cid).map(function (c) { return [c, Engine.cityYield(c).p]; }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0]; });
    Object.defineProperty(cv, '_po', { value: { t: S().turn, n: l.length, l: l }, enumerable: false, configurable: true, writable: true });
    return l;
  }
  function kindOf(id) { return U[id] ? U[id].kind : null; }
  /* the build id this city should use for a generic unit kind (workers -> engineers, caravan -> freight...) */
  function bestOfKind(c, kind) {
    var best = null; buildOpts(c).forEach(function (id) { if (U[id] && U[id].kind === kind && (!best || U[id].cost >= U[best].cost)) best = id; }); return best;
  }
  function compOf(x, y) { return Engine.tile(x, y).c; }
  function bestShip(c, role) {
    var best = null, bs = -1;
    buildOpts(c).forEach(function (id) {
      var u = U[id]; if (!u || u.kind !== 'ship') return;
      if (u.aircap) return;
      var sc = role === 'cargo' ? (u.cap || 0) * 10 + u.d - u.cost * 0.01 : u.a * 10 + u.d - u.cost * 0.01;
      if ((role === 'cargo' ? u.cap || 0 : u.a) > 0 && sc > bs) { bs = sc; best = id; }
    });
    return best;
  }
  function bestUnit(c, role) {
    var opts = buildOpts(c).filter(function (id) { return U[id] && U[id].a > 0 && U[id].kind !== 'ship' && U[id].kind !== 'air'; });
    var best = 'warrior', bs = -1;
    opts.forEach(function (id) {
      var u = U[id];
      var s = role === 'def' ? u.d * 1.0 + u.a * 0.15 - u.cost * 0.004 : u.a * 1.0 + u.m * 0.6 + u.d * 0.2 - u.cost * 0.004;
      if (role === 'def' && u.kind === 'siege') s -= 5;
      if (role === 'siege') s = u.a * 1.2 + (u.kind === 'siege' ? 3 : 0) - u.cost * 0.004;
      if (role === 'melee') s = R.RANGED.units[id] || u.kind === 'siege' ? -1 : u.a * 1.0 + u.m * 0.5 + u.d * 0.3 - u.cost * 0.004;
      if (s > bs) { bs = s; best = id; }
    });
    return best;
  }

  /* nothing left worth building: pick a city project to suit the moment */
  function chooseProject(c, cv, war) {
    var hap = Engine.happiness ? Engine.happiness(c) : null, can = function (id) { return Engine.canBuild(c, id); };
    if (war && can('drills') && Engine.unitsAt(c.x, c.y).some(function (u) { return u.civ === c.civ && Engine.isMil(u) && (u.xp || 0) < R.PROJECTS.drills.cap; })) return 'drills';
    if (hap && hap.unhappy >= hap.happy && can('festival')) return 'festival';
    if (cv.gold < 40 || cv.lastNet < 0) return 'wealth';
    var fc = fl(cv, 'science') || 5, fcu = fl(cv, 'culture') || 5;
    if (fcu > fc && can('festival')) return 'festival';
    if (can('research')) return 'research';
    return 'wealth';
  }
  /* the build options of the city being decided, worked out once per decision rather than once per question */
  var BO = null;
  function buildOpts(c) { if (BO && BO.c === c) return BO.l || (BO.l = Engine.buildOptions(c)); return Engine.buildOptions(c); }
  /* on the easier levels a computer nation holds at most wonderCap wonders for each era it has reached */
  function wonderRoom(cv, dif) {
    if (!dif.wonderCap) return true;
    var have = 0, sw = S().wonders;
    var by = S().wonderBy || {};
    for (var w in sw) { if (sw[w] == null) continue; if (by[w] != null ? by[w] === cv.id : (function () { var wc = sw[w] >= 0 ? Engine.cityById(sw[w]) : null; return wc && wc.civ === cv.id; })()) have++; }    // the ones it built (not taken in war)
    return have < Math.floor(dif.wonderCap * (Engine.eraOf(cv) + 1));
  }
  /* the wonders human players are building right now */
  function humanWonders() {
    var o = {};
    S().cities.forEach(function (k) { if (k.build && B[k.build] && B[k.build].wonder && S().civs[k.civ].human) o[k.build] = 1; });
    return o;
  }
  function chooseBuild(c) {
    var prev = BO; BO = { c: c, l: null };
    try { return chooseBuild0(c); } finally { BO = prev; }
  }
  function chooseBuild0(c) {
    var s = S(), cv = Engine.civ(c.civ);
    if (cv.cs) return csBuild(c);
    var here = Engine.unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ && landMil(u) && !u.on; });
    var war = wars(cv).length > 0;
    var cs = Engine.citiesOf(c.civ), ncity = cs.length;
    var settlersOut = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].kind === 'settler'; }).length +
      cs.filter(function (k) { return k !== c && k.build === 'settlers'; }).length;
    var threatened = enemyNear(c, 3);
    var tw = s.twist;                                       // a strange world's own projects
    if (tw && here.length && tw.k === 'asteroid' && !tw.done && Engine.canBuild(c, 'pdefence') && Math.random() < 0.1 + (cv.aggr < 0.5 ? 0.1 : 0) + (Engine.dist(c.x, c.y, tw.hit[0], tw.hit[1]) < 12 ? 0.3 : 0)) return 'pdefence';
    if (tw && here.length && tw.k === 'machine' && Engine.canBuild(c, 'superai') && c.size >= 8 && fl(cv, 'science') >= 5 && !s.cities.some(function (k) { return k.civ === c.civ && k !== c && k.build === 'superai'; })) return 'superai';
    if (tw && here.length && tw.k === 'mars' && Engine.canBuild(c, 'terraformer')) return 'terraformer';
    if (here.length < 1 || (threatened && here.length < 2) || (war && here.length < 2 && c.size >= 4)) return bestUnit(c, 'def');
    // how many cities a rival aims for: its expansion flavour, the map size and the difficulty level
    var bigMap = s.w * s.h > 4000;
    if (!cv.human && !cv.cityTarget) {
      var t0 = 2 + Math.round(fl(cv, 'expand') * 0.6) + Math.floor(Math.random() * 3) + (bigMap ? 2 + Math.floor(Math.random() * 3) : 0);
      cv.cityTarget = Math.max(2, Math.round(t0 * Engine.diff().expand)); cv.cityTargetSet = 1;
    }
    var target = cv.human ? 12 : cv.cityTarget;
    var y = Engine.cityYield(c);
    // the first two cities may come from small capitals; after that a city must be size 3 to spare a settler
    if (ncity + settlersOut < target && settlersOut < (bigMap ? 2 : 1) + (ncity < 3 ? 1 : 0) && (c.size >= (ncity < 3 ? 2 : 3) || y.surplus >= 3) && y.surplus >= 1 && hasSites(cv) && !threatened) return 'settlers';
    // the space race: top production cities build parts once the Apollo Program exists
    if (Engine.canBuild(c, 'space_s') && !threatened) {
      var sp = cv.ship || { s: 0, c: 0, m: 0 }, partQ = function (k) { return cs.filter(function (x) { return x !== c && x.build === 'space_' + k; }).length; };
      var rank = prodOrder(c.civ).indexOf(c);
      if (rank < Math.max(2, Math.ceil(ncity / 3))) {
        if (Engine.canBuild(c, 'space_m') && sp.m + partQ('m') < 2) return 'space_m';
        if (Engine.canBuild(c, 'space_c') && sp.c + partQ('c') < 4) return 'space_c';
        if (sp.s + partQ('s') < 8) return 'space_s';
      }
    }
    var pb = !threatened && planBuild(c, cv); if (pb) return pb;
    var nb = !threatened && nukeBuild(c, cv); if (nb) return nb;
    var inv = cv.inv;
    if (inv && inv.stage === 'gather' && !threatened) {
      var port = Engine.cityById(inv.p);
      if (port === c) {
        var shipsQueued = cs.filter(function (k) { return k !== c && U[k.build] && U[k.build].kind === 'ship'; }).length;
        var tship = bestShip(c, 'cargo');
        if ((inv.ships || []).length + shipsQueued < inv.nShips && tship && U[tship].cap >= 2) return tship;
        var wship = bestShip(c, 'war');
        if ((inv.esc || []).length + shipsQueued < inv.nEsc && wship && U[wship].a >= 4) return wship;
      }
      if (port && port !== c && Engine.coastal(c) && compOf(c.x, c.y) === compOf(port.x, port.y) && (inv.ships || []).length < inv.nShips && Math.random() < 0.3) {
        var tship2 = bestShip(c, 'cargo'); if (tship2 && U[tship2].cap >= 2) return tship2;
      }
      if (port && compOf(c.x, c.y) === compOf(port.x, port.y) && inv.units.length < Math.min(inv.want, inv.cap || inv.want) && Math.random() < 0.6) return bestUnit(c, Math.random() < 0.35 ? 'siege' : 'atk');
    }
    var nWorkers = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].kind === 'worker'; }).length +
      cs.filter(function (k) { return k !== c && kindOf(k.build) === 'worker'; }).length;
    var wk = bestOfKind(c, 'worker'), pol = (s.polCount || 0) > 0 && Engine.RAD.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return Engine.inb(X, Y) && Engine.tile(X, Y).pol; });
    if (wk && nWorkers < Math.ceil(ncity * (cv.techs.railroad ? 1 : 0.75)) + (pol ? 2 : 0) && c.size >= 2 && !threatened) return wk;
    if (Engine.coastal(c) && Engine.canBuild(c, 'workboat') && c.size >= 2 && !threatened) {
      var nBoat = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].boat; }).length + cs.filter(function (k) { return k !== c && k.build === 'workboat'; }).length;
      var sea = Engine.RAD.filter(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!Engine.inb(X, Y)) return false; var t = Engine.tile(X, Y); return t.sp && RULES.BOATS[t.sp] && !t.boats && Engine.tileOwner(X, Y) === c.civ && Engine.spSeen(t, c.civ) === t.sp; }).length;
      if (sea && nBoat < Math.min(2, sea) && Math.random() < 0.5) return 'workboat';
    }
    var car = bestOfKind(c, 'caravan');
    if (car && c.size >= 4 && !war && Math.random() < 0.06 + fl(cv, 'trade') * 0.025) {
      var nCar = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].kind === 'caravan'; }).length + cs.filter(function (k) { return k !== c && kindOf(k.build) === 'caravan'; }).length;
      if (nCar < Math.max(1, Math.floor(ncity * (0.15 + fl(cv, 'trade') * 0.03)))) return car;
    }
    var dip = bestOfKind(c, 'diplomat');
    if (dip && c.size >= 5 && Math.random() < 0.04) {
      var nDip = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].kind === 'diplomat'; }).length;
      if (nDip < Math.max(1, Math.floor(ncity / 5))) return dip;
    }
    if (war && c.size >= 6 && Math.random() < 0.12) {
      var nAir = s.units.filter(function (u) { return u.civ === c.civ && Engine.isAir(u); }).length;
      var airOpts = buildOpts(c).filter(function (id) { return U[id] && U[id].kind === 'air'; }).sort(function (a, b) { return U[b].a - U[a].a; });
      if (airOpts.length && nAir < Math.ceil(ncity / 3)) return airOpts[0];
    }
    if (Engine.coastal(c) && !threatened) {
      var ships = s.units.filter(function (u) { return u.civ === c.civ && Engine.isShip(u); });
      var carriers = ships.filter(function (u) { return U[u.type].cap > 0; }).length +
        cs.filter(function (k) { return k !== c && U[k.build] && U[k.build].kind === 'ship' && U[k.build].cap > 0; }).length;
      if (!hasSites(cv) && seaSite(cv)) {
        if (carriers < 1) { var tr = bestShip(c, 'cargo'); if (tr) return tr; }
        else if (settlersOut < 1 && ncity < target + 1 && c.size >= 4 && y.surplus >= 1) return 'settlers';
      }
      var warships = ships.filter(function (u) { return U[u.type].a > 0; }).length;
      var ws0 = bestShip(c, 'war');
      if (war && ws0 && U[ws0].a >= 4 && warships < Math.min(3, ncity / 2) && Math.random() < 0.25) return ws0;
      if (!war && ws0 && fl(cv, 'navy') >= 7 && warships < Math.ceil(ncity * (fl(cv, 'navy') - 5) / 8) && Math.random() < 0.08) return ws0;
    }
    var mil = s.units.filter(function (u) { return u.civ === c.civ && Engine.isMil(u); }).length;
    if (war && mil < ncity * 3 && Math.random() < 0.55) return bestUnit(c, Math.random() < 0.7 ? 'atk' : 'def');
    // wonders: best production city sometimes
    var topCity = prodOrder(c.civ)[0], dif = Engine.diff();
    if (topCity === c && Math.random() < (0.15 + fl(cv, 'wonder') * 0.05) * (dif.wonders || 1) && wonderRoom(cv, dif)) {
      var ws = Object.keys(B).filter(function (id) { return B[id].wonder && Engine.canBuild(c, id); });
      if (ws.length && !cs.some(function (k) { return k !== c && B[k.build] && B[k.build].wonder; })) {
        // each leader leans to the wonders that suit them; on the easier levels they mostly leave alone the ones you are building
        var yours = humanWonders();
        var wts = ws.map(function (id) { var b = B[id]; return (1 + (b.faith ? fl(cv, 'faith') / 3 : 0) + (b.sm ? fl(cv, 'science') / 3 : 0) + (b.vet ? fl(cv, 'war') / 3 : 0) + (b.cult ? fl(cv, 'wonder') / 5 : 0)) * (yours[id] && (dif.wonders || 1) < 1 ? (dif.wonders || 1) * 0.5 : 1); });
        var tw = wts.reduce(function (a, b) { return a + b; }, 0), rw = Math.random() * tw;
        for (var wi = 0; wi < ws.length; wi++) { rw -= wts[wi]; if (rw <= 0) return ws[wi]; }
        return ws[0];
      }
    }
    // national wonders: one per nation, in a city that qualifies
    if (!war && Math.random() < 0.35) {
      var nats = Object.keys(B).filter(function (id) { return B[id].national && Engine.canBuild(c, id); });
      if (nats.length && (c === topCity || c.size >= 6)) return nats[Math.floor(Math.random() * nats.length)];
    }
    var order = [];
    if (war || threatened) order.push('walls', 'castle', 'starfort', 'defencegrid');
    if (c.size >= 8 && (c.b.palace || Engine.coastal(c))) order.push('walls', 'castle');
    if (war && Engine.coastal(c)) order.push('coastalfort');
    if (war && cv.techs.flight) order.push('sam');
    if (fl(cv, 'science') >= 8 && c.size >= 3) order.push('library');
    if (c.ent > 0 || c.size >= 5 || (fl(cv, 'faith') >= 7 && c.size >= 3)) order.push('temple');
    if (c.ent > 0 && ncity > 8) order.push('courthouse');
    if (c.ent >= 2 || c.size >= 9) order.push('amphitheatre', 'cathedral');
    if (c.ent >= 2 || c.size >= 11) order.push('operahouse', 'zoo', 'stadium');
    order.push('library', 'market');
    if (y.rawP >= 4) order.push('forge');
    if (Engine.tile(c.x, c.y).river) order.push('watermill');
    if (c.size >= 8 && fl(cv, 'culture') >= 5 && (c.id * 7 + Engine.S.turn) % 9 === 0) order.push('capsule');
    if (c.worked && c.worked.filter(function (i) { return s.tiles[i].farm; }).length >= 3) order.push('windmill');
    if ((c.routes || []).length >= 2) order.push('caravanserai');
    if (c.size >= 10) order.push('hospital');
    if (c.ent > 0 && c.size >= 10 || cv.gov === 'communism' || cv.gov === 'fascism') order.push('police');
    if (c.size >= 14 && Engine.pollutionChance(c, y) > 0) order.push('subway');
    if (c.size >= 4 && Engine.coastal(c)) order.push('harbour');
    if (c.size >= 3) order.push('granary');
    if (c.size >= 6) order.push('aqueduct');
    if (Engine.pollutionChance(c, y) > 0) order.push('masstransit', 'recycling', 'solarfarm');
    if (Engine.climateStage() >= 1) { var fr = Engine.cityFloodRisk(c); if (fr.center || fr[1] + fr[2] + fr[3] >= 3) order.unshift('floodbarrier'); }
    order.push('university', 'bank', 'printinghouse');
    if (y.rawP >= 6) order.push('workshop');
    if (c.size >= 14) order.push('sewer');
    if (c.size >= 10) order.push('supermarket');
    if (y.rawP >= 6) order.push('factory', 'powerplant', 'railstation');
    order.push('stockexchange', 'researchlab', 'datacentre');
    order.push('quantumlab', 'seedvault');
    if (Engine.S.moon && cs.filter(function (k) { return k.build === 'spaceship' || (k.build && B[k.build] && B[k.build].space); }).length === 0 && prodOrder(c.civ)[1] === c) order.push('moonbase');
    if (y.rawP >= 6 || Engine.pollutionChance(c, y) > 0) order.push('solarfarm');
    if (c.size >= 12 || c.ent >= 2) order.push('arcology');
    // archaeology: a museum in a big city, then archaeologists while there are sites to dig
    if (cv.techs.archaeology) {
      var digs = Engine.S.digs ? Object.keys(Engine.S.digs).length : 0;
      if (digs && c.size >= 6 && prodOrder(c.civ)[0] === c) order.push('museum');
      var arch = s.units.filter(function (u) { return u.civ === c.civ && U[u.type].kind === 'archaeologist'; }).length + cs.filter(function (k) { return k !== c && k.build === 'archaeologist'; }).length;
      if (digs && arch < 1 && !war && cs.some(function (k) { return Engine.workRoom(k, 'artifact'); }) && Math.random() < 0.12 + fl(cv, 'wonder') * 0.02) return 'archaeologist';
    }
    if (y.rawP >= 14) order.push('mfgplant');
    if (c.size >= 8 && Engine.coastal(c)) order.push('offshore');
    if (war) order.push('barracks');
    order = order.map(function (id) { return Engine.ownB(c.civ, id); });
    var dpick = chooseDistrict(c, cv, war);
    if (dpick && (dpick[1] >= 4 || Math.random() < 0.3)) return dpick[0];
    for (var i = 0; i < order.length; i++) if (Engine.canBuild(c, order[i])) {
      var b = B[order[i]];
      if (b.up >= 2 && cv.lastNet < 2 && cv.gold < 60) continue;
      return order[i];
    }
    if (mil < ncity * (1 + fl(cv, 'war') / 10) + 1) return bestUnit(c, mil % 2 ? 'atk' : 'def');
    if (c.loy != null && c.loy < 50 && (c.ld || 0) < 0 && !Engine.unitsAt(c.x, c.y).some(function (u) { return u.civ === c.civ && Engine.isMil(u); })) return bestUnit(c, 'def');
    if (here.length < 2 && c.size >= 6) return bestUnit(c, 'def');
    if (cv.gold > 250 && mil < ncity * 3) return bestUnit(c, mil % 2 ? 'atk' : 'def');
    return chooseProject(c, cv, war);
  }

  /* the district worth most to this city, weighed by the leader's personality: [item, value] or null */
  var DIST_FLAVOR = { campus: 'science', holy: 'faith', commercial: 'trade', port: 'navy', industrial: 'wonder', theater: 'wonder', encampment: 'war' };
  function chooseDistrict(c, cv, war) {
    var best = null, bv = 0;
    Object.keys(R.DISTRICTS).forEach(function (k) {
      if (!Engine.canBuild(c, 'd_' + k)) return;
      var site = Engine.bestDistrictSite(c, k); if (!site) return;
      var v = R.DISTRICTS[k].y ? Engine.districtValue(c, k, site[0], site[1]) : (war ? 3 : 1);
      if (k === 'holy' && cv.rel == null && !cv.pantheon) v += 1;
      if (k === 'theater' && Engine.citiesOf(cv.id).length > 2) v += 0.5;
      v *= 0.6 + fl(cv, DIST_FLAVOR[k]) / 12;
      if (v > bv) { bv = v; best = 'd_' + k; }
    });
    return best && bv >= 1.4 ? [best, bv] : null;
  }

  function cramped(cv) { return Engine.citiesOf(cv.id).length > 0 && Engine.citiesOf(cv.id).length < (cv.cityTarget || 4) && !hasSites(cv); }
  function chooseTech(cv) {
    var opts = Engine.researchOptions(cv);
    if (!opts.length) return null;
    var minEra = Math.min.apply(null, opts.map(function (id) { return Engine.TECH[id].era; }));
    var war = wars(cv).length > 0;
    var weights = opts.map(function (id) {
      var t = Engine.TECH[id], w = t.era === minEra ? 4 : 1;
      if (Engine.boosted(cv, id)) w *= 1.6;                                // a boosted technology is a bargain
      var un = Object.keys(U).filter(function (k) { return U[k].tech === id; });
      if (war && un.length) w *= 2;
      if (!cv.human) {
        var bs = Object.keys(B).filter(function (k) { return B[k].tech === id; });
        if (un.some(function (k) { return U[k].a > 0 && U[k].kind !== 'ship'; })) w *= flm(cv, 'war', 0.08);
        if (un.some(function (k) { return U[k].kind === 'ship'; })) w *= flm(cv, 'navy', 0.1);
        if (un.some(function (k) { return U[k].kind === 'caravan'; }) || bs.some(function (k) { return B[k].gm; })) w *= flm(cv, 'trade', 0.08);
        if (bs.some(function (k) { return B[k].sm; })) w *= flm(cv, 'science', 0.1);
        if (bs.some(function (k) { return B[k].faith; })) w *= flm(cv, 'faith', 0.1);
        if (bs.some(function (k) { return B[k].wonder; })) w *= flm(cv, 'wonder', 0.08);
        if (id === 'mapmaking' && cramped(cv)) w *= 8;     // boxed in on an island: boats first
      }
      if (['writing', 'bronze', 'currency', 'philosophy', 'university', 'railroad', 'monarchy', 'republic', 'sanitation', 'industrialization', 'computers', 'spaceflight', 'plastics', 'superconductor'].indexOf(id) >= 0) w *= 1.5;
      if (S().wonders.apollo != null && ['spaceflight', 'plastics', 'superconductor', 'computers', 'rocketry', 'nuclearpower', 'laser', 'refining', 'miniaturization', 'massproduction', 'advancedflight', 'nuclearfission'].indexOf(id) >= 0) w *= 3;
      return w;
    });
    var tot = weights.reduce(function (a, b) { return a + b; }, 0), r = Math.random() * tot;
    for (var i = 0; i < opts.length; i++) { r -= weights[i]; if (r <= 0) return opts[i]; }
    return opts[0];
  }

  function enemyNear(c, r) {
    var cx = c.x, cy = c.y, cid = c.civ;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      if (!Engine.inb(cx + dx, cy + dy)) continue;
      var l = Engine.unitsAt(cx + dx, cy + dy);
      for (var i = 0; i < l.length; i++) { var u = l[i]; if (u.civ !== cid && Engine.atWar(cid, u.civ) && Engine.isMil(u)) return true; }
    }
    return false;
  }
  /* tiles closer than 4 to any city (rebuilt when cities change) */
  var nearGrid = null, nearKey = '';
  function cityNear(x, y) {
    var s = S(), key = s.turn + ':' + s.cities.length + ':' + s.nid;
    if (key !== nearKey || !nearGrid || nearGrid.length !== s.w * s.h) {
      nearKey = key; nearGrid = new Uint8Array(s.w * s.h);
      s.cities.forEach(function (c) { for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) { var X = c.x + dx, Y = c.y + dy; if (Engine.inb(X, Y)) nearGrid[Engine.idx(X, Y)] = 1; } });
    }
    return nearGrid[Engine.idx(x, y)] === 1;
  }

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

  /* ---------- diplomacy ---------- */
  function sharedEnemy(a, b) {
    var A = S().civs[a], Bc = S().civs[b];
    for (var k in A.war) if (A.war[k] && Bc.war[k] && S().civs[k].alive) return +k;
    return null;
  }
  /* will cv, losing a war against other, surrender as its vassal? */
  function considerSurrender(cv, other) {
    if (Engine.surrenderBlock(other, cv.id)) return false;
    return Math.random() < 0.55 + (5 - fl(cv, 'war')) * 0.06;
  }
  /* the losing side weighs the winner's terms: it takes them when tired of the war or clearly beaten */
  function considerTerms(cv, winner, t) {
    if (!t) return false;
    var tired = Engine.weary(cv.id, winner), pts = Engine.warPoints(winner, cv.id), cost = t._cost || 0;
    if (pts < RULES.TERMS.min) return false;
    // terms within the winner's war score are fair; asking more needs a very tired loser
    if (Engine.warScore(winner, cv.id) < 1.3) return false;              // not beaten in the field: fight on
    return cost <= pts ? (tired + pts > 40 || Math.random() < 0.15) : (tired > 50 + (cost - pts) && Math.random() < 0.4);
  }
  /* a defensive pact appeals when both fear the same stronger neighbour, or one is already at war */
  function considerPact(cv, other) {
    if (Engine.atWar(cv.id, other) || Engine.allied(cv.id, other) || Engine.hasPact(cv.id, other)) return false;
    if (Engine.att(cv.id, other) < 12) return false;
    var me0 = Engine.militaryPower(cv.id), s = S();
    var feared = s.civs.some(function (t) { return t.alive && Engine.isNation(t) && t.id !== cv.id && t.id !== other && cv.met[t.id] && s.civs[other].met[t.id] && Engine.att(cv.id, t.id) < 10 && Engine.militaryPower(t.id) > me0 * 1.25; });
    return feared || wars(cv).length > 0 || Engine.coalitionVs() != null && Engine.inCoalition(cv.id) && Engine.inCoalition(other);
  }
  function considerPeace(cv, other) {
    var mst = Engine.masterOf(cv.id); if (mst != null && mst !== other && Engine.atWar(mst, other)) return false;   // a vassal makes peace only with its master
    var since = Engine.S.turn - (cv.war[other] || Engine.S.turn);
    var ratio = Engine.militaryPower(cv.id) / Math.max(1, Engine.militaryPower(other));
    var a = Engine.att(cv.id, other);
    var grudge = Engine.grievances(cv.id, other) >= 40 ? 0.12 : 0;
    return since >= 5 && (ratio < 1 || Math.random() < 0.3 + Math.max(0, a + 60) / 300 + (5 - fl(cv, 'war')) * 0.03 - grudge);
  }
  /* deals offered to an AI. offer/ask: { tech, gold } from the proposer's point of view */
  /* what access to a resource is worth to nation cid */
  function resValue(r, cid) {
    var sp = RULES.SPECIALS[r], cv = S().civs[cid];
    if (sp.kind === 'luxury') return 45;
    var use = 0;
    for (var k in U) if (U[k].res === r && Engine.knows(cv, U[k].tech)) use++;
    for (k in B) if (B[k].res === r && Engine.knows(cv, B[k].tech)) use += 2;
    return use ? 50 + use * 12 : 15;
  }
  function considerTrade(cv, other, offer, ask) {
    if (Engine.atWar(cv.id, other)) return false;
    if (Engine.coalitionVs() === other && Engine.inCoalition(cv.id)) return false;      // no help for the runaway leader
    if (Engine.embargoed(cv.id, other) && (offer.tech || offer.res || ask.tech || ask.res)) return false;
    var a = Engine.att(cv.id, other);
    if ((ask.tech || ask.res) && a < -30) return false;
    if (ask.map && a < -10) return false;                                                // no maps for those they distrust
    var gain = (offer.tech ? Engine.techValue(offer.tech) : 0) + (offer.gold || 0) + (offer.res ? resValue(offer.res, cv.id) : 0) + (offer.gpt || 0) * R.DEALS.turns * 0.8 + (offer.map ? Engine.mapValue(other, cv.id) : 0);
    var cost = (ask.tech ? Engine.techValue(ask.tech) : 0) + (ask.gold || 0) + (ask.res ? resValue(ask.res, other) * 0.5 : 0) + (ask.gpt || 0) * R.DEALS.turns +
      (ask.map ? Engine.mapValue(cv.id, other) * (1 + (cv.aggr || 0.5) * 0.6) + 10 : 0);      // a warlike leader guards its map more closely
    if (ask.gpt && cv.lastNet != null && cv.lastNet < ask.gpt) return false;          // cannot afford it every turn
    if (!cost) return true;
    var need = a >= 40 ? 0.75 : a >= 10 ? 0.9 : a >= -20 ? 1.0 : 1.35;
    return gain >= cost * need;
  }
  /* "What would they accept?": fill in a deal this leader would take, changing as little as possible.
     If you only ask, it finds what you could add from your side; if you only give, what they would give back. */
  function balanceDeal(cv, other, give, ask) {
    var me = Engine.civ(other), empty = function (d) { return !d.tech && !d.res && !d.gold && !d.gpt && !d.map; };
    if (Engine.atWar(cv.id, other)) return null;
    function merge(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (k in b) if (b[k] && !o[k]) o[k] = b[k]; return o; }
    var golds = [25, 50, 100, 200, 400], emb = Engine.embargoed(cv.id, other);
    if (empty(ask)) {
      if (empty(give)) return null;
      // what would they give back for this?
      var theirs = emb ? [] : Engine.techsOnlyA(cv.id, other).sort(function (a, b) { return Engine.techValue(b) - Engine.techValue(a); });
      for (var i = 0; i < theirs.length; i++) if (considerTrade(cv, other, give, { tech: theirs[i] })) return { give: give, ask: { tech: theirs[i] } };
      if (!give.map && Engine.mapGain(cv.id, other) >= 8 && considerTrade(cv, other, give, { map: 1 })) return { give: give, ask: { map: 1 } };
      for (i = golds.length - 1; i >= 0; i--) if (golds[i] <= cv.gold && considerTrade(cv, other, give, { gold: golds[i] })) return { give: give, ask: { gold: golds[i] } };
      return { give: give, ask: {} };
    }
    if (considerTrade(cv, other, give, ask)) return { give: give, ask: ask };
    // what could you add from your side?  smallest first
    var adds = [];
    if (!give.gold && !ask.gold) golds.forEach(function (g) { if (g <= me.gold) adds.push({ gold: g }); });     // never gold for gold
    if (!give.tech && !emb) Engine.techsOnlyA(other, cv.id).forEach(function (t) { adds.push({ tech: t }); });
    if (!give.res && !emb) Engine.resOnlyA(other, cv.id).forEach(function (r) { adds.push({ res: r }); });
    if (!give.gpt && !ask.gpt) R.DEALS.gpt.forEach(function (g) { adds.push({ gpt: g }); });
    if (!give.map && !ask.map && Engine.mapGain(other, cv.id) >= 8) adds.push({ map: 1 });
    function worth(d) { return (d.gold || 0) + (d.tech ? Engine.techValue(d.tech) : 0) + (d.res ? resValue(d.res, cv.id) : 0) + (d.gpt || 0) * R.DEALS.turns * 0.8 + (d.map ? Engine.mapValue(other, cv.id) : 0); }
    adds.sort(function (a, b) { return worth(a) - worth(b); });
    for (i = 0; i < adds.length; i++) { var g1 = merge(give, adds[i]); if (considerTrade(cv, other, g1, ask)) return { give: g1, ask: ask }; }
    for (i = 0; i < adds.length; i++) for (var j = i + 1; j < adds.length; j++) {
      if (Object.keys(adds[i])[0] === Object.keys(adds[j])[0]) continue;
      var g2 = merge(merge(give, adds[i]), adds[j]); if (considerTrade(cv, other, g2, ask)) return { give: g2, ask: ask };
    }
    return null;
  }
  /* when an offer is turned down: the nearest deal they would take, either by adding from your side
     (as balanceDeal does) or by asking them for less. null if there is none. */
  function counterOffer(cv, other, give, ask) {
    var b = balanceDeal(cv, other, give, ask);
    if (b && (b.ask.tech || b.ask.res || b.ask.gold || b.ask.gpt || b.ask.map || !(ask.tech || ask.res || ask.gold || ask.gpt || ask.map))) return { give: b.give, ask: b.ask, how: 'more' };
    if (Engine.atWar(cv.id, other)) return null;
    function copy(d) { var o = {}; for (var k in d) o[k] = d[k]; return o; }
    var tries = [];
    if (ask.gold) [400, 200, 100, 50, 25].filter(function (g) { return g < ask.gold; }).forEach(function (g) { var a = copy(ask); a.gold = g; tries.push(a); });
    if (ask.gpt) R.DEALS.gpt.filter(function (g) { return g < ask.gpt; }).reverse().forEach(function (g) { var a = copy(ask); a.gpt = g; tries.push(a); });
    if (ask.tech) Engine.techsOnlyA(cv.id, other).filter(function (t) { return Engine.techValue(t) < Engine.techValue(ask.tech); })
      .sort(function (a, b) { return Engine.techValue(b) - Engine.techValue(a); }).forEach(function (t) { var a = copy(ask); a.tech = t; tries.push(a); });
    var parts = ['tech', 'res', 'gold', 'gpt', 'map'].filter(function (k) { return ask[k]; });
    if (parts.length > 1) parts.forEach(function (k) { var a = copy(ask); delete a[k]; tries.push(a); });
    for (var i = 0; i < tries.length; i++) if (considerTrade(cv, other, give, tries[i])) return { give: give, ask: tries[i], how: 'less' };
    return null;
  }
  function considerResearchDeal(cv, other) {
    if (Engine.atWar(cv.id, other)) return false;
    return Engine.att(cv.id, other) >= 5 && cv.gold >= Engine.researchCost(cv.id) + 30 && fl(cv, 'science') >= 4;
  }
  /* open borders: friends say yes; the wary and the warlike keep their gates shut */
  function considerOpenBorders(cv, other) {
    if (Engine.atWar(cv.id, other)) return false;
    var a = Engine.att(cv.id, other);
    return a >= 10 - (fl(cv, 'trade') || 5) * 2 + (cv.aggr || 0.5) * 10;
  }
  /* a non-aggression pact: yes, unless we hate them, are planning a war on them, or they have wronged us */
  function considerNap(cv, other) {
    if (Engine.napBlock(cv.id, other)) return false;
    if (Engine.att(cv.id, other) < -5 || (cv.wp && cv.wp.t === other) || Engine.justified(cv.id, other)) return false;
    return fl(cv, 'war') < 8 || Engine.militaryPower(other) > Engine.militaryPower(cv.id);
  }
  function considerAlliance(cv, other) {
    if (Engine.atWar(cv.id, other) || Engine.allied(cv.id, other)) return false;
    var a = Engine.att(cv.id, other);
    var need = 60 - (fl(cv, 'loyal') - 5) * 4;
    if ((cv.betray || {})[other] != null) return false;
    return sharedEnemy(cv.id, other) != null ? a >= 10 : a >= need;
  }
  function considerTribute(cv, other, amount) {
    var ratio = Engine.militaryPower(cv.id) / Math.max(1, Engine.militaryPower(other));
    Engine.grieve(cv.id, other, R.GRIEVANCE.tribute, 'demanded tribute', true);
    if (ratio < 0.6 && cv.gold >= amount) { Engine.adjAtt(cv.id, other, -25); return true; }
    Engine.adjAtt(cv.id, other, -15);
    if (ratio > 1.2 && Math.random() < cv.aggr * 0.6 && !Engine.ceasefireBlocks(cv.id, other)) { Engine.whyHint('the ' + S().civs[other].name + ' demanded tribute from them'); Engine.declareWar(cv.id, other); }
    return false;
  }
  function tributeRefused(cv, other) {
    Engine.adjAtt(cv.id, other, -20);
    if (Math.random() < 0.35 + cv.aggr * 0.4 && !Engine.ceasefireBlocks(cv.id, other)) { Engine.whyHint('the ' + S().civs[other].name + ' refused to pay them tribute'); Engine.declareWar(cv.id, other); }
  }
  function pickResSwap(a, b) {
    var give = Engine.resOnlyA(a, b), get = Engine.resOnlyA(b, a);
    if (!give.length || !get.length) return null;
    give.sort(function (x, y) { return resValue(x, b) - resValue(y, b); });
    get.sort(function (x, y) { return resValue(y, a) - resValue(x, a); });
    return { give: give[0], get: get[0] };
  }
  function pickSwap(a, b) {
    var give = Engine.techsOnlyA(a, b), get = Engine.techsOnlyA(b, a);
    if (!give.length || !get.length) return null;
    give.sort(function (x, y) { return Engine.techValue(x) - Engine.techValue(y); });
    get.sort(function (x, y) { return Engine.techValue(y) - Engine.techValue(x); });
    return { give: give[0], get: get[0] };
  }
  function ask(cv, kind, gap) { cv.askAt = cv.askAt || {}; if ((cv.askAt[kind] || -99) > S().turn - gap) return false; cv.askAt[kind] = S().turn; return true; }
  function diplomacy(cv) {
    var s = S();
    if (s.turn < 30) return;
    var myP = Engine.militaryPower(cv.id), myWars = wars(cv);
    s.pending = s.pending || [];
    s.civs.forEach(function (o) {
      if (o.id === cv.id || !o.alive || !cv.met[o.id] || o.barb || o.cs) return;
      var ratio = myP / Math.max(1, Engine.militaryPower(o.id));
      // attitude drifts toward how things stand between us
      var shared = sharedEnemy(cv.id, o.id) != null;
      var goal = (Engine.allied(cv.id, o.id) ? 60 : cv.war[o.id] ? -60 : 0) + (shared ? 20 : 0);
      var cur = Engine.mem(cv.id, o.id); if (cur !== goal) Engine.adjAtt(cv.id, o.id, cur < goal ? Math.min(2, goal - cur) : -Math.min(2, cur - goal));
      var a = Engine.att(cv.id, o.id);
      if (o.human && !cv.cs) chat(cv, o);
      if (!cv.war[o.id]) {
        if (o.human) {
          if (s.turn > 50 && ratio > 1.8 && a < 10 && o.gold >= 30 && Math.random() < 0.01 + cv.aggr * 0.02 && ask(cv, 'tribute', 30)) {
            s.pending.push({ from: cv.id, to: o.id, kind: 'tribute', amount: Math.max(30, Math.min(300, Math.round(o.gold * 0.4))) });
            Engine.grieve(o.id, cv.id, R.GRIEVANCE.tribute, 'demanded tribute', true);
          }
          else if (a >= -10 && Math.random() < 0.03 && ask(cv, 'trade', 25)) { var sw = pickSwap(cv.id, o.id); if (sw) s.pending.push({ from: cv.id, to: o.id, kind: 'trade', give: sw.give, get: sw.get }); }
          else if (a >= -10 && Math.random() < 0.04 && ask(cv, 'restrade', 20)) { var rsw = pickResSwap(cv.id, o.id); if (rsw) s.pending.push({ from: cv.id, to: o.id, kind: 'restrade', give: rsw.give, get: rsw.get }); }
          else if (shared && a >= 12 && !Engine.allied(cv.id, o.id) && Math.random() < 0.05 && ask(cv, 'alliance', 30)) s.pending.push({ from: cv.id, to: o.id, kind: 'alliance', vs: sharedEnemy(cv.id, o.id) });
          else if (Engine.opt('borders') && !Engine.bordersOpen(cv.id, o.id) && a >= 15 && Math.random() < 0.03 && ask(cv, 'borders', 30)) s.pending.push({ from: cv.id, to: o.id, kind: 'borders' });
          else if (a >= 25 && Math.random() < 0.03 && considerPact(cv, o.id) && ask(cv, 'pact', 40)) s.pending.push({ from: cv.id, to: o.id, kind: 'pact' });
          else if (a >= 0 && Math.random() < 0.015 && considerNap(cv, o.id) && ask(cv, 'nap', 40)) s.pending.push({ from: cv.id, to: o.id, kind: 'nap' });
        } else if (cv.id < o.id && !Engine.embargoed(cv.id, o.id)) {
          if (Engine.opt('borders') && !Engine.bordersOpen(cv.id, o.id) && a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.08) Engine.signOB(cv.id, o.id);
          if (a >= 20 && Engine.att(o.id, cv.id) >= 20 && Math.random() < 0.03) { var sw2 = pickSwap(cv.id, o.id); if (sw2) { Engine.giveTech(cv.id, o.id, sw2.give); Engine.giveTech(o.id, cv.id, sw2.get); } }
          if (a >= 30 && Engine.att(o.id, cv.id) >= 30 && Math.random() < 0.02 && Engine.mapGain(cv.id, o.id) >= 10 && Engine.mapGain(o.id, cv.id) >= 10) { Engine.shareMap(cv.id, o.id); Engine.shareMap(o.id, cv.id); }   // good friends swap maps
          if (a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.12) { var rs = pickResSwap(cv.id, o.id); if (rs) { Engine.giveRes(cv.id, o.id, rs.give); Engine.giveRes(o.id, cv.id, rs.get); } }
          if (shared && a >= 15 && Engine.att(o.id, cv.id) >= 15 && !Engine.allied(cv.id, o.id) && Math.random() < 0.04) Engine.makeAlliance(cv.id, o.id);
          else if (a >= 20 && Engine.att(o.id, cv.id) >= 20 && Math.random() < 0.04 && considerPact(cv, o.id) && considerPact(o, cv.id)) Engine.signPact(cv.id, o.id);
          else if (a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.02 && considerNap(cv, o.id) && considerNap(o, cv.id)) Engine.signNap(cv.id, o.id);
          if (a >= 10 && Engine.att(o.id, cv.id) >= 10 && Math.random() < 0.015) {                // sister cities
            var ta = Engine.citiesOf(cv.id).filter(function (c) { return c.twin == null; }).sort(function (p, q) { return q.size - p.size; })[0];
            var tb = Engine.citiesOf(o.id).filter(function (c) { return c.twin == null; }).sort(function (p, q) { return q.size - p.size; })[0];
            if (ta && tb) Engine.twinCities(ta.id, tb.id);
          }
          if (a >= 5 && Math.random() < 0.02) {                                                  // lend a great work
            var lw = Engine.loanable(cv.id)[0];
            if (lw && !Engine.loanBlock(cv.id, lw.id, o.id) && o.gold >= Engine.loanFee(lw) + 60) Engine.lendWork(cv.id, lw.id, o.id);
          }
        }
      }
      if (cv.war[o.id]) {
        var len = s.turn - cv.war[o.id];
        var invading = (cv.inv && Engine.cityById(cv.inv.t) && Engine.cityById(cv.inv.t).civ === o.id) ||
                       (o.inv && Engine.cityById(o.inv.t) && Engine.cityById(o.inv.t).civ === cv.id);
        if (invading && ratio > 0.5) return;
        // a crushing win: demand the loser's surrender
        if (ratio > 2.5 && Engine.masterOf(cv.id) == null && !Engine.surrenderBlock(cv.id, o.id)) {
          if (o.human) { if (ask(cv, 'surrender', 25)) s.pending.push({ from: cv.id, to: o.id, kind: 'surrender' }); }
          else if (Math.random() < 0.2 && considerSurrender(o, cv.id)) { Engine.makeVassal(o.id, cv.id); return; }
        }
        var mst0 = Engine.masterOf(cv.id); if (mst0 != null && mst0 !== o.id && Engine.atWar(mst0, o.id)) return;
        // war weariness, a war goal reached, or plain losing bring a leader to the table; the winner sets terms
        var tired = Engine.weary(cv.id, o.id), goal = cv.goalMet && cv.goalMet.civ === o.id && s.turn - cv.goalMet.turn < 15;
        var wantPeace = len > 8 && (tired > 22 + fl(cv, 'war') * 3 || ratio < 0.75 || goal || Math.random() < 0.03);
        if (!wantPeace) return;
        var asking = (cv.lastAsk || 0) < s.turn - 12;
        var terms = Engine.peaceTerms(cv.id, o.id), owe = Engine.peaceTerms(o.id, cv.id);
        s.pending = s.pending || [];
        if (terms) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peaceterms', terms: terms }); } }
          else if (considerTerms(o, cv.id, terms)) Engine.acceptTerms(cv.id, o.id, terms);
        } else if (owe) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peaceoffer', terms: owe }); } }
          else if (considerTerms(cv, o.id, owe)) Engine.acceptTerms(o.id, cv.id, owe);          // the loser takes the winner's terms
          else if (len > 20 && Math.random() < 0.3) Engine.makePeace(cv.id, o.id);             // or a long war just peters out
        } else if (len > (o.human ? 10 : 14)) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peace' }); } }
          else if (Math.random() < 0.5) Engine.makePeace(cv.id, o.id);
        }
        return;
      }
      if (cv.peaceAt && cv.peaceAt[o.id] && s.turn - cv.peaceAt[o.id] < 20) return;
      if (cv.lastDecl && s.turn - cv.lastDecl < R.WARPEACE.cooldown) return;          // one new war at a time, with a rest between
      if (Engine.allied(cv.id, o.id)) return;
      if (Engine.napWith(cv.id, o.id) && Math.random() > 0.05 * (1 + cv.aggr)) return;   // a pact holds most leaders back
      if (Engine.masterOf(cv.id) != null || o.master === cv.id || Engine.masterOf(o.id) === Engine.masterOf(cv.id) && o.master != null) return;   // vassals start no wars; nobody attacks their own vassals
      if (o.human && s.turn < 45) return;
      if (myWars.length && ratio < 2) return;
      var near = 99;
      Engine.citiesOf(cv.id).forEach(function (a) { Engine.citiesOf(o.id).forEach(function (b) { near = Math.min(near, Engine.dist(a.x, a.y, b.x, b.y)); }); });
      var diffMul = Engine.diff().war;
      var attMul = a > 40 ? 0.15 : a > 15 ? 0.5 : a < -30 ? 1.6 : 1;
      if (Engine.justified(cv.id, o.id)) attMul *= 2;              // they have wronged us
      if (Engine.fx(o.id).deter && !Engine.fx(cv.id).deter) attMul *= 0.67;   // nuclear deterrence
      if (Engine.nukesOf(o.id) && !Engine.nukesOf(cv.id)) attMul *= 0.35;       // they have missiles and we do not
      if (Engine.allied(o.id, cv.id) || (cv.betray || {})[o.id] == null && fl(cv, 'loyal') >= 8 && a > 0) attMul *= 0.5;
      var aggrMul = { peaceful: 0.4, normal: 1, aggressive: 1.8 }[s.aggr || 'normal'] || 1;
      var coTarget = Engine.coalitionVs() === o.id && Engine.inCoalition(cv.id);
      if (coTarget) attMul *= 2.5;
      if (ratio > (fl(cv, 'war') <= 3 ? 2 : 1.3) * (coTarget ? 0.75 : 1) && near < 26 && Math.random() < (0.004 + cv.aggr * 0.045) * diffMul * attMul * aggrMul * R.WARPEACE.declMul) { if (!startPlan(cv, o.id)) Engine.declareWar(cv.id, o.id); }
      else if (Engine.emergencyVs(cv.id, o.id) && ratio > 0.7 && near < 30 && Math.random() < 0.08) Engine.declareWar(cv.id, o.id);
    });
  }


  /* ---------- leaders who speak up ----------
     Besides trades and treaties, a rival now raises things with the player: a new city too close to theirs,
     troops massing on their border, a request to join their war (for pay), a plea for help when losing,
     and a gift between friends. Some answers are promises; breaking one is remembered. */
  function chat(cv, o) {
    var s = S(), a = Engine.att(cv.id, o.id), mine = Engine.citiesOf(cv.id); if (!mine.length) return;
    var push = function (kind, gap, extra) { if (!ask(cv, kind, gap)) return false; var p = { from: cv.id, to: o.id, kind: kind }; for (var k in extra) p[k] = extra[k]; s.pending.push(p); return true; };
    var pr = cv.promise = cv.promise || {};
    if (!Engine.atWar(cv.id, o.id)) {
      // a city of theirs founded close to ours
      var close = Engine.citiesOf(o.id).filter(function (c) { return s.turn - (c.founded || 0) <= 2 && mine.some(function (k) { return Engine.dist(k.x, k.y, c.x, c.y) <= 6; }); })[0];
      if (close) {
        if (pr.settle && pr.settle.until >= s.turn) { brokePromise(cv, o, 'settle', 'settled near our cities after promising not to'); }
        else if (a < 50) { push('settlecomplaint', 15, { city: close.id }); return; }
      }
      // their troops gathered on our border
      var near = Engine.unitsOf(o.id).filter(function (u) { return Engine.isMil(u) && !Engine.isShip(u) && mine.some(function (k) { return Engine.dist(k.x, k.y, u.x, u.y) <= 3; }); }).length;
      if (pr.troops && pr.troops.until < s.turn) { if (near >= 3) brokePromise(cv, o, 'troops', 'kept their troops on our border after promising to pull back'); delete pr.troops; }
      if (near >= 4 && !pr.troops && a < 40) { push('troopscomplaint', 20, { n: near }); return; }
      // a gift between friends
      if (a >= 45 && cv.gold > 150 && Math.random() < 0.025 && push('gift', 40, { amount: Math.min(80, Math.round(cv.gold * 0.15)) })) return;
      // join our war, for pay
      var foe = wars(cv).filter(function (f) { return o.met[f] && !Engine.atWar(o.id, f) && !Engine.allied(o.id, f) && Engine.masterOf(o.id) == null; })[0];
      if (foe != null && a >= 10 && cv.gold > 80 && Math.random() < 0.06) { push('joinwar', 25, { vs: foe, amount: Math.min(200, Math.round(cv.gold * 0.4)) }); return; }
      // losing a war: ask for help
      var losing = wars(cv).filter(function (f) { return Engine.warScore(f, cv.id) > 1.5; })[0];
      if (losing != null && a >= 20 && o.gold > 100 && Math.random() < 0.05) { push('helpplea', 30, { vs: losing, amount: Math.min(120, Math.round(o.gold * 0.25)) }); return; }
    }
  }
  function brokePromise(cv, o, k, why) {
    delete cv.promise[k];
    Engine.adjAtt(cv.id, o.id, -20); Engine.grieve(cv.id, o.id, 15, why);
    Engine.emit({ type: 'promise', civ: o.id, other: cv.id, text: cv.leader + ' of the ' + cv.name + ' is furious: you ' + why.replace(/^settled/, 'settled').replace(/^kept their/, 'kept your') + '.' });
  }
  /* ---------- promotions and Great Generals ---------- */
  function choosePromotions(u) {
    var ut = U[u.type], k = ut.kind, defender = ut.d > ut.a;
    for (var guard = 0; guard < 12 && Engine.promoPending(u); guard++) {
      var ch = Engine.promoChoices(u); if (!ch.length) return;
      var sc = function (p) {
        var v = Math.random();
        if (p === 'veteran') v += 5;
        if (/^combat/.test(p)) v += 2;
        if (defender && /garrison|drill/.test(p)) v += 2.5;
        if (!defender && /shock|raider/.test(p)) v += 2.5;
        if (k === 'siege' && /raider/.test(p)) v += 3;
        if (p === 'blitz' || p === 'mobility') v += 2.2;
        if (p === 'medic' || p === 'march') v += 1.2;
        if (p === 'ambush') v += 1.5;
        if (p === 'gunnery' && ut.a >= ut.d) v += 2;
        if (p === 'amphibious') v -= 1;
        return v;
      };
      var sv = {}; ch.forEach(function (p) { sv[p] = sc(p); });
      ch.sort(function (a, b) { return sv[b] - sv[a]; });
      Engine.promote(u, ch[0]);
    }
  }
  function nearestOwnCity(cv, u) {
    var best = null, bd = 1e9, cu = compOf(u.x, u.y);
    Engine.citiesOf(cv.id).forEach(function (c) { var d = Engine.dist(c.x, c.y, u.x, u.y); if (compOf(c.x, c.y) === cu && d < bd) { bd = d; best = c; } });
    return best;
  }
  /* a Great General goes with the biggest body of our land troops, nearest the enemy when at war, and may build a citadel on the border */
  function generalTurn(u, cv) {
    var foes = wars(cv), s = S();
    if (foes.length && Engine.canCitadel(u) && Math.random() < 0.35 &&
        s.units.some(function (v) { return foes.indexOf(v.civ) >= 0 && Engine.dist(v.x, v.y, u.x, u.y) <= 3; })) { Engine.greatAct(u, 'citadel'); return; }
    if (!foes.length && Math.random() < 0.01) { var a0 = Engine.greatActs(u); if (a0.indexOf('school') >= 0) { Engine.greatAct(u, 'school'); return; } }
    var mine = s.units.filter(function (v) { return v.civ === cv.id && !v.on && Engine.isMil(v) && Engine.unitDom(v) === 'land'; });
    var enemies = foes.length ? s.units.filter(function (v) { return foes.indexOf(v.civ) >= 0 && Engine.isMil(v); }) : [];
    var best = null, bs = -1e9, cu = compOf(u.x, u.y);
    mine.forEach(function (v) {
      var d = Engine.dist(v.x, v.y, u.x, u.y); if (d > 14 || compOf(v.x, v.y) !== cu) return;
      var n = 0; mine.forEach(function (w) { if (Engine.dist(w.x, w.y, v.x, v.y) <= 2) n++; });
      var front = enemies.some(function (e) { return Engine.dist(e.x, e.y, v.x, v.y) <= 5; }) ? 4 : 0;
      var danger = enemies.some(function (e) { return Engine.dist(e.x, e.y, v.x, v.y) <= 1; }) ? -6 : 0;
      var s0 = n * 3 + front + danger - d * 0.3 + (Engine.cityAt(v.x, v.y) ? 1 : 0);
      if (s0 > bs) { bs = s0; best = v; }
    });
    if (!best) { var home = nearestOwnCity(cv, u); if (home && (home.x !== u.x || home.y !== u.y)) { u.path = Engine.findPath(u, home.x, home.y); if (u.path) Engine.followPath(u); } return; }
    if (best.x === u.x && best.y === u.y) { u.fort = 1; return; }
    u.path = Engine.findPath(u, best.x, best.y, 2000);
    if (u.path) Engine.followPath(u);
  }

  /* ---------- governors ---------- */
  var GOV_FLAVOR = { steward: 'expand', treasurer: 'trade', marshal: 'war', scholar: 'science', cleric: 'faith', architect: 'wonder', envoy: 'loyal' };
  function govCityFor(cv, k) {
    var cs = Engine.citiesOf(cv.id), taken = {};
    for (var o in (cv.gvr || {})) if (o !== k && cv.gvr[o].c >= 0) taken[cv.gvr[o].c] = 1;
    var foes = wars(cv), best = null, bs = -1e9;
    cs.forEach(function (c) {
      if (taken[c.id]) return;
      var y = Engine.cityYield(c), v = 0;
      if (k === 'steward') v = y.surplus * 2 + c.size;
      else if (k === 'treasurer') v = y.t + (c.routes || []).length * 3;
      else if (k === 'scholar') v = y.sci;
      else if (k === 'architect') v = y.p + (B[c.build] && B[c.build].wonder ? 15 : 0);
      else if (k === 'cleric') v = Engine.faithYield(c) * 2 + (cv.rel != null && S().rels[cv.rel] && S().rels[cv.rel].holy === c.id ? 20 : 0) + Engine.happiness(c).unhappy * 2;
      else if (k === 'marshal') { v = c.b.palace ? 5 : 0; S().units.forEach(function (u) { if (foes.indexOf(u.civ) >= 0 && Engine.isMil(u) && Engine.dist(u.x, u.y, c.x, c.y) <= 6) v += 3; }); v += c.size / 4; }
      else if (k === 'envoy') v = 100 - (c.loy == null ? 100 : c.loy) - (c.ld || 0) * 3 + (c.b.palace ? -20 : 0);
      if (v > bs) { bs = v; best = c; }
    });
    return best;
  }
  function governors(cv) {
    cv.gvr = cv.gvr || {};
    var keys = Object.keys(R.GOVERNORS), mine = Object.keys(cv.gvr), cs = Engine.citiesOf(cv.id);
    // spend titles: new governors while we have cities for them, then promotions
    for (var guard = 0; guard < 6 && cv.gtitles > 0; guard++) {
      var shaky = cs.some(function (c) { return (c.loy || 100) < 60; });
      var free = keys.filter(function (k) { return !cv.gvr[k]; });
      if (free.length && mine.length < Math.min(cs.length, 5)) {
        free.sort(function (a, b) { return (fl(cv, GOV_FLAVOR[b]) + (b === 'envoy' && shaky ? 8 : 0)) - (fl(cv, GOV_FLAVOR[a]) + (a === 'envoy' && shaky ? 8 : 0)) + (Math.random() - 0.5) * 3; });
        var c0 = govCityFor(cv, free[0]); if (!c0) break;
        if (Engine.appointGov(cv.id, free[0], c0.id).err) break;
        mine = Object.keys(cv.gvr); continue;
      }
      var opts = [];
      mine.forEach(function (k) { Object.keys(R.GOVERNORS[k].titles).forEach(function (t) { if (cv.gvr[k].t.indexOf(t) < 0) opts.push([k, t, fl(cv, GOV_FLAVOR[k]) + Math.random() * 4]); }); });
      if (!opts.length) break;
      opts.sort(function (a, b) { return b[2] - a[2]; });
      if (Engine.promoteGov(cv.id, opts[0][0], opts[0][1]).err) break;
    }
    // place governors without a city; the envoy goes where loyalty is weakest; the marshal goes to the front
    mine.forEach(function (k) {
      var g = cv.gvr[k];
      if (g.c < 0) { var c = govCityFor(cv, k); if (c) Engine.appointGov(cv.id, k, c.id); return; }
      if ((k === 'envoy' || k === 'marshal') && S().turn % 20 === cv.id % 20) {
        var c2 = govCityFor(cv, k), cur = Engine.cityById(g.c);
        if (c2 && cur && c2 !== cur && (k === 'envoy' ? (c2.loy || 100) < 50 && Engine.dist(c2.x, c2.y, cur.x, cur.y) > 9 : true)) Engine.appointGov(cv.id, k, c2.id);
      }
    });
  }

  /* ---------- ages: dedications and dark-age policies ---------- */
  var DED_FLAVOR = { monumentality: 'expand', inquiry: 'science', pen: 'wonder', arms: 'war', coinage: 'trade', evangel: 'faith' };
  function chooseDedications(cv) {
    var n = Engine.dedSlots(cv);
    var list = Object.keys(R.AGES.DEDICATIONS).map(function (d) {
      var v = fl(cv, DED_FLAVOR[d]) + Math.random() * 3;
      if (d === 'evangel' && cv.rel == null) v -= 5;
      if (d === 'arms' && wars(cv).length) v += 3;
      if (d === 'monumentality' && !hasSites(cv)) v -= 4;
      return [d, v];
    }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n).map(function (p) { return p[0]; });
    var dark = null;
    if (Engine.ageKind(cv) === 'dark') {
      var dv = { isolation: fl(cv, 'expand') - fl(cv, 'trade') / 2 + 4, barons: fl(cv, 'trade'), valour: fl(cv, 'war') + (wars(cv).length ? 3 : 0), monastic: fl(cv, 'science') };
      dark = Object.keys(dv).sort(function (a, b) { return dv[b] - dv[a]; })[0];
    }
    Engine.setDedications(cv.id, list, dark);
  }
  /* ---------- emergencies: join if we dislike or fear the target, or have a stake ---------- */
  function joinEmergency(cv, e) {
    var t = e.target, a = Engine.att(cv.id, t);
    if (Engine.allied(cv.id, t)) return false;
    var v = -a / 25 + (fl(cv, 'war') - 5) / 5 + (fl(cv, 'loyal') - 5) / 10;
    if (Engine.atWar(cv.id, t)) v += 2;
    if (e.victim >= 0 && Engine.allied(cv.id, e.victim)) v += 2;
    if (e.k === 'hegemony') v += 0.8;
    var near = Engine.citiesOf(cv.id).some(function (c) { return Engine.citiesOf(t).some(function (k) { return Engine.dist(c.x, c.y, k.x, k.y) <= 12; }); });
    if (!near) v -= 0.8;
    return v + (Math.random() - 0.5) > 0.5;
  }

  /* ---------- the World Congress: how a leader votes (above 0.5 yes, below -0.5 no) ---------- */
  function congressVote(cv, r) {
    var t = r.target, v = 0, me = cv.id, nations = S().civs.filter(function (o) { return o.alive && !o.cs && !o.barb; });
    switch (r.id) {
      case 'luxban': v = Engine.resOf(me)[t] ? -3 : 1; break;
      case 'embargo': v = t === me ? -10 : -Engine.att(me, t) / 15 - Engine.tradeLinks(me, t) * 1.5 - 0.3; break;
      case 'condemn': v = t === me ? -10 : -Engine.att(me, t) / 15 + (Engine.atWar(me, t) ? 3 : 0) - 0.3; break;
      case 'worldrel': {
        var rel = S().rels[t]; if (!rel) break;
        v = rel.founder === me ? 6 : Engine.mainRel(me) === t ? 2 : cv.rel != null ? -3 : 0; break;
      }
      case 'arms': {
        var avg = 0; nations.forEach(function (o) { avg += Engine.militaryPower(o.id); }); avg /= Math.max(1, nations.length);
        var ratio = Engine.militaryPower(me) / Math.max(1, avg);
        v = (ratio < 0.8 ? 1.5 : ratio > 1.3 ? -1.5 : 0) - (fl(cv, 'war') - 5) / 3; break;
      }
      case 'patronage': v = 0.3 + (fl(cv, 'wonder') - 5) / 4; break;
      case 'science': {
        var at = 0; nations.forEach(function (o) { at += Object.keys(o.techs).length; }); at /= Math.max(1, nations.length);
        v = (Object.keys(cv.techs).length < at ? 1.2 : -0.2) + (fl(cv, 'science') - 5) / 5; break;
      }
      case 'heritage': {
        var aw = 0; nations.forEach(function (o) { aw += Engine.wonderCount(o.id); }); aw /= Math.max(1, nations.length);
        v = (Engine.wonderCount(me) - aw) / 1.5 + (fl(cv, 'wonder') - 5) / 5; break;
      }
      case 'urban': v = 0.8 + (fl(cv, 'expand') - 5) / 6; break;
      case 'mercs': v = (wars(cv).length ? 1.2 : -0.3) + (fl(cv, 'war') - 5) / 4; break;
      case 'seas': { var cst = Engine.citiesOf(me).filter(function (c) { return Engine.coastal(c); }).length; v = cst / Math.max(1, Engine.citiesOf(me).length) * 2 - 0.4 + (fl(cv, 'navy') - 5) / 5; break; }
      case 'ceasefire': {
        var avg2 = 0; nations.forEach(function (o) { avg2 += Engine.militaryPower(o.id); }); avg2 /= Math.max(1, nations.length);
        v = (Engine.militaryPower(me) / Math.max(1, avg2) < 0.9 ? 1.5 : -0.5) - (fl(cv, 'war') - 5) / 2.5 + (cv.wp ? -2 : 0); break;
      }
      case 'relief': {
        var rk = nations.slice().sort(function (p, q) { return q.gold - p.gold; }).indexOf(cv);
        v = rk < 3 ? -1.5 : rk >= nations.length - 3 ? 2 : 0.2; break;
      }
      case 'climate': {
        var pol = 0, risk = 0; Engine.citiesOf(me).forEach(function (c) { pol += Engine.pollutionChance(c); var fr = Engine.cityFloodRisk(c); risk += fr[1] + fr[2] + fr[3] + (fr.center ? 3 : 0); });
        v = (pol > 20 ? -2 : 1) + Math.min(3, risk / 6) + Engine.climateStage() * 0.3; break;
      }
    }
    if (r.by === me) v += 3;
    else if (r.by != null && cv.met[r.by]) v += Engine.att(me, r.by) / 50;
    return v + (Math.random() - 0.5) * 0.6;
  }

  /* ---------- policy cards ---------- */
  function polScore(cv, id) {
    var s = S(), war = wars(cv).length > 0, cs = Engine.citiesOf(cv.id), n = cs.length;
    var coastN = cs.filter(function (c) { return Engine.coastal(c); }).length, routes = 0;
    cs.forEach(function (c) { routes += (c.routes || []).length; });
    var met = s.civs.filter(function (o) { return o.cs && o.alive && cv.met[o.id]; }).length;
    var building = cs.some(function (c) { return B[c.build] && B[c.build].wonder; });
    var v = {
      drill: war ? 6 : 2 + cv.aggr * 3, garrison: war ? 5 : 2, naval: coastN > n / 2 ? 3 + (war ? 2 : 0) : 1, levies: 1 + n * 0.4,
      medics: war ? 5 : 1, professional: 2 + (war ? 2 : 0), wareconomy: war ? 7 : 1 + cv.aggr * 2, totalwar: war ? 7 : 1 + cv.aggr * 2,
      granary: 1 + n * 0.8, godking: building ? 5 : 1.5, colonies: n < 6 && hasSites(cv) ? 5 : 0.5, craftsmen: 1 + n * 0.8,
      caravans: 1 + routes * 1.2, scholasticism: 1 + n * 0.6, mercantilism: 2 + n * 0.5, freemarket: 1 + n * 1.2, fiveyear: 1 + n * 1.1,
      faith: 1 + cs.filter(function (c) { return Engine.hasB(c, 'temple'); }).length * 0.5, patronage: met ? 1 + met * 0.6 : 0, diplomacy: met ? 1 + met * 0.5 : 0,
      meritocracy: n > 6 ? 2 + (n - 6) * 0.6 : 0.5, bread: 1 + n * 0.9, aesthetics: 1 + n * 0.5, arts: 3, propaganda: war && Engine.govOf(cv).weary ? 6 : 0.5,
      censorship: 0.8 + n * 0.5 - fl(cv, 'science') * 0.15, welfare: cv.lastNet > n * 3 ? 1 + n * 0.8 : 0.3, secretpolice: 1 + (cs.some(function (c) { return c.riot; }) ? 3 : 0),
      tariffs: 1 + routes * 0.9 - fl(cv, 'trade') * 0.1, rationing: war ? 4 : 0.2, autarky: Engine.nLux(cv.id) < 2 ? 2 + n * 0.3 : 0.5
    }[id];
    var P = R.POLICIES[id], lean = P.slot === 'military' ? flm(cv, 'war', 0.06) : 1;
    if (id === 'naval') lean = flm(cv, 'navy', 0.08); if (id === 'caravans' || id === 'mercantilism' || id === 'freemarket') lean = flm(cv, 'trade', 0.06);
    if (id === 'faith') lean = flm(cv, 'faith', 0.08); if (id === 'godking' || id === 'aesthetics' || id === 'arts') lean = flm(cv, 'wonder', 0.06);
    if (id === 'scholasticism') lean = flm(cv, 'science', 0.08); if (id === 'colonies') lean = flm(cv, 'expand', 0.08); if (id === 'patronage' || id === 'diplomacy') lean = flm(cv, 'loyal', 0.05);
    return (v || 1) * lean + Math.random() * 0.5;
  }
  function choosePolicies(cv) {
    if (!Engine.polCanChange(cv) || !(cv.polFree || S().turn % 15 === cv.id % 15 || cv.pol == null)) return;
    var sl = Engine.polSlots(cv), avail = Engine.polAvailable(cv), set = {};
    Object.keys(R.POLICY_KINDS).forEach(function (k) {
      set[k] = avail.filter(function (id) { return R.POLICIES[id].slot === k; })
        .map(function (id) { return [id, polScore(cv, id) + (((cv.pol || {})[k] || []).indexOf(id) >= 0 ? 1 : 0)]; })   // a little loyalty to cards in play
        .sort(function (a, b) { return b[1] - a[1]; }).slice(0, sl[k]).map(function (p) { return p[0]; });
    });
    Engine.setPolicies(cv.id, set);
    cv.polFree = 0;
  }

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
