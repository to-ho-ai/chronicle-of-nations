  /* ---------- trading maps ----------
     A nation's map is what it has explored. Giving it to another nation shows them every tile you have seen. */
  /* what a nation knows of the world, as one flag per tile. A human player's is what they have explored; a computer
     player keeps no fog, so its map is what it plausibly knows: the land around its cities and units, and where its
     explorers have been. */
  var knownMemo = { S: null, t: -1, m: {} };
  function knownTiles(cid) {
    var cv = civ(cid); if (!cv) return null;
    if (cv.explored) return cv.explored;
    if (knownMemo.S !== S || knownMemo.t !== S.turn) knownMemo = { S: S, t: S.turn, m: {} };
    if (knownMemo.m[cid]) return knownMemo.m[cid];
    var k = new Uint8Array(S.tiles.length);
    function mark(x0, y0, r) { for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) if (inb(x0 + dx, y0 + dy)) k[idx(x0 + dx, y0 + dy)] = 1; }
    citiesOf(cid).forEach(function (c) { mark(c.x, c.y, 5); });
    unitsOf(cid).forEach(function (u) { mark(u.x, u.y, 2); });
    for (var key in cv.exploredAI || {}) { var q = key.split(','); if (inb(+q[0], +q[1])) k[idx(+q[0], +q[1])] = 1; }
    return (knownMemo.m[cid] = k);
  }
  function mapGain(from, to) {
    var a = knownTiles(from), b = knownTiles(to); if (!a || !b) return 0;
    var n = 0; for (var i = 0; i < a.length; i++) if (a[i] && !b[i]) n++;
    return n;
  }
  /* what a map is worth in gold to the nation that gets it: about a gold a tile, less for big maps; a computer player,
     which keeps no fog, has less use for one */
  function mapValue(from, to) { var n = mapGain(from, to), v = Math.min(n, 60) * 0.8 + Math.max(0, n - 60) * 0.3; return Math.round(civ(to) && !civ(to).explored ? v * 0.5 : v); }
  function shareMap(from, to) {
    var a = knownTiles(from), b = civ(to); if (!a || !b) return 0;
    var n = 0;
    if (b.explored) { for (var i = 0; i < a.length; i++) if (a[i] && !b.explored[i]) { b.explored[i] = 1; n++; } }
    else { var kb = knownTiles(to); b.exploredAI = b.exploredAI || {}; for (i = 0; i < a.length; i++) if (a[i] && !kb[i]) { b.exploredAI[xOf(i) + ',' + yOf(i)] = 1; n++; } knownMemo.m[to] = null; }
    return n;
  }

  /* ---------- pillaging ---------- */
  var PILLAGE = R.PILLAGE;
  /* what a unit would pillage where it stands, or null */
  function pillageTarget(u) {
    if (!u || !isMil(u) || u.mv <= 0 || aloft(u)) return null;
    var t = tile(u.x, u.y), ow = tileOwner(u.x, u.y);
    if (ow == null || ow < 0 || ow === u.civ || cityAt(u.x, u.y)) return null;
    if (!(atWar(u.civ, ow) || isBarb(u.civ))) return null;
    if (U[u.type].kind === 'ship') return t.boats ? 'boats' : null;
    if (T[t.t].water) return null;
    for (var i = 0; i < PILLAGE.order.length; i++) { var k = PILLAGE.order[i]; if (t[k] && !(k === 'road' && t.rail)) return k; }
    return null;
  }
  function pillageName(k) { return k === 'boats' ? 'fishing boats' : R.IMPROVE[k] ? R.IMPROVE[k].name.toLowerCase() : k; }
  function pillage(u) {
    var k = pillageTarget(u); if (!k) return { err: 'There is nothing here to pillage.' };
    var t = tile(u.x, u.y), ow = tileOwner(u.x, u.y), cv = civ(u.civ), ov = civ(ow);
    t[k] = 0; if (k === 'farm') delete t.polder; t.ruin = k; if (t.jp) delete t.jp;
    var gold = Math.round((PILLAGE.gold[k] || 5) * (1 + eraOf(cv) * PILLAGE.perEra));
    if (!isBarb(u.civ)) cv.gold += gold;
    u.hp = Math.min(10, u.hp + PILLAGE.heal); u.mv = Math.max(0, u.mv - 1);
    if (ov && isNation(ov) && !isBarb(u.civ)) grieve(ow, u.civ, PILLAGE.grievance, 'pillaged their land');
    resChanged(); fxChanged();
    emit({ type: 'pillage', civ: u.civ, other: ow, x: u.x, y: u.y, quiet: !cv.human && !(ov && ov.human),
      text: (cv.barb ? 'Barbarians' : 'The ' + cv.name) + ' pillaged ' + (k === 'road' || k === 'rail' ? 'the ' : 'a ') + pillageName(k) + (ov ? ' in ' + (ov.human ? 'your land' : 'the land of the ' + ov.name) : '') + (isBarb(u.civ) ? '.' : ' (+' + gold + ' gold).') });
    return { ok: true, k: k, gold: gold };
  }

  /* ---------- tech boosts ---------- */
  /* a nation's state for checking boosts: counted once each turn */
  function boostStats(cv) {
    var cs = citiesOf(cv.id), st = { cities: cs.length, maxSize: 0, coastal: 0, mine: 0, farm: 0, road: 0, hills: 0, mil: 0, ships: 0, mounted: 0, b: {}, works: 0, wonders: 0, res: {} };
    cs.forEach(function (c) {
      st.maxSize = Math.max(st.maxSize, c.size); if (coastal(c)) st.coastal++;
      for (var k in c.b) if (c.b[k] && B[k] && !B[k].wonder) { var base = B[k].replaces || k; st.b[base] = (st.b[base] || 0) + 1; }
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (inb(c.x + dx, c.y + dy) && tile(c.x + dx, c.y + dy).t === 'hills') st.hills = 1;
    });
    var mine = {}; cs.forEach(function (c) { mine[c.id] = 1; });
    for (var i = 0; i < S.tiles.length; i++) { var t = S.tiles[i]; if (t.own == null || !mine[t.own]) continue; if (t.mine) st.mine++; if (t.farm) st.farm++; if (t.road) st.road++; var sp = spSeen(t, cv.id); if (sp) st.res[sp] = 1; }
    unitsOf(cv.id).forEach(function (u) { var D = U[u.type]; if (D.a > 0 && D.kind !== 'ship' && D.kind !== 'air') st.mil++; if (D.kind === 'ship' && D.a > 0) st.ships++; if (D.res === 'horses') st.mounted++; });
    (S.works || []).forEach(function (w) { if (mine[w.c]) st.works++; });
    for (var w in S.wonders || {}) { var wc = cityById(S.wonders[w]); if (wc && wc.civ === cv.id) st.wonders++; }
    return st;
  }
  var BOOST_TEST = {
    bronze: function (s) { return s.mine >= 1; }, masonry: function (s) { return s.hills; }, horse: function (s) { return s.res.horses; }, pottery: function (s) { return s.cities >= 2; },
    mapmaking: function (s) { return s.coastal >= 1; }, writing: function (s, cv) { return S.civs.some(function (o) { return o.cs && cv.met[o.id]; }); }, ceremonial: function (s) { return s.maxSize >= 3; },
    warriorcode: function (s) { return s.mil >= 3; }, calendar: function (s) { return s.farm >= 3; }, wheel: function (s) { return s.road >= 4; }, codeoflaws: function (s) { return s.cities >= 3; },
    currency: function (s, cv) { return nLux(cv.id) >= 1; }, iron: function (s) { return s.res.iron; }, math: function (s) { return (s.b.library || 0) >= 2; }, seafaring: function (s) { return s.coastal >= 2; },
    trade: function (s, cv) { return S.civs.filter(function (o) { return o.id !== cv.id && isNation(o) && cv.met[o.id]; }).length >= 3; }, philosophy: function (s) { return (s.b.temple || 0) >= 3; },
    astronomy: function (s) { return s.maxSize >= 6; }, construction: function (s) { return s.cities >= 4; }, engineering: function (s) { return (s.b.walls || 0) >= 2; }, drama: function (s) { return s.works >= 1; },
    literacy: function (s) { return (s.b.library || 0) >= 3; }, monarchy: function (s) { return s.mil >= 6; }, republic: function (s) { return s.cities >= 5; },
    feudalism: function (s) { return s.farm >= 6; }, banking: function (s) { return (s.b.market || 0) >= 2; }, navigation: function (s) { return s.ships >= 3; }, university: function (s) { return (s.b.library || 0) >= 4; },
    theology: function (s, cv) { return (S.rels || []).some(function (r) { return r && r.founder === cv.id; }); }, medicine: function (s) { return s.maxSize >= 10; }, architecture: function (s) { return s.wonders >= 1; },
    chivalry: function (s) { return s.mounted >= 3; }, guilds: function (s, cv) { return nLux(cv.id) >= 3; }, gunpowder: function (s) { return s.res.saltpeter; }, economics: function (s) { return (s.b.bank || 0) >= 2; },
    printingpress: function (s) { return s.works >= 3; }, theoryofgravity: function (s) { return (s.b.university || 0) >= 2; }, humanism: function (s) { return s.works >= 5; }, acoustics: function (s) { return (s.b.amphitheatre || 0) >= 2; },
    democracy: function (s) { return s.maxSize >= 12; }, railroad: function (s) { return s.road >= 15; }, explosives: function (s) { return s.mine >= 10; }, electricity: function (s) { return (s.b.harbour || 0) >= 3; },
    sanitation: function (s) { return s.maxSize >= 16; }, archaeology: function (s) { return (s.b.museum || 0) >= 1; }, industrialization: function (s) { return (s.b.workshop || 0) >= 3; }, flight: function (s) { return (s.b.factory || 0) >= 3; },
    refrigeration: function (s) { return s.farm >= 20; }, radio: function (s) { return s.works >= 8; }, computers: function (s) { return (s.b.researchlab || 0) >= 3; }, recycling: function (s) { return (s.b.factory || 0) >= 5; },
    ai: function (s) { return (s.b.researchlab || 0) >= 6; }, climateeng: function () { return climateStage() >= 2; }
  };
  function boosted(cv, id) { return !!(cv && cv.bst && cv.bst[id] != null); }
  /* what the current research costs: less if it is boosted */
  function techNeed(cv) { var c = techCost(cv); return cv.research && boosted(cv, cv.research) ? Math.round(c * (1 - R.BOOST.cut)) : c; }
  function boostTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv)) return;
      var st = null;
      for (var id in BOOST_TEST) {
        if (!TECH[id] || cv.techs[id] || boosted(cv, id) || !R.BOOSTS[id]) continue;
        st = st || boostStats(cv);
        if (!BOOST_TEST[id](st, cv)) continue;
        cv.bst = cv.bst || {}; cv.bst[id] = S.turn;
        emit({ type: 'boost', civ: cv.id, tech: id, quiet: !cv.human, text: R.BOOSTS[id].replace(/\.$/, '') + ': ' + (cv.human ? 'your' : 'the ' + cv.name + '\u2019s') + ' scholars are inspired. ' + TECH[id].name + ' will cost ' + Math.round(R.BOOST.cut * 100) + '% less.' });
      }
    });
  }
