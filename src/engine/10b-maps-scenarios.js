  /* ---------- maps made in the editor ----------
     A map: { v: 1, name, w, h, t: one terrain letter per tile (as in saves), r: '0'/'1' per tile for rivers,
     sp: { tileIndex: resource } (none given: scattered at random), starts: [[x, y], ...], civStarts: { Name: [x, y] } }.
     Editor maps are flat (no wrapping), so tile index = y * w + x. */
  function customMap(m, seed) {
    var r = mulberry(seed), tiles = [], land = 0, w = TP.w, h = TP.h, dec = { o: 'ocean', g: 'grass', p: 'plains', d: 'desert', t: 'tundra', f: 'forest', h: 'hills', m: 'mountains', j: 'jungle', s: 'swamp', i: 'glacier' };
    for (var i = 0; i < w * h; i++) {
      var t = { t: dec[m.t.charAt(i)] || 'ocean', sp: null, own: -1, v: Math.floor(r() * 4), c: -1 };
      if (m.r && m.r.charAt(i) === '1' && t.t !== 'ocean') t.river = 1;
      tiles.push(t);
    }
    tiles.forEach(function (t) { if (t.t !== 'ocean') land++; });
    markDeep(tiles, w, h);
    var given = m.sp && Object.keys(m.sp).length;
    if (given) for (var k in m.sp) { if (tiles[+k] && R.SPECIALS[m.sp[k]]) tiles[+k].sp = m.sp[k]; }
    else placeResources(tiles, w, h, r);
    return components(tiles, w, h, land, r);
  }
  /* what a map places beyond its terrain: city-states, natural wonders, barbarian camps, and cities for the
     nations at its start positions. m.cities: [{ x, y, slot, size, name }] (slot: the index of a start position) */
  function flatXY(m, i) { return [i % m.w, Math.floor(i / m.w)]; }
  function mapExtras(m) {
    (m.cs || []).forEach(function (p) {
      var usedT = {}; S.civs.forEach(function (c) { if (c.cs) usedT[c.cs.name] = 1; });
      var free = R.CITY_STATES.map(function (t, i) { return i; }).filter(function (i) { return !usedT[R.CITY_STATES[i].name] && !csNameTaken(i); });
      if (!free.length || !inb(p[0], p[1]) || isWater(p[0], p[1]) || cityAt(p[0], p[1])) return;
      var ti = free[Math.floor(Math.random() * free.length)];
      makeCityState(R.CITY_STATES[ti], ti, p[0], p[1]);
    });
    Object.keys(m.nw || {}).forEach(function (i) { var p = flatXY(m, +i); if (R.NATURAL[m.nw[i]] && !tile(p[0], p[1]).nw) placeNW(m.nw[i], p[0], p[1]); });
    (m.camps || []).forEach(function (i) {
      var p = flatXY(m, i), t = tile(p[0], p[1]); if (!t || T[t.t].water || t.camp || cityAt(p[0], p[1])) return;
      if (t.t === 'mountains' && opt('mountains')) t.t = 'hills';            // a camp on a mountain could never be reached
      t.camp = 1; t.cn = S.turn + 8; S.camps.push(idx(p[0], p[1]));
      var g = addUnit(S.barb, CAMP_DEF[0], p[0], p[1]); g.camp = 1; g.fort = 1;
    });
    var starts = m.starts || [];
    (m.cities || []).slice().sort(function (a, b) { return (atStart(b) ? 1 : 0) - (atStart(a) ? 1 : 0); }).forEach(function (q) {
      var st = starts[q.slot]; if (!st || cityAt(q.x, q.y) || isWater(q.x, q.y)) return;
      var owner = S.civs.filter(function (c) { return isNation(c) && c.start && c.start[0] === st[0] && c.start[1] === st[1]; })[0];
      if (!owner) return;
      var s0 = addUnit(owner.id, 'settlers', q.x, q.y); foundCity(s0);
      var c = cityAt(q.x, q.y); if (!c) return;
      if (q.name) c.name = q.name;
      if (q.size > 1) { c.size = q.size; assign(c); }
      if (q.x === owner.start[0] && q.y === owner.start[1]) unitsOf(owner.id).filter(function (u) { return U[u.type].kind === 'settler' && u.x === q.x && u.y === q.y; }).slice(0, 1).forEach(removeUnit);
    });
    function atStart(q) { var st = starts[q.slot]; return st && st[0] === q.x && st[1] === q.y; }
  }
  /* after painting in the editor: open sea away from land is deep again */
  function editRefresh() { markDeep(S.tiles, S.w, S.h); turnCache = { S: null }; }
  /* the current world as an editor map (flat worlds only) */
  function mapFromState(name) {
    if (TP.band) return null;                     // a globe wraps: the editor works on flat worlds
    var code = { ocean: 'o', grass: 'g', plains: 'p', desert: 'd', tundra: 't', forest: 'f', hills: 'h', mountains: 'm', jungle: 'j', swamp: 's', glacier: 'i' };
    var t = '', rv = '', sp = {};
    for (var y = 0; y < S.h; y++) for (var x = 0; x < S.w; x++) {
      var i = idx(x, y), tl = S.tiles[i]; t += code[tl.t] || 'o'; rv += tl.river ? '1' : '0'; if (tl.sp) sp[y * S.w + x] = tl.sp;
    }
    var nw = {}, camps = [];
    for (var y2 = 0; y2 < S.h; y2++) for (var x2 = 0; x2 < S.w; x2++) { var tl2 = S.tiles[idx(x2, y2)]; if (tl2.nw) nw[y2 * S.w + x2] = tl2.nw; if (tl2.camp && !tl2.cove) camps.push(y2 * S.w + x2); }
    var m = { v: 1, name: name || 'My map', w: S.w, h: S.h, t: t, r: rv, sp: sp, starts: (S.edStarts || []).slice() };
    if (S.edit) {
      if (Object.keys(nw).length) m.nw = nw;
      if (camps.length) m.camps = camps;
      if (S.edCS && S.edCS.length) m.cs = S.edCS.map(function (p) { return p.slice(); });
      if (S.edCities && S.edCities.length) m.cities = S.edCities.map(function (q) { return Object.assign({}, q); });
      if (S.edStartCivs && S.edStartCivs.some(function (n) { return n; })) m.startCivs = S.edStartCivs.slice(0, m.starts.length);
      if (S.edScen) m.scen = JSON.parse(JSON.stringify(S.edScen));
    }
    return m;
  }

  /* ---------- scenarios ----------
     A scenario (R.SCENARIOS) is a set start on the Earth map: which nations, which era, how long, and goals for the
     player. S.scen = { id, name, goals: [{ k, n, w, text }], until, caps: [city ids that were capitals at the start] }.
     Meeting every goal wins; reaching `until` first loses (or, for 'score' goals, wins if you lead). */
  function scenarioSetup(sc) {
    var me0 = S.civs.filter(function (c) { return c.human; })[0];
    if (sc.techEra != null) S.civs.forEach(function (cv) { if (isNation(cv)) R.TECHS.forEach(function (t) { if (t.era <= sc.techEra) cv.techs[t.id] = 1; }); });
    if (sc.year != null) { var tt = S.turn; while (tt < maxTurns() - Math.max(20, sc.turns + 1) && parseInt(String(yearOf(tt)).replace(/[^0-9-]/g, ''), 10) * (/BC/.test(yearOf(tt)) ? -1 : 1) < sc.year) tt++; S.turn = tt; }
    if (sc.cities) S.civs.forEach(function (cv) { if (isNation(cv)) seedCities(cv, sc.cities, sc.citySize || 6); });
    if (sc.gold) S.civs.forEach(function (cv) { if (isNation(cv)) cv.gold += sc.gold; });
    S.civs.forEach(function (cv) { if (isNation(cv) && !cv.human) cv.research = AI.chooseTech(cv); });
    if (me0) me0.research = null;
    if (sc.warAll) S.civs.forEach(function (a) { S.civs.forEach(function (b) { if (a.id < b.id && isNation(a) && isNation(b)) { a.met[b.id] = b.met[a.id] = 1; } }); });
    S.vic = Object.assign({ space: false, culture: false, diplo: false, score: false }, sc.vic || {});
    var rival = me0 && sc.you ? sc.you.filter(function (n0) { return n0 !== me0.name; })[0] : null;
    S.scen = { id: sc.id, name: sc.name, goals: sc.goals.map(function (g) { var w = g.w === 'rival' ? rival : g.w; return { k: g.k, n: g.n, w: w, text: g.w === 'rival' && rival ? g.text.replace('the other superpower', 'the ' + rival) : g.text }; }), until: Math.min(maxTurns() - 1, S.turn + sc.turns), caps: S.cities.filter(function (c) { return c.b.palace; }).map(function (c) { return c.id; }) };
    S.scen.start = S.turn;
    if (sc.twist) twistSetup(sc);
    fxChanged();
  }
  /* found n cities for a nation around its start, grown to `size`, with buildings and troops of its age */
  function seedCities(cv, n, size) {
    var st = cv.start; if (!st) return;
    var sets = unitsOf(cv.id).filter(function (u) { return U[u.type].kind === 'settler'; });
    if (sets.length && !cityAt(st[0], st[1])) { relocate(sets[0], st[0], st[1]); foundCity(sets[0]); }
    var home = tile(st[0], st[1]).c, seedFails = 0;
    for (var k = 1; k < n; k++) {
      var best = null, bs = -1;
      for (var dy = -9; dy <= 9; dy++) for (var dx = -9; dx <= 9; dx++) {
        var x = st[0] + dx, y = st[1] + dy; if (!inb(x, y)) continue;
        var t = tile(x, y); if (T[t.t].water || t.t === 'mountains' || t.t === 'glacier' || t.pole || t.c !== home || cityAt(x, y) || t.nw || t.camp || t.noSeed) continue;   // nor on a natural wonder or a barbarian camp, where no city can stand
        if (S.cities.some(function (c) { return dist(c.x, c.y, x, y) < 4; })) continue;
        var sc0 = siteScore(x, y) - dist(x, y, st[0], st[1]) * 0.3; if (sc0 > bs) { bs = sc0; best = [x, y]; }
      }
      if (!best) break;
      var s0 = addUnit(cv.id, 'settlers', best[0], best[1]); if (foundCity(s0).err) { removeUnit(s0); tile(best[0], best[1]).noSeed = 1; k--; if (++seedFails > 20) break; }
    }
    if (seedFails) S.tiles.forEach(function (t) { delete t.noSeed; });
    unitsOf(cv.id).filter(function (u) { return U[u.type].kind === 'settler' || isMil(u); }).forEach(removeUnit);    // troops of the age replace the old ones
    citiesOf(cv.id).forEach(function (c, i) {
      c.size = Math.max(c.size, size - (i ? 2 : 0)); assign(c);
      ['granary', 'library', 'marketplace', 'barracks', 'harbour', 'temple', 'aqueduct'].forEach(function (b) { if (B[b] && knows(cv, B[b].tech) && (!B[b].coastal || coastal(c))) c.b[b] = 1; });
      if (i === 0) c.b.walls = 1;
      var def = bestLand(cv, 'd'), atk = bestLand(cv, 'a');
      if (def) { var d0 = addUnit(cv.id, def, c.x, c.y); d0.fort = 1; }
      if (atk) addUnit(cv.id, atk, c.x, c.y);
      c.build = AI.chooseBuild(c);
    });
  }
  function bestLand(cv, f) {
    var best = null;
    Object.keys(U).forEach(function (k) {
      var u = U[k]; if (!u.tech || u.tech === 'nobuild' || !knows(cv, u.tech) || u.civ || U[k].kind === 'ship' || U[k].kind === 'air' || !(u.a > 0) || u.nuke || u.kind === 'missile') return;
      if (u.res && !resFree(cv.id, u.res)) return;
      if (!best || u[f] > U[best][f] || (u[f] === U[best][f] && u.a + u.d > U[best].a + U[best].d)) best = k;
    });
    return best ? ownU(cv.id, best) : null;
  }
  function goalProgress(g, cv) {
    var mine = citiesOf(cv.id), cap = mine.filter(function (c) { return c.b.palace; })[0];
    var tg = twistGoal(g, cv); if (tg != null) return tg;
    switch (g.k) {
      case 'cities': return mine.length;
      case 'wonder': return S.wonders[g.w] != null && cityById(S.wonders[g.w]) && cityById(S.wonders[g.w]).civ === cv.id ? 1 : 0;
      case 'overseas': return cap ? mine.filter(function (c) { return tile(c.x, c.y).c !== tile(cap.x, cap.y).c; }).length : 0;
      case 'routes': return mine.reduce(function (s0, c) { return s0 + (c.routes || []).length; }, 0);
      case 'gold': return cv.gold;
      case 'tech': return cv.techs[g.w] ? 1 : 0;
      case 'capitals': return (S.scen.caps || []).filter(function (id) { var c = cityById(id); return c && c.civ === cv.id && !(cv.start && c.x === cv.start[0] && c.y === cv.start[1]); }).length;
      case 'keepcap': return (S.scen.caps || []).some(function (id) { var c = cityById(id); return c && c.civ === cv.id && cv.start && c.x === cv.start[0] && c.y === cv.start[1]; }) ? 1 : 0;
      case 'wonders': return wonderCount(cv.id);
      case 'allies': return S.civs.filter(function (o) { return o.alive && o.id !== cv.id && ((isNation(o) && allied(cv.id, o.id)) || (o.cs && o.csAlly === cv.id)); }).length;
      case 'nowar': { var rv = S.civs.filter(function (o) { return o.name === g.w && isNation(o); })[0]; if (rv && atWar(cv.id, rv.id)) S.scen.broke = 1; return S.scen.broke ? 0 : 1; }
      case 'space': return cv.ship && cv.ship.launched ? 1 : 0;
      case 'survive': return S.turn >= S.scen.until ? 1 : 0;
      case 'score': { var top = S.civs.filter(function (o) { return isNation(o) && o.alive; }).sort(function (a, b) { return score(b.id) - score(a.id); })[0]; return top && top.id === cv.id ? 1 : 0; }
    }
    return 0;
  }
  function scenarioStatus(cid) {
    if (!S.scen) return null;
    var cv = civ(cid);
    return { name: S.scen.name, until: S.scen.until, left: Math.max(0, S.scen.until - S.turn), goals: S.scen.goals.map(function (g) { var have = goalProgress(g, cv), n = g.n || 1; return { text: g.text, have: have, n: n, done: have >= n, k: g.k }; }) };
  }
  function scenarioTick() {
    if (!S.scen || S.over) return;
    var me0 = S.civs.filter(function (c) { return c.human; })[0]; if (!me0) return;
    var st = scenarioStatus(me0.id), timed = S.turn >= S.scen.until;
    var need = st.goals.filter(function (g) { return g.k !== 'score' && g.k !== 'keepcap' && g.k !== 'nowar' && g.k !== 'space' && g.k !== 'survive' && g.k !== 'nomachine'; }), allDone = need.length ? need.every(function (g) { return g.done; }) : false;
    var endOnly = st.goals.filter(function (g) { return g.k === 'nomachine'; }).every(function (g) { return g.done; });
    if (st.goals.some(function (g) { return g.k === 'survive'; })) allDone = false;      // a survival scenario is won only at the end
    var keep = st.goals.filter(function (g) { return g.k === 'keepcap'; }).every(function (g) { return g.done; });
    if (st.goals.some(function (g) { return g.k === 'nowar' && !g.done; })) { S.over = { win: false, how: 'scenario', leader: me0.id, why: 'war' }; emit({ type: 'over', civ: me0.id, text: 'War between the superpowers: the scenario is lost.' }); return; }
    if (!keep) { S.over = { win: false, how: 'scenario', leader: me0.id, why: 'lostcap' }; emit({ type: 'over', civ: me0.id, text: 'Your capital has fallen. The scenario is lost.' }); return; }
    if (allDone) { S.over = { win: true, how: 'scenario', leader: me0.id }; emit({ type: 'over', civ: me0.id, text: 'Every goal of ' + S.scen.name + ' is met!' }); return; }
    if (timed) {
      var sc = st.goals.filter(function (g) { return g.k === 'score'; })[0], surv = st.goals.some(function (g) { return g.k === 'survive'; });
      var needDone = need.every(function (g) { return g.done; });
      var win = (surv ? keep && needDone : !!(sc && sc.done && needDone)) && endOnly;
      S.over = { win: win, how: 'scenario', leader: me0.id, why: 'time' };
      emit({ type: 'over', civ: me0.id, text: win ? (surv ? 'You held out to the end. The enemy withdraws.' : 'Time is up, and you lead the world.') : 'Time is up before every goal was met.' });
    }
  }

  function dailyTick() {
    if (!S.daily || S.over || S.turn < S.daily.until) return;
    var human = S.civs.filter(function (c) { return c.human; })[0];
    var best = S.civs.filter(function (o) { return isNation(o) && o.alive; }).sort(function (a, b) { return score(b.id) - score(a.id); })[0];
    S.over = { win: !!(human && best && best.id === human.id), how: 'daily', leader: best ? best.id : -1 };
    emit({ type: 'over', civ: human ? human.id : -1, text: 'The daily challenge is over.' });
  }
  /* ---------- the daily challenge ----------
     The same setup for everyone on a given day: the date picks the seed, the nation, the map and the size, and the
     start is laid out with a seeded random so it comes out the same in every browser. */
  function dailySetup(dateStr) {
    var n = 0; for (var i = 0; i < dateStr.length; i++) n = (n * 31 + dateStr.charCodeAt(i)) >>> 0;
    var r = mulberry(n), kinds = ['continents', 'pangaea', 'archipelago', 'fractal', 'smallcont', 'terra', 'islandcont'];
    return { seed: (n % 999999937) + 1, civ: Math.floor(r() * BASE_CIVS), mapType: kinds[Math.floor(r() * kinds.length)], size: r() < 0.5 ? 'small' : 'standard', rivals: 4 + Math.floor(r() * 3), difficulty: 'prince', turns: R.DAILY.turns };
  }
  /* the week's challenge: a full game on a world chosen by the week */
  function weekKey(d) { var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); var y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0'); }
  function weeklySetup(key) {
    var n = 7; for (var i = 0; i < key.length; i++) n = (n * 131 + key.charCodeAt(i)) >>> 0;
    var r = mulberry(n), kinds = ['continents', 'pangaea', 'archipelago', 'smallcont', 'hemispheres', 'inland', 'highlands', 'lakes', 'terra'], diffs = ['prince', 'king', 'king', 'emperor'];
    return { seed: (n % 999999929) + 1, civ: Math.floor(r() * BASE_CIVS), mapType: kinds[Math.floor(r() * kinds.length)], size: r() < 0.6 ? 'standard' : 'large', rivals: 5 + Math.floor(r() * 3), difficulty: diffs[Math.floor(r() * diffs.length)] };
  }
  function withSeededRandom(seed, f) {
    var keep = Math.random, r = mulberry(seed);
    Math.random = r;
    try { return f(); } finally { Math.random = keep; }
  }
