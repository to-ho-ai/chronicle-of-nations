  /* ---------- tribal villages and barbarians ---------- */
  var BARB_UNITS = [['warrior', 'horseman'], ['swordsman', 'horseman'], ['swordsman', 'knight', 'catapult'], ['musketman', 'knight', 'cannon'], ['rifleman', 'cavalry', 'cannon'], ['infantry', 'cavalry', 'artillery']];
  var weCache = {};
  function worldEra() {
    if (weCache.S === S && weCache.t === S.turn) return weCache.v;
    var e = 0, n = 0; S.civs.forEach(function (cv) { if (cv.alive && isNation(cv)) { e += eraOf(cv); n++; } });
    weCache = { S: S, t: S.turn, v: Math.min(5, Math.round(e / Math.max(1, n))) };
    return weCache.v;
  }
  /* Barbarians arm themselves from the nations around them, and lag a little behind: the era of the nearest
     nation's city (never beyond the world's era), less one from the Medieval era on. */
  function barbEra(x, y) {
    var we = worldEra(), e = we;
    if (x != null) {
      var nd = 1e9, nc = null;
      for (var i = 0; i < S.cities.length; i++) { var c = S.cities[i]; if (!isNation(civ(c.civ))) continue; var d = dist(c.x, c.y, x, y); if (d < nd) { nd = d; nc = c; } }
      if (nc) e = Math.min(we, eraOf(civ(nc.civ)));
    }
    return Math.max(0, e - (e >= 2 ? 1 : 0));
  }
  function barbType(x, y) { if (S.twist && S.twist.beasts) return S.twist.beasts[Math.floor(Math.random() * S.twist.beasts.length)]; var l = BARB_UNITS[barbEra(x, y)]; return l[Math.floor(Math.random() * l.length)]; }
  /* Tribal villages: a weighted draw. Rewards grow with the era; on easier levels the draw leans kinder. */
  function enterVillage(u) {
    var t = tile(u.x, u.y), cv = civ(u.civ), text, era = eraOf(cv), es = 1 + era * 0.5;
    t.hut = 0;
    if (Math.random() < R.DIGS.village) addDig(u.x, u.y, 'village', u.civ);
    var mine = citiesOf(u.civ), nearOwn = mine.some(function (c) { return dist(c.x, c.y, u.x, u.y) <= 4; });
    var opts = researchOptions(cv), dk = diffKey(), order = R.DIFFICULTY.order.indexOf(dk), kind = order < 0 ? 3 : order;   // 0 settler .. 6 deity
    var near = mine.slice().sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); })[0];
    var csList = S.civs.filter(function (o) { return o.cs && o.alive && cv.met[o.id] && !atWar(o.id, u.civ); });
    var barbOk = !(nearOwn || S.turn < 15 || S.barbs === 'none' || (S.barbs !== 'raging' && mine.length < 3));
    var W = [
      ['gold', 22], ['tech', opts.length ? 14 : 0], ['unit', 10], ['settlers', S.turn < 80 ? 5 : 0], ['maps', 9],
      ['pop', near ? 7 : 0], ['worker', 6], ['faith', 6], ['culture', near ? 5 : 0], ['xp', isMil(u) ? 6 : 0], ['heal', 4],
      ['rumour', 6], ['artifact', near ? 3 : 0], ['cs', csList.length ? 2 : 0], ['mixed', 4],
      ['barbs', barbOk ? 6 + (kind - 3) * 1.5 : 0]
    ];
    var tot = 0; W.forEach(function (w) { tot += Math.max(0, w[1]); });
    var r = Math.random() * tot, pick = 'gold';
    for (var i = 0; i < W.length; i++) { r -= Math.max(0, W[i][1]); if (r < 0) { pick = W[i][0]; break; } }
    function amt(lo, hi) { return Math.round((lo + Math.floor(Math.random() * (hi - lo + 1))) * es); }
    if (pick === 'gold') { var g = amt(25, 75); cv.gold += g; text = 'The villagers offered ' + g + ' gold.'; }
    else if (pick === 'tech') { var tk = opts[Math.floor(Math.random() * opts.length)]; cv.techs[tk] = S.turn; fxChanged(); if (cv.research === tk) cv.research = null; text = 'The villagers taught your people ' + TECH[tk].name + '.'; }
    else if (pick === 'unit') { var ty = ['warrior', 'horseman', 'swordsman', 'knight', 'musketman', 'cavalry'][Math.min(5, era)]; if (!knows(cv, U[ty].tech) && U[ty].tech) ty = 'horseman'; addUnit(u.civ, ty, u.x, u.y); text = 'A friendly tribe of ' + U[ty].name + ' joined your cause.'; }
    else if (pick === 'settlers') { addUnit(u.civ, 'settlers', u.x, u.y); text = 'Nomads joined you as Settlers.'; }
    else if (pick === 'worker') { addUnit(u.civ, 'workers', u.x, u.y); text = 'Skilled farmers joined you as Workers.'; }
    else if (pick === 'pop') { near.size += 1; assign(near); text = 'Villagers moved to ' + near.name + ', which grows to size ' + near.size + '.'; }
    else if (pick === 'faith') { var f = amt(15, 35); cv.faith = (cv.faith || 0) + f; text = 'A village shrine blessed your people: +' + f + ' faith.'; }
    else if (pick === 'culture') { var cu = amt(20, 45); near.cul = (near.cul || 0) + cu; cv.culture = (cv.culture || 0) + cu; text = 'Village songs and stories spread to ' + near.name + ': +' + cu + ' culture.'; }
    else if (pick === 'xp') { var pr = gainXp(u, 10); text = 'The village elders trained your ' + U[u.type].name + ' in the old ways of war' + (pr ? ': a promotion is ready.' : '.'); }
    else if (pick === 'heal') { u.hp = 10; u.mv = fullMv(u); text = 'The villagers tended your ' + U[u.type].name + ': fully healed and rested.'; }
    else if (pick === 'artifact') { var ac = amt(30, 60); near.cul = (near.cul || 0) + ac; cv.culture = (cv.culture || 0) + ac; cv.gold += 20; text = 'The villagers gave you an ancient relic. It goes on show in ' + near.name + ' (+' + ac + ' culture, +20 gold).'; }
    else if (pick === 'cs') { var cd = function (o) { var c = citiesOf(o.id)[0]; return c ? dist(c.x, c.y, u.x, u.y) : 999; }, cs0 = csList.sort(function (a, b) { return cd(a) - cd(b); })[0]; addInf(cs0, u.civ, 30); csRefresh(cs0); text = 'The villagers are kin to the people of ' + cs0.name + ', who now think well of you (+30 influence).'; }
    else if (pick === 'mixed') {
      var g2 = amt(50, 100); cv.gold += g2; u.hp = Math.max(1, u.hp - 4);
      text = 'A cursed treasure: ' + g2 + ' gold, but a fever struck your ' + U[u.type].name + '.';
    }
    else if (pick === 'rumour') {
      var spots = [];
      (S.nws || []).forEach(function (w) { if (cv.explored && !cv.explored[idx(w.x, w.y)]) spots.push({ x: w.x, y: w.y, what: 'a natural wonder, ' + R.NATURAL[w.k].name }); });
      S.cities.forEach(function (c) { if (c.civ === u.civ || (cv.explored && cv.explored[idx(c.x, c.y)])) return; var o = civ(c.civ); if (o.barb) return; if (o.cs) spots.push({ x: c.x, y: c.y, what: 'the city-state of ' + c.name }); else if (c.b.palace) spots.push({ x: c.x, y: c.y, what: 'the capital of a great nation' }); });
      spots.sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); });
      var sp = spots[0];
      if (sp && cv.explored) {
        for (var ry = -2; ry <= 2; ry++) for (var rx = -2; rx <= 2; rx++) if (inb(sp.x + rx, sp.y + ry)) cv.explored[idx(sp.x + rx, sp.y + ry)] = 1;
        text = 'The elders spoke of ' + sp.what + ' far away, and showed you the way.';
        emit({ type: 'hut', civ: u.civ, text: text, x: sp.x, y: sp.y, quiet: !cv.human });
        return text;
      }
      pick = 'maps';
    }
    if (pick === 'maps') {
      var rr = 7 + era;
      if (cv.explored) for (var dy = -rr; dy <= rr; dy++) for (var dx = -rr; dx <= rr; dx++) if (inb(u.x + dx, u.y + dy)) cv.explored[idx(u.x + dx, u.y + dy)] = 1;
      text = 'The elders shared maps of the land around them.';
    }
    if (pick === 'barbs') {
      var n = 0;
      for (var d = 0; d < 8 && n < 2; d++) { var X = u.x + DIR8[d][0], Y = u.y + DIR8[d][1]; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).length) { addUnit(S.barb, barbType(u.x, u.y), X, Y); n++; } }
      text = 'The village was a barbarian camp! Warriors pour out.';
    }
    emit({ type: 'hut', civ: u.civ, text: text, x: u.x, y: u.y, quiet: !cv.human });
    return text;
  }
  function sack(u, c) {
    var ov = civ(c.civ), loot = Math.floor(ov.gold * 0.4);
    ov.gold -= loot;
    var bl = Object.keys(c.b).filter(function (k) { return B[k] && !B[k].wonder; });
    var lost = bl.length ? bl[Math.floor(Math.random() * bl.length)] : null;
    if (lost) delete c.b[lost];
    var name = c.name, owner = c.civ;
    c.size -= 1;
    removeUnit(u);
    emit({ type: 'sacked', civ: u.civ, other: owner, text: 'Barbarians sacked ' + name + (loot ? ', carried off ' + loot + ' gold' : '') + (lost ? ' and burned the ' + B[lost].name : '') + '.', x: c.x, y: c.y, city: c.id });
    if (c.size <= 0) { emit({ type: 'razed', civ: u.civ, other: owner, text: name + ' was burned to the ground.', x: c.x, y: c.y }); destroyCity(c); ensurePalace(owner); checkElim(owner); }
    else assign(c);
    return { sacked: name };
  }
  /* Land raiders come from camps (campTick); this only sends the occasional raid by sea. */
  function spawnBarbarians() {
    var lvl = S.barbs || 'normal';
    if (S.barb == null || lvl === 'none') return;
    campTick();
    var start = { rare: 90, normal: R.BARB.start, raging: 35 }[lvl], every = Math.round((R.BARB.every / D().barbFreq) * ({ rare: 2, normal: 1, raging: 0.55 }[lvl]));
    if (S.turn < start || (S.turn - start) % every) return;
    var alive = 0; S.units.forEach(function (u) { if (u.civ === S.barb && !u.camp) alive++; });
    if (alive > 4 + S.cities.length / 6) return;     // don't let raiders pile up
    var era = worldEra(), n = 1 + (era >= 2 ? 1 : 0) + (Math.random() < 0.25 ? 1 : 0) + (lvl === 'raging' ? 1 : 0);
    var seaRaid = Math.random() < 0.45 && S.civs.some(function (cv) { return cv.techs.mapmaking; });
    if (!seaRaid) return;
    var human = S.civs.filter(function (c) { return c.human; })[0], hv = human ? visibility(human.id).vis : null;
    for (var tries = 0; tries < 120; tries++) {
      var rt2 = randomTile(), x = rt2[0], y = rt2[1];
      if (hv && hv[idx(x, y)]) continue;
      var t = tile(x, y), near = null, nd = 99;
      S.cities.forEach(function (c) { var d = dist(c.x, c.y, x, y); if (d < nd) { nd = d; near = c; } });
      if (!near) return;
      if (lvl !== 'raging' && citiesOf(near.civ).length < 3 && S.turn < 150) continue;   // leave small young nations alone
      if (!T[t.t].water || nd < 3 || nd > 6 || !coastal(near) || unitsAt(x, y).length) continue;
      var ships = [['trireme'], ['trireme'], ['galleon'], ['galleon'], ['transport'], ['transport'], ['transport']][Math.min(6, era)];
      var sh = addUnit(S.barb, ships[0], x, y); sh.raid = near.id;
      for (var k = 0; k < Math.min(n, U[sh.type].cap); k++) { var bu = addUnit(S.barb, barbType(near.x, near.y), x, y); bu.on = sh.id; bu.raid = near.id; }
      emit({ type: 'barbs', civ: S.barb, other: near.civ, text: 'Barbarian raiders have been sighted at sea near ' + near.name + '!', x: x, y: y, city: near.id });
      return;
    }
  }

  /* ---------- random events ----------
     Each nation has a small chance each turn of one event in one of its cities. Choice events wait for the player
     (cv.pendingEv, resolved with resolveEvent) and are decided at once for the computer. */
  function near(c, test) { for (var k = 0; k < RAD.length; k++) { var X = c.x + RAD[k][0], Y = c.y + RAD[k][1]; if (inb(X, Y) && test(tile(X, Y), X, Y)) return [X, Y]; } return null; }
  function loseBuilding(c) {
    var bs = Object.keys(c.b).filter(function (k) { return B[k] && !B[k].wonder && !B[k].space && k !== 'palace' && !B[k].civ; });
    if (!bs.length) return null;
    var k = bs[Math.floor(Math.random() * bs.length)]; delete c.b[k]; return B[k].name;
  }
  function evEmit(cv, c, kind, text, you, good, big) {
    emit({ type: big ? 'disaster' : 'event', kind: kind, civ: cv.id, x: c ? c.x : undefined, y: c ? c.y : undefined, city: c ? c.id : undefined, good: good, quiet: !cv.human, text: text, you: you });
  }
  var EVENTS = {
    storm: { w: 2, climate: 1, ok: function (cv, c) { return (S.cstage || 0) >= 1 && coastal(c); },
      run: function (cv, c) {
        var hit = 0; RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y) || hit >= 3) return; var t = tile(X, Y); if (t.own === c.id && (t.farm || t.mine) && Math.random() < 0.4) { t.farm = 0; t.mine = 0; hit++; } });
        c.shields = Math.floor(c.shields * 0.6); if (hasB(c, 'floodbarrier')) hit = Math.floor(hit / 2);
        evEmit(cv, c, 'storm', 'A storm battered ' + c.name + '.', 'A great storm battered ' + c.name + (hit ? ', wrecking ' + hit + ' farm' + (hit > 1 ? 's and mines' : ' or mine') : '') + ' and halting its work.');
      } },
    earthquake: { w: 3, ok: function (cv, c) { return near(c, function (t) { return t.t === 'mountains' || t.t === 'hills'; }) && S.turn > 30; },
      run: function (cv, c) { var lost = loseBuilding(c); if (!lost) c.shields = Math.floor(c.shields / 2); evEmit(cv, c, 'earthquake', 'An earthquake struck ' + c.name + '.', 'An earthquake shook ' + c.name + '! ' + (lost ? 'The ' + lost + ' collapsed.' : 'Half the work on ' + itemName(c.build || 'wealth') + ' was lost.'), false, true); } },
    // river floods are no longer a random event: they come with the spring (see floodTick)
    plague: { w: 2, ok: function (cv, c) { return c.size >= 7 && !fx(cv.id).noPlague && eraOf(cv) >= 1 && !(hasB(c, 'aqueduct') && knows(cv, 'medicine')) && (!hasB(c, 'aqueduct') || Math.random() < 0.5); },
      run: function (cv, c) { var n = c.size >= 12 ? 2 : 1; c.size -= n; assign(c); evEmit(cv, c, 'plague', 'Plague broke out in ' + c.name + '.', 'Plague has broken out in ' + c.name + '! ' + n + ' population lost. Aqueducts and Medicine protect cities.', false, true); } },
    drought: { w: 2, climate: 1, ok: function (cv, c) { var t = tile(c.x, c.y); return !t.river && (t.t === 'plains' || t.t === 'desert' || t.t === 'grass') && !(c.drought > S.turn); },
      run: function (cv, c) { c.drought = S.turn + 8; evEmit(cv, c, 'drought', 'Drought in ' + c.name + '.', 'Drought around ' + c.name + ': -2 food a turn for 8 turns.', false); } },
    wildfire: { w: 2, climate: 1, ok: function (cv, c) { return near(c, function (t) { return (t.t === 'forest' || t.t === 'jungle') && !t.nw; }); },
      run: function (cv, c) { var p = near(c, function (t) { return (t.t === 'forest' || t.t === 'jungle') && !t.nw; }), t = tile(p[0], p[1]), was = T[t.t].name; t.t = t.t === 'forest' ? 'plains' : 'grass'; t.v = 0; assign(c);
        evEmit(cv, c, 'wildfire', 'Wildfire near ' + c.name + '.', 'A wildfire burned through the ' + was.toLowerCase() + ' near ' + c.name + '. The land is now ' + T[t.t].name.toLowerCase() + '.', false); } },
    fire: { w: 1, ok: function (cv, c) { return c.size >= 6 && eraOf(cv) <= 2 && !hasB(c, 'aqueduct') && Object.keys(c.b).length > 2; },
      run: function (cv, c) { var lost = loseBuilding(c); if (lost) evEmit(cv, c, 'fire', 'A great fire swept ' + c.name + '.', 'A great fire swept through ' + c.name + ' and destroyed the ' + lost + '. An Aqueduct would have helped fight it.', false, true); } },
    goldrush: { w: 2, ok: function (cv, c) { return near(c, function (t) { return t.sp === 'gold' || t.sp === 'gems' || t.t === 'hills' || t.t === 'mountains'; }); },
      run: function (cv, c) { var g = 40 + 20 * eraOf(cv); cv.gold += g; evEmit(cv, c, 'goldrush', 'Gold was struck near ' + c.name + '.', 'Gold rush! Prospectors struck it rich near ' + c.name + ': +' + g + ' gold.', true); } },
    harvest: { w: 3, ok: function (cv, c) { return c.size < sizeCap(c); },
      run: function (cv, c) { c.food = growCost(c.size, c.civ) - 1; evEmit(cv, c, 'harvest', 'A bumper harvest in ' + c.name + '.', 'A bumper harvest in ' + c.name + ': its granaries are full and it will grow next turn.', true); } },
    migrants: { w: 2, ok: function (cv, c) { return c.size < sizeCap(c) && !c.riot && c.size >= 3; },
      run: function (cv, c) { c.size++; assign(c); evEmit(cv, c, 'migrants', 'Migrants settled in ' + c.name + '.', 'Migrants drawn by its prosperity have settled in ' + c.name + ' (+1 population).', true); } },
    breakthrough: { w: 2, ok: function (cv) { return !!cv.research; },
      run: function (cv, c) { var b = Math.round(techCost(cv) * 0.3); cv.beakers += b; evEmit(cv, c, 'breakthrough', 'A scholar of ' + c.name + ' made a breakthrough.', 'A scholar in ' + c.name + ' has made a breakthrough: +' + b + ' science toward ' + TECH[cv.research].name + '.', true); } },
    festival: { w: 2, ok: function (cv, c) { return c.size >= 4 && !(c.fest > S.turn); },
      run: function (cv, c) { c.fest = S.turn + 10; evEmit(cv, c, 'festival', c.name + ' held a great festival.', 'The people of ' + c.name + ' hold a great festival: 2 more content citizens for 10 turns.', true); } },
    comet: { w: 1, ok: function (cv) { return !(cv.omen > S.turn) && S.turn - (S.cometAt || -99) > 80; },
      run: function (cv, c) { S.cometAt = S.turn; S.civs.forEach(function (o) { if (isNation(o) && o.alive) o.omen = S.turn + 6; });
        emit({ type: 'disaster', kind: 'comet', civ: cv.id, good: true, text: 'A great comet blazed across the sky, seen by every people on Earth.', you: 'A great comet blazes across the sky! Every nation takes it as a good omen: 1 more content citizen in every city for 6 turns.' }); } },
    // choices
    rebels: { w: 2, choice: true, ok: function (cv, c) { return (c.riot > 0 || (c.taken && S.turn - c.taken < 15)) && c.size >= 3 && !(fx(cv.id).secretPolice && Math.random() < 0.75); },
      opts: function (cv, c) { var g = 30 + 20 * eraOf(cv); return [['Pay ' + g + ' gold', g], ['Refuse']]; },
      text: function (cv, c) { return 'Rebels in ' + c.name + ' demand ' + (30 + 20 * eraOf(cv)) + ' gold, or they will take up arms.'; },
      pick: function (cv) { return cv.gold >= 30 + 20 * eraOf(cv) + 40 ? 0 : 1; },
      run: function (cv, c, i) {
        var g = 30 + 20 * eraOf(cv);
        if (i === 0 && cv.gold >= g) { cv.gold -= g; evEmit(cv, c, 'rebels', 'Rebels in ' + c.name + ' were paid off.', 'You paid the rebels of ' + c.name + '. They go home.', true); return; }
        var spots = DIR8.map(function (d) { return [c.x + d[0], c.y + d[1]]; }).filter(function (p) { return inb(p[0], p[1]) && !isWater(p[0], p[1]) && !cityAt(p[0], p[1]) && !unitsAt(p[0], p[1]).length; });
        var n = Math.min(spots.length, 1 + (c.size >= 8 ? 1 : 0) + (eraOf(cv) >= 2 ? 1 : 0));
        for (var k = 0; k < n; k++) { var r = addUnit(S.barb, barbType(c.x, c.y), spots[k][0], spots[k][1]); r.raid = c.id; }
        evEmit(cv, c, 'rebels', 'Rebels rose up against ' + nm(cv) + ' at ' + c.name + '.', n ? n + ' bands of rebels have risen up outside ' + c.name + '!' : 'The rebels of ' + c.name + ' found no room to gather and melted away.', false, true);
      } },
    merchant: { w: 2, choice: true, ok: function (cv) { return !!luxOffer(cv); },
      opts: function (cv) { var r = luxOffer(cv); return [['Buy for ' + (60 + 20 * eraOf(cv)) + ' gold', r], ['Send them away']]; },
      text: function (cv, c) { return 'A foreign merchant in ' + c.name + ' offers a cargo of ' + R.SPECIALS[luxOffer(cv)].name + ': enough for ' + R.RES_TRADE_TURNS + ' turns, for ' + (60 + 20 * eraOf(cv)) + ' gold.'; },
      pick: function (cv) { return cv.gold > 200 && nLux(cv.id) < 3 ? 0 : 1; },
      run: function (cv, c, i, data) {
        var g = 60 + 20 * eraOf(cv), r = data || luxOffer(cv);
        if (i !== 0 || cv.gold < g || !r) return;
        cv.gold -= g; cv.imp = cv.imp || {}; cv.imp[r] = { from: -1, until: S.turn + R.RES_TRADE_TURNS }; resChanged();
        evEmit(cv, c, 'merchant', 'Merchants sold ' + R.SPECIALS[r].name + ' to ' + nm(cv) + '.', 'You bought the merchant\u2019s ' + R.SPECIALS[r].name + ' for ' + R.RES_TRADE_TURNS + ' turns.', true);
      } },
    refugees: { w: 2, choice: true, ok: function (cv, c) { return c.size < sizeCap(c) && S.civs.some(function (o) { return isNation(o) && o.alive && o.id !== cv.id && Object.keys(o.war).some(function (k) { return o.war[k] && isNation(civ(+k)); }); }); },
      opts: function () { return [['Welcome them'], ['Turn them away']]; },
      text: function (cv, c) { return 'Refugees fleeing war abroad have reached ' + c.name + '. Welcome them (+1 population, one unhappy citizen for 10 turns) or turn them away?'; },
      pick: function (cv, c) { return happiness(c).disorder ? 1 : 0; },
      run: function (cv, c, i) { if (i !== 0) return; c.size++; c.strain = S.turn + 10; assign(c); evEmit(cv, c, 'refugees', c.name + ' took in refugees.', 'Refugees have settled in ' + c.name + ' (+1 population).', true); } }
  };
  function luxOffer(cv) {
    var have = resOf(cv.id), l = Object.keys(R.SPECIALS).filter(function (k) { return R.SPECIALS[k].kind === 'luxury' && !have[k]; });
    if (!l.length) return null;
    return l[(S.turn + cv.id) % l.length];
  }
  function randomEvents() {
    var lvl = S.events || 'normal'; if (lvl === 'off' || S.turn < R.EVENTS.start) return;
    var p = R.EVENTS.chance[lvl] || R.EVENTS.chance.normal;
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      if (cv.pendingEv && S.turn - cv.pendingEv.t >= 1) resolveEvent(cv.id, 1);    // no answer counts as the second choice
      if (cv.pendingEv || Math.random() >= p) return;
      var cs = citiesOf(cv.id); if (!cs.length) return;
      var c = cs[Math.floor(Math.random() * cs.length)];
      var opts = Object.keys(EVENTS).filter(function (k) { return EVENTS[k].ok(cv, c); });
      if (!opts.length) return;
      var wOf = function (k0) { return EVENTS[k0].w * (EVENTS[k0].climate ? 1 + (S.cstage || 0) * R.CLIMATE.evMul : 1); };
      var tot = 0; opts.forEach(function (k) { tot += wOf(k); });
      var r = Math.random() * tot, k = opts[0];
      for (var i = 0; i < opts.length; i++) { r -= wOf(opts[i]); if (r <= 0) { k = opts[i]; break; } }
      var ev = EVENTS[k];
      if (!ev.choice) { ev.run(cv, c); return; }
      var o = ev.opts(cv, c);
      if (!cv.human) { ev.run(cv, c, ev.pick(cv, c), o[0][1]); return; }
      cv.pendingEv = { k: k, city: c.id, t: S.turn, data: o[0][1], text: ev.text(cv, c), opts: o.map(function (x) { return x[0]; }) };
      emit({ type: 'eventchoice', civ: cv.id, x: c.x, y: c.y, city: c.id, quiet: true, text: cv.pendingEv.text });
    });
  }
  function resolveEvent(cid, i) {
    var cv = civ(cid), pe = cv.pendingEv; if (!pe) return;
    cv.pendingEv = null;
    var c = cmap[pe.city]; if (!c || c.civ !== cid) return;
    EVENTS[pe.k].run(cv, c, i, pe.data);
  }

  /* ---------- natural wonders ---------- */
  function nwFits(k, x, y) {
    var N = R.NATURAL[k], t = tile(x, y);
    if (t.pole || t.hut || t.camp || t.nw || t.river && N.kind === 'water' || cityAt(x, y) || unitsAt(x, y).length) return false;
    if (N.kind === 'water' && DIR8.some(function (d) { return inb(x + d[0], y + d[1]) && tile(x + d[0], y + d[1]).pole; })) return false;
    if (N.kind === 'water') return T[t.t].water && !t.deep && DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && !T[tile(X, Y).t].water; });
    return !T[t.t].water && N.terrain.indexOf(t.t) >= 0;
  }
  function placeNW(k, x, y) {
    var t = tile(x, y); t.nw = k; t.sp = null; t.farm = 0; t.mine = 0; t.road = 0; t.rail = 0;
    if (R.NATURAL[k].kind === 'land' && T[t.t].water !== true && R.NATURAL[k].terrain.indexOf(t.t) < 0) t.t = R.NATURAL[k].set;
    S.nws.push({ k: k, x: x, y: y });
  }
  function placeNaturalWonders(earthKey, size, avoid, amount) {
    var keys = Object.keys(R.NATURAL);
    for (var i = keys.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = keys[i]; keys[i] = keys[j]; keys[j] = tmp; }
    var mul = amount === 'many' ? 1.6 : amount === 'few' ? 0.6 : 1;
    var n = Math.round((earthKey ? R.NW_EARTH[earthKey] : R.NW_COUNT[size] || 5) * mul);
    var far = function (x, y, d) { return !avoid.some(function (a) { return dist(a.x, a.y, x, y) < d; }) && !S.nws.some(function (w) { return dist(w.x, w.y, x, y) < (earthKey ? 3 : 7); }); };
    keys.forEach(function (k) {
      if (S.nws.length >= n) return;
      var N = R.NATURAL[k], best = null, bd = 99;
      if (earthKey) {          // its real place, or the nearest tile of the right kind
        var p = earthPos(EARTH[earthKey], N.earth[earthKey]);
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          var X = p[0] + dx, Y = p[1] + dy; if (!inb(X, Y)) continue;
          var t = tile(X, Y), ok = N.kind === 'water' ? nwFits(k, X, Y) : !T[t.t].water && !t.hut && !t.camp && !t.nw && !cityAt(X, Y) && !unitsAt(X, Y).length;
          var d = Math.max(Math.abs(dx), Math.abs(dy)) - (N.terrain.indexOf(t.t) >= 0 ? 0.5 : 0);
          if (ok && d < bd && far(X, Y, 3)) { bd = d; best = canon(X, Y); }
        }
      } else {
        for (var tries = 0; tries < 600 && !best; tries++) {
          var rt3 = randomTile(), x = rt3[0], y = rt3[1]; if (Math.abs(latOf(x, y)) > 0.93) continue;
          if (nwFits(k, x, y) && far(x, y, 4)) best = [x, y];
        }
      }
      if (best) placeNW(k, best[0], best[1]);
    });
  }
  function nwFound(cid, w) {
    var cv = civ(cid), N = R.NATURAL[w.k];
    cv.nwSeen = cv.nwSeen || {}; cv.nwSeen[w.k] = S.turn;
    var first = S.nwFirst[w.k] == null, g = first ? R.NW_FIND.first + R.NW_FIND.perEra * eraOf(cv) : R.NW_FIND.later;
    if (first) S.nwFirst[w.k] = cid;
    cv.gold += g;
    emit({ type: first ? 'nwfound' : 'nwseen', civ: cid, nw: w.k, x: w.x, y: w.y, gold: g, first: first, quiet: !cv.human && !first,
      text: first ? Nm(cv) + ' were the first to find ' + N.name + '.' : Nm(cv) + ' found ' + N.name + '.',
      you: first ? 'You are the first to discover ' + N.name + '! Its fame brings ' + g + ' gold.' : 'Your people have found ' + N.name + ' (+' + g + ' gold).' });
  }
  /* what each nation's units and cities can see of the natural wonders */
  function nwScan() {
    var l = S.nws || []; if (!l.length) return;
    S.units.forEach(function (u) {
      var cv = civ(u.civ); if (!isNation(cv)) return;
      var r = U[u.type].sight || (isAir(u) ? 2 : 1);
      for (var i = 0; i < l.length; i++) if (dist(u.x, u.y, l[i].x, l[i].y) <= r && !(cv.nwSeen || {})[l[i].k]) nwFound(u.civ, l[i]);
    });
    S.cities.forEach(function (c) {
      var cv = civ(c.civ); if (!isNation(cv)) return;
      for (var i = 0; i < l.length; i++) if ((dist(c.x, c.y, l[i].x, l[i].y) <= 2 || tile(l[i].x, l[i].y).own === c.id) && !(cv.nwSeen || {})[l[i].k]) nwFound(c.civ, l[i]);
    });
  }

  /* ---------- barbarian camps ----------
     A camp (tile.camp, listed in S.camps) keeps a fortified defender and every so often sends raiders at the nearest
     city on its landmass. Any military unit that walks into an empty camp destroys it and takes its gold. */
  var CAMP_DEF = ['warrior', 'spearman', 'pikeman', 'musketman', 'rifleman', 'infantry'];
  function campLevel() { return S.barbs || 'normal'; }
  function campCap() { var lvl = campLevel(); if (lvl === 'none' || S.barb == null) return 0; return Math.max(2, Math.round((S.landN || 0) / R.BARB.campLand[lvl])); }
  function raidEvery() { return Math.round((R.BARB.raidEvery / D().barbFreq) * ({ rare: 1.6, normal: 1, raging: 0.6 }[campLevel()] || 1)); }
  function campSpotOK(x, y, minCity) {
    if (!inb(x, y)) return false;
    var t = tile(x, y);
    if (T[t.t].water || t.t === 'glacier' || (t.t === 'mountains' && opt('mountains')) || t.hut || t.camp || t.nw || t.own >= 0 || unitsAt(x, y).length) return false;
    for (var i = 0; i < S.cities.length; i++) if (dist(S.cities[i].x, S.cities[i].y, x, y) < minCity) return false;
    var cs = S.camps || [];
    for (i = 0; i < cs.length; i++) if (dist(cs[i] % S.w, (cs[i] / S.w) | 0, x, y) < 6) return false;
    return true;
  }
  function addCamp(x, y) {
    var t = tile(x, y); t.camp = 1; t.cn = S.turn + 3 + Math.floor(Math.random() * raidEvery());
    S.camps = S.camps || []; S.camps.push(idx(x, y));
    var d = addUnit(S.barb, CAMP_DEF[barbEra(x, y)], x, y); d.camp = 1; d.fort = 1;
  }
  function campAt(x, y) { return inb(x, y) && !!tile(x, y).camp; }
  function clearCamp(u) {
    var t = tile(u.x, u.y), i = idx(u.x, u.y), cv = civ(u.civ), cove = t.cove;
    t.camp = 0; delete t.cn; delete t.cove;
    if (Math.random() < 0.5) addDig(u.x, u.y, 'camp', u.civ);
    S.camps = (S.camps || []).filter(function (j) { return j !== i; });
    S.units.forEach(function (v) { if (v.from === i) v.from = -1; });
    var g = (R.BARB.reward + 15 * eraOf(cv)) * (cove ? R.PIRATES.reward : 1); cv.gold += g;
    if (cove) emit({ type: 'camp', civ: u.civ, text: Nm(cv) + ' burned a pirate cove.', you: 'You burned a pirate cove and seized its treasure: ' + g + ' gold. Its ships will raid no more from here.', x: u.x, y: u.y, quiet: !cv.human });
    else emit({ type: 'camp', civ: u.civ, text: Nm(cv) + ' destroyed a barbarian camp.', you: 'You destroyed a barbarian camp and found ' + g + ' gold.', x: u.x, y: u.y, quiet: !cv.human });
    S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive || !cs.q || cs.q.k !== 'camp' || cs.q.x !== u.x || cs.q.y !== u.y) return;
      if (isNation(cv) && cv.met[cs.id] && !atWar(cs.id, u.civ)) questDone(cs, u.civ); else cs.q = null;
    });
    return g;
  }
  function campTick() {
    var lvl = campLevel(); if (S.barb == null || lvl === 'none') return;
    S.camps = (S.camps || []).filter(function (i) { return S.tiles[i].camp; });
    var start = R.BARB.raidStart[lvl] || 40;
    S.camps.forEach(function (i) {
      var x = xOf(i), y = yOf(i), t = S.tiles[i], here = unitsAt(x, y), era = barbEra(x, y), defT = CAMP_DEF[Math.min(CAMP_DEF.length - 1, era)];
      if (t.cove) return;                 // pirate coves send out ships instead (pirateTick)
      var def = here.filter(function (u) { return u.civ === S.barb && u.camp; })[0];
      if (def && U[defT].d > U[def.type].d && Math.random() < 0.03) def.type = defT;    // camps slowly re-arm as their neighbours advance
      if (S.turn < (t.cn || 0)) return;
      t.cn = S.turn + raidEvery() + Math.floor(Math.random() * 5);
      if (!def) {      // a camp whose guard was killed gathers a new one rather than raiding
        if (!here.length) { def = addUnit(S.barb, defT, x, y); def.camp = 1; def.fort = 1; }
        return;
      }
      if (S.turn < start) return;
      var out = S.units.filter(function (u) { return u.from === i; }).length;
      if (out >= R.BARB.raiders) return;
      var tgt = null, td = 11;
      S.cities.forEach(function (c) {
        var d = dist(c.x, c.y, x, y); if (d >= td || tile(c.x, c.y).c !== t.c) return;
        if (lvl !== 'raging' && S.turn < 80 && isNation(civ(c.civ)) && citiesOf(c.civ).length < 2) return;   // spare brand-new nations
        td = d; tgt = c;
      });
      if (!tgt) return;
      var spots = DIR8.map(function (d) { return [x + d[0], y + d[1]]; }).filter(function (p) { return inb(p[0], p[1]) && !isWater(p[0], p[1]) && !cityAt(p[0], p[1]) && !unitsAt(p[0], p[1]).length; });
      if (!spots.length) return;
      spots.sort(function (a, b) { return dist(a[0], a[1], tgt.x, tgt.y) - dist(b[0], b[1], tgt.x, tgt.y); });
      var n = Math.min(R.BARB.raiders - out, 1 + (era >= 2 && Math.random() < 0.5 ? 1 : 0) + (lvl === 'raging' && Math.random() < 0.5 ? 1 : 0));
      for (var k = 0; k < n; k++) { var r = addUnit(S.barb, barbType(tgt.x, tgt.y), spots[0][0], spots[0][1]); r.raid = tgt.id; r.from = i; }
      emit({ type: 'barbs', civ: S.barb, other: tgt.civ, text: 'Raiders from a barbarian camp are heading for ' + tgt.name + '!', x: spots[0][0], y: spots[0][1], city: tgt.id });
    });
    // new camps appear in unclaimed land that no one is watching
    if (S.camps.length < campCap() && S.turn % (R.BARB.campEvery[lvl] || 13) === 0) {
      var watched = null;
      S.civs.forEach(function (cv) { if (cv.human && cv.alive) { var v = visibility(cv.id).vis; if (!watched) watched = v; else for (var q = 0; q < v.length; q++) watched[q] |= v[q]; } });
      for (var tries = 0; tries < 300; tries++) {
        var rt1 = randomTile(), cx = rt1[0], cy = rt1[1];
        if (watched && watched[idx(cx, cy)]) continue;
        if (!campSpotOK(cx, cy, 5)) continue;
        if (S.units.some(function (u) { return !isBarb(u.civ) && dist(u.x, u.y, cx, cy) <= 2; })) continue;
        var size = 0; for (var q2 = 0; q2 < S.tiles.length && size < 12; q2++) if (S.tiles[q2].c === tile(cx, cy).c) size++;
        if (size < 12) continue;
        addCamp(cx, cy); break;
      }
    }
  }

