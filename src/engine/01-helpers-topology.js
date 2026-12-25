  /* ---------- helpers ---------- */
  function mulberry(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var CHRON = { games: 1, census: 1, summit: 1, settled: 1, partisans: 1, conference: 1, path: 1, voyage: 1, memorial: 1, moon: 1, nickname: 1, battle: 1, historic: 1, independence: 1, dmzbroken: 1, coalition: 1, pact: 1, nuke: 1, civilwar: 1, succession: 1, disaster: 1, corp: 1, vassal: 1, monopoly: 1, age: 1, agestart: 1, congress: 1, religion: 1, nwfound: 1, liberated: 1, disaster: 1, wonder: 1, captured: 1, razed: 1, elim: 1, war: 1, peace: 1, alliance: 1, flip: 1, unvote: 1, warming: 1, space: 1, golden: 1, great: 1, gov: 1 };
  function emit(e) {
    e.turn = S.turn;
    if (S.age) momentOf(e);
    if (e.type === 'razed' || e.type === 'nuke' || e.type === 'liberated') deedsFromEvent(e);
    if (e.type === 'captured') livingFromEvent(e);
    if (e.type === 'combat') battleFromEvent(e);
    letterNote(e); recCombat(e);
    if (e.type === 'captured' || e.type === 'sacked' || e.type === 'razed' || e.type === 'combat') scarsFromEvent(e);
    S.log.push(e); if (S.log.length > 150) S.log.shift();
    if (HIST_TYPES[e.type] && e.other != null && e.civ != null) histAdd(e.civ, e.other, e.text, e.type);
    if (CHRON[e.type] && !e.quiet || e.type === 'wonder' || e.type === 'space' && !e.quiet) { S.chron = S.chron || []; S.chron.push({ t: S.turn, type: e.type, text: e.text, x: e.x, y: e.y, civ: e.civ }); if (S.chron.length > 800) S.chron.shift(); }
    storyOf(e);
    for (var i = 0; i < listeners.length; i++) listeners[i](e);
  }
  /* the player's own story, for the end-of-game timeline: S.story = [{ t, type, text, x, y, k }] */
  var STORY = { voyage: 1, memorial: 1, moon: 1, nickname: 1, historic: 1, city: 1, wonder: 1, war: 1, peace: 1, captured: 1, razed: 1, age: 1, great: 1, religion: 1, gov: 1, vassal: 1, artifact: 1, monopoly: 1, alliance: 1, contact: 1, elim: 1, nwfound: 1, space: 1, era: 1, golden: 1 };
  function storyOf(e) {
    if (!STORY[e.type] || !S.civs) return;
    var hu = -1; for (var i = 0; i < S.civs.length; i++) if (S.civs[i].human) { hu = i; break; }
    if (hu < 0) return;
    var mine = e.civ === hu, them = e.other === hu;
    if (!mine && !them && !(e.type === 'elim' && civ(hu).met[e.civ])) return;
    if (e.type === 'religion' && !e.city) return;
    if (e.type === 'golden' && !/begins/.test(e.text || '')) return;
    if (e.type === 'city' && mine) { S.storyCities = (S.storyCities || 0) + 1; if (S.storyCities > 6 && S.storyCities % 5) return; }
    if (e.type === 'contact' && (S.storyContacts = (S.storyContacts || 0) + 1) > 8) return;
    S.story = S.story || [];
    var txt = mine && e.you ? e.you : e.text;
    S.story.push({ t: S.turn, type: e.type, text: txt, x: e.x, y: e.y, k: e.kind || (e.win != null ? (e.win ? 'win' : 'loss') : e.free ? 'free' : mine ? 'me' : 'them') });
    if (S.story.length > 400) S.story.shift();
  }
  /* ---------- topology ----------
     Old worlds are a flat square of w x h tiles (drawn as a diamond). Globe worlds ("band") wrap east to west:
     the tiles lie in S.h rows (r = x + y, north to south) of S.w columns each, and (x, y) is the same place as
     (x + S.w, y - S.w). Units and cities keep canonical coordinates (canon); any other form is fine to look up. */
  var TP = { band: false, w: 1, h: 1 };
  function setTopo(w, h, band) { TP.band = !!band; TP.w = w; TP.h = h; }
  function idx(x, y) {
    if (!TP.band) return y * TP.w + x;
    var r = x + y, c = ((x - y - (r & 1)) / 2) % TP.w; if (c < 0) c += TP.w;
    return r * TP.w + c;
  }
  function inb(x, y) { if (!TP.band) return x >= 0 && y >= 0 && x < TP.w && y < TP.h; var r = x + y; return r >= 0 && r < TP.h; }
  function xOf(i) { if (!TP.band) return i % TP.w; var r = (i / TP.w) | 0; return (r + 2 * (i % TP.w) + (r & 1)) / 2; }
  function yOf(i) { if (!TP.band) return (i / TP.w) | 0; var r = (i / TP.w) | 0; return (r - 2 * (i % TP.w) - (r & 1)) / 2; }
  function canon(x, y) { var i = idx(x, y); return [xOf(i), yOf(i)]; }
  function tile(x, y) { return S.tiles[idx(x, y)]; }
  function dist(x1, y1, x2, y2) {
    var dx = x1 - x2, dy = y1 - y2;
    if (TP.band) { var k = Math.round((dy - dx) / (2 * TP.w)); dx += k * TP.w; dy -= k * TP.w; }
    return Math.max(Math.abs(dx), Math.abs(dy));
  }
  /* latitude from -1 (north) to 1 (south), and how far east a tile lies (0 to 1) */
  function latOf(x, y) { return TP.band ? (x + y) / Math.max(1, TP.h - 1) * 2 - 1 : y / Math.max(1, TP.h - 1) * 2 - 1; }
  function eastOf(x, y) { if (!TP.band) return x / Math.max(1, TP.w - 1); var i = idx(x, y), r = (i / TP.w) | 0; return ((i % TP.w) + (r & 1) * 0.5) / TP.w; }
  /* the rows at the very top and bottom of a globe are polar ice */
  function isPole(x, y) { if (!TP.band) return false; var r = x + y; return r <= 0 || r >= TP.h - 1; }
  /* keep every unit, city and landmark in canonical coordinates on a globe */
  function canonAll() {
    if (!TP.band || !S) return;
    UV++; [S.units, S.cities, S.nws || []].forEach(function (l) { l.forEach(function (o) { var i = idx(o.x, o.y), X = xOf(i), Y = yOf(i); if (X !== o.x || Y !== o.y) { o.x = X; o.y = Y; } }); });
  }
  function randomTile() { var i = Math.floor(Math.random() * TP.w * TP.h); return [xOf(i), yOf(i)]; }
  function civ(id) { return S.civs[id]; }
  function isWater(x, y) { return T[tile(x, y).t].water; }
  function reindex() { cmap = {}; S.cities.forEach(function (c) { cmap[c.id] = c; }); }
  function cityById(id) { return cmap[id] || null; }
  function cityAt(x, y) { var t = tile(x, y); var c = t.own >= 0 ? cmap[t.own] : null; if (!c) return null; if (TP.band) return idx(c.x, c.y) === idx(x, y) ? c : null; return c.x === x && c.y === y ? c : null; }
  /* units by tile and by id, rebuilt only when units move, appear or go (UV counts those changes) */
  var UV = 1, UIX = { v: 0, arr: null, n: -1, at: null, id: null };
  function touchUnits() { UV++; }
  function unitIndex() {
    var us = S.units;
    if (UIX.v === UV && UIX.arr === us && UIX.n === us.length) return UIX;
    var at = new Map(), byId = new Map();
    for (var i = 0; i < us.length; i++) { var u = us[i], k = idx(u.x, u.y), l = at.get(k); if (l) l.push(u); else at.set(k, [u]); byId.set(u.id, u); }
    UIX = { v: UV, arr: us, n: us.length, at: at, id: byId };
    return UIX;
  }
  /* move a unit and keep the index up to date in place, rather than rebuilding it for every step */
  function uixLive() { return UIX.v === UV && UIX.arr === S.units && UIX.n === S.units.length; }
  function uixDrop(u) { var k = idx(u.x, u.y), l = UIX.at.get(k); if (!l) return; var j = l.indexOf(u); if (j >= 0) l.splice(j, 1); if (!l.length) UIX.at.delete(k); }
  function uixPut(u) { var k = idx(u.x, u.y), l = UIX.at.get(k); if (l) l.push(u); else UIX.at.set(k, [u]); }
  function relocate(u, x, y) {
    var live = uixLive();
    if (live) uixDrop(u);
    u.x = x; u.y = y; UV++;
    if (S.twist && S.tiles[idx(x, y)].barrow) barrowClear(u);
    if (S.firsts && S.firsts.open) firstsMove(u, x, y);
    if (live) { uixPut(u); UIX.v = UV; }
  }
  function unitsAt(x, y) { var l = unitIndex().at.get(idx(x, y)); return l ? l.slice() : []; }
  function citiesOf(cid) { return S.cities.filter(function (c) { return c.civ === cid; }); }
  function unitsOf(cid) { return S.units.filter(function (u) { return u.civ === cid; }); }
  function tileOwner(x, y) { var o = tile(x, y).own; if (o < 0) return -1; var c = cmap[o]; return c ? c.civ : -1; }
  function knows(cv, tech) { return !tech || !!cv.techs[tech]; }
  function eraOf(cv) { var e = 0; for (var k in cv.techs) if (TECH[k] && TECH[k].era > e) e = TECH[k].era; return e; }
  function hasWonder(cid, w) { var c = S.wonders[w] != null ? cmap[S.wonders[w]] : null; return !!(c && c.civ === cid); }
  /* does the city have building k (or a unique building that replaces it)? */
  function hasB(c, k) { if (c.b[k]) return true; for (var x in c.b) if (B[x] && B[x].replaces === k) return true; return false; }
  /* the nation's own version of a unit or building (its unique one if it has one) */
  function ownU(cid, id) { var cv = S.civs[cid]; if (!cv || cv.ci < 0) return id; var t = R.CIVS[cv.ci]; return t && t.uu && U[t.uu] && U[t.uu].replaces === id ? t.uu : id; }
  function ownB(cid, id) { var cv = S.civs[cid]; if (!cv || cv.ci < 0) return id; var t = R.CIVS[cv.ci]; return t && t.ub && B[t.ub] && B[t.ub].replaces === id ? t.ub : id; }
  function hasWalls(c) { return hasB(c, 'walls') || (hasWonder(c.civ, 'greatwall') && !civ(c.civ).techs.metallurgy); }
  function wallMul(c) { var m = 0; for (var k in c.b) if (B[k] && B[k].def > m) m = B[k].def; if (!m && hasWalls(c)) m = 2; return m || 1; }
  function isMil(u) { return U[u.type].a > 0; }
  function isShip(u) { return U[u.type].kind === 'ship'; }
  function isBarb(cid) { return !!(S.civs[cid] && S.civs[cid].barb); }
  function isCS(cid) { return !!(S.civs[cid] && S.civs[cid].cs); }
  function isNation(cv) { return !!cv && !cv.barb && !cv.cs; }
  /* "the Romans" / "Venice": city-states go by the city's name */
  function nm(cv) { return cv.cs ? cv.name : 'the ' + cv.name; }
  function Nm(cv) { var s = nm(cv); return s.charAt(0).toUpperCase() + s.slice(1); }
  function govOf(cv) { return R.GOVS[cv.gov || 'despotism'] || R.GOVS.despotism; }
  function barbCiv(id) {
    return { id: id, ci: -1, name: 'Barbarians', land: 'the wilds', leader: 'a barbarian chieftain', color: '#2a2522', human: false, barb: true,
             gold: 0, beakers: 0, research: null, techs: {}, sci: 0, lux: 0, alive: true, explored: null, war: {}, met: {}, att: {}, ally: {},
             nameIdx: 0, aggr: 1, lastNet: 0, lastSci: 0, gov: 'despotism' };
  }
  /* a nation's unique-ability effects */
  /* A nation's effects: its trait, plus the unique bonus of each city-state it is the ally of, plus its policy cards.
     Cost factors (below 1 = cheaper) multiply; everything else adds. Cached until something changes (S.fxGen). */
  var FX_MUL = { unitCost: 1, caravanCost: 1, settlerCost: 1, workerCost: 1, upgradeCost: 1, missionaryCost: 1, bldCost: 1 };
  var fxCache = {};
  function fxBase(cv) { var t = R.CIVS[cv.ci]; return (t && t.ability && t.ability.fx) || {}; }
  function fxMerge(o, add) { for (var k in add) { var v = add[k]; if (FX_MUL[k]) o[k] = (o[k] || 1) * v; else if (typeof v === 'number') o[k] = (o[k] || 0) + v; else o[k] = v; } }
  function fx(cid) {
    var cv = S.civs[cid]; if (!cv || cv.barb || cv.ci < 0) return {};
    var c0 = fxCache[cid];
    if (c0 && c0.S === S && c0.g === (S.fxGen || 0)) return c0.v;
    var o = {}; fxMerge(o, fxBase(cv));
    for (var i = 0; i < S.civs.length; i++) { var cs = S.civs[i]; if (cs.cs && cs.alive && cs.csAlly === cid) fxMerge(o, R.CITY_STATES[cs.cs.t].fx || {}); }
    polList(cv).forEach(function (id) { fxMerge(o, R.POLICIES[id].fx); });
    if (cv.pantheon && R.RELIGION.PANTHEONS[cv.pantheon]) fxMerge(o, R.RELIGION.PANTHEONS[cv.pantheon].fx);
    if (isNation(cv)) {
      var ak = ageKind(cv); if (R.AGES.KINDS[ak].fx) fxMerge(o, R.AGES.KINDS[ak].fx);
      if (ak === 'golden' || ak === 'heroic') (cv.ded || []).forEach(function (d) { if (R.AGES.DEDICATIONS[d]) fxMerge(o, R.AGES.DEDICATIONS[d].fx); });
      if (ak === 'dark' && R.AGES.DARK[cv.darkCard]) fxMerge(o, R.AGES.DARK[cv.darkCard].fx);
      if (S.wc) (S.wc.active || []).forEach(function (r) {
        var RR = R.CONGRESS.RESOLUTIONS[r.id]; if (!RR) return;
        if (RR.fx) fxMerge(o, RR.fx);
        if (r.id === 'worldrel' && S.rels && S.rels[r.target] && S.rels[r.target].founder === cid) fxMerge(o, { content: 1 });
      });
    }
    if (isNation(cv)) { monopolyFx(o, cid); heirFx(o, cv); }
    for (var tb in R.TECH_BONUS) if (cv.techs[tb]) fxMerge(o, R.TECH_BONUS[tb].fx);
    // wonders with a nation-wide bonus, while their owner holds them and has not outgrown them
    for (var wd in S.wonders) { var wb = B[wd]; if (wb && wb.fx && hasWonder(cid, wd) && !(wb.obs && cv.techs[wb.obs])) fxMerge(o, wb.fx); }
    var alt = altOf(cv); if (alt && alt.trait.fx) fxMerge(o, alt.trait.fx);       // an alternative leader's trait
    else if (R.LEADER_TRAITS[cv.name] && !cv.cust) fxMerge(o, R.LEADER_TRAITS[cv.name].fx);     // or the usual leader's
    var gvx = R.GOVS[cv.gov]; if (gvx && gvx.fx) fxMerge(o, gvx.fx);               // the government's own character
    if (cv.rpact && cv.rpact.until > S.turn) fxMerge(o, { sciMul: 0.1 });            // a research pact from a summit
    if (S.twist && S.twist.k === 'machine' && S.twist.owner === cid && !S.twist.off && !S.twist.core) fxMerge(o, { sciMul: R.TWIST.machine.sci });   // the artificial mind
    for (var ci2 = 0; ci2 < S.cities.length; ci2++) { var cc = S.cities[ci2]; if (cc.civ !== cid) continue; for (var nb in cc.b) { var nbb = B[nb]; if (nbb && nbb.national && nbb.fx) fxMerge(o, nbb.fx); } }      // national projects with a nation-wide effect
    fxCache[cid] = { S: S, g: S.fxGen || 0, v: o };
    return o;
  }
  function fxChanged() { S.fxGen = (S.fxGen || 0) + 1; }
  /* the policy cards a nation has in play */
  function polList(cv) { var out = []; if (cv.pol) for (var k in cv.pol) (cv.pol[k] || []).forEach(function (id) { if (R.POLICIES && R.POLICIES[id]) out.push(id); }); return out; }
  /* natural wonders inside a city's borders add their culture to it */
