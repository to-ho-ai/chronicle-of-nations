  /* ---------- yields & cities ---------- */
  function tileYield(x, y, c, cid) {
    var t = tile(x, y), tt = T[t.t], f = tt.f, p = tt.p, tr = tt.t;
    var sp0 = spSeen(t, c ? c.civ : cid);
    if (sp0) { var s = R.SPECIALS[sp0]; f += s.f; p += s.p; tr += s.t; var bt = sp0 === t.sp && boatYield(t); if (bt) { f += bt.f || 0; p += bt.p || 0; tr += bt.t || 0; } }
    if (t.road && (t.t === 'grass' || t.t === 'plains' || t.t === 'desert')) tr += 1;
    if (t.river) tr += 1;
    if (t.farm) f += 1;
    if (t.resort) tr += 1 + (knows(civ(c ? c.civ : cid) || {}, 'flight') ? 1 : 0);
    if (t.flood && t.flood > S.turn) f += t.t === 'desert' ? 2 : 1;
    if (t.mine) p += t.t === 'hills' ? 2 : 1;
    if (t.ash) f += 1;
    if (t.blight > S.turn) f = Math.max(0, f - 2);                 // buried in volcanic ash
    var ty0 = c ? fx(c.civ) : null;
    if (ty0) { if (t.mine && ty0.mineP) p += ty0.mineP; if (t.river && t.road && ty0.riverRoadT) tr += ty0.riverRoadT; }
    if (c && c.x === x && c.y === y && (t.t === 'jungle' || t.t === 'swamp' || t.t === 'glacier')) f += 1;
    if (t.rail && p > 0) p += 1;
    if (c && civ(c.civ).golden > 0) { if (p > 0) p += 1; if (tr > 0) tr += 1; }
    if (c && c.x === x && c.y === y) { f += 1; p = Math.max(p, 1); tr += 1; }
    if (c) {
      if (tt.water) { f += bSum(c, 'oceanFood'); p += bSum(c, 'oceanProd'); tr += bSum(c, 'oceanTrade'); }
      var f0 = fx(c.civ);
      if (f0.tundra && t.t === 'tundra') { f += 1; p += 1; }
      if (f0.hillsFood && t.t === 'hills') f += 1;
      if (f0.desertTrade && t.t === 'desert') tr += 1;
      var gv = govOf(civ(c.civ));
      if (gv.trade && tr > 0) tr += gv.trade;
      if (gv.penalty) { if (f > 2) f--; if (p > 2) p--; if (tr > 2) tr--; }
    }
    if (c && t.t === 'mountains' && c.b.machupicchu) { f += 1; tr += 2; }
    if (t.nw) { var nw = R.NATURAL[t.nw]; f += nw.f || 0; p += nw.p || 0; tr += nw.t || 0; }
    if (S.nws && S.nws.length) { var na = nwAdjAt(idx(x, y)); if (na) { f += na.f; p += na.p; tr += na.t; } }
    if (t.pol) { f = Math.floor(f / 2); p = Math.floor(p / 2); tr = Math.floor(tr / 2); }
    return { f: f, p: p, t: tr };
  }
  function enemyOn(cid, x, y) {
    var l = unitIndex().at.get(idx(x, y));
    if (l) for (var i = 0; i < l.length; i++) if (l[i].civ !== cid) return true;
    return false;
  }
  /* military land units a nation has outside its own land (for war weariness); counted once per change of units */
  var ABR = { v: -1, t: -1, n: {} };
  function abroadOf(cid) {
    if (ABR.v !== UV || ABR.t !== S.turn || ABR.arr !== S.units) {
      ABR = { v: UV, t: S.turn, arr: S.units, n: {} };
      for (var a = 0; a < S.units.length; a++) { var au = S.units[a]; if (isMil(au) && !isShip(au) && !au.on && tileOwner(au.x, au.y) !== au.civ && !tile(au.x, au.y).fortress) ABR.n[au.civ] = (ABR.n[au.civ] || 0) + 1; }
    }
    return ABR.n[cid] || 0;
  }
  function assign(c) {
    var cand = [];
    for (var k = 0; k < RAD.length; k++) {
      var dx = RAD[k][0], dy = RAD[k][1];
      if (!dx && !dy) continue;
      var x = c.x + dx, y = c.y + dy;
      if (!inb(x, y)) continue;
      var t = tile(x, y);
      if (t.own !== c.id || t.dk || enemyOn(c.civ, x, y)) continue;
      cand.push(idx(x, y));
    }
    var food = tileYield(c.x, c.y, c).f - c.size * 2 + bSum(c, 'food');
    var used = {}, worked = [];
    c.ent = Math.max(0, Math.min(c.size, c.ent || 0));
    var ys = cand.map(function (i) { return tileYield(xOf(i), yOf(i), c); });     // each tile's yield, worked out once
    for (var n = 0; n < c.size - c.ent; n++) {
      var best = -1, bq = -1, bs = -1e9, fw = food < 1 ? 5 : food < 3 ? 2.6 : 1.4;
      for (var q = 0; q < cand.length; q++) {
        var i = cand[q]; if (used[i]) continue;
        var yy = ys[q];
        var s = yy.f * fw + yy.p * 1.6 + yy.t * 1.1;
        if (s > bs) { bs = s; best = i; bq = q; }
      }
      if (best < 0) break;
      used[best] = 1; worked.push(best);
      food += ys[bq].f;
    }
    c.worked = worked;
  }
  function cityYield(c) {
    var f = 0, p = 0, t = 0, cv = civ(c.civ);
    var y0 = tileYield(c.x, c.y, c); f += y0.f; p += y0.p; t += y0.t;
    for (var k = 0; k < c.worked.length; k++) {
      var i = c.worked[k], yy = tileYield(xOf(i), yOf(i), c);
      f += yy.f; p += yy.p; t += yy.t;
    }
    var specialists = c.size - c.worked.length;      // entertainers: 2 luxuries each
    var f0 = fx(c.civ);
    t += routeTrade(c);
    f += bSum(c, 'food');
    if (hasB(c, 'botanic')) f += botanicKinds(c);                                                     // a Botanic Garden: food and science per kind of resource worked
    var farmP = bSum(c, 'farmP'); if (farmP) for (var fk = 0; fk < c.worked.length; fk++) if (S.tiles[c.worked[fk]].farm) p += farmP;   // windmills
    if (tile(c.x, c.y).river) p += bSum(c, 'riverP');                                                                                    // watermills
    if (!cv.cs && !cv.barb) { var cb = csBonus(c.civ); f += c.b.palace ? cb.food : cb.foodAll; }   // maritime city-states
    f += f0.cityF || 0; p += f0.cityP || 0; t += f0.cityT || 0;
    if (f0.capFood && c.b.palace) f += f0.capFood;
    if (S.corps) t += corpTrade(c);
    var fc = c.focus; if (fc === 'trade') t += 1; else if (fc === 'growth') f += 2;
    if (f0.riverCityP && tile(c.x, c.y).river) p += f0.riverCityP;
    if ((f0.coastF || f0.coastP || f0.coastT) && coastal(c)) { f += f0.coastF || 0; p += f0.coastP || 0; t += f0.coastT || 0; }
    if (c.silt > S.turn) f += 2;                    // floodwaters left rich soil
    if (relB(c, 'feed')) f += 2;
    if (relB(c, 'almshouses')) f += 1;
    if (relB(c, 'guruship')) p += 2;
    if (c.drought > S.turn && !f0.weatherProof) f -= 2;
    if (S.harvest) f += harvestFood(c);
    var gf = gvrFx(c), dy = c.d ? districtYield(c) : null;
    if (gf) { f += gf.food || 0; p += gf.prod || 0; if (gf.routeT) t += gf.routeT * (c.routes || []).length; }
    if (dy) p += dy.prod;
    f += twistFood(c);
    f = Math.floor(f * (1 + bSum(c, 'foodPct') + (gf ? gf.foodPct || 0 : 0)));
    if (c.besieged) f -= SG.food;                                                   // under siege
    if (cv.ration) f -= RA.food;                                                    // rationing
    if (hasWonder(c.civ, 'eiffel')) t += 2;
    if (c.path === 'port') t += CPATH.kinds.port.trade;
    var pm = 1 + bSum(c, 'pm') + (f0.prodMul || 0) + (hasWonder(c.civ, 'hoover') ? 0.25 : 0) + (tile(c.x, c.y).river && hasWonder(c.civ, 'threegorges') ? 0.25 : 0);
    if (S.nws && S.nws.length) pm += nwCityPow(c, 'prodPct');
    if (B[c.build] && B[c.build].wonder) pm += (f0.wonderProd || 0) + (S.nws && S.nws.length ? nwCityPow(c, 'wonderPct') : 0);
    if (U[c.build] && U[c.build].a > 0) pm += (f0.milProd || 0) + (gf ? gf.milPct || 0 : 0) + (fc === 'war' ? 0.2 : 0);
    if (B[c.build] && fc === 'industry') pm += 0.15;
    if (B[c.build] && B[c.build].space) pm += f0.spaceProd || 0;
    if (c.path === 'port' && U[c.build] && U[c.build].kind === 'ship') pm += CPATH.kinds.port.ships;
    if (c.path === 'fortress' && U[c.build] && U[c.build].a > 0) pm += CPATH.kinds.fortress.mil;
    if (gf) { pm += gf.prodPct || 0; if (B[c.build] && B[c.build].wonder) pm += gf.wonderPct || 0; }
    if (cv.ration) pm += RA.prod;
    var oc = occCut(c); if (oc) pm -= oc;                                             // an occupied city yields less
    var prod = Math.floor(p * pm);
    var gv = govOf(cv), sciPct = Math.min(cv.sci, gv.rate), luxPct = Math.min(cv.lux || 0, gv.rate, 100 - sciPct);
    if (cv.gov === 'anarchy') { sciPct = 0; luxPct = 100; }
    var sci = Math.round(t * sciPct / 100), lux = Math.round(t * luxPct / 100), gold = Math.max(0, t - sci - lux);
    if (dy) { sci += dy.sci; gold += dy.gold; }
    lux += specialists * 2;
    var sm = 1 + bSum(c, 'sm') + (f0.sciMul || 0) + (f0.calendar && longCount() ? 0.5 : 0) + (fc === 'learning' ? 0.15 : 0) + (hasWonder(c.civ, 'internet') ? 0.25 : 0) + (S.nws && S.nws.length ? nwCityPow(c, 'sciPct') : 0);
    if (gf) sm += gf.sciPct || 0;
    var gm = 1 + bSum(c, 'gm') + (f0.goldMul || 0) + (f0.capitalGold && c.b.palace ? f0.capitalGold : 0) + (fc === 'trade' ? 0.15 : 0) + (gf ? gf.goldPct || 0 : 0);
    var lm = 1 + bSum(c, 'lm') + (f0.luxMul || 0) - (cv.ration ? RA.lux : 0);
    if (oc) { sm -= oc; gm -= oc; }
    if (c.puppet) sm -= OC.puppetCut;
    sci = Math.floor(sci * sm); gold = Math.floor(gold * gm); lux = Math.floor(lux * lm);
    if (hasB(c, 'botanic')) sci += botanicKinds(c);
    if (c.twin != null && cityById(c.twin)) gold += TWN.trade;                     // a sister city abroad
    if (relB(c, 'zakat')) gold += 2;
    if (relB(c, 'almshouses')) gold += 1;
    if (gf && gf.goldPop) gold += Math.floor(c.size * gf.goldPop);
    if (S.nws && S.nws.length) gold += nwCityPow(c, 'gold');
    if (relB(c, 'monastic')) sci += 2;
    if (relB(c, 'scriptoria')) sci += 1;
    if (f0.capSci && c.b.palace) sci += f0.capSci;
    if (!cv.human && !cv.barb) { var dd = D(); if (dd.prod !== 1) prod = Math.max(1, Math.round(prod * dd.prod)); if (dd.sci !== 1) sci = Math.round(sci * dd.sci); if (dd.gold !== 1 && gold > 0) gold = Math.round(gold * dd.gold); }
    var upkeep = 0, smith = hasWonder(c.civ, 'smith');
    bList(c).forEach(function (b) { var u0 = B[b].up || 0; if (!(smith && u0 === 1)) upkeep += u0; });
    upkeep += f0.cityUpkeep || 0;                                                     // the Welfare State
    return { f: f, p: prod, rawP: p, t: t, sci: sci, gold: gold, lux: lux, upkeep: upkeep, surplus: f - c.size * 2, specialists: specialists };
  }
  /* happy / content / unhappy citizens; disorder when unhappy outnumber happy */
  function happiness(c, y) {
    y = y || cityYield(c);
    var cv = civ(c.civ), H = R.HAPPY;
    var base = (cv.human ? D().you : D().content) + (fx(c.civ).content || 0) - (c.b.palace ? 0 : fx(c.civ).darkContent || 0) + parkContent(c);
    var gv = govOf(cv), cs = citiesOf(c.civ);
    var pen = gv.noSprawl ? 0 : Math.floor(Math.max(0, cs.filter(function (k) { return !k.puppet; }).length - H.empireFree - (fx(c.civ).empireFree || 0)) / H.empireStep);
    var cbase = Math.max(0, base - pen), workers = c.worked.length, ent = c.size - workers;
    var content = Math.min(workers, cbase), unhappy = workers - content, happy = 0, weary = 0;
    if (gv.weary) {
      var abroad = abroadOf(c.civ);
      var total = abroad * gv.weary;
      if (hasWonder(c.civ, 'suffrage')) total = Math.floor(total / 2);
      if (fx(c.civ).wearyHalf) total = Math.floor(total / 2);
      if (total) {
        var order = cs.slice().sort(function (p, q) { return q.size - p.size || p.id - q.id; }), rank = order.indexOf(c);
        weary = Math.floor(total / cs.length) + (rank < total % cs.length ? 1 : 0);
        var wm = Math.min(weary, content); content -= wm; unhappy += wm; weary = wm;
      }
    }
    var lx = Math.floor(y.lux / 2), fromLux = 0;
    if (c.build === 'festival' && canBuild(c, 'festival')) for (var fz = 0; fz < PJ.festival.content && unhappy > 0; fz++) { unhappy--; content++; }
    while (lx > 0 && (content > 0 || unhappy > 0)) { if (content > 0) { content--; happy++; } else { unhappy--; content++; } lx--; fromLux++; }
    var calm = bSum(c, 'calm');
    if (!c.b.cathedral && hasWonder(c.civ, 'michelangelo')) calm += B.cathedral.calm;
    if (hasB(c, 'temple') && hasWonder(c.civ, 'artemis')) calm += 2;
    if (hasB(c, 'police') && (cv.gov === 'communism' || cv.gov === 'fascism')) calm += 1;
    if (hasB(c, 'temple') && fx(c.civ).templeContent) calm += fx(c.civ).templeContent;
    if (hasWonder(c.civ, 'gardens')) calm += 1;
    if (hasWonder(c.civ, 'bach')) calm += 2;
    if (hasWonder(c.civ, 'cancer')) calm += 1;
    var lx = luxContent(nLux(c.civ)); calm += lx;
    if (c.fest > S.turn) calm += 2;            // festival
    if (c.triumph > S.turn) calm += TR.calm;   // a victory parade
    if (relB(c, 'ascetic')) calm += 1;
    calm += gvrF(c, 'content');
    if (S.nws && S.nws.length) calm += nwCityPow(c, 'content') + nwNear(c, 'content');
    if (cv.omen > S.turn) calm += 1;           // a good omen
    if (c.focus === 'faith') calm += 1;
    var bc = Math.min(unhappy, calm); unhappy -= bc; content += bc;
    if (c.strain > S.turn && content > 0) { content--; unhappy++; }   // newcomers settling in
    if (c.occ && content > 0) { content--; unhappy++; }                // under occupation
    for (var sgu = siegeUnrest(c) + rationUnrest(c); sgu > 0 && content > 0; sgu--) { content--; unhappy++; }   // a siege, or rationing
    if (c.b.shakespeare) { content += unhappy; bc += unhappy; unhappy = 0; }
    var troops = 0;
    var here = unitIndex().at.get(idx(c.x, c.y));
    if (here) for (var i = 0; i < here.length; i++) { var u = here[i]; if (u.civ === c.civ && !u.on && isMil(u) && !isShip(u)) troops++; }
    var ml = Math.min(unhappy, troops, gv.martial ? gv.martial + (fx(c.civ).martial || 0) : 0); unhappy -= ml; content += ml;
    return { happy: happy, content: content, unhappy: unhappy, ent: ent, base: cbase, pen: pen, weary: weary, lux: y.lux, fromLux: fromLux, calm: bc, martial: ml, disorder: unhappy > happy, luxRes: nLux(c.civ) };
  }
  /* use the fewest entertainers that keep the city in order */
  /* the fewest entertainers that keep the city out of disorder (more entertainers never make it worse,
     so a binary search finds the same answer as counting up one at a time) */
  function fixOrder(c) {
    c.ent = 0; assign(c);
    if (!happiness(c).disorder) return;
    var lo = 1, hi = Math.min(c.size, 20);
    c.ent = hi; assign(c); if (happiness(c).disorder) return;      // even the most cannot help
    while (lo < hi) { var mid = (lo + hi) >> 1; c.ent = mid; assign(c); if (happiness(c).disorder) lo = mid + 1; else hi = mid; }
    c.ent = lo; assign(c);
  }
  function botanicKinds(c) { var k = {}; (c.worked || []).forEach(function (i) { var sp = S.tiles[i].sp; if (sp) k[sp] = 1; }); return Object.keys(k).length; }
  function routeValue(a, b) {
    var v = Math.max(1, Math.round((dist(a.x, a.y, b.x, b.y) + 8) * (a.size + b.size) / 48));
    if (a.civ !== b.civ) v = Math.round(v * 1.5);
    if (tile(a.x, a.y).c !== tile(b.x, b.y).c) v = Math.round(v * 1.3);
    return v;
  }
  function routeTrade(c) {
    if (c.besieged) return 0;                                                       // a besieged city trades with no one
    var t = 0, tar = 0, mine = fx(c.civ).tariff;
    (c.routes || []).forEach(function (id) {
      var o = cmap[id]; if (!o || embargoed(c.civ, o.civ) || plundered(c, o)) return;
      t += routeValue(c, o);
      if (o.civ !== c.civ) { if (mine) tar += 2; if (fx(o.civ).tariff) tar -= 1; }                 // tariffs: ours on them, theirs on us
    });
    var live = (c.routes || []).filter(function (id) { return cmap[id]; }).length;
    return Math.max(0, Math.round(t * (1 + (fx(c.civ).tradeMul || 0))) + ((fx(c.civ).routeBonus || 0) + bSum(c, 'routeT')) * live + tar);
  }
  function canRoute(u, c) {
    if (U[u.type].kind !== 'caravan') return 'Only Caravans can set up trade routes.';
    var home = cmap[u.home];
    if (!home || home.civ !== u.civ) return 'This caravan has lost its home city.';
    if (!c || c === home) return 'Take the caravan to another city.';
    if (c.civ !== u.civ && atWar(u.civ, c.civ)) return 'You cannot trade with an enemy.';
    if (dist(home.x, home.y, c.x, c.y) < R.TRADE.minDist) return 'Too close to ' + home.name + ' (needs ' + R.TRADE.minDist + ' tiles).';
    if ((home.routes || []).indexOf(c.id) >= 0) return 'These cities already trade.';
    if ((home.routes || []).length >= R.TRADE.maxRoutes) return home.name + ' already has ' + R.TRADE.maxRoutes + ' trade routes.';
    if ((c.routes || []).length >= R.TRADE.maxRoutes) return c.name + ' already has ' + R.TRADE.maxRoutes + ' trade routes.';
    return null;
  }
  function establishRoute(u, c) {
    var why = canRoute(u, c); if (why) return { err: why };
    var home = cmap[u.home], v = routeValue(home, c), bonus = v * 8, cv = civ(u.civ);
    home.routes = (home.routes || []).concat([c.id]); c.routes = (c.routes || []).concat([home.id]);
    S.rp = S.rp || {}; delete S.rp[rkey(home.id, c.id)]; routeOf(home, c);
    if (turnCache.S === S) { delete turnCache.routes; delete turnCache.rtiles; }
    cv.gold += bonus; cv.beakers += bonus;
    removeUnit(u);
    emit({ type: 'route', civ: u.civ, other: c.civ !== u.civ ? c.civ : undefined, text: 'Trade route opened between ' + home.name + ' and ' + c.name + ': +' + v + ' trade a turn, and ' + bonus + ' gold and science now.', x: c.x, y: c.y, city: home.id });
    if (isCS(c.civ)) { var cs0 = civ(c.civ); addInf(cs0, u.civ, CSR.route); if (cs0.q && cs0.q.k === 'route') questDone(cs0, u.civ); }
    return { ok: true, value: v, bonus: bonus };
  }
  function helpWonder(u, c) {
    if (U[u.type].kind !== 'caravan') return { err: 'Only Caravans can help build wonders.' };
    if (!c || c.civ !== u.civ || !B[c.build] || !B[c.build].wonder) return { err: 'This city is not building a wonder.' };
    var add = U[u.type].cost; c.shields += add; removeUnit(u);
    emit({ type: 'info', civ: c.civ, text: 'A caravan added ' + add + ' shields to the ' + B[c.build].name + ' in ' + c.name + '.', x: c.x, y: c.y, city: c.id });
    return { ok: true };
  }
  /* game pace: Quick, Epic and Marathon games stretch costs and growth with their length (research already scales) */
  function paceMul() { return maxTurns() / R.MAX_TURNS; }
  function growCost(size, cid) { var g = (12 + size * 7) * paceMul(); return cid == null ? Math.round(g) : Math.round(g * dAI(civ(cid), 'grow')); }
  function sizeCap(c) { return Math.max(8, bMax(c, 'cap')); }
  function claim(c) {
    RAD.forEach(function (d) {
      var x = c.x + d[0], y = c.y + d[1];
      if (inb(x, y) && tile(x, y).own < 0) tile(x, y).own = c.id;
    });
    tile(c.x, c.y).own = c.id;
  }
  function nextCityName(cv) {
    var list = R.CIVS[cv.ci].cities;
    var used = {}; S.cities.forEach(function (c) { used[c.name] = 1; });
    for (var i = 0; i < list.length; i++) if (!used[list[i]]) return list[i];
    var n = 2; while (used['New ' + list[n % list.length]]) n++;
    return 'New ' + list[n % list.length];
  }
  function canFound(u) {
    if (U[u.type].kind !== 'settler') return 'Only Settlers can found cities.';
    var t = tile(u.x, u.y);
    if (T[t.t].water) return 'Cannot build on water.';
    if (t.pole) return 'Nothing can be built on the polar ice.';
    if (t.camp) return 'Clear the barbarian camp first.';
    if (t.nw) return 'No city can be built on ' + R.NATURAL[t.nw].name + '.';
    if (t.park) return 'No city can be built in a national park.';
    for (var i = 0; i < S.cities.length; i++) if (dist(S.cities[i].x, S.cities[i].y, u.x, u.y) < 3) return 'Too close to another city.';
    if (t.own >= 0 && tileOwner(u.x, u.y) !== u.civ) return 'This land belongs to another nation.';
    return null;
  }
  function foundCity(u) {
    var why = canFound(u); if (why) return { err: why };
    var cv = civ(u.civ);
    var c = { id: S.nid++, civ: u.civ, name: nextCityName(cv), x: u.x, y: u.y, size: 1, food: 0, shields: 0,
              build: null, b: {}, worked: [], founded: S.turn };
    var cap0 = citiesOf(u.civ).filter(function (k) { return k.b.palace; })[0];
    if (!citiesOf(u.civ).length) c.b.palace = 1;
    else if (fx(u.civ).overseasSize && cap0 && tile(cap0.x, cap0.y).c !== tile(u.x, u.y).c) c.size = fx(u.civ).overseasSize;
    S.cities.push(c); reindex(); claim(c); if (isNation(cv)) nameRegions(c);
    if (isNation(cv)) S.civs.forEach(function (o) { if (o.id !== u.civ && isNation(o) && o.alive && citiesOf(o.id).some(function (k) { return dist(k.x, k.y, c.x, c.y) <= 5; })) grieve(o.id, u.civ, R.GRIEVANCE.nearCity, 'settled ' + c.name + ' next to their cities', true); });
    removeUnit(u); assign(c);
    c.build = AI.chooseBuild(c);
    emit({ type: 'city', civ: u.civ, text: cv.name + ' founded ' + c.name + '.', x: c.x, y: c.y });
    return { city: c };
  }
  function ensurePalace(cid) {
    var cs = citiesOf(cid);
    if (!cs.length || cs.some(function (c) { return c.b.palace; })) return;
    cs.sort(function (a, b) { return b.size - a.size; });
    cs[0].b.palace = 1;
  }
  function destroyCity(c) {
    addDig(c.x, c.y, 'ruins', c.civ);
    clearDistricts(c);
    if (S.works) S.works = S.works.filter(function (w) { return w.c !== c.id; });
    S.cities.forEach(function (k) { if (k.routes) k.routes = k.routes.filter(function (id) { return id !== c.id; }); });
    S.tiles.forEach(function (t) { if (t.own === c.id) t.own = -1; });
    S.cities.splice(S.cities.indexOf(c), 1);
    for (var w in S.wonders) if (S.wonders[w] === c.id) { S.wonders[w] = -1; fxChanged(); }
    reindex();
  }
  function captureCity(c, newCiv) {
    var old = c.civ, ov = civ(old), nv = civ(newCiv), out = null;
    ov.lostC = (ov.lostC || 0) + 1; addWeary(old, newCiv, WP.city); nv.tookC = (nv.tookC || 0) + 1;     // for the Hall of Fame
    var wasCap = !!c.b.palace, wasHoly = !!(S.rels || []).some(function (r) { return r.holy === c.id && r.founder === old; });
    var pop = 0; citiesOf(old).forEach(function (k) { pop += k.size; });
    var loot = Math.floor(ov.gold * c.size / Math.max(1, pop));
    ov.gold -= loot; nv.gold += loot;
    if (fx(newCiv).plunderCities) nv.gold += loot + c.size * 10;
    if (c.b.palace && ov.ship && ov.ship.launched && !ov.ship.lost) { ov.ship.lost = 1; emit({ type: 'space', civ: old, other: newCiv, text: 'With ' + c.name + ' fallen, the ' + ov.name + ' spaceship has been lost.' }); }
    c.size -= 1;
    c.loy = R.LOYALTY.captured; c.lw = 0;
    if (isNation(ov) && isNation(nv)) {
      var gk = c.size <= 0 ? 'raze' : c.b.palace ? 'captureCapital' : 'capture', gp = R.GRIEVANCE[gk];
      if ((ov.wd || {})[newCiv] === old) gp = Math.round(gp / 2);      // they started it
      grieve(old, newCiv, gp, (c.size <= 0 ? 'destroyed ' : 'captured ') + c.name);
    }
    if (c.size <= 0) {
      emit({ type: 'razed', civ: newCiv, other: old, text: c.name + ' was destroyed by the ' + nv.name + '.', x: c.x, y: c.y }); reignAdd(newCiv, 'r');
      destroyCity(c);
    } else {
      c.civ = newCiv; delete c.b.palace; delete c.b.barracks; c.takenFrom = old; c.takenT = S.turn;
      partisans(c, old, newCiv);
      for (var ub in c.b) if (B[ub] && B[ub].civ && Math.random() < 0.5) delete c.b[ub];
      if (c.b.walls && Math.random() < 0.5) delete c.b.walls;
      c.stolen = {};
      if (ov.cs) c.csOf = old;     // remembered, so the city can be set free one day
      c.taken = S.turn;
      tallyWin(newCiv, old, true); occupy(c, newCiv); reignAdd(newCiv, 'c');
      if (wasCap && isNation(ov) && isNation(nv)) triumph(newCiv, 'the fall of ' + c.name);
      if (!nv.human && isNation(nv)) { var hc = citiesOf(newCiv).filter(function (k) { return k.b.palace; })[0]; if (hc && dist(hc.x, hc.y, c.x, c.y) > 12) { c.puppet = 1; delete c.occ; } }
      c.queue = []; c.rally = null;
      c.shields = 0; c.food = 0; reindex(); assign(c); c.build = AI.chooseBuild(c);
      emit({ type: 'captured', civ: newCiv, other: old, capital: wasCap ? 1 : 0, city: c.id, text: Nm(nv) + ' captured ' + c.name + (loot ? ' and seized ' + loot + ' gold' : '') + '.', x: c.x, y: c.y });
      emergencyCapture(c, newCiv, old, wasCap, wasHoly);
      twistCaptured(c, newCiv, old, wasCap);
    }
    // conquering a city-state outrages all the others
    if (ov.cs && isNation(nv)) {
      S.civs.forEach(function (o) {
        if (!o.cs || !o.alive || o.id === old) return;
        if (o.q && o.q.k === 'feud' && o.q.cs === old && nv.met[o.id] && !atWar(o.id, newCiv)) { questDone(o, newCiv); return; }
        addInf(o, newCiv, CSR.capture);
      });
      emit({ type: 'csangry', civ: newCiv, other: old, text: 'Every city-state is outraged that ' + nm(nv) + ' conquered ' + ov.name + '.', you: 'Every city-state is outraged at your conquest of ' + ov.name + ' (' + CSR.capture + ' influence with each).', x: c.x, y: c.y });
    }
    ensurePalace(old); checkElim(old);
    // a city-state's old home taken back from its conqueror can be set free
    if (cmap[c.id] && c.csOf != null && !ov.cs && isNation(nv) && civ(c.csOf) && !civ(c.csOf).alive) {
      out = { liberate: c.csOf };
      if (!nv.human && (nv.aggr < 0.45 || inf(civ(c.csOf), newCiv) > 0)) { liberate(newCiv, c); out = null; }
    }
    return out;
  }

  /* ---------- building ---------- */
  var PJ = R.PROJECTS;
  function isProject(id) { return !!(id && PJ[id]); }
  function itemCost(id, cid, city) {
    if (PJ[id]) return 0;
    var it = U[id] || B[id], c = it.cost;
    if (city && U[id] && (U[id].kind === 'settler' || U[id].kind === 'worker')) c *= 1 - gvrF(city, 'civCost');
    if (B[id] && B[id].district) c += DR.eraCost * eraOf(civ(cid));
    c *= paceMul();
    if (cid == null || !S.civs[cid]) return Math.round(c);
    var f = fx(cid);
    if (U[id]) {
      if (U[id].a > 0 && f.unitCost) c *= f.unitCost;
      if (U[id].kind === 'caravan' && f.caravanCost) c *= f.caravanCost;
      if (U[id].kind === 'settler' && f.settlerCost) c *= f.settlerCost;
      if (U[id].kind === 'worker' && f.workerCost) c *= f.workerCost;
    } else if ((id === 'walls' || B[id].replaces === 'walls') && f.cheapWalls) c /= 2;
    else if ((id === 'harbour' || B[id].replaces === 'harbour') && f.cheapHarbour) c /= 2;
    else if ((id === 'forge' || B[id].replaces === 'forge') && f.cheapForge) c /= 2;
    if (B[id] && !B[id].wonder && !B[id].space && f.bldCost) c *= f.bldCost;
    if (B[id] && B[id].movePalace) c += 25 * citiesOf(cid).length;          // a bigger realm, a bigger move              // Communism: cheaper buildings
    if (B[id] && B[id].wonder && !S.civs[cid].human && D().wonderCost) c *= D().wonderCost;     // easier levels: wonders cost rivals more
    if (B[id] && B[id].wonder && R.WONDER_SCALE) c *= 1 + R.WONDER_SCALE * Math.max(0, wonderCount(cid) - R.WONDER_FREE);   // each wonder held beyond a few makes the next dearer
    return Math.round(c);
  }
  function itemName(id) { return PJ[id] ? PJ[id].name : (U[id] || B[id]).name; }
  function canBuild(c, id) {
    var cv = civ(c.civ);
    if (PJ[id]) return !PJ[id].tech || knows(cv, PJ[id].tech);
    if (U[id]) {
      var u = U[id];
      if (!knows(cv, u.tech)) return false;                       // the cheap test first
      if (u.civ ? !uniqMine(c.civ, id) : ownU(c.civ, id) !== id) return false;
      if (u.up) { var nu = U[ownU(c.civ, u.up)]; if (knows(cv, nu.tech) && resFree(c.civ, nu.res)) return false; }
      if (u.res && !resFree(c.civ, u.res)) return false;
      if (u.kind === 'ship' && !coastal(c)) return false;
      if (u.reqWonder && S.wonders[u.reqWonder] == null) return false;
      return true;
    }
    var b = B[id]; if (!b) return false;
    if ((b.scenProj || b.scen) && !twistCanBuild(c, id)) return false;         // a strange world's own projects
    if (b.movePalace && (c.b.palace || citiesOf(c.civ).length < 2 || citiesOf(c.civ).some(function (k) { return k !== c && k.build === id; }))) return false;
    if (b.capsule && c.capsule) return false;
    if (b.needMoon && !citiesOf(c.civ).some(function (k) { return k.b.moonland; })) return false;
    if (!knows(cv, b.tech)) return false;
    if (c.b[id]) return false;
    if (b.civ ? !uniqMine(c.civ, id) : ownB(c.civ, id) !== id) return false;
    if (b.res && !haveRes(c.civ, b.res)) return false;
    if (b.space) {
      var sp = cv.ship || {}, lim = { s: 16, c: 8, m: 6 };
      return S.wonders.apollo != null && !sp.launched && (sp[b.space] || 0) < lim[b.space] && !(S.vic && S.vic.space === false);
    }
    if (hasB(c, id)) return false;
    if (b.district && (districtCount(c) >= districtSlots(c) || !districtSites(c, b.district).length)) return false;
    if (b.req && !hasB(c, b.req)) return false;
    if (b.coastal && !coastal(c)) return false;
    if (b.river && !tile(c.x, c.y).river) return false;
    if (b.mountain && mountainBeside(c) < 0) return false;
    if (b.wonder && S.wonders[id] != null) return false;
    if (b.orbit && S.wonders.apollo == null) return false;      // the space age begins with the Apollo Program
    if (b.national) {      // one per nation: not already built or under way elsewhere, a building it needs here, enough cities
      var mine = citiesOf(c.civ);
      if (mine.some(function (k) { return k.b[id] || (k !== c && k.build === id); })) return false;
      if (b.natNeed && !hasB(c, b.natNeed)) return false;
      if (b.natCities && mine.length < b.natCities) return false;
    }
    return true;
  }
  function buildOptions(c) {
    return Object.keys(U).concat(Object.keys(B), Object.keys(PJ)).filter(function (id) { return canBuild(c, id); });
  }
  function setBuild(c, id) { if (canBuild(c, id)) c.build = id; }
  function buyCost(c) {
    if (!c.build || PJ[c.build]) return 0;
    var rem = Math.max(0, itemCost(c.build, c.civ, c) - c.shields);
    var g = 2 * rem + rem * rem / 20;
    if (B[c.build] && (B[c.build].wonder || B[c.build].space)) g *= 2;
    if (c.shields === 0) g *= 2;
    g *= 1 - Math.min(0.5, (fx(c.civ).buyDisc || 0) + (U[c.build] ? fx(c.civ).buyUnitDisc || 0 : 0) + gvrF(c, 'buyDisc'));
    return Math.ceil(g);
  }
  function buy(c) {
    var cost = buyCost(c), cv = civ(c.civ);
    if (!cost || cv.gold < cost) return false;
    cv.gold -= cost; c.shields = itemCost(c.build, c.civ, c); c.bought = 1; return true;
  }
  function runProject(c, y, cv) {
    var pj = PJ[c.build], n = y.p > 0 ? Math.max(1, Math.floor(y.p * pj.rate)) : 0;
    if (c.build === 'wealth') cv.gold += n;
    else if (c.build === 'research') y.sci += n;
    else if (c.build === 'festival') { c.cul = (c.cul || 0) + n; cv.culture = (cv.culture || 0) + n; c.bp = (c.bp || 0) + n; }
    else if (c.build === 'drills') {
      var left = n;
      S.units.forEach(function (u) { if (u.civ === c.civ && u.x === c.x && u.y === c.y && isMil(u) && unitDom(u) && (u.xp || 0) < pj.cap) u.xp = Math.min(pj.cap, (u.xp || 0) + left); });
    }
  }
  function cityProduce(c, y) {
    var cv = civ(c.civ);
    if (!c.build || !canBuild(c, c.build)) {
      if (c.build && B[c.build] && B[c.build].wonder && S.wonders[c.build] != null)
        emit({ type: 'info', civ: c.civ, text: c.name + ' can no longer build ' + itemName(c.build) + ': another nation finished it first.', x: c.x, y: c.y, city: c.id });
      c.build = AI.chooseBuild(c);
    }
    if (PJ[c.build]) { runProject(c, y, cv); return; }
    c.shields += y.p;
    var cost = itemCost(c.build, c.civ, c);
    if (c.shields < cost) return;
    if (U[c.build]) {
      var ut = U[c.build];
      if (ut.kind === 'settler' && c.size < 2) { c.shields = cost; return; }
      c.shields -= cost;
      var u = addUnit(c.civ, c.build, c.x, c.y);
      u.home = c.id;
      if (ut.kind === 'missile' && nukeBanned()) { u.breach = 1; if (civ(c.civ).human) emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'A missile was built in ' + c.name + ' in breach of the Non-Proliferation treaty. If foreign spies find out, the world will condemn you.' }); }
      if (ut.a > 0) {
        var cat = ut.kind === 'ship' ? 'sea' : ut.kind === 'air' ? 'air' : 'land';
        if (bList(c).some(function (k) { return B[k].vet === cat || B[k].vet === 'all'; })) u.vet = 1;
        if (cat === 'land' && hasWonder(c.civ, 'suntzu')) u.vet = 1;
        if (cat === 'sea' && hasWonder(c.civ, 'lighthouse') && eraOf(cv) < 4) u.vet = 1;
        var fv = fx(c.civ); if ((cat === 'land' && fv.landVet) || (cat === 'sea' && fv.shipVet)) u.vet = 1;
        if (cat === 'land' && relB(c, 'holywar')) u.vet = 1;
        if (gvrF(c, 'startXp') && isMil(u)) u.xp = Math.max(u.xp || 0, R.PROMO_XP[0]);
        if (hasDistrict(c, 'encampment') && isMil(u)) u.xp = (u.xp || 0) + DST.encampment.xp;
        if (c.focus === 'war' && isMil(u)) u.xp = (u.xp || 0) + 3;
        if (cat === 'land' && S.nws && S.nws.length && nwOfCity(c).some(function (N) { return (N.pow || {}).vet; })) u.vet = 1;
      }
      if (cv.human && c.rally && (c.rally[0] !== c.x || c.rally[1] !== c.y) && ut.kind !== 'ship' && ut.kind !== 'air') { u.path = findPath(u, c.rally[0], c.rally[1]); }
      if (ut.kind === 'settler') { c.size--; assign(c); }
      emit({ type: 'built', civ: c.civ, text: c.name + ' completed ' + ut.name + '.', x: c.x, y: c.y, city: c.id, unit: u.id, quiet: true });
      if (!cv.human || c.puppet) c.build = AI.chooseBuild(c);
      else {
        if (c.repeat) { c.queue = c.queue || []; c.queue.push(c.build); }
        if (!nextInQueue(c, false)) { c.pick = 1; c.lastBuilt = ut.name; }
      }   // the player chooses what comes next
    } else {
      var b = B[c.build];
      c.shields -= cost;
      if (b.space) {
        cv.ship = cv.ship || { s: 0, c: 0, m: 0 }; cv.ship[b.space]++; c.spaceN = (c.spaceN || 0) + 1;
        emit({ type: 'space', civ: c.civ, text: c.name + ' finished a ' + b.name + ' for the ' + cv.name + ' spaceship (' + cv.ship.s + ' structurals, ' + cv.ship.c + ' components, ' + cv.ship.m + ' modules).', x: c.x, y: c.y, city: c.id, quiet: !cv.human });
      } else if (b.scenProj) { scenProjBuilt(c, c.build); }
      else if (b.movePalace) movePalace(c);
      else if (b.capsule) buryCapsule(c);
      else { c.b[c.build] = 1; if (b.national && b.fx) fxChanged(); if (b.orbit) orbitBuilt(c, c.build); if (c.build === 'obelisk') c.obeliskT = S.turn; if (b.needMoon) moonBaseBuilt(c); }
      if (b.district) {
        var dp = c.dplan && districtSiteOK(c, b.district, c.dplan[0], c.dplan[1]) ? c.dplan : bestDistrictSite(c, b.district);
        if (dp) placeDistrict(c, b.district, dp[0], dp[1]); else delete c.b[c.build];
      }
      if (b.wonder) {
        S.wonders[c.build] = c.id; (S.wonderBy = S.wonderBy || {})[c.build] = c.civ; fxChanged(); reignAdd(c.civ, 'w');
        S.wonderT = S.wonderT || {}; S.wonderT[c.build] = { t: S.turn, civ: c.civ, city: c.name };
        emit({ type: 'wonder', civ: c.civ, w: c.build, text: 'The ' + cv.name + ' completed the ' + b.name + ' in ' + c.name + '.', x: c.x, y: c.y, city: c.id });
        wonderLostElsewhere(c, c.build);
        wonderBuilt(c, c.build);
      } else if (!b.space) emit({ type: 'built', civ: c.civ, text: c.name + ' completed ' + b.name + '.', x: c.x, y: c.y, city: c.id });
      if (c.puppet) c.build = AI.chooseBuild(c);
      else if (!cv.human || !nextInQueue(c, true)) { c.build = AI.chooseBuild(c); if (cv.human) { c.pick = 1; c.lastBuilt = b.name; } }
      if (cv.human) emit({ type: 'info', civ: c.civ, text: c.name + ' is now building ' + itemName(c.build) + '.', x: c.x, y: c.y, city: c.id, quiet: true });
    }
    c.shields = Math.min(c.shields, 40);
  }

  /* resources a unit or building needs that the city's nation lacks */
  function missingRes(cid, id) { var it = U[id] || B[id]; return it && it.res && !(U[id] ? resFree(cid, it.res) : haveRes(cid, it.res)) ? it.res : null; }
  /* one-off effects when a wonder is finished */
  /* every other city that was building wonder w loses the race: its shields stay for its next build, and its
     owner may instead melt them down for gold this turn or next (lostWonderGold) */
  function wonderLostElsewhere(c0, w) {
    S.cities.forEach(function (k) {
      if (k === c0 || k.build !== w) return;
      var kc = civ(k.civ);
      k.lostW = { w: w, t: S.turn, sh: k.shields };
      emit({ type: 'wonderlost', civ: k.civ, other: c0.civ, w: w, city: k.id, shields: k.shields, x: k.x, y: k.y,
             text: k.name + ' lost the race for the ' + B[w].name + ' to the ' + civ(c0.civ).name + '.', quiet: !kc.human });
      k.build = AI.chooseBuild(k);
      if (kc.human) { k.pick = 1; k.lastBuilt = null; }
    });
  }
  function lostWonderGold(cid) {
    var c = cityById(cid); if (!c || !c.lostW || S.turn - c.lostW.t > 1) return 0;
    var g = Math.min(c.shields, c.lostW.sh); delete c.lostW;
    if (g <= 0) return 0;
    c.shields -= g; civ(c.civ).gold += g;
    return g;
  }
  /* turns until city c finishes what it is building (99 if it makes no progress) */
  function turnsLeft(c) { var p = cityYield(c).p; var need = itemCost(c.build, c.civ, c) - c.shields; return need <= 0 ? 1 : p > 0 ? Math.ceil(need / p) : 99; }
  /* warn the player when a rival they have met is close to finishing a wonder they are building too (once per race) */
  function wonderRace() {
    S.civs.forEach(function (me) {
      if (!me.human || !me.alive) return;
      var mine = {}; citiesOf(me.id).forEach(function (c) { if (c.build && B[c.build] && B[c.build].wonder) (mine[c.build] = mine[c.build] || []).push(c); });
      if (!Object.keys(mine).length) return;
      S.wwarn = S.wwarn || {};
      S.cities.forEach(function (k) {
        if (k.civ === me.id || !mine[k.build] || !me.met[k.civ] || !isNation(civ(k.civ))) return;
        var key = me.id + ':' + k.id + ':' + k.build; if (S.wwarn[key]) return;
        var tl = turnsLeft(k); if (tl > 5) return;
        S.wwarn[key] = S.turn;
        var ours = mine[k.build].slice().sort(function (a, b) { return turnsLeft(a) - turnsLeft(b); })[0], ol = turnsLeft(ours);
        emit({ type: 'wonderrace', civ: me.id, other: k.civ, w: k.build, city: ours.id, rival: k.id, theirs: tl, ours: ol, x: ours.x, y: ours.y,
               text: 'The ' + civ(k.civ).name + ' are about ' + tl + ' turn' + (tl === 1 ? '' : 's') + ' from finishing the ' + B[k.build].name + ' in ' + k.name + '. ' + ours.name + ' needs ' + (ol >= 99 ? 'more production' : ol + ' turn' + (ol === 1 ? '' : 's')) + '.' });
      });
    });
  }
  function wonderBuilt(c, w) {
    var cv = civ(c.civ);
    mapWonderBuilt(c, w);
    if (w === 'marcopolo') S.civs.forEach(function (o) { if (o !== cv && o.alive && !o.barb && !cv.met[o.id]) { cv.met[o.id] = 1; o.met[cv.id] = 1; emit({ type: 'contact', civ: cv.id, other: o.id, text: 'Marco Polo brought the ' + cv.name + ' into contact with the ' + o.name + '.' }); } });
    if (w === 'darwin') for (var i = 0; i < 2; i++) { var o = researchOptions(cv); if (!o.length) break; var t = cv.research && o.indexOf(cv.research) >= 0 ? cv.research : o[Math.floor(Math.random() * o.length)]; cv.techs[t] = S.turn; fxChanged(); if (cv.research === t) cv.research = null; emit({ type: 'tech', civ: cv.id, tech: t, text: "Darwin's Voyage revealed " + TECH[t].name + ' to the ' + cv.name + '.', quiet: !cv.human }); }
    if (w === 'apollo' && cv.explored) for (var k = 0; k < cv.explored.length; k++) cv.explored[k] = 1;
    if (w === 'apollo') emit({ type: 'space', civ: cv.id, text: 'The Apollo Program has begun the space race: every nation with Space Flight can now build spaceship parts.' });
    S.civs.forEach(function (cs) {      // a city-state that asked for this wonder
      if (!cs.cs || !cs.alive || !cs.q || cs.q.k !== 'wonder' || cs.q.w !== w) return;
      if (isNation(cv) && cv.met[cs.id] && !atWar(cs.id, cv.id)) questDone(cs, cv.id); else cs.q = null;
    });
  }
  /* the unit this one would become if upgraded now (null if none) */
  function upgradeOf(u) {
    var cv = civ(u.civ), up = U[u.type].up; if (!up) return null;
    up = ownU(u.civ, up); if (!knows(cv, U[up].tech) || !resFree(u.civ, U[up].res, U[u.type].res)) return null;
    for (var g = 0; g < 6 && U[up].up; g++) { var nx2 = ownU(u.civ, U[up].up); if (!knows(cv, U[nx2].tech) || !resFree(u.civ, U[nx2].res, U[u.type].res)) break; up = nx2; }
    return up;
  }

  function upgradeCost(u) { var to = upgradeOf(u); return to ? Math.max(10, Math.round((fx(u.civ).upgradeCost || 1) * (U[to].cost - U[u.type].cost) * 2 * (1 + (u.corps | 0)) + 10)) : 0; }
  function canUpgrade(u) {
    var to = upgradeOf(u); if (!to) return 'There is nothing to upgrade this unit to yet.';
    var c = cityAt(u.x, u.y); if (!c || c.civ !== u.civ) return 'Units upgrade inside your own cities.';
    if (isShip(u) && (U[to].cap || 0) < cargoOf(u).length) return 'Unload the ship first.';
    if (civ(u.civ).gold < upgradeCost(u)) return 'Upgrading costs ' + upgradeCost(u) + ' gold.';
    return null;
  }
  /* every unit of this type that could upgrade now (inside its own cities), with the total cost */
  function upgradePlan(cid, type) {
    var list = unitsOf(cid).filter(function (u) { if (u.type !== type) return false; var c = cityAt(u.x, u.y); return upgradeOf(u) && c && c.civ === cid && !(isShip(u) && (U[upgradeOf(u)].cap || 0) < cargoOf(u).length); });
    var cost = 0; list.forEach(function (u) { cost += upgradeCost(u); });
    return { units: list, cost: cost, to: list.length ? upgradeOf(list[0]) : null };
  }
  /* upgrade them all, as many as the treasury allows (cheapest first) */
  function upgradeAll(cid, type) {
    var pl = upgradePlan(cid, type); if (!pl.units.length) return { err: 'No unit of this type can upgrade right now: they must be inside your cities.' };
    var n = 0, spent = 0;
    pl.units.sort(function (a, b) { return upgradeCost(a) - upgradeCost(b); }).forEach(function (u) { var r = upgrade(u); if (r.ok) { n++; spent += r.cost; } });
    if (!n) return { err: 'Not enough gold: upgrading them all costs ' + pl.cost + ' gold.' };
    return { ok: true, n: n, of: pl.units.length, cost: spent, to: pl.to };
  }
  function upgrade(u) {
    var e = canUpgrade(u); if (e) return { err: e };
    var cost = upgradeCost(u), to = upgradeOf(u), from = U[u.type].name;
    civ(u.civ).gold -= cost; u.type = to; u.mv = 0; u.fort = 0; if (U[to].fuel) u.fl = U[to].fuel;
    emit({ type: 'info', civ: u.civ, text: from + ' upgraded to ' + U[to].name + ' for ' + cost + ' gold.', x: u.x, y: u.y, quiet: true });
    return { ok: true, to: to, cost: cost };
  }

  /* what a building would change in this city: yields and mood now, and with the building (worked tiles as they are) */
  function whatIf(c, id) {
    var b = B[id]; if (!b || b.district || b.space) return null;
    function snap() { var y = cityYield(c), h = happiness(c, y); return { f: y.surplus, p: y.p, t: y.t, gold: y.gold - y.upkeep, sci: y.sci, cul: cultureYield(c), happy: h.happy, unhappy: h.unhappy, disorder: h.disorder }; }
    var before = snap(), had = c.b[id];
    c.b[id] = 1;
    var after; try { after = snap(); } finally { if (had) c.b[id] = had; else delete c.b[id]; }
    return { before: before, after: after, up: b.up || 0 };
  }
