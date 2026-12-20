
  /* ---------- harvests ----------
     S.harvest = { <landmass>: { k: 1 (good) or -1 (poor), until } }. A poor year can be eased city by city with
     famine relief (c.relief = until), and a Granary keeps its city fed regardless. */
  var HV = R.HARVEST;
  function harvestOf(c) { var h = S.harvest && S.harvest[tile(c.x, c.y).c]; return h && h.until > S.turn ? h : null; }
  function harvestFood(c) {
    var h = harvestOf(c); if (!h) return 0;
    if (h.k > 0) return HV.food;
    if (bSum(c, 'granary') || (c.relief && c.relief > S.turn)) return 0;
    return -HV.food;
  }
  function reliefCost(c) { return HV.relief * c.size; }
  function famineRelief(c) {
    var h = harvestOf(c), cv = civ(c.civ), cost = reliefCost(c);
    if (!h || h.k > 0) return { err: 'There is no famine here.' };
    if (c.relief > S.turn || bSum(c, 'granary')) return { err: 'This city is already fed.' };
    if (cv.gold < cost) return { err: 'Famine relief costs ' + cost + ' gold.' };
    cv.gold -= cost; c.relief = h.until; return { ok: 1 };
  }
  function harvestTick() {
    var every = Math.max(4, Math.round(HV.every * paceMul()));
    if (S.turn % every) return;
    S.harvest = {};
    var lands = {};
    S.cities.forEach(function (c) { var k = tile(c.x, c.y).c; (lands[k] = lands[k] || []).push(c); });
    Object.keys(lands).forEach(function (k) {
      var rr = Math.random(), kind = rr < HV.good ? 1 : rr < HV.good + HV.poor ? -1 : 0;
      if (!kind) return;
      S.harvest[k] = { k: kind, until: S.turn + Math.max(4, Math.round(HV.lasts * paceMul())) };
      var who = {}; lands[k].forEach(function (c) { if (isNation(civ(c.civ))) (who[c.civ] = who[c.civ] || []).push(c); });
      Object.keys(who).forEach(function (cid) {
        var cv = civ(+cid), cs = who[cid];
        if (kind < 0 && !cv.human) {        // computer leaders send relief to their big hungry cities when they can afford it
          cs.slice().sort(function (a, b) { return b.size - a.size; }).forEach(function (c) { if (c.size >= 5 && !bSum(c, 'granary') && cv.gold > reliefCost(c) * 3) famineRelief(c); });
        }
        emit({ type: 'harvest', civ: cv.id, quiet: !cv.human, good: kind > 0, x: cs[0].x, y: cs[0].y, city: cs[0].id,
          text: kind > 0 ? 'A bountiful harvest! ' + cs.length + ' of your cities on this land have +' + HV.food + ' food for a while.' : 'The harvest has failed on the land around ' + cs[0].name + '. ' + cs.length + ' of your cities there have \u2212' + HV.food + ' food for a while, unless a Granary or famine relief (in the city screen) feeds them.' });
      });
    });
  }

  /* ---------- the world market for luxuries ---------- */
  var MK = R.MARKET, MKC = { t: -1 };
  function marketData() {
    if (MKC.t === S.turn && MKC.S === S && MKC.n === S.cities.length) return MKC;
    var copies = {}, holders = {}, nations = S.civs.filter(function (c) { return isNation(c) && c.alive; }).length;
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i]; if (!t.sp || R.SPECIALS[t.sp].kind !== 'luxury' || t.own < 0) continue;
      var c = cmap[t.own]; if (!c || !isNation(civ(c.civ))) continue;
      var X = xOf(i), Y = yOf(i); if (!(t.road || t.mine || t.farm || T[t.t].water || (X === c.x && Y === c.y))) continue;
      if (spSeen(t, c.civ) !== t.sp) continue;
      var m = copies[c.civ] = copies[c.civ] || {}; m[t.sp] = (m[t.sp] || 0) + 1;
    }
    for (var cid in copies) for (var r in copies[cid]) holders[r] = (holders[r] || 0) + 1;
    var price = {};
    Object.keys(R.SPECIALS).forEach(function (r) { if (R.SPECIALS[r].kind === 'luxury') price[r] = Math.max(MK.min, Math.min(MK.max, Math.round(MK.base * (nations + 1) / ((holders[r] || 0) + 1)))); });
    MKC = { t: S.turn, S: S, n: S.cities.length, copies: copies, holders: holders, price: price };
    return MKC;
  }
  function marketIncome(cid) {
    var d = marketData(), m = d.copies[cid] || {}, g = 0;
    for (var r in m) if (m[r] > 1 && !luxBanned(r)) g += (m[r] - 1) * d.price[r];
    return Math.min(MK.cap, g);
  }

  /* ---------- free cities ----------
     A city left in disorder too long throws off its rulers and becomes a city-state, keeping its name. */
  var IND = R.INDEPENDENCE;
  function independenceTick() {
    S.cities.slice().forEach(function (c) {
      var cv = civ(c.civ); if (!isNation(cv) || c.b.palace) return;
      if (c.riot === IND.warn && cv.human) emit({ type: 'info', civ: cv.id, x: c.x, y: c.y, city: c.id, text: c.name + ' has been in disorder for ' + IND.warn + ' turns. If order is not restored within ' + (IND.riot - IND.warn) + ' more, it will declare itself a free city.' });
      if ((c.riot || 0) >= IND.riot) freeCity(c);
    });
  }
  function freeCity(c) {
    var used = {}; S.civs.forEach(function (o) { if (o.cs) used[o.cs.t] = 1; });
    var free = R.CITY_STATES.map(function (t, i) { return i; }).filter(function (i) { return !used[i] && !csNameTaken(i); });
    if (!free.length || S.civs.length >= 31) return null;
    var old = c.civ, ocv = civ(old), ti = free[Math.floor(Math.random() * free.length)], tpl = R.CITY_STATES[ti], id = S.civs.length;
    var cv = { id: id, ci: -1, cs: { type: tpl.type, lux: tpl.lux || null, t: ti }, name: c.name, land: c.name, leader: 'the Council of ' + c.name, color: tpl.color, style: tpl.style,
      human: false, gold: 30, beakers: 0, research: null, techs: {}, sci: 40, alive: true, explored: null, lux: 0,
      war: {}, met: {}, att: {}, ally: {}, gov: 'monarchy', nameIdx: 0, aggr: 0, lastNet: 0, lastSci: 0, inf: {}, csAlly: -1, tier: {}, start: [c.x, c.y], freeOf: old, born: S.turn };
    for (var t in ocv.techs) cv.techs[t] = ocv.techs[t];
    S.civs.push(cv);
    S.civs.forEach(function (o) { if (o.id !== id && (ocv.met[o.id] || o.id === old)) { cv.met[o.id] = 1; o.met[id] = 1; } });
    flipCity(c, id);
    c.b.palace = 1; c.riot = 0; c.loy = 100;
    if (!unitsAt(c.x, c.y).some(function (u) { return u.civ === id && isMil(u); })) { var d = addUnit(id, AI.bestUnit(c, 'def'), c.x, c.y); d.fort = 1; d.home = c.id; }
    cv.inf[old] = -40;
    grieve(id, old, 10, 'ruled us badly');
    emit({ type: 'independence', civ: old, other: id, x: c.x, y: c.y, city: c.id, text: 'After years of disorder, ' + c.name + ' has thrown off the rule of the ' + ocv.name + ' and declared itself a free city.' });
    fxChanged(); resChanged();
    return cv;
  }

  /* ---------- Great Generals as people ---------- */
  function ggTraitOf(g) { return g && g.trait ? R.GGT[g.trait] : null; }
  function nameGeneral(g, cv) {
    var keys = Object.keys(R.GGT), tr = keys[Math.floor(Math.random() * keys.length)], used = {};
    S.units.forEach(function (u) { if (u.type === 'ggeneral' && u.gname) used[u.gname] = 1; });
    var pool = R.GG_NAMES.filter(function (n) { return !used[n]; }); if (!pool.length) pool = R.GG_NAMES;
    g.gname = pool[Math.floor(Math.random() * pool.length)];
    g.trait = tr; g.nick = g.gname + ' ' + R.GGT[tr].name;
    g.born = S.turn; g.retire = S.turn + Math.round(R.GG_LIFE * paceMul() * (0.8 + Math.random() * 0.4));
    g.age0 = 30 + Math.floor(Math.random() * 12);
  }
  function generalAge(g) { return g.age0 ? g.age0 + Math.round((S.turn - g.born) * 40 / Math.max(1, R.GG_LIFE * paceMul())) : null; }
  function generalTick() {
    S.units.slice().forEach(function (g) {
      if (g.type !== 'ggeneral') return;
      if (!g.trait) { nameGeneral(g, civ(g.civ)); return; }
      if (g.retire && S.turn >= g.retire) {
        var cv = civ(g.civ);
        emit({ type: 'retire', civ: g.civ, x: g.x, y: g.y, quiet: !cv.human, text: (g.nick || g.gname) + ' has retired from the field at the age of ' + generalAge(g) + ', after ' + (g.wins || 0) + ' battle' + (g.wins === 1 ? '' : 's') + ' fought under ' + g.gname + '\u2019s command.' });
        cv.ggRet = (cv.ggRet || 0) + 1;
        removeUnit(g);
      }
    });
  }
  /* the general (if any) leading units around u */
  function generalNear(u) {
    if (u.type === 'ggeneral' || unitDom(u) !== 'land') return null;
    var gs = generals(), best = null;
    for (var i = 0; i < gs.length; i++) { var g = gs[i]; if (g.civ === u.civ && !g.on && dist(g.x, g.y, u.x, u.y) <= R.GG.auraR) { best = g; if (g.trait) break; } }
    return best;
  }
  function generalCredit(u) { var g = generalNear(u); if (g) g.wins = (g.wins || 0) + 1; }

  /* ---------- demilitarized borders ---------- */
  var DZ = R.DMZ;
  function dmzOf(a, b) { return (S.dmz || []).filter(function (z) { return z.a === a && z.b === b && z.until > S.turn; })[0] || null; }
  function addDmz(winner, loser) { S.dmz = (S.dmz || []).filter(function (z) { return !(z.a === winner && z.b === loser); }); S.dmz.push({ a: winner, b: loser, from: S.turn + DZ.grace, until: S.turn + DZ.turns }); }
  /* the loser's military units within range of the winner's cities */
  function dmzIntruders(z) {
    var cs = citiesOf(z.a), out = [];
    S.units.forEach(function (u) {
      if (u.civ !== z.b || !isMil(u) || u.on || isAir(u) || cityAt(u.x, u.y)) return;
      for (var i = 0; i < cs.length; i++) if (dist(cs[i].x, cs[i].y, u.x, u.y) <= DZ.range) { out.push(u); return; }
    });
    return out;
  }
  function dmzTick() {
    if (!S.dmz || !S.dmz.length) return;
    S.dmz = S.dmz.filter(function (z) {
      if (z.until <= S.turn || !civ(z.a).alive || !civ(z.b).alive) {
        if (z.until <= S.turn) emit({ type: 'info', civ: z.b, other: z.a, quiet: !civ(z.a).human && !civ(z.b).human, text: 'The demilitarized border between the ' + civ(z.a).name + ' and the ' + civ(z.b).name + ' has ended.' });
        return false;
      }
      if (S.turn < z.from || atWar(z.a, z.b)) return !atWar(z.a, z.b);
      var n = dmzIntruders(z).length;
      z.over = n >= DZ.units ? (z.over || 0) + 1 : 0;
      if (civ(z.b).human && n >= DZ.units && z.over === 1) emit({ type: 'info', civ: z.b, text: 'Your troops are inside the demilitarized zone around the cities of the ' + civ(z.a).name + '. Withdraw them this turn, or the treaty is broken.' });
      if (z.over >= 2) { breakDmz(z); return false; }
      return true;
    });
  }
  function breakDmz(z) {
    grieve(z.a, z.b, R.GRIEVANCE ? R.GRIEVANCE.justify || 30 : 30, 'broke the demilitarized border');
    remember(z.a, z.b, -12, 'broke the peace treaty we signed');
    adjAtt(z.a, z.b, -25);
    emit({ type: 'dmzbroken', civ: z.b, other: z.a, text: Nm(civ(z.b)) + ' broke the demilitarized border with the ' + civ(z.a).name + '. The ' + civ(z.a).name + ' now have every reason for war.' });
  }
