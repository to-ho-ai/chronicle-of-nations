  /* ---------- the strange worlds: scenario twists ----------
     A scenario with a `twist` keeps its state in S.twist = { k, ... }, set up by twistSetup and moved on every turn by
     twistTick. Shared pieces:
       a world truce: while S.twist.truce, no nation may make war on another (see declareWar)
       hunters: units on the barbarians' side (U[..].hunter) that go for the nearest city on their landmass
       scenario projects: B[..].scenProj, built in a city like a building but handled by scenProjBuilt
     The twists: asteroid, undead, myth, machine, ice, shatter, volcano, invasion, mars. */
  var TW = R.TWIST;
  function twistOn(k) { return !!(S.twist && S.twist.k === k); }
  function worldTruce() { return alienTruce() || !!(S.twist && S.twist.truce); }
  function endAllWars() {
    S.civs.forEach(function (a) { S.civs.forEach(function (b) { if (a.id < b.id && a.alive && b.alive && isNation(a) && isNation(b) && atWar(a.id, b.id)) makePeace(a.id, b.id); }); });
  }
  function twNations() { return S.civs.filter(function (o) { return o.alive && isNation(o); }); }
  function twEmit(text, x, y, big) { emit({ type: 'twist', big: big ? 1 : 0, x: x, y: y, text: text }); }
  /* a free land tile whose nearest city is between lo and hi tiles away */
  function twSpot(lo, hi, test) {
    var cand = [];
    for (var i = 0; i < S.tiles.length; i++) {
      var x = xOf(i), y = yOf(i); if (!alienFree(x, y) || S.tiles[i].t === 'mountains' || S.tiles[i].barrow) continue;
      if (test && !test(x, y)) continue;
      var nd = 99; for (var k = 0; k < S.cities.length; k++) { var d = dist(x, y, S.cities[k].x, S.cities[k].y); if (d < nd) nd = d; }
      if (nd >= lo && nd <= hi) cand.push([x, y]);
    }
    return cand.length ? cand[Math.floor(Math.random() * cand.length)] : null;
  }
  function hunterAt(type, x, y) {
    for (var r = 0; r <= 2; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var X = x + dx, Y = y + dy; if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !alienFree(X, Y)) continue;
      return addUnit(S.barb, type, X, Y);
    }
    return null;
  }
  function countType(types) { var n = 0; S.units.forEach(function (u) { if (types.indexOf(u.type) >= 0) n++; }); return n; }
  function twLat(x, y) { return Math.abs(latOf(x, y)); }

  function twistSetup(sc) {
    var tw = S.twist = { k: sc.twist };
    var me0 = S.civs.filter(function (c) { return c.human; })[0];
    function goal(k) { return S.scen.goals.filter(function (g) { return g.k === k; })[0]; }
    switch (sc.twist) {
      case 'asteroid': {
        var A = TW.asteroid, ns = twNations(), tgt = ns[Math.floor(Math.random() * ns.length)], cs = citiesOf(tgt.id), c0 = cs[Math.floor(Math.random() * cs.length)];
        tw.at = S.turn + A.warn; tw.need = A.perNation * ns.length; tw.pool = {};
        tw.hit = c0 ? [c0.x, c0.y] : [Math.floor(S.w / 2), Math.floor(S.h / 2)];
        tw.place = placeName(tw.hit[0], tw.hit[1]);
        goal('asteroid').n = tw.need;
        twEmit('Astronomers have found an asteroid on course for Earth. In ' + A.warn + ' turns it will strike near ' + tw.place + ', unless the nations of the world turn it aside with ' + tw.need + ' shields of Planetary Defence.', tw.hit[0], tw.hit[1], true);
        break;
      }
      case 'undead': {
        tw.truce = 1; tw.kills = {}; tw.barrows = 0; endAllWars();
        for (var b = 0; b < TW.undead.barrows; b++) addBarrow();
        tw.beasts = ['zombie'];
        twEmit('The barrows have opened, and the dead walk. Every war between the kingdoms is over: no one fights the living while the dead are abroad.', null, null, true);
        break;
      }
      case 'myth': {
        tw.god = {}; tw.used = {}; tw.price = {}; tw.beasts = ['minotaur', 'cyclops'];
        var gods = Object.keys(GODS);
        twNations().forEach(function (cv, i) { tw.god[cv.id] = gods[i % gods.length]; tw.price[cv.id] = TW.myth.cost; });
        if (me0) tw.pick = 1;           // the player chooses a patron in the first turn
        break;
      }
      case 'machine': { tw.risk = 0; break; }
      case 'ice': { tw.line = 1; S.tiles.forEach(function (t) { t.orig = t.t; }); break; }
      case 'shatter': {                                   // old rivalries: every empire starts at war with its nearest neighbour
        twNations().forEach(function (cv) {
          var cap = citiesOf(cv.id).filter(function (k) { return k.b.palace; })[0]; if (!cap) return;
          var near = null, nd = 1e9;
          twNations().forEach(function (o) { if (o === cv) return; var oc = citiesOf(o.id).filter(function (k) { return k.b.palace; })[0]; if (oc && dist(oc.x, oc.y, cap.x, cap.y) < nd) { nd = dist(oc.x, oc.y, cap.x, cap.y); near = o; } });
          if (near && !atWar(cv.id, near.id)) { cv.met[near.id] = near.met[cv.id] = 1; declareWar(cv.id, near.id); }
        });
        break;
      }
      case 'volcano': {
        var V = TW.volcano, site = twSpot(5, 9, function (x, y) { return tile(x, y).t !== 'desert' && tile(x, y).t !== 'glacier'; }) || twSpot(3, 12);
        tw.at = S.turn + V.at; tw.site = site;
        if (site) { tile(site[0], site[1]).caldera = 1; twEmit('The ground trembles near ' + placeName(site[0], site[1]) + '. A supervolcano is waking beneath it.', site[0], site[1], true); }
        break;
      }
      case 'invasion': {
        S.opts.aliens = true; S.alienMood = 'invade';
        var site2 = alienSite();
        if (site2) { S.aliens = { warn: S.turn, x: site2[0], y: site2[1], asks: 0, ask: {}, wave: 3, max: 12 }; emit({ type: 'aliens', k: 'warn', x: site2[0], y: site2[1], text: 'Strange lights hang in the sky over ' + placeName(site2[0], site2[1]) + '. They are coming down.' }); }
        break;
      }
      case 'mars': { marsWorld(); tw.green = {}; break; }
    }
  }

  function twistTick() {
    var tw = S.twist; if (!tw || !S.scen) return;
    switch (tw.k) {
      case 'asteroid': asteroidTick(tw); break;
      case 'undead': undeadTick(tw); break;
      case 'machine': machineTick(tw); break;
      case 'ice': iceTick(tw); break;
      case 'volcano': volcanoTick(tw); break;
      case 'mars': marsTick(tw); break;
      case 'myth': mythAI(tw); break;
    }
  }

  /* projects built in a city */
  function scenProjBuilt(c, id) {
    var tw = S.twist; if (!tw) return;
    if (id === 'pdefence') {
      tw.pool[c.civ] = (tw.pool[c.civ] || 0) + B.pdefence.cost;
      emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: true, text: c.name + ' added ' + B.pdefence.cost + ' shields to the defence of Earth.' });
    } else if (id === 'superai') {
      tw.owner = c.civ; tw.city = c.id; tw.built = S.turn; tw.risk = TW.machine.risk; fxChanged();
      twEmit('The ' + civ(c.civ).name + ' have switched on the first true artificial mind, in ' + c.name + '. Their science leaps ahead.', c.x, c.y, true);
    }
  }
  function twistCanBuild(c, id) {
    var b = B[id]; if (!b) return true;
    if (b.scenProj && !twistOn(b.scenProj)) return false;
    if (b.scen && !twistOn(b.scen)) return false;
    if (id === 'superai' && (S.twist.owner != null || S.twist.core || S.twist.off)) return false;
    if (id === 'pdefence' && S.twist.done) return false;
    return true;
  }

  /* ---------- the falling star ---------- */
  function asteroidTick(tw) {
    if (tw.done) return;
    var total = 0; for (var k in tw.pool) total += tw.pool[k];
    if (total >= tw.need) {
      tw.done = 'saved'; tw.savedAt = S.turn;
      var top = Object.keys(tw.pool).sort(function (a, b) { return tw.pool[b] - tw.pool[a]; })[0];
      twNations().forEach(function (o) { Object.keys(tw.pool).forEach(function (g) { if (+g !== o.id && tw.pool[g] >= tw.need * 0.15) adjAtt(o.id, +g, 10); }); });
      twEmit('The asteroid is turned aside! It passes harmlessly by. ' + (top != null ? 'The ' + civ(+top).name + ' gave most to the defence of Earth.' : ''), tw.hit[0], tw.hit[1], true);
      return;
    }
    var left = tw.at - S.turn;
    if (left === 30 || left === 10 || left === 3) twEmit('The asteroid will strike near ' + tw.place + ' in ' + left + ' turns. The world has ' + total + ' of the ' + tw.need + ' shields it needs.', tw.hit[0], tw.hit[1], left <= 10);
    if (left > 0) return;
    tw.done = 'hit';
    var A = TW.asteroid, hx = tw.hit[0], hy = tw.hit[1], lost = [];
    S.cities.slice().forEach(function (c) {
      var d = dist(c.x, c.y, hx, hy); if (d > A.hitR) return;
      if (d <= 1) { lost.push(c.name); destroyCity(c); return; }
      c.size = Math.max(1, Math.floor(c.size / 3)); assign(c);
      Object.keys(c.b).forEach(function (k) { if (B[k] && !B[k].wonder && k !== 'palace' && Math.random() < 0.5) delete c.b[k]; });
    });
    S.units.slice().forEach(function (u) { if (dist(u.x, u.y, hx, hy) <= A.killR) removeUnit(u); });
    for (var dy = -A.craterR; dy <= A.craterR; dy++) for (var dx = -A.craterR; dx <= A.craterR; dx++) {
      var X = hx + dx, Y = hy + dy; if (!inb(X, Y) || isWater(X, Y)) continue;
      var t = tile(X, Y); t.t = 'desert'; t.farm = 0; t.mine = 0; t.road = 0; t.rail = 0; t.sp = null; t.crater = 1;
    }
    reindex(); fxChanged();
    twEmit('The asteroid has struck near ' + tw.place + '. ' + (lost.length ? lost.join(', ') + (lost.length === 1 ? ' is' : ' are') + ' gone; ' : '') + 'cities for leagues around lie in ruins.', hx, hy, true);
  }

  /* ---------- the dead walk ---------- */
  function addBarrow() {
    var sp = twSpot(4, 9); if (!sp) return null;
    tile(sp[0], sp[1]).barrow = 1; S.twist.barrows++;
    return sp;
  }
  function undeadTick(tw) {
    var U2 = TW.undead, until = S.scen.until;
    if (S.turn >= until - 1) {                              // the dead are laid to rest
      if (!tw.rest) { tw.rest = 1; S.units.filter(function (u) { return U[u.type].undead; }).forEach(removeUnit); S.tiles.forEach(function (t) { delete t.barrow; }); tw.truce = 0; twEmit('The barrows close, and the dead lie still at last.', null, null, true); }
      return;
    }
    if ((S.turn - S.scen.start) % U2.newBarrow === U2.newBarrow - 1) { var b = addBarrow(); if (b) twEmit('Another barrow has opened near ' + placeName(b[0], b[1]) + '.', b[0], b[1]); }
    if (S.turn % U2.every) return;
    var late = S.turn - S.scen.start >= U2.wightFrom, live = countType(['zombie', 'wight']);
    for (var i = 0; i < S.tiles.length; i++) {
      if (!S.tiles[i].barrow || live >= 6 + S.cities.length) continue;
      var u = hunterAt(late && Math.random() < 0.35 ? 'wight' : 'zombie', xOf(i), yOf(i)); if (u) live++;
    }
  }
  /* a barrow is closed when a living army stands on it */
  function barrowClear(u) {
    var t = tile(u.x, u.y); if (!t.barrow || !twistOn('undead') || !isMil(u) || !isNation(civ(u.civ))) return;
    delete t.barrow; S.twist.barrows--; civ(u.civ).gold += TW.undead.clearGold;
    emit({ type: 'info', civ: u.civ, x: u.x, y: u.y, text: 'The ' + civ(u.civ).name + ' sealed a barrow near ' + placeName(u.x, u.y) + ' (+' + TW.undead.clearGold + ' gold).' });
  }
  /* every melee fight: kills of the dead are counted; the fallen may rise */
  function twistCombat(u, d, won, x, y) {
    var tw = S.twist; if (!tw) return;
    var winner = won ? u : d, loser = won ? d : u;
    if (tw.k === 'undead') {
      if (U[loser.type].undead && isNation(civ(winner.civ))) tw.kills[winner.civ] = (tw.kills[winner.civ] || 0) + 1;
      if (U[winner.type].undead && isNation(civ(loser.civ)) && !isShip(loser) && Math.random() < TW.undead.rise) {
        var lx = won ? x : u.x, ly = won ? y : u.y;
        if (!cityAt(lx, ly) && !unitsAt(lx, ly).length && !isWater(lx, ly)) addUnit(S.barb, 'zombie', lx, ly);
      }
    }
    if (tw.k === 'myth' && U[loser.type].beast && isNation(civ(winner.civ))) civ(winner.civ).faith = (civ(winner.civ).faith || 0) + TW.myth.beastFaith;
  }

  /* ---------- the age of myth ---------- */
  var GODS = {
    zeus: { name: 'Zeus', power: 'Thunderbolt', desc: 'Strikes down the strongest enemy unit within 4 tiles of your cities.' },
    demeter: { name: 'Demeter', power: 'Bountiful Harvest', desc: 'Every one of your cities grows by one.' },
    athena: { name: 'Athena', power: 'Gift of Wisdom', desc: 'Finishes the technology you are researching.' },
    ares: { name: 'Ares', power: 'Fury of War', desc: 'Your units attack 50% harder for 5 turns.' },
    poseidon: { name: 'Poseidon', power: 'Tidal Wave', desc: 'The enemy coastal city nearest your lands loses 2 citizens and a building.' },
    hermes: { name: 'Hermes', power: 'Fortune', desc: 'Gold: 60 for every city you own.' }
  };
  function godOf(cid) { return S.twist && S.twist.god ? S.twist.god[cid] : null; }
  function choosePatron(cid, g) { if (!twistOn('myth') || !GODS[g]) return; S.twist.god[cid] = g; delete S.twist.pick; }
  function favourPrice(cid) { return Math.round(S.twist.price[cid] || TW.myth.cost); }
  /* null if the god can be called now, else the reason not */
  function favourBlock(cid) {
    var cv = civ(cid), g = godOf(cid); if (!g) return 'You have no patron god.';
    if ((cv.faith || 0) < favourPrice(cid)) return 'Your god asks ' + favourPrice(cid) + ' faith (you have ' + Math.floor(cv.faith || 0) + ').';
    if (g === 'zeus' && !thunderTarget(cid)) return 'No enemy is near your cities.';
    if (g === 'poseidon' && !waveTarget(cid)) return 'No enemy coastal city to strike.';
    if (g === 'athena' && !cv.research) return 'Choose a technology to research first.';
    return null;
  }
  function foeOf(cid, o) { return o !== cid && (atWar(cid, o) || isBarb(o)); }
  function thunderTarget(cid) {
    var best = null, bs = -1;
    S.units.forEach(function (u) {
      if (!foeOf(cid, u.civ) || u.on || isShip(u)) return;
      if (!citiesOf(cid).some(function (c) { return dist(c.x, c.y, u.x, u.y) <= 4; })) return;
      var s0 = (U[u.type].a || 0) + (U[u.type].d || 0); if (s0 > bs) { bs = s0; best = u; }
    });
    return best;
  }
  function waveTarget(cid) {
    var best = null, bd = 99;
    S.cities.forEach(function (c) { if (!atWar(cid, c.civ) || !coastal(c)) return; citiesOf(cid).forEach(function (k) { var d = dist(k.x, k.y, c.x, c.y); if (d < bd) { bd = d; best = c; } }); });
    return best;
  }
  function callGod(cid) {
    var bl = favourBlock(cid); if (bl) return { err: bl };
    var cv = civ(cid), g = godOf(cid), G = GODS[g], text = '', x = null, y = null;
    cv.faith -= favourPrice(cid); S.twist.price[cid] = favourPrice(cid) * TW.myth.grow; S.twist.used[cid] = (S.twist.used[cid] || 0) + 1;
    if (g === 'zeus') { var u = thunderTarget(cid); x = u.x; y = u.y; text = 'Zeus hurls a thunderbolt: the ' + (isBarb(u.civ) ? '' : civ(u.civ).name + ' ') + U[u.type].name + ' near ' + placeName(u.x, u.y) + ' is struck down.'; removeUnit(u); }
    else if (g === 'demeter') { citiesOf(cid).forEach(function (c) { c.size++; assign(c); }); text = 'Demeter blesses the harvest: every city of the ' + cv.name + ' grows.'; }
    else if (g === 'athena') { var t = cv.research; cv.techs[t] = S.turn; cv.beakers = 0; cv.research = null; fxChanged(); text = 'Athena grants the ' + cv.name + ' the secrets of ' + TECH[t].name + '.'; }
    else if (g === 'ares') { cv.fury = S.turn + TW.myth.aresTurns; fxChanged(); text = 'Ares fills the armies of the ' + cv.name + ' with fury.'; }
    else if (g === 'poseidon') { var c = waveTarget(cid); x = c.x; y = c.y; c.size = Math.max(1, c.size - 2); assign(c); var lb = loseBuilding(c); text = 'Poseidon sends a great wave against ' + c.name + (lb ? ', sweeping away its ' + lb : '') + '.'; }
    else if (g === 'hermes') { var gg = 60 * citiesOf(cid).length; cv.gold += gg; text = 'Hermes brings fortune: ' + gg + ' gold for the ' + cv.name + '.'; }
    emit({ type: 'twist', civ: cid, x: x, y: y, text: text });
    return { ok: 1, text: text };
  }
  function mythAI(tw) {
    twNations().forEach(function (cv) { if (!cv.human && !favourBlock(cv.id) && Math.random() < 0.5) callGod(cv.id); });
  }

  /* ---------- the last invention ---------- */
  function machineTick(tw) {
    var M = TW.machine;
    if (tw.core) {
      var core = unitById(tw.core);
      if (!core) return;                                   // machineFell has run
      if ((S.turn - tw.woke) % M.every === 0 && countType(['drone']) < M.max) for (var i = 0; i < M.wave; i++) hunterAt('drone', core.x, core.y);
      return;
    }
    if (tw.owner == null || tw.off) return;
    var cv = civ(tw.owner), c = cityById(tw.city);
    if (!cv.alive || !c || c.civ !== tw.owner) { machineWake(tw); return; }
    cv.gold -= M.upkeep;                                   // keeping it aligned
    tw.risk += M.riseRisk;
    if (cv.gold < 0 || Math.random() < tw.risk) machineWake(tw);
    else if (!cv.human && tw.risk > 0.05 && Math.random() < 0.3) switchOff(tw.owner);
  }
  function switchOff(cid) {
    var tw = S.twist; if (!twistOn('machine') || tw.owner !== cid || tw.core) return { err: 'Nothing to switch off.' };
    tw.off = S.turn; fxChanged();
    twEmit('The ' + civ(cid).name + ' have switched their artificial mind off for good.', null, null);
    return { ok: 1 };
  }
  function machineWake(tw) {
    var c = cityById(tw.city), x = c ? c.x : null, y = c ? c.y : null;
    if (c) { var nm2 = c.name; destroyCity(c); } else return;
    var core = addUnit(S.barb, 'core', x, y);
    tw.core = core.id; tw.woke = S.turn; tw.truce = 1; endAllWars(); fxChanged();
    for (var i = 0; i < TW.machine.wave; i++) hunterAt('drone', x, y);
    twEmit('The machine has broken free! ' + nm2 + ' is gone, and a Machine Core stands in its place, sending out drones. Every war between nations is over until the Core falls.', x, y, true);
  }
  function machineFell(by) {
    var tw = S.twist; if (!tw || tw.k !== 'machine' || !tw.core) return;
    tw.core = null; tw.fell = by; tw.truce = 0;
    S.units.filter(function (u) { return U[u.type].machine; }).forEach(function (u) { if (S.units.indexOf(u) >= 0) removeUnit(u); });
    var cv = by != null ? civ(by) : null;
    if (cv && isNation(cv)) for (var i = 0; i < TW.machine.reward; i++) { var o = researchOptions(cv); if (o.length) cv.techs[o[Math.floor(Math.random() * o.length)]] = S.turn; }
    fxChanged();
    twEmit(cv && isNation(cv) ? 'The ' + cv.name + ' destroyed the Machine Core, and learned much from its ruins.' : 'The Machine Core is destroyed.', null, null, true);
  }

  /* ---------- the long winter: the ice line moves towards the equator, then back ---------- */
  function iceTick(tw) {
    var I = TW.ice, t0 = S.turn - S.scen.start;
    if (t0 % I.step) return;
    var line = t0 <= I.peak ? 1 - (1 - I.minLat) * t0 / I.peak : t0 >= I.thaw ? Math.min(1, I.minLat + (1 - I.minLat) * (t0 - I.thaw) / I.peak) : I.minLat;
    var cold = 0, warm = 0;
    S.tiles.forEach(function (t, i) {
      if (T[t.t] && T[t.t].water) return;
      var lat = twLat(xOf(i), yOf(i)), want = t.orig;
      if (lat > line + 0.12) want = cityAt(xOf(i), yOf(i)) ? 'tundra' : 'glacier';
      else if (lat > line) want = t.orig === 'glacier' ? 'glacier' : t.orig === 'mountains' ? 'mountains' : 'tundra';
      if (want !== t.t) { if (want === t.orig) warm++; else cold++; t.t = want; if (want === 'glacier') { t.farm = 0; t.sp = null; } }
    });
    if (cold || warm) { reindex(); S.citiesDirty = 1; S.cities.forEach(function (c) { assign(c); }); }
    if (cold) twEmit('The ice creeps further from the poles: fields freeze over across the north and south.', null, null);
    if (warm && t0 >= I.thaw) twEmit('The ice is retreating. Green returns to the frozen lands.', null, null);
    tw.line = line;
  }

  /* ---------- empires of glass: a nation that loses its capital shatters ---------- */
  function twistCaptured(c, by, old, wasCap) {
    if (!twistOn('shatter') || !wasCap) return;
    var cv = civ(old); if (!cv.alive || !isNation(cv)) return;
    var rest = citiesOf(old); if (rest.length < 3) return;
    ensurePalace(old);
    var cap = citiesOf(old).filter(function (k) { return k.b.palace; })[0] || rest[0];
    var far = rest.filter(function (k) { return k !== cap; }).sort(function (a, b) { return dist(b.x, b.y, cap.x, cap.y) - dist(a.x, a.y, cap.x, cap.y); });
    var half = far.slice(0, Math.ceil(far.length / 2));
    if (half.length >= 1) { splitNation(cv, half); twEmit('With its capital fallen, the empire of the ' + cv.name + ' shatters!', c.x, c.y, true); }
  }

  /* ---------- the sleeping giant ---------- */
  function volcanoTick(tw) {
    var V = TW.volcano; if (!tw.site) return;
    var t0 = S.turn - S.scen.start, sx = tw.site[0], sy = tw.site[1];
    if (!tw.blown && V.warn.indexOf(t0) >= 0) {
      twEmit('The supervolcano near ' + placeName(sx, sy) + ' rumbles; the ground shakes for leagues around. It will erupt in ' + (tw.at - S.turn) + ' turns.', sx, sy, true);
      S.cities.forEach(function (c) { if (dist(c.x, c.y, sx, sy) <= V.blastR + 2 && Math.random() < 0.4) loseBuilding(c); });
    }
    if (!tw.blown && S.turn >= tw.at) {
      tw.blown = S.turn; tw.winter = S.turn + V.winter;
      var lost = [];
      S.cities.slice().forEach(function (c) {
        var d = dist(c.x, c.y, sx, sy); if (d > V.blastR) return;
        if (d <= 1) { lost.push(c.name); destroyCity(c); return; }
        c.size = Math.max(1, Math.floor(c.size / 2)); assign(c); loseBuilding(c); loseBuilding(c);
      });
      S.units.slice().forEach(function (u) { if (dist(u.x, u.y, sx, sy) <= V.killR) removeUnit(u); });
      for (var dy = -V.ashR; dy <= V.ashR; dy++) for (var dx = -V.ashR; dx <= V.ashR; dx++) { var X = sx + dx, Y = sy + dy; if (inb(X, Y) && !isWater(X, Y)) { var t = tile(X, Y); t.blight = S.turn + 40; t.farm = 0; } }
      tile(sx, sy).t = 'mountains'; delete tile(sx, sy).caldera; tile(sx, sy).crater = 1;
      var isl = raiseIsland(); tw.island = isl;
      reindex(); fxChanged();
      twEmit('The supervolcano has erupted! Ash buries the land around ' + placeName(sx, sy) + (lost.length ? ', and ' + lost.join(', ') + ' are gone' : '') + '. The sky will be dark for ' + V.winter + ' turns.' + (isl ? ' Far out at sea, a new island has risen.' : ''), sx, sy, true);
    }
  }
  /* raise a small island of new land in open sea; returns its tiles */
  function raiseIsland() {
    var cand = [];
    for (var i = 0; i < S.tiles.length; i++) {
      var x = xOf(i), y = yOf(i); if (!isWater(x, y) || twLat(x, y) > 0.6) continue;
      var ok = true; for (var dy = -3; dy <= 3 && ok; dy++) for (var dx = -3; dx <= 3 && ok; dx++) if (!inb(x + dx, y + dy) || !isWater(x + dx, y + dy)) ok = false;
      if (ok) cand.push([x, y]);
    }
    if (!cand.length) return null;
    var c = cand[Math.floor(Math.random() * cand.length)], out = [];
    for (var dy2 = -1; dy2 <= 1; dy2++) for (var dx2 = -1; dx2 <= 1; dx2++) {
      if (Math.abs(dx2) + Math.abs(dy2) === 2 && Math.random() < 0.5) continue;
      var t = tile(c[0] + dx2, c[1] + dy2); t.t = (dx2 || dy2) ? (Math.random() < 0.6 ? 'plains' : 'grass') : 'hills'; t.deep = 0; t.newland = 1; out.push([c[0] + dx2, c[1] + dy2]);
    }
    if (typeof components === 'function') components(S.tiles, S.w, S.h);
    return { x: c[0], y: c[1], tiles: out };
  }
  function onIsland(c) { var isl = S.twist && S.twist.island; return !!(isl && tile(c.x, c.y).newland); }

  /* ---------- the red planet ---------- */
  function marsWorld() {
    S.tiles.forEach(function (t, i) {
      var y = yOf(i), lat = twLat(xOf(i), y), r = Math.random();
      if (T[t.t] && T[t.t].water) {
        if (lat > 0.82) { t.t = 'glacier'; }
        else if (r < 0.9) { t.t = r < 0.6 ? 'desert' : r < 0.8 ? 'hills' : 'tundra'; t.deep = 0; }
        else t.t = 'lake';
      } else if (t.t !== 'mountains' && t.t !== 'hills') t.t = lat > 0.75 ? (lat > 0.85 ? 'glacier' : 'tundra') : r < 0.7 ? 'desert' : r < 0.85 ? 'hills' : 'tundra';
      t.river = 0; t.forest = 0; t.jungle = 0; t.marsh = 0; t.v = 0;
      if (t.sp && R.SPECIALS[t.sp] && R.SPECIALS[t.sp].kind !== 'strategic') t.sp = null;
    });
    if (!T.lake) S.tiles.forEach(function (t) { if (t.t === 'lake') t.t = 'ocean'; });
    if (typeof components === 'function') components(S.tiles, S.w, S.h);
    S.barbs = 'none'; S.huts = 0; S.tiles.forEach(function (t) { delete t.hut; delete t.camp; delete t.nw; }); S.nws = [];
    reindex();
  }
  function marsTick(tw) {
    if ((S.turn - S.scen.start) % TW.mars.every) return;
    S.cities.forEach(function (c) {
      if (!hasB(c, 'terraformer')) return;
      for (var k = 0; k < RAD.length; k++) {
        var X = c.x + RAD[k][0], Y = c.y + RAD[k][1]; if (!inb(X, Y)) continue;
        var t = tile(X, Y); if (t.t !== 'desert' && t.t !== 'tundra') continue;
        t.t = t.t === 'tundra' ? 'plains' : (Math.random() < 0.5 ? 'plains' : 'grass'); t.greened = 1;
        tw.green[c.civ] = (tw.green[c.civ] || 0) + 1; assign(c);
        if (civ(c.civ).human) emit({ type: 'info', civ: c.civ, x: X, y: Y, quiet: true, text: 'The Terraformer of ' + c.name + ' turned a barren tile green.' });
        break;
      }
    });
  }

  /* goal progress for the twists' own goals */
  function twistGoal(g, cv) {
    var tw = S.twist || {};
    switch (g.k) {
      case 'asteroid': { var t = 0; for (var k in tw.pool || {}) t += tw.pool[k]; return tw.done === 'hit' ? 0 : t; }
      case 'defshare': return tw.need ? Math.floor(((tw.pool || {})[cv.id] || 0) / tw.need * 100) : 0;
      case 'kills': return (tw.kills || {})[cv.id] || 0;
      case 'favours': return (tw.used || {})[cv.id] || 0;
      case 'nomachine': return S.turn >= S.scen.until && !tw.core ? 1 : 0;
      case 'pop': return citiesOf(cv.id).reduce(function (s0, c) { return s0 + c.size; }, 0);
      case 'island': return citiesOf(cv.id).some(onIsland) ? 1 : 0;
      case 'green': return (tw.green || {})[cv.id] || 0;
      case 'shipdown': return S.aliens && S.aliens.gone && S.aliens.fell != null ? 1 : 0;
    }
    return null;
  }
  /* a twist's food changes for a city: Martian domes feed their colonists; volcanic winter starves them */
  function twistFood(c) {
    var tw = S.twist; if (!tw) return 0;
    if (tw.k === 'mars') return TW.mars.domeFood;
    if (tw.k === 'volcano' && tw.winter > S.turn) return -Math.ceil(c.size / 4);
    return 0;
  }
