  /* ---------- new game / load / save ---------- */
  /* starts about `gap` tiles apart: grow outwards from one good site, each new nation as close to the gap as the
     land allows (never nearer), preferring the better sites. Comes down a tile at a time only if they cannot fit. */
  function gapStarts(cands, n, gap) {
    for (var gp = gap; gp >= 3; gp--) {
      for (var tryI = 0; tryI < 4; tryI++) {
        var first = cands[Math.min(cands.length - 1, Math.floor(Math.random() * Math.min(cands.length, 12)))], out = [first];
        while (out.length < n) {
          var best = null, bk = -1e9;
          for (var k = 0; k < cands.length; k++) {
            var c = cands[k], md = 1e9;
            for (var j = 0; j < out.length; j++) { var d = dist(out[j].x, out[j].y, c.x, c.y); if (d < md) md = d; if (md < gp) break; }
            if (md < gp) continue;
            var key = out.length === 1 ? c.s - Math.max(0, md - gp) * 20 : c.s - Math.max(0, md - gp - 2) * 4;   // the first pair sits right at the gap; the rest may spread a little for better land
            if (key > bk) { bk = key; best = c; }
          }
          if (!best) break;
          out.push(best);
        }
        if (out.length === n) return out;
      }
      // could not grow a tight group: settle for spreading out, still never nearer than the gap
      var sp2 = [];
      for (var q = 0; q < cands.length && sp2.length < n; q++) { var cq = cands[q]; if (sp2.every(function (s) { return dist(s.x, s.y, cq.x, cq.y) >= gp; })) sp2.push(cq); }
      if (sp2.length === n) return sp2;
    }
    return [];
  }
  function newGame(o) {
    var sizes = { small: [44, 30], standard: [58, 38], large: [72, 46], huge: [96, 62], gigantic: [128, 82], colossal: [160, 104], titanic: [200, 128] };
    var adv0 = o.adv || {}, wh = sizes[o.size] || sizes.standard;
    // a custom size: any width and height within limits; counts of city-states and wonders follow the nearest preset
    if (o.size === 'custom') {
      wh = [Math.max(30, Math.min(240, Math.round(+adv0.cw || 60))), Math.max(20, Math.min(160, Math.round(+adv0.ch || 40)))];
      var nt = wh[0] * wh[1], bestK = 'standard', bd0 = 1e9;
      Object.keys(sizes).forEach(function (k) { var d = Math.abs(Math.log(sizes[k][0] * sizes[k][1] / nt)); if (d < bd0) { bd0 = d; bestK = k; } });
      o = Object.assign({}, o, { size: bestK, sizeLabel: 'custom' });
    }
    var seed = o.seed || Math.floor(Math.random() * 1e9);
    var adv = o.adv || {};
    GEN.sea = { low: -0.08, normal: 0, high: 0.07 }[adv.sea || 'normal'] || 0;
    GEN.rain = { arid: -0.14, normal: 0, wet: 0.14 }[adv.rain || 'normal'] || 0;
    GEN.temp = { cold: -0.1, normal: 0, hot: 0.1 }[adv.temp || 'normal'] || 0;
    GEN.age = adv.age || 'normal';
    // "random" picks one of the generated kinds (not Earth)
    if (o.mapType === 'random') o.mapType = MAP_KINDS[Math.floor(Math.random() * MAP_KINDS.length)];
    var custom = o.map || null;
    var g, earth = !custom && o.mapType === 'earth' && typeof EARTH !== 'undefined' ? EARTH[earthSize(o.size)] : null;
    var globe = !custom && adv.globe !== false && adv.shape !== 'flat';
    if (custom) { wh = [custom.w, custom.h]; o = Object.assign({}, o, { mapType: 'custom' }); }
    if (globe) { var nT = wh[0] * wh[1], bp = Math.round(Math.sqrt(nT / 1.25)); wh = [bp, Math.round(nT / bp)]; }
    if (earth) wh = globe ? earthDims(earth) : [earth.w, earth.h];
    setTopo(wh[0], wh[1], globe);
    if (custom) { g = customMap(custom, seed); }
    else if (earth) { g = earthMap(earth, seed); }
    else for (var attempt = 0; attempt < 6; attempt++) {
      g = genMap(wh[0], wh[1], seed + attempt * 7919, o.mapType);
      var big = g.sizes.filter(function (n) { return n >= g.landCount * 0.15; }).length;
      var mt = o.mapType;
      if (mt === 'mirror' || mt === 'iceage' ? true : mt === 'islandcont' ? g.sizes[g.main] > g.landCount * 0.35 : mt === 'continents' || mt === 'terra' || mt === 'hemispheres' ? big >= 2 : mt === 'smallcont' || mt === 'archipelago' || mt === 'fractal' || mt === 'shattered' ? g.sizes.filter(function (n) { return n >= 20; }).length >= (o.rivals || 3) + 1 : g.sizes[g.main] > g.landCount * 0.6) break;
    }
    S = { v: 1, w: wh[0], h: wh[1], turn: 1, tiles: g.tiles, civs: [], units: [], cities: [], nid: 1,
          wonders: {}, log: [], over: null, seed: seed, diff: OLD_DIFF[o.difficulty] || o.difficulty || 'prince', mapType: o.mapType || 'pangaea', size: o.sizeLabel || o.size || 'standard', sizeKey: o.size || 'standard', hist: [],
          maxTurns: adv.turns || R.MAX_TURNS, barbs: adv.barbs || 'normal', aggr: adv.aggr || 'normal', era: adv.era || 0,
          vic: { space: adv.space !== false, culture: adv.culture !== false, diplo: adv.diplo !== false, score: adv.score !== false, religion: adv.religion !== false, economy: adv.economy !== false },
          topo: globe ? 'band' : undefined, opts: { spy: adv.spy !== false, succession: adv.succession !== false, borders: adv.borders !== false, supply: adv.supply !== false, weather: adv.weather !== false, pirates: adv.pirates !== false, paths: adv.paths !== false, fords: adv.fords === true, partisans: adv.partisans !== false, settle: adv.settle !== false, games: adv.games !== false, aliens: adv.aliens === true, mountains: adv.mountains !== false }, startDist: adv.startDist || 'normal', ob: {} };
    reindex();
    // choose civs
    var pool = R.CIVS.map(function (c, i) { return i; }).filter(function (i) { return i !== o.civ && !R.CIVS[i].custom; });     // nations of your own play only when chosen
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
    var picks = [o.civ].concat(pool.slice(0, o.rivals || 3));
    if (o.allAI) picks = pool.slice(0, (o.rivals || 3) + 1);
    var named = o.civs && o.civs.length ? o.civs.map(function (nm) { return R.CIVS.map(function (c) { return c.name; }).indexOf(nm); }).filter(function (k) { return k >= 0; }) : null;
    if (named) {
      picks = [o.civ].concat(named.filter(function (k) { return k !== o.civ; }));
      pool.forEach(function (k) { if (picks.length < (o.rivals || 3) + 1 && picks.indexOf(k) < 0) picks.push(k); });     // fill up with others
    }
    var hot = (o.hot || []).filter(function (k) { return k >= 0 && k < R.CIVS.length && k !== o.civ; }).slice(0, 3);
    if (hot.length && !o.allAI) {     // hotseat: the other players' nations come next, then rivals
      picks = [o.civ].concat(hot);
      pool.forEach(function (k) { if (picks.length < Math.max((o.rivals || 3) + 1, hot.length + 2) && picks.indexOf(k) < 0) picks.push(k); });
      named = picks;
    }
    if (earth && !named) {   // only nations whose homelands are not crowded together
      var want = (o.rivals || 3) + 1, all = o.allAI ? pool : [o.civ].concat(pool); picks = [];
      all.forEach(function (ci) {
        var st = earthStartOf(earth, R.CIVS[ci].name); if (!st || picks.length >= want) return;
        if (picks.every(function (pi) { var q = earthStartOf(earth, R.CIVS[pi].name); return Math.max(Math.abs(q[0] - st[0]), Math.abs(q[1] - st[1])) >= 4; })) picks.push(ci);
      });
    }
    picks.forEach(function (ci, n) {
      var tpl = R.CIVS[ci];
      S.civs.push({ id: n, ci: ci, name: tpl.name, land: tpl.land, leader: tpl.leader, color: tpl.color,
        human: !o.allAI && n <= hot.length, gold: 30, beakers: 0, research: null, techs: {}, sci: 60, alive: true,
        explored: (!o.allAI && n <= hot.length) ? new Array(S.w * S.h).fill(0) : null, lux: 0,
        war: {}, met: {}, att: {}, ally: {}, gov: 'despotism', nameIdx: 0, aggr: 0.25 + Math.random() * 0.6, lastNet: 0, lastSci: 0 });
      var AL = R.ALT_LEADERS[tpl.name];
      if (AL && !tpl.custom && (n === 0 ? o.alt : n <= hot.length ? (o.hotAlt || [])[n - 1] : !o.noAltRivals && Math.random() < 0.35)) { S.civs[n].alt = 1; S.civs[n].leader = AL.leader; }
      if (tpl.custom) { S.civs[n].cust = tpl.name; (S.custom = S.custom || []).push(JSON.parse(JSON.stringify(tpl))); }
    });
    S.civs.forEach(rollPersonality);
    // starting positions on the main continent (or the real homelands on Earth)
    var cands = [], starts = [];
    var cStarts = custom && custom.starts && custom.starts.length >= S.civs.length ? custom.starts.slice() : null;
    if (cStarts && !custom.keepOrder) for (var cs0 = cStarts.length - 1; cs0 > 0; cs0--) { var cj = Math.floor(Math.random() * (cs0 + 1)), ct = cStarts[cs0]; cStarts[cs0] = cStarts[cj]; cStarts[cj] = ct; }
    if (cStarts) {          // nations given a start on the map take it; the rest share the other starts
      var named0 = custom.civStarts || {}, taken = {}, rest, k0 = 0;
      starts = S.civs.map(function (cv) { var q = named0[cv.name]; if (q) { taken[q[0] + ',' + q[1]] = 1; return { x: q[0], y: q[1] }; } return null; });
      rest = cStarts.filter(function (q) { return !taken[q[0] + ',' + q[1]]; });
      starts = starts.map(function (st) { if (st) return st; var q = rest[k0++]; return { x: q[0], y: q[1] }; });
    }
    else if (earth) starts = S.civs.map(function (cv) {
      var q = earthPos(earth, earthStartOf(earth, cv.name) || [Math.floor(earth.w / 2), Math.floor(earth.h / 2)]), best = null, bd = 99;
      for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) { var X = q[0] + dx, Y = q[1] + dy; if (!inb(X, Y)) continue; var t = tile(X, Y); if (T[t.t].water || t.pole || t.t === 'mountains' || t.t === 'glacier') continue; var d = Math.max(Math.abs(dx), Math.abs(dy)); if (d < bd) { bd = d; best = canon(X, Y); } }
      if (!best) best = canon(q[0], q[1]);
      return { x: best[0], y: best[1] };
    });
    else {
    // island worlds start nations on smaller lands; elsewhere only on a sizeable landmass
    var minStart = { archipelago: 18, fractal: 25, smallcont: 30, shattered: 25, islandcont: 25 }[S.mapType] || Math.max(40, g.landCount * 0.12);
    for (var si = 0; si < S.tiles.length; si++) {
      var x = xOf(si), y = yOf(si); if (TP.band ? Math.abs(latOf(x, y)) > 0.8 : (x < 2 || y < 2 || x >= S.w - 2 || y >= S.h - 2)) continue;
      var t = tile(x, y);
      if (g.sizes[t.c] < minStart || (t.t !== 'grass' && t.t !== 'plains')) continue;
      if (g.startBox) { var e0 = (eastOf(x, y) - (g.rot || 0) + 1) % 1; if (e0 < g.startBox[0] || e0 > g.startBox[1]) continue; }
      var sc = siteScore(x, y);
      if (sc > 0) cands.push({ x: x, y: y, s: sc });
    }
    cands.sort(function (a, b) { return b.s - a.s; });
    var top = cands.slice(0, Math.max(30, Math.floor(cands.length * 0.45)));
    var n = S.civs.length, gapWant = adv.gap && adv.gap !== 'auto' ? +adv.gap : 0;
    // "at least N tiles apart": look through every decent site, not just the best, and come down only if it cannot fit
    if (gapWant) starts = gapStarts(cands, n, gapWant);
    else for (var sp = Math.floor(Math.sqrt(top.length / n) * 2.2) + 4; sp >= 3 && starts.length < n; sp--) {
      starts = [];
      for (var k = 0; k < top.length && starts.length < n; k++) {
        var c = top[k];
        if (starts.every(function (s) { return dist(s.x, s.y, c.x, c.y) >= sp; })) starts.push(c);
      }
    }
    if (g.mirror) {
      // fair starts: each site in the west has its twin in the east
      var wc = (gapWant ? cands : top).filter(function (c) { return g.west(idx(c.x, c.y)); }), twin = function (c) { var j = g.mirror(idx(c.x, c.y)); return { x: xOf(j), y: yOf(j), s: c.s }; };
      for (var msp = gapWant || Math.floor(Math.sqrt(top.length / n) * 2.2) + 4, ms = []; msp >= 3; msp--) {
        ms = [];
        for (var mk = 0; mk < wc.length && ms.length < n; mk++) {
          var a0 = wc[mk], b0 = twin(a0), ok0 = dist(a0.x, a0.y, b0.x, b0.y) >= msp;
          if (ok0 && ms.every(function (q) { return dist(q.x, q.y, a0.x, a0.y) >= msp && dist(q.x, q.y, b0.x, b0.y) >= msp; })) { ms.push(a0); if (ms.length < n) ms.push(b0); }
        }
        if (ms.length >= n) break;
      }
      if (ms.length >= n) starts = ms.slice(0, n);
    }
    while (starts.length < n) starts.push(cands[Math.floor(Math.random() * cands.length)]);
    if (!o.allAI && !g.mirror) starts = spreadStarts(starts, top, cands, S.startDist, gapWant);
    }
    S.gap = gapWant || 0;
    S.startGap = starts.reduce(function (m, a, i) { return starts.slice(i + 1).reduce(function (m2, b) { return Math.min(m2, dist(a.x, a.y, b.x, b.y)); }, m); }, 999);
    S.civs.forEach(function (cv, i) {
      var s = starts[i];
      ensureStartRes(s.x, s.y);
      addUnit(cv.id, 'settlers', s.x, s.y);
      addUnit(cv.id, 'warrior', s.x, s.y);
      var ex = cv.human ? D().youStart : D().start, ei;
      for (ei = 0; ei < ex[0]; ei++) addUnit(cv.id, 'settlers', s.x, s.y);
      for (ei = 0; ei < ex[1]; ei++) addUnit(cv.id, 'warrior', s.x, s.y);
      cv.start = [s.x, s.y];
      if (cv.explored) for (var ry = -3; ry <= 3; ry++) for (var rx = -3; rx <= 3; rx++) if (inb(s.x + rx, s.y + ry) && Math.abs(rx) + Math.abs(ry) <= 5) cv.explored[idx(s.x + rx, s.y + ry)] = 1;
    });
    if (g && g.mirror) for (var pk = 0; pk + 1 < S.civs.length; pk += 2) {     // the starting resources match too
      var sa = starts[pk];
      for (var my = -3; my <= 3; my++) for (var mx = -3; mx <= 3; mx++) { if (!inb(sa.x + mx, sa.y + my)) continue; var ia = idx(sa.x + mx, sa.y + my); if (g.west(ia)) S.tiles[g.mirror(ia)].sp = S.tiles[ia].sp; }
    }
    S.civs.forEach(function (cv) {
      var f = fx(cv.id);
      if (f.freeTech) { var o = researchOptions(cv); if (o.length) cv.techs[o[Math.floor(Math.random() * o.length)]] = 1; }
      if (f.charm) S.civs.forEach(function (o) { if (o !== cv) { o.att = o.att || {}; o.att[cv.id] = f.charm; } });
    });
    S.civs.forEach(function (cv) { if (!cv.human) cv.research = AI.chooseTech(cv); });
    S.barb = S.civs.length; S.civs.push(barbCiv(S.barb));
    S.landN = g.landCount; S.camps = [];
    var nv = Math.floor(g.landCount / R.BARB.villages * ({ none: 0, few: 0.5, normal: 1, many: 1.8 }[adv.huts || 'normal'])), tries = 0;
    if (S.era) advancedStart(S.era);
    S.events = adv.events || 'normal';
    var nStates = adv.cs != null && adv.cs !== 'auto' ? +adv.cs : earth ? R.CS.earthCount[earthSize(o.size)] : R.CS.count[o.size] || R.CS.count.standard;
    if (custom && custom.cs) nStates = 0;             // the map places its own city-states
    var csSpots = placeCityStates(nStates, earth ? earthSize(o.size) : null, starts, g);
    var avoid = starts.concat(csSpots);
    S.nws = []; S.nwFirst = {}; S.rels = []; S.panTaken = {};
    S.age = null; ageInit(); S.civs.forEach(function (cv) { if (isNation(cv)) cv.maxEra = eraOf(cv); });
    if (custom) mapExtras(custom);
    if (adv.nw !== 'none' && !(custom && custom.nw)) placeNaturalWonders(earth ? earthSize(o.size) : null, o.size, avoid, adv.nw);
    if (!earth) makeRegions((o.seed || 0) + S.w * 31 + S.h);
    if (custom) S.mapName = custom.name;
    firstsInit(); wreckInit(); flagInit();
    if (o.scenario) scenarioSetup(o.scenario);
    if (o.daily) S.daily = { date: o.daily, until: S.turn + R.DAILY.turns };
    if (o.weekly) S.weekly = { week: o.weekly };
    if (hot.length && !o.allAI) { S.hot = 1; S.hotCur = 0; }
    if (S.opts && S.opts.fords) placeFords();
    placeAncientDigs(Math.random);
    avoid = avoid.concat(S.nws);
    while (nv > 0 && tries++ < 3000) {
      var rt0 = randomTile(), vx = rt0[0], vy = rt0[1], vt = tile(vx, vy);
      if (T[vt.t].water || vt.pole || vt.t === 'mountains' || vt.hut || vt.nw || vt.own >= 0) continue;
      if (avoid.some(function (st) { return dist(st.x, st.y, vx, vy) < 4; })) continue;
      var close = false;
      for (var d8 = 0; d8 < 8; d8++) { var hx = vx + DIR8[d8][0], hy = vy + DIR8[d8][1]; if (inb(hx, hy) && tile(hx, hy).hut) close = true; }
      if (close) continue;
      vt.hut = 1; nv--;
    }
    // the first barbarian camps, well away from everyone's starting land
    var nc = Math.round(campCap() * 0.6);
    for (tries = 0; nc > 0 && tries < 4000; tries++) {
      var rt1 = randomTile(), cx = rt1[0], cy = rt1[1];
      if (!campSpotOK(cx, cy, 5) || g.sizes[tile(cx, cy).c] < 12) continue;
      if (starts.some(function (st) { return dist(st.x, st.y, cx, cy) < 8; }) || csSpots.some(function (st) { return dist(st.x, st.y, cx, cy) < 5; })) continue;
      addCamp(cx, cy); nc--;
    }
    updateContacts();
    monoTick();
    return S;
  }

  var TCODE = { ocean: 'o', grass: 'g', plains: 'p', desert: 'd', tundra: 't', forest: 'f', hills: 'h', mountains: 'm', jungle: 'j', swamp: 's', glacier: 'i' }, TDEC = {};
  for (var tk in TCODE) TDEC[TCODE[tk]] = tk;
  function save() {
    var tiles = S.tiles, copy;
    S.tiles = null; copy = JSON.parse(JSON.stringify(S)); S.tiles = tiles;
    var tp = { t: '', v: '', c: [], o: [], x: {} };
    tiles.forEach(function (t, i) {
      tp.t += TCODE[t.t]; tp.v += (t.v | 0) % 10; tp.c.push(t.c); tp.o.push(t.own);   // one variant digit per tile, always
      var extra = null;
      for (var k in t) if (k !== 't' && k !== 'v' && k !== 'c' && k !== 'own' && k !== 'deep' && t[k] != null && t[k] !== 0) (extra = extra || {})[k] = t[k];
      if (extra) tp.x[i] = extra;
    });
    copy.tp = tp;
    copy.civs.forEach(function (cv) { if (cv.explored) cv.explored = cv.explored.join(''); });
    return JSON.stringify(copy);
  }
  function load(str) {
    var s = JSON.parse(str);
    setTopo(s.w, s.h, s.topo === 'band');
    if (s.tp) {
      var tp = s.tp; s.tiles = [];
      if (tp.v.length !== tp.t.length) tp.v = tp.v.replace(/undefined|NaN/g, '0');      // repairs saves made before a wildfire bug was fixed
      for (var ti = 0; ti < tp.t.length; ti++) { var tl = { t: TDEC[tp.t[ti]], v: +tp.v[ti] || 0, c: tp.c[ti], own: tp.o[ti], sp: null }; var ex = tp.x[ti]; if (ex) for (var ek in ex) tl[ek] = ex[ek]; s.tiles.push(tl); }
      delete s.tp;
    }
    if (s.tiles && !s.tiles.some(function (t) { return t.deep; })) markDeep(s.tiles, s.w, s.h);
    s.civs.forEach(function (cv) {
      if (typeof cv.explored === 'string') cv.explored = cv.explored.split('').map(Number);
      cv.att = cv.att || {}; cv.ally = cv.ally || {}; cv.gov = cv.gov || 'despotism';
    });
    S = s;
    restoreCustom();
    if (S.barb == null) { S.barb = S.civs.length; S.civs.push(barbCiv(S.barb)); }
    S.nws = S.nws || []; S.nwFirst = S.nwFirst || {}; S.rels = S.rels || []; S.panTaken = S.panTaken || {};
    S.civs.forEach(function (cv) { if (isNation(cv)) { if (!cv.pers) rollPersonality(cv); if (cv.maxEra == null) cv.maxEra = eraOf(cv); } });
    S.cities.forEach(function (c) { if (c.loy == null) c.loy = 100; });
    ageInit();
    if (!S.firsts) firstsInit();
    if (!S.wrecks) S.wrecks = []; flagInit();
    S.camps = (S.camps || []).filter(function (i) { return S.tiles[i] && S.tiles[i].camp; });
    if (!S.landN) S.landN = S.tiles.filter(function (t) { return !T[t.t].water; }).length;
    S.civs.forEach(function (cv) { if (cv.cs) { cv.inf = cv.inf || {}; cv.tier = cv.tier || {}; if (cv.csAlly == null) cv.csAlly = -1; } });
    canonAll();
    if (S.opts && S.opts.borders === undefined) S.opts.borders = false;
    if (!S.opts) S.opts = { borders: false };
    S.ob = S.ob || {};
    reindex();
    if (!S.regions && S.mapType !== 'earth') makeRegions(S.w * 31 + S.h);     // saves from before regions had names
    return S;
  }

