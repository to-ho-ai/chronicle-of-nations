  /* ---------- districts ----------
     A district stands on one of its city's tiles: tile.dk = district key, tile.dc = city id; c.d = { key: tile index }. */
  var DST = R.DISTRICTS, DR = R.DISTRICT_RULES;
  function districtSlots(c) { return 1 + Math.floor((c.size - 1) / DR.per); }
  function districtCount(c) { return Object.keys(c.d || {}).length; }
  function districtSiteOK(c, k, x, y) {
    if (!inb(x, y) || (x === c.x && y === c.y)) return false;
    var t = tile(x, y);
    if (t.own !== c.id || t.dk || t.nw || t.camp || cityAt(x, y)) return false;
    if (dist(x, y, c.x, c.y) > 2) return false;
    if (DST[k].water) {
      if (!T[t.t].water) return false;
      return DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && !isWater(X, Y); });
    }
    return !T[t.t].water && t.t !== 'mountains' && t.t !== 'glacier';
  }
  function districtSites(c, k) {
    var out = [];
    RAD.forEach(function (d) { var x = c.x + d[0], y = c.y + d[1]; if (districtSiteOK(c, k, x, y)) out.push([x, y]); });
    return out;
  }
  /* the adjacency bonus district k would get at (x, y) for city c: { v, parts: [[label, amount]] } */
  function districtAdj(c, k, x, y) {
    var A = DST[k].adj || {}, parts = {}, v = 0;
    function add(lbl, n) { if (!n) return; parts[lbl] = (parts[lbl] || 0) + n; v += n; }
    var t0 = tile(x, y);
    if (A.river && t0.river) add('river', A.river);
    var riverDone = !!t0.river;
    DIR8.forEach(function (d) {
      var X = x + d[0], Y = y + d[1]; if (!inb(X, Y)) return;
      var t = tile(X, Y);
      if (A[t.t]) add(T[t.t].name ? T[t.t].name.toLowerCase() : t.t, A[t.t]);
      if (A.river && t.river && !riverDone) { add('river', A.river); riverDone = true; }
      if (A.mine && t.mine) add('mines', A.mine);
      if (A.nw && t.nw) add('natural wonder', A.nw);
      if (A.district && t.dk) add('districts', A.district);
      if (A.port && t.dk === 'port') add('port', A.port);
      if (A.seaRes && T[t.t].water && t.sp) add('sea resources', A.seaRes);
      if (X === c.x && Y === c.y) {
        if (A.center) add('city centre', A.center);
        if (A.wonder) { var w = 0; for (var b in c.b) if (B[b] && B[b].wonder) w++; add('wonders', A.wonder * w); }
      }
    });
    return { v: v, parts: Object.keys(parts).map(function (p) { return [p, parts[p]]; }) };
  }
  function districtValue(c, k, x, y) { return DST[k].y ? DR.base + Math.floor(districtAdj(c, k, x, y).v) : 0; }
  function bestDistrictSite(c, k) {
    var best = null, bv = -1;
    districtSites(c, k).forEach(function (p) {
      var v = districtAdj(c, k, p[0], p[1]).v - tileWorth(p[0], p[1], c) * 0.35;
      if (v > bv) { bv = v; best = p; }
    });
    return best;
  }
  function tileWorth(x, y, c) { var yy = tileYield(x, y, c); return yy.f * 1.5 + yy.p * 1.2 + yy.t; }
  function placeDistrict(c, k, x, y) {
    var t = tile(x, y);
    t.dk = k; t.dc = c.id; t.farm = 0; t.mine = 0;
    c.d = c.d || {}; c.d[k] = idx(x, y); c.dplan = null;
    assign(c);
  }
  /* the yields of all of a city's districts: { sci, gold, prod, faith, cul } */
  function districtYield(c) {
    var o = { sci: 0, gold: 0, prod: 0, faith: 0, cul: 0 };
    if (!c.d) return o;
    for (var k in c.d) {
      var i = c.d[k], y = DST[k].y; if (!y) continue;
      o[y] += districtValue(c, k, xOf(i), yOf(i));
    }
    return o;
  }
  function hasDistrict(c, k) { return !!(c.d && c.d[k] != null); }
  function clearDistricts(c) {
    if (!c.d) return;
    for (var k in c.d) { var t = S.tiles[c.d[k]]; if (t && t.dc === c.id) { t.dk = null; t.dc = null; } }
    c.d = {};
  }

  /* ---------- Great Works and tourism ----------
     S.works = [{ id, k: 'writing' | 'art' | 'music', title, by, civ, t, c: city id }]; cv.tour = { civ id: visitors }. */
  var WK = R.WORKS, TOUR = R.TOURISM;
  function slotsOf(c) {
    var o = { writing: 0, art: 0, music: 0, artifact: 0, any: 0 };
    for (var k in c.b) { var key = R.SLOTS[k] ? k : B[k] && B[k].replaces && R.SLOTS[B[k].replaces] ? B[k].replaces : null; if (!key) continue; var sl = R.SLOTS[key]; for (var q in sl) o[q] += sl[q]; }
    return o;
  }
  function worksIn(c) { return (S.works || []).filter(function (w) { return w.c === c.id; }); }
  /* can city c take another work of kind k? */
  function workRoom(c, k) {
    var sl = slotsOf(c), ws = worksIn(c), used = { writing: 0, art: 0, music: 0, artifact: 0 };
    ws.forEach(function (w) { used[w.k]++; });
    var spill = 0; ['writing', 'art', 'music', 'artifact'].forEach(function (q) { spill += Math.max(0, used[q] - sl[q]); });   // works beyond their own slots sit in 'any' slots
    return used[k] < sl[k] || spill < sl.any;
  }
  function totalSlots(c) { var sl = slotsOf(c); return sl.writing + sl.art + sl.music + sl.artifact + sl.any; }
  var TITLE = {
    writing: [['The', 'Chronicle of', 'Song of', 'Book of', 'Tale of', 'Letters from', 'Meditations on', 'Odes to'], ['the River', 'the Long Winter', 'Kings', 'the Sea', 'Twelve Cities', 'the Stars', 'Exile', 'the Harvest', 'Mountains', 'the Last Battle']],
    art: [['Portrait of', 'View of', 'The', 'Dawn over', 'Storm at', 'Market Day in', 'Garden at', 'Night in'], ['{city}', 'a Young Scholar', 'the Harbour', 'the Hills', '{city}', 'the Old Bridge', 'the Temple', '{city}']],
    music: [['Symphony of', 'Hymn to', 'Sonata for', 'Requiem for', 'Dances of', 'Nocturne in', 'Mass for', 'Songs of'], ['the Morning', '{city}', 'the Sea', 'Spring', 'the Fallen', 'Twelve Strings', '{city}', 'Peace']]
  };
  function makeTitle(k, c) {
    var T0 = TITLE[k], a = T0[0][Math.floor(Math.random() * T0[0].length)], b = T0[1][Math.floor(Math.random() * T0[1].length)].replace('{city}', c.name);
    return a === 'The' ? 'The ' + b.replace(/^the /, '').replace(/^(.)/, function (m) { return m.toUpperCase(); }) : a + ' ' + b;
  }
  function createWork(u, c) {
    var k = U[u.type].work; if (!k) return { err: 'Only Great Writers, Artists and Musicians create Great Works.' };
    if (!c || c.civ !== u.civ) return { err: 'Go to one of your cities.' };
    if (!workRoom(c, k)) return { err: c.name + ' has no free slot for a ' + WK[k].name + '.' };
    S.works = S.works || []; S.wkN = (S.wkN || 0) + 1;
    var real = realWorkTitle(u.nick), w = { id: S.wkN, k: k, title: real || makeTitle(k, c), by: civ(u.civ).name, civ: u.civ, t: S.turn, c: c.id };
    if (u.nick) w.person = u.nick; if (real) w.real = 1;
    w.era = eraOf(civ(u.civ)); S.works.push(w);
    moment(u.civ, 'work', 1, 'Created ' + w.title);
    return { ok: true, work: w };
  }
  /* museum themes in city c: sets of R.THEME.n works of one era, or of one nation */
  function themesIn(c) {
    var ws = worksIn(c), n = R.THEME.n, byEra = {}, byNat = {}, eraSets = [], natSets = [];
    ws.forEach(function (w) { if (w.era != null) (byEra[w.era] = byEra[w.era] || []).push(w); var nat = w.civ; if (nat != null) (byNat[nat] = byNat[nat] || []).push(w); });
    for (var e in byEra) for (var i = 0; i + n <= byEra[e].length; i += n) eraSets.push({ kind: 'era', era: +e, works: byEra[e].slice(i, i + n) });
    for (var k in byNat) for (var j = 0; j + n <= byNat[k].length; j += n) natSets.push({ kind: 'nation', civ: +k, works: byNat[k].slice(j, j + n) });
    return eraSets.length >= natSets.length ? eraSets : natSets;
  }
  function themeName(t) { return t.kind === 'era' ? 'Three works of the ' + R.ERAS[t.era] + ' era' : 'Three works of the ' + (civ(t.civ) ? civ(t.civ).name : 'same people'); }
  function cityTourism(c) {
    var v = themesIn(c).length * R.THEME.tour + (c.gamesTour && c.gamesTour > S.turn ? R.GAMES.hostTour : 0);
    worksIn(c).forEach(function (w) { v += WK[w.k].tour; });
    for (var b in c.b) if (B[b] && B[b].wonder) v += TOUR.wonder;
    (S.nws || []).forEach(function (n) { if (tile(n.x, n.y).own === c.id) v += TOUR.nw; });
    v += resortTour(c) + mshipTour(c);
    return v;
  }
  function tourismOf(cid) {
    var cv = civ(cid), v = 0;
    citiesOf(cid).forEach(function (c) { v += cityTourism(c) * (hasB(c, 'broadcast') ? 1.5 : 1); });
    if (S.corps) v += corpTourism(cid);
    var m = 1; for (var t in TOUR.techs) if (cv.techs[t]) m += TOUR.techs[t];
    if (hasWonder(cid, 'internet')) m += TOUR.internet;
    return Math.round(v * m * TOUR.era[Math.min(TOUR.era.length - 1, eraOf(cv))]);
  }
  /* what makes a's tourism go further in b: { m, parts } */
  function tourMods(a, b) {
    var m = 1, parts = [];
    if (tradeLinks(a, b)) { m += TOUR.mods.route; parts.push('trade routes'); }
    var ra = mainRel(a), rb = mainRel(b); if (ra != null && ra === rb) { m += TOUR.mods.faith; parts.push('shared faith'); }
    if (allied(a, b)) { m += TOUR.mods.ally; parts.push('alliance'); }
    return { m: m, parts: parts };
  }
  function visitors(a, b) { return Math.round(((civ(a).tour || {})[b]) || 0); }
  function domestic(b) { return Math.round(Math.max((civ(b).culture || 0) * TOUR.domestic, S.turn * TOUR.floor)); }
  function dominant(a, b) { return visitors(a, b) > domestic(b); }
  function tourismTick() {
    if (TOUR.hold) cultureHoldTick();
    var alive = S.civs.filter(function (o) { return isNation(o) && o.alive; });
    alive.forEach(function (cv) {
      var T0 = tourismOf(cv.id); cv.tpt = T0; if (!T0) return;
      cv.tour = cv.tour || {};
      alive.forEach(function (o) {
        if (o === cv || !cv.met[o.id] || atWar(cv.id, o.id)) return;
        var was = dominant(cv.id, o.id);
        cv.tour[o.id] = (cv.tour[o.id] || 0) + T0 * tourMods(cv.id, o.id).m;
        if (!was && dominant(cv.id, o.id)) {
          moment(cv.id, 'dominance', 2, 'Became culturally dominant over the ' + o.name);
          emit({ type: 'dominance', civ: cv.id, other: o.id, text: 'The culture of the ' + cv.name + ' now dominates the ' + o.name + '.', quiet: !cv.human && !o.human });
        }
      });
    });
  }
  /* a nation that dominates every other living nation it has met, and has met them all */
  /* a culture victory needs dominance over every other nation from the Modern era, held for TOUR.hold turns */
  function cultureLeads() {
    var alive = S.civs.filter(function (o) { return isNation(o) && o.alive; });
    if (alive.length < 2) return [];
    return alive.filter(function (cv) { return eraOf(cv) >= TOUR.winEra && alive.every(function (o) { return o === cv || dominant(cv.id, o.id); }); });
  }
  function cultureHoldTick() {
    var leads = cultureLeads(); S.culHold = S.culHold || {};
    Object.keys(S.culHold).forEach(function (k) { if (!leads.some(function (c) { return c.id === +k; })) delete S.culHold[k]; });
    leads.forEach(function (cv) {
      var n = S.culHold[cv.id] = (S.culHold[cv.id] || 0) + 1;
      if (n === 1) emit({ type: 'culturewin', civ: cv.id, text: 'The culture of the ' + cv.name + ' now dominates every nation on Earth. If it holds for ' + (TOUR.hold || 10) + ' turns, they win a culture victory.' });
    });
  }
  function cultureWinner() {
    var hold = TOUR.hold || 0;
    return cultureLeads().filter(function (cv) { return !hold || ((S.culHold || {})[cv.id] || 0) >= hold; })[0] || null;
  }

