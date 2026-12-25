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

