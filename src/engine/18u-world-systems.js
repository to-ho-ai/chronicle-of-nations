  /* ---------- religious victory ----------
     A religion wins when it is the faith of the capital of every other living nation (and its founder still lives). */
  function religionProgress(cid) {
    var cv = civ(cid); if (!cv || !S.rels) return null;
    var ri = -1; S.rels.forEach(function (r, i) { if (r && r.founder === cid) ri = i; });
    if (ri < 0) return null;
    var others = S.civs.filter(function (o) { return o.alive && isNation(o) && o.id !== cid; }), have = 0, all = 0, fol = 0;
    others.forEach(function (o) { var cs = citiesOf(o.id), f = cs.filter(function (c) { return c.rel === ri; }).length; if (cs.length && f * 2 > cs.length) have++; });   // most of that nation's cities follow it
    S.cities.forEach(function (c) { if (isNation(civ(c.civ))) { all++; if (c.rel === ri) fol++; } });
    return { rel: ri, name: S.rels[ri].name, have: have, of: others.length, share: all ? fol / all : 0 };
  }
  /* the faith must be followed in most of the cities of every other nation (as in Civilization VI), and not before RELWIN.at
     of the game; `share` of the world's cities is a floor that the first rule nearly always meets anyway */
  var RELWIN = { share: 0.55, at: 0.5 };
  function religionWinner() {
    if (S.turn < maxTurns() * RELWIN.at) return null;
    var w = null;
    S.civs.forEach(function (cv) { if (w || !cv.alive || !isNation(cv)) return; var p = religionProgress(cv.id); if (p && p.of >= 2 && p.have >= p.of && p.share >= RELWIN.share) w = cv; });
    return w;
  }

  /* ---------- economic victory ----------
     From the Industrial era, a nation that earns at least `share` of all the gold the world earns for `turns` turns in a row
     wins. S.econ[cid] counts the turns in a row. */
  var ECON = { share: 0.5, turns: 20, era: 4 };      // half of all the world's gold, 20 turns in a row
  function goldIncome(cid) { var g = 0; citiesOf(cid).forEach(function (c) { g += Math.max(0, cityYield(c).gold); }); return g; }
  function economyShares() {
    var ns = S.civs.filter(function (o) { return o.alive && isNation(o); }), tot = 0, inc = {};
    ns.forEach(function (o) { inc[o.id] = goldIncome(o.id); tot += inc[o.id]; });
    return ns.map(function (o) { return { cid: o.id, share: tot ? inc[o.id] / tot : 0, streak: (S.econ || {})[o.id] || 0 }; });
  }
  function economyTick() {
    S.econ = S.econ || {};
    S.civs.forEach(function (cv) { if (cv.rpact && cv.rpact.until === S.turn) { delete cv.rpact; fxChanged(); } });
    economyShares().forEach(function (q) {
      var ok = q.share >= ECON.share && eraOf(civ(q.cid)) >= ECON.era;
      S.econ[q.cid] = ok ? (S.econ[q.cid] || 0) + 1 : 0;
      if (ok && S.econ[q.cid] === ECON.turns - 5) emit({ type: 'warn', civ: q.cid, text: 'The ' + civ(q.cid).name + ' earn ' + Math.round(q.share * 100) + '% of the world\u2019s gold: five more turns and they win an economic victory.' });
    });
  }
  function economyWinner() { if (!S.econ) return null; for (var k in S.econ) if (S.econ[k] >= ECON.turns && civ(+k).alive) return civ(+k); return null; }

  /* ---------- partisans (a game option) ----------
     When a city is captured, fighters rise in the countryside around it for its old owner. */
  function partisans(c, old, captor) {
    if (!opt('partisans')) return;
    var ov = civ(old); if (!ov || !ov.alive || !isNation(ov) || !isNation(civ(captor)) || !atWar(old, captor)) return;
    var n = Math.min(3, Math.max(1, Math.ceil(c.size / 4))), type = null;
    ['infantry', 'rifleman', 'musketman', 'pikeman', 'swordsman', 'spearman', 'warrior'].some(function (k) { if (U[k] && (!U[k].tech || knows(ov, U[k].tech))) { type = ownU(old, k); return true; } return false; });
    var spots = [];
    for (var r = 1; r <= 2; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var X = c.x + dx, Y = c.y + dy; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).length && dist(c.x, c.y, X, Y) === r) spots.push([X, Y]); }
    var made = 0;
    for (var i = 0; i < spots.length && made < n; i++) { var p = spots[Math.floor(Math.random() * spots.length)]; if (unitsAt(p[0], p[1]).length) continue; var u = addUnit(old, type, p[0], p[1]); u.vet = 1; u.partisan = 1; made++; }
    if (made) emit({ type: 'partisans', civ: old, other: captor, x: c.x, y: c.y, text: made + ' band' + (made > 1 ? 's' : '') + ' of partisans rise around ' + c.name + ' to fight the ' + civ(captor).name + '.' });
  }

  /* ---------- barbarians who settle down (a game option) ----------
     A camp that has stood for `age` turns, away from every city, may found a city and become a city-state. */
  var SETTLE = { age: 60, chance: 0.04, room: 4 };
  function settleTick() {
    if (!opt('settle') || !S.camps || !S.camps.length) return;
    S.campT = S.campT || {};
    S.camps.slice().forEach(function (i) {
      if (S.campT[i] == null) { S.campT[i] = S.turn; return; }
      if (S.turn - S.campT[i] < SETTLE.age || Math.random() > SETTLE.chance) return;
      var x = xOf(i), y = yOf(i);
      if (S.cities.some(function (c) { return dist(c.x, c.y, x, y) < SETTLE.room; })) return;
      var used = {}; S.civs.forEach(function (o) { if (o.cs) used[o.cs.t] = 1; });
      var free = R.CITY_STATES.map(function (t, k) { return k; }).filter(function (k) { return !used[k] && !csNameTaken(k); });
      if (!free.length || S.civs.length >= 31) return;
      var ti = free[Math.floor(Math.random() * free.length)];
      S.tiles[i].camp = 0; S.camps = S.camps.filter(function (k) { return k !== i; });
      S.units.filter(function (u) { return u.x === x && u.y === y && isBarb(u.civ); }).forEach(function (u) { removeUnit(u); });
      makeCityState(R.CITY_STATES[ti], ti, x, y);
      var cs = S.civs[S.civs.length - 1]; cs.settled = S.turn;
      emit({ type: 'settled', civ: cs.id, x: x, y: y, text: 'The barbarians at ' + R.CITY_STATES[ti].name + ' have settled down: a new city-state is born.' });
    });
  }

  /* ---------- summits ----------
     Now and then two friendly leaders meet and agree a joint act: a research pact, a war on a shared enemy,
     or protection for a city-state. S.summitAt is the turn of the last summit. */
  var SUMMIT = { every: 25, minAtt: 25, pact: 20, csInf: 20 };
  function summitOptions(a, b) {
    var out = [{ k: 'research', text: 'a research pact: each nation gets +10% science for ' + SUMMIT.pact + ' turns' }];
    var foe = S.civs.filter(function (o) { return o.alive && isNation(o) && o.id !== a && o.id !== b && civ(a).met[o.id] && civ(b).met[o.id] && (atWar(a, o.id) || atWar(b, o.id)) && att(a, o.id) < -10 && att(b, o.id) < -10; })[0];
    if (foe) out.push({ k: 'war', foe: foe.id, text: 'a joint war on the ' + foe.name });
    var cs = S.civs.filter(function (o) { return o.cs && o.alive && civ(a).met[o.id] && civ(b).met[o.id]; })[0];
    if (cs) out.push({ k: 'protect', cs: cs.id, text: 'protection for ' + cs.name + ': both win its favour' });
    return out;
  }
  function summitTick(force) {
    if (!force && S.turn - (S.summitAt == null ? -999 : S.summitAt) < SUMMIT.every) return;
    var ns = S.civs.filter(function (o) { return o.alive && isNation(o); }), pairs = [];
    for (var i = 0; i < ns.length; i++) for (var j = i + 1; j < ns.length; j++) {
      var a = ns[i], b = ns[j]; if (!a.met[b.id] || atWar(a.id, b.id) || (a.human && b.human)) continue;
      if (att(a.id, b.id) >= SUMMIT.minAtt && att(b.id, a.id) >= SUMMIT.minAtt) pairs.push([a.id, b.id]);
    }
    if (!pairs.length || (!force && Math.random() > 0.5)) return;
    S.summitAt = S.turn;
    var pr = pairs[Math.floor(Math.random() * pairs.length)], opts = summitOptions(pr[0], pr[1]), pick = opts[Math.floor(Math.random() * opts.length)];
    var h = civ(pr[0]).human ? pr[0] : civ(pr[1]).human ? pr[1] : null;
    if (h != null) { pendFor({ from: h === pr[0] ? pr[1] : pr[0], kind: 'summit', opts: opts }, h); return; }
    doSummit(pr[0], pr[1], pick);
  }
  function doSummit(a, b, pick) {
    var A = civ(a), Bv = civ(b);
    if (pick.k === 'research') { [A, Bv].forEach(function (cv) { cv.rpact = { w: cv === A ? b : a, until: S.turn + SUMMIT.pact }; }); fxChanged(); }
    else if (pick.k === 'war' && civ(pick.foe) && civ(pick.foe).alive) { [a, b].forEach(function (cid) { if (!atWar(cid, pick.foe)) declareWar(cid, pick.foe, cid === a ? b : a); }); }
    else if (pick.k === 'protect' && civ(pick.cs)) { var cs = civ(pick.cs); cs.inf = cs.inf || {}; cs.inf[a] = (cs.inf[a] || 0) + SUMMIT.csInf; cs.inf[b] = (cs.inf[b] || 0) + SUMMIT.csInf; }
    adjAtt(a, b, 10); adjAtt(b, a, 10);
    emit({ type: 'summit', civ: a, other: b, text: A.leader + ' of the ' + A.name + ' and ' + Bv.leader + ' of the ' + Bv.name + ' meet at a summit and agree on ' + pick.text + '.' });
    return { ok: true };
  }
  function summitAnswer(cid, from, pick) { if (!pick) { adjAtt(from, cid, -5); return null; } return doSummit(cid, from, pick); }

  /* ---------- the rulers of each nation (for the family tree) ---------- */
  function rulersOf(cv) {
    var list = (cv.rulers || []).slice();
    list.push({ n: cv.leader, ep: cv.ep || null, from: cv.reignAt != null ? cv.reignAt : (list.length ? list[list.length - 1].to : 1), to: null });
    return list;
  }

  /* ---------- records for "the world in numbers" ---------- */
  function recTick() {
    var R0 = S.rec = S.rec || { city: null, rich: null, alliance: null, wars: {} };
    S.cities.forEach(function (c) { if (!isNation(civ(c.civ))) return; if (!R0.city || c.size > R0.city.size) R0.city = { name: c.name, size: c.size, civ: c.civ, t: S.turn }; });
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv)) return;
      if (!R0.rich || cv.gold > R0.rich.gold) R0.rich = { civ: cv.id, gold: cv.gold, t: S.turn };
      for (var o in cv.ally) { var since = cv.ally[o]; if (since && +o > cv.id && allied(cv.id, +o)) { var len = S.turn - since; if (!R0.alliance || len > R0.alliance.len) R0.alliance = { a: cv.id, b: +o, len: len, t: S.turn }; } }
    });
  }
  function recCombat(e) {
    if (e.type !== 'combat' || e.civ == null || e.other == null) return;
    var a = civ(e.civ), b = civ(e.other); if (!a || !b || !isNation(a) || !isNation(b) || !S.rec) return;
    var key = Math.min(e.civ, e.other) + ',' + Math.max(e.civ, e.other), w = S.rec.wars[key] = S.rec.wars[key] || { lost: 0, from: S.turn, to: S.turn };
    w.lost += (e.aLoss ? 1 : 0) + (e.dLoss ? 1 : 0) + (e.win ? 0 : 0); w.to = S.turn;
  }
  function worldNumbers() {
    var R0 = S.rec || {}, out = [];
    if (R0.city) out.push({ k: 'city', label: 'The largest city ever', value: R0.city.name + ', size ' + R0.city.size, who: R0.city.civ, t: R0.city.t });
    if (R0.rich) out.push({ k: 'rich', label: 'The richest treasury', value: R0.rich.gold + ' gold', who: R0.rich.civ, t: R0.rich.t });
    var wk = null; for (var k in R0.wars || {}) if (!wk || R0.wars[k].lost > R0.wars[wk].lost) wk = k;
    if (wk) { var ab = wk.split(',').map(Number); out.push({ k: 'war', label: 'The bloodiest war', value: 'the ' + civ(ab[0]).name + ' and the ' + civ(ab[1]).name + ': ' + R0.wars[wk].lost + ' battles lost', t: R0.wars[wk].from }); }
    if (R0.alliance) out.push({ k: 'alliance', label: 'The longest alliance', value: 'the ' + civ(R0.alliance.a).name + ' and the ' + civ(R0.alliance.b).name + ', ' + R0.alliance.len + ' turns' });
    var wonders = {}; for (var w in S.wonders || {}) { var c = cmap[S.wonders[w]]; if (c) wonders[c.civ] = (wonders[c.civ] || 0) + 1; }
    var wb = null; for (var q in wonders) if (wb == null || wonders[q] > wonders[wb]) wb = q;
    if (wb != null) out.push({ k: 'wonders', label: 'The greatest builders', value: 'the ' + civ(+wb).name + ', ' + wonders[wb] + ' wonders', who: +wb });
    var gp = {}; (S.chron || []).forEach(function (e) { if (e.type === 'great' && e.civ != null) gp[e.civ] = (gp[e.civ] || 0) + 1; });
    var gb = null; for (var g in gp) if (gb == null || gp[g] > gp[gb]) gb = g;
    if (gb != null && civ(+gb)) out.push({ k: 'great', label: 'The most great people', value: 'the ' + civ(+gb).name + ', ' + gp[gb], who: +gb });
    var named = (S.chron || []).filter(function (e) { return e.type === 'great' && /^[A-Z][^,]+, a /.test(e.text || ''); }).slice(0, 3).map(function (e) { return e.text.split(',')[0]; });
    if (named.length) out.push({ k: 'names', label: 'Remembered names', value: named.join(', ') });
    out.push({ k: 'turns', label: 'Years of history', value: S.turn + ' turns, to ' + yearOf(S.turn) });
    return out;
  }

  /* ---------- names of lands and seas ----------
     The world's seas, lakes and ranges get invented names when it is made (18j). On top of that, the first nation to
     settle a continent names it in its own tradition, and the first to settle a sea's shore renames that sea, often
     after itself. Both go into S.regions, so the map shows them like any other region (k: 'continent'; .by = namer). */
  var REGION = {
    classical: { land: ['Hesperia', 'Aethiopis', 'Thule', 'Arcadia', 'Ausonia', 'Atlantis', 'Hyperborea'], sea: ['the Mare Nostrum', 'the Euxine Sea', 'the Sea of the Hesperides', 'the Ionian Deep'] },
    european: { land: ['Avalonia', 'Nova Terra', 'Westmark', 'Eldoria', 'Terra Australis', 'Lyonesse'], sea: ['the Narrow Sea', 'the Silver Sea', 'the Grey Waters', 'the Sea of Storms'] },
    asian: { land: ['Penglai', 'Jambudvipa', 'Fusang', 'Suvarnabhumi', 'Shambhala', 'Kunlun'], sea: ['the Jade Sea', 'the Sea of Clouds', 'the Eastern Ocean', 'the Pearl Sea'] },
    babylonian: { land: ['Dilmun', 'Magan', 'Punt', 'Ophir', 'Sheba', 'Meluhha'], sea: ['the Sea of Reeds', 'the Lower Sea', 'the Erythraean Sea', 'the Sea of Spices'] },
    tropical: { land: ['Aztlan', 'Hawaiki', 'Kush', 'Tamoanchan', 'Pacarina', 'Mu'], sea: ['the Sea of Turtles', 'the Turquoise Sea', 'the Sea of Canoes', 'the Warm Waters'] },
    celtic: { land: ['Tir na nOg', 'Hy-Brasil', 'Albion', 'Vinland', 'Scandza', 'Ys'], sea: ['the Whale Road', 'the Western Sea', 'the Mist Sea', 'the Sea of Ice'] }
  };
  var landSizeMemo = { S: null, n: {} };
  function landSize(cid) {
    if (landSizeMemo.S !== S) landSizeMemo = { S: S, n: {} };
    if (landSizeMemo.n[cid] == null) { var n = 0; S.tiles.forEach(function (t) { if (t.c === cid && t.t !== 'ocean') n++; }); landSizeMemo.n[cid] = n; }
    return landSizeMemo.n[cid];
  }
  function nameRegions(c) {
    var cv = civ(c.civ); if (!cv || !isNation(cv) || !S.regions) return;
    var t0 = R.CIVS[cv.ci], pool = REGION[(t0 && t0.style) || 'european'] || REGION.european, used = {};
    S.regions.forEach(function (rg) { used[rg.n] = 1; });
    function pick(list) { var free = list.filter(function (n) { return !used[n]; }); return free.length ? free[Math.floor(Math.random() * free.length)] : null; }
    // the continent
    var land = tile(c.x, c.y).c;
    if (land >= 0 && landSize(land) >= 12 && !S.regions.some(function (rg) { return rg.k === 'continent' && rg.land === land; })) {
      var sx = 0, sy = 0, n = 0, mem = [];
      for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].c === land && S.tiles[i].t !== 'ocean') { sx += xOf(i); sy += yOf(i); n++; mem.push(i); }
      sx /= n; sy /= n;
      var a = mem[0], ad = 1e9; mem.forEach(function (m) { var dd = Math.abs(xOf(m) - sx) + Math.abs(yOf(m) - sy); if (dd < ad) { ad = dd; a = m; } });
      var nm = pick(pool.land);
      if (nm) { S.regions.push({ n: nm, k: 'continent', i: a, z: n, land: land, by: cv.id }); emit({ type: 'info', civ: cv.id, quiet: !cv.human, text: 'The ' + cv.name + ' name the land they have settled ' + nm + '.' }); }
    }
    // the nearest sea within 3 tiles that no nation has named yet
    var best = null, bd = 4;
    S.regions.forEach(function (rg) { if ((rg.k === 'sea' || rg.k === 'ocean') && rg.by == null) { var d = dist(c.x, c.y, xOf(rg.i), yOf(rg.i)); if (d < bd + rg.z / 30) { var near = false;
      for (var dy = -3; dy <= 3 && !near; dy++) for (var dx = -3; dx <= 3 && !near; dx++) { var X = c.x + dx, Y = c.y + dy; if (inb(X, Y) && S.tiles[idx(X, Y)].t === 'ocean' && seaNear(rg, X, Y)) near = true; }
      if (near && (!best || d < dist(c.x, c.y, xOf(best.i), yOf(best.i)))) best = rg; } } });
    if (best) {
      var sn = Math.random() < 0.5 ? 'the Sea of the ' + cv.name : pick(pool.sea);
      if (sn && !used[sn]) { var old = best.n; best.n = sn; best.by = cv.id; emit({ type: 'info', civ: cv.id, quiet: !cv.human, text: 'The sailors of the ' + cv.name + ' call ' + old + ' ' + sn + '.' }); }
    }
  }
  /* is water tile (x, y) part of sea region rg? the nearest sea anchor on the same body of water decides */
  function seaNear(rg, x, y) {
    var me = null, md = 1e9;
    S.regions.forEach(function (o) { if (o.k === 'sea' || o.k === 'ocean') { var d = dist(x, y, xOf(o.i), yOf(o.i)); if (d < md) { md = d; me = o; } } });
    return me === rg;
  }

  /* ---------- practice battles ----------
     Short battles on a small world to learn the combat rules. Each sets up both sides, a goal and a turn limit. */
  var PRACTICE = {
    walls: { name: 'Take the Walled City', era: 1, turns: 20, blurb: 'A rival city behind stone walls lies a few days\u2019 march away. Bring your rams and catapults up, and take it within 20 turns.',
      mine: ['swordsman', 'swordsman', 'swordsman', 'archer', 'catapult', 'catapult', 'ram'], foe: ['spearman', 'spearman', 'archer'], foeWalls: 1, goal: 'take' },
    river: { name: 'Hold the River', era: 2, turns: 20, blurb: 'An army of knights is coming. A river bends around your city, with only a ford or two to cross it. Hold the city for 20 turns.',
      mine: ['pikeman', 'pikeman', 'longbowman', 'longbowman', 'crossbowman', 'knight'], foe: ['knight', 'knight', 'knight', 'swordsman', 'swordsman', 'trebuchet', 'trebuchet', 'crossbowman'], river: 1, goal: 'hold' },
    beach: { name: 'Storm the Beach', era: 4, turns: 20, blurb: 'Your fleet lies off a fortified coast. Land your troops, take the harbour city, and do it within 20 turns.',
      mine: ['rifleman', 'rifleman', 'rifleman', 'cannon', 'cannon', 'cavalry', 'frigate', 'frigate', 'transport'], foe: ['musketman', 'musketman', 'cannon', 'rifleman'], foeWalls: 1, goal: 'take', sea: 1 }
  };
  function practiceBattle(key, ci) {
    var P = PRACTICE[key]; if (!P) return null;
    newGame({ civ: ci, rivals: 1, size: 'small', mapType: 'pangaea', difficulty: 'prince', adv: { era: P.era, cs: 0, barbs: 'none', huts: 'none', events: 'none', nw: 'none', succession: false, spy: false, weather: false, pirates: false, turns: 400, fords: !!P.river } });
    var me = S.civs[0], foe = S.civs.filter(function (c) { return isNation(c) && c.id !== 0; })[0];
    S.units.slice().forEach(function (u) { removeUnit(u); });
    S.cities.slice().forEach(function (c) { destroyCity(c); });
    // my city on open land, theirs 7-9 tiles away on the same land (by the sea for the beach)
    var land = [], i;
    for (i = 0; i < S.tiles.length; i++) { var t = S.tiles[i]; if (t.t !== 'ocean' && !t.pole && t.t !== 'mountains' && t.t !== 'glacier') land.push(i); }
    var home = null, there = null;
    for (var tries = 0; tries < 400 && !there; tries++) {
      var a = land[Math.floor(Math.random() * land.length)], ax = xOf(a), ay = yOf(a);
      var cand = land.filter(function (k) { var d = dist(ax, ay, xOf(k), yOf(k)); return d >= 7 && d <= 9 && tile(xOf(k), yOf(k)).c === tile(ax, ay).c && (!P.sea || isCoastal(xOf(k), yOf(k))) && (!P.sea || isCoastal(ax, ay)); });
      if (cand.length) { home = a; there = cand[Math.floor(Math.random() * cand.length)]; }
    }
    if (there == null) return null;
    var hx = xOf(home), hy = yOf(home), tx = xOf(there), ty = yOf(there);
    var mc = foundCityAt(me.id, hx, hy), fc = foundCityAt(foe.id, tx, ty);
    mc.size = 4; fc.size = 5; mc.food = fc.food = 60; mc.b.granary = 1; if (P.foeWalls) fc.b.walls = 1;
    if (P.river) {                    // a river bends around my city, with two fords
      var ring = []; for (i = 0; i < S.tiles.length; i++) { var X = xOf(i), Y = yOf(i); if (dist(hx, hy, X, Y) === 3 && S.tiles[i].t !== 'ocean') { S.tiles[i].river = 1; S.tiles[i].road = 0; S.tiles[i].ford = 0; ring.push(i); } }
      for (var f = 0; f < 2 && ring.length; f++) S.tiles[ring[Math.floor(Math.random() * ring.length)]].ford = 1;
    }
    function put(cid, list, cx, cy, ring0, ring1) {
      var spots = []; for (var k = 0; k < S.tiles.length; k++) { var d = dist(cx, cy, xOf(k), yOf(k)); if (d >= ring0 && d <= ring1 && S.tiles[k].t !== 'ocean' && !cityAt(xOf(k), yOf(k))) spots.push(k); }
      spots.sort(function (p, q) { return dist(xOf(p), yOf(p), hx, hy) - dist(xOf(q), yOf(q), hx, hy); });   // attackers start on the side nearest my city
      list.forEach(function (ut, n) {
        if (U[ut].kind === 'ship') { var w = null; for (var k2 = 0; k2 < S.tiles.length && !w; k2++) if (S.tiles[k2].t === 'ocean' && dist(cx, cy, xOf(k2), yOf(k2)) <= 2) w = k2; if (w != null) addUnit(cid, ut, xOf(w), yOf(w)).vet = 1; return; }
        var at = ring1 === 0 ? [cx, cy] : spots.length ? [xOf(spots[n % spots.length]), yOf(spots[n % spots.length])] : [cx, cy];
        var u = addUnit(cid, ut, at[0], at[1]); u.vet = cid === me.id ? 1 : u.vet;
      });
    }
    if (P.goal === 'take') { put(me.id, P.mine, hx, hy, 0, 0); put(foe.id, P.foe, tx, ty, 0, 0); }
    else { put(me.id, P.mine, hx, hy, 0, 0); put(foe.id, P.foe, tx, ty, 1, 2); }
    me.met[foe.id] = foe.met[me.id] = 1; declareWar(foe.id, me.id);
    me.gold = 100; foe.gold = 100;
    if (me.explored) for (var e = 0; e < S.tiles.length; e++) if (dist(xOf(e), yOf(e), hx, hy) <= 6 || dist(xOf(e), yOf(e), tx, ty) <= 3) me.explored[e] = 1;   // the battlefield is known
    S.scen = { id: 'practice-' + key, name: P.name, blurb: P.blurb, until: S.turn + P.turns, caps: [fc.id, mc.id], practice: key,
      goals: P.goal === 'take' ? [{ k: 'capitals', n: 1, text: 'Take ' + fc.name }, { k: 'keepcap', text: 'Keep ' + mc.name }] : [{ k: 'keepcap', text: 'Hold ' + mc.name }, { k: 'survive', text: 'Hold out for ' + P.turns + ' turns' }] };
    me.start = [hx, hy]; foe.start = [tx, ty];
    S.vic = { space: false, culture: false, diplo: false, score: false, religion: false, economy: false };
    reindex(); fxChanged(); turnCache = { S: null };
    return { me: mc, foe: fc };
  }
  function foundCityAt(cid, x, y) { var u = addUnit(cid, 'settlers', x, y); foundCity(u); return cityAt(x, y); }
  function isCoastal(x, y) { for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (inb(X, Y) && isWater(X, Y)) return true; } return false; }
