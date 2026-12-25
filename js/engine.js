/* Chronicle of Nations — engine.js
   Game state and rules. No DOM, no drawing: render.js and ui.js read this state.
   Built from the parts in src/engine/ by tools/build.js: edit those, then run  node tools/build.js
*/
var Engine = (function () {
  'use strict';
  var R = RULES, T = R.TERRAIN, U = R.UNITS, B = R.BUILDINGS;
  // unique buildings carry the culture of the building they replace; wonders without a value get the default
  for (var bk in B) { if (B[bk].replaces && B[bk].cult == null) B[bk].cult = B[B[bk].replaces].cult || 0; if (B[bk].wonder && B[bk].cult == null) B[bk].cult = R.CULTURE.wonder; }
  var TECH = {};
  R.TECHS.forEach(function (t) { TECH[t.id] = t; });

  var S = null;            // the whole game state (serialisable)
  var cmap = {};           // city id -> city (rebuilt, not saved)
  var listeners = [];

  var DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
  var RAD = [];            // city work radius: 21-tile "fat cross"
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
    RAD.push([dx, dy]);
  }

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
  /* ---------- religion ----------
     S.rels[i] = { id, name, glyph, color, founder, holy (city id), fb (founder belief), fl: [follower beliefs], n, nf }.
     Each city has c.rel (the religion it follows, or none) and c.fp = { religion: pressure }. */
  var RL = R.RELIGION;
  function relB(c, b) { if (c.rel == null || !S.rels) return false; var r = S.rels[c.rel]; return !!r && r.fl.indexOf(b) >= 0; }
  function relMax() { return Math.min(RL.maxFor(S.civs.filter(function (o) { return isNation(o); }).length), RL.NAMES.length, Object.keys(RL.FOUNDER).length, Object.keys(RL.FOLLOWER).length); }
  function faithYield(c) {
    var cv = civ(c.civ); if (!isNation(cv)) return 0;
    var f = bSum(c, 'faith'), F = fx(c.civ);
    if (F.templeFaith && hasB(c, 'temple')) f += F.templeFaith;
    if ((S.rels || []).some(function (r) { return r.holy === c.id; })) f += RL.holyFaith;
    var nwf = 0; (S.nws || []).forEach(function (w) { if (tile(w.x, w.y).own === c.id) nwf += RL.nwFaith + (F.nwFaith || 0); }); f += nwf;
    if (c.focus === 'faith') f += 2;
    f += (F.cityFaith || 0) + nwCityPow(c, 'faith') + nwNear(c, 'faith') + gvrF(c, 'faith') + (c.d ? districtYield(c).faith : 0);
    if (c.rel != null && wcActive('worldrel').some(function (r) { return r.target === c.rel; })) f += 1;
    if (F.peakFaith && DIR8.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return inb(X, Y) && tile(X, Y).t === 'mountains'; })) f += F.peakFaith;
    return f;
  }
  function prophetCost(cv) { return Math.round(RL.prophet * Math.pow(RL.growth, cv.prophets || 0)); }
  function missionaryCost(cv) { return Math.round((RL.missionary + RL.missionaryEra * eraOf(cv)) * (fx(cv.id).missionaryCost || 1)); }
  function freePantheons() { return Object.keys(RL.PANTHEONS).filter(function (k) { return S.panTaken[k] == null; }); }
  function freeNames() { return RL.NAMES.filter(function (n) { return !S.rels.some(function (r) { return r.name === n.name; }); }); }
  function freeBeliefs(kind) { var all = RL[kind === 'fb' ? 'FOUNDER' : 'FOLLOWER']; return Object.keys(all).filter(function (k) { return !S.rels.some(function (r) { return kind === 'fb' ? r.fb === k : r.fl.indexOf(k) >= 0; }); }); }
  /* a pantheon to pick, or a Great Prophet born, as faith piles up */
  function faithMilestones(cv) {
    if (!cv.pantheon && cv.faith >= RL.pantheon && freePantheons().length) {
      if (!cv.human) AI.choosePantheon(cv);
      else if (!cv.panAsk) { cv.panAsk = S.turn; emit({ type: 'pantheon', civ: cv.id, quiet: true, text: 'Your people are ready to adopt a pantheon.' }); }
    }
    var cost = prophetCost(cv);
    if (cv.faith >= cost && (cv.rel != null ? S.rels[cv.rel].founder === cv.id : S.rels.length < relMax())) {
      var cs = citiesOf(cv.id); if (!cs.length) return;
      var home = cs.slice().sort(function (a, b) { return faithYield(b) - faithYield(a) || b.size - a.size; })[0];
      cv.faith -= cost; cv.prophets = (cv.prophets || 0) + 1;
      var u = addUnit(cv.id, 'gprophet', home.x, home.y); u.home = home.id; var pnm = gpName(cv, 'gprophet'); if (pnm) u.nick = pnm;
      emit({ type: 'great', civ: cv.id, unit: u.id, x: home.x, y: home.y, city: home.id, quiet: !cv.human, text: (pnm ? pnm + ', a Great Prophet, has appeared in ' : 'A Great Prophet has appeared in ') + home.name + '!' + (cv.rel == null ? ' Bring them to one of your cities to found a religion.' : '') });
    }
  }
  function choosePantheon(cid, k) {
    var cv = civ(cid), P = RL.PANTHEONS[k];
    if (!P) return { err: 'No such belief.' };
    if (cv.pantheon) return { err: 'You already have a pantheon.' };
    if (S.panTaken[k] != null) return { err: P.name + ' is already worshipped by the ' + civ(S.panTaken[k]).name + '.' };
    if ((cv.faith || 0) < RL.pantheon) return { err: 'You need ' + RL.pantheon + ' faith.' };
    cv.faith -= RL.pantheon; cv.pantheon = k; S.panTaken[k] = cid; fxChanged();
    emit({ type: 'pantheonfound', civ: cid, quiet: !cv.human, text: Nm(cv) + ' adopted a pantheon: ' + P.name + '.', you: 'Your people adopt a pantheon: ' + P.name + '. ' + P.desc });
    return { ok: true };
  }
  /* founding needs a Great Prophet standing in one of your cities */
  function canFoundReligion(u) {
    var cv = civ(u.civ), c = cityAt(u.x, u.y);
    if (U[u.type].gp !== 'faith') return 'Only a Great Prophet can found a religion.';
    if (cv.rel != null) return 'Your people already have a religion.';
    if (S.rels.length >= relMax()) return 'The world has all the religions it will have.';
    if (!c || c.civ !== u.civ) return 'The prophet must be in one of your cities.';
    if (S.rels.some(function (r) { return r.holy === c.id; })) return c.name + ' is already a holy city.';
    return null;
  }
  function foundReligion(u, o) {
    var why = canFoundReligion(u); if (why) return { err: why };
    var cv = civ(u.civ), c = cityAt(u.x, u.y);
    var tpl = RL.NAMES.filter(function (n) { return n.name === o.name; })[0];
    var name = String(o.custom || o.name || '').trim().slice(0, 28);
    if (!name) return { err: 'Give your religion a name.' };
    if (S.rels.some(function (r) { return r.name.toLowerCase() === name.toLowerCase(); })) return { err: name + ' has already been founded.' };
    if (freeBeliefs('fb').indexOf(o.fb) < 0) return { err: 'Choose a founder belief no one else has.' };
    if (freeBeliefs('fl').indexOf(o.fl) < 0) return { err: 'Choose a follower belief no one else has.' };
    var look = tpl || RL.NAMES[(o.look != null ? o.look : S.rels.length) % RL.NAMES.length];
    var r = { id: S.rels.length, name: name, glyph: look.glyph, color: look.color, founder: cv.id, holy: c.id, fb: o.fb, fl: [o.fl], at: S.turn, n: 1, nf: 0 };
    S.rels.push(r); cv.rel = r.id;
    c.rel = r.id; c.fp = {}; c.fp[r.id] = 100;
    removeUnit(u);
    emit({ type: 'religion', civ: cv.id, x: c.x, y: c.y, city: c.id, rel: r.id, text: Nm(cv) + ' founded ' + name + ' in ' + c.name + '.', you: 'You have founded ' + name + '! ' + c.name + ' is its holy city.' });
    return { ok: true, rel: r.id };
  }
  function canEnhance(u) {
    var cv = civ(u.civ), r = cv.rel != null ? S.rels[cv.rel] : null;
    if (U[u.type].gp !== 'faith') return 'Only a Great Prophet can do that.';
    if (!r || r.founder !== cv.id) return 'You have not founded a religion.';
    if (r.fl.length >= 2) return r.name + ' already has all its beliefs.';
    return null;
  }
  function enhanceReligion(u, b) {
    var why = canEnhance(u); if (why) return { err: why };
    if (freeBeliefs('fl').indexOf(b) < 0) return { err: 'Choose a follower belief no one else has.' };
    var cv = civ(u.civ), r = S.rels[cv.rel]; r.fl.push(b); removeUnit(u);
    emit({ type: 'religion', civ: cv.id, rel: r.id, quiet: !cv.human, text: r.name + ' now teaches ' + RL.FOLLOWER[b].name + '.', you: r.name + ' now teaches ' + RL.FOLLOWER[b].name + '.' });
    return { ok: true };
  }
  /* which religion a unit carries: a missionary its own, a prophet its nation's */
  function unitRel(u) { var k = U[u.type]; if (k.kind === 'missionary') return u.rel; if (k.gp === 'faith') return civ(u.civ).rel; return null; }
  /* cities this unit can preach to: the city it stands in (if its own) or any city next to it not at war */
  function spreadTargets(u) {
    var r = unitRel(u); if (r == null || r === undefined) return [];
    var out = [];
    for (var k = -1; k < 8; k++) {
      var X = k < 0 ? u.x : u.x + DIR8[k][0], Y = k < 0 ? u.y : u.y + DIR8[k][1];
      if (!inb(X, Y)) continue; var c = cityAt(X, Y); if (!c || out.indexOf(c) >= 0) continue;
      if (isBarb(c.civ) || atWar(u.civ, c.civ) || (k < 0 && c.civ !== u.civ)) continue;
      if (c.rel === r || S.rels.some(function (q) { return q.holy === c.id && q.id !== r; })) continue;
      out.push(c);
    }
    return out;
  }
  function spreadReligion(u, c) {
    if (spreadTargets(u).indexOf(c) < 0) return { err: 'This unit cannot preach there.' };
    var r = unitRel(u), prophet = U[u.type].gp === 'faith', cv = civ(u.civ);
    c.fp = c.fp || {};
    for (var k in c.fp) if (+k !== r) c.fp[k] *= 0.5;
    c.fp[r] = (c.fp[r] || 0) + (prophet ? RL.spreadProphet : RL.spreadMissionary);
    var was = c.rel;
    if (c.fp[r] >= RL.convert && (c.rel == null || c.fp[r] > (c.fp[c.rel] || 0) * 1.25)) convertCity(c, r);
    if (isNation(civ(c.civ)) && c.civ !== u.civ && (civ(c.civ).rel == null || civ(c.civ).rel !== r)) grieve(c.civ, u.civ, R.GRIEVANCE.preach, 'preached in ' + c.name, true);   // not everyone welcomes foreign preachers
    if (prophet) removeUnit(u); else { u.ch = (u.ch || 2) - 1; u.mv = 0; if (u.ch <= 0) removeUnit(u); }
    return { ok: true, converted: c.rel === r && was !== r, name: S.rels[r].name };
  }
  /* a great religious festival: faith for a short celebration, once in a while */
  function festivalCost(cv) { return RL.festival + RL.festivalEra * eraOf(cv); }
  function canFestival(cid) {
    var cv = civ(cid);
    if (cv.golden > 0) return 'A celebration is already under way.';
    if (S.turn - (cv.festAt == null ? -999 : cv.festAt) < RL.festivalEvery) return 'The next festival can be held in ' + (RL.festivalEvery - (S.turn - cv.festAt)) + ' turns.';
    if ((cv.faith || 0) < festivalCost(cv)) return 'You need ' + festivalCost(cv) + ' faith.';
    return null;
  }
  function holyFestival(cid) {
    var why = canFestival(cid); if (why) return { err: why };
    var cv = civ(cid); cv.faith -= festivalCost(cv); cv.festAt = S.turn; startGolden(cv, RL.festivalTurns);
    return { ok: true };
  }
  /* temples, cathedrals and their like can be bought with faith instead of gold */
  function faithBuyCost(c) {
    var b = B[c.build]; if (!b || b.wonder || !b.faith) return 0;
    return Math.max(1, Math.ceil((itemCost(c.build, c.civ, c) - c.shields) * 2));
  }
  function buyWithFaith(c) {
    var cost = faithBuyCost(c), cv = civ(c.civ);
    if (!cost) return { err: 'Only temples, cathedrals and the like can be bought with faith.' };
    if ((cv.faith || 0) < cost) return { err: 'You need ' + cost + ' faith.' };
    cv.faith -= cost; c.shields = itemCost(c.build, c.civ, c); c.bought = 1; return { ok: true };
  }
  function buyMissionary(c) {
    var cv = civ(c.civ), cost = missionaryCost(cv);
    if (c.rel == null) return { err: c.name + ' follows no religion to send out.' };
    if ((cv.faith || 0) < cost) return { err: 'You need ' + cost + ' faith.' };
    cv.faith -= cost;
    var u = addUnit(c.civ, 'missionary', c.x, c.y); u.rel = c.rel; u.ch = 2; u.home = c.id;
    return { ok: true, unit: u };
  }
  function convertCity(c, r) {
    var was = c.rel; c.rel = r;
    var R0 = S.rels[r], owner = civ(c.civ);
    emit({ type: 'convert', civ: c.civ, other: R0.founder, rel: r, x: c.x, y: c.y, city: c.id, quiet: true,
      text: c.name + ' now follows ' + R0.name + (was != null ? ' instead of ' + S.rels[was].name : '') + '.' });
    if (isCS(c.civ)) csRefresh(owner);
  }
  function papalFloor(cs, cid) {
    var c = csCity(cs); if (!c || c.rel == null) return 0;
    var r = S.rels[c.rel]; return r.founder === cid && r.fb === 'papal' ? 20 : 0;
  }
  function religionTick() {
    if (!S.rels || !S.rels.length) return;
    var add = {};
    function push(cid, r, v) { var a = add[cid] = add[cid] || {}; a[r] = (a[r] || 0) + v; }
    var holyOf = {}; S.rels.forEach(function (r) { if (r.holy != null) holyOf[r.holy] = r.id; });
    S.cities.forEach(function (a) {
      if (a.rel == null) return;
      var s = (1 + (holyOf[a.id] === a.rel ? RL.holyPress : 0) + Math.floor(a.size / 6)) * (gvrF(a, 'press') ? 2 : 1);
      for (var i = 0; i < S.cities.length; i++) {
        var b = S.cities[i]; if (b === a) continue;
        var d = dist(a.x, a.y, b.x, b.y); if (d > RL.range) continue;
        push(b.id, a.rel, s * (d <= 5 ? 1 : 0.5));
      }
      (a.routes || []).forEach(function (id) { if (cmap[id]) push(id, a.rel, RL.routePress); });
    });
    // a nation that founded a religion holds to it: every one of its cities feels a steady pull back to its own faith
    var homeRel = {}; S.rels.forEach(function (r) { if (r && civ(r.founder) && civ(r.founder).alive) homeRel[r.founder] = r.id; });
    S.cities.forEach(function (c) { if (homeRel[c.civ] != null) push(c.id, homeRel[c.civ], RL.homePress || 0); });
    S.rels.forEach(function (r) { r.n = 0; r.nf = 0; });
    S.cities.forEach(function (c) {
      c.fp = c.fp || {};
      for (var k in c.fp) { c.fp[k] *= RL.decay; if (c.fp[k] < 0.5) delete c.fp[k]; }
      var a = add[c.id]; if (a) for (var k2 in a) c.fp[k2] = (c.fp[k2] || 0) + a[k2];
      if (c.rel != null) c.fp[c.rel] = (c.fp[c.rel] || 0) + 1;
      if (holyOf[c.id] != null) { var h = holyOf[c.id]; c.fp[h] = Math.max(c.fp[h] || 0, 100); if (c.rel !== h) convertCity(c, h); }
      else {
        var best = null, bv = RL.convert;
        for (var k3 in c.fp) if (c.fp[k3] > bv) { bv = c.fp[k3]; best = +k3; }
        if (best != null && best !== c.rel && (c.rel == null || bv > (c.fp[c.rel] || 0) * 1.25)) convertCity(c, best);
      }
      if (c.rel != null) { var R1 = S.rels[c.rel]; R1.n++; if (c.civ !== R1.founder) R1.nf++; }
    });
  }

  /* ---------- experience, promotions and Great Generals ----------
     u.xp: experience; u.pr: promotions taken; u.bz: turn of the last blitz attack. cv.ggp / cv.ggn: Great General
     points and how many have been born. S.citadels: [[x, y]] tiles where a Great General built a citadel. */
  var PR = R.PROMOS;
  function unitDom(u) { var k = U[u.type].kind; return k === 'ship' ? 'sea' : k === 'air' ? 'air' : (k === 'foot' || k === 'horse' || k === 'siege' || k === 'tank') ? 'land' : null; }
  function hasPromo(u, p) { return !!(u.pr && u.pr.indexOf(p) >= 0); }
  function unitLevel(u) { var x = u.xp || 0, n = 0; while (n < R.PROMO_XP.length && x >= R.PROMO_XP[n]) n++; return n; }
  function nextXp(u) { var l = unitLevel(u); return l < R.PROMO_XP.length ? R.PROMO_XP[l] : null; }
  function promoPending(u) { return unitDom(u) && isMil(u) ? Math.max(0, unitLevel(u) - (u.pr || []).length) : 0; }
  function promoOK(u, p) {
    var P = PR[p], d = unitDom(u); if (!P || !d || hasPromo(u, p)) return false;
    if (P.vetPick) return !u.vet;
    if (P.dom !== 'all' && P.dom !== d) return false;
    if (P.kinds && P.kinds.indexOf(U[u.type].kind) < 0) return false;
    if (P.req && !P.req.some(function (r) { return hasPromo(u, r); })) return false;
    if (P.amph && U[u.type].amphibious) return false;
    return true;
  }
  function promoChoices(u) { return Object.keys(PR).filter(function (p) { return promoOK(u, p); }); }
  function promote(u, p) {
    if (!promoPending(u)) return { err: 'This unit has no promotion to take.' };
    if (!promoOK(u, p)) return { err: 'That promotion is not available to this unit.' };
    u.pr = (u.pr || []).concat([p]);
    if (PR[p].vetPick) u.vet = 1;
    if (PR[p].moves) u.mv += 3 * PR[p].moves;
    u.hp = Math.min(10, u.hp + 2);
    return { ok: true };
  }
  function ggNeed(cv) { return Math.round(R.GG.base * Math.pow(R.GG.growth, cv.ggn || 0)); }
  var ggCache = {};
  function generals() {
    if (ggCache.S !== S || ggCache.t !== S.turn || ggCache.n !== S.units.length) ggCache = { S: S, t: S.turn, n: S.units.length, list: S.units.filter(function (v) { return v.type === 'ggeneral'; }) };
    return ggCache.list;
  }
  function ggNear(u) {
    if (u.type === 'ggeneral' || unitDom(u) !== 'land') return false;
    var gs = generals();
    for (var i = 0; i < gs.length; i++) { var g = gs[i]; if (g.civ === u.civ && !g.on && dist(g.x, g.y, u.x, u.y) <= R.GG.auraR) return true; }
    return false;
  }
  function bornGeneral(cv, at) {
    var x = at.x, y = at.y;
    if (at.on || isWater(x, y)) {
      var cs = citiesOf(cv.id).slice().sort(function (a, b) { return dist(a.x, a.y, at.x, at.y) - dist(b.x, b.y, at.x, at.y); });
      if (!cs.length) return; x = cs[0].x; y = cs[0].y;
    }
    var g = addUnit(cv.id, 'ggeneral', x, y);
    cv.ggn = (cv.ggn || 0) + 1; cv.ggp = 0;
    nameGeneral(g, cv);
    emit({ type: 'great', civ: cv.id, unit: g.id, x: x, y: y, quiet: !cv.human, text: 'A Great General has risen from the ranks of the ' + cv.name + ': ' + g.nick + ' (' + R.GGT[g.trait].desc + ').' });
  }
  /* u earned n XP fighting nation `foe`. Returns true if it reached a new level. */
  function gainXp(u, n, foe) {
    if (!u || !unitDom(u) || !isMil(u)) return false;
    if (foe != null && isBarb(foe) && (u.xp || 0) >= R.XP.barbCap) return false;
    var gl = generalNear(u);
    if (gl) { n += R.XP.gg + ((ggTraitOf(gl) || {}).xp || 0); gl.wins = (gl.wins || 0) + 1; }
    var before = unitLevel(u), cv = civ(u.civ);
    u.xp = (u.xp || 0) + n;
    if (isNation(cv) && unitDom(u) === 'sea') seaXp(u, n);
    else if (isNation(cv)) {
      cv.ggp = (cv.ggp || 0) + n * (1 + (hasWonder(u.civ, 'suntzu') ? R.GG.sunTzu : 0));
      if (cv.ggp >= ggNeed(cv)) bornGeneral(cv, u);
    }
    var up = unitLevel(u) > before;
    if (up && !cv.human) AI.choosePromotions(u);
    return up;
  }
  function isRough(x, y) { var t = tile(x, y); return !T[t.t].water && (T[t.t].def > 1 || t.t === 'swamp' || t.t === 'jungle' || t.t === 'forest'); }
  function promoMod(u, foe, x, y, atk) {
    var m = 0, pr = u.pr;
    if (pr) for (var i = 0; i < pr.length; i++) {
      var P = PR[pr[i]]; if (!P) continue;
      if (atk) {
        m += P.atk || 0;
        if (P.open && !isWater(x, y) && !cityAt(x, y) && !isRough(x, y)) m += P.open;
        if (P.city && cityAt(x, y)) m += P.city;
        if (P.vsLand && foe && !isShip(foe) && !isAir(foe)) m += P.vsLand;
        if (P.rough && isRough(x, y)) m += P.rough;
      } else {
        m += P.def || 0;
        if (P.garrison && cityAt(u.x, u.y)) m += P.garrison;
        if (P.rough && isRough(u.x, u.y)) m += P.rough;
      }
      if (P.vsMounted && foe && (U[foe.type].mounted || U[foe.type].kind === 'tank')) m += P.vsMounted;
      if (P.vsAir && foe && isAir(foe)) m += P.vsAir;
    }
    if (isShip(u) && admiralNear(u)) m += GA.aura;
    var gl = generalNear(u);
    if (gl) {
      m += R.GG.aura;
      var gt = ggTraitOf(gl);
      if (gt) { if (atk) { m += gt.atk || 0; if (gt.city && cityAt(x, y)) m += gt.city; } else m += gt.def || 0; }
    }
    return m;
  }
  function promoMoves(u) { var m = 0; (u.pr || []).forEach(function (p) { m += (PR[p] && PR[p].moves) || 0; }); return m; }
  /* extra healing from promotions: Medic nearby, Damage Control at sea */
  function promoHeal(u, medics) {
    var h = 0;
    if (hasPromo(u, 'damagectl') && isWater(u.x, u.y)) h += PR.damagectl.heal;
    if (unitDom(u) === 'land') for (var i = 0; i < medics.length; i++) { var m = medics[i]; if (m.civ === u.civ && dist(m.x, m.y, u.x, u.y) <= 1) { h += 1; break; } }
    return h;
  }
  function canCitadel(u) {
    if (U[u.type].gp !== 'war' || u.on || isWater(u.x, u.y) || cityAt(u.x, u.y)) return false;
    var t = tile(u.x, u.y); if (t.citadel || t.nw) return false;
    if (tileOwner(u.x, u.y) === u.civ) return true;
    return tileOwner(u.x, u.y) < 0 && DIR8.some(function (d) { var X = u.x + d[0], Y = u.y + d[1]; return inb(X, Y) && tileOwner(X, Y) === u.civ; });
  }
  function buildCitadel(u) {
    var cs = citiesOf(u.civ).slice().sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); }), home = cs[0];
    if (!home) return false;
    var t = tile(u.x, u.y); t.citadel = 1; t.fortress = 1; t.own = home.id;
    DIR8.forEach(function (d) {
      var X = u.x + d[0], Y = u.y + d[1]; if (!inb(X, Y)) return;
      var tt = tile(X, Y), o = tt.own >= 0 ? cmap[tt.own] : null;
      if (o && o.civ !== u.civ && dist(o.x, o.y, X, Y) <= 1) return;   // never a city's own ring
      if (!o || o.civ === u.civ || !atWar(u.civ, o.civ)) { if (!o || o.civ === u.civ || dist(o.x, o.y, X, Y) > 2) tt.own = home.id; }
    });
    S.citadels = S.citadels || []; S.citadels.push([u.x, u.y]);
    resChanged();
    return true;
  }
  function citadelTick() {
    (S.citadels || []).forEach(function (q) {
      var owner = tileOwner(q[0], q[1]); if (owner < 0) return;
      S.units.forEach(function (v) {
        if (v.on || v.civ === owner || dist(v.x, v.y, q[0], q[1]) > 1 || !atWar(owner, v.civ) || isAir(v)) return;
        v.hp = Math.max(1, v.hp - R.GG.citadelDmg);
      });
    });
  }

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

  /* ---------- climate ----------
     S.co2: carbon in the air; S.cstage: climate stage 0-7; cv.co2: a nation's lifetime emissions, cv.ept: this turn's.
     tile.low: lowland level 1-3 (floods at the stage given in CLIMATE.flood). */
  var CL = R.CLIMATE;
  var LOWLAND = { grass: 1, plains: 1, desert: 1, tundra: 1, swamp: 1, jungle: 1 };
  function markLowlands() {
    for (var li = 0; li < S.tiles.length; li++) {
      var x = xOf(li), y = yOf(li), t = S.tiles[li]; if (!LOWLAND[t.t] || t.nw || t.low || t.pole) continue;
      var coast = DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && T[tile(X, Y).t].water; });
      if (coast && Math.random() < CL.lowland) t.low = 1 + Math.floor(Math.random() * 3);
    }
    S.lowDone = 1;
  }
  function cityEmission(c) {
    var e = pollutionChance(c) * CL.perPol;
    if (hasB(c, 'powerplant')) e += CL.power;
    if (hasB(c, 'factory') || hasB(c, 'mfgplant')) e += CL.factory;
    return e * (1 - (fx(c.civ).cleanAir || 0));
  }
  function protectedBy(x, y) {
    var t = tile(x, y), c = t.own >= 0 ? cityById(t.own) : null;
    return !!(c && hasB(c, 'floodbarrier'));
  }
  /* the stage at which the sea reaches lowland level L */
  function floodStage(L) { for (var k in CL.flood) if (CL.flood[k] === L) return +k; return 99; }
  /* tiles of city c that the sea will take, by level: { 1: n, 2: n, 3: n, center: level or 0 } */
  function cityFloodRisk(c) {
    var o = { 1: 0, 2: 0, 3: 0, center: tile(c.x, c.y).low || 0 };
    RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y) || (X === c.x && Y === c.y)) return; var t = tile(X, Y); if (t.low && t.own === c.id) o[t.low]++; });
    return o;
  }
  function floodLevel(L) {
    var lost = {}, flooded = 0;
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i]; if (!t.low || t.low > L) continue;
      var x = xOf(i), y = yOf(i), c0 = cityAt(x, y);
      if (protectedBy(x, y)) continue;
      if (c0) {                                        // a city centre is not drowned, but its people flee
        if (!c0.flooded) { c0.flooded = L; var n = Math.max(1, Math.floor(c0.size / 4)); if (c0.size > 1) c0.size = Math.max(1, c0.size - n); (lost[c0.civ] = lost[c0.civ] || []).push(c0.name + ' (−' + n + ' pop)'); assign(c0); }
        continue;
      }
      if (t.dk) { var dc = cityById(t.dc); if (dc && dc.d) { delete dc.d[t.dk]; delete dc.b['d_' + t.dk]; } t.dk = null; t.dc = null; }
      t.t = 'ocean'; t.low = 0; t.farm = 0; t.mine = 0; t.road = 0; t.rail = 0; t.hut = 0; t.pol = 0; t.fortress = 0; t.airbase = 0; fixTile(t);
      if (t.camp) { t.camp = 0; }
      flooded++;
      unitsAt(x, y).forEach(function (u) {
        if (isShip(u) || isAir(u)) return;
        var dry = DIR8.map(function (d) { return [x + d[0], y + d[1]]; }).filter(function (p) { return inb(p[0], p[1]) && !isWater(p[0], p[1]) && !unitsAt(p[0], p[1]).some(function (v) { return v.civ !== u.civ; }); })[0];
        if (dry) { dry = canon(dry[0], dry[1]); u.x = dry[0]; u.y = dry[1]; UV++; } else removeUnit(u);
      });
      if (t.own >= 0 && cityById(t.own)) assign(cityById(t.own));
    }
    if (S.camps) S.camps = S.camps.filter(function (k) { return S.tiles[k] && S.tiles[k].camp; });
    return { flooded: flooded, lost: lost };
  }
  function droughtWave() {
    var SHIFT = { grass: 'plains', plains: 'desert', forest: 'plains', tundra: 'plains', jungle: 'grass', glacier: 'tundra' };
    var changed = 0, want = Math.round(S.tiles.length / 70);
    for (var tries = 0; tries < want * 6 && changed < want; tries++) {
      var k = Math.floor(Math.random() * S.tiles.length), t = S.tiles[k];
      if (T[t.t].water || !SHIFT[t.t] || t.nw) continue;
      t.t = SHIFT[t.t]; fixTile(t); changed++;
    }
    return changed;
  }
  function climateTick() {
    if (!S.lowDone) markLowlands();
    var total = 0, pol = 0;
    S.civs.forEach(function (cv) { cv.ept = 0; });
    S.cities.forEach(function (c) { var e = cityEmission(c); if (e > 0) { civ(c.civ).ept += e; total += e; } });
    for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].pol) pol++;
    S.polCount = pol; total += pol * CL.polTile;
    S.civs.forEach(function (cv) { if (cv.ept) cv.co2 = (cv.co2 || 0) + cv.ept; });
    S.co2 = (S.co2 || 0) + total; S.cpt = total;
    captureTick();
    var st = S.cstage || 0;
    if (st >= CL.stages.length - 1 || S.co2 < CL.stages[st + 1]) return;
    S.cstage = ++st;
    var text = 'The world grows warmer: climate stage ' + st + ', ' + CL.names[st] + '.';
    if (CL.drought.indexOf(st) >= 0) text += ' Droughts dried out ' + droughtWave() + ' tiles of farmland and forest.';
    if (CL.flood[st]) {
      var f = floodLevel(CL.flood[st]);
      text += ' The sea rose over ' + f.flooded + ' tiles of coastal lowland.';
      for (var cid in f.lost) emit({ type: 'flood', civ: +cid, quiet: !civ(+cid).human, text: 'Rising seas forced people out of ' + f.lost[cid].join(', ') + '.' });
    }
    text += ' Floods, droughts and storms will be more frequent.';
    emit({ type: 'climate', civ: -1, stage: st, text: text });
  }
  function climateStage() { return S.cstage || 0; }
  /* turns until the next stage at the current rate, or null */
  function climateEta() { var st = S.cstage || 0; if (st >= CL.stages.length - 1 || !S.cpt) return null; return Math.ceil((CL.stages[st + 1] - (S.co2 || 0)) / S.cpt); }

  /* ---------- visible trade routes ----------
     S.rp = { 'a-b': [tile indices from city a to city b] } (a < b); S.rpl = { 'a-b': turn last plundered }. */
  var TRR = R.TRADE;
  function rkey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }
  /* the cheapest way for goods to travel between two cities: along roads, over open land, or by sea */
  function routePath(a, b) {
    var W = S.w, N = S.tiles.length, start = idx(a.x, a.y), goal = idx(b.x, b.y);
    var dist0 = new Float64Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), heap = [[0, start]];
    dist0[start] = 0;
    function cost(i) {
      var t = S.tiles[i];
      if (T[t.t].water) return t.deep ? 1.6 : 1.2;
      if (cityAt(xOf(i), yOf(i))) return 0.4;
      if (t.rail || t.road) return 0.5;
      return t.t === 'mountains' ? 3 : (t.t === 'hills' || t.t === 'forest' || t.t === 'jungle' || t.t === 'swamp') ? 1.6 : 1;
    }
    var pops = 0;
    while (heap.length && pops < 40000) {
      var top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; var tmp = heap[k]; heap[k] = heap[m]; heap[m] = tmp; k = m; } }
      pops++;
      var d = top[0], i = top[1]; if (d > dist0[i]) continue; if (i === goal) break;
      var x = xOf(i), y = yOf(i), wi = T[S.tiles[i].t].water;
      for (var q = 0; q < 8; q++) {
        var X = x + DIR8[q][0], Y = y + DIR8[q][1]; if (!inb(X, Y)) continue;
        var j = idx(X, Y), wj = T[S.tiles[j].t].water;
        var nd = d + cost(j) + (wi !== wj ? 1.5 : 0);           // loading and unloading at the shore
        if (nd < dist0[j]) { dist0[j] = nd; prev[j] = i; var h = heap, n = h.length; h.push([nd, j]); while (n > 0) { var p0 = (n - 1) >> 1; if (h[p0][0] <= h[n][0]) break; var t0 = h[p0]; h[p0] = h[n]; h[n] = t0; n = p0; } }
      }
    }
    if (prev[goal] < 0 && goal !== start) return [start, goal];
    var path = [], c0 = goal; while (c0 >= 0) { path.push(c0); if (c0 === start) break; c0 = prev[c0]; }
    return path.reverse();
  }
  function routeOf(a, b) {
    S.rp = S.rp || {};
    var k = rkey(a.id, b.id);
    if (!S.rp[k]) { var p = routePath(a.id < b.id ? a : b, a.id < b.id ? b : a); S.rp[k] = p; }
    return S.rp[k];
  }
  /* every trade route in the world: [{ a, b, key, path, value }] */
  function routePairs() {
    return tc('routes', function () {
      var out = [];
      S.cities.forEach(function (c) { (c.routes || []).forEach(function (id) { var o = cmap[id]; if (o && c.id < o.id) out.push({ a: c, b: o, key: rkey(c.id, o.id), path: routeOf(c, o) }); }); });
      return out;
    });
  }
  function plundered(a, b) { var t = (S.rpl || {})[rkey(a.id, b.id)]; return t != null && S.turn - t <= 1; }
  var routeTileCache = {};
  function routeTiles() {
    return tc('rtiles', function () { var m = {}; routePairs().forEach(function (r) { r.path.forEach(function (i) { (m[i] = m[i] || []).push(r); }); }); return m; });
  }
  /* the nearest land tile on a route within r tiles of unit u that it could stand on to raid */
  function nearRouteTile(u, r) {
    var m = routeTiles(), best = -1, bd = r + 1;
    for (var k in m) {
      var i = +k, x = xOf(i), y = yOf(i), d = dist(x, y, u.x, u.y);
      if (d >= bd || isWater(x, y) || cityAt(x, y)) continue;
      if (!m[k].some(function (rt) { return atWar(u.civ, rt.a.civ) || atWar(u.civ, rt.b.civ); })) continue;
      best = i; bd = d;
    }
    return best;
  }
  function routeTick() {
    S.rpl = S.rpl || {};
    var tiles = routeTiles();
    // raiders: an enemy military unit standing on a route cuts it
    S.units.forEach(function (u) {
      if (!isMil(u) || isAir(u)) return;
      var here = tiles[idx(u.x, u.y)]; if (!here) return;
      here.forEach(function (rt) {
        if (!atWar(u.civ, rt.a.civ) && !atWar(u.civ, rt.b.civ)) return;
        var was = plundered(rt.a, rt.b);
        S.rpl[rt.key] = S.turn;
        if (was) return;
        var v = routeValue(rt.a, rt.b), loot = v * TRR.loot;
        if (!isBarb(u.civ)) civ(u.civ).gold += loot;
        [rt.a.civ, rt.b.civ].forEach(function (cid, n) {
          if (n === 1 && cid === rt.a.civ) return;
          emit({ type: 'plunder', civ: cid, other: u.civ, x: u.x, y: u.y, quiet: !civ(cid).human,
            text: (isBarb(u.civ) ? 'Barbarians' : 'The ' + civ(u.civ).name) + ' are raiding the trade route between ' + rt.a.name + ' and ' + rt.b.name + '. It earns nothing while they hold the road.' });
        });
        if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, x: u.x, y: u.y, text: 'Your ' + U[u.type].name + ' plundered the trade route between ' + rt.a.name + ' and ' + rt.b.name + ' (+' + loot + ' gold).' });
      });
    });
    routePairs().forEach(function (rt) {
      // caravans wear roads into the land they cross
      if ((S.turn + rt.a.id) % TRR.roadEvery === 0) {
        for (var n = 0; n < rt.path.length; n++) {
          var i = rt.path[n], t = S.tiles[i];
          if (T[t.t].water || t.road || cityAt(xOf(i), yOf(i))) continue;
          var ow = t.own >= 0 && cityById(t.own) ? cityById(t.own).civ : -1;
          if (ow >= 0 && (atWar(ow, rt.a.civ) || atWar(ow, rt.b.civ))) continue;
          t.road = 1; break;
        }
      }
      // ideas travel with goods between nations
      if (rt.a.civ !== rt.b.civ && !plundered(rt.a, rt.b)) {
        var v = routeValue(rt.a, rt.b);
        [[rt.a.civ, rt.b.civ], [rt.b.civ, rt.a.civ]].forEach(function (pr) {
          var me0 = civ(pr[0]), them = civ(pr[1]);
          if (!isNation(me0) || !me0.research || !them.techs[me0.research]) return;
          me0.beakers = (me0.beakers || 0) + Math.ceil(v * TRR.techShare);
        });
      }
    });
  }

  /* ---------- World Congress emergencies and competitions ----------
     S.wc.em = [{ k, target, city, victim, start, end, members: [], declined: [], done }];
     S.wc.comp = { k, start, end }, cv.cacc = this competition's tally; S.wc.nextComp. */
  var EM = R.EMERGENCIES, CP = R.COMPETITIONS;
  function activeEmergencies() { return S.wc ? (S.wc.em || []).filter(function (e) { return !e.done; }) : []; }
  function emergencyVs(a, b) {          // is a a member of an emergency against b?
    if (!S.wc || !S.wc.em) return false;
    for (var i = 0; i < S.wc.em.length; i++) { var e = S.wc.em[i]; if (!e.done && e.target === b && e.members.indexOf(a) >= 0) return true; }
    return false;
  }
  function emBonus(att, def) { return S.wc && S.wc.em && S.wc.em.length && emergencyVs(att, def) ? EM.bonus : 0; }
  function callEmergency(k, target, cityId, victim, why) {
    if (!S.wc || S.over) return;
    var T0 = civ(target); if (!isNation(T0) || !T0.alive) return;
    if ((S.wc.em || []).some(function (e) { return e.target === target && (!e.done || S.turn - e.end < EM.cooldown); })) return;
    var sc = Math.max(15, Math.round(EM.turns * ageScale()));
    var e = { k: k, target: target, city: cityId, victim: victim, start: S.turn, end: S.turn + sc, members: [], declined: [], why: why };
    S.wc.em = (S.wc.em || []).concat([e]);
    var human = [];
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive || o.id === target || !o.met[target]) return;
      if (o.id === victim) { e.members.push(o.id); return; }
      if (o.human) { human.push(o); return; }
      if (AI.joinEmergency(o, e)) e.members.push(o.id); else e.declined.push(o.id);
    });
    emit({ type: 'emergency', civ: target, other: victim, em: S.wc.em.length - 1, text: 'The World Congress declares a ' + EM.KINDS[k].name + ' against the ' + T0.name + ': ' + why });
    human.forEach(function (h) { if (h.id !== victim) pendFor({ from: h.id, kind: 'emergency', em: S.wc.em.length - 1 }, h.id); });
  }
  function joinEmergency(cid, i, yes) {
    var e = S.wc && S.wc.em && S.wc.em[i]; if (!e || e.done) return;
    if (e.members.indexOf(cid) >= 0 || e.declined.indexOf(cid) >= 0) return;
    (yes ? e.members : e.declined).push(cid);
  }
  function emergencyTick() {
    if (!S.wc) return;
    // a nation too far ahead of the world
    if (S.turn >= EM.minTurn * ageScale() && S.turn % EM.every === 0) {
      var al = S.civs.filter(function (o) { return isNation(o) && o.alive; }).map(function (o) { return { o: o, s: score(o.id) }; }).sort(function (a, b) { return b.s - a.s; });
      var tot = 0; al.forEach(function (q) { tot += q.s; });
      if (al.length >= 3 && al[0].s > al[1].s * EM.lead && al[0].s > tot * EM.share) callEmergency('hegemony', al[0].o.id, null, -1, 'they have grown too powerful for the world’s comfort.');
    }
    (S.wc.em || []).forEach(function (e) {
      if (e.done) return;
      var T0 = civ(e.target), won = false;
      if (!T0.alive) won = true;
      else if (e.k === 'conquest') { var c = cityById(e.city); won = !c || c.civ !== e.target; }
      else won = !!e.took;
      if (!won && S.turn < e.end) return;
      e.done = 1; e.won = won ? 1 : 0; e.end = S.turn;
      if (won) {
        e.members.forEach(function (m) { var mc = civ(m); if (!mc.alive) return; mc.gold += EM.reward.gold + EM.reward.goldEra * eraOf(mc); moment(m, 'emergency', EM.reward.es, 'Won the ' + EM.KINDS[e.k].name + ' against the ' + T0.name); });
        emit({ type: 'emergency', civ: e.target, done: 1, text: 'The ' + EM.KINDS[e.k].name + ' against the ' + T0.name + ' has succeeded. Its members share the rewards.' });
      } else {
        if (T0.alive) { T0.gold += EM.targetReward.gold; moment(e.target, 'emergency', EM.targetReward.es, 'Withstood a ' + EM.KINDS[e.k].name); }
        emit({ type: 'emergency', civ: e.target, done: 1, text: 'The ' + EM.KINDS[e.k].name + ' against the ' + T0.name + ' has failed. The ' + T0.name + ' stand stronger than ever.' });
      }
    });
  }
  /* note a city taken: can trigger a military emergency, or score one for a hegemony emergency */
  function emergencyCapture(c, newCiv, old, wasCap, wasHoly) {
    if (!S.wc) return;
    (S.wc.em || []).forEach(function (e) { if (!e.done && e.k === 'hegemony' && old === e.target && e.members.indexOf(newCiv) >= 0) e.took = 1; });
    if ((wasCap || wasHoly) && isNation(civ(newCiv)) && isNation(civ(old)) && !emergencyVs(newCiv, old))
      callEmergency('conquest', newCiv, c.id, old, 'they took ' + c.name + ', ' + (wasCap ? 'the capital' : 'the holy city') + ' of the ' + civ(old).name + '.');
  }
  function compMetric(cv, k) {
    if (k === 'cul') return cv.culture || 0;
    return 0;
  }
  function competitionTick() {
    if (!S.wc) return;
    var every = Math.max(25, Math.round(CP.every * ageScale()));
    if (S.wc.nextComp == null) S.wc.nextComp = S.turn + Math.round(every / 2);
    var C0 = S.wc.comp, al = S.civs.filter(function (o) { return isNation(o) && o.alive; });
    if (C0) {
      var M = CP.KINDS[C0.k].metric;
      al.forEach(function (o) {
        if (!o.cacc) o.cacc = 0;
        if (M === 'cul') return;
        var add = 0;
        if (M === 'tour') add = o.tpt || 0;
        else citiesOf(o.id).forEach(function (c) { var y = cityYield(c); add += M === 'sci' ? y.sci : y.p; });
        o.cacc += add;
      });
      if (S.turn < C0.end) return;
      var res = al.map(function (o) { return { id: o.id, v: M === 'cul' ? (o.culture || 0) - ((C0.base || {})[o.id] || 0) : o.cacc || 0 }; }).sort(function (a, b) { return b.v - a.v; });
      var K = CP.KINDS[C0.k];
      res.forEach(function (q, i) {
        var o = civ(q.id);
        if (i === 0 && q.v > 0) { o.gold += CP.gold + CP.goldEra * eraOf(o); moment(q.id, 'comp', CP.es1, 'Won the ' + K.name); }
        if (i === 1 && q.v > 0) moment(q.id, 'comp', CP.es2, 'Came second in the ' + K.name);
      });
      S.wc.lastComp = { k: C0.k, t: S.turn, res: res.slice(0, 5).map(function (q) { return [q.id, Math.round(q.v)]; }) };
      emit({ type: 'competition', civ: res[0] ? res[0].id : -1, done: 1, text: 'The ' + K.name + ' is over. ' + (res[0] && res[0].v > 0 ? 'The ' + civ(res[0].id).name + ' won' + (res[1] && res[1].v > 0 ? ', ahead of the ' + civ(res[1].id).name : '') + '.' : 'No one took part.') });
      S.wc.comp = null; S.wc.nextComp = S.turn + every - CP.turns;
      return;
    }
    if (S.turn < S.wc.nextComp || S.wc.sess) return;
    var ks = Object.keys(CP.KINDS).filter(function (k) { return (CP.KINDS[k].minEra || 0) <= worldEra() && k !== (S.wc.lastComp || {}).k; });
    var k = ks[Math.floor(Math.random() * ks.length)];
    var base = {}; al.forEach(function (o) { o.cacc = 0; base[o.id] = o.culture || 0; });
    S.wc.comp = { k: k, start: S.turn, end: S.turn + CP.turns, base: base };
    emit({ type: 'competition', civ: -1, text: 'The World Congress opens the ' + CP.KINDS[k].name + ': ' + CP.KINDS[k].desc + ' It runs for ' + CP.turns + ' turns.' });
  }
  /* standings in the current competition: [[civ id, value]] */
  function compStandings() {
    var C0 = S.wc && S.wc.comp; if (!C0) return [];
    var M = CP.KINDS[C0.k].metric;
    return S.civs.filter(function (o) { return isNation(o) && o.alive; }).map(function (o) { return [o.id, Math.round(M === 'cul' ? (o.culture || 0) - (C0.base[o.id] || 0) : o.cacc || 0)]; }).sort(function (a, b) { return b[1] - a[1]; });
  }

  /* ---------- governors ----------
     cv.gvr = { key: { c: city id or -1, t: [titles], at: turn it is established } }; cv.gtitles: unspent titles;
     cv.gtT: titles already granted for technologies. */
  var GV = R.GOVERNORS;
  /* the governor established in city c (or null) */
  function gvrOf(c) {
    var cv = civ(c.civ); if (!cv || !cv.gvr) return null;
    for (var k in cv.gvr) { var g = cv.gvr[k]; if (g.c === c.id && g.at <= S.turn) return k; }
    return null;
  }
  /* the governor assigned to city c, settled in or not */
  function gvrAt(c) { var cv = civ(c.civ); if (!cv || !cv.gvr) return null; for (var k in cv.gvr) if (cv.gvr[k].c === c.id) return k; return null; }
  var gvrFxCache = {};
  function gvrFx(c) {
    var k = gvrOf(c); if (!k) return null;
    var g = civ(c.civ).gvr[k], key = c.id + ':' + k + ':' + g.t.join(',');
    if (gvrFxCache[key]) return gvrFxCache[key];
    var o = {}, add = function (f) { for (var q in f) o[q] = (o[q] || 0) + f[q]; };
    add(GV[k].fx); g.t.forEach(function (t) { if (GV[k].titles[t]) add(GV[k].titles[t].fx); });
    return (gvrFxCache[key] = o);
  }
  function gvrF(c, key) { var f = gvrFx(c); return f ? f[key] || 0 : 0; }
  function appointGov(cid, k, cityId) {
    var cv = civ(cid), c = cityById(cityId);
    if (!GV[k]) return { err: 'No such governor.' };
    if (!c || c.civ !== cid) return { err: 'Choose one of your cities.' };
    cv.gvr = cv.gvr || {};
    var g = cv.gvr[k];
    if (!g) { if ((cv.gtitles || 0) < 1) return { err: 'You need a governor title to appoint a new governor.' }; cv.gtitles--; g = cv.gvr[k] = { c: -1, t: [], at: 0 }; }
    if (g.c === c.id) return { err: GV[k].name + ' already serves in ' + c.name + '.' };
    for (var o in cv.gvr) if (o !== k && cv.gvr[o].c === c.id) cv.gvr[o].c = -1;      // one governor to a city
    g.c = c.id; g.at = S.turn + (fx(cv.id).govFast ? Math.ceil(R.GOV_ESTABLISH / 2) : R.GOV_ESTABLISH);
    return { ok: true };
  }
  function promoteGov(cid, k, t) {
    var cv = civ(cid), g = cv.gvr && cv.gvr[k];
    if (!g) return { err: 'Appoint this governor first.' };
    if (!GV[k].titles[t] || g.t.indexOf(t) >= 0) return { err: 'That promotion is not available.' };
    if ((cv.gtitles || 0) < 1) return { err: 'You need a governor title.' };
    cv.gtitles--; g.t.push(t);
    return { ok: true };
  }
  function governorTick() {
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      var n = R.GOV_TITLE_TECHS.filter(function (t) { return cv.techs[t]; }).length;
      if (n > (cv.gtT || 0)) {
        cv.gtitles = (cv.gtitles || 0) + n - (cv.gtT || 0); cv.gtT = n;
        emit({ type: 'govtitle', civ: cv.id, quiet: !cv.human, text: 'The ' + cv.name + ' can appoint or promote a governor.' });
      }
      if (cv.gvr) for (var k in cv.gvr) { var g = cv.gvr[k], c = g.c >= 0 ? cityById(g.c) : null; if (g.c >= 0 && (!c || c.civ !== cv.id)) g.c = -1; }
      if (!cv.human && (cv.gtitles > 0 || cv.gvr)) AI.governors(cv);
    });
  }

  /* ---------- city loyalty ---------- */
  var LY = R.LOYALTY;
  function ageMul(cv) { var k = ageKind(cv); return k === 'golden' || k === 'heroic' ? LY.golden : k === 'dark' ? LY.dark : 1; }
  /* the parts of a city's loyalty change: { v: total, parts: [{ v, x }], pull: { civ: pressure } } */
  /* the cities within r tiles of c, worked out once a turn (city positions do not change within a turn) */
  function citiesNear(c, r) { return tc('cn' + c.id + ':' + r + ':' + S.cities.length, function () { return S.cities.filter(function (o) { return dist(o.x, o.y, c.x, c.y) <= r; }); }); }
  function loyalty(c) {
    var cv = civ(c.civ), own = 0, pull = {}, foreign = 0, parts = [], near = citiesNear(c, LY.range);
    near.forEach(function (o) {
      var d = dist(o.x, o.y, c.x, c.y);
      var oc = civ(o.civ); if (oc.barb) return;
      var w = (LY.range + 1 - d) / (LY.range + 1) * o.size * (oc.cs ? LY.csW : 1) * (isNation(oc) ? ageMul(oc) : 1) * (o === c ? LY.home : 1);
      if (o.civ === c.civ) own += w; else { foreign += w; pull[o.civ] = (pull[o.civ] || 0) + w; }
    });
    var p = foreign <= 0 ? LY.cap : LY.scale * (own - foreign) / (Math.min(own, foreign) + 0.5);
    p = Math.max(-LY.cap, Math.min(LY.cap, p));
    parts.push({ v: Math.round(p * 10) / 10, x: 'Pressure from the citizens of nearby cities' });
    if (c.b.palace) parts.push({ v: LY.capital, x: 'The capital' });
    var gk = gvrOf(c);
    if (gk) parts.push({ v: LY.governor, x: GV[gk].name + ' governs here' });
    near.forEach(function (o) {
      if (o === c) return;
      var a = gvrF(o, 'aura'), pg = gvrF(o, 'propaganda');
      if (a && o.civ === c.civ) parts.push({ v: a, x: 'The Envoy in ' + o.name });
      if (pg && o.civ !== c.civ && isNation(civ(o.civ))) parts.push({ v: -pg, x: 'Propaganda from ' + o.name });
    });
    if (S.units.some(function (u) { return u.x === c.x && u.y === c.y && u.civ === c.civ && isMil(u); })) parts.push({ v: LY.garrison, x: 'A garrison' });
    var h = happiness(c);
    if (h.disorder) parts.push({ v: LY.disorder, x: 'Civil disorder' });
    else if (h.happy > h.unhappy) parts.push({ v: LY.happy, x: 'Happy citizens' });
    if (c.rel != null && S.rels[c.rel] && S.rels[c.rel].founder === c.civ) parts.push({ v: LY.faith, x: 'Follows your faith' });
    if (c.rel != null && S.rels[c.rel] && S.rels[c.rel].founder === c.civ && S.rels[c.rel].fb === 'council') parts.push({ v: 1, x: 'Church councils' });
    if (fx(c.civ).loyalPlus) parts.push({ v: fx(c.civ).loyalPlus, x: 'Self-government (Federation)' });
    var v = 0; parts.forEach(function (q) { v += q.v; });
    return { v: Math.round(v * 10) / 10, parts: parts, pull: pull };
  }
  function loyaltyTick() {
    S.cities.slice().forEach(function (c) {
      var cv = civ(c.civ); if (!isNation(cv)) return;
      if (c.loy == null) c.loy = 100;
      var L = loyalty(c);
      c.ld = L.v;
      c.loy = Math.max(0, Math.min(100, c.loy + L.v));
      if (c.b.palace && c.loy < 1) c.loy = 1;                                 // a capital never rebels
      if (c.loy < LY.warn && L.v < 0 && !c.lw) { c.lw = 1; emit({ type: 'loyalty', civ: c.civ, city: c.id, x: c.x, y: c.y, quiet: !cv.human, text: c.name + ' is wavering: its loyalty to the ' + cv.name + ' is ' + Math.round(c.loy) + ' and falling.' }); }
      if (c.loy >= LY.warn + 10) c.lw = 0;
      if (c.loy > 0) return;
      // rebellion: join whoever pulls hardest, or rise up
      var best = -1, bp = 0;
      for (var k in L.pull) if (isNation(civ(+k)) && civ(+k).alive && L.pull[k] > bp) { bp = L.pull[k]; best = +k; }
      var old = c.civ;
      if (best >= 0) {
        emit({ type: 'flip', civ: best, other: old, city: c.id, x: c.x, y: c.y, text: 'The people of ' + c.name + ' have lost faith in the ' + cv.name + ' and joined the ' + civ(best).name + '!' });
        flipCity(c, best);
        moment(best, 'capture', AG.MOMENTS.capture, c.name + ' joined them of its own accord');
      } else {
        c.loy = LY.reset; c.lw = 0;
        var n = 0;
        DIR8.forEach(function (d) {
          var X = c.x + d[0], Y = c.y + d[1];
          if (n < 2 && inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !S.units.some(function (u) { return u.x === X && u.y === Y; })) { addUnit(S.barb, barbType(X, Y), X, Y); n++; }
        });
        emit({ type: 'revolt', civ: old, city: c.id, x: c.x, y: c.y, text: 'Rebels have risen against the ' + cv.name + ' in ' + c.name + '!' });
      }
    });
  }

  /* ---------- ages and era score ----------
     S.age = { n, start, we }. Each nation: cv.es (era score this age), cv.age (kind of the current age), cv.ded (dedications),
     cv.darkCard, cv.agePick (choices still to make), cv.moms (recent historic moments), cv.ageHist (past ages). */
  var AG = R.AGES;
  function ageScale() { return (S.maxTurns || R.MAX_TURNS) / 400; }
  function ageInit() {
    S.firsts = S.firsts || {};
    if (!S.age) { var we = S.turn > 1 ? worldEra() : 0; S.age = { n: we, start: S.turn, we: we }; }
  }
  function ageKind(cv) { return AG.KINDS[cv.age || 'normal'] ? cv.age || 'normal' : 'normal'; }
  function isGoldenAge(cv) { var k = ageKind(cv); return k === 'golden' || k === 'heroic'; }
  function ageThresh(cv) {
    var n = Math.min(S.age.n, AG.dark.length - 1), d = AG.dark[n] + (cv.goldenN || 0) * AG.after + (ageKind(cv) === 'dark' ? AG.afterDark : 0);
    d = Math.max(3, d);
    return { dark: d, golden: d + AG.gap[Math.min(S.age.n, AG.gap.length - 1)] };
  }
  function ageName(a) { a = a || S.age; return (a.late ? 'Late ' : '') + R.ERAS[Math.min(R.ERAS.length - 1, a.we)] + ' Age'; }
  function dedSlots(cv) { return ageKind(cv) === 'heroic' ? 3 : 1; }
  /* record a historic moment: base points plus whatever the nation's dedications add for this kind of moment */
  function moment(cid, tag, base, text) {
    var cv = civ(cid); if (!S.age || !isNation(cv) || !cv.alive) return 0;
    var pts = base || 0;
    (cv.ded || []).forEach(function (d) { var D = AG.DEDICATIONS[d]; if (D && D.score[tag]) pts += D.score[tag]; });
    var cap = AG.caps[tag];
    if (cap) { cv.capN = cv.capN || {}; if ((cv.capN[tag] || 0) >= cap) return 0; if (pts) cv.capN[tag] = (cv.capN[tag] || 0) + 1; }
    if (!pts) return 0;
    cv.es = (cv.es || 0) + pts;
    cv.moms = cv.moms || [];
    var last = cv.moms[cv.moms.length - 1];
    if (last && last.t === S.turn && last.x === text) { last.p += pts; last.n = (last.n || 1) + 1; }
    else { cv.moms.push({ t: S.turn, p: pts, x: text, a: S.age.n }); if (cv.moms.length > 120) cv.moms.shift(); }
    return pts;
  }
  function firstTime(key, cid) { if (S.firsts[key] != null) return false; S.firsts[key] = cid; return true; }
  /* most historic moments come straight from the events the game already announces */
  function momentOf(e) {
    if (!S.age || S.over) return;
    var M = AG.MOMENTS, c = e.civ, cv = c != null && c >= 0 ? S.civs[c] : null;
    if (!cv) return;
    switch (e.type) {
      case 'city': {
        if (!isNation(cv)) return;
        cv.ageCities = (cv.ageCities || 0) + 1;
        moment(c, 'city', cv.ageCities <= 3 ? M.city : 0, 'Founded a city');
        var nc = cityAt(e.x, e.y), cap = citiesOf(c).filter(function (k) { return k.b.palace; })[0];
        if (nc && cap && !cv.colonyAt && tile(cap.x, cap.y).c !== tile(nc.x, nc.y).c) { cv.colonyAt = S.turn; moment(c, 'colony', M.colony, 'Founded the first city across the sea: ' + nc.name); }
        return;
      }
      case 'wonder': { var wn = B[e.w] ? B[e.w].name : 'a wonder'; moment(c, 'wonder', M.wonder, 'Built ' + (/^The /.test(wn) ? wn : 'the ' + wn)); return; }
      case 'nwfound': moment(c, 'nw', M.nwFirst + M.nw, 'First to discover ' + R.NATURAL[e.nw].name); return;
      case 'nwseen': moment(c, 'nw', M.nw, 'Discovered ' + R.NATURAL[e.nw].name); return;
      case 'contact': {
        var o = S.civs[e.other];
        if (isNation(cv) && isNation(o)) { moment(c, 'contact', M.contact, 'Met the ' + o.name); moment(o.id, 'contact', M.contact, 'Met the ' + cv.name); }
        if (o) { cv.metT = cv.metT || {}; cv.metT[o.id] = S.turn; o.metT = o.metT || {}; o.metT[c] = S.turn; }
        return;
      }
      case 'camp': moment(c, 'camp', M.camp, 'Destroyed a barbarian camp'); return;
      case 'great': { var gu = unitById(e.unit); moment(c, 'great', M.great, 'A ' + (gu ? U[gu.type].name : 'Great Person') + ' was born'); return; }
      case 'pantheonfound': moment(c, 'pantheon', M.pantheon, 'Adopted a pantheon'); return;
      case 'religion': {
        var rr = S.rels && S.rels[e.rel];
        if (e.city != null) moment(c, 'religion', M.religion, 'Founded ' + (rr ? rr.name : 'a religion'));
        else moment(c, 'enhance', M.enhance, 'Enhanced ' + (rr ? rr.name : 'their religion'));
        return;
      }
      case 'tech': {
        if (!isNation(cv) || !TECH[e.tech]) return;
        var er = TECH[e.tech].era;
        if (er > (cv.maxEra || 0)) {
          cv.maxEra = er;
          if (firstTime('era' + er, c)) moment(c, 'era', M.eraFirst, 'First nation in the world to enter the ' + R.ERAS[er] + ' era');
          else moment(c, 'era', M.era, 'Entered the ' + R.ERAS[er] + ' era');
        }
        if (er >= worldEra()) moment(c, 'tech', 0, 'Pushed the frontier of learning');
        return;
      }
      case 'gov': {
        if (cv.gov === 'anarchy' || cv.gov === 'despotism') return;
        cv.govHad = cv.govHad || {}; if (cv.govHad[cv.gov]) return; cv.govHad[cv.gov] = S.turn;
        var fg = firstTime('gov' + cv.gov, c);
        moment(c, 'gov', M.gov + (fg ? 1 : 0), 'Adopted ' + R.GOVS[cv.gov].name + (fg ? ', first in the world' : ''));
        return;
      }
      case 'captured': { var ov = S.civs[e.other]; if (ov && !ov.barb) moment(c, 'capture', M.capture, 'Captured a city from the ' + ov.name); return; }
      case 'combat': {
        var win = e.win ? c : e.other, lose = e.win ? e.other : c;
        if (S.civs[lose] && isNation(S.civs[win])) moment(win, 'kill', 0, 'Defeated enemy units');
        return;
      }
      case 'csally': {
        cv.csEver = cv.csEver || {}; if (cv.csEver[e.other]) return; cv.csEver[e.other] = S.turn;
        moment(c, 'csAlly', M.csAlly, 'Became the ally of ' + S.civs[e.other].name); return;
      }
      case 'route': if (!cv.routeAt) { cv.routeAt = S.turn; moment(c, 'firstRoute', M.firstRoute, 'Opened the first trade route'); } else moment(c, 'route', M.route, 'Opened a trade route'); return;
      case 'alliance': if (/formed/.test(e.text)) { moment(c, 'alliance', M.alliance, 'Formed an alliance with the ' + S.civs[e.other].name); moment(e.other, 'alliance', M.alliance, 'Formed an alliance with the ' + cv.name); } return;
      case 'csdone': moment(c, 'quest', 0, 'Completed a city-state quest'); return;
      case 'convert': if (e.other != null) moment(e.other, 'convert', 0, 'Cities converted to their religion'); return;
      case 'liberated': moment(c, 'liberate', M.liberate, 'Liberated ' + S.civs[e.other].name); return;
    }
  }
  function ageTick() {
    ageInit();
    S.cities.forEach(function (c) {
      if (c.size >= 10 && !c.m10) { c.m10 = 1; moment(c.civ, 'size10', AG.MOMENTS.size10, c.name + ' grew to size 10'); }
      if (c.size >= 20 && !c.m20) { c.m20 = 1; moment(c.civ, 'size20', AG.MOMENTS.size20, c.name + ' grew to size 20'); }
    });
    var A = S.age, sc = ageScale(), len = S.turn - A.start, we = worldEra();
    if ((we > A.we && len >= AG.minLen * sc) || len >= AG.maxLen * sc) newAge(we);
  }
  function newAge(we) {
    var A = S.age, nextWe = Math.max(we, A.we), human = null;
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      var th = ageThresh(cv), es = cv.es || 0, prev = ageKind(cv);
      var k = es < th.dark ? 'dark' : es >= th.golden ? (prev === 'dark' ? 'heroic' : 'golden') : 'normal';
      cv.ageHist = (cv.ageHist || []).concat([{ n: A.n, we: A.we, k: prev, es: es, dark: th.dark, golden: th.golden, next: k }]);
      cv.age = k; if (k === 'golden' || k === 'heroic') { cv.goldenN = (cv.goldenN || 0) + 1; cv.gtitles = (cv.gtitles || 0) + 1; }
      cv.es = 0; cv.capN = {}; cv.ageCities = 0; cv.ded = []; cv.darkCard = null; cv.agePick = 1;
      if (cv.human) human = cv;
      else AI.chooseDedications(cv);
    });
    S.age = { n: A.n + 1, start: S.turn, we: nextWe, late: nextWe === A.we ? 1 : 0 };
    fxChanged();
    emit({ type: 'agestart', civ: -1, text: 'A new age begins: the ' + ageName() + '.' });
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      var K = AG.KINDS[cv.age], last = cv.ageHist[cv.ageHist.length - 1];
      emit({ type: 'age', civ: cv.id, kind: cv.age, quiet: !cv.human && cv.age === 'normal',
        text: Nm(cv) + ' enter a ' + K.name + '.',
        you: 'The ' + ageName() + ' begins. With ' + last.es + ' era score (dark below ' + last.dark + ', golden at ' + last.golden + '), your people enter a ' + K.name + '.' });
    });
    return human;
  }
  function setDedications(cid, list, dark) {
    var cv = civ(cid), k = ageKind(cv);
    list = (list || []).filter(function (d, i, a) { return AG.DEDICATIONS[d] && a.indexOf(d) === i; });
    if (list.length !== dedSlots(cv)) return { err: 'Choose ' + dedSlots(cv) + ' dedication' + (dedSlots(cv) > 1 ? 's' : '') + '.' };
    if (k === 'dark' && !AG.DARK[dark]) return { err: 'Choose a Dark Age policy.' };
    cv.ded = list; cv.darkCard = k === 'dark' ? dark : null; cv.agePick = 0; fxChanged();
    return { ok: true };
  }

  /* ---------- opinion: memory, agendas and grievances ----------
     att(a, b) is what a thinks of b: memory (cv.att, from deals, gifts and history) plus agendas and grievances. */
  var GR = R.GRIEVANCE, AGD = R.AGENDAS;
  function mem(a, b) { return (civ(a).att || {})[b] || 0; }
  function persOf(cv) {
    if (cv.pers) return cv.pers;
    var p = {}, t = R.CIVS[cv.ci], base = (altOf(cv) && altOf(cv).pers) || (t && R.PERSONALITY[t.name]) || [5, 5, 5, 5, 5, 5, 5, 5];
    R.FLAVORS.forEach(function (k, i) { p[k] = base[i]; });
    return p;
  }
  function rollPersonality(cv) {
    var t = R.CIVS[cv.ci], base = (altOf(cv) && altOf(cv).pers) || (t && R.PERSONALITY[t.name]) || [5, 5, 5, 5, 5, 5, 5, 5];
    cv.pers = {}; R.FLAVORS.forEach(function (k, i) { cv.pers[k] = Math.max(1, Math.min(10, base[i] + Math.floor(Math.random() * 5) - 2)); });
    cv.aggr = 0.1 + (cv.pers.war - 1) / 9 * 0.8;
    var keys = Object.keys(AGD), hist = altOf(cv) ? altOf(cv).agenda[0] : t && R.AGENDA_OF[t.name] ? R.AGENDA_OF[t.name][0] : keys[0];
    cv.agh = hist;
    var others = keys.filter(function (k) { return k !== hist; });
    cv.agx = others[Math.floor(Math.random() * others.length)];
  }
  function temperament(cv) {
    var p = persOf(cv), out = R.FLAVORS.slice().sort(function (a, b) { return p[b] - p[a]; }).slice(0, 2).map(function (k) { return R.FLAVOR_NAMES[k]; });
    if (p.war <= 3) out[1] = R.FLAVOR_NAMES.peace;
    return out;
  }
  function agendaName(cv, which) {
    if (which === 'h') { var t = R.CIVS[cv.ci], h = altOf(cv) ? altOf(cv).agenda : t && R.AGENDA_OF[t.name]; return h ? h[1] : AGD[cv.agh].name; }
    return AGD[cv.agx].name;
  }
  function agendaKnown(a, viewer) {
    var V = civ(viewer);
    if (V.emb && V.emb[a]) return true;
    if (hasWonder(viewer, 'marcopolo')) return true;
    var t = (V.metT || {})[a];
    return V.met[a] && (t == null || S.turn - t >= R.AGENDA_REVEAL);
  }
  var turnCache = {};
  function tc(key, f) { if (turnCache.S !== S || turnCache.t !== S.turn) turnCache = { S: S, t: S.turn }; if (!(key in turnCache)) turnCache[key] = f(); return turnCache[key]; }
  function wonderCount(cid) { return tc('w' + cid, function () { var n = 0; for (var k in S.wonders) if (hasWonder(cid, k)) n++; return n; }); }
  function shipCount(cid) { return tc('s' + cid, function () { return S.units.filter(function (u) { return u.civ === cid && isShip(u) && U[u.type].a > 0; }).length; }); }
  function milPow(cid) { return tc('m' + cid, function () { return militaryPower(cid); }); }
  function mainRel(cid) {
    return tc('r' + cid, function () {
      var cv = civ(cid); if (cv.rel != null) return cv.rel;
      var n = {}, best = null, bn = 0; citiesOf(cid).forEach(function (c) { if (c.rel != null) { n[c.rel] = (n[c.rel] || 0) + 1; if (n[c.rel] > bn) { bn = n[c.rel]; best = c.rel; } } });
      return best;
    });
  }
  function tradeLinks(a, b) {
    var n = 0;
    citiesOf(a).forEach(function (c) { (c.routes || []).forEach(function (id) { if (cmap[id] && cmap[id].civ === b) n++; }); });
    var ia = civ(a).imp || {}, ib = civ(b).imp || {};
    for (var r in ia) if (ia[r] && ia[r].from === b && ia[r].until > S.turn) n++;
    for (r in ib) if (ib[r] && ib[r].from === a && ib[r].until > S.turn) n++;
    return n;
  }
  /* what agenda k makes leader a think of nation b: a number, positive for 'like' */
  function agendaVal(k, a, b) {
    var A = civ(a), Bv = civ(b), M = R.AGENDA_MAX;
    switch (k) {
      case 'army': { var r = milPow(b) / Math.max(1, milPow(a)); return r >= 1.2 ? 8 : r < 0.5 ? -8 : 0; }
      case 'peace': { var w = Bv.wm || 0; return w >= 40 ? -M : w >= 15 ? -6 : (S.turn - (Bv.lastWarAt || -999) > 60 ? 6 : 0); }
      case 'wonders': { var wa = wonderCount(a), wb = wonderCount(b); return wb > wa ? -Math.min(M, 4 + 3 * (wb - wa)) : wb === 0 ? 4 : 0; }
      case 'scholar': { var ta = Object.keys(A.techs).length, tb = Object.keys(Bv.techs).length; return tb >= ta ? 8 : tb < ta - 4 ? -8 : 0; }
      case 'culture': { var ca = A.culture || 0, cb = Bv.culture || 0; return cb >= ca ? 8 : cb < ca / 2 ? -6 : 0; }
      case 'zealot': { var ra = mainRel(a), rb = mainRel(b); return ra == null || rb == null ? 0 : ra === rb ? 10 : -8; }
      case 'territory': {
        var close = citiesOf(b).some(function (x) { return citiesOf(a).some(function (y) { return dist(x.x, x.y, y.x, y.y) <= 6; }); });
        return close ? -10 : 3;
      }
      case 'merchant': { var n = tradeLinks(a, b); return n ? Math.min(M, 4 * n) : -3; }
      case 'patron': { var cs = S.civs.filter(function (o) { return o.cs && o.alive && o.csAlly === b; }).length; return cs ? -Math.min(M, 4 * cs) : 4; }
      case 'navy': { var sa = shipCount(a), sb = shipCount(b); return sb > sa && sb >= 3 ? -8 : 2; }
      case 'loyal': return (A.betray || {})[b] != null ? -M : allied(a, b) ? 10 : !atWar(a, b) && !(A.wd || {})[b] && S.turn - ((A.metT || {})[b] || 0) > 50 ? 4 : 0;
      case 'wide': return citiesOf(b).length > citiesOf(a).length ? -8 : 3;
    }
    return 0;
  }
  function condemned(cid) { return !!(S.wc && (S.wc.active || []).some(function (r) { return r.id === 'condemn' && r.target === cid; })); }
  /* the parts of a's opinion of b beyond memory: [{ v, x, k }] */
  function opinionMods(a, b) {
    return tc('o' + a + ',' + b, function () {
      var A = civ(a), out = [];
      if (!isNation(A) || !isNation(civ(b)) || a === b) return out;
      if (A.agh) {
        var v = agendaVal(A.agh, a, b);
        if (v) out.push({ v: v, k: 'agenda', x: agendaName(A, 'h') + ': ' + (v > 0 ? AGD[A.agh].like : AGD[A.agh].dislike) });
      }
      if (A.agx) {
        var v2 = Math.round(agendaVal(A.agx, a, b) * 0.75);
        if (v2) out.push({ v: v2, k: 'hidden', x: AGD[A.agx].name + ' (hidden agenda): ' + (v2 > 0 ? AGD[A.agx].like : AGD[A.agx].dislike) });
      }
      var g = grievances(a, b);
      if (g >= 1) out.push({ v: -Math.min(GR.cap, Math.round(g / 2)), k: 'grievance', x: 'Grievances against you (' + g + ')' });
      if (condemned(b)) out.push({ v: -15, k: 'congress', x: 'Condemned by the World Congress' });
      if (napWith(a, b)) out.push({ v: NAP.att, k: 'nap', x: 'Our non-aggression pact' });
      if (twinsBetween(a, b) || twinsBetween(b, a)) out.push({ v: TWN.att, k: 'twin', x: 'Our sister cities' });
      if (civ(b).gov === 'fascism' && civ(a).gov !== 'fascism') out.push({ v: -10, k: 'gov', x: 'Their fascist government' });
      if (fx(b).tariff && citiesOf(a).some(function (c) { return (c.routes || []).some(function (id) { var o = cityById(id); return o && o.civ === b; }); })) out.push({ v: -6, k: 'tariff', x: 'Their tariffs on our trade' });
      memoryMods(a, b).forEach(function (q) { out.push(q); });
      return out;
    });
  }
  function att(a, b) {
    var base = mem(a, b);
    if (!isNation(civ(a)) || !isNation(civ(b))) return base;
    var m = opinionMods(a, b), s = 0; for (var i = 0; i < m.length; i++) s += m[i].v;
    return Math.max(-100, Math.min(100, Math.round(base + s)));
  }
  function grievances(a, b) { return Math.round(((civ(a).gr || {})[b]) || 0); }
  /* victim now holds a grievance against `by`. Witnesses who know `by` think less of them (friends of the victim more so). */
  function grieve(victim, by, pts, why, noWitness) {
    var V = civ(victim), Bv = civ(by);
    if (!V || !Bv || !isNation(V) || !isNation(Bv) || victim === by || !(pts > 0)) return;
    V.gr = V.gr || {}; V.gr[by] = (V.gr[by] || 0) + pts;
    V.grLog = V.grLog || []; V.grLog.push({ t: S.turn, by: by, p: pts, x: why }); if (V.grLog.length > 40) V.grLog.shift();
    if (noWitness) return;
    Bv.wm = (Bv.wm || 0) + pts;
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive || o.id === victim || o.id === by || !o.met[by] || !o.met[victim] || atWar(o.id, victim)) return;
      var f = allied(o.id, victim) || mem(o.id, victim) >= 30 ? GR.friendWitness : GR.witness;
      var d = Math.round(pts * f); if (d) adjAtt(o.id, by, -d);
    });
  }
  /* is a war by a on b justified (b wronged a, or the world condemned b)? */
  function justified(a, b) { return grievances(a, b) >= GR.justify || condemned(b) || emergencyVs(a, b); }
  function grievanceTick() {
    S.civs.forEach(function (cv) {
      if (!isNation(cv)) return;
      if (cv.gr) for (var k in cv.gr) {
        var v = cv.gr[k], war = atWar(cv.id, +k);
        v -= war ? GR.warDecay : Math.max(0.5, v * GR.decay);
        if (v <= 0) delete cv.gr[k]; else cv.gr[k] = v;
      }
      if (cv.wm) { cv.wm = Math.max(0, cv.wm - Math.max(0.3, cv.wm * 0.02)); if (cv.wm < 0.5) delete cv.wm; }
    });
  }

  /* ---------- the World Congress ----------
     S.wc = { next, active: [{ id, target, by }], sess: { turn, res: [...] }, hist: [...] } */
  var WC = R.CONGRESS;
  function wcEvery() { return Math.max(15, Math.round(WC.every * ageScale())); }
  function delegates(cid) {
    var cv = civ(cid); if (!isNation(cv) || !cv.alive) return 0;
    var n = 1; S.civs.forEach(function (o) { if (o.cs && o.alive && o.csAlly === cid) n++; });
    if (isGoldenAge(cv)) n++;
    n += rigVotes(cid);
    return n;
  }
  function wcActive(id) { return S.wc ? (S.wc.active || []).filter(function (r) { return r.id === id; }) : []; }
  function embargoed(a, b) { return a !== b && wcActive('embargo').some(function (r) { return r.target === a || r.target === b; }); }
  function luxBanned(k) { return wcActive('luxban').some(function (r) { return r.target === k; }); }
  function resTargetName(r) {
    var RR = WC.RESOLUTIONS[r.id];
    if (RR.target === 'civ') return civ(r.target).name;
    if (RR.target === 'lux') return R.SPECIALS[r.target].name;
    if (RR.target === 'rel') return S.rels[r.target] ? S.rels[r.target].name : 'a religion';
    return '';
  }
  function resText(r) { return WC.RESOLUTIONS[r.id].desc.replace('{T}', resTargetName(r)); }
  function resTitle(r) { var RR = WC.RESOLUTIONS[r.id]; return RR.name + (RR.target ? ': ' + resTargetName(r) : ''); }
  function luxHeld() { var h = {}; S.civs.forEach(function (o) { if (isNation(o) && o.alive) { var v = resOf(o.id); for (var k in v) if (R.SPECIALS[k].kind === 'luxury') h[k] = (h[k] || 0) + 1; } }); return h; }
  function pickTarget(id, by) {
    var RR = WC.RESOLUTIONS[id], P = civ(by), alive = S.civs.filter(function (o) { return isNation(o) && o.alive; });
    if (RR.target === 'civ') {
      var others = alive.filter(function (o) { return o.id !== by && P.met[o.id]; });
      if (!others.length || alive.length < 3) return null;
      others.sort(P.human ? function (x, y) { return score(y.id) - score(x.id); } : function (x, y) { return att(by, x.id) - att(by, y.id); });
      return others[0].id;
    }
    if (RR.target === 'lux') {
      var h = luxHeld(), mine = resOf(by), ks = Object.keys(h);
      if (!ks.length) return null;
      var lack = ks.filter(function (k) { return !mine[k]; }).sort(function (x, y) { return h[y] - h[x]; });
      return lack.length ? lack[0] : ks[Math.floor(Math.random() * ks.length)];
    }
    if (RR.target === 'rel') {
      if (!S.rels || !S.rels.length) return null;
      var own = S.rels.filter(function (r) { return r.founder === by; })[0];
      if (own) return own.id;
      var mr = mainRel(by); if (mr != null) return mr;
      return S.rels.slice().sort(function (x, y) { return (y.n || 0) - (x.n || 0); })[0].id;
    }
    return undefined;
  }
  function openSession() {
    var alive = S.civs.filter(function (o) { return isNation(o) && o.alive; });
    S.wc.active = []; fxChanged();
    var pool = Object.keys(WC.RESOLUTIONS).filter(function (id) { return (WC.RESOLUTIONS[id].minEra || 0) <= worldEra() && id !== S.wc.lastA && id !== S.wc.lastB; });
    var res = [], tot = 0;
    alive.forEach(function (o) { tot += delegates(o.id); });
    for (var tries = 0; res.length < 2 && tries < 30 && pool.length; tries++) {
      var id = pool[Math.floor(Math.random() * pool.length)];
      var pick = Math.random() * tot, by = alive[0].id;
      for (var i = 0; i < alive.length; i++) { pick -= delegates(alive[i].id); if (pick <= 0) { by = alive[i].id; break; } }
      var tg = pickTarget(id, by);
      if (tg === null) { pool.splice(pool.indexOf(id), 1); continue; }
      res.push({ id: id, target: tg, by: by }); pool.splice(pool.indexOf(id), 1);
    }
    S.wc.lastA = res[0] && res[0].id; S.wc.lastB = res[1] && res[1].id;
    S.wc.next = S.turn + wcEvery(); S.wc.n = (S.wc.n || 0) + 1;
    if (!res.length) return;
    S.wc.sess = { turn: S.turn, res: res };
    var hs = alive.filter(function (o) { return o.human; });
    emit({ type: 'congress', civ: -1, quiet: true, text: 'The World Congress meets to vote on: ' + res.map(resTitle).join('; ') + '.' });
    if (hs.length) { hs.forEach(function (h) { pendFor({ from: h.id, kind: 'congress' }, h.id); }); return; }
    finishCongress(null);
  }
  /* humanVotes: per resolution 'yes', 'no' or null (abstain) */
  function finishCongress(humanVotes) {
    var sess = S.wc && S.wc.sess; if (!sess) return null;
    S.wc.sess = null;
    var out = [];
    sess.res.forEach(function (r, ri) {
      var yes = 0, no = 0, votes = {};
      S.civs.forEach(function (o) {
        if (!isNation(o) || !o.alive) return;
        var d = delegates(o.id), v;
        var lob = sess.lobby && sess.lobby[ri] && sess.lobby[ri][o.id];
        if (o.human) v = !humanVotes ? null : humanVotes.byCiv ? (humanVotes.byCiv[o.id] || [])[ri] || null : humanVotes[ri];
        else if (lob) v = lob;
        else { var s = wcLean(o, r, ri, sess); v = s > 0.5 ? 'yes' : s < -0.5 ? 'no' : null; }
        votes[o.id] = v;
        if (v === 'yes') yes += d; else if (v === 'no') no += d;
      });
      var pass = yes > no;
      if (pass) { S.wc.active.push({ id: r.id, target: r.target, by: r.by }); moment(r.by, 'congress', AG.MOMENTS.congress, 'Their resolution passed the World Congress'); }
      var line = 'World Congress: ' + resTitle(r) + (pass ? ' passes' : ' fails') + ' (' + yes + ' for, ' + no + ' against).';
      emit({ type: 'congress', civ: -1, text: line, res: r, pass: pass, yes: yes, no: no, votes: votes });
      out.push({ res: r, pass: pass, yes: yes, no: no, votes: votes });
    });
    S.wc.hist = (S.wc.hist || []).concat([{ t: S.turn, r: out.map(function (o) { return { id: o.res.id, target: o.res.target, by: o.res.by, pass: o.pass, yes: o.yes, no: o.no }; }) }]).slice(-12);
    fxChanged();
    return out;
  }
  function congressTick() {
    if (S.over) return;
    if (!S.wc) {
      if (S.civs.some(function (o) { return isNation(o) && o.alive && eraOf(o) >= WC.era; })) {
        S.wc = { next: S.turn + 3, active: [], hist: [], n: 0 };
        emit({ type: 'congress', civ: -1, text: 'The nations of the world found the World Congress. Its first session meets in 3 turns.' });
      }
      return;
    }
    if (S.wc.sess && S.turn > S.wc.sess.turn + 1) finishCongress(S.wc.sess.hv ? { byCiv: S.wc.sess.hv } : null);     // the player never voted: they abstain
    if (S.turn >= S.wc.next && !S.wc.sess) openSession();
  }

  /* ---------- natural wonder powers ---------- */
  var nwAdjCache = {};
  function nwAdjAt(i) {
    if (nwAdjCache.S !== S || nwAdjCache.n !== (S.nws || []).length) {
      var m = {};
      (S.nws || []).forEach(function (w) {
        var a = (R.NATURAL[w.k].pow || {}).adj; if (!a) return;
        DIR8.forEach(function (d) { var X = w.x + d[0], Y = w.y + d[1]; if (!inb(X, Y)) return; var k = idx(X, Y), o = m[k] = m[k] || { f: 0, p: 0, t: 0 }; o.f += a.f || 0; o.p += a.p || 0; o.t += a.t || 0; });
      });
      nwAdjCache = { S: S, n: (S.nws || []).length, m: m };
    }
    return nwAdjCache.m[i];
  }
  /* the natural wonders whose tile lies inside city c's borders */
  function nwOfCity(c) { var out = []; (S.nws || []).forEach(function (w) { if (tile(w.x, w.y).own === c.id) out.push(R.NATURAL[w.k]); }); return out; }
  function nwCityPow(c, key) { var v = 0; nwOfCity(c).forEach(function (N) { v += ((N.pow || {}).city || {})[key] || 0; }); return v; }
  /* bonuses from natural wonders held by the same nation within reach of the city */
  function nwNear(c, key) {
    var v = 0;
    (S.nws || []).forEach(function (w) {
      var nr = (R.NATURAL[w.k].pow || {}).near; if (!nr || !nr[key]) return;
      if (tileOwner(w.x, w.y) === c.civ && dist(w.x, w.y, c.x, c.y) <= nr.r) v += nr[key];
    });
    return v;
  }
  function nwDef(v) {
    var m = 0;
    (S.nws || []).forEach(function (w) {
      var d = (R.NATURAL[w.k].pow || {}).def; if (!d || tileOwner(w.x, w.y) !== v.civ) return;
      var c = cityAt(v.x, v.y);
      if (dist(w.x, w.y, v.x, v.y) <= 1 || (c && tile(w.x, w.y).own === c.id)) m = Math.max(m, d);
    });
    return m;
  }
  function nwHeals(u) {
    return (S.nws || []).some(function (w) {
      if (!(R.NATURAL[w.k].pow || {}).heal || tileOwner(w.x, w.y) !== u.civ) return false;
      var c = cityAt(u.x, u.y);
      return dist(w.x, w.y, u.x, u.y) <= 1 || (c && tile(w.x, w.y).own === c.id);
    });
  }
  function nwVolcano() {
    (S.nws || []).forEach(function (w) {
      if (!(R.NATURAL[w.k].pow || {}).erupt || Math.random() > 1 / 140) return;
      var hurt = 0;
      S.units.forEach(function (u) { if (dist(u.x, u.y, w.x, w.y) <= 2 && u.hp > 1) { u.hp = Math.max(1, u.hp - 3); hurt++; } });
      var rich = [];
      S.cities.forEach(function (c) { if (dist(c.x, c.y, w.x, w.y) <= 4) { c.silt = S.turn + 10; rich.push(c.name); } });
      emit({ type: 'disaster', civ: -1, x: w.x, y: w.y, quiet: !rich.length && !hurt,
        text: R.NATURAL[w.k].name + ' erupts!' + (hurt ? ' Units nearby are hurt.' : '') + (rich.length ? ' Ash will make the fields of ' + rich.join(', ') + ' rich for 10 turns.' : '') });
    });
  }

  /* ---------- policy cards ---------- */
  function polSlots(cv) { return R.POLICY_SLOTS[cv.gov || 'despotism'] || R.POLICY_SLOTS.despotism; }
  function polAvailable(cv) { return Object.keys(R.POLICIES).filter(function (id) { return knows(cv, R.POLICIES[id].tech); }); }
  function polCanChange(cv) { return !!cv.polFree || S.turn - (cv.polAt == null ? -999 : cv.polAt) >= R.POLICY_EVERY; }
  function polWait(cv) { return polCanChange(cv) ? 0 : R.POLICY_EVERY - (S.turn - cv.polAt); }
  /* drop cards that no longer have a slot (after a change of government) */
  function polTrim(cv) {
    cv.pol = cv.pol || {}; var sl = polSlots(cv);
    for (var k in R.POLICY_KINDS) { cv.pol[k] = (cv.pol[k] || []).filter(function (id) { return R.POLICIES[id] && R.POLICIES[id].slot === k; }).slice(0, sl[k]); }
    fxChanged();
  }
  /* put a whole new set of cards in play: { military: [...], economic: [...], civic: [...] } */
  function setPolicies(cid, set) {
    var cv = civ(cid);
    if (!polCanChange(cv)) return { err: 'You can change policies again in ' + polWait(cv) + ' turns.' };
    var sl = polSlots(cv), out = {}, used = {};
    for (var k in R.POLICY_KINDS) {
      var l = (set[k] || []).filter(function (id) { return id && !used[id]; });
      if (l.length > sl[k]) return { err: 'Your government has only ' + sl[k] + ' ' + R.POLICY_KINDS[k].toLowerCase() + ' slot' + (sl[k] === 1 ? '' : 's') + '.' };
      for (var i = 0; i < l.length; i++) {
        var P = R.POLICIES[l[i]];
        if (!P || P.slot !== k) return { err: 'That card does not fit that slot.' };
        if (!knows(cv, P.tech)) return { err: P.name + ' needs ' + TECH[P.tech].name + '.' };
        used[l[i]] = 1;
      }
      out[k] = l;
    }
    var same = cv.pol && Object.keys(R.POLICY_KINDS).every(function (k) { return (cv.pol[k] || []).join() === out[k].join(); });
    if (same) return { ok: true, same: true };
    cv.pol = out; cv.polAt = S.turn; cv.polFree = 0; fxChanged(); resChanged();
    if (cv.human) emit({ type: 'policy', civ: cid, quiet: true, text: 'New policies are in force.' });
    return { ok: true };
  }
  function nwCulture(c) {
    var v = 0, l = S.nws || [];
    for (var i = 0; i < l.length; i++) if (tile(l[i].x, l[i].y).own === c.id) v += R.NATURAL[l[i].k].cult || 0;
    return v;
  }
  function isAir(u) { return U[u.type].kind === 'air'; }
  /* buildings whose effects count: a unique building replaces (and also counts as) a standard one */
  function bList(c) {
    var out = [], rep = null;
    for (var k in c.b) { var b = B[k]; if (!b || b.space) continue; out.push(k); if (b.replaces) (rep = rep || {})[b.replaces] = 1; }
    return rep ? out.filter(function (k) { return !rep[k]; }) : out;
  }
  function bSum(c, f) { var s = 0, l = bList(c); for (var i = 0; i < l.length; i++) if (B[l[i]][f]) s += B[l[i]][f]; return s; }
  function bMax(c, f) { var s = 0, l = bList(c); for (var i = 0; i < l.length; i++) if (B[l[i]][f] > s) s = B[l[i]][f]; return s; }
  function fullMv(u) {                                        // movement is counted in thirds (roads cost 1)
    var ut = U[u.type], m = ut.m, f = fx(u.civ);
    if (ut.kind === 'ship') m += (f.shipMoves || 0) + (hasWonder(u.civ, 'lighthouse') && eraOf(civ(u.civ)) < 4 ? 1 : 0) + (hasWonder(u.civ, 'magellan') ? 2 : 0);
    if (ut.mounted) m += f.mountedMoves || 0;
    if (u.pr) m += promoMoves(u);
    if (u.chill === S.turn && m > 1) m -= 1;                  // caught in a blizzard
    return m * 3;
  }
  function coastal(c) { for (var k = 0; k < 8; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && isWater(X, Y)) return true; } return false; }
  function hasRoad(x, y) { return !!tile(x, y).road || !!cityAt(x, y); }
  function cargoOf(ship) { return S.units.filter(function (c) { return c.on === ship.id; }); }
  function shipWithRoom(cid, x, y, air) {
    var here = unitsAt(x, y);
    for (var i = 0; i < here.length; i++) {
      var s = here[i]; if (s.civ !== cid || !isShip(s)) continue;
      var cargo = cargoOf(s), nAir = cargo.filter(isAir).length;
      if (air ? (U[s.type].aircap || 0) > nAir : (U[s.type].cap || 0) > cargo.length - nAir) return s;
    }
    return null;
  }

  /* ---------- map generation ---------- */
  var GEN = { sea: 0, rain: 0, temp: 0, age: 'normal' };   // set from the advanced settings before a map is made
  /* Map kinds made by genMap (Earth is drawn from real data). Each is built from soft elliptical "blobs" of land
     plus layered noise, with a different recipe per kind and random variety in every recipe. */
  var MAP_KINDS = ['continents', 'pangaea', 'smallcont', 'archipelago', 'terra', 'inland', 'highlands', 'fractal', 'lakes', 'serpent', 'shattered', 'mirror', 'hemispheres', 'iceage', 'islandcont'];
  function genMap(w, h, seed, type) {
    var r = mulberry(seed), band = TP.band;
    // a globe: rows run north to south, columns wrap; noise is sampled in move units (U across, V down)
    function rim(x, y) { if (band) { var rw = x + y; return rw < 1 || rw >= h - 1; } return x < 1 || y < 1 || x >= w - 1 || y >= h - 1; }
    var scale = w / 58, centers = null, seaFrac = 0.56, ring = null, edge = false, rough = 0, startBox = null, channel = 0, mirror = false, lakeMul = 1, cold = 0;
    function rr(a, b) { return a + r() * (b - a); }
    function lobes(c, n, sz) {     // bumps around a blob's rim so no landmass is a plain ellipse
      for (var k = 0; k < n; k++) {
        var ang = r() * Math.PI * 2, f = rr(0.45, 0.8), ca = Math.cos(c[4]), sa = Math.sin(c[4]);
        var ox = Math.cos(ang) * c[2] * f, oy = Math.sin(ang) * c[3] * f;
        centers.push([c[0] + ox * ca - oy * sa, c[1] + ox * sa + oy * ca, c[2] * sz * rr(0.6, 1), c[3] * sz * rr(0.5, 0.9), r() * Math.PI, c[5]]);
      }
    }
    function isles(n, lo, hi, band) {
      for (var k = 0; k < n; k++) { var sz = rr(lo, hi); centers.push([rr(-0.88, 0.88), band ? (r() < 0.5 ? -1 : 1) * rr(0.5, 0.85) : rr(-0.85, 0.85), sz, sz * rr(1, 1.6), r() * Math.PI]); }
    }
    if (type === 'continents') {
      // two to four continents (more on big maps), in a row or a grid, each with its own size, tilt and lobes
      var kc = scale > 1.4 ? 3 + Math.floor(r() * 4) : 2 + Math.floor(r() * 3), main = [];
      centers = [];
      if (kc <= 3) for (var ci = 0; ci < kc; ci++) main.push([(ci / Math.max(1, kc - 1)) * (kc === 2 ? 1.05 : 1.3) - (kc === 2 ? 0.525 : 0.65) + rr(-0.08, 0.08), rr(-0.25, 0.25), (kc === 2 ? 0.34 : 0.27) * rr(0.8, 1.15), rr(0.5, 0.7), rr(-0.35, 0.35)]);
      else { var cols = Math.ceil(kc / 2); for (ci = 0; ci < kc; ci++) { var row = ci % 2, col = Math.floor(ci / 2); main.push([(col / Math.max(1, cols - 1)) * 1.4 - 0.7 + (row ? rr(0.05, 0.2) : -rr(0.05, 0.2)) * (cols > 1 ? 1 : 0), (row ? 0.38 : -0.38) + rr(-0.08, 0.08), (0.92 / cols) * rr(0.42, 0.55), rr(0.26, 0.36), rr(-0.5, 0.5)]); } }
      main.forEach(function (c, k) { c[5] = 'm' + k; centers.push(c); lobes(c, 1 + Math.floor(r() * 3), 0.55); });
      channel = 0.35;
      isles(Math.round((4 + Math.floor(r() * 5)) * Math.max(1, scale)), 0.06, 0.12, true);
      seaFrac = 0.6;
    } else if (type === 'smallcont') {
      // five to nine mid-sized lands scattered across the sea
      var ks = Math.round((5 + Math.floor(r() * 3)) * Math.max(1, scale * 0.8)); centers = [];
      var gc = Math.ceil(Math.sqrt(ks * 1.6)), gr = Math.ceil(ks / gc), cells = [];
      for (var gy = 0; gy < gr; gy++) for (var gx = 0; gx < gc; gx++) cells.push([gx, gy]);
      for (ci = cells.length - 1; ci > 0; ci--) { var cj = Math.floor(r() * (ci + 1)), tc = cells[ci]; cells[ci] = cells[cj]; cells[cj] = tc; }
      for (ci = 0; ci < ks; ci++) {
        var cx = ((cells[ci][0] + rr(0.3, 0.7)) / gc) * 1.75 - 0.875, cy = ((cells[ci][1] + rr(0.3, 0.7)) / gr) * 1.6 - 0.8;
        var c0 = [cx, cy, (0.85 / gc) * rr(0.45, 0.6), (0.8 / gr) * rr(0.45, 0.6), r() * Math.PI, 's' + ci]; centers.push(c0); lobes(c0, 1 + Math.floor(r() * 2), 0.5);
      }
      isles(Math.round(4 * Math.max(1, scale)), 0.05, 0.09);
      seaFrac = 0.62; channel = 0.4;
    } else if (type === 'archipelago') {
      // a scatter of islands, from large to tiny: every nation needs boats early
      var ki = Math.round((11 + Math.floor(r() * 6)) * Math.max(1, scale)); centers = [];
      var ac = Math.ceil(Math.sqrt(ki * 1.5)), ar = Math.ceil(ki / ac);
      for (ci = 0; ci < ki; ci++) {
        var col2 = ci % ac, row2 = Math.floor(ci / ac);
        var bsz = rr(0.55, 1.1) / Math.sqrt(ki / 9);
        centers.push([((col2 + rr(0.25, 0.75)) / ac) * 1.8 - 0.9, ((row2 + rr(0.25, 0.75)) / ar) * 1.7 - 0.85, 0.12 * bsz, 0.15 * bsz * rr(0.8, 1.4), r() * Math.PI]);
      }
      isles(Math.round(8 * Math.max(1, scale)), 0.04, 0.07);
      seaFrac = 0.68; channel = 0.45;
    } else if (type === 'terra') {
      // an Old World where every nation begins, and an empty New World across the deep ocean
      var left = r() < 0.5, sx = left ? -1 : 1; centers = [];
      var ow = [sx * rr(0.4, 0.5), rr(-0.1, 0.1), rr(0.4, 0.46), rr(0.62, 0.74), rr(-0.25, 0.25), 'old']; centers.push(ow); lobes(ow, 3 + Math.floor(r() * 2), 0.45);
      var nwc = [-sx * rr(0.58, 0.66), rr(-0.15, 0.15), rr(0.2, 0.26), rr(0.55, 0.72), rr(-0.3, 0.3), 'new']; centers.push(nwc); lobes(nwc, 2, 0.5);
      for (ci = 0; ci < Math.round(4 * Math.max(1, scale)); ci++) { var ts = rr(0.05, 0.09); centers.push([-sx * rr(0.3, 0.9), rr(-0.8, 0.8), ts, ts * 1.3, r() * Math.PI]); }
      startBox = left ? [0, 0.5] : [0.5, 1];
      seaFrac = 0.6; channel = 0.5;
    } else if (type === 'inland') {
      // a ring of land around a great inland sea, open to the ocean in places
      ring = [rr(-0.08, 0.08), rr(-0.06, 0.06), rr(0.56, 0.64), rr(0.2, 0.26), r() * Math.PI * 2, r() < 0.5 ? null : r() * Math.PI * 2];
      centers = []; isles(Math.round(3 * Math.max(1, scale)), 0.05, 0.08);
      seaFrac = 0.6;
    } else if (type === 'serpent') {
      // one long winding continent: a chain of blobs along a wave from one side of the world to the other
      centers = []; var segs = Math.round(9 * Math.max(1, scale * 0.8)), amp = rr(0.35, 0.55), ph = r() * Math.PI * 2, waves = rr(1, 1.8);
      for (ci = 0; ci < segs; ci++) {
        var f0 = ci / (segs - 1), sxp = f0 * 1.76 - 0.88, syp = Math.sin(ph + f0 * Math.PI * 2 * waves) * amp;
        var dyp = Math.cos(ph + f0 * Math.PI * 2 * waves) * amp * Math.PI * 2 * waves / 1.76;
        centers.push([sxp, syp, rr(0.13, 0.17) * 9 / segs * 1.3, rr(0.16, 0.22), Math.atan(dyp), 'snake']);
      }
      isles(Math.round(4 * Math.max(1, scale)), 0.05, 0.09);
      seaFrac = 0.66;
    } else if (type === 'shattered') {
      // one great land broken into many pieces by narrow straits: neighbours are close, but boats help early
      centers = []; var kp = Math.round(rr(9, 13) * Math.max(1, scale * 0.8)), pc = Math.ceil(Math.sqrt(kp * 1.4)), pr = Math.ceil(kp / pc);
      for (ci = 0; ci < kp; ci++) {
        var cxs = ((ci % pc + rr(0.35, 0.65)) / pc) * 1.5 - 0.75, cys = ((Math.floor(ci / pc) + rr(0.35, 0.65)) / pr) * 1.3 - 0.65;
        centers.push([cxs, cys, (1.05 / pc) * rr(0.6, 0.8), (0.95 / pr) * rr(0.6, 0.8), r() * Math.PI, 'p' + ci]);
      }
      channel = 0.16; seaFrac = 0.55;
    } else if (type === 'mirror') {
      // two matching halves: the west is made at random and the east is its mirror image, for a fair start
      mirror = true; centers = [];
      var hm = [rr(-0.62, -0.42), rr(-0.15, 0.15), rr(0.32, 0.42), rr(0.5, 0.7), rr(-0.4, 0.4), 'w']; centers.push(hm); lobes(hm, 2 + Math.floor(r() * 2), 0.5);
      for (ci = 0; ci < Math.round(2 * Math.max(1, scale)); ci++) { var ms = rr(0.05, 0.09); centers.push([rr(-0.9, -0.15), rr(-0.8, 0.8), ms, ms * 1.3, r() * Math.PI]); }
      seaFrac = 0.6;
    } else if (type === 'hemispheres') {
      // two great continents, east and west, with a wide ocean between them scattered with islands
      centers = [];
      [-1, 1].forEach(function (sd, k) {
        var hc = [sd * rr(0.55, 0.62), rr(-0.12, 0.12), rr(0.27, 0.33), rr(0.6, 0.72), rr(-0.3, 0.3), 'h' + k]; centers.push(hc); lobes(hc, 2 + Math.floor(r() * 2), 0.5);
      });
      for (ci = 0; ci < Math.round(7 * Math.max(1, scale)); ci++) { var hs = rr(0.05, 0.1); centers.push([rr(-0.22, 0.22), rr(-0.8, 0.8), hs, hs * rr(1, 1.5), r() * Math.PI]); }
      channel = 0.5; seaFrac = 0.62;
    } else if (type === 'iceage') {
      // a cold world with low seas: three wide lands joined by bridges of land, broad ice and tundra, little warm farmland
      centers = []; var ia = r() * Math.PI * 2;
      for (ci = 0; ci < 3; ci++) {
        var an = ia + ci * Math.PI * 2 / 3, ic = [Math.cos(an) * 0.58, Math.sin(an) * 0.42, rr(0.22, 0.27), rr(0.32, 0.4), r() * Math.PI, 'i' + ci];
        centers.push(ic); lobes(ic, 2, 0.5);
      }
      for (ci = 0; ci < 3; ci++) { var a0 = ia + ci * Math.PI * 2 / 3 + Math.PI / 3; centers.push([Math.cos(a0) * 0.34, Math.sin(a0) * 0.25, 0.07, 0.16, a0, 'i' + ci], [Math.cos(a0) * 0.34, Math.sin(a0) * 0.25, 0.16, 0.07, a0, 'i' + ((ci + 1) % 3)]); }
      cold = 0.38; seaFrac = 0.56;
    } else if (type === 'islandcont') {
      // one great continent in the middle of an ocean full of islands, large and small
      var icm = [rr(-0.06, 0.06), rr(-0.05, 0.05), rr(0.36, 0.42), rr(0.42, 0.5), rr(-0.3, 0.3), 'main']; centers = [icm]; lobes(icm, 2 + Math.floor(r() * 2), 0.45);
      for (ci = 0; ci < Math.round(20 * Math.max(1, scale)); ci++) {
        var ang1 = r() * Math.PI * 2, rad1 = rr(0.68, 0.92), is1 = rr(0.05, 0.11);
        centers.push([Math.cos(ang1) * rad1, Math.sin(ang1) * rad1 * 0.9, is1, is1 * rr(1, 1.6), r() * Math.PI, 'isle' + ci]);
      }
      channel = 0.5; seaFrac = 0.62;
    } else if (type === 'lakes') {
      // a broad land riddled with lakes, big and small, and more rivers than anywhere else
      var lm = [rr(-0.1, 0.1), rr(-0.06, 0.06), rr(0.66, 0.78), rr(0.58, 0.7), rr(-0.25, 0.25)]; centers = [lm];
      lobes(lm, 2 + Math.floor(r() * 2), 0.45); isles(Math.round(2 * Math.max(1, scale)), 0.05, 0.08);
      lakeMul = 6; seaFrac = 0.5;
    } else if (type === 'fractal') {
      // no plan at all: coasts, bays and islands straight from the noise
      edge = true; seaFrac = 0.6;
    } else {
      // one landmass (also Highlands): a tilted, lobed supercontinent with a few islands offshore
      var pm = [rr(-0.12, 0.12), rr(-0.08, 0.08), rr(0.62, 0.78), rr(0.55, 0.72), rr(-0.3, 0.3)]; centers = [pm];
      lobes(pm, 2 + Math.floor(r() * 3), 0.42);
      isles(Math.round((2 + Math.floor(r() * 4)) * Math.max(1, scale)), 0.05, 0.09);
      if (type === 'highlands') rough = 1;
      seaFrac = 0.56;
    }
    function layer(cell) {
      var per = band ? Math.max(2, Math.round(w / cell)) : 0, cw = band ? w / per : cell;
      var gw = band ? per : Math.ceil(w / cell) + 2, gh = Math.ceil((band ? h / 2 : h) / cell) + 2, g = [];
      for (var i = 0; i < gw * gh; i++) g.push(r());
      return function (x, y) {
        var fx = x / cw, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        var sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), ix1 = ix + 1;
        if (band) { ix = ((ix % per) + per) % per; ix1 = (ix + 1) % per; }
        var a = g[iy * gw + ix], b = g[iy * gw + ix1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
    }
    var n1 = layer(9 * Math.max(1, scale * 0.85)), n2 = layer(4.5 * Math.max(1, scale * 0.7)), n3 = layer(2.2), m1 = layer(7 * Math.max(1, scale * 0.8)), m2 = layer(3);
    // how ragged the coasts are differs from map to map
    var wA = edge ? 0.6 : rr(0.45, 0.6), wB = edge ? 0.3 : rr(0.25, 0.38), wC = 1 - wA - wB, fall = edge ? 0 : rr(0.7, 0.9);
    var N = w * h, elev = new Float32Array(N), moist = new Float32Array(N), lat = new Float32Array(N), UU = new Float32Array(N), VV = new Float32Array(N);
    for (var i0 = 0; i0 < N; i0++) {
      var x, y, nx, ny;
      if (band) { var rw0 = (i0 / w) | 0; x = (i0 % w) + (rw0 & 1) * 0.5; y = rw0 / 2; nx = x / w * 2 - 1; ny = rw0 / (h - 1) * 2 - 1; }
      else { x = i0 % w; y = (i0 / w) | 0; nx = x / (w - 1) * 2 - 1; ny = y / (h - 1) * 2 - 1; }
      if (mirror && nx > 0) { nx = -nx; x = band ? w - x : w - 1 - x; }
      UU[i0] = x; VV[i0] = y;
      var d2 = 9, gA = -1, dA = 9, dB = 9;
      if (centers) for (var cc = 0; cc < centers.length; cc++) {
        var C = centers[cc], qx = nx - C[0], qy = ny - C[1];
        if (band) qx -= 2 * Math.round(qx / 2);
        var ca = Math.cos(C[4] || 0), sa = Math.sin(C[4] || 0);
        var ax = (qx * ca + qy * sa) / C[2], ay = (-qx * sa + qy * ca) / C[3], dd2 = (ax * ax + ay * ay) * 0.5, gid = C[5] == null ? cc : C[5];
        d2 = Math.min(d2, dd2);
        // nearest and second-nearest separate landmass: a channel of sea is cut along the line between them
        if (dd2 < dA) { if (gid !== gA) dB = dA; dA = dd2; gA = gid; } else if (gid !== gA && dd2 < dB) dB = dd2;
      }
      var rgx = nx - (ring ? ring[0] : 0); if (band) rgx -= 2 * Math.round(rgx / 2);
      if (ring) { var rd = Math.sqrt(Math.pow(rgx / 0.95, 2) + Math.pow((ny - ring[1]) / 0.85, 2)); d2 = Math.min(d2, Math.pow((rd - ring[2]) / ring[3], 2) * 0.5); }
      if (edge) { var ex = band ? 0 : Math.max(0, Math.abs(nx) - 0.8) / 0.2, ey = Math.max(0, Math.abs(ny) - 0.75) / 0.25; d2 = (ex * ex + ey * ey) * 0.8; }
      var i = i0;
      elev[i] = n1(x, y) * wA + n2(x, y) * wB + n3(x, y) * wC - d2 * fall;
      if (ring) { var rin = Math.sqrt(Math.pow(rgx / 0.95, 2) + Math.pow((ny - ring[1]) / 0.85, 2)); if (rin < ring[2] - ring[3] * 0.5) elev[i] -= (ring[2] - ring[3] * 0.5 - rin) * 1.2;
        // one or two straits to the outer ocean
        var ang0 = Math.atan2((ny - ring[1]) / 0.85, rgx / 0.95);
        [ring[4], ring[5]].forEach(function (sa0) { if (sa0 == null) return; var da = Math.abs(((ang0 - sa0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (da < 0.13) elev[i] -= Math.min(1, (0.13 - da) / 0.07) * 0.9; }); }
      if (channel && dB < 9) { var gap = Math.sqrt(dB) - Math.sqrt(dA); if (gap < channel) elev[i] -= (channel - gap) / channel * 0.45; }
      moist[i] = m1(x, y) * 0.7 + m2(x, y) * 0.3;
      lat[i] = Math.abs(ny);
    }
    var sorted = Array.prototype.slice.call(elev).sort(function (a, b) { return a - b; });
    var sea = sorted[Math.floor(N * (seaFrac + GEN.sea))];
    var land = [];
    for (i = 0; i < N; i++) if (elev[i] > sea) land.push(i);
    // high ground: elevation plus ridge lines, so mountains run in chains rather than lumps
    var rdg = layer(3.5), hiE = new Float32Array(N);
    land.slice().sort(function (a, b) { return elev[a] - elev[b]; }).forEach(function (ii, k) { hiE[ii] = (k / land.length) * 0.55 + Math.pow(1 - Math.abs(rdg(UU[ii], VV[ii]) * 2 - 1), 2) * 0.45; });
    var byE = land.slice().sort(function (a, b) { return hiE[b] - hiE[a]; });
    var byM = land.slice().sort(function (a, b) { return moist[a] - moist[b]; });
    var terr = new Array(N).fill('ocean'), mrank = new Float32Array(N);
    byM.forEach(function (ii, k) { mrank[ii] = k / byM.length; });
    land.forEach(function (ii) {
      var q = Math.max(0, Math.min(0.999, mrank[ii] + GEN.rain - cold * 0.3)), L = lat[ii] - GEN.temp + cold, t;
      if (L > 0.9) t = 'glacier';
      else if (L > 0.8) t = q > 0.7 ? 'forest' : 'tundra';
      else if (q < 0.16 && L < 0.62) t = 'desert';
      else if (q < 0.42) t = 'plains';
      else if (q < 0.72) t = 'grass';
      else t = L < 0.38 ? 'jungle' : 'forest';
      terr[ii] = t;
    });
    // world age: young worlds are rugged, old ones worn flat; Highlands add more on top
    var mtn = (GEN.age === 'young' ? 0.1 : GEN.age === 'old' ? 0.045 : 0.07) + rough * 0.05, hil = (GEN.age === 'young' ? 0.25 : GEN.age === 'old' ? 0.14 : 0.19) + rough * 0.13;
    byE.forEach(function (ii, k) {
      var q = k / byE.length;
      if (terr[ii] === 'glacier') return;
      if (q < mtn) terr[ii] = 'mountains'; else if (q < hil) terr[ii] = 'hills';
      else if (q > 0.8 && mrank[ii] > 0.55 && lat[ii] < 0.8 && r() < 0.45) terr[ii] = 'swamp';
    });
    // rivers run downhill from high ground to the sea, along tile edges (4 directions)
    // lakes: small pockets of water in low ground well inland (many more in the Highlands)
    var nl = Math.round(land.length / (rough ? rr(70, 110) : rr(180, 420)) * lakeMul);
    for (var li = 0, ltries = 0; li < nl && ltries < nl * 30; ltries++) {
      var l0 = land[Math.floor(r() * land.length)], lx = xOf(l0), ly = yOf(l0), inner = true;
      for (var dy3 = -2; dy3 <= 2 && inner; dy3++) for (var dx3 = -2; dx3 <= 2; dx3++) { var X3 = lx + dx3, Y3 = ly + dy3; if (!inb(X3, Y3) || terr[idx(X3, Y3)] === 'ocean') { inner = false; break; } }
      if (!inner || terr[l0] === 'mountains' || terr[l0] === 'glacier') continue;
      var lake = [l0], want = 2 + Math.floor(r() * (lakeMul > 1 ? 18 : 5));
      for (var lit = 0; lake.length < want && lit < want * 6; lit++) {
        var lc = lake[Math.floor(r() * lake.length)], lnx = xOf(lc) + DIR8[Math.floor(r() * 4) * 2][0], lny = yOf(lc) + DIR8[Math.floor(r() * 4) * 2][1];
        if (rim(lnx, lny)) break;
        var lj = idx(lnx, lny); if (lake.indexOf(lj) < 0 && terr[lj] !== 'mountains') lake.push(lj); else if (lakeMul === 1 && r() < 0.3) break;
      }
      lake.forEach(function (j) { terr[j] = 'ocean'; });
      li++;
    }
    var river = new Uint8Array(N), nr = Math.round(land.length / rr(45, 75) * (lakeMul > 1 ? 1.6 : 1)), D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var rv = 0, rtries = 0; rv < nr && rtries < nr * 25; rtries++) {
      var s0 = byE[Math.floor(r() * byE.length * 0.4)];
      if (river[s0]) continue;
      var touch = false;
      for (var t4 = 0; t4 < 4; t4++) { var tx4 = xOf(s0) + D4[t4][0], ty4 = yOf(s0) + D4[t4][1]; if (inb(tx4, ty4) && river[idx(tx4, ty4)]) touch = true; }
      if (touch) continue;
      var path = [s0], cur = s0, ok = false;
      for (var st = 0; st < 70; st++) {
        var cx0 = xOf(cur), cy0 = yOf(cur), best = -1, be = 1e9, end = false;
        for (var d4 = 0; d4 < 4; d4++) {
          var X4 = cx0 + D4[d4][0], Y4 = cy0 + D4[d4][1];
          if (!inb(X4, Y4) || rim(X4, Y4)) continue;
          var j4 = idx(X4, Y4);
          if (terr[j4] === 'ocean' || river[j4]) { end = true; break; }
          if (path.indexOf(j4) >= 0) continue;
          var hugs = false;     // don't run alongside our own earlier course
          for (var k4 = 0; k4 < 4 && !hugs; k4++) { var hx4 = X4 + D4[k4][0], hy4 = Y4 + D4[k4][1]; if (!inb(hx4, hy4)) continue; var hj = idx(hx4, hy4); if (hj !== cur && path.indexOf(hj) >= 0) hugs = true; }
          if (hugs) continue;
          var e4 = elev[j4] + r() * 0.01; if (e4 < be) { be = e4; best = j4; }
        }
        if (end) { ok = true; break; }
        if (best < 0) break;
        path.push(best); cur = best;
      }
      if (ok && path.length >= 3) { path.forEach(function (j) { river[j] = 1; }); rv++; }
    }
    var tiles = [], rot = band ? Math.floor(r() * w) : 0;
    for (i = 0; i < N; i++) { var tl = { t: terr[i], sp: null, own: -1, v: Math.floor(r() * 4), c: -1 }; if (river[i]) tl.river = 1; tiles.push(tl); }
    if (rot) {     // turn the globe so the old map edge falls anywhere, often across a continent
      var turned = new Array(N);
      for (i = 0; i < N; i++) { var rw1 = (i / w) | 0; turned[rw1 * w + ((i % w) + rot) % w] = tiles[i]; }
      tiles = turned;
    }
    if (band) polarIce(tiles, w, h);
    markDeep(tiles, w, h);
    placeResources(tiles, w, h, r);
    // a mirrored world: copy the west onto the east exactly, lakes, rivers and resources too
    var mi = null, west = null;
    if (mirror) {
      mi = function (i) {
        if (!band) { var yy = (i / w) | 0; return yy * w + (w - 1 - i % w); }
        var rm = (i / w) | 0, c0 = ((i % w) - rot + w) % w, cm = (((w - c0 - (rm & 1)) % w) + w) % w;
        return rm * w + (cm + rot) % w;
      };
      west = function (i) {
        if (!band) return i % w < (w - 1) / 2;
        var rm = (i / w) | 0, c0 = ((i % w) - rot + w) % w; return c0 + (rm & 1) * 0.5 < w / 2;
      };
      for (i = 0; i < N; i++) if (west(i)) { var src = tiles[i], cp = JSON.parse(JSON.stringify(src)); cp.v = tiles[mi(i)].v; tiles[mi(i)] = cp; }
    }
    var g = components(tiles, w, h, tiles.filter(function (t) { return t.t !== 'ocean' && !t.pole; }).length, r);
    g.startBox = startBox; g.rot = rot / w; g.mirror = mi; g.west = west;
    return g;
  }
  /* the real Earth (from Freeciv's scenario maps); resources are scattered fresh each game */
  var ECODE = { o: 'ocean', g: 'grass', p: 'plains', d: 'desert', t: 'tundra', f: 'forest', h: 'hills', m: 'mountains', j: 'jungle', s: 'swamp', i: 'glacier' };
  function earthMap(em, seed) {
    var r = mulberry(seed), tiles = [], land = 0, w = TP.w, h = TP.h;
    for (var i = 0; i < w * h; i++) {
      var q = earthCell(em, i), t = { t: ECODE[em.rows[q[1]][q[0]]], sp: null, own: -1, v: Math.floor(r() * 4), c: -1 };
      if (em.river[q[1] * em.w + q[0]] === '1' && t.t !== 'ocean') t.river = 1;
      tiles.push(t);
    }
    if (TP.band) polarIce(tiles, w, h);
    tiles.forEach(function (t) { if (t.t !== 'ocean' && !t.pole) land++; });
    markDeep(tiles, w, h);
    placeResources(tiles, w, h, r);
    return components(tiles, w, h, land, r);
  }
  /* globe Earth: the real map (columns are longitude, rows latitude) sampled onto the wrapping rows */
  function earthDims(em) { var P = Math.round(em.w * 0.56); return [P, P * 2]; }    // true proportions: as far round as from pole to pole
  function earthCell(em, i) {
    if (!TP.band) return [i % em.w, (i / em.w) | 0];
    var r0 = (i / TP.w) | 0, c0 = i % TP.w, lon = (c0 + (r0 & 1) * 0.5 + 0.25) / TP.w, lat = (r0 + 0.5) / TP.h;
    return [Math.min(em.w - 1, Math.floor(lon * em.w)), Math.min(em.h - 1, Math.floor(lat * em.h))];
  }
  /* a place given on the real map ([column, row]) as globe coordinates */
  function earthPos(em, p) {
    if (!TP.band) return p;
    var r0 = Math.max(1, Math.min(TP.h - 2, Math.round((p[1] + 0.5) / em.h * TP.h - 0.5))), c0 = Math.round((p[0] + 0.5) / em.w * TP.w - 0.25 - (r0 & 1) * 0.5);
    c0 = ((c0 % TP.w) + TP.w) % TP.w;
    var i = r0 * TP.w + c0; return [xOf(i), yOf(i)];
  }
  /* the top and bottom rows of a globe are solid polar ice that nothing can cross */
  function polarIce(tiles, w, h) {
    for (var i = 0; i < w * h; i++) { var r0 = (i / w) | 0; if (r0 === 0 || r0 === h - 1) { tiles[i].t = 'glacier'; tiles[i].pole = 1; delete tiles[i].river; } }
  }
  /* Mountains cannot be crossed (until a tunnel is dug), so no valley may be sealed off: wherever a range splits a landmass,
     the lowest way through it becomes a pass of hills. Pieces of land smaller than 3 tiles are left as they are. */
  function carvePasses(tiles, w, h) {
    var N = w * h, i, land = function (k) { return tiles[k].t !== 'ocean' && !tiles[k].pole; }, open = function (k) { return land(k) && tiles[k].t !== 'mountains'; };
    function nbrs(k, f) { var x = xOf(k), y = yOf(k); for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (inb(X, Y)) f(idx(X, Y)); } }
    // landmasses, mountains included
    var mass = new Int32Array(N).fill(-1), nm = 0;
    for (i = 0; i < N; i++) { if (!land(i) || mass[i] >= 0) continue; var st = [i]; mass[i] = nm; while (st.length) { var k = st.pop(); nbrs(k, function (j) { if (land(j) && mass[j] < 0) { mass[j] = nm; st.push(j); } }); } nm++; }
    for (var guard = 0; guard < 200; guard++) {
      // the open (non-mountain) pieces of land
      var comp = new Int32Array(N).fill(-1), size = [], cm = [], nc = 0;
      for (i = 0; i < N; i++) { if (!open(i) || comp[i] >= 0) continue; var s2 = [i], n = 0; comp[i] = nc; while (s2.length) { var k2 = s2.pop(); n++; nbrs(k2, function (j) { if (open(j) && comp[j] < 0) { comp[j] = nc; s2.push(j); } }); } size.push(n); cm.push(mass[i]); nc++; }
      // in each landmass, join the biggest piece to the nearest other piece worth joining
      var done = true;
      for (var m = 0; m < nm; m++) {
        var pieces = []; for (var q = 0; q < nc; q++) if (cm[q] === m && size[q] >= 3) pieces.push(q);
        if (pieces.length < 2) continue;
        var big = pieces.sort(function (a, b) { return size[b] - size[a]; })[0];
        // 0-1 search from the big piece: open land costs 0, mountains 1; stop at the first tile of another piece
        var dist0 = new Int32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), dq = [];
        for (i = 0; i < N; i++) if (comp[i] === big) { dist0[i] = 0; dq.push(i); }
        var head = 0, hit = -1, buf = [];
        while (head < dq.length || buf.length) {
          if (head >= dq.length) { dq = dq.concat(buf); buf = []; }
          var c0 = dq[head++];
          if (comp[c0] >= 0 && comp[c0] !== big && size[comp[c0]] >= 3) { hit = c0; break; }
          nbrs(c0, function (j) {
            if (!land(j) || mass[j] !== m) return;
            var cost = dist0[c0] + (tiles[j].t === 'mountains' ? 1 : 0);
            if (cost < dist0[j]) { dist0[j] = cost; prev[j] = c0; if (tiles[j].t === 'mountains') buf.push(j); else dq.push(j); }
          });
        }
        if (hit < 0) continue;
        for (var k3 = hit; k3 >= 0; k3 = prev[k3]) if (tiles[k3].t === 'mountains') {
          tiles[k3].t = 'hills'; tiles[k3].pass = 1;
          if (tiles[k3].sp && R.SPECIALS[tiles[k3].sp] && R.SPECIALS[tiles[k3].sp].on.indexOf('hills') < 0) delete tiles[k3].sp;
        }
        done = false;
      }
      if (done) break;
    }
  }
  function components(tiles, w, h, landCount, r) {
    var N = w * h, i;
    carvePasses(tiles, w, h);
    // land components (polar ice does not join the continents)
    var comp = 0, sizes = [];
    for (i = 0; i < N; i++) {
      if (tiles[i].t === 'ocean' || tiles[i].pole || tiles[i].c >= 0) continue;
      var stack = [i], n = 0; tiles[i].c = comp;
      while (stack.length) {
        var k2 = stack.pop(); n++;
        var kx = xOf(k2), ky = yOf(k2);
        for (var dd = 0; dd < 8; dd++) {
          var X2 = kx + DIR8[dd][0], Y2 = ky + DIR8[dd][1];
          if (!inb(X2, Y2)) continue;
          var j = idx(X2, Y2);
          if (tiles[j].t !== 'ocean' && !tiles[j].pole && tiles[j].c < 0) { tiles[j].c = comp; stack.push(j); }
        }
      }
      sizes.push(n); comp++;
    }
    var main = sizes.indexOf(Math.max.apply(null, sizes));
    return { tiles: tiles, main: main, sizes: sizes, landCount: landCount, r: r };
  }

  /* ocean more than 2 tiles from land is deep: early galleys must keep to the coast */
  function markDeep(tiles, w, h) {
    for (var i = 0; i < w * h; i++) {
      var x = xOf(i), y = yOf(i), t = tiles[i]; if (t.t !== 'ocean') { delete t.deep; continue; }
      var land = false;
      for (var dy = -2; dy <= 2 && !land; dy++) for (var dx = -2; dx <= 2; dx++) { var X = x + dx, Y = y + dy; if (inb(X, Y) && tiles[idx(X, Y)].t !== 'ocean' && !tiles[idx(X, Y)].pole) { land = true; break; } }
      if (land) delete t.deep; else t.deep = 1;
    }
  }
  var RES_WEIGHT = { food: 3, luxury: 1.1, strategic: 1 }, RARE = { aluminium: 0.6, uranium: 0.45, oil: 0.8, cocoa: 1.4, tea: 1.3, marble: 1.3 };
  /* each kind of resource keeps its share of the land however many types it has: the weights were set when there were
     six land types of each kind (`RES_BASE`); luxuries get a little more now that there are many more of them */
  var RES_BASE = { food: 6, luxury: 6, strategic: 6 }, RES_MORE = { luxury: 1.15 };
  function resKindWeights() {
    var n = { food: 0, luxury: 0, strategic: 0 };
    for (var k in R.SPECIALS) { var sp = R.SPECIALS[k]; if (sp.on.length === 1 && sp.on[0] === 'ocean') continue; n[sp.kind]++; }
    var o = {}; for (var q in n) o[q] = RES_WEIGHT[q] * (n[q] ? Math.min(1, RES_BASE[q] / n[q]) : 1) * (RES_MORE[q] || 1); return o;
  }
  /* sea resources by the coast: warm waters have turtles, pearls and coral; cold ones salmon and amber */
  var SEA_RES = { any: [['fish', 0.05], ['whales', 0.02], ['crabs', 0.015], ['kelp', 0.015], ['oil', 0.006]], warm: [['turtles', 0.01], ['pearls', 0.015], ['coral', 0.013]], cold: [['salmon', 0.012], ['amber', 0.015], ['pearls', 0.009]] };
  function placeResources(tiles, w, h, r) {
    var KW = resKindWeights();
    for (var i = 0; i < tiles.length; i++) {
      var tt = tiles[i]; tt.sp = null;
      var x0 = xOf(i), y0 = yOf(i);
      if (tt.pole) continue;
      if (tt.t === 'ocean') {
        if (tt.deep) continue;
        var nearLand = false;
        for (var d = 0; d < 8; d++) { var X = x0 + DIR8[d][0], Y = y0 + DIR8[d][1]; if (inb(X, Y) && tiles[idx(X, Y)].t !== 'ocean' && !tiles[idx(X, Y)].pole) nearLand = true; }
        // shallow water by the coast: fish, whales, crabs, pearls, coral; now and then oil under the sea bed
        if (nearLand) {
          var cold = Math.abs(latOf(x0, y0)) > 0.45, list = SEA_RES.any.concat(cold ? SEA_RES.cold : SEA_RES.warm), q = r();
          for (var si = 0; si < list.length; si++) { if (!R.SPECIALS[list[si][0]]) continue; q -= list[si][1]; if (q < 0) { tt.sp = list[si][0]; break; } }
        }
        else if (r() < 0.012) tt.sp = 'oil';
        continue;
      }
      if (r() >= 0.11) continue;
      var opts = [], tot = 0;
      for (var k in R.SPECIALS) { var sp = R.SPECIALS[k]; if (sp.on.indexOf(tt.t) < 0 || sp.on.length === 1 && sp.on[0] === 'ocean') continue; var wgt = KW[sp.kind] * (RARE[k] || 1); opts.push([k, wgt]); tot += wgt; }
      var pick = r() * tot;
      for (var o = 0; o < opts.length; o++) { pick -= opts[o][1]; if (pick <= 0) { tt.sp = opts[o][0]; break; } }
    }
  }
  /* the resource on a tile as nation `cid` sees it (strategic resources need their technology first) */
  function spSeen(t, cid) {
    if (!t.sp) return null;
    var s = R.SPECIALS[t.sp];
    if (s.reveal) { if (cid == null || cid < 0 || !S.civs[cid] || !knows(S.civs[cid], s.reveal)) return null; }
    return t.sp;
  }
  /* resources a nation can use: inside its cities' land and connected (road, mine, farm or the city itself), or imported */
  var resCache = {};
  function resOf(cid) {
    var key = S.turn + ':' + S.cities.length + ':' + (S.resGen || 0);
    var hit = resCache[cid];
    if (hit && hit.key === key && hit.S === S) return hit.v;
    var v = {}, cv = S.civs[cid];
    citiesOf(cid).forEach(function (c) {
      var br = borderR(c);
      for (var dy = -br; dy <= br; dy++) for (var dx = -br; dx <= br; dx++) {
        var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
        var t = tile(X, Y); if (t.own !== c.id) continue;
        var sp = spSeen(t, cid); if (!sp || R.SPECIALS[sp].kind === 'food') continue;
        if (t.road || t.mine || t.farm || T[t.t].water || (X === c.x && Y === c.y)) v[sp] = v[sp] || 'own';
      }
    });
    if (cv && cv.imp) for (var r0 in cv.imp) if (cv.imp[r0].until > S.turn && !v[r0]) v[r0] = 'import';
    // city-states: a mercantile friend shares its luxury; an ally shares every resource it has connected
    if (isNation(cv)) S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive) return;
      var tier = csTier(cs, cid); if (!tier) return;
      if (cs.cs.lux && CSR.TYPES[cs.cs.type][tier === 2 ? 'ally' : 'friend'].lux && !v[cs.cs.lux]) v[cs.cs.lux] = 'cs';
      if (tier === 2) { var cr = resOf(cs.id); for (var k in cr) if (cr[k] === 'own' && !v[k]) v[k] = 'cs'; }
    });
    resCache[cid] = { key: key, S: S, v: v };
    return v;
  }
  function haveRes(cid, r0) { return !r0 || !!resOf(cid)[r0]; }
  /* content citizens from n luxuries: the first few count fully, then with diminishing returns (R.LUX_CONTENT) */
  function luxContent(n) { var LC = R.LUX_CONTENT || { full: 99, per: 1 }; return n <= LC.full ? n : LC.full + Math.floor((n - LC.full) / LC.per); }
  function nLux(cid) { var v = resOf(cid), n = 0; for (var k in v) if (R.SPECIALS[k].kind === 'luxury' && !luxBanned(k)) n++; return n + fashionLux(cid); }
  function resChanged() { S.resGen = (S.resGen || 0) + 1; }
  /* a resource deal: `from` gives `to` access to r for RES_TRADE_TURNS turns */
  function giveRes(from, to, r0) {
    var cv = civ(to); cv.imp = cv.imp || {};
    cv.imp[r0] = { from: from, until: S.turn + R.RES_TRADE_TURNS };
    resChanged();
  }
  /* resources `a` could export to `b` (owned by a, missing for b) */
  function resOnlyA(a, b) { if (fx(a).autarky || fx(b).autarky) return []; var va = resOf(a), vb = resOf(b), out = []; for (var k in va) if (va[k] === 'own' && !vb[k]) out.push(k); return out; }   // Autarky: no resource trade

  function siteScore(x, y, forAI) {
    if (!inb(x, y)) return -1;
    var t = tile(x, y);
    if (T[t.t].water || t.t === 'mountains' || t.t === 'glacier') return -1;
    var s = 0, water = 0;
    for (var k = 0; k < RAD.length; k++) {
      var X = x + RAD[k][0], Y = y + RAD[k][1];
      if (!inb(X, Y)) continue;
      var tt = tile(X, Y);
      if (forAI && tt.own >= 0) continue;
      var y0 = tileYield(X, Y);
      var wgt = T[tt.t].water ? 0.55 : 1;
      if (T[tt.t].water) water++;
      s += (y0.f * 2.2 + y0.p * 1.0 + y0.t * 0.6) * wgt;
      if (tt.nw && forAI) s += 8;
    }
    if (water > 13) s *= 0.7;
    if (t.t === 'hills') s += 3;
    if (t.t === 'grass' || t.t === 'plains') s += 2;
    if (t.sp) s -= 2;
    if (t.t === 'swamp' || t.t === 'jungle') s -= 3;
    return s;
  }

  /* start in a later era: every nation gets the earlier technologies, more settlers and workers, gold and a later date */
  var ERA_START = [1, 70, 135, 195];
  function advancedStart(era) {
    S.turn = Math.max(1, Math.round((ERA_START[era] || 1) * maxTurns() / R.MAX_TURNS));
    S.civs.forEach(function (cv) {
      if (cv.barb) return;
      R.TECHS.forEach(function (t) { if (t.era < era) cv.techs[t.id] = 1; });
      cv.gold += 60 * era;
      var st = cv.start; if (!st) return;
      for (var i = 0; i < era; i++) addUnit(cv.id, 'settlers', st[0], st[1]);
      for (i = 0; i < Math.ceil(era / 2) + 1; i++) addUnit(cv.id, ownU(cv.id, 'workers'), st[0], st[1]);
      var def = 'warrior';
      for (var k in U) { var uk = U[k]; if (uk.kind !== 'foot' || uk.civ || uk.res || !uk.tech || uk.tech === 'nobuild' || !knows(cv, uk.tech)) continue; if (uk.d > U[def].d || (uk.d === U[def].d && uk.a > U[def].a)) def = k; }
      def = ownU(cv.id, def);
      for (i = 0; i < era; i++) addUnit(cv.id, def, st[0], st[1]);
      if (cv.gov === 'despotism' && era >= 2 && cv.techs.monarchy) cv.gov = 'monarchy';
      cv.research = null;
    });
  }
  function maxTurns() { return (S && S.maxTurns) || R.MAX_TURNS; }
  /* the difficulty level's settings (old saves used easy / normal / hard) */
  var OLD_DIFF = { easy: 'chieftain', normal: 'prince', hard: 'king' };
  function diffKey() { var k = S && S.diff; k = OLD_DIFF[k] || k; return R.DIFFICULTY[k] ? k : 'prince'; }
  function D() { return R.DIFFICULTY[diffKey()]; }
  /* a difficulty setting for one nation: rivals get the level's value, the player and barbarians get 1 */
  function dAI(cv, k) { return !cv || cv.human || cv.barb || cv.cs ? 1 : D()[k]; }
  /* combat strength multiplier for a side: rivals by difficulty, barbarians by their own setting */
  function attDiff(cid) { var cv = civ(cid); if (!cv || cv.human) return 1; return cv.barb ? D().barbStr : cv.cs ? 1 : D().combat; }
  function earthSize(size) { return size === 'small' || size === 'standard' ? 'small' : 'large'; }
  /* every start gets horses or iron within reach, so nobody is locked out of early armies */
  function ensureStartRes(x, y) {
    var have = {}, spots = { horses: [], iron: [] };
    RAD.forEach(function (d) {
      var X = x + d[0], Y = y + d[1]; if (!inb(X, Y) || (d[0] === 0 && d[1] === 0)) return;
      var t = tile(X, Y); if (t.sp) { have[t.sp] = 1; return; }
      if (t.t === 'grass' || t.t === 'plains') spots.horses.push(t);
      if (t.t === 'hills' || t.t === 'mountains') spots.iron.push(t);
    });
    ['horses', 'iron'].forEach(function (k) { if (!have[k] && spots[k].length) spots[k][Math.floor(Math.random() * spots[k].length)].sp = k; });
  }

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
  /* ---------- diplomats and spies ---------- */
  function diploOptions(u, c) {
    var cv = civ(u.civ), o = [];
    if (!(cv.emb || {})[c.civ]) o.push('embassy');
    if (techsOnlyA(c.civ, u.civ).length && !(c.stolen || {})[u.civ]) o.push('steal');
    o.push('sabotage');
    if (!c.b.palace) o.push('incite');
    if (opt('spy') && !agentsOf(u.civ).some(function (a) { return a.city === c.id; })) o.push('station');
    return o;
  }
  function inciteCost(c, cid) {
    var ov = civ(c.civ), cap = citiesOf(c.civ).filter(function (k) { return k.b.palace; })[0];
    var d = cap ? dist(cap.x, cap.y, c.x, c.y) : 16;
    var v = (250 + ov.gold / 2) * c.size * 4 / (4 + Math.min(20, d));
    if (c.riot) v /= 2;
    if (ov.gov === 'democracy') v *= 1.5;
    v += S.units.filter(function (x) { return x.x === c.x && x.y === c.y && x.civ === c.civ; }).length * 30;
    return Math.round(v);
  }
  function incident(victim, by, n) { if (atWar(victim, by)) return; if (isCS(victim)) { addInf(civ(victim), by, -n); return; } adjAtt(victim, by, -n); grieve(victim, by, Math.round(n / 2), 'spied on them'); if (!civ(victim).human && att(victim, by) < -50 && Math.random() < 0.15 + (civ(victim).aggr || 0.5) * 0.5) declareWar(victim, by); }
  function diploAction(u, c, act) {
    var cv = civ(u.civ), ov = civ(c.civ), spy = !!U[u.type].spy, opts = diploOptions(u, c);
    if (opts.indexOf(act) < 0) return { err: 'That cannot be done here.' };
    if (act === 'station') return stationAgent(u, c);
    cv.met[c.civ] = 1; ov.met[u.civ] = 1;
    if (act === 'embassy') {
      cv.emb = cv.emb || {}; cv.emb[c.civ] = 1; adjAtt(c.civ, u.civ, 5);
      emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'The ' + cv.name + ' opened an embassy in ' + c.name + '.', x: c.x, y: c.y });
      if (!spy) removeUnit(u); else u.mv = 0;
      return { ok: true, text: 'Embassy established with the ' + ov.name + '. You can now see their state on the Nations screen.' };
    }
    if (act === 'incite') { var ic = inciteCost(c, u.civ); if (cv.gold < ic) return { err: 'Inciting a revolt in ' + c.name + ' costs ' + ic + ' gold.' }; }
    // defending diplomats and spies
    var guards = S.units.filter(function (g) { return g.civ === c.civ && g.x === c.x && g.y === c.y && U[g.type].kind === 'diplomat'; });
    for (var i = 0; i < guards.length; i++) {
      var pw = 0.5 + (spy ? 0.15 : 0) - (U[guards[i].type].spy ? 0.15 : 0) + (u.vet ? 0.1 : 0);
      if (Math.random() < pw) removeUnit(guards[i]);
      else { removeUnit(u); emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'A ' + U[u.type].name + ' of the ' + cv.name + ' was caught by agents in ' + c.name + '.', x: c.x, y: c.y }); incident(c.civ, u.civ, 10); return { ok: false, text: 'Your ' + U[u.type].name + ' was caught by enemy agents.' }; }
    }
    var chance = { steal: 0.85, sabotage: 0.7, incite: 0.9 }[act] + (spy ? 0.1 : 0) + (u.vet ? 0.05 : 0);
    if (Math.random() > chance) {
      removeUnit(u); incident(c.civ, u.civ, 15);
      emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'A ' + U[u.type].name + ' of the ' + cv.name + ' was captured in ' + c.name + '.', x: c.x, y: c.y });
      return { ok: false, text: 'Your ' + U[u.type].name + ' was captured.' };
    }
    var text;
    if (act === 'steal') {
      var l = techsOnlyA(c.civ, u.civ), t = l[Math.floor(Math.random() * l.length)];
      giveTech(c.civ, u.civ, t); c.stolen = c.stolen || {}; c.stolen[u.civ] = 1; incident(c.civ, u.civ, 25);
      text = 'Stole the secret of ' + TECH[t].name + ' from ' + c.name + '.';
    } else if (act === 'sabotage') {
      var bl = Object.keys(c.b).filter(function (k) { return B[k] && !B[k].wonder && k !== 'palace'; });
      if (bl.length && Math.random() < 0.6) { var k = bl[Math.floor(Math.random() * bl.length)]; delete c.b[k]; text = 'Sabotaged the ' + B[k].name + ' in ' + c.name + '.'; }
      else { c.shields = 0; text = 'Sabotaged production in ' + c.name + '.'; }
      incident(c.civ, u.civ, 35);
    } else {
      var cost = inciteCost(c, u.civ), old = c.civ;
      cv.gold -= cost; flipCity(c, u.civ); incident(old, u.civ, 50);
      text = c.name + ' rose in revolt and joined the ' + cv.name + ' (' + cost + ' gold).';
    }
    emit({ type: 'diplo', civ: u.civ, other: act === 'incite' ? undefined : c.civ, text: 'The ' + cv.name + ' ' + text.charAt(0).toLowerCase() + text.slice(1), x: c.x, y: c.y });
    if (spy && Math.random() < 0.66) {
      var home = citiesOf(u.civ).sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); })[0];
      if (home) { u.x = home.x; u.y = home.y; UV++; u.mv = 0; u.on = 0; u.vet = 1; text += ' Your spy escaped home to ' + home.name + '.'; }
      else removeUnit(u);
    } else removeUnit(u);
    return { ok: true, text: text };
  }
  function flipCity(c, newCiv) {
    fxChanged();
    for (var nb in c.b) if (B[nb] && B[nb].national) delete c.b[nb];     // national wonders are lost with the city
    var old = c.civ;
    c.loy = R.LOYALTY.captured; c.lw = 0;
    S.units.forEach(function (x) { if (x.x === c.x && x.y === c.y && x.civ === old) { x.civ = newCiv; x.home = c.id; x.path = null; } });
    c.civ = newCiv; delete c.b.palace; c.riot = 0; c.queue = []; c.rally = null; c.build = AI.chooseBuild(c);
    reindex(); assign(c); ensurePalace(old); checkElim(old);
  }

  /* ---------- space race ---------- */
  function spaceReady(cv) { var sp = cv.ship || {}; return (sp.s || 0) >= R.SPACE.minS && (sp.c || 0) >= R.SPACE.minC && (sp.m || 0) >= R.SPACE.minM; }
  function spaceTravel(cv) { var sp = cv.ship || {}; return Math.max(6, Math.round(R.SPACE.baseTravel * 2 / (1 + (sp.c || 0) / 2))); }
  function launch(cv) {
    if (!spaceReady(cv)) return { err: 'The spaceship needs at least ' + R.SPACE.minS + ' structurals, ' + R.SPACE.minC + ' components and ' + R.SPACE.minM + ' module.' };
    if (cv.ship.launched) return { err: 'Already launched.' };
    if (!citiesOf(cv.id).some(function (c) { return c.b.palace; })) return { err: 'You need a capital to launch from.' };
    cv.ship.launched = S.turn; cv.ship.arrive = S.turn + spaceTravel(cv);
    emit({ type: 'space', civ: cv.id, text: 'The ' + cv.name + ' launched a spaceship to Alpha Centauri! It will arrive in ' + yearOf(cv.ship.arrive) + ' unless their capital falls.' });
    return { ok: true };
  }

  /* take the next buildable item from the city's queue */
  function nextInQueue(c, required) {
    c.queue = c.queue || [];
    while (c.queue.length) { var id = c.queue.shift(); if (canBuild(c, id)) { c.build = id; return true; } }
    return false;
  }

  /* ---------- units ---------- */
  function addUnit(cid, type, x, y) {
    if (TP.band) { var cq = canon(x, y); x = cq[0]; y = cq[1]; }
    var u = { id: S.nid++, civ: cid, type: type, x: x, y: y, hp: 10, mv: U[type].m * 3, fort: 0, vet: 0, path: null, moved: 0, on: 0, job: null };
    if (U[type].fuel) u.fl = U[type].fuel;
    var live0 = uixLive(); S.units.push(u); UV++; if (live0) { uixPut(u); UIX.id.set(u.id, u); UIX.n = S.units.length; UIX.v = UV; } u.mv = fullMv(u); return u;
  }
  function removeUnit(u) {
    if (U[u.type] && U[u.type].gp && !u.noMem && S.units.indexOf(u) >= 0) memorialFor(u);
    var live1 = uixLive(), i = S.units.indexOf(u); if (i >= 0) { S.units.splice(i, 1); if (live1) { uixDrop(u); UIX.id.delete(u.id); UIX.n = S.units.length; } } UV++; if (live1 && i >= 0) UIX.v = UV;
    if (isShip(u)) S.units = S.units.filter(function (c) { return c.on !== u.id; });   // cargo (and aircraft) go down with the ship
    if (i >= 0 && U[u.type] && U[u.type].mother && S.aliens && !S.aliens.gone) alienFell(S.aliens.hit);
    if (i >= 0 && U[u.type] && U[u.type].still && S.twist && S.twist.core === u.id) machineFell(S.twist.hit);
  }
  function unitById(id) { return unitIndex().id.get(id) || null; }
  /* cost in thirds of a move; roads (and cities) on both ends cost 1, railroads cost nothing */
  function hasRail(x, y) { var t = tile(x, y); if (t.rail) return true; var c = cityAt(x, y); return !!(c && civ(c.civ).techs.railroad); }
  function moveCost(ax, ay, x, y, u) {
    if (x === undefined) return T[tile(ax, ay).t].move * 3;
    if (hasRail(ax, ay) && hasRail(x, y)) return 0;
    if (hasRoad(ax, ay) && hasRoad(x, y)) return 1;
    if (riverBlocks(ax, ay, x, y, u)) return 99;          // a river with no ford or bridge takes all of a unit's moves
    var tt = tile(x, y).t, m = T[tt].move * 3;
    if (u) {
      var ut = U[u.type];
      if (ut.kind === 'explorer') return 1;
      if (ut.allTerrain) return 3;
      if ((tt === 'hills' || tt === 'mountains') && fx(u.civ).hillsMove) return 3;
    }
    return m;
  }
  function aloft(v) { return isAir(v) && !v.on && U[v.type].fuel > 0 && !cityAt(v.x, v.y); }

  function atkStrength(u, foe, x, y) {
    var ut = U[u.type], a = ut.a * (u.vet ? 1.5 : 1) * attDiff(u.civ) * corpsMul(u), f = fx(u.civ), m = 1;
    if (x == null) { x = foe ? foe.x : u.x; y = foe ? foe.y : u.y; }
    m += promoMod(u, foe, x, y, true);
    if (foe) m += emBonus(u.civ, foe.civ);
    if (ut.kind !== 'ship' && ut.kind !== 'air') m += f.attackMul || 0;
    if (civ(u.civ).fury > S.turn) m += 0.5;                     // the fury of Ares
    if (ut.mounted) m += f.mountedAtk || 0;
    if (ut.gun) m += f.gunAtk || 0;
    if (ut.bow) m += f.bowAtk || 0;
    if (f.goldenFoe && foe && civ(foe.civ) && civ(foe.civ).golden > 0) m += f.goldenFoe;
    return a * m;
  }
  function defStrength(v, att) {
    var ut = U[v.type], d = ut.d * (v.vet ? 1.5 : 1) * corpsMul(v), t = tile(v.x, v.y), c = cityAt(v.x, v.y);
    var ak = att ? U[att.type].kind : 'foot', f = fx(v.civ);
    if (aloft(v)) return d;
    if (!isShip(v)) {
      d *= T[t.t].def;
      if (t.river) d *= 1.25;
      if (f.wildDef && (t.t === 'jungle' || t.t === 'swamp' || t.t === 'forest')) d *= 1 + f.wildDef;
      if (c) {
        if (ak === 'ship') d *= Math.max(1, bMax(c, 'defSea'));
        else if (ak === 'air') d *= Math.max(1, bMax(c, 'defAir'));
        else if (!(att && U[att.type].ignoreWalls && !bMax(c, 'siegeProof'))) d *= wallMul(c);
        d *= 1 + (f.cityDef || 0) + (c.path === 'fortress' && c.civ === v.civ ? CPATH.kinds.fortress.def : 0);
      } else if (t.fortress) d *= 2;
    }
    if (v.fort || c) d *= 1.5;
    if (tileOwner(v.x, v.y) === v.civ) d *= 1 + (f.homeDef || 0);
    if (S.nws && S.nws.length && !isShip(v)) d *= 1 + nwDef(v);
    if (ut.anti && att && U[att.type].mounted) d *= 2;
    if (ut.antiTank && att && U[att.type].kind === 'tank') d *= ut.antiTank;
    if (ut.antiAir && ak === 'air') d *= ut.antiAir;
    d *= 1 + promoMod(v, att, v.x, v.y, false) + (att ? emBonus(v.civ, att.civ) : 0);
    var dc = cityAt(v.x, v.y); if (dc && dc.civ === v.civ) d *= 1 + gvrF(dc, 'cityDef') + (hasDistrict(dc, 'encampment') ? DST.encampment.def : 0);
    var vcv = civ(v.civ); if (vcv.human) d *= D().youDef; else d *= attDiff(v.civ);
    return d;
  }
  function defenderOf(x, y, att) {
    var best = null, bs = -1, ship = null, ss = -1, water = isWater(x, y), a2a = att && U[att.type].a2a;
    var here = unitIndex().at.get(idx(x, y)) || [];
    for (var i = 0; i < here.length; i++) {
      var v = here[i];
      if (v.civ === att.civ || v.on || alienShielded(v)) continue;
      if (aloft(v) && !a2a) continue;
      if (a2a && !aloft(v) && !isAir(att)) continue;
      var s = defStrength(v, att) * v.hp;
      if (isShip(v)) { if (s > ss) { ss = s; ship = v; } }
      else if (s > bs) { bs = s; best = v; }
    }
    return water ? (ship || best) : (best || ship);
  }
  function winProb(A, D, ah, dh) {          // exact: chance attacker wins
    var p = A / (A + D), q = 1 - p, P = [];
    for (var a = 0; a <= ah; a++) { P[a] = []; for (var d = 0; d <= dh; d++) {
      if (d === 0 && a > 0) P[a][d] = 1; else if (a === 0) P[a][d] = 0;
      else P[a][d] = p * P[a][d - 1] + q * P[a - 1][d];
    } }
    return P[ah][dh];
  }
  function odds(u, x, y) {
    var d = defenderOf(x, y, u);
    if (!d) return alienShieldAt(x, y) ? 0 : 1;
    if (!U[u.type].a) return 0;
    if (rangeOf(u) && canRanged(u, x, y)) return Math.max(0.8, rangedOdds(u, x, y).kill);
    return winProb(atkStrength(u, d, x, y), defStrength(d, u), u.hp, d.hp);
  }
  function attack(u, x, y) {
    var d = defenderOf(x, y, u);
    if (!d) return { err: 'Nothing there to attack.' };
    if (U[d.type].mother && S.aliens) S.aliens.hit = u.civ;
    if (U[d.type].still && S.twist) S.twist.hit = u.civ;
    var A = atkStrength(u, d, x, y), D = defStrength(d, u), p = A / (A + D), pw = winProb(A, D, u.hp, d.hp);
    var ah = u.hp, dh = d.hp, ah0 = u.hp, dh0 = d.hp;
    while (ah > 0 && dh > 0) { if (Math.random() < p) dh--; else ah--; }
    var from = [u.x, u.y], blitz = hasPromo(u, 'blitz') && u.bz !== S.turn;
    u.mv = Math.max(0, u.mv - (blitz ? 1 : 3)); u.fort = 0; u.moved = 1; u.job = null;
    if (blitz) u.bz = S.turn;
    var res = { combat: true, x: x, y: y, from: from, aType: u.type, dType: d.type, aCiv: u.civ, dCiv: d.civ, aId: u.id, dId: d.id };
    if (dh <= 0) {
      removeUnit(d); u.hp = ah; res.win = true; addWeary(d.civ, u.civ, WP.unit);
      if (isBarb(d.civ) && !isBarb(u.civ)) { civ(u.civ).gold += 10; res.ransom = 10; }
      var pl = fx(u.civ).plunder; if (pl && !isBarb(u.civ)) { civ(u.civ).gold += pl; res.ransom = (res.ransom || 0) + pl; }
      if (gainXp(u, R.XP.win + (pw < 0.5 ? R.XP.upset : 0), d.civ)) res.promoted = true;
    } else {
      d.hp = dh; removeUnit(u); res.win = false; addWeary(u.civ, d.civ, WP.unit);
      if (gainXp(d, R.XP.defend, u.civ)) res.dPromoted = true;
    }
    res.hpLeft = res.win ? ah : dh; res.aLoss = ah0 - Math.max(0, ah); res.dLoss = dh0 - Math.max(0, dh);
    combatAfter(u, d, res.win, x, y);
    if (res.win) csKill(u.civ, d.civ, x, y); else csKill(d.civ, u.civ, from[0], from[1]);
    var wk = res.win ? u.civ : d.civ, wf = fx(wk).warFaith; if (wf) civ(wk).faith = (civ(wk).faith || 0) + wf;
    function own(v, cap) { return isAlien(v) ? (cap ? 'The' : 'the') + ' Visitors\u2019' : (U[v.type].undead || U[v.type].beast || U[v.type].machine) ? (cap ? 'The' : 'the') : civ(v.civ).name; }
    var an = own(u, true), dn = own(d, false);
    emit({ type: 'combat', civ: u.civ, other: d.civ, win: res.win, x: x, y: y, fx: from[0], fy: from[1], aLoss: res.aLoss, dLoss: res.dLoss, aId: u.id,
      text: res.win ? an + ' ' + U[u.type].name + ' defeated ' + dn + ' ' + U[d.type].name + '.'
                    : an + ' ' + U[u.type].name + ' were defeated by ' + dn + ' ' + U[d.type].name + '.' });
    if (Math.random() < R.DIGS.battle && isNation(civ(u.civ)) || Math.random() < R.DIGS.battle && isNation(civ(d.civ))) addDig(x, y, 'battle', u.civ, d.civ);
    checkElim(d.civ); checkElim(u.civ);
    return res;
  }
  /* One step to an adjacent tile. Returns {moved}|{combat..}|{captured}|{needWar:civ}|{err} */
  /* mountains cannot be crossed (a game option, on by default) unless a tunnel runs through them; workers may still climb
     up to dig a mine or a tunnel */
  function mountainShut(u, x, y) {
    if (!opt('mountains') || isAir(u) || isShip(u)) return false;
    var t = tile(x, y); if (t.t !== 'mountains' || t.tunnel || cityAt(x, y)) return false;
    return U[u.type].kind !== 'worker' && !U[u.type].hover;
  }
  function step(u, x, y) {
    if (!inb(x, y) || dist(u.x, u.y, x, y) !== 1) return { err: 'Too far.' };
    if (TP.band) { var cq = canon(x, y); x = cq[0]; y = cq[1]; if (isPole(x, y) && !isAir(u)) return { err: 'The polar ice cannot be crossed.' }; }
    if (u.mv <= 0) return { err: 'No moves left this turn.' };
    var wat = isWater(x, y), here = unitsAt(x, y), city = cityAt(x, y), foe = -1;
    for (var i = 0; i < here.length; i++) if (here[i].civ !== u.civ) { foe = here[i].civ; break; }
    var hasEnemyUnits = here.some(function (v) { return v.civ !== u.civ && !v.on; });
    if (hasEnemyUnits && here.some(alienShielded) && !here.some(function (v) { return v.civ !== u.civ && !v.on && !alienShielded(v); })) return { err: 'The Visitors\u2019 ship is shielded. It cannot be attacked while they come in peace.' };
    if (foe < 0 && city && city.civ !== u.civ) foe = city.civ;
    if (isAir(u)) {
      if (foe >= 0) {
        if (!atWar(u.civ, foe)) return { needWar: foe };
        if (!U[u.type].a) return { err: 'This aircraft cannot attack.' };
        if (!hasEnemyUnits) return { err: 'Aircraft cannot capture cities.' };
        if (!defenderOf(x, y, u)) return { err: 'Only fighters can attack aircraft in flight.' };
        return attack(u, x, y);
      }
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.on = 0; u.sentry = 0;
      if (wat) { var cr = shipWithRoom(u.civ, x, y, true); if (cr) u.on = cr.id; }
      return { moved: true };
    }
    if (U[u.type].kind === 'diplomat' && city && city.civ !== u.civ && !wat) {
      return { diplomat: city.id };
    }
    if (isShip(u)) {
      if (foe >= 0) {
        if (!atWar(u.civ, foe)) return { needWar: foe };
        if (!U[u.type].a) return { err: 'This ship cannot attack.' };
        if (!hasEnemyUnits) return { err: 'Ships cannot capture cities. Land an army.' };
        return attack(u, x, y);
      }
      if (!wat && !(city && city.civ === u.civ) && !tile(x, y).canal) return { err: 'Ships must stay at sea or in your own coastal cities.' };
      if (wat && U[u.type].coast && tile(x, y).deep) return { err: U[u.type].name + 's must keep within two tiles of land. Deep ocean needs a Caravel or better.' };
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1;
      for (i = 0; i < S.units.length; i++) if (S.units[i].on === u.id) relocate(S.units[i], x, y);
      return { moved: true };
    }
    if (!wat && barbBlocked(u, x, y) && !city) return { err: 'The Great Wall keeps barbarians out.' };
    if (wat && U[u.type].skim) {                    // a hovercraft skims over coastal water
      if (tile(x, y).deep) return { err: 'A hovercraft keeps to coastal waters.' };
      if (foe >= 0) { if (!atWar(u.civ, foe)) return { needWar: foe }; if (!defenderOf(x, y, u)) return { err: 'Nothing there to attack.' }; return attack(u, x, y); }
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.job = null; u.on = 0;
      return { moved: true };
    }
    if (wat) {
      if (foe >= 0) return { err: 'Land units cannot attack ships at sea.' };
      var carrier = shipWithRoom(u.civ, x, y);
      if (!carrier) return { err: 'Land units need a ship with room to cross water.' };
      relocate(u, x, y); u.on = carrier.id; u.mv = 0; u.fort = 0; u.moved = 1; u.job = null;
      return { moved: true, boarded: carrier.id };
    }
    if (city && city.civ !== u.civ && !atWar(u.civ, city.civ) && U[u.type].kind === 'caravan') {
      var rr = establishRoute(u, city);
      return rr.err ? { err: rr.err } : { route: rr, moved: true };
    }
    if (foe >= 0) {
      if (!atWar(u.civ, foe)) return { needWar: foe };
      if (!U[u.type].a) return { err: 'This unit cannot attack.' };
      if (u.on && isWater(u.x, u.y) && !U[u.type].amphibious && !fx(u.civ).amphibious && !hasPromo(u, 'amphibious')) return { err: 'Land on an empty shore first, then attack (Marines can attack from ships).' };
      if (hasEnemyUnits && !defenderOf(x, y, u)) return { err: 'Only fighters can attack aircraft in flight.' };
      if (!hasEnemyUnits && isBarb(u.civ)) return sack(u, city);
      if (hasEnemyUnits && rangeOf(u) && defenderOf(x, y, u)) return rangedAttack(u, x, y);
      if (hasEnemyUnits) return attack(u, x, y);
      relocate(u, x, y); u.mv = 0; u.fort = 0; u.moved = 1; u.on = 0;
      if (isCS(u.civ)) return { err: 'A city-state does not take cities.' };
      var name = city.name;
      var cr = captureCity(city, u.civ);
      return { captured: name, moved: true, liberate: cr ? cr.liberate : undefined };
    }
    if (mountainShut(u, x, y)) return { err: 'Mountains cannot be crossed. A tunnel (Explosives) would open a way through.' };
    if (tile(x, y).camp && !isBarb(u.civ) && !isMil(u)) return { err: 'Only military units can clear a barbarian camp.' };
    var shut = closedTo(u, x, y);
    if (shut >= 0 && closedTo(u, u.x, u.y) !== shut) return { err: 'The ' + civ(shut).name + ' keep their borders closed to your ' + U[u.type].name + '. Agree open borders with them in Talks (or declare war).', closed: shut };
    var cost = u.on ? 3 : moveCost(u.x, u.y, x, y, u);
    if (u.mv < cost && u.mv < fullMv(u)) return { err: 'Not enough movement left.', wait: true };
    if (S.recMoves && !civ(u.civ).human) (u.trail = u.trail || [[u.x, u.y]]).push([x, y]);     // shown to the player as a replay of the moves they saw
    relocate(u, x, y); u.mv = Math.max(0, u.mv - cost); u.fort = 0; u.moved = 1; u.job = null; u.sentry = 0;
    if (isShip(u)) voyageStep(u);
    if (u.on) { u.on = 0; if (!u.mv) u.mv = 0; }
    if (tile(x, y).camp && !isBarb(u.civ)) return { moved: true, camp: clearCamp(u) };
    if (tile(x, y).hut && !isBarb(u.civ) && !isCS(u.civ)) return { moved: true, hut: enterVillage(u) };
    return { moved: true };
  }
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

  /* ---------- city-states ----------
     A city-state is a civ with cv.cs = { type, lux }. cv.inf[nation] is that nation's influence; cv.csAlly the ally (-1 none);
     cv.q its current quest; cv.help a plea for help against an attacker; cv.tier[nation] the last bonus tier seen. */
  var CSR = R.CS;
  function csCity(cs) { return citiesOf(cs.id)[0] || null; }
  function inf(cs, cid) { return (cs && cs.inf && cs.inf[cid]) || 0; }
  /* 0 none, 1 friend, 2 ally */
  function csTier(cs, cid) {
    if (!cs.alive || atWar(cs.id, cid)) return 0;
    if (cs.csAlly === cid) return 2;
    return inf(cs, cid) >= CSR.friend ? 1 : 0;
  }
  function csStatus(cs, cid) {
    if (atWar(cs.id, cid)) return 'war';
    if (cs.csAlly === cid) return 'ally';
    var v = inf(cs, cid);
    return v >= CSR.friend ? 'friend' : v <= -20 ? 'angry' : 'neutral';
  }
  /* everything nation cid gets from its city-state friends and allies */
  function csBonus(cid) {
    var o = { food: 0, foodAll: 0, gold: 0, cult: 0, units: 0, unique: [] };
    if (!isNation(S.civs[cid])) return o;
    var em = 1 + worldEra() * 0.5;
    for (var i = 0; i < S.civs.length; i++) {
      var cs = S.civs[i]; if (!cs.cs || !cs.alive) continue;
      var tier = csTier(cs, cid); if (!tier) continue;
      var b = CSR.TYPES[cs.cs.type][tier === 2 ? 'ally' : 'friend'];
      if (tier === 2) o.unique.push(cs.id);
      o.food += b.food || 0; o.foodAll += b.foodAll || 0;
      o.gold += Math.round((b.gold || 0) * em); o.cult += Math.round((b.cult || 0) * em);
      if (b.unit) o.units++;
    }
    return o;
  }
  /* who is the ally now, and tell everyone whose standing changed */
  function csRefresh(cs) {
    if (!cs.cs) return;
    cs.inf = cs.inf || {}; cs.tier = cs.tier || {};
    var old = cs.csAlly != null ? cs.csAlly : -1, cur = old, best = -1, bv = CSR.ally - 1;
    if (cur >= 0 && (!civ(cur).alive || atWar(cs.id, cur) || inf(cs, cur) < CSR.ally)) cur = -1;
    if (cur >= 0) { best = cur; bv = inf(cs, cur); }
    for (var k in cs.inf) {       // only strictly more influence takes the alliance from the current ally
      var id = +k, v = cs.inf[k];
      if (v > bv && civ(id) && civ(id).alive && isNation(civ(id)) && !atWar(cs.id, id)) { bv = v; best = id; }
    }
    if (!cs.alive) best = -1;
    var c = csCity(cs);
    if (best !== old) {
      cs.csAlly = best; resChanged(); fxChanged();
      emit({ type: 'csally', civ: best, other: cs.id, prev: old, x: c ? c.x : undefined, y: c ? c.y : undefined,
        text: best >= 0 ? Nm(civ(best)) + (civ(best).name.slice(-1) === 's' ? ' are' : ' is') + ' now the ally of ' + cs.name + '.' : cs.name + ' no longer has an ally.',
        you: best >= 0 ? 'You are now the ally of ' + cs.name + '.' : null,
        lost: old >= 0 ? (best >= 0 ? Nm(civ(best)) + ' have replaced you as the ally of ' + cs.name + '.' : 'You are no longer the ally of ' + cs.name + '.') : null });
      csSyncWars(cs);
    }
    for (var n = 0; n < S.civs.length; n++) {
      var o = S.civs[n]; if (!isNation(o)) continue;
      var t = csTier(cs, o.id), was = cs.tier[o.id] || 0;
      if (t === was) continue;
      cs.tier[o.id] = t; resChanged();
      if (t === 1 && was === 0) emit({ type: 'csfriend', civ: o.id, other: cs.id, up: true, quiet: !o.human, text: cs.name + ' now counts ' + nm(o) + ' among its friends.', you: cs.name + ' now counts you among its friends.' });
      if (t === 0 && was === 1) emit({ type: 'csfriend', civ: o.id, other: cs.id, up: false, quiet: !o.human, text: cs.name + ' is no longer friends with ' + nm(o) + '.', you: cs.name + ' is no longer your friend: your influence has fallen below ' + CSR.friend + '.' });
    }
  }
  function addInf(cs, cid, d) {
    if (!cs || !cs.cs || !isNation(civ(cid))) return 0;
    cs.inf = cs.inf || {};
    var before = cs.inf[cid] || 0, after = Math.max(CSR.min, Math.min(CSR.max, Math.round(before + d)));
    cs.inf[cid] = after;
    csRefresh(cs);
    return after - before;
  }
  /* influence bought by a gift of gold: less as your own era advances */
  function giftValue(cid, gold) { return Math.floor(gold / (5 + eraOf(civ(cid)) * 2.5) * (1 + (fx(cid).giftMul || 0))); }
  function giftGold(cid, csId, gold) {
    var cv = civ(cid), cs = civ(csId);
    if (!cs || !cs.cs || !cs.alive) return { err: 'There is no such city-state.' };
    if (atWar(cid, csId)) return { err: cs.name + ' will not take gifts from an enemy.' };
    if (!(gold > 0) || cv.gold < gold) return { err: 'Not enough gold.' };
    cv.gold -= gold; cs.gold += gold;
    return { ok: true, inf: addInf(cs, cid, giftValue(cid, gold)) };
  }
  /* a military unit standing in a city-state's land can be given to it */
  function giftUnitTo(u) {
    if ((!isMil(u) && U[u.type].kind !== 'great') || isShip(u) || isAir(u) || u.on) return null;
    var o = tileOwner(u.x, u.y);
    if (o < 0 || !isCS(o) || !civ(o).alive || atWar(o, u.civ) || !civ(u.civ).met[o]) return null;
    return o;
  }
  function unitGiftValue(u) { return U[u.type].kind === 'great' ? CSR.greatGift : Math.max(3, Math.round(U[u.type].cost * (u.vet ? 1.3 : 1) / 2.5)); }
  function giftUnit(u) {
    var o = giftUnitTo(u); if (o == null) return { err: 'Stand inside a city-state’s land to give it this unit.' };
    var cs = civ(o), c = csCity(cs), g = unitGiftValue(u), giver = u.civ;
    if (U[u.type].kind === 'great') {        // a great person goes to live there; the city-state is honoured
      removeUnit(u);
      var gi = addInf(cs, giver, g);
      if (cs.q && cs.q.k === 'gp') questDone(cs, giver);
      return { ok: true, inf: gi, cs: o };
    }
    u.civ = o; u.home = c ? c.id : 0; u.path = null; u.fort = 0; u.g = 0; u.inv = 0; u.auto = 0; u.sentry = 0; u.job = null; u.mv = 0; u.crew = null;
    return { ok: true, inf: addInf(cs, giver, g), cs: o };
  }

  function questText(q, cs) {
    if (!q) return '';
    if (q.k === 'camp') return 'clear the barbarian camp near ' + cs.name;
    if (q.k === 'route') return 'open a trade route with ' + cs.name;
    if (q.k === 'wonder') return 'build the ' + B[q.w].name;
    if (q.k === 'res') return 'connect a source of ' + R.SPECIALS[q.r].name;
    if (q.k === 'nw') return 'find ' + R.NATURAL[q.n].name;
    if (q.k === 'gp') return 'send them a Great Person';
    if (q.k === 'tech') return 'be first to discover ' + TECH[q.tech].name;
    if (q.k === 'feud') return 'conquer their rival, ' + civ(q.cs).name;
    return '';
  }
  function questDoneText(q) {
    return q.k === 'camp' ? 'clearing the barbarian camp' : q.k === 'route' ? 'opening a trade route' : q.k === 'wonder' ? 'building the ' + B[q.w].name :
      q.k === 'nw' ? 'finding ' + R.NATURAL[q.n].name : q.k === 'gp' ? 'sending a Great Person' : q.k === 'tech' ? 'discovering ' + TECH[q.tech].name :
      q.k === 'feud' ? 'conquering ' + civ(q.cs).name : 'connecting ' + R.SPECIALS[q.r].name;
  }
  function questReward(q) { return q.k === 'feud' ? CSR.feud : CSR.quest; }
  function questDone(cs, cid) {
    var q = cs.q; if (!q) return;
    cs.q = null; cs.qNext = S.turn + 3 + Math.floor(Math.random() * 6);
    addInf(cs, cid, questReward(q));
    var c = csCity(cs);
    emit({ type: 'csdone', civ: cid, other: cs.id, x: c ? c.x : undefined, y: c ? c.y : undefined, quiet: !civ(cid).human,
      text: cs.name + ' rewards ' + nm(civ(cid)) + ' for ' + questDoneText(q) + '.',
      you: 'Quest complete: ' + cs.name + ' rewards you for ' + questDoneText(q) + ' (+' + questReward(q) + ' influence).' });
  }
  function csQuestNew(cs, c) {
    var met = S.civs.filter(function (o) { return isNation(o) && o.alive && o.met[cs.id] && !atWar(o.id, cs.id); });
    if (!met.length) return;
    var opts = [];
    (S.camps || []).forEach(function (i) { var x = xOf(i), y = yOf(i); if (dist(x, y, c.x, c.y) <= 10) { opts.push({ k: 'camp', x: x, y: y }); opts.push({ k: 'camp', x: x, y: y }); } });
    if (met.some(function (o) { return o.techs.trade; })) opts.push({ k: 'route' });
    var ws = Object.keys(B).filter(function (w) { return B[w].wonder && S.wonders[w] == null && met.some(function (o) { return knows(o, B[w].tech); }); });
    if (ws.length) opts.push({ k: 'wonder', w: ws[Math.floor(Math.random() * ws.length)] });
    var onMap = {}, rq = []; S.tiles.forEach(function (t) { if (t.sp && R.SPECIALS[t.sp].kind !== 'food') onMap[t.sp] = 1; });
    Object.keys(onMap).forEach(function (r) {
      var who = {}, any = false;
      met.forEach(function (o) { if (knows(o, R.SPECIALS[r].reveal) && !resOf(o.id)[r]) { who[o.id] = 1; any = true; } });
      if (any) rq.push({ k: 'res', r: r, who: who });
    });
    if (rq.length) opts.push(rq[Math.floor(Math.random() * rq.length)]);
    // find a natural wonder that some of them have never seen
    var nq = [];
    (S.nws || []).forEach(function (w) {
      var who = {}, any = false;
      met.forEach(function (o) { if (!(o.nwSeen || {})[w.k]) { who[o.id] = 1; any = true; } });
      if (any && dist(w.x, w.y, c.x, c.y) <= 30) nq.push({ k: 'nw', n: w.k, x: w.x, y: w.y, who: who });
    });
    if (nq.length) opts.push(nq[Math.floor(Math.random() * nq.length)]);
    // a great person, once great people are being born
    if (met.some(function (o) { return (o.gpn || 0) > 0; })) opts.push({ k: 'gp' });
    // a technology nobody they know has yet, but someone could research now
    var tq = R.TECHS.filter(function (t) { return !met.some(function (o) { return o.techs[t.id]; }) && met.some(function (o) { return canResearch(o, t.id); }); });
    if (tq.length) opts.push({ k: 'tech', tech: tq[Math.floor(Math.random() * tq.length)].id });
    // an old feud with another city-state nearby (rarely)
    if (Math.random() < 0.3) {
      var foes = S.civs.filter(function (o) { var oc = o.cs && o.alive && o.id !== cs.id ? csCity(o) : null; return oc && dist(oc.x, oc.y, c.x, c.y) <= 24 && met.some(function (m) { return m.met[o.id]; }); });
      if (foes.length) { var fo = foes[Math.floor(Math.random() * foes.length)], fc = csCity(fo); opts.push({ k: 'feud', cs: fo.id, x: fc.x, y: fc.y }); }
    }
    if (!opts.length) return;
    var q = opts[Math.floor(Math.random() * opts.length)];
    q.t = S.turn; q.until = S.turn + CSR.questTurns; cs.q = q;
    emit({ type: 'csquest', civ: cs.id, x: q.x != null ? q.x : c.x, y: q.y != null ? q.y : c.y, text: cs.name + ' asks: ' + questText(q, cs) + ' (+' + questReward(q) + ' influence).' });
  }
  /* protecting a city-state, or answering its call for help, wins its favour */
  function csKill(killer, victim, x, y) {
    if (!isNation(civ(killer))) return;
    S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive || cs.id === victim || atWar(cs.id, killer) || !civ(killer).met[cs.id]) return;
      var c = csCity(cs); if (!c) return;
      if ((isBarb(victim) || atWar(cs.id, victim)) && dist(c.x, c.y, x, y) <= 4) {
        addInf(cs, killer, CSR.protect);
        emit({ type: 'csinf', civ: killer, other: cs.id, quiet: true, text: cs.name + ' is grateful to ' + nm(civ(killer)) + '.', you: cs.name + ' is grateful for your protection (+' + CSR.protect + ' influence).', x: x, y: y });
      }
      var h = cs.help;
      if (h && h.vs === victim && !h.done[killer]) {
        h.kills[killer] = (h.kills[killer] || 0) + 1;
        if (h.kills[killer] >= CSR.helpKills) {
          h.done[killer] = 1; addInf(cs, killer, CSR.help);
          emit({ type: 'csdone', civ: killer, other: cs.id, quiet: !civ(killer).human, x: c.x, y: c.y, text: cs.name + ' thanks ' + nm(civ(killer)) + ' for fighting ' + nm(civ(victim)) + '.', you: 'Quest complete: ' + cs.name + ' thanks you for fighting ' + nm(civ(victim)) + ' (+' + CSR.help + ' influence).' });
        }
      }
    });
  }
  /* by (a nation) sets the city-state's old home free */
  function liberate(by, c) {
    var cs = c && c.csOf != null ? civ(c.csOf) : null;
    if (!cs || cs.alive || c.civ !== by) return { err: 'This city cannot be liberated.' };
    var old = c.civ, spot = null;
    for (var k = 0; k < 8 && !spot; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).some(function (v) { return v.civ !== by; })) spot = [X, Y]; }
    S.units.slice().forEach(function (u) {
      if (u.x !== c.x || u.y !== c.y || u.civ !== by) return;
      if (u.on || isShip(u)) { removeUnit(u); return; }
      if (spot) { spot = canon(spot[0], spot[1]); u.x = spot[0]; u.y = spot[1]; UV++; u.path = null; u.fort = 0; } else removeUnit(u);
    });
    c.civ = cs.id; delete c.csOf; c.b.palace = 1; c.riot = 0; c.queue = []; c.rally = null; c.shields = 0;
    cs.alive = true; cs.war[by] = 0; civ(by).war[cs.id] = 0; cs.help = null; cs.q = null;
    cs.inf = cs.inf || {}; cs.inf[by] = Math.max(0, inf(cs, by)) + CSR.liberate;
    reindex(); assign(c); c.build = AI.chooseBuild(c);
    var d = addUnit(cs.id, AI.bestUnit(c, 'def'), c.x, c.y); d.fort = 1; d.home = c.id;
    csRefresh(cs);
    emit({ type: 'liberated', civ: by, other: cs.id, text: Nm(civ(by)) + ' liberated ' + cs.name + '. The city-state is free again.', you: 'You set ' + cs.name + ' free. Its people will not forget it.', x: c.x, y: c.y });
    return { ok: true };
  }
  /* city-states keep up with the world: they learn what half the nations already know */
  function csCatchUp(cs) {
    var nations = S.civs.filter(function (o) { return isNation(o) && o.alive; }), cnt = {};
    nations.forEach(function (o) { for (var k in o.techs) if (TECH[k]) cnt[k] = (cnt[k] || 0) + 1; });
    for (var t in cnt) if (!cs.techs[t] && cnt[t] * 2 >= nations.length) { cs.techs[t] = S.turn; fxChanged(); if (cs.research === t) cs.research = null; }
  }
  /* militaristic city-states send their friends a trained unit now and then */
  function csGifts(cs, c) {
    cs.gt = cs.gt || {};
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive) return;
      var tier = csTier(cs, o.id);
      if (!tier) { delete cs.gt[o.id]; return; }
      var every = CSR.TYPES.militaristic[tier === 2 ? 'ally' : 'friend'].unit;
      if (cs.gt[o.id] == null || cs.gt[o.id] - S.turn > every) { cs.gt[o.id] = S.turn + Math.ceil(every / 2); return; }
      if (S.turn < cs.gt[o.id]) return;
      cs.gt[o.id] = S.turn + every;
      var home = null, hd = 1e9;
      citiesOf(o.id).forEach(function (k) { var d = dist(k.x, k.y, c.x, c.y); if (d < hd) { hd = d; home = k; } });
      if (!home) return;
      var type = AI.bestUnit(home, Math.random() < 0.6 ? 'atk' : 'def');
      var u = addUnit(o.id, type, home.x, home.y); u.home = home.id; u.vet = 1;
      emit({ type: 'csgift', civ: o.id, other: cs.id, unit: u.id, x: home.x, y: home.y, quiet: !o.human,
        text: cs.name + ' sent ' + nm(o) + ' a gift of ' + U[type].name + '.', you: cs.name + ' sends you veteran ' + U[type].name + ', waiting in ' + home.name + '.' });
    });
  }
  /* once a turn, after every nation has moved */
  function cityStates() {
    S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive) return;
      var c = csCity(cs); if (!c) return;
      cs.inf = cs.inf || {};
      for (var k in cs.inf) {         // influence drifts back toward zero, a point every other turn (not while at war)
        var id = +k, v = cs.inf[k];
        if (!civ(id) || !civ(id).alive) { delete cs.inf[k]; continue; }
        if (atWar(cs.id, id) || (S.turn + id) % (fx(id).infSlow ? 4 : 2)) continue;
        var floor0 = papalFloor(cs, id);
        if (v > floor0) cs.inf[k] = v - 1; else if (v < floor0) cs.inf[k] = v + 1;
      }
      S.cities.forEach(function (o) { var g = gvrF(o, 'csInf'); if (g && isNation(civ(o.civ)) && !atWar(cs.id, o.civ) && dist(o.x, o.y, c.x, c.y) <= 10) addInf(cs, o.civ, g); });
      if ((S.turn + cs.id) % 5 === 0) csCatchUp(cs);
      var q = cs.q;
      if (q) {
        if (q.k === 'res') for (var w in q.who) {
          var o = civ(+w);
          if (o && o.alive && o.met[cs.id] && !atWar(o.id, cs.id) && resOf(o.id)[q.r] === 'own') { questDone(cs, o.id); break; }
        }
        if (cs.q && q.k === 'nw') for (var w2 in q.who) {
          var o2 = civ(+w2);
          if (o2 && o2.alive && o2.met[cs.id] && !atWar(o2.id, cs.id) && (o2.nwSeen || {})[q.n]) { questDone(cs, o2.id); break; }
        }
        if (cs.q && q.k === 'tech') {
          var first = S.civs.filter(function (o3) { return isNation(o3) && o3.alive && o3.techs[q.tech] && o3.met[cs.id] && !atWar(o3.id, cs.id); })
            .sort(function (a3, b3) { return a3.techs[q.tech] - b3.techs[q.tech]; })[0];
          if (first) questDone(cs, first.id);
          else if (S.civs.some(function (o3) { return isNation(o3) && o3.techs[q.tech]; })) cs.q = null;     // someone they don't deal with got it first
        }
        q = cs.q;
        if (q && (S.turn > q.until || (q.k === 'camp' && !campAt(q.x, q.y)) || (q.k === 'wonder' && S.wonders[q.w] != null) || (q.k === 'feud' && !civ(q.cs).alive))) { cs.q = null; cs.qNext = S.turn + 4; }
      } else if (S.turn >= (cs.qNext || 8) && Math.random() < CSR.questChance) csQuestNew(cs, c);
      if (cs.help && (!civ(cs.help.vs).alive || !atWar(cs.id, cs.help.vs))) cs.help = null;
      // barbarians at the gates: ask for protection
      if (S.turn - (cs.plea || -99) > 12 && S.units.some(function (u) { return u.civ === S.barb && isMil(u) && !u.camp && dist(u.x, u.y, c.x, c.y) <= 3; })) {
        cs.plea = S.turn;
        emit({ type: 'cshelp', civ: cs.id, other: S.barb, x: c.x, y: c.y, text: 'Barbarians threaten ' + cs.name + '. Defeat them near the city for +' + CSR.protect + ' influence each.' });
      }
      if (cs.cs.type === 'militaristic') csGifts(cs, c);
      csRefresh(cs);
      csSyncWars(cs);
    });
  }
  /* A city-state is at war with whoever its ally is fighting, and makes peace when the ally does or the alliance ends. */
  var syncing = false;
  function csSyncWars(cs) {
    if (!cs.cs || !cs.alive || syncing) return;
    syncing = true;
    cs.joined = cs.joined || {};
    var a = cs.csAlly;
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive || o.id === a) return;
      var should = a >= 0 && atWar(a, o.id) && civ(a).met[o.id];
      if (should && !atWar(cs.id, o.id)) { cs.joined[o.id] = a; declareWar(cs.id, o.id, a); }
      else if (!should && cs.joined[o.id] != null && atWar(cs.id, o.id)) { delete cs.joined[o.id]; makePeace(cs.id, o.id); }
      else if (!atWar(cs.id, o.id)) delete cs.joined[o.id];
    });
    syncing = false;
  }
  function csSyncFor(a, b) { S.civs.forEach(function (cs) { if (cs.cs && cs.alive && (cs.csAlly === a || cs.csAlly === b)) csSyncWars(cs); }); }
  /* ---------- bullying: a strong neighbour can demand tribute ---------- */
  function bullyPower(cid, cs) {
    var c = csCity(cs), near = 0;
    if (c) S.units.forEach(function (u) { if (u.civ === cid && isMil(u) && !isAir(u) && !u.on && dist(u.x, u.y, c.x, c.y) <= 6) near += (U[u.type].a + U[u.type].d) * (u.vet ? 1.5 : 1) * u.hp / 10; });
    return { near: Math.round(near), theirs: Math.round(militaryPower(cs.id)), need: Math.round(militaryPower(cs.id) * CSR.bullyRatio) };
  }
  function bullyTribute(cid) { return 25 + 25 * eraOf(civ(cid)); }
  function canBully(cid, csId) {
    var cs = civ(csId), cv = civ(cid);
    if (!cs || !cs.cs || !cs.alive || !isNation(cv) || !cv.met[csId]) return 'You have not met them.';
    if (atWar(cid, csId)) return 'You are at war with them.';
    var since = S.turn - ((cs.bullied || {})[cid] || -99);
    if (since < CSR.bullyEvery) return 'You demanded tribute ' + since + ' turn' + (since === 1 ? '' : 's') + ' ago. Wait ' + (CSR.bullyEvery - since) + ' more.';
    var p = bullyPower(cid, cs);
    if (p.near < p.need || p.near <= 0) return 'They do not fear you. Bring more troops within 6 tiles of the city: you have ' + p.near + ' strength there and need ' + Math.max(1, p.need) + '.';
    return null;
  }
  function bully(cid, csId, what) {
    var why = canBully(cid, csId); if (why) return { err: why };
    var cs = civ(csId), cv = civ(cid), c = csCity(cs), got = '';
    if (what === 'worker') {
      var spot = [c.x, c.y], wt = knows(cv, U.engineers.tech) ? 'engineers' : 'workers';
      for (var k = 0; k < 8; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).some(function (v) { return v.civ !== cid; })) { spot = [X, Y]; break; } }
      if (spot[0] === c.x && spot[1] === c.y) return { err: 'There is no room outside the city for the workers to leave.' };
      var u = addUnit(cid, wt, spot[0], spot[1]); u.mv = 0; got = U[wt].name;
      addInf(cs, cid, CSR.bullyWorker);
    } else {
      var g = bullyTribute(cid); cs.gold = Math.max(0, cs.gold - g); cv.gold += g; got = g + ' gold';
      addInf(cs, cid, CSR.bullyGold);
    }
    if (cs.csAlly >= 0 && cs.csAlly !== cid) grieve(cs.csAlly, cid, R.GRIEVANCE.bullyAlly, 'bullied their ally ' + cs.name);
    cs.bullied = cs.bullied || {}; cs.bullied[cid] = S.turn;
    S.civs.forEach(function (o) { if (o.cs && o.alive && o.id !== csId && o.met[cid]) addInf(o, cid, CSR.bullyOthers); });
    emit({ type: 'csbully', civ: cid, other: csId, x: c.x, y: c.y, text: Nm(cv) + ' forced ' + cs.name + ' to pay tribute.', you: cs.name + ' hands over ' + got + '. The other city-states take note.' });
    return { ok: true, got: got };
  }
  /* create the city-states at the start of a game. Returns their positions. */
  function makeCityState(tpl, ti, x, y) {
    var id = S.civs.length, era = S.era || 0;
    var cv = { id: id, ci: -1, cs: { type: tpl.type, lux: tpl.lux || null, t: ti }, name: tpl.name, land: tpl.name, leader: tpl.leader, color: tpl.color, style: tpl.style,
      human: false, gold: 40 + 40 * era, beakers: 0, research: null, techs: { bronze: 1, masonry: 1 }, sci: 40, alive: true, explored: null, lux: 0,
      war: {}, met: {}, att: {}, ally: {}, gov: 'monarchy', nameIdx: 0, aggr: 0, lastNet: 0, lastSci: 0, inf: {}, csAlly: -1, tier: {}, start: [x, y] };
    R.TECHS.forEach(function (t) { if (t.era < era) cv.techs[t.id] = 1; });
    S.civs.push(cv);
    var t = tile(x, y); t.hut = 0;
    var c = { id: S.nid++, civ: id, name: tpl.name, x: x, y: y, size: 1 + era, food: 0, shields: 0, build: null, b: { palace: 1 }, worked: [], founded: S.turn };
    S.cities.push(c); reindex(); claim(c); assign(c);
    c.build = AI.chooseBuild(c);
    var def = 'warrior';
    for (var k in U) { var uk = U[k]; if (uk.kind !== 'foot' || uk.civ || uk.res || !uk.tech || uk.tech === 'nobuild' || !knows(cv, uk.tech)) continue; if (uk.d > U[def].d || (uk.d === U[def].d && uk.a > U[def].a)) def = k; }
    for (var n = 0; n < 2; n++) { var u = addUnit(id, def, x, y); u.fort = 1; u.home = c.id; }
    return c;
  }
  function placeCityStates(want, earthKey, starts, g) {
    var out = [], n = Math.max(0, Math.min(want, 31 - S.civs.length, R.CITY_STATES.length));
    if (!n) return out;
    var all = R.CITY_STATES.map(function (c, i) { return i; }).filter(function (i) { return !csNameTaken(i); });
    n = Math.min(n, all.length);
    for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = all[i]; all[i] = all[j]; all[j] = tmp; }
    var used = function (x, y, d1, d2) {
      return starts.some(function (s) { return dist(s.x, s.y, x, y) < d1; }) || out.some(function (s) { return dist(s.x, s.y, x, y) < d2; });
    };
    if (earthKey) {
      var gap = earthKey === 'small' ? 3 : 4;
      all.forEach(function (ti) {
        if (out.length >= n) return;
        var p = earthPos(EARTH[earthKey], R.CITY_STATES[ti].earth[earthKey]), best = null, bd = 99;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          var X = p[0] + dx, Y = p[1] + dy; if (!inb(X, Y)) continue;
          var tt = tile(X, Y); if (T[tt.t].water || tt.t === 'glacier' || tt.own >= 0) continue;
          var d = Math.max(Math.abs(dx), Math.abs(dy)) + (tt.t === 'mountains' ? 1.5 : 0);
          if (d < bd && !used(X, Y, gap, gap)) { bd = d; best = canon(X, Y); }
        }
        if (best) { makeCityState(R.CITY_STATES[ti], ti, best[0], best[1]); out.push({ x: best[0], y: best[1] }); }
      });
      return out;
    }
    // random worlds: a mix of all four kinds, spread out between the nations (islands welcome)
    var byType = {}; all.forEach(function (ti) { var ty = R.CITY_STATES[ti].type; (byType[ty] = byType[ty] || []).push(ti); });
    var types = Object.keys(byType); for (i = types.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); tmp = types[i]; types[i] = types[j]; types[j] = tmp; }
    var order = []; for (var r0 = 0; order.length < all.length; r0++) types.forEach(function (ty) { if (byType[ty][r0] != null) order.push(byType[ty][r0]); });
    var cands = [];
    for (var ci0 = 0; ci0 < S.tiles.length; ci0++) {
      var x = xOf(ci0), y = yOf(ci0); if (TP.band ? Math.abs(latOf(x, y)) > 0.85 : (x < 1 || y < 1 || x >= S.w - 1 || y >= S.h - 1)) continue;
      var tl = S.tiles[ci0]; if (T[tl.t].water || tl.t === 'mountains' || tl.t === 'glacier' || tl.hut || g.sizes[tl.c] < 10) continue;
      var sc = siteScore(x, y); if (sc > 8) cands.push({ x: x, y: y, s: sc, coast: coastal({ x: x, y: y }) });
    }
    var scale = Math.sqrt(S.w * S.h / (58 * 38));
    for (var k = 0; k < n; k++) {
      var tpl = R.CITY_STATES[order[k]], best2 = null, bs = -1e9;
      for (var minS = Math.round(7 * scale); minS >= 4 && !best2; minS--) {
        cands.forEach(function (cd) {
          if (used(cd.x, cd.y, minS, minS - 1) || tile(cd.x, cd.y).own >= 0) return;
          var ds = 99; starts.concat(out).forEach(function (s) { ds = Math.min(ds, dist(s.x, s.y, cd.x, cd.y)); });
          var v = Math.min(ds, 12 * scale) + cd.s * 0.12 + (tpl.type === 'maritime' && cd.coast ? 3 : 0) + Math.random() * 4;
          if (v > bs) { bs = v; best2 = cd; }
        });
      }
      if (!best2) break;
      makeCityState(tpl, order[k], best2.x, best2.y); out.push({ x: best2.x, y: best2.y });
    }
    return out;
  }

  /* board a ship in the same city / get off one in port */
  function board(u) {
    if (isShip(u) || u.on) return { err: 'Already aboard.' };
    var s = shipWithRoom(u.civ, u.x, u.y);
    if (!s) return { err: 'No ship with room here.' };
    u.on = s.id; u.fort = 0; u.job = null; u.path = null; return { ok: true, ship: s };
  }
  function unload(u) { if (!u.on || isWater(u.x, u.y)) return { err: 'Can only disembark on land.' }; u.on = 0; return { ok: true }; }

  /* A* path for a land unit. Enemy units/cities block except the goal tile. */
  var PF = { g: null };
  function findPath(u, tx, ty, maxNodes) {
    if (!inb(tx, ty)) return null;
    var sea = isShip(u), air = isAir(u), coastOnly = sea && U[u.type].coast;
    if (air) { /* aircraft fly straight */ }
    else if (sea) { var gc = cityAt(tx, ty); if (!isWater(tx, ty) && !(gc && gc.civ === u.civ) && !tile(tx, ty).canal && !enemyOn(u.civ, tx, ty)) return null; }
    else if (isWater(tx, ty) && !U[u.type].skim) return null;
    if (u.x === tx && u.y === ty) return [];
    var W = S.w, N = S.w * S.h, goal = idx(tx, ty), i;
    // a tile is blocked by another nation's unit or city (looked up only for tiles the search reaches)
    var uat = unitIndex().at, me0 = u.civ;
    function blocked(n) {
      var l = uat.get(n); if (l) for (var q = 0; q < l.length; q++) if (l[q].civ !== me0) return true;
      var oc = cmap[S.tiles[n].own]; return !!(oc && oc.civ !== me0 && idx(oc.x, oc.y) === n);
    }
    var shutC = null, here0 = closedTo(u, u.x, u.y), gw0 = civ(u.civ).barb ? gwOwner() : -1, mtnShut = !air && !sea && opt('mountains') && U[u.type].kind !== 'worker' && !U[u.type].hover;
    if (!air && !sea && !OB_FREE[U[u.type].kind] && opt('borders')) {
      shutC = {};
      for (i = 0; i < S.cities.length; i++) { var sc0 = S.cities[i]; if (sc0.civ !== here0 && !bordersOpen(u.civ, sc0.civ)) shutC[sc0.id] = 1; }
    }
    // search buffers are kept between calls; a node counts as touched only if its stamp is this search's
    if (!PF.g || PF.g.length !== N) { PF.g = new Float32Array(N); PF.from = new Int32Array(N); PF.st = new Uint32Array(N); PF.cl = new Uint32Array(N); PF.gen = 0; }
    var gen = ++PF.gen; if (gen > 4e9) { PF.st.fill(0); PF.cl.fill(0); gen = PF.gen = 1; }
    var G = PF.g, F = PF.from, ST = PF.st, CL = PF.cl;
    function gOf(n) { return ST[n] === gen ? G[n] : 1e9; }
    var heap = [], start = idx(u.x, u.y);
    function push(n, f) { heap.push([f, n]); var k = heap.length - 1; while (k > 0) { var p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; var t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; var t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; } } return top; }
    ST[start] = gen; G[start] = 0; F[start] = -1; push(start, 0);
    var count = 0, limit = maxNodes || 4000;
    while (heap.length && count++ < limit) {
      var cur = pop()[1];
      if (cur === goal) break;
      if (CL[cur] === gen) continue; CL[cur] = gen;
      var cx = xOf(cur), cy = yOf(cur);
      for (var d = 0; d < 8; d++) {
        var nx = cx + DIR8[d][0], ny = cy + DIR8[d][1];
        if (!inb(nx, ny)) continue;
        var n = idx(nx, ny);
        if (TP.band) { nx = xOf(n); ny = yOf(n); if (!air && isPole(nx, ny)) continue; }
        if (CL[n] === gen) continue;
        var wn = T[S.tiles[n].t].water;
        if (air) { /* anywhere */ }
        else if (sea) { if (!wn && n !== goal && !S.tiles[n].canal) { var pc = cmap[S.tiles[n].own]; if (!(pc && pc.x === nx && pc.y === ny && pc.civ === u.civ)) continue; } if (wn && coastOnly && S.tiles[n].deep) continue; }
        else if (wn && !(U[u.type].skim && !S.tiles[n].deep)) continue;
        else if (mtnShut && S.tiles[n].t === 'mountains' && !S.tiles[n].tunnel) { var mc0 = cmap[S.tiles[n].own]; if (!(mc0 && mc0.x === nx && mc0.y === ny)) continue; }   // mountains without a tunnel (a city on one is fine)
        if (shutC && !wn && S.tiles[n].own >= 0 && shutC[S.tiles[n].own]) continue;
        if (gw0 >= 0 && !wn && n !== goal && tileOwner(nx, ny) === gw0) continue;     // barbarians cannot cross the Great Wall
        if (n !== goal && blocked(n)) continue;
        var ng = G[cur] + (sea || air ? 3 : Math.max(0.2, moveCost(cx, cy, nx, ny, u))) + (d >= 4 ? 0.001 : 0);
        if (ng < gOf(n)) { ST[n] = gen; G[n] = ng; F[n] = cur; push(n, ng + dist(nx, ny, tx, ty) * (air || sea ? 3 : 0.9)); }
      }
    }
    if (ST[goal] !== gen || goal === start) return null;
    var path = [], k = goal;
    while (k !== start) { path.push([xOf(k), yOf(k)]); k = F[k]; }
    return path.reverse();
  }
  /* Follow u.path as far as moves allow. Returns last step result. */
  function followPath(u) {
    var last = null;
    while (u.path && u.path.length && u.mv > 0) {
      var nx = u.path[0][0], ny = u.path[0][1];
      // only fight if the goal itself is the target
      if (u.path.length > 1 && (enemyOn(u.civ, nx, ny) || (cityAt(nx, ny) && cityAt(nx, ny).civ !== u.civ))) { u.path = null; return { err: 'Path blocked.' }; }
      var r = step(u, nx, ny);
      last = r;
      if (r.moved && !r.combat) u.path.shift();
      else { if (!r.wait) u.path = null; break; }
      if (!unitById(u.id)) break;
    }
    if (u.path && !u.path.length) u.path = null;
    return last;
  }

  /* ---------- diplomacy ---------- */
  function atWar(a, b) { if (a === b) return false; if (isBarb(a) || isBarb(b)) return true; return !!S.civs[a].war[b]; }
  function adjAtt(a, b, d) { var cv = civ(a); cv.att = cv.att || {}; cv.att[b] = Math.max(-100, Math.min(100, (cv.att[b] || 0) + d)); }
  function allied(a, b) { return !!(civ(a).ally && civ(a).ally[b]); }
  function makeAlliance(a, b) {
    if (atWar(a, b) || allied(a, b)) return;
    civ(a).ally[b] = S.turn; civ(b).ally[a] = S.turn; adjAtt(a, b, 20); adjAtt(b, a, 20);
    if (civ(a).human) whyNote(b, a, 'alliance'); else whyNote(a, b, 'alliance');
    emit({ type: 'alliance', civ: a, other: b, text: 'The ' + civ(a).name + ' and the ' + civ(b).name + ' formed an alliance.' });
  }
  function breakAlliance(a, b) {
    if (!allied(a, b)) return;
    delete civ(a).ally[b]; delete civ(b).ally[a]; adjAtt(b, a, -30);
    if (!atWar(a, b)) { grieve(b, a, R.GRIEVANCE.breakAlliance, 'broke their alliance'); civ(b).betray = civ(b).betray || {}; civ(b).betray[a] = S.turn; }
    emit({ type: 'alliance', civ: a, other: b, text: 'The ' + civ(a).name + ' ended their alliance with the ' + civ(b).name + '.' });
  }
  function declareWar(a, b, join) {
    if (worldTruce() && isNation(civ(a)) && isNation(civ(b))) return;
    if (napWith(a, b)) breakNap(a, b);
    untwinAt(a, b); reignAdd(a, 'd');                                         // war breaks a non-aggression pact          // the world stands together against the Visitors
    if (!join && civ(a) && isNation(civ(a)) && civ(b) && isNation(civ(b))) civ(a).lastDecl = S.turn;
    if (atWar(a, b)) return;
    S.warT = S.warT || {}; S.warT[Math.min(a, b) + ',' + Math.max(a, b)] = S.turn;
    if (civ(b).master === a) freeVassal(b, 'betrayed');          // a master who attacks its vassal ends the bond
    if (civ(a).master === b) freeVassal(a, 'revolt');            // a vassal who attacks its master breaks free
    var wasAlly = allied(a, b), just = justified(a, b) || join != null || isCS(b) || isBarb(b);
    if (wasAlly) breakAlliance(a, b);
    if (hasPact(a, b)) endPact(a, b, true);
    if (dmzOf(b, a)) { var dz0 = dmzOf(b, a); S.dmz.splice(S.dmz.indexOf(dz0), 1); breakDmz(dz0); }
    civ(a).war[b] = S.turn; civ(b).war[a] = S.turn;
    civ(a).met[b] = 1; civ(b).met[a] = 1;
    if (civ(a).human && isNation(civ(b))) civ(a).warsStarted = (civ(a).warsStarted || 0) + 1;
    civ(a).wd = civ(a).wd || {}; civ(b).wd = civ(b).wd || {}; civ(a).wd[b] = a; civ(b).wd[a] = a;
    if (join == null) adjAtt(b, a, just ? -30 : -60);
    if (join != null && isNation(civ(join)) && isNation(civ(a))) remember(join, a, 12, 'fought beside us against the ' + civ(b).name);
    if (join == null && !just && isNation(civ(a)) && isNation(civ(b))) witnessed(a, -4, 'started a war without cause', 1, b);
    if (join == null && !just && isNation(civ(a)) && isNation(civ(b)) && ceasefireOn()) { witnessed(a, -10, 'broke the Global Ceasefire', 1, -1); emit({ type: 'congress', civ: a, other: b, text: 'The ' + civ(a).name + ' broke the Global Ceasefire. Every nation condemns them.' }); }
    whyNote(a, b, 'war', join != null && civ(join) && isNation(civ(join)) ? 'they came to the aid of the ' + civ(join).name : null);
    if (isNation(civ(a)) && isNation(civ(b))) {
      if (!just) { civ(a).lastWarAt = S.turn; grieve(b, a, R.GRIEVANCE.war, 'declared war on them'); }
      if (wasAlly || mem(b, a) >= 40) { civ(b).betray = civ(b).betray || {}; civ(b).betray[a] = S.turn; }
    }
    if (join != null) emit({ type: 'war', civ: a, other: b, join: join, text: civ(a).name + ' joined ' + nm(civ(join)) + ' in their war against ' + nm(civ(b)) + '.' });
    else { var ev0 = { type: 'war', civ: a, other: b, text: Nm(civ(a)) + ' declared war on ' + nm(civ(b)) + '!', cry: civ(b).human && !civ(a).human && isNation(civ(a)) ? warCry(a, b, just) : null }; emit(ev0); if (ev0.cry) ev0.letter = warLetter(a, b, ev0.cry); }
    if (isCS(b) && isNation(civ(a))) {      // the city-state turns against the attacker and asks the world for help
      var cs = civ(b), cc = csCity(cs);
      cs.inf = cs.inf || {}; cs.inf[a] = Math.min(inf(cs, a), CSR.war);
      cs.help = { vs: a, kills: {}, done: {}, t: S.turn };
      csRefresh(cs);
      emit({ type: 'cshelp', civ: b, other: a, text: cs.name + ' is under attack by ' + nm(civ(a)) + ' and asks for help: defeat ' + CSR.helpKills + ' of their units for +' + CSR.help + ' influence.', x: cc ? cc.x : undefined, y: cc ? cc.y : undefined });
    }
    // pact partners defend the victim; a coalition defends its members against the leader
    if (isNation(civ(a)) && isNation(civ(b))) {
      pactCall(a, b);
      var co = S.coalition;
      if (co && co.vs === a && co.members.indexOf(b) >= 0) co.members.forEach(function (m) { if (m !== b && !atWar(m, a) && !civ(m).human && civ(m).alive) declareWar(m, a, b); });
    }
    // the victim's allies come to its aid
    S.civs.forEach(function (c) {
      if (c.id === a || c.id === b || !c.alive || c.barb || !allied(b, c.id) || atWar(c.id, a) || !c.met[a]) return;
      if (c.human) emit({ type: 'info', civ: c.id, other: b, text: 'Your ally, the ' + civ(b).name + ', has been attacked by the ' + civ(a).name + '. You may join the war from the Nations screen.' });
      else if (att(c.id, b) > 0) declareWar(c.id, a);
    });
    if (isNation(civ(a)) && isNation(civ(b))) {
      csSyncFor(a, b);
      // vassals fight their master's wars, and a master defends its vassals
      vassalsOf(a).forEach(function (v) { if (v.id !== b && !atWar(v.id, b)) declareWar(v.id, b, a); });
      vassalsOf(b).forEach(function (v) { if (v.id !== a && !atWar(v.id, a)) declareWar(v.id, a, b); });
      var mb = masterOf(b);
      if (mb != null && mb !== a && !atWar(mb, a)) {
        if (civ(mb).human) emit({ type: 'info', civ: mb, other: b, text: 'Your vassal, the ' + civ(b).name + ', has been attacked by the ' + civ(a).name + '. You may defend them from the Nations screen.' });
        else declareWar(mb, a, b);
      }
    }
  }
  /* what a leader says on declaring war, in keeping with their temperament and their reasons */
  function warCry(a, b, just) {
    var A = civ(a), p = persOf(A), you = civ(b).name, n = (S.turn + a) % 3;
    if (just && condemned(b)) return ['The whole world has condemned the ' + you + '. We only do what all agree must be done.', 'The Congress has spoken. Now our armies will.', 'You stand condemned by every nation. We will see the sentence carried out.'][n];
    if (just) return ['You have wronged us once too often.', 'We have not forgotten what you did. Now you will answer for it.', 'Our grievances against the ' + you + ' will be settled on the field.'][n];
    var m = opinionMods(a, b).filter(function (x) { return x.v < 0 && (x.k === 'agenda' || x.k === 'hidden'); })[0];
    if (m && n === 0) return 'We will not stand by while the ' + you + ' ' + (m.k === 'agenda' ? AGD[A.agh].dislike : AGD[A.agx].dislike) + '.';
    var top = R.FLAVORS.slice().sort(function (x, y) { return p[y] - p[x]; })[0];
    var L = {
      war: ['Our blades are sharp and our patience short. Prepare yourselves.', 'Glory waits for those who take it. We come for yours.', 'The strong do as they will. Today we will.'],
      expand: ['Your lands are rich, and our people need room.', 'The borders of our realm were never meant to stop at yours.', 'What you cannot hold, we will.'],
      wonder: ['Your cities will make fine homes for our monuments.', 'History remembers builders and conquerors. We will be both.', 'We will raise our wonders on your ruins.'],
      science: ['Your ignorance makes you dangerous. We will end it.', 'Reason demands it: you are in our way.', 'We have weighed the matter carefully. War it is.'],
      faith: ['The gods have spoken against you.', 'Our faith commands us to march.', 'May heaven judge between us.'],
      trade: ['You have cost us too much. Now it will cost you.', 'Your markets will be ours.', 'There is profit in war, and we mean to have it.'],
      navy: ['Our fleets have ruled the seas. Now they will rule your shores.', 'The tide has turned against you.', 'You should have looked to the sea.'],
      loyal: ['We kept faith with you as long as we could.', 'Our friends ask this of us. We will not fail them.', 'Honour demands it.']
    };
    return (L[top] || L.war)[n];
  }
  function giveTech(from, to, t) { if (!civ(to).techs[t]) { remember(to, from, 6, 'shared their knowledge with us'); civ(to).techs[t] = S.turn; if (civ(to).research === t) civ(to).research = null; fxChanged(); } }
  function giveGold(from, to, n) { n = Math.max(0, Math.min(n, civ(from).gold)); civ(from).gold -= n; civ(to).gold += n; if (n >= 20) remember(to, from, Math.min(15, Math.round(n / 15)), 'gave us gold'); return n; }
  function techsOnlyA(a, b) { return Object.keys(civ(a).techs).filter(function (t) { return !civ(b).techs[t] && TECH[t]; }); }
  function techValue(t) { return (TECH[t].era + 1) * 25; }
  function makePeace(a, b) {
    if (!atWar(a, b)) return;
    civ(a).war[b] = 0; civ(b).war[a] = 0;
    civ(a).peaceAt = civ(a).peaceAt || {}; civ(b).peaceAt = civ(b).peaceAt || {};
    civ(a).peaceAt[b] = S.turn; civ(b).peaceAt[a] = S.turn;
    if (civ(a).human) whyNote(b, a, 'peace'); else whyNote(a, b, 'peace');
    emit({ type: 'peace', civ: a, other: b, text: Nm(civ(a)) + ' and ' + nm(civ(b)) + ' made peace.' });
    [[a, b], [b, a]].forEach(function (p) { var cs = civ(p[0]); if (cs.cs) { if (cs.help && cs.help.vs === p[1]) cs.help = null; if (cs.joined) delete cs.joined[p[1]]; csRefresh(cs); } });
    if (isNation(civ(a)) && isNation(civ(b))) {
      csSyncFor(a, b);
      vassalsOf(a).forEach(function (v) { if (v.id !== b) makePeace(v.id, b); });
      vassalsOf(b).forEach(function (v) { if (v.id !== a) makePeace(v.id, a); });
    }
  }
  function militaryPower(cid) {
    var s = 0; S.units.forEach(function (u) { if (u.civ === cid && isMil(u)) s += (U[u.type].a + U[u.type].d) * (u.vet ? 1.5 : 1) * corpsMul(u) * u.hp / 10; else if (u.civ === cid && U[u.type].kind === 'missile') s += 40; }); return s;
  }
  function updateContacts() {
    // which civs stand on each tile (bitmask), then which pairs come within 3 tiles of each other
    var N = S.w * S.h, mask = new Int32Array(N), pts = [], near = {};
    function put(cid, x, y) { if (S.civs[cid].barb || cid > 30) return; var i0 = idx(x, y); if (!mask[i0]) pts.push(i0); mask[i0] |= 1 << cid; }
    S.units.forEach(function (u) { put(u.civ, u.x, u.y); });
    S.cities.forEach(function (c) { put(c.civ, c.x, c.y); });
    pts.forEach(function (i0) {
      var x0 = xOf(i0), y0 = yOf(i0), m0 = mask[i0], acc = 0;
      for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) { var X = x0 + dx, Y = y0 + dy; if (inb(X, Y)) acc |= mask[idx(X, Y)]; }
      for (var a0 = 0; a0 < 31; a0++) if (m0 & (1 << a0)) for (var b0 = 0; b0 < 31; b0++) if (b0 !== a0 && (acc & (1 << b0))) near[a0 < b0 ? a0 + ',' + b0 : b0 + ',' + a0] = 1;
    });
    for (var a = 0; a < S.civs.length; a++) for (var b = a + 1; b < S.civs.length; b++) {
      if (S.civs[a].met[b] || !S.civs[a].alive || !S.civs[b].alive || S.civs[a].barb || S.civs[b].barb) continue;
      var hit = !!near[a + ',' + b], i, j;
      // computer nations who both sail find each other across the sea; a human meets a nation only by actually seeing it
      if (!hit && !S.civs[a].human && !S.civs[b].human && (S.civs[a].techs.mapmaking || S.civs[b].techs.mapmaking)) {
        var ca = citiesOf(a), cb = citiesOf(b);
        for (i = 0; i < ca.length && !hit; i++) for (j = 0; j < cb.length; j++) if (dist(ca[i].x, ca[i].y, cb[j].x, cb[j].y) <= 16) { hit = true; break; }
      }
      if (hit) {
        S.civs[a].met[b] = 1; S.civs[b].met[a] = 1;
        emit({ type: 'contact', civ: a, other: b, text: Nm(S.civs[a]) + ' made contact with ' + nm(S.civs[b]) + '.' });
      }
    }
  }
  function checkElim(cid) {
    var cv = civ(cid); if (!cv.alive || cv.barb) return;
    if (citiesOf(cid).length) return;
    if (S.units.some(function (u) { return u.civ === cid && U[u.type].kind === 'settler'; })) return;
    cv.alive = false;
    S.units = S.units.filter(function (u) { return u.civ !== cid; }); UV++;
    var obit = isNation(cv) ? obituary(cid) : null;
    emit({ type: 'elim', civ: cid, obit: obit ? S.obits.length - 1 : undefined, text: cv.cs ? 'The city-state of ' + cv.name + ' is no more.' : 'The ' + cv.name + ' have been wiped from history.' });
    if (cv.cs) { cv.q = null; cv.help = null; cv.csAlly = -1; resChanged(); }
    checkOver();
  }
  function score(cid) {
    var s = 0;
    citiesOf(cid).forEach(function (c) { s += c.size * 2 + 3; });
    s += Object.keys(civ(cid).techs).length * 4;
    for (var w in S.wonders) if (hasWonder(cid, w)) s += 20;
    var sp = civ(cid).ship; if (sp && sp.launched && !sp.lost) s += 100;
    s += Math.floor((civ(cid).culture || 0) / 300);
    return s;
  }
  function checkOver() {
    if (S.over) return;
    if (S.hot) return checkOverHot();
    var human = S.civs.filter(function (c) { return c.human; })[0];
    var alive = S.civs.filter(function (c) { return c.alive && isNation(c); });
    if (human && !human.alive) S.over = { win: false, how: 'defeat' };
    else if (human && alive.every(function (c) { return c.id === human.id || c.master === human.id; })) S.over = { win: true, how: 'conquest' };
    else {
      var arrived = alive.filter(function (c) { return c.ship && c.ship.launched && !c.ship.lost && S.turn >= c.ship.arrive; })[0];
      var cultured = cultureWinner();
      var V = S.vic || {}; if (V.space === false) arrived = null; if (V.culture === false) cultured = null;
      var faithW = V.religion === false ? null : religionWinner(), econW = V.economy === false ? null : economyWinner();
      if (arrived) S.over = { win: human ? arrived.id === human.id : false, how: 'space', leader: arrived.id };
      else if (cultured) S.over = { win: human ? cultured.id === human.id : false, how: 'culture', leader: cultured.id };
      else if (S.unWinner != null && civ(S.unWinner).alive) S.over = { win: human ? S.unWinner === human.id : false, how: 'diplomatic', leader: S.unWinner };
      else if (faithW) S.over = { win: human ? faithW.id === human.id : false, how: 'religious', leader: faithW.id };
      else if (econW) S.over = { win: human ? econW.id === human.id : false, how: 'economic', leader: econW.id };
      else if (S.turn > maxTurns() && (!S.vic || S.vic.score)) {
        var best = alive.slice().sort(function (a, b) { return score(b.id) - score(a.id); })[0];
        S.over = { win: human ? best.id === human.id : false, how: 'score', leader: best.id };
      }
    }
    if (S.over) emit({ type: 'over', civ: human ? human.id : 0, text: 'Game over.' });
  }

  /* hotseat: the game goes on while any player lives; S.over.leader is the winner (win: a player won) */
  function checkOverHot() {
    var hs = humans(), alive = S.civs.filter(function (c) { return c.alive && isNation(c); }), V = S.vic || {}, w = null, how = null;
    if (!hs.length) { S.over = { win: false, how: 'defeat' }; }
    else {
      var lord = hs.filter(function (h) { return alive.every(function (c) { return c.id === h.id || c.master === h.id; }); })[0];
      var arrived = V.space === false ? null : alive.filter(function (c) { return c.ship && c.ship.launched && !c.ship.lost && S.turn >= c.ship.arrive; })[0];
      var cultured = V.culture === false ? null : cultureWinner();
      if (lord) { w = lord; how = 'conquest'; }
      else if (arrived) { w = arrived; how = 'space'; }
      else if (cultured) { w = cultured; how = 'culture'; }
      else if (S.unWinner != null && civ(S.unWinner).alive) { w = civ(S.unWinner); how = 'diplomatic'; }
      else if (V.religion !== false && religionWinner()) { w = religionWinner(); how = 'religious'; }
      else if (V.economy !== false && economyWinner()) { w = economyWinner(); how = 'economic'; }
      else if (S.turn > maxTurns() && (!S.vic || S.vic.score)) { w = alive.slice().sort(function (a, b) { return score(b.id) - score(a.id); })[0]; how = 'score'; }
      if (w) S.over = { win: !!w.human, how: how, leader: w.id, hot: 1 };
    }
    if (S.over) emit({ type: 'over', civ: S.over.leader != null ? S.over.leader : 0, text: 'Game over.' });
  }
  /* ---------- vassals ----------
     cv.master = the nation it serves (cv.vassalAt = since when). A vassal pays tribute each turn, is at war with whoever
     its master fights, makes peace when its master does and starts no wars of its own. */
  var VS = R.VASSAL;
  function masterOf(cid) { var cv = civ(cid), m = cv && cv.master; return m != null && civ(m) && civ(m).alive ? m : null; }
  function vassalsOf(cid) { return S.civs.filter(function (o) { return o.alive && o.master === cid; }); }
  function tributeOf(cid) { var v = civ(cid); return Math.min(Math.floor(v.gold * VS.cap), VS.base + VS.perCity * citiesOf(cid).length); }
  /* why b would not surrender to a yet (null if it would): b is losing a war against a */
  function surrenderBlock(a, b) {
    var A = civ(a), B0 = civ(b);
    if (!isNation(A) || !isNation(B0) || !A.alive || !B0.alive) return 'Only nations can become vassals.';
    if (!atWar(a, b)) return 'Only a nation you are at war with can surrender to you.';
    if (masterOf(b) != null) return 'They already serve the ' + civ(masterOf(b)).name + '.';
    if (vassalsOf(b).length) return 'They have vassals of their own.';
    if (S.turn - (A.war[b] || S.turn) < 6) return 'The war is too young: no one surrenders in the first turns.';
    var ratio = militaryPower(b) / Math.max(1, militaryPower(a));
    if (ratio >= VS.surrender) return 'Their army is still ' + Math.round(ratio * 100) + '% the size of yours; they will not surrender above ' + Math.round(VS.surrender * 100) + '%.';
    if (citiesOf(b).length > Math.max(3, citiesOf(a).length * 0.6)) return 'They still hold too many cities to give up.';
    return null;
  }
  function makeVassal(v, m) {
    var V = civ(v), M = civ(m);
    if (atWar(v, m)) makePeace(v, m);
    V.master = m; V.vassalAt = S.turn;
    for (var k in V.ally) if (V.ally[k] && atWar(+k, m)) breakAlliance(v, +k);
    adjAtt(v, m, 10); adjAtt(m, v, 20);
    emit({ type: 'vassal', civ: v, other: m, text: Nm(V) + ' surrendered and became vassals of ' + nm(M) + '.' });
    // the vassal takes up its master's wars
    S.civs.forEach(function (o) { if (o.alive && o.id !== v && o.id !== m && atWar(m, o.id) && isNation(o) && !atWar(v, o.id)) declareWar(v, o.id, m); });
    fxChanged(); checkOver();
  }
  function freeVassal(v, why) {
    var V = civ(v), m = V.master; if (m == null) return;
    V.master = null; V.freeAt = S.turn;
    var M = civ(m);
    emit({ type: 'vassal', civ: v, other: m, free: true, text: why === 'released' ? Nm(M) + ' released ' + nm(V) + ' from vassalage.' : why === 'betrayed' ? Nm(M) + ' turned on their own vassals, ' + nm(V) + '.' : why === 'fallen' ? Nm(V) + ' are free: their master is no more.' : Nm(V) + ' declared their independence from ' + nm(M) + '.' });
    if (why === 'released') adjAtt(v, m, 30);
    else if (why === 'revolt' && !M.human && M.alive && militaryPower(m) > militaryPower(v) * 1.2 && Math.random() < 0.6) declareWar(m, v);
    fxChanged();
  }
  function vassalTick() {
    S.civs.forEach(function (V) {
      if (!V.alive || V.master == null) return;
      var m = masterOf(V.id);
      if (m == null) { freeVassal(V.id, 'fallen'); return; }
      var t = tributeOf(V.id); if (t > 0) { V.gold -= t; civ(m).gold += t; V.tribLast = t; }
      // an AI vassal breaks free once strong enough
      if (!V.human && S.turn - (V.vassalAt || 0) >= VS.minTurns && militaryPower(V.id) >= militaryPower(m) * VS.free && Math.random() < 0.1) freeVassal(V.id, 'revolt');
    });
  }

  /* ---------- strategic resources in amounts, and luxury monopolies ---------- */
  var stratCache = {};
  /* how many units of each strategic resource a nation can field */
  function stratSupply(cid) {
    var key = S.turn + ':' + S.cities.length + ':' + (S.resGen || 0), hit = stratCache[cid];
    if (hit && hit.key === key && hit.S === S) return hit.v;
    var v = {}, cv = civ(cid), seen = {};
    citiesOf(cid).forEach(function (c) {
      var br = borderR(c);
      for (var dy = -br; dy <= br; dy++) for (var dx = -br; dx <= br; dx++) {
        var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
        var i = idx(X, Y), t = S.tiles[i]; if (t.own !== c.id || seen[i]) continue;
        var sp = spSeen(t, cid); if (!sp || R.SPECIALS[sp].kind !== 'strategic') continue;
        if (t.road || t.mine || t.farm || T[t.t].water || (X === c.x && Y === c.y)) { seen[i] = 1; v[sp] = (v[sp] || 0) + R.STRATEGIC.perSource; }
      }
    });
    var have = resOf(cid);
    for (var r in have) if (R.SPECIALS[r].kind === 'strategic' && have[r] !== 'own') v[r] = (v[r] || 0) + R.STRATEGIC.perImport;
    stratCache[cid] = { key: key, S: S, v: v };
    return v;
  }
  function stratUsed(cid, r) { var n = 0; for (var i = 0; i < S.units.length; i++) { var u = S.units[i]; if (u.civ === cid && U[u.type].res === r) n++; } return n; }
  /* can nation cid field one more unit needing r? (`was` = the resource the unit already uses, for upgrades) */
  function resFree(cid, r, was) {
    if (!r) return true;
    if (!haveRes(cid, r)) return false;
    if (R.SPECIALS[r].kind !== 'strategic' || r === was || civ(cid).barb) return true;
    return stratUsed(cid, r) < (stratSupply(cid)[r] || 0);
  }
  function stratInfo(cid) {
    var sup = stratSupply(cid), o = [];
    for (var r in R.SPECIALS) if (R.SPECIALS[r].kind === 'strategic' && (sup[r] || stratUsed(cid, r))) o.push({ r: r, have: sup[r] || 0, used: stratUsed(cid, r) });
    return o;
  }
  var MONO = R.MONOPOLY;
  function monoTick() {
    var tot = {}, by = {};
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i], sp = t.sp; if (!sp || R.SPECIALS[sp].kind !== 'luxury') continue;
      tot[sp] = (tot[sp] || 0) + 1;
      var c = t.own >= 0 ? cmap[t.own] : null; if (!c || !isNation(civ(c.civ))) continue;
      by[sp] = by[sp] || {}; by[sp][c.civ] = (by[sp][c.civ] || 0) + 1;
    }
    var old = S.mono || {}, now = {};
    for (var r in tot) {
      if (tot[r] < MONO.min) continue;
      var bk = null, bn = 0, second = 0;
      for (var k in by[r] || {}) { var n0 = by[r][k]; if (n0 > bn) { second = bn; bn = n0; bk = +k; } else if (n0 > second) second = n0; }
      if (bk != null && bn > second && bn >= Math.max(MONO.min, tot[r] * MONO.share)) now[r] = bk;
    }
    var changed = false;
    for (r in MONO) if (MONO[r] && MONO[r].fx && old[r] !== now[r]) {
      changed = true;
      if (now[r] != null) emit({ type: 'monopoly', civ: now[r], r: r, text: Nm(civ(now[r])) + ' now hold a monopoly on ' + R.SPECIALS[r].name + ' (' + MONO[r].desc.replace(/\.$/, '') + ').', you: 'You hold a monopoly on ' + R.SPECIALS[r].name + ': ' + MONO[r].desc });
      if (old[r] != null && civ(old[r]).alive) emit({ type: 'monopoly', civ: old[r], r: r, lost: true, text: Nm(civ(old[r])) + ' lost their monopoly on ' + R.SPECIALS[r].name + '.', you: 'You lost your monopoly on ' + R.SPECIALS[r].name + '.' });
    }
    S.mono = now; S.monoTot = tot; S.monoBy = by;
    if (changed) fxChanged();
  }
  function monopolyFx(o, cid) { if (S.mono) for (var r in S.mono) if (S.mono[r] === cid && MONO[r] && MONO[r].fx) fxMerge(o, MONO[r].fx); }

  /* ---------- migration ---------- */
  var MIG = R.MIGRATION;
  function appeal(c) {
    var y = cityYield(c), h = happiness(c, y);
    return h.happy - h.unhappy + Math.max(-4, Math.min(4, y.surplus / 2)) + (c.b.palace ? 1 : 0) + Math.min(3, (c.cul || 0) / 400) - (h.disorder ? 4 : 0) - (y.surplus < 0 ? 4 : 0);
  }
  function migrationTick() {
    if (S.turn % MIG.every) return;
    var moves = 0;
    S.cities.slice().forEach(function (c) {
      if (moves >= 8 || c.size < MIG.minSize || S.turn - (c.migAt || -99) < MIG.gap) return;
      var cv = civ(c.civ); if (!isNation(cv)) return;
      var y = cityYield(c), h = happiness(c, y);
      if (!(h.disorder || c.riot || y.surplus < 0) || Math.random() > MIG.chance) return;
      var a0 = appeal(c), best = null, bs = -1e9;
      S.cities.forEach(function (k) {
        if (k === c || k.size >= sizeCap(k) || dist(k.x, k.y, c.x, c.y) > MIG.range) return;
        var kc = civ(k.civ); if (!isNation(kc)) return;
        var foreign = k.civ !== c.civ;
        if (foreign && (atWar(k.civ, c.civ) || !kc.met[c.civ] || Math.random() > MIG.foreign)) return;
        var ky = cityYield(k); if (ky.surplus < 2 || happiness(k, ky).disorder) return;
        var s0 = appeal(k) - dist(k.x, k.y, c.x, c.y) * 0.2 - (foreign ? 1.5 : 0);
        if (s0 >= a0 + 3 && s0 > bs) { bs = s0; best = k; }
      });
      if (!best) return;
      c.size--; assign(c); best.size++; assign(best); c.migAt = best.migAt = S.turn; moves++;
      var foreign = best.civ !== c.civ;
      if (foreign) { best.strain = S.turn + 3; adjAtt(c.civ, best.civ, -2); }
      emit({ type: 'migration', civ: c.civ, other: best.civ, foreign: foreign, x: best.x, y: best.y, city: best.id,
             text: 'Unhappy with life in ' + c.name + ', people left for ' + best.name + (foreign ? ' (' + civ(best.civ).name + ')' : '') + '.', quiet: !(cv.human || civ(best.civ).human) });
    });
  }

  /* ---------- archaeology ----------
     S.digs = { tile index: { k: 'battle' | 'ruins' | 'camp' | 'village' | 'ancient', t: turn, a, b (civs), n: place name } } */
  var DG = R.DIGS;
  function nearName(x, y) { var best = null, bd = 1e9; S.cities.forEach(function (c) { var d = dist(c.x, c.y, x, y); if (d < bd) { bd = d; best = c; } }); return best && bd <= 8 ? best.name : null; }
  function addDig(x, y, k, a, b) {
    if (!inb(x, y) || isWater(x, y)) return;
    S.digs = S.digs || {}; var i = idx(x, y); if (S.digs[i]) return;
    S.digs[i] = { k: k, t: S.turn, a: a, b: b, n: nearName(x, y) };
    var keys = Object.keys(S.digs); if (keys.length > DG.max) delete S.digs[keys[0]];
  }
  function placeAncientDigs(r) {
    var land = []; for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].t !== 'ocean' && S.tiles[i].t !== 'glacier') land.push(i);
    var n = Math.round(land.length / 100 * DG.ancient);
    for (var k = 0; k < n; k++) { var j = land[Math.floor(r() * land.length)]; addDig(xOf(j), yOf(j), 'ancient'); }
  }
  function digAt(x, y) { return S.digs && S.digs[idx(x, y)] || null; }
  function canSeeDigs(cid) { return knows(civ(cid), 'archaeology'); }
  var DIG_TITLE = {
    battle: function (d) { return 'Relics of ' + (d.n ? 'the Battle of ' + d.n : 'a Forgotten Battle') + ', ' + yearOf(d.t); },
    ruins: function (d) { return 'Treasures of Ruined ' + (d.n || 'City') + ', ' + yearOf(d.t); },
    camp: function (d) { return 'Barbarian Trophies' + (d.n ? ' from near ' + d.n : '') + ', ' + yearOf(d.t); },
    village: function (d) { return 'Tribal Carvings' + (d.n ? ' from near ' + d.n : '') + ', ' + yearOf(d.t); },
    ancient: function (d) { var pl = d.x != null ? placeNear(d.x, d.y) : null; return ['Ancient Pottery Shards', 'A Bronze Age Hoard', 'Bones of a Lost People', 'Stone Tablets in an Unknown Script', 'A Buried Chariot', 'A Gold Funeral Mask'][(d.t * 7 + (d.n || '').length) % 6] + (pl ? ' from ' + pl.replace(/^The /, 'the ') : ''); }
  };
  /* the archaeologist u digs up the site it stands on; the artifact goes to the nearest of its nation's cities with room */
  function excavate(u) {
    if (U[u.type].kind !== 'archaeologist') return { err: 'Only Archaeologists can excavate.' };
    var d = digAt(u.x, u.y); if (!d) return { err: 'There is no dig site here.' };
    var own = tileOwner(u.x, u.y);
    if (own >= 0 && own !== u.civ && atWar(own, u.civ)) return { err: 'You cannot dig in the land of a nation you are at war with.' };
    var room = citiesOf(u.civ).filter(function (c) { return workRoom(c, 'artifact'); }).sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); })[0];
    if (!room) return { err: 'None of your cities has room for an artifact. Build a Museum (2 slots); a Palace or Theater Square can also hold one.' };
    delete S.digs[idx(u.x, u.y)];
    S.works = S.works || []; S.wkN = (S.wkN || 0) + 1;
    var w = { id: S.wkN, k: 'artifact', title: (d.x = u.x, d.y = u.y, DIG_TITLE[d.k](d)), by: 'Excavated by the ' + civ(u.civ).name, civ: u.civ, t: S.turn, c: room.id };
    w.era = eraOf(civ(u.civ)); S.works.push(w);
    if (own >= 0 && own !== u.civ && isNation(civ(own))) { adjAtt(own, u.civ, -8); grieve(own, u.civ, 5, 'dug up their history'); }
    u.digs = (u.digs == null ? U[u.type].digs : u.digs) - 1; u.mv = 0;
    moment(u.civ, 'work', 1, 'Excavated ' + w.title);
    emit({ type: 'artifact', civ: u.civ, text: 'Archaeologists of the ' + civ(u.civ).name + ' unearthed ' + w.title + '.', you: 'Your archaeologists unearthed “' + w.title + '”. It is displayed in ' + room.name + '.', x: u.x, y: u.y, quiet: !civ(u.civ).human });
    if (u.digs <= 0) removeUnit(u);
    return { ok: true, work: w, city: room };
  }

  /* ====================================================================================================
     The living world: espionage, deals over time, corporations, great disasters, civil war, city focus,
     leader succession and the world news.
     ==================================================================================================== */
  function opt(k) { return !S.opts || S.opts[k] !== false; }

  /* ---------- espionage ----------
     cv.agents = [{ id, city, m: mission, p: progress, rank, name }]: spies stationed in cities (their own or foreign). */
  var SPY = R.SPY, SPY_NAMES = ['Falcon', 'Shadow', 'Lantern', 'Whisper', 'Raven', 'Mantis', 'Ember', 'Jackal', 'Lotus', 'Cipher', 'Sparrow', 'Viper'];
  function agentsOf(cid) { return civ(cid).agents || (civ(cid).agents = []); }
  function agentsIn(c) { var out = []; S.civs.forEach(function (o) { (o.agents || []).forEach(function (a) { if (a.city === c.id) out.push({ civ: o.id, a: a }); }); }); return out; }
  /* station unit u as an agent in city c (a foreign city: a spy; your own city: a counter-agent) */
  function stationAgent(u, c) {
    if (!opt('spy')) return { err: 'Espionage is switched off for this game.' };
    if (U[u.type].kind !== 'diplomat') return { err: 'Only Diplomats and Spies can be stationed.' };
    var cv = civ(u.civ);
    if (agentsOf(u.civ).some(function (a) { return a.city === c.id; })) return { err: 'You already have an agent in ' + c.name + '.' };
    var a = { id: (S.agN = (S.agN || 0) + 1), city: c.id, m: c.civ === u.civ ? 'counter' : 'intel', p: 0, rank: U[u.type].spy ? 1 : 0, name: SPY_NAMES[(S.agN * 7) % SPY_NAMES.length] };
    agentsOf(u.civ).push(a); removeUnit(u);
    if (c.civ !== u.civ) { cv.met[c.civ] = 1; civ(c.civ).met[u.civ] = 1; }
    return { ok: true, agent: a, text: 'Agent ' + a.name + ' is now ' + (c.civ === u.civ ? 'watching for enemy spies in ' : 'working undercover in ') + c.name + '.' };
  }
  /* the reason mission m cannot be run in city c, or null */
  function missionBar(m, c) {
    var M = SPY.MISSIONS[m]; if (!M || !c) return 'No such mission.';
    if (M.cs && !isCS(c.civ)) return 'Only in a city-state.';
    if (M.nation && !isNation(civ(c.civ))) return 'Only in a nation\u2019s city.';
    if (!M.cs && isCS(c.civ) && m !== 'intel') return 'Not in a city-state: try staging a coup.';
    return null;
  }
  function setMission(cid, aid, m) {
    var a = agentsOf(cid).filter(function (x) { return x.id === aid; })[0]; if (!a || !SPY.MISSIONS[m] && m !== 'counter') return false;
    var c = cityById(a.city); if (!c) return false;
    if (m !== 'counter' && missionBar(m, c)) return false;
    if (m === 'counter' ? c.civ !== cid : c.civ === cid) return false;
    a.m = m; a.p = 0; if (m !== 'counter') doubleWarn(cid, c.civ, m, c); return true;
  }
  function recallAgent(cid, aid) {
    var list = agentsOf(cid), a = list.filter(function (x) { return x.id === aid; })[0]; if (!a) return null;
    civ(cid).agents = list.filter(function (x) { return x !== a; });
    var home = citiesOf(cid).filter(function (k) { return k.b.palace; })[0] || citiesOf(cid)[0];
    if (home) { var u = addUnit(cid, ownU(cid, 'spy') && knows(civ(cid), U.spy.tech) ? 'spy' : 'diplomat', home.x, home.y); u.mv = 0; return u; }
    return null;
  }
  function missionChance(cid, a, c) {
    var M = SPY.MISSIONS[a.m]; if (!M) return 0;
    var p = M.chance + a.rank * SPY.rankBonus;
    // counter-agents nearby
    S.civs.forEach(function (o) { if (o.id !== c.civ) return; (o.agents || []).forEach(function (g) { var gc = cityById(g.city); if (g.m === 'counter' && gc && gc.civ === o.id && dist(gc.x, gc.y, c.x, c.y) <= SPY.counterRange) p -= SPY.counter + g.rank * 0.05; }); });
    if (c.b.palace) p -= 0.1;
    if (fx(c.civ).secretPolice) p -= 0.2;
    if (hasB(c, 'police')) p -= 0.15;
    if (doubleOf(c.civ, cid)) p -= DA.cut;                                          // a double agent betrays the plan
    return Math.max(0.05, Math.min(0.95, p));
  }
  function spyTick() {
    if (!opt('spy')) return;
    S.civs.forEach(function (cv) {
      if (!cv.alive || !cv.agents || !cv.agents.length) return;
      cv.agents = cv.agents.filter(function (a) {
        var c = cityById(a.city); if (!c) return false;
        if (c.civ === cv.id && a.m !== 'counter') a.m = 'counter';
        var M = SPY.MISSIONS[a.m]; if (!M || !M.turns) return true;
        if (++a.p < Math.ceil(M.turns * (fx(cv.id).spyFast ? 0.75 : 1))) return true;
        a.p = 0;
        var ok = Math.random() < missionChance(cv.id, a, c), owner = civ(c.civ), text;
        if (ok) {
          if (a.m === 'steal') { var l = techsOnlyA(c.civ, cv.id); if (l.length) { var t = l[Math.floor(Math.random() * l.length)]; giveTech(c.civ, cv.id, t); text = 'stole the secret of ' + TECH[t].name + ' from ' + c.name; } else text = 'found nothing new to steal in ' + c.name; }
          else if (a.m === 'sabotage') { var lost = c.shields; c.shields = 0; text = 'sabotaged production in ' + c.name + ' (' + lost + ' shields lost)'; }
          else if (a.m === 'unrest') { c.loy = Math.max(0, (c.loy == null ? 100 : c.loy) - 25); if (Math.random() < 0.5) c.riot = Math.max(c.riot || 0, 1); text = 'stirred up unrest in ' + c.name; }
          else if (a.m === 'assassin') { var gp = greatNear(c); if (gp) { text = 'assassinated ' + (gp.nick ? gp.nick + ', ' : '') + 'a ' + U[gp.type].name + ' of the ' + owner.name + ', near ' + c.name; removeUnit(gp); } else text = 'found no great person to strike near ' + c.name; }
          else if (a.m === 'artheft') { text = stealWork(cv.id, c); }
          else if (a.m === 'coup') { text = stageCoup(cv.id, owner); }
          else if (a.m === 'wonder') { if (B[c.build] && B[c.build].wonder) { c.shields = Math.floor(c.shields / 2); text = 'set back the ' + B[c.build].name + ' in ' + c.name; } else text = 'found no wonder being built in ' + c.name; }
          a.rank = Math.min(3, a.rank + 1); a.m = 'intel';
          emit({ type: 'spy', civ: cv.id, other: c.civ, ok: true, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: 'Agent ' + a.name + ' ' + text + '.' });
          if (owner.human && Math.random() < 0.5) emit({ type: 'spy', civ: c.civ, other: cv.id, victim: true, x: c.x, y: c.y, city: c.id, text: 'Foreign agents ' + text.replace(/ from .*| in .*/, '') + ' in ' + c.name + '. We do not know who sent them.' });
          return true;
        }
        // failure: caught or escaped
        var caught = Math.random() < 0.6;
        if (caught) { incident(c.civ, cv.id, SPY.caughtGrievance * (M.caught || 1));
          if (isNation(owner) && !doubleOf(owner.id, cv.id)) {
            if (owner.human) emit({ type: 'spycaught', civ: owner.id, other: cv.id, agent: a.name, x: c.x, y: c.y, city: c.id, text: 'Agent ' + a.name + ' of the ' + cv.name + ' was caught in ' + c.name + '.' });
            else if (Math.random() < DA.ai) turnAgent(owner.id, cv.id, a.name);
          } emit({ type: 'spy', civ: cv.id, other: c.civ, ok: false, caught: true, x: c.x, y: c.y, city: c.id, quiet: !cv.human && !owner.human, text: 'Agent ' + a.name + ' of the ' + cv.name + ' was caught in ' + c.name + ' by the ' + owner.name + '.' }); return false; }
        emit({ type: 'spy', civ: cv.id, other: c.civ, ok: false, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: 'Agent ' + a.name + ' failed in ' + c.name + ' but escaped notice.' });
        a.m = 'intel'; return true;
      });
    });
  }
  /* the great person an assassin would strike: the owner's, within 4 tiles of the city */
  function greatNear(c) {
    var best = null, bd = 99;
    S.units.forEach(function (u) { if (u.civ !== c.civ) return; var k = U[u.type].kind; if (k !== 'great' && !U[u.type].admiral) return; var d = dist(u.x, u.y, c.x, c.y); if (d <= 4 && d < bd) { bd = d; best = u; } });
    return best;
  }
  /* carry a work from city c to a city of cid's with room for it */
  function stealWork(cid, c) {
    var ws = (S.works || []).filter(function (w) { return w.c === c.id; });
    if (!ws.length) return 'found no great work to steal in ' + c.name;
    var w = ws.sort(function (a, b) { return (b.real ? 1 : 0) - (a.real ? 1 : 0); })[0];
    var home = citiesOf(cid).filter(function (k) { return workRoom(k, w.k); })[0];
    if (!home) return 'could have stolen \u201c' + w.title + '\u201d from ' + c.name + ', but your cities have no room for it';
    w.c = home.id; w.stolen = S.turn; w.from = c.civ;
    return 'stole \u201c' + w.title + '\u201d from ' + c.name + ' and brought it to ' + home.name;
  }
  /* a coup in a city-state: you become its ally, and the old ally loses most of its influence */
  function stageCoup(cid, cs) {
    var old = cs.csAlly != null && cs.csAlly >= 0 ? cs.csAlly : -1;
    if (old === cid) return 'found ' + cs.name + ' already loyal to you';
    var top = 0; for (var k in cs.inf || {}) top = Math.max(top, cs.inf[k]);
    if (old >= 0) addInf(cs, old, -Math.max(30, Math.round((cs.inf[old] || 0) * 0.6)));
    addInf(cs, cid, Math.max(R.CS.ally + 10, top + 10) - ((cs.inf || {})[cid] || 0));
    if (old >= 0) grieve(old, cid, 10, 'overthrew their friends in ' + cs.name, true);
    return 'staged a coup in ' + cs.name + (old >= 0 ? ', overthrowing the friends of the ' + civ(old).name : '');
  }
  function rigVotes(cid) { if (!opt('spy')) return 0; return (civ(cid).agents || []).filter(function (a) { var c = cityById(a.city); return a.m === 'rig' && c && c.civ !== cid; }).length; }
  /* what an agent sees: a quick report on the city */
  function agentReport(cid, a) {
    var c = cityById(a.city); if (!c) return null; var o = civ(c.civ), y = cityYield(c);
    return { city: c.name, civ: o.name, size: c.size, build: c.build ? itemName(c.build) : 'nothing', shields: c.shields, prod: y.p, research: o.research ? TECH[o.research].name : 'nothing', gold: o.gold, units: unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ; }).length, chance: Math.round(missionChance(cid, a, c) * 100) };
  }

  /* ---------- deals over time ---------- S.deals = [{ id, a (payer), b, k: 'gpt' | 'research', amt, until, t0 }] */
  var DL = R.DEALS;
  function dealsOf(cid) { return (S.deals || []).filter(function (d) { return d.a === cid || d.b === cid; }); }
  function addDeal(d) { S.deals = S.deals || []; d.id = (S.dealN = (S.dealN || 0) + 1); d.t0 = S.turn; S.deals.push(d); if (!d.forced) { remember(d.a, d.b, 2, 'traded honestly with us'); remember(d.b, d.a, 2, 'traded honestly with us'); } return d; }
  function researchCost(cid) { return DL.research.cost[Math.min(DL.research.cost.length - 1, eraOf(civ(cid)))]; }
  function startResearchDeal(a, b) {
    var cost = Math.max(researchCost(a), researchCost(b));
    if (civ(a).gold < cost || civ(b).gold < cost) return { err: 'A research agreement costs each side ' + cost + ' gold.' };
    if (dealsOf(a).some(function (d) { return d.k === 'research' && (d.b === b || d.a === b); })) return { err: 'You already have a research agreement with them.' };
    civ(a).gold -= cost; civ(b).gold -= cost;
    addDeal({ a: a, b: b, k: 'research', amt: cost, until: S.turn + DL.research.turns });
    return { ok: true, cost: cost };
  }
  function cancelDeal(id, by) {
    var d = (S.deals || []).filter(function (x) { return x.id === id; })[0]; if (!d) return;
    S.deals = S.deals.filter(function (x) { return x !== d; });
    var other = d.a === by ? d.b : d.a;
    if (by != null && other != null) { adjAtt(other, by, DL.cancelAtt); grieve(other, by, 5, 'broke a deal'); }
    emit({ type: 'deal', civ: by, other: other, text: Nm(civ(by)) + ' ended a ' + (d.k === 'gpt' ? 'gold deal' : 'research agreement') + ' with ' + nm(civ(other)) + '.' });
  }
  function dealTick() {
    if (!S.deals || !S.deals.length) return;
    S.deals = S.deals.filter(function (d) {
      var A = civ(d.a), B0 = civ(d.b);
      if (!A.alive || !B0.alive) return false;
      if (atWar(d.a, d.b)) { emit({ type: 'deal', civ: d.a, other: d.b, text: 'War ended the deals between ' + nm(A) + ' and ' + nm(B0) + '.' }); return false; }
      if (d.k === 'gpt') {
        if (A.gold < d.amt) { emit({ type: 'deal', civ: d.a, other: d.b, text: Nm(A) + ' could not pay ' + nm(B0) + ' and the gold deal lapsed.' }); adjAtt(d.b, d.a, -8); return false; }
        A.gold -= d.amt; B0.gold += d.amt;
      }
      if (S.turn >= d.until) {
        if (d.k === 'research') [d.a, d.b].forEach(function (k) {
          var cv = civ(k), o = researchOptions(cv);
          var t = cv.research && o.indexOf(cv.research) >= 0 ? cv.research : o[Math.floor(Math.random() * o.length)];
          if (t) { cv.techs[t] = S.turn; fxChanged(); if (cv.research === t) { cv.research = null; cv.beakers = 0; } emit({ type: 'tech', civ: k, tech: t, quiet: !cv.human, text: (cv.human ? 'Your' : 'The ' + cv.name) + ' research agreement bore fruit: ' + TECH[t].name + '.' }); }
        });
        else emit({ type: 'deal', civ: d.a, other: d.b, quiet: !(A.human || B0.human), text: 'The gold deal between ' + nm(A) + ' and ' + nm(B0) + ' has ended.' });
        return false;
      }
      return true;
    });
  }
  function gptIn(cid) { var n = 0; (S.deals || []).forEach(function (d) { if (d.k !== 'gpt') return; if (d.b === cid) n += d.amt; if (d.a === cid) n -= d.amt; }); return n; }

  /* ---------- corporations ---------- S.corps = [{ id, name, r, owner, hq, br: [city ids], t }] */
  var CRP = R.CORP;
  function corpsIn(c) { return (S.corps || []).filter(function (k) { return k.hq === c.id || k.br.indexOf(c.id) >= 0; }); }
  function corpFoundable(cid) {
    var cv = civ(cid); if (!knows(cv, 'thecorporation')) return [];
    if ((S.corps || []).filter(function (k) { return k.owner === cid; }).length >= CRP.max) return [];
    var have = resOf(cid), taken = {}; (S.corps || []).forEach(function (k) { taken[k.r] = 1; });
    return Object.keys(have).filter(function (r) { return have[r] === 'own' && !taken[r] && R.SPECIALS[r].kind !== 'food'; });
  }
  function foundCorp(c, r) {
    var cv = civ(c.civ);
    if (corpFoundable(c.civ).indexOf(r) < 0) return { err: 'You cannot found a corporation on that resource.' };
    if (cv.gold < CRP.cost) return { err: 'Founding a corporation costs ' + CRP.cost + ' gold.' };
    if (corpsIn(c).length >= CRP.perCity) return { err: c.name + ' already hosts ' + CRP.perCity + ' corporations.' };
    cv.gold -= CRP.cost; S.corps = S.corps || [];
    var k = { id: (S.corpN = (S.corpN || 0) + 1), name: R.SPECIALS[r].name + ' Company of ' + c.name, r: r, owner: c.civ, hq: c.id, br: [], t: S.turn };
    S.corps.push(k);
    emit({ type: 'corp', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'The ' + k.name + ' was founded by the ' + cv.name + '.' });
    return { ok: true, corp: k };
  }
  function corpTick() {
    if (!S.corps || !S.corps.length) return;
    S.corps = S.corps.filter(function (k) { var hq = cityById(k.hq); if (!hq || hq.civ !== k.owner) { emit({ type: 'corp', civ: k.owner, text: 'The ' + k.name + ' collapsed when its headquarters was lost.' }); return false; } return true; });
    S.corps.forEach(function (k) {
      // branches in cities now at war with the owner close
      k.br = k.br.filter(function (id) { var c = cityById(id); return c && !atWar(c.civ, k.owner) && isNation(civ(c.civ)); });
      var own = 0, abroad = 0;
      k.br.forEach(function (id) { if (cityById(id).civ === k.owner) own++; else abroad++; });
      civ(k.owner).gold += own * CRP.own + abroad * CRP.abroad; k.lastGold = own * CRP.own + abroad * CRP.abroad;
      if ((S.turn - k.t) % CRP.every || S.turn === k.t) return;
      var hq = cityById(k.hq), best = null, bs = -1e9;
      S.cities.forEach(function (c) {
        if (c.id === k.hq || k.br.indexOf(c.id) >= 0 || corpsIn(c).length >= CRP.perCity || !isNation(civ(c.civ))) return;
        var d = dist(c.x, c.y, hq.x, hq.y); if (d > CRP.range && !(c.routes || []).length) return;
        var foreign = c.civ !== k.owner; if (foreign && (atWar(c.civ, k.owner) || !civ(k.owner).met[c.civ])) return;
        var s0 = c.size - d * 0.3 + (foreign ? 1 : 3) + ((hq.routes || []).indexOf(c.id) >= 0 ? 3 : 0);
        if (s0 > bs) { bs = s0; best = c; }
      });
      if (best) { k.br.push(best.id); emit({ type: 'corpbranch', civ: k.owner, other: best.civ, x: best.x, y: best.y, city: best.id, quiet: !(civ(k.owner).human || civ(best.civ).human), text: 'The ' + k.name + ' opened a branch in ' + best.name + '.' }); }
    });
  }
  function corpTrade(c) { var n = 0; (S.corps || []).forEach(function (k) { if (k.br.indexOf(c.id) >= 0) n += CRP.host; }); return n; }
  function corpTourism(cid) { var n = 0; (S.corps || []).forEach(function (k) { if (k.owner !== cid) return; k.br.forEach(function (id) { var c = cityById(id); if (c && c.civ !== cid) n += CRP.tour; }); }); return n; }

  /* ---------- great disasters, with a warning ---------- S.cata = [{ k, x, y, city, at }] */
  var CT = R.CATASTROPHES;
  function cataTick() {
    S.cata = (S.cata || []).filter(function (d) {
      if (d.at > S.turn) return true;
      strike(d); return false;
    });
    var p = CT.chance[S.events || 'normal'] || 0; if (!p || S.cata.length || Math.random() > p || S.turn < 30) return;
    var kinds = ['volcano', 'hurricane', 'tsunami'], k = kinds[Math.floor(Math.random() * kinds.length)];
    var cand = S.cities.filter(function (c) {
      if (!isNation(civ(c.civ))) return false;
      if (k === 'volcano') return DIR8.some(function (d) { var X = c.x + d[0] * 2, Y = c.y + d[1] * 2; return inb(X, Y) && tile(X, Y).t === 'mountains'; }) || DIR8.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return inb(X, Y) && tile(X, Y).t === 'mountains'; });
      if (k === 'hurricane') return coastal(c) && Math.abs(latOf(c.x, c.y)) < 0.45;
      return coastal(c);
    });
    if (!cand.length) return;
    var c = cand[Math.floor(Math.random() * cand.length)], x = c.x, y = c.y;
    if (k === 'volcano') { var m = []; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (inb(c.x + dx, c.y + dy) && tile(c.x + dx, c.y + dy).t === 'mountains') m.push([c.x + dx, c.y + dy]); if (m.length) { var pk = m[Math.floor(Math.random() * m.length)]; x = pk[0]; y = pk[1]; } }
    S.cata.push({ k: k, x: x, y: y, city: c.id, at: S.turn + 1 });
    emit({ type: 'cwarn', civ: c.civ, k: k, x: x, y: y, city: c.id, quiet: !civ(c.civ).human, text: CT[k].warn.replace('{city}', c.name) });
  }
  function strike(d) {
    var c = cityById(d.city); if (!c) return;
    var cv = civ(c.civ), lines = [], barrier = hasB(c, 'floodbarrier');
    if ((d.k === 'hurricane' || d.k === 'tsunami') && barrier) {
      emit({ type: 'disaster', civ: c.civ, k: d.k, x: c.x, y: c.y, city: c.id, text: 'A ' + CT[d.k].name.toLowerCase() + ' struck ' + c.name + ', but the Flood Barrier held.' });
      return;
    }
    var r = d.k === 'volcano' ? 1 : 2, ruined = 0;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var X = d.x + dx, Y = d.y + dy; if (!inb(X, Y)) continue; var t = tile(X, Y);
      if (d.k !== 'volcano' && !T[t.t].water && !DIR8.some(function (q) { return inb(X + q[0], Y + q[1]) && isWater(X + q[0], Y + q[1]); })) continue;   // the sea hits the shore
      if (Math.random() < (d.k === 'volcano' ? 0.8 : 0.5)) { if (t.farm || t.mine || t.road) ruined++; t.farm = 0; t.mine = 0; if (d.k !== 'hurricane') { t.road = 0; t.rail = 0; } }
      if (d.k === 'volcano' && !T[t.t].water && t.t !== 'mountains') t.ash = 1;          // fertile ash later
      unitsAt(X, Y).slice().forEach(function (u) {
        if (cityAt(X, Y)) return;
        if (d.k === 'volcano' && Math.abs(dx) + Math.abs(dy) <= 1) { removeUnit(u); lines.push('a unit was lost'); }
        else if (d.k === 'hurricane' && isShip(u)) { u.hp = Math.max(1, u.hp - 5); }
      });
    }
    if (ruined) lines.push(ruined + ' improvements ruined');
    if (d.k !== 'volcano' || dist(c.x, c.y, d.x, d.y) <= 1) { var loss = d.k === 'tsunami' ? 2 : 1; if (c.size > loss + 1) { c.size -= loss; assign(c); lines.push(c.name + ' lost ' + loss + ' population'); } }
    if (d.k === 'volcano') lines.push('the ash will make the land richer');
    emit({ type: 'disaster', civ: c.civ, k: d.k, x: d.x, y: d.y, city: c.id, text: CT[d.k].name + ' near ' + c.name + ': ' + (lines.join(', ') || 'little damage was done') + '.' });
    resChanged();
  }

  /* ---------- civil war ---------- */
  var CW = R.CIVILWAR;
  function civilWarTick() {
    S.civs.slice().forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      var cs = citiesOf(cv.id); if (cs.length < CW.minCities) { cv.strife = 0; return; }
      var bad = cs.filter(function (c) { return !c.b.palace && (c.riot || (c.loy != null && c.loy < CW.loyalty) || happiness(c).disorder); });
      if (bad.length >= cs.length * CW.share) cv.strife = (cv.strife || 0) + 1; else cv.strife = 0;
      if (cv.strife === CW.turns - 1 && cv.human) emit({ type: 'info', civ: cv.id, text: 'Rebellion is brewing in ' + bad.length + ' of your cities. If unrest goes on, they may break away. Restore order (luxuries, temples, garrisons) now.' });
      if (cv.strife >= CW.turns && S.turn - (cv.cwAt || -999) >= CW.cooldown) splitNation(cv, bad);
    });
  }
  function splitNation(cv, bad) {
    var usedCi = {}; S.civs.forEach(function (o) { if (o.ci != null) usedCi[o.ci] = 1; });
    var free = R.CIVS.map(function (t, i) { return i; }).filter(function (i) { return !usedCi[i]; });
    if (!free.length || S.civs.length >= 31) return;
    var cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0] || bad[0];
    bad = bad.slice().sort(function (a, b) { return dist(b.x, b.y, cap.x, cap.y) - dist(a.x, a.y, cap.x, cap.y); }).slice(0, Math.max(2, Math.floor(citiesOf(cv.id).length * CW.maxShare)));
    var ci = free[Math.floor(Math.random() * free.length)], tpl = R.CIVS[ci], id = S.civs.length;
    var nv = { id: id, ci: ci, name: tpl.name, land: tpl.land, leader: tpl.leader, color: tpl.color, human: false, gold: Math.round(cv.gold * 0.3), beakers: 0, research: null, techs: {}, sci: 60, alive: true, explored: null, lux: 0,
      war: {}, met: {}, att: {}, ally: {}, gov: cv.gov === 'anarchy' ? 'despotism' : cv.gov, nameIdx: 0, aggr: 0.5, lastNet: 0, lastSci: 0, rebelOf: cv.id, born: S.turn };
    for (var t in cv.techs) nv.techs[t] = cv.techs[t];
    cv.gold -= Math.round(cv.gold * 0.3);
    S.civs.push(nv); rollPersonality(nv); nv.maxEra = eraOf(nv);
    S.civs.forEach(function (o) { if (o.id !== id && cv.met[o.id]) { nv.met[o.id] = 1; o.met[id] = 1; } });
    nv.met[cv.id] = 1; cv.met[id] = 1;
    bad.forEach(function (c) {
      flipCity(c, id);
      c.riot = 0; c.loy = 75;
    });
    ensurePalace(id);
    nv.research = AI.chooseTech(nv);
    cv.cwAt = S.turn; cv.strife = 0;
    declareWar(id, cv.id, null);
    emit({ type: 'civilwar', civ: cv.id, other: id, text: 'Civil war! ' + bad.length + ' cities broke away from the ' + cv.name + ' and formed a new nation: the ' + nv.name + ', led by ' + nv.leader + '.' });
    fxChanged(); resChanged();
  }

  /* ---------- city focus ---------- */
  function setFocus(c, k) {
    if (!R.FOCUS[k] || k === 'wait') return { err: 'Unknown focus.' };
    if (c.focus === k) return { ok: true };
    if (c.focusAt != null && S.turn - c.focusAt < R.FOCUS.wait && (c.focus || 'none') !== 'none') return { err: c.name + ' can change its focus in ' + (R.FOCUS.wait - (S.turn - c.focusAt)) + ' turns.' };
    c.focus = k === 'none' ? null : k; c.focusAt = S.turn; return { ok: true };
  }

  /* ---------- leader succession ---------- */
  var SC = R.SUCCESSION;
  function reignLen() { var r = SC.reign; return Math.round((r[0] + Math.random() * (r[1] - r[0])) * maxTurns() / R.MAX_TURNS); }
  function successionTick() {
    if (!opt('succession')) return;
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      if (cv.reignEnd == null) { cv.reignEnd = S.turn + reignLen(); cv.dyn = cv.dyn || 0; return; }
      if (S.turn < cv.reignEnd) return;
      var names = SC.NAMES[cv.name] || [], old = cv.leader;
      cv.dyn = (cv.dyn || 0) + 1;
      var nx = names[(cv.dyn - 1) % Math.max(1, names.length)] || (R.CIVS[cv.ci].leader + ' ' + ['II', 'III', 'IV', 'V', 'VI'][(cv.dyn - 1) % 5]);
      cv.rulers = cv.rulers || []; cv.rulers.push({ n: old, ep: cv.ep || null, from: cv.reignAt != null ? cv.reignAt : 1, to: S.turn });
      if (cv.ep) old = old + ' ' + cv.ep; cv.ep = null; cv.rs = {};
      cv.leader = nx; cv.reignEnd = S.turn + reignLen(); cv.reignAt = S.turn;
      if (cv.human) pendFor({ from: cv.id, kind: 'heir', old: old }, cv.id);
      else {
        var hk = Object.keys(SC.HEIRS); cv.heir = { k: hk[Math.floor(Math.random() * hk.length)], until: S.turn + SC.heirTurns };
        var keys = Object.keys(AGD).filter(function (k) { return k !== cv.agh; }); cv.agx = keys[Math.floor(Math.random() * keys.length)];
        S.civs.forEach(function (o) { if (o.id !== cv.id && cv.att && cv.att[o.id]) cv.att[o.id] = Math.round(cv.att[o.id] / 2); });   // a new ruler, a fresh start
        fxChanged();
      }
      emit({ type: 'succession', civ: cv.id, text: old + ' of the ' + cv.name + ' has died. ' + nx + ' now leads them.' });
    });
  }
  function chooseHeir(cid, k) { if (!SC.HEIRS[k]) return; civ(cid).heir = { k: k, until: S.turn + SC.heirTurns }; fxChanged(); }
  function heirFx(o, cv) { if (cv.heir && cv.heir.until > S.turn && SC.HEIRS[cv.heir.k]) fxMerge(o, SC.HEIRS[cv.heir.k].fx); }

  /* ---------- the world news ----------
     An edition each time the world enters a new era, and every 60 turns: S.news = [{ t, era, items: [{ type, text, civ, other }] }] */
  function newsTick() {
    var we = worldEra();
    S.newsEra = S.newsEra == null ? we : S.newsEra;
    var last = S.news && S.news.length ? S.news[S.news.length - 1].t : 0;
    if (!(we > S.newsEra || S.turn - last >= 60) || S.turn < 20) return;
    S.newsEra = we;
    var pick = { wonder: 5, war: 4, elim: 6, captured: 3, religion: 3, vassal: 4, civilwar: 6, succession: 2, peace: 2, alliance: 2, congress: 2, unvote: 4, space: 6, disaster: 3, corp: 1, monopoly: 2, age: 1, nwfound: 1, flip: 2, liberated: 2, golden: 1 };
    var items = (S.chron || []).filter(function (e) { return e.t > last && pick[e.type]; });
    items.sort(function (a, b) { return (pick[b.type] || 0) - (pick[a.type] || 0) || b.t - a.t; });
    S.news = S.news || [];
    S.news.push({ t: S.turn, era: we, items: items.slice(0, 14).map(function (e) { return { type: e.type, text: e.text, civ: e.civ, t: e.t }; }) });
    if (S.news.length > 40) S.news.shift();
    emit({ type: 'news', civ: -1, quiet: true, text: 'A new edition of the world news.' });
  }

  /* ---------- government ---------- */
  function canGov(cv, g) { var G = R.GOVS[g]; return !!G && g !== 'anarchy' && knows(cv, G.tech); }
  function revolution(cv, g) {
    if (!canGov(cv, g) || cv.gov === g) return false;
    if (hasWonder(cv.id, 'liberty')) {
      cv.gov = g; cv.govAt = S.turn; polTrim(cv); cv.polFree = 1;
      emit({ type: 'gov', civ: cv.id, text: 'Thanks to the Statue of Liberty, the ' + cv.name + ' adopted ' + R.GOVS[g].name + ' without anarchy.', quiet: !cv.human });
      return true;
    }
    cv.gov = 'anarchy'; cv.anarchy = fx(cv.id).fastRevolution ? 1 : R.REVOLUTION_TURNS; cv.nextGov = g; cv.govAt = S.turn; polTrim(cv);
    emit({ type: 'gov', civ: cv.id, text: 'Revolution! The ' + cv.name + ' fall into anarchy on the way to ' + R.GOVS[g].name + '.' , quiet: !cv.human });
    return true;
  }
  function wakeSentries(cid) {
    var woke = [];
    S.units.forEach(function (u) {
      if (u.civ !== cid || !(u.sentry || u.guard || u.heal)) return;
      if (S.units.some(function (v) { return atWar(cid, v.civ) && isMil(v) && dist(u.x, u.y, v.x, v.y) <= 2; })) { u.sentry = 0; u.guard = 0; u.heal = 0; u.fort = 0; woke.push(u); }
    });
    return woke;
  }

  /* ---------- city sites and danger, for the map overlays ---------- */
  function citySites(cid, settler) {
    var cv = civ(cid), ex = cv.explored, cand = [], seen = {};
    var centres = settler ? [[settler.x, settler.y, 10]] : citiesOf(cid).map(function (c) { return [c.x, c.y, 8]; }).concat(S.units.filter(function (u) { return u.civ === cid && U[u.type].kind === 'settler'; }).map(function (u) { return [u.x, u.y, 10]; }));
    centres.forEach(function (q) {
      for (var dy = -q[2]; dy <= q[2]; dy++) for (var dx = -q[2]; dx <= q[2]; dx++) {
        var x = q[0] + dx, y = q[1] + dy, k = x + ',' + y;
        if (!inb(x, y) || seen[k]) continue; seen[k] = 1;
        if (ex && !ex[idx(x, y)]) continue;
        var t = tile(x, y);
        if (T[t.t].water || t.t === 'mountains' || t.t === 'glacier' || t.nw || t.camp) continue;
        if (t.own >= 0 && tileOwner(x, y) !== cid) continue;
        var near = 99; for (var i = 0; i < S.cities.length; i++) near = Math.min(near, dist(S.cities[i].x, S.cities[i].y, x, y));
        if (near < 4) continue;
        var sc = siteScore(x, y, true); if (sc <= 0) continue;
        var dd = settler ? dist(x, y, settler.x, settler.y) : 0;
        cand.push({ x: x, y: y, s: sc, v: sc - dd * 0.8 });
      }
    });
    cand.sort(function (a, b) { return b.v - a.v; });
    var out = [];
    for (var j = 0; j < cand.length && out.length < 8; j++) { var c = cand[j]; if (out.every(function (o) { return dist(o.x, o.y, c.x, c.y) >= 3; })) out.push(c); }
    var top = out.length ? out[0].s : 1;
    out.forEach(function (o) {
      var why = [], food = 0, res = 0, coast = false, river = tile(o.x, o.y).river, lux = 0;
      RAD.forEach(function (d) { var X = o.x + d[0], Y = o.y + d[1]; if (!inb(X, Y)) return; var tt = tile(X, Y); if (tt.own >= 0) return; var yy = tileYield(X, Y); if (yy.f >= 3) food++; if (tt.sp) { res++; if (R.SPECIALS[tt.sp] && R.SPECIALS[tt.sp].kind === 'luxury') lux++; } });
      DIR8.forEach(function (d) { var X = o.x + d[0], Y = o.y + d[1]; if (inb(X, Y) && isWater(X, Y)) coast = true; });
      if (river) why.push('on a river (fresh water, defence)');
      if (coast) why.push('coastal (harbour, ships)');
      if (tile(o.x, o.y).t === 'hills') why.push('on hills (+50% defence)');
      if (food >= 4) why.push(food + ' rich food tiles'); else if (food <= 1) why.push('little food');
      if (res) why.push(res + ' resource' + (res > 1 ? 's' : '') + (lux ? ' (' + lux + ' luxury)' : ''));
      if (settler) why.push(dist(o.x, o.y, settler.x, settler.y) + ' tiles away');
      o.rank = Math.max(1, Math.round(o.s / top * 10)); o.why = why;
    });
    return out;
  }
  function unitsAtRisk(cid, vis) {
    var risk = {}, threats = [];
    S.units.forEach(function (v) {
      if (!atWar(cid, v.civ) || !isMil(v) || v.on || isAir(v) || (vis && !vis[idx(v.x, v.y)])) return;
      var reach = Math.ceil(fullMv(v) / 3) + 1, hit = false;
      S.units.forEach(function (u) {
        if (u.civ !== cid || u.on || dist(u.x, u.y, v.x, v.y) > reach) return;
        if (isShip(v) !== isShip(u) && !(isShip(v) && !isWater(u.x, u.y))) return;
        if (!isShip(v) && isWater(u.x, u.y)) return;
        var k = idx(u.x, u.y), p = U[v.type].a ? odds(v, u.x, u.y) : 0;
        if (p > 0.15) { hit = true; if (!risk[k] || risk[k].p < p) risk[k] = { x: u.x, y: u.y, p: p }; }
      });
      if (hit) threats.push({ x: v.x, y: v.y, reach: reach });
    });
    return { units: Object.keys(risk).map(function (k) { return risk[k]; }), threats: threats };
  }

  /* ---------- open borders ---------- */
  var OB_FREE = { diplomat: 1, caravan: 1, missionary: 1, great: 1, archaeologist: 1, explorer: 1 };
  function obKey(a, b) { return a < b ? a + ',' + b : b + ',' + a; }
  function hasOB(a, b) { var t = (S.ob || {})[obKey(a, b)]; return t != null && t >= S.turn; }
  function obLeft(a, b) { var t = (S.ob || {})[obKey(a, b)]; return t != null && t >= S.turn ? t - S.turn : 0; }
  /* may civ a's units walk into civ b's land? */
  function bordersOpen(a, b) {
    if (a === b || b < 0 || !opt('borders')) return true;
    var A = S.civs[a], B = S.civs[b]; if (!A || !B) return true;
    if (A.barb || B.barb || A.cs || B.cs || !isNation(A) || !isNation(B)) return true;
    if (atWar(a, b) || allied(a, b)) return true;
    if (A.master === b || B.master === a || (A.master != null && A.master === B.master)) return true;
    return hasOB(a, b);
  }
  /* the civ whose closed land this tile is, for this unit, or -1 */
  function closedTo(u, x, y) {
    if (!opt('borders') || isAir(u) || isShip(u) || OB_FREE[U[u.type].kind] || isWater(x, y)) return -1;
    var o = tileOwner(x, y);
    return o < 0 || bordersOpen(u.civ, o) ? -1 : o;
  }
  function signOB(a, b, turns) {
    S.ob = S.ob || {}; S.ob[obKey(a, b)] = S.turn + (turns || R.OB.turns);
    emit({ type: 'diplo', civ: a, other: b, text: civ(a).name + ' and ' + civ(b).name + ' agree to open their borders for ' + (turns || R.OB.turns) + ' turns.', quiet: !civ(a).human && !civ(b).human });
  }
  function endOB(a, b) { if (S.ob) delete S.ob[obKey(a, b)]; }
  /* units standing in land that is closed to them are walked home */
  function expel(u) {
    var seen = {}, q = [[u.x, u.y]], k = 0; seen[u.x + ',' + u.y] = 1;
    while (k < q.length && k < 900) {
      var p = q[k++];
      for (var d = 0; d < 8; d++) {
        var X = p[0] + DIR8[d][0], Y = p[1] + DIR8[d][1], key = X + ',' + Y;
        if (!inb(X, Y) || seen[key] || isWater(X, Y)) continue;
        seen[key] = 1;
        var c = cityAt(X, Y);
        if (closedTo(u, X, Y) < 0 && !(c && c.civ !== u.civ) && !unitsAt(X, Y).some(function (v) { return v.civ !== u.civ; }) && !isPole(X, Y)) { var cq = canon(X, Y); u.x = cq[0]; u.y = cq[1]; UV++; u.path = null; u.fort = 0; return true; }
        q.push([X, Y]);
      }
    }
    var cap = citiesOf(u.civ).filter(function (c) { return c.b.palace; })[0] || citiesOf(u.civ)[0];
    if (cap) { u.x = cap.x; u.y = cap.y; UV++; u.path = null; u.fort = 0; return true; }
    removeUnit(u); return false;
  }
  function obTick() {
    if (!S.ob) S.ob = {};
    Object.keys(S.ob).forEach(function (k) {
      if (S.ob[k] >= S.turn) return;
      var ab = k.split(',').map(Number); delete S.ob[k];
      ab.forEach(function (x, i) { if (civ(x).human) emit({ type: 'info', civ: x, text: 'Open borders with the ' + civ(ab[1 - i]).name + ' have ended. Your units in their land will be sent home.' }); });
    });
    if (!opt('borders')) return;
    var sent = {};
    S.units.slice().forEach(function (u) {
      if (u.on || !unitById(u.id)) return;
      var o = closedTo(u, u.x, u.y); if (o < 0) return;
      if (expel(u) && civ(u.civ).human) sent[o] = (sent[o] || 0) + 1;
    });
    Object.keys(sent).forEach(function (o) { var h = S.civs.filter(function (c) { return c.human; })[0]; if (h) emit({ type: 'info', civ: h.id, text: sent[o] + ' of your units left the land of the ' + civ(+o).name + ', whose borders are closed to you.' }); });
  }

  /* ---------- unit classes and ranged attacks ---------- */
  function unitClass(type) {
    var ut = U[type]; if (!ut) return 'civilian';
    if (!ut.a) return 'civilian';
    if (ut.kind === 'air') return 'air';
    if (ut.kind === 'ship') return R.RANGED.units[type] ? 'naval ranged' : 'naval';
    if (ut.kind === 'siege') return 'siege';
    if (R.RANGED.units[type]) return 'ranged';
    if (ut.kind === 'tank') return 'armour';
    if (ut.kind === 'horse') return 'mounted';
    return 'melee';
  }
  function rangeOf(u) { var r = R.RANGED.units[u.type] || 0; if (r === 1 && U[u.type].kind === 'siege' && fx(u.civ).siegeRange) r = 2; return r; }   // Ballistics
  function canRanged(u, x, y) {
    var r = rangeOf(u); if (!r || u.mv <= 0 || !inb(x, y)) return false;
    var d = dist(u.x, u.y, x, y); if (d < 1 || d > r) return false;
    if (u.on && isWater(u.x, u.y)) return false;
    var df = defenderOf(x, y, u); if (!df || !atWar(u.civ, df.civ)) return false;
    if (isShip(u) && !isShip(df) && !isWater(x, y) && !DIR8.some(function (q) { return inb(x + q[0], y + q[1]) && isWater(x + q[0], y + q[1]); })) return false;
    if (!isShip(u) && isShip(df) && d > 1) return false;
    return true;
  }
  function rangedOdds(u, x, y) {
    var d = defenderOf(x, y, u); if (!d) return null;
    var A = atkStrength(u, d, x, y) * R.RANGED.mul, D = defStrength(d, u), p = A / (A + D), n = R.RANGED.rounds;
    var kill = 0, binom = function (k) { var c = 1; for (var i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c * Math.pow(p, k) * Math.pow(1 - p, n - k); };
    for (var k = d.hp; k <= n; k++) kill += binom(k);
    return { A: A, D: D, p: p, dmg: Math.min(d.hp, p * n), kill: kill, d: d };
  }
  function rangedAttack(u, x, y) {
    if (!canRanged(u, x, y)) return { err: 'Nothing in range to shoot at.' };
    var o = rangedOdds(u, x, y), d = o.d, dh0 = d.hp, hits = 0;
    if (U[d.type].mother && S.aliens) S.aliens.hit = u.civ;
    if (U[d.type].still && S.twist) S.twist.hit = u.civ;
    for (var i = 0; i < R.RANGED.rounds && d.hp - hits > 0; i++) if (Math.random() < o.p) hits++;
    d.hp -= hits;
    u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.job = null; u.sentry = 0;
    var res = { combat: true, ranged: true, x: x, y: y, from: [u.x, u.y], aType: u.type, dType: d.type, aCiv: u.civ, dCiv: d.civ, aId: u.id, dId: d.id, aLoss: 0, dLoss: hits };
    var an = civ(u.civ).name, dn = civ(d.civ).name;
    if (d.hp <= 0) {
      removeUnit(d); res.win = true; res.killed = true;
      if (isBarb(d.civ) && !isBarb(u.civ)) { civ(u.civ).gold += 10; res.ransom = 10; }
      if (gainXp(u, R.XP.win, d.civ)) res.promoted = true;
      csKill(u.civ, d.civ, x, y);
    } else { res.win = true; if (gainXp(u, 1, d.civ)) res.promoted = true; }
    res.hpLeft = Math.max(0, d.hp);
    emit({ type: 'combat', civ: u.civ, other: d.civ, win: true, ranged: true, x: x, y: y, fx: u.x, fy: u.y, aLoss: 0, dLoss: hits, aId: u.id,
      text: an + ' ' + U[u.type].name + (res.killed ? ' destroyed ' : ' bombarded ') + dn + ' ' + U[d.type].name + (res.killed ? ' from afar.' : ' (' + hits + ' damage).') });
    checkElim(d.civ);
    return res;
  }
  /* the numbers behind a fight, for the tooltip */
  function combatPreview(u, x, y) {
    var d = defenderOf(x, y, u); if (!d) return null;
    var out = { att: U[u.type].name, def: U[d.type].name, defCiv: d.civ, aHp: u.hp, dHp: d.hp, mods: [] };
    if (rangeOf(u) && canRanged(u, x, y)) {
      var ro = rangedOdds(u, x, y);
      out.ranged = true; out.A = ro.A; out.D = ro.D; out.dmg = ro.dmg; out.kill = ro.kill; out.taken = 0;
    } else {
      out.A = atkStrength(u, d, x, y); out.D = defStrength(d, u);
      var p = out.A / (out.A + out.D);
      out.win = winProb(out.A, out.D, u.hp, d.hp);
      out.dmg = Math.min(d.hp, p / Math.max(0.01, 1 - p) * u.hp); out.taken = Math.min(u.hp, (1 - p) / Math.max(0.01, p) * d.hp);
    }
    var t = tile(d.x, d.y), c = cityAt(d.x, d.y), m = out.mods;
    if (u.vet) m.push(['Veteran attacker', '+50%', 1]);
    if (u.pr && u.pr.length) m.push(['Attacker promotions', u.pr.length + '', 1]);
    if (!isShip(d) && T[t.t].def !== 1) m.push([T[t.t].name + ' terrain', (T[t.t].def > 1 ? '+' : '') + Math.round((T[t.t].def - 1) * 100) + '%', -1]);
    if (!isShip(d) && t.river) m.push(['River', '+25%', -1]);
    if (c) { var wm = wallMul(c); if (wm > 1 && !U[u.type].ignoreWalls) m.push(['City walls', '+' + Math.round((wm - 1) * 100) + '%', -1]); }
    else if (t.fortress && !isShip(d)) m.push(['Fortress', '+100%', -1]);
    if (d.fort || c) m.push([c ? 'Defending a city' : 'Fortified', '+50%', -1]);
    if (d.vet) m.push(['Veteran defender', '+50%', -1]);
    if (U[d.type].anti && U[u.type].mounted) m.push(['Anti-mounted defender', '+100%', -1]);
    if (u.hp < 10) m.push(['Attacker wounded', u.hp + '/10', -1]);
    if (d.hp < 10) m.push(['Defender wounded', d.hp + '/10', 1]);
    if (out.ranged) m.push(['Ranged: no retaliation', '', 1]);
    return out;
  }

  /* ---------- auto-explore ---------- */
  function exploreTarget(u) {
    var cv = civ(u.civ), ex = cv.explored; if (!ex) return null;
    var ap = cv.autoPrefs || {}, homes = ap.exploreNear ? citiesOf(u.civ) : null, danger = ap.exploreSafe ? S.units.filter(function (v) { return v.civ !== u.civ && isMil(v) && (atWar(u.civ, v.civ) || civ(v.civ).barb); }) : null;
    var sea = isShip(u), W = S.w, start = idx(u.x, u.y), seen = new Uint8Array(S.w * S.h), q = [start], k = 0, best = null, bv = -1e9;
    seen[start] = 1;
    while (k < q.length && k < 2500) {
      var cur = q[k++], cx = xOf(cur), cy = yOf(cur), dd = dist(cx, cy, u.x, u.y);
      if (cur !== start) {
        var unk = 0;
        for (var ry = -1; ry <= 1; ry++) for (var rx = -1; rx <= 1; rx++) { var X = cx + rx, Y = cy + ry; if (inb(X, Y) && !ex[idx(X, Y)]) unk++; }
        var t = S.tiles[cur], v = unk * 2 - dd * 1.2 + (t.hut && !sea && ap.exploreHuts !== false ? 12 : 0) + (!sea && (t.t === 'hills' || t.t === 'mountains') && unk ? 2 : 0);
        if (homes && homes.length && !homes.some(function (c) { return dist(c.x, c.y, cx, cy) <= ap.exploreNear; })) v -= 1e6;
        if (danger && (t.camp || danger.some(function (e) { return dist(e.x, e.y, cx, cy) <= 2; }))) v -= 30;
        if ((unk || (t.hut && !sea)) && v > bv && v > -1e5) { bv = v; best = [cx, cy]; }
      }
      for (var d = 0; d < 8; d++) {
        var nx = cx + DIR8[d][0], ny = cy + DIR8[d][1]; if (!inb(nx, ny)) continue;
        var n = idx(nx, ny); if (seen[n]) continue; seen[n] = 1; nx = xOf(n); ny = yOf(n); if (isPole(nx, ny)) continue;
        if (!ex[n]) continue;                               // only walk through what we have seen
        var wn = isWater(nx, ny);
        if (sea ? !wn || (U[u.type].coast && S.tiles[n].deep) : wn) continue;
        if (unitsAt(nx, ny).some(function (v) { return v.civ !== u.civ; }) || (cityAt(nx, ny) && cityAt(nx, ny).civ !== u.civ) || S.tiles[n].camp) continue;
        if (closedTo(u, nx, ny) >= 0) continue;
        q.push(n);
      }
    }
    return best;
  }
  function exploreStep(u) {
    for (var tries = 0; tries < 4 && u.mv > 0 && unitById(u.id); tries++) {
      var tg = exploreTarget(u);
      if (!tg) { u.explore = 0; if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, text: U[u.type].name + ' has nothing left to explore nearby.', x: u.x, y: u.y }); return false; }
      u.path = findPath(u, tg[0], tg[1], 3000);
      if (!u.path || !u.path.length) { u.path = null; u.explore = 0; return false; }
      var mv0 = u.mv, r = followPath(u);
      visibility(u.civ);
      if (!unitById(u.id) || (r && (r.err || r.hut))) break;
      if (u.mv === mv0) break;
    }
    if (u.path) u.path = null;
    return true;
  }

  /* ---------- start distance ---------- */
  function spreadStarts(starts, top, cands, mode, minGap) {
    var n = starts.length;
    if (minGap) top = cands;     // a set distance between nations: any decent site will do
    if (!mode || mode === 'normal' || n < 2) return starts;
    function rivals(h, pool, ok) {
      for (var gap = Math.max(14, minGap || 0); gap >= 3; gap--) {
        var out = [h];
        for (var k = 0; k < pool.length && out.length < n; k++) { var c = pool[k]; if (c === h || !ok(c)) continue; if (out.every(function (s) { return dist(s.x, s.y, c.x, c.y) >= gap; })) out.push(c); }
        if (out.length === n) return out;
      }
      return null;
    }
    if (mode === 'close') {
      var h = starts[0], bd = 1e9;
      starts.forEach(function (s) { var tot = 0; starts.forEach(function (q) { tot += dist(s.x, s.y, q.x, q.y); }); if (tot < bd) { bd = tot; h = s; } });
      var hc = tile(h.x, h.y).c, near = cands.filter(function (c) { return tile(c.x, c.y).c === hc; }).sort(function (a, b) { return dist(a.x, a.y, h.x, h.y) - dist(b.x, b.y, h.x, h.y); });
      for (var gap = minGap || 7; gap >= Math.min(5, minGap || 5); gap--) {
        var out = [h];
        for (var k = 0; k < near.length && out.length < n; k++) { var c = near[k]; if (out.every(function (s) { return dist(s.x, s.y, c.x, c.y) >= gap; })) out.push(c); }
        if (out.length === n) return out;
      }
      return starts;
    }
    var pool = (mode === 'isolated' ? cands : top), sample = [], step = Math.max(1, Math.floor(pool.length / 24));
    for (var i = 0; i < pool.length; i += step) sample.push(pool[i]);
    var best = null, bestGap = -1, iso = false;
    sample.forEach(function (h) {
      var hc = tile(h.x, h.y).c;
      if (mode === 'isolated') {
        var r0 = rivals(h, top, function (c) { return tile(c.x, c.y).c !== hc; });
        if (r0) { var g0 = 1000 + Math.min.apply(null, r0.slice(1).map(function (c) { return dist(c.x, c.y, h.x, h.y); })); if (g0 > bestGap) { bestGap = g0; best = r0; iso = true; } return; }
        if (iso) return;
      }
      for (var fg = Math.floor(Math.max(S.w, S.h) * 0.6); fg >= 6 && fg > bestGap; fg -= 3) {
        var r = rivals(h, top, function (c) { return dist(c.x, c.y, h.x, h.y) >= fg; });
        if (r) { bestGap = fg; best = r; break; }
      }
    });
    return best || starts;
  }

  /* ---------- research ---------- */
  /* the cost of the next technology. Costs follow a curve tuned for a tree of R.TECH_COST.ref technologies; a tree
     with more of them spreads that same total research over more steps, so new branches (or a mod's) do not make
     the whole game longer. */
  function techCost(cv) {
    var k = R.TECH_COST || { base: 16, per: 10, sq: 1.95 }, sc = (k.ref || R.TECHS.length) / R.TECHS.length, n = Object.keys(cv.techs).length * sc;
    return Math.round((k.base + k.per * n + k.sq * n * n) * sc * maxTurns() / R.MAX_TURNS * (R.BOOST ? R.BOOST.costMul || 1 : 1));
  }
  function canResearch(cv, id) { var t = TECH[id]; return !cv.techs[id] && t.req.every(function (r) { return cv.techs[r]; }); }
  function researchOptions(cv) { return R.TECHS.filter(function (t) { return canResearch(cv, t.id); }).map(function (t) { return t.id; }); }
  function setResearch(cv, id) { if (canResearch(cv, id)) cv.research = id; }
  /* every technology still needed for `goal`, in an order that can be researched (prerequisites first) */
  function techPath(cv, goal) {
    var out = [], seen = {};
    (function need(id) { if (seen[id] || cv.techs[id]) return; seen[id] = 1; TECH[id].req.forEach(need); out.push(id); })(goal);
    return out;
  }
  /* set a research goal: research heads toward it, one step at a time */
  function setGoal(cv, goal) {
    if (!goal || cv.techs[goal]) { cv.goal = null; return; }
    cv.goal = goal;
    var p = techPath(cv, goal);
    if (!cv.research || p.indexOf(cv.research) < 0) { var nx = p.filter(function (t) { return canResearch(cv, t); })[0]; if (nx) cv.research = nx; }
  }
  function unlocks(id, cid) {
    var out = [], nm = cid != null && S.civs[cid] ? S.civs[cid].name : null;
    for (var k in U) if (U[k].tech === id && (U[k].civ ? uniqName(nm, k) : cid == null || ownU(cid, k) === k)) out.push(U[k].name);
    for (k in B) if (B[k].tech === id && (B[k].civ ? uniqName(nm, k) : cid == null || ownB(cid, k) === k)) out.push(B[k].name);
    for (k in R.IMPROVE) if (R.IMPROVE[k].tech === id) out.push(R.IMPROVE[k].name);
    for (k in R.GOVS) if (R.GOVS[k].tech === id) out.push(R.GOVS[k].name);
    return out;
  }

  /* everything a technology gives, grouped, as nation cid would get it (its own unique units and buildings) */
  function techInfo(id, cid) {
    var nm = cid != null && S.civs[cid] ? S.civs[cid].name : null, o = { units: [], buildings: [], wonders: [], districts: [], govs: [], policies: [], improve: [], reveals: [], obsoletes: [], leadsTo: [] };
    o.desc = (R.TECH_DESC || {})[id] || '';
    o.bonus = R.TECH_BONUS && R.TECH_BONUS[id] ? R.TECH_BONUS[id].desc : '';
    o.notes = R.TECH_NOTES && R.TECH_NOTES[id] || '';
    for (var k in U) {
      var u = U[k]; if (u.tech !== id || (u.civ ? !uniqName(nm, k) : cid != null && ownU(cid, k) !== k)) continue;
      o.units.push({ id: k, name: u.name, a: u.a, d: u.d, m: u.m, kind: u.kind, res: u.res, uniq: !!u.civ });
      for (var j in U) if (U[j].up === k || (u.replaces && U[j].up === u.replaces)) if (!U[j].civ || uniqName(nm, j)) o.obsoletes.push(U[j].name);
    }
    for (k in B) {
      var b = B[k]; if (b.tech !== id || (b.civ ? !uniqName(nm, k) : cid != null && ownB(cid, k) !== k)) continue;
      var row = { id: k, name: b.name, desc: b.desc || '', res: b.res, uniq: !!b.civ };
      (b.wonder ? o.wonders : b.district ? o.districts : o.buildings).push(row);
    }
    for (k in R.GOVS) if (R.GOVS[k].tech === id) o.govs.push({ name: R.GOVS[k].name, desc: R.GOVS[k].desc });
    for (k in R.POLICIES) if (R.POLICIES[k].tech === id) o.policies.push({ name: R.POLICIES[k].name, slot: R.POLICIES[k].slot, desc: R.POLICIES[k].desc });
    for (k in R.IMPROVE) if (R.IMPROVE[k].tech === id) o.improve.push({ name: R.IMPROVE[k].name, desc: R.IMPROVE[k].desc || '' });
    for (k in R.SPECIALS) if (R.SPECIALS[k].reveal === id) o.reveals.push(R.SPECIALS[k].name);
    R.TECHS.forEach(function (t) { if (t.req.indexOf(id) >= 0) o.leadsTo.push(t.name); });
    return o;
  }
  /* ---------- turn processing ---------- */
  function civEndTurn(cv) {
    var sci = 0, gold = 0, cs = citiesOf(cv.id), csb = csBonus(cv.id);
    cs.forEach(function (c) {
      if (!cv.human || c.autoOrder) fixOrder(c); else assign(c);
      var y = cityYield(c), hp = happiness(c, y);
      if (hp.disorder) {
        c.riot = (c.riot || 0) + 1;
        if (c.riot === 1) emit({ type: 'unrest', civ: cv.id, text: 'Civil disorder in ' + c.name + '! Production and trade have stopped.', x: c.x, y: c.y, city: c.id });
        if (y.surplus < 0) c.food += y.surplus;
        if (c.food < 0) c.food = 0;
        gold -= y.upkeep; c.bought = 0;
        return;
      }
      if (c.riot) { emit({ type: 'order', civ: cv.id, text: 'Order has been restored in ' + c.name + '.', x: c.x, y: c.y, city: c.id, quiet: !cv.human }); c.riot = 0; }
      var rat = fx(cv.id).ration && S.civs.some(function (o) { return o.alive && isNation(o) && o.id !== cv.id && atWar(cv.id, o.id); });
      if (rat) { if (c.food + y.surplus < growCost(c.size, c.civ)) c.food = Math.max(0, c.food + y.surplus); }   // Rationing: no famine, no growth
      else c.food += y.surplus;
      if (rat) {} else if (c.food >= growCost(c.size, c.civ)) {
        if (c.size < sizeCap(c)) {
          c.size++; c.food = bSum(c, 'granary') ? Math.floor(growCost(c.size - 1, c.civ) / 2) : 0; assign(c);
        } else {
          c.food = growCost(c.size, c.civ);
          if (c.capWarned !== c.size && cv.human) { c.capWarned = c.size; emit({ type: 'info', civ: cv.id, text: c.name + ' needs ' + (c.size >= 16 ? 'a Sewer System' : 'an Aqueduct') + ' to grow past size ' + c.size + '.', x: c.x, y: c.y, city: c.id }); }
        }
      } else if (c.food < 0) {
        if (c.size > 1) { c.size--; emit({ type: 'famine', civ: cv.id, text: 'Famine in ' + c.name + '! The city shrank.', x: c.x, y: c.y, city: c.id }); assign(c); }
        c.food = 0;
      }
      cityProduce(c, y);
      c.bought = 0;
      sci += y.sci; gold += y.gold - y.upkeep;
      pollute(c, y);
      var cu = cultureYield(c) + (c.b.palace ? csb.cult : 0), lv0 = cultureLevel(c);
      c.cul = (c.cul || 0) + cu; cv.culture = (cv.culture || 0) + cu;
      if (!cv.cs) cv.gpp = (cv.gpp || 0) + (cu / 2 + Object.keys(c.b).filter(function (k) { return B[k] && B[k].wonder; }).length + (c.ent || 0) * 0.5) * (1 + (fx(cv.id).gpMul || 0) + gvrF(c, 'gpPct'));
      var lv1 = cultureLevel(c);
      c.bp = (c.bp || 0) + cu;
      var bNeed = R.CULTURE.tileBase + R.CULTURE.tileGrow * (c.bt || 0);
      if (c.bp >= bNeed) { if (expandBorders(c, 1)) { c.bp -= bNeed; c.bt = (c.bt || 0) + 1; } else c.bp = bNeed; }
      if (lv1 > lv0) { expandBorders(c, R.CULTURE.levelTiles); if (lv1 >= 2) moment(c.civ, 'culture', AG.MOMENTS.culture, c.name + ' became ' + R.CULTURE.names[lv1]); if (cv.human) emit({ type: 'info', civ: cv.id, text: c.name + ' is now ' + R.CULTURE.names[lv1] + ': its borders grow.', x: c.x, y: c.y, city: c.id }); }
    });
    if ((cv.gpp || 0) >= gpNeed(cv)) bornGreat(cv);
    if (cv.golden > 0 && --cv.golden === 0) emit({ type: 'golden', civ: cv.id, text: 'The celebrations of the ' + cv.name + ' are over.', quiet: !cv.human });
    // per-turn wonder effects
    if (hasWonder(cv.id, 'greatlib')) {
      var cnt = {};
      S.civs.forEach(function (o) { if (o === cv || !o.alive || !isNation(o) || !cv.met[o.id]) return; for (var k in o.techs) if (!cv.techs[k] && TECH[k]) cnt[k] = (cnt[k] || 0) + 1; });
      var got = Object.keys(cnt).filter(function (k) { return cnt[k] >= 2; })[0];
      if (got) { cv.techs[got] = S.turn; fxChanged(); if (cv.research === got) cv.research = null; emit({ type: 'tech', civ: cv.id, tech: got, text: 'The Great Library taught the ' + cv.name + ' ' + TECH[got].name + '.', quiet: !cv.human }); }
    }
    if (hasWonder(cv.id, 'leonardo')) {
      var us0 = S.units.filter(function (u) { return u.civ === cv.id; });
      for (var li = 0; li < us0.length; li++) { var to = upgradeOf(us0[li]); if (to && !(isShip(us0[li]) && (U[to].cap || 0) < cargoOf(us0[li]).length)) { var fromN = U[us0[li].type].name; us0[li].type = to; us0[li].vet = 0; if (U[to].fuel) us0[li].fl = U[to].fuel; emit({ type: 'info', civ: cv.id, text: "Leonardo's Workshop upgraded " + fromN + ' to ' + U[to].name + '.', x: us0[li].x, y: us0[li].y, quiet: !cv.human }); break; } }
    }
    gold += csb.gold;      // mercantile city-states
    if (!cv.cs) gold += marketIncome(cv.id);      // surplus luxuries sold on the world market
    if (!cv.cs) {
      var fa = 0; cs.forEach(function (c) { fa += faithYield(c); });
      var myr = cv.rel != null ? S.rels[cv.rel] : null;
      if (myr && myr.founder === cv.id) {
        if (myr.fb === 'tithe') gold += myr.n || 0;
        if (myr.fb === 'pilgrimage') fa += 2 * (myr.nf || 0);
        if (myr.fb === 'holyland') fa += myr.n || 0;
        if (myr.fb === 'interfaith') sci += 2 * (myr.nf || 0);
        if (myr.fb === 'scripture') sci += myr.n || 0;
        if (myr.fb === 'worldchurch' && myr.n) { var cap1 = cs.filter(function (k) { return k.b.palace; })[0] || cs[0]; if (cap1) { cap1.cul = (cap1.cul || 0) + myr.n; cv.culture = (cv.culture || 0) + myr.n; } }
      }
      cv.faith = (cv.faith || 0) + fa; cv.lastFaith = fa;
      faithMilestones(cv);
    }
    var mil = S.units.filter(function (u) { return u.civ === cv.id; }).length;
    var free = cs.length * (govOf(cv).free + (fx(cv.id).unitFree || 0)) + 2;
    var unitCost = Math.max(0, mil - free);
    gold -= unitCost;
    cv.gold += gold; cv.lastNet = gold; cv.lastSci = sci;
    cv.beakers += sci;
    if (!cv.research) cv.research = cv.human ? null : AI.chooseTech(cv);
    if (cv.research && cv.beakers >= techNeed(cv)) {
      cv.beakers -= techNeed(cv);
      var t = cv.research, era0 = eraOf(cv); cv.techs[t] = S.turn; cv.research = null; fxChanged(); reignAdd(cv.id, 't');
      if (eraOf(cv) > era0) { cv.eraAt = cv.eraAt || {}; cv.eraAt[eraOf(cv)] = S.turn; }
      if (eraOf(cv) > era0 && cv.human) emit({ type: 'era', civ: cv.id, quiet: true, text: 'The ' + cv.name + ' entered the ' + R.ERAS[eraOf(cv)] + ' era with ' + TECH[t].name + '.' });
      emit({ type: 'tech', civ: cv.id, tech: t, text: (cv.human ? 'Your scholars' : 'The ' + cv.name) + ' discovered ' + TECH[t].name + '.', quiet: !cv.human });
      if (!cv.human) cv.research = AI.chooseTech(cv);
      else if (cv.goal) { if (cv.techs[cv.goal]) { emit({ type: 'info', civ: cv.id, text: 'Research goal reached: ' + TECH[cv.goal].name + '.' }); cv.goal = null; } else setGoal(cv, cv.goal); }
    }
    if (cv.imp) for (var ri in cv.imp) if (cv.imp[ri].until <= S.turn) { delete cv.imp[ri]; resChanged(); if (cv.human) emit({ type: 'info', civ: cv.id, text: 'Your ' + R.SPECIALS[ri].name + ' deal has ended.' }); }
    if (cv.ship && cv.ship.launched && !cv.ship.lost && !citiesOf(cv.id).some(function (k) { return k.b.palace; })) cv.ship.lost = 1;
    if (cv.gov === 'anarchy' && --cv.anarchy <= 0) {
      cv.gov = cv.nextGov || 'despotism'; polTrim(cv); cv.polFree = 1;
      emit({ type: 'gov', civ: cv.id, text: 'The ' + cv.name + ' have established ' + R.GOVS[cv.gov].name + '.', quiet: !cv.human });
    }
    if (cv.gold < 0) {
      // sell the costliest building, else disband a unit
      var sold = false;
      for (var i = 0; i < cs.length && !sold; i++) for (var b in cs[i].b) if (B[b] && B[b].up >= 2 && !B[b].wonder) {
        delete cs[i].b[b]; cv.gold += Math.floor(B[b].cost / 2); sold = true;
        emit({ type: 'info', civ: cv.id, text: 'Out of gold: ' + B[b].name + ' in ' + cs[i].name + ' was sold.', x: cs[i].x, y: cs[i].y });
        break;
      }
      if (!sold) {
        var us = S.units.filter(function (u) { return u.civ === cv.id && isMil(u) && !cityAt(u.x, u.y); });
        if (!us.length) us = S.units.filter(function (u) { return u.civ === cv.id && isMil(u); });
        if (us.length) { var dead = us[us.length - 1]; removeUnit(dead); emit({ type: 'info', civ: cv.id, text: 'Out of gold: a unit of ' + U[dead.type].name + ' was disbanded.', x: dead.x, y: dead.y }); }
      }
      cv.gold = Math.max(0, cv.gold);
    }
  }

  /* ---------- culture, borders, Great People, celebrations ---------- */
  function cultureYield(c) {
    var F = fx(c.civ), v = bSum(c, 'cult') + (c.b.palace ? R.CULTURE.palace : 0) + (F.cityCul || 0) + nwCulture(c) + (relB(c, 'choral') ? 2 : 0) + (relB(c, 'scriptoria') ? 1 : 0) + parkCulture(c) + memorialCulture(c) + (F.jungleCul ? jungleCulture(c) : 0);
    v += gvrF(c, 'cul') + (c.d ? districtYield(c).cul : 0);
    if (S.works && S.works.length) { worksIn(c).forEach(function (w) { v += WK[w.k].cul; }); v += themesIn(c).length * R.THEME.cul; }
    if (F.heritage) { v += nwCulture(c); for (var wk in c.b) if (B[wk] && B[wk].wonder) v += B[wk].cult || 0; }
    if (c.twin != null && cityById(c.twin)) v += TWN.cul;
    v += mshipCul(c);
    if (c.obeliskT != null && hasB(c, 'obelisk')) v += Math.min(6, 1 + Math.floor((S.turn - c.obeliskT) / 20));    // an obelisk grows in standing as it ages
    if (civ(c.civ).golden > 0) v = Math.round(v * 1.5);
    if (c.puppet) v = Math.round(v * (1 - OC.puppetCut));
    if (F.cultureMul) v = Math.max(0, Math.round(v * (1 + F.cultureMul)));
    return v;
  }
  function cultureLevel(c) { var L = R.CULTURE.levels, n = 0; for (var i = 0; i < L.length; i++) if ((c.cul || 0) >= L[i]) n = i; return n; }
  function borderR(c) { return R.CULTURE.radius[cultureLevel(c)]; }
  function civCulture(cid) { return civ(cid).culture || 0; }
  /* push the city's borders out to its culture radius: free tiles, and foreign tiles that sit outside their own
     city's working radius and under weaker culture */
  function expandBorders(c, n) {
    var r = borderR(c), lv = cultureLevel(c), list = [];
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
      var d = Math.max(Math.abs(dx), Math.abs(dy)); if (d > r) continue;
      var t = tile(X, Y);
      if (t.own === c.id) continue;
      if (!DIR8.some(function (q) { var a = X + q[0], b = Y + q[1]; return inb(a, b) && tile(a, b).own === c.id; })) continue;   // borders grow outward, tile by tile
      if (t.own < 0) { if (T[t.t].water && d > 2) continue; }
      else {
        var o = cmap[t.own]; if (!o || o.civ === c.civ) continue;
        var od = dist(o.x, o.y, X, Y); if (od <= 2) continue;
        if (!(lv * 2 - d > cultureLevel(o) * 2 - od + 1)) continue;
      }
      var v = -d * 3 + (t.res ? 4 : 0) + (t.nw ? 6 : 0) + (T[t.t].water ? -1 : 1) + (t.river ? 1 : 0) + (t.own >= 0 ? -1 : 0);
      list.push({ t: t, v: v });
    }
    list.sort(function (a, b) { return b.v - a.v; });
    var got = list.slice(0, n || 99);
    got.forEach(function (q) { q.t.own = c.id; });
    if (got.length) resChanged();
    return got.length > 0;
  }
  function gpNeed(cv) { return Math.round(R.GREAT.base * Math.pow(R.GREAT.growth, cv.gpn || 0)); }
  var GP_TYPES = { science: 'gscientist', culture: 'gartist', gold: 'gmerchant', production: 'gengineer', war: 'ggeneral' };
  function bornGreat(cv) {
    var cs = citiesOf(cv.id); if (!cs.length) return;
    var c = cs.slice().sort(function (a, b) { return cultureYield(b) - cultureYield(a) || b.size - a.size; })[0];
    var w = { science: 1 + bSum(c, 'sm') * 2, culture: 1 + cultureYield(c) / 4, gold: 1 + bSum(c, 'gm') * 2, production: 1 + bSum(c, 'pm') * 2 + (B[c.build] && B[c.build].wonder ? 1.5 : 0),
              war: 0 };      // Great Generals are born from battle (gainXp), not from the great-person pool
    var tot = 0, k; for (k in w) tot += w[k];
    var pick = Math.random() * tot, type = 'science';
    for (k in w) { pick -= w[k]; if (pick <= 0) { type = k; break; } }
    var gpt = GP_TYPES[type];
    if (type === 'culture') { var r0 = Math.random(); gpt = r0 < 0.34 ? 'gwriter' : r0 < 0.67 ? 'gartist' : 'gmusician'; }
    var u = addUnit(cv.id, gpt, c.x, c.y); u.home = c.id; var gnm = gpName(cv, gpt); if (gnm) u.nick = gnm;
    cv.gpn = (cv.gpn || 0) + 1; cv.gpp = 0;
    emit({ type: 'great', civ: cv.id, unit: u.id, text: (gnm ? gnm + ', a ' : 'A ') + U[u.type].name + (gnm ? ', has been born in ' : ' has been born in ') + c.name + '!', x: c.x, y: c.y, city: c.id, quiet: !cv.human });
  }
  function startGolden(cv, turns) {
    var was = cv.golden > 0;
    cv.golden = (cv.golden || 0) + (turns || R.GOLDEN_TURNS);
    emit({ type: 'golden', civ: cv.id, text: was ? 'The celebrations of the ' + cv.name + ' go on (' + cv.golden + ' turns).' : 'A celebration begins for the ' + cv.name + '! +1 shield and +1 trade on every productive tile for ' + cv.golden + ' turns.', quiet: !cv.human });
  }
  function greatActs(u) {
    var g = U[u.type].gp; if (!g) return [];
    var c = cityAt(u.x, u.y), own = c && c.civ === u.civ, out = [];
    if (g === 'science') { out.push('discover'); if (own && !c.b.gpacademy) out.push('academy'); }
    if (g === 'culture' && own) { if (U[u.type].work && workRoom(c, U[u.type].work)) out.push('work'); out.push('masterpiece'); }
    if (g === 'gold') out.push(c && c.civ !== u.civ && !atWar(u.civ, c.civ) ? 'mission' : 'fortune');
    if (g === 'production' && own && c.build && !PJ[c.build]) out.push('hurry');
    if (g === 'war') { out.push('inspire'); if (own && !c.b.gpschool) out.push('school'); if (canCitadel(u)) out.push('citadel'); }
    if (g === 'navy') { out.push('fleet'); out.push('voyage'); }
    if (g === 'faith') {
      if (!canFoundReligion(u)) out.push('found');
      if (!canEnhance(u)) out.push('enhance');
      if (spreadTargets(u).length) out.push('spread');
    }
    out.push('golden');
    return out;
  }
  var GREAT_ACT = {
    discover: ['Discover', 'Learn a technology at once (the one you are researching, if any).'],
    academy: ['Found an Academy', '+50% science and +3 culture in this city for ever.'],
    work: ['Create a Great Work', 'A lasting work for a free slot in this city: culture and tourism every turn.'],
    masterpiece: ['Create a masterpiece', 'A burst of culture in this city that pushes its borders outward.'],
    fortune: ['Trade fortune', 'Bring home a fortune in gold.'],
    mission: ['Trade mission', 'A large sum of gold, and the hosts like you better.'],
    hurry: ['Hurry production', 'Finish what this city is building, wonders included.'],
    inspire: ['Inspire the troops', 'Your land units on and next to this tile become veterans and heal fully.'],
    citadel: ['Build a citadel', 'A fortress that claims the tiles around it, doubles defence and wounds enemy units next to it every turn.'],
    found: ['Found a religion', 'Found a new religion with this city as its holy city, and choose its beliefs.'],
    enhance: ['Enhance religion', 'Add a second follower belief to your religion.'],
    spread: ['Spread religion', 'Preach powerfully in this or a neighbouring city.'],
    fleet: ['Raise a fleet', R.GA.fleet + ' veteran warships of the best kind you can build join the admiral\u2019s flag here.'],
    voyage: ['A famous voyage', 'Charts the seas and coasts for 14 tiles around, and brings home gold and culture.'],
    school: ['Found a Military Academy', 'Every unit built in this city starts as a veteran.'],
    golden: ['Start a celebration', '+1 shield and +1 trade on productive tiles and +50% culture for ' + R.GOLDEN_TURNS + ' turns.']
  };
  function greatAct(u, act) {
    if (greatActs(u).indexOf(act) < 0) return { err: 'That cannot be done here.' };
    if (act === 'found' || act === 'enhance' || act === 'spread') return { err: 'Choose the details first.' };
    var cv = civ(u.civ), c = cityAt(u.x, u.y), era = eraOf(cv), text;
    if (act === 'discover') {
      var opts = researchOptions(cv); if (!opts.length) return { err: 'There is nothing left to discover.' };
      var t = cv.research && opts.indexOf(cv.research) >= 0 ? cv.research : opts[Math.floor(Math.random() * opts.length)];
      cv.techs[t] = S.turn; fxChanged(); if (cv.research === t) { cv.research = null; cv.beakers = 0; }
      text = 'Your Great Scientist revealed ' + TECH[t].name + '.';
      emit({ type: 'tech', civ: cv.id, tech: t, text: 'The ' + cv.name + ' learned ' + TECH[t].name + '.', quiet: true });
    } else if (act === 'academy') { c.b.gpacademy = 1; text = c.name + ' founded an Academy.'; }
    else if (act === 'work') { var rw = createWork(u, c); if (rw.err) return rw; text = (civ(u.civ).human ? 'Your ' : 'A ') + U[u.type].name + ' created \u201c' + rw.work.title + '\u201d in ' + c.name + '.'; }
    else if (act === 'masterpiece') { var add = 250 + 150 * era; c.cul = (c.cul || 0) + add; cv.culture = (cv.culture || 0) + add; expandBorders(c, 4); text = 'A masterpiece is unveiled in ' + c.name + ' (+' + add + ' culture).'; }
    else if (act === 'fortune' || act === 'mission') {
      var g = Math.round((150 + 80 * era) * (act === 'mission' ? 1.5 : 1)); cv.gold += g;
      if (act === 'mission') { if (isCS(c.civ)) addInf(civ(c.civ), u.civ, 35); else adjAtt(c.civ, u.civ, 15); }
      text = 'Your Great Merchant brought home ' + g + ' gold.';
    } else if (act === 'hurry') { c.shields = Math.max(c.shields, itemCost(c.build, c.civ, c)); text = 'Your Great Engineer will finish ' + itemName(c.build) + ' in ' + c.name + ' this turn.'; }
    else if (act === 'inspire') {
      var n = 0; S.units.forEach(function (v) { if (v.civ === u.civ && v !== u && isMil(v) && !isShip(v) && !isAir(v) && dist(v.x, v.y, u.x, u.y) <= 1) { v.vet = 1; v.hp = 10; n++; } });
      text = n + ' units were inspired by your Great General.';
    } else if (act === 'school') { c.b.gpschool = 1; text = c.name + ' founded a Military Academy.'; }
    else if (act === 'citadel') { if (!canCitadel(u) || !buildCitadel(u)) return { err: 'A citadel cannot be built here.' }; text = 'Your Great General built a citadel.'; }
    else if (act === 'golden') { startGolden(cv); text = 'A celebration begins.'; }
    else if (act === 'fleet') { var rf = raiseFleet(u); if (rf.err) return rf; text = (u.nick || 'Your admiral') + ' raised a fleet of ' + R.GA.fleet + ' ' + U[rf.k].name + 's.'; }
    else if (act === 'voyage') { var vy = voyage(u); text = (u.nick || 'Your admiral') + '\u2019s voyage charted ' + vy.seen + ' tiles and brought home ' + vy.gold + ' gold and ' + vy.cul + ' culture.'; }
    removeUnit(u);
    if (!cv.human) emit({ type: 'info', civ: cv.id, text: 'The ' + cv.name + ': ' + text, quiet: true });
    return { ok: true, text: text };
  }
  /* each turn: unhappy cities under strong foreign culture may change sides */
  /* ---------- pollution and global warming ---------- */
  function pollutionChance(c, y) {
    y = y || cityYield(c);
    var cv = civ(c.civ), n = bList(c).filter(function (k) { return B[k].pollutes; }).length;
    var prod = y.rawP * (1 + 0.25 * n) * (hasWonder(c.civ, 'hoover') ? 0.75 : 1) * (1 - bMax(c, 'cleanProd'));
    var pop = !cv.techs.industrialization || hasB(c, 'masstransit') ? 0 : c.size * (cv.techs.automobile ? 1 : 0.5) * (cv.techs.massproduction ? 1.5 : 1);
    return Math.max(0, Math.round((prod + pop - R.POLLUTION.prodFree) * (1 - (fx(c.civ).cleanAir || 0))));
  }
  function pollute(c, y) {
    var ch = pollutionChance(c, y); if (ch && bList(c).some(function (k) { return B[k].clean; })) ch = ch / 2;      // a Solar Farm
    if (!ch || Math.random() * 100 >= ch) return;
    var opts = [];
    RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (inb(X, Y) && !isWater(X, Y) && !tile(X, Y).pol && !tile(X, Y).park) opts.push([X, Y]); });
    if (!opts.length) return;
    var o = opts[Math.floor(Math.random() * opts.length)]; tile(o[0], o[1]).pol = 1;
    emit({ type: 'pollution', civ: c.civ, text: 'Pollution near ' + c.name + '. Send Workers to clean it up (P).', x: o[0], y: o[1], city: c.id, quiet: !civ(c.civ).human });
  }
  function fixTile(t) {
    if (t.sp && R.SPECIALS[t.sp].on.indexOf(t.t) < 0) t.sp = null;
    if (t.mine && R.IMPROVE.mine.on.indexOf(t.t) < 0) t.mine = 0;
    if (t.farm && R.IMPROVE.farm.on.indexOf(t.t) < 0) t.farm = 0;
  }

  /* ---------- workers ---------- */
  function jobTime(k, t, tl) { var tm = R.IMPROVE[k].time, b = tm[t] || tm._ || 0; if (b && tl && tl.ruin === k) b /= PILLAGE.repair;    // repairing a pillaged improvement is quicker
    return b ? Math.max(1, Math.round(b * Math.sqrt(paceMul()))) : 0; }
  function canImprove(u, k) {
    if (U[u.type].kind !== 'worker') return 'Only Workers can do that.';
    if (u.on && isWater(u.x, u.y)) return 'Workers must be on land.';
    if (R.IMPROVE[k] && R.IMPROVE[k].engineers && !U[u.type].work) return 'Only Engineers can transform terrain.';
    return canImproveAt(u.civ, u.x, u.y, k);
  }
  function canImproveAt(cid, x, y, k) {
    var t = tile(x, y), I = R.IMPROVE[k];
    if (!I) return 'Unknown job.';
    if (T[t.t].water) return 'Workers must be on land.';
    if (t.park && k !== 'clean') return k === 'park' ? 'This is already a national park.' : 'A national park: nothing may be built here.';
    if (t.nw && k !== 'park') return R.NATURAL[t.nw].name + ' cannot be changed.';
    if (I.tech && !knows(civ(cid), I.tech)) return 'Needs ' + TECH[I.tech].name + '.';
    var ow = tileOwner(x, y); if (ow >= 0 && ow !== cid) return 'This land belongs to another nation.';
    if (k === 'clean') return t.pol ? null : 'There is no pollution here.';
    if (I.on.indexOf(t.t) < 0 || !jobTime(k, t.t)) return 'No ' + I.name.toLowerCase() + ' on ' + T[t.t].name.toLowerCase() + '.';
    if (cityAt(x, y)) return k === 'road' || k === 'rail' ? 'Cities already count as roads and railroads.' : 'Not inside a city.';
    if ((k === 'road' || k === 'rail') && t.t === 'mountains' && !t.tunnel && opt('mountains')) return 'Roads cannot cross mountains: dig a tunnel first (Explosives).';
    if (k === 'rail' && !t.road) return 'Build a road here first.';
    if (k === 'polder') return polderTarget(cid, x, y) ? null : 'There is no shallow sea next to this tile to drain (it must not belong to another nation).';
    if (k === 'plant') return null;
    if (k === 'resort' && !resortSpot(x, y)) return t.t === 'mountains' ? 'A ski resort needs a snowy mountain (far from the equator, or next to tundra or ice).' : 'A beach resort must be next to the sea.';
    if (k === 'park') {
      if (ow !== cid) return 'A park must be on your own land.';
      if (t.farm || t.mine || t.road || t.rail || t.fortress || t.airbase || t.pol || t.polder || t.citadel || t.dk) return 'Only unspoiled land can become a park: nothing may be built on it.';
      return null;
    }
    if (k === 'transform' && !I.into[t.t]) return 'Cannot transform ' + T[t.t].name.toLowerCase() + '.';
    if (t[k]) return 'This tile already has a ' + I.name.toLowerCase() + '.';
    if (k === 'farm') {
      var ok = !!t.river;
      for (var d = 0; d < 8 && !ok; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (inb(X, Y) && (isWater(X, Y) || tile(X, Y).farm || tile(X, Y).river || cityAt(X, Y))) ok = true; }
      if (!ok) return 'Farms need water next to them: ocean, a river, another farm or a city.';
    }
    return null;
  }
  function workRate(u, k) { return (k === 'polder' && civ(u.civ).name === 'Dutch' ? 2 : 1) * (U[u.type].fastBuild && (k === 'fortress' || k === 'road' || k === 'rail') ? 2 : 1) * (U[u.type].work || 1) * ((k === 'road' || k === 'rail') ? (fx(u.civ).roadSpeed || 1) : 1) * (1 + (fx(u.civ).workMul || 0)); }
  function startJob(u, k) { var e = canImprove(u, k); if (e) return { err: e }; u.job = k; u.path = null; u.fort = 0; u.mv = 0; return { ok: true }; }
  function jobLeft(u) { if (!u.job) return 0; var t = tile(u.x, u.y), done = t.jp && t.jp.k === u.job ? t.jp.n : 0; var crew = 0; S.units.forEach(function (w) { if (w.job === u.job && w.x === u.x && w.y === u.y) crew += workRate(w, w.job); }); return Math.max(1, Math.ceil((jobTime(u.job, t.t, t) - done) / Math.max(1, crew))); }
  function processJobs() {
    S.units.slice().forEach(function (u) {
      if (!u.job) return;
      if (canImprove(u, u.job)) { u.job = null; return; }
      var t = tile(u.x, u.y);
      if (!t.jp || t.jp.k !== u.job) t.jp = { k: u.job, n: 0 };
      t.jp.n += workRate(u, u.job);
      if (t.jp.n >= jobTime(u.job, t.t, t)) {
        var k = u.job, I = R.IMPROVE[k]; if (t.ruin === k) delete t.ruin;
        if (k === 'clear') { t.t = I.into[t.t] || 'plains'; fixTile(t); }
        else if (k === 'transform') { t.t = I.into[t.t] || t.t; fixTile(t); }
        else if (k === 'clean') t.pol = 0;
        else if (k === 'tunnel') { t.tunnel = 1; t.road = 1; }                 // the way through carries a road
        else if (k === 'plant') { t.t = 'forest'; t.farm = 0; fixTile(t); }
        else if (k === 'polder') {
          var pt = polderTarget(u.civ, u.x, u.y);
          if (pt) { var nt = tile(pt[0], pt[1]); nt.t = 'grass'; nt.farm = 1; nt.polder = 1; nt.river = 0; nt.sp = null; delete nt.deep; nt.c = t.c; fixTile(nt);
            if (civ(u.civ).human) emit({ type: 'improve', civ: u.civ, x: pt[0], y: pt[1], text: 'A polder: the sea has been drained into new farmland.' }); }
        }
        else { t[k] = 1; if (k === 'farm') t.mine = 0; if (k === 'mine') t.farm = 0; if (k === 'resort') { t.farm = 0; t.mine = 0; } if ((k === 'farm' || k === 'mine') && t.resort) t.resort = 0; }
        if (civ(u.civ).human && !u.auto && k !== 'clean') t.hand = u.civ;     // remembered, so gentle automation leaves it alone
        resChanged();
        t.jp = null;
        S.units.forEach(function (w) { if (w.job === k && w.x === u.x && w.y === u.y) w.job = null; });
        emit({ type: 'improve', civ: u.civ, k: k, text: U[u.type].name + ' finished: ' + R.IMPROVE[k].name.toLowerCase() + '.', x: u.x, y: u.y, quiet: true });
      }
    });
  }

  /* aircraft must end their turn in a city, on an airbase or aboard a carrier */
  function canRefuel(u) { var c = cityAt(u.x, u.y); return !!u.on || !!(c && (c.civ === u.civ || allied(c.civ, u.civ))) || !!tile(u.x, u.y).airbase; }
  function fuel() {
    S.units.slice().forEach(function (u) {
      if (!isAir(u) || !U[u.type].fuel) return;
      if (canRefuel(u)) { u.fl = U[u.type].fuel; return; }
      u.fl = (u.fl == null ? U[u.type].fuel : u.fl) - 1;
      if (u.fl <= 0) { removeUnit(u); emit({ type: 'crash', civ: u.civ, text: 'A ' + U[u.type].name + ' ran out of fuel and crashed.', x: u.x, y: u.y }); }
    });
  }
  /* a turn in steps: technologies take effect, each rival moves, then the world turns. The page runs these
     a few at a time between frames so the map stays live while rivals move; endTurn() runs them all at once. */
  function endTurn() { var st = turnSteps(); for (var i = 0; i < st.length; i++) st[i](); }
  function turnSteps() {
    if (S.over) return [];
    var steps = [function () { fxChanged(); }];          // technologies gained in any way (villages, Great Library, theft) take effect
    S.civs.filter(function (c) { return c.alive && !c.human; }).forEach(function (cv) {
      var f = function () { if (cv.alive && !S.over) { if (cv.barb) AI.barbTurn(cv); else if (cv.cs) AI.csTurn(cv); else AI.takeTurn(cv); } };
      f.civ = cv.id; steps.push(f);
    });
    steps.push(finishTurn);
    return steps;
  }
  function finishTurn() {
    processJobs();
    fuel();
    S.civs.forEach(function (cv) { if (cv.alive && !cv.barb) civEndTurn(cv); });
    cityStates();
    religionTick();
    grievanceTick();
    nwScan();
    nwVolcano();
    randomEvents();
    climateTick();
    loyaltyTick();
    governorTick();
    spawnBarbarians();
    citadelTick();
    S.turn++;
    var medics = S.units.filter(function (v) { return hasPromo(v, 'medic') || U[v.type].medic; });
    supplyTick(); wearyTick(); pactTick(); coalitionTick();
    if (S.turn % 2 === 0) victoryWarnings();
    S.units.forEach(function (u) {
      if ((!u.moved || hasPromo(u, 'march')) && u.hp < 10 && !u.nosup) {
        var c = cityAt(u.x, u.y);
        var hm = fx(u.civ).healFast ? 2 : 1, hp0 = u.hp;
        if (S.nws && S.nws.length && nwHeals(u)) u.hp = 10;
        else if (c && c.civ === u.civ && (gvrF(c, 'heal') || relB(c, 'hospitals') || hasB(c, 'hospital'))) u.hp = 10;
        else if (c) u.hp = Math.min(10, u.hp + hm * (bList(c).some(function (k) { return B[k].vet; }) || (isShip(u) && hasB(c, 'harbour')) || (isAir(u) && hasB(c, 'airport')) ? 10 : 3));
        else if (!isShip(u) && !isAir(u)) u.hp = Math.min(10, u.hp + hm * (tile(u.x, u.y).fortress ? 3 : u.fort ? 2 : 1));
        if (u.pr || medics.length) u.hp = Math.min(10, u.hp + promoHeal(u, medics));
        if (u.hp > hp0 && fx(u.civ).healPlus) u.hp = Math.min(10, u.hp + fx(u.civ).healPlus);
      }
      u.mv = u.job ? 0 : fullMv(u); u.moved = 0;
      if (u.heal && u.hp >= 10) { u.heal = 0; u.fort = 0; if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, text: U[u.type].name + ' is back to full strength and awaits orders.', x: u.x, y: u.y }); }
    });
    updateContacts();
    recordHistory();
    unCheck();
    tourismTick();
    routeTick();
    emergencyTick();
    competitionTick();
    ageTick();
    congressTick();
    wonderRace();
    monoTick(); vassalTick(); migrationTick();
    spyTick(); dealTick(); corpTick(); cataTick(); civilWarTick(); independenceTick(); regionTick(); livingWorldTick(); weatherTick(); pirateTick(); scenarioTick(); dailyTick(); worldEventTick(); nickTick(); letterTick(); pathTick(); conferenceTick(); economyTick(); settleTick(); summitTick(); recTick(); cityStrikeTick(); boostTick(); censusTick(); gamesTick(); alienTick(); occTick(); twistTick(); armsTick(); cityNameTick(); loanTick(); capsuleTick(); epithetTick(); siegeTick(); rationTick(); notableTick(); doubleTick(); harvestTick(); generalTick(); dmzTick(); successionTick(); newsTick(); obTick(); canonAll();
    checkOver();
  }

  /* ---------- aids for the player: reach, ranges, sites, who works what, history, the cost of war, pins ---------- */

  /* where a unit could stand, and what it could strike, on its next turn (full moves, ignoring other units) */
  function enemyReach(u) {
    var sea = isShip(u), air = isAir(u), mv = fullMv(u), N = S.tiles.length, best = new Int16Array(N).fill(-1);
    var s0 = idx(u.x, u.y), q = [[u.x, u.y, mv]], stand = [s0];
    best[s0] = mv;
    for (var h = 0; h < q.length && h < 4000; h++) {
      var p = q[h];
      for (var d = 0; d < 8; d++) {
        var X = p[0] + DIR8[d][0], Y = p[1] + DIR8[d][1]; if (!inb(X, Y)) continue;
        var j = idx(X, Y); if (isPole(X, Y) && !air) continue;
        var w = isWater(X, Y); if (!air && (sea ? !w : w)) continue;
        if (cityAt(X, Y) && cityAt(X, Y).civ !== u.civ) continue;
        var left = Math.max(0, p[2] - (air ? 3 : moveCost(p[0], p[1], X, Y, u)));
        if (left <= best[j]) continue;
        if (best[j] < 0) stand.push(j);
        best[j] = left;
        if (left > 0) { var c = canon(X, Y); q.push([c[0], c[1], left]); }
      }
    }
    var reach = rangeOf(u) || 1, strike = {};
    // it can attack any tile next to (or in range of) a tile it reaches with moves to spare
    if (U[u.type].a > 0) stand.forEach(function (i) {
      if (i !== s0 && best[i] <= 0 && !rangeOf(u)) return;
      var x = xOf(i), y = yOf(i);
      strike[i] = 1;
      for (var dy = -reach; dy <= reach; dy++) for (var dx = -reach; dx <= reach; dx++) {
        if (!inb(x + dx, y + dy)) continue;
        var cc = canon(x + dx, y + dy), k = idx(cc[0], cc[1]);
        if (!air && !sea && isWater(cc[0], cc[1]) && !rangeOf(u)) continue;
        strike[k] = 1;
      }
    });
    return { stand: stand, strike: Object.keys(strike).map(Number) };
  }

  /* how far an aircraft can fly now, how far before it must land, and where it can refuel */
  function airReach(u) {
    var ut = U[u.type], per = Math.floor(fullMv(u) / 3), fuel = ut.fuel ? (u.fl == null ? ut.fuel : u.fl) : 0;
    var max = ut.fuel ? per * fuel : per, bases = [];
    S.cities.forEach(function (c) { if ((c.civ === u.civ || allied(c.civ, u.civ)) && dist(c.x, c.y, u.x, u.y) <= max) bases.push([c.x, c.y, 'city']); });
    S.tiles.forEach(function (t, i) { if (t.airbase && dist(xOf(i), yOf(i), u.x, u.y) <= max) bases.push([xOf(i), yOf(i), 'airbase']); });
    S.units.forEach(function (v) { if (v.civ === u.civ && U[v.type].aircap && dist(v.x, v.y, u.x, u.y) <= max) bases.push([v.x, v.y, 'carrier']); });
    return { now: Math.floor(u.mv / 3), max: max, fuel: fuel, bases: bases };
  }

  /* the tiles a new city on (x, y) would claim straight away */
  function foundPreview(cid, x, y) {
    var out = [];
    RAD.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (inb(X, Y) && (tile(X, Y).own < 0 || (d[0] === 0 && d[1] === 0))) out.push(idx(X, Y)); });
    return out;
  }

  /* the city working a tile, if any */
  function workedBy(x, y) {
    var i = idx(x, y), t = S.tiles[i], c = t.own >= 0 ? cmap[t.own] : null;
    if (c && (c.worked || []).indexOf(i) >= 0) return c;
    if (c && c.x === x && c.y === y) return c;
    return null;
  }

  /* every trade route a caravan could open from its home city, best first */
  function routeOptions(u) {
    var home = cmap[u.home]; if (!home) return [];
    var out = [];
    S.cities.forEach(function (c) {
      if (c === home || (c.civ !== u.civ && !civ(u.civ).met[c.civ])) return;
      if (civ(u.civ).explored && !civ(u.civ).explored[idx(c.x, c.y)]) return;
      var why = canRoute(u, c), v = routeValue(home, c), d = dist(u.x, u.y, c.x, c.y);
      out.push({ city: c, value: v, bonus: v * 8, dist: d, why: why, foreign: c.civ !== u.civ, sea: tile(home.x, home.y).c !== tile(c.x, c.y).c });
    });
    out.sort(function (a, b) { return (a.why ? 1 : 0) - (b.why ? 1 : 0) || b.value - a.value || a.dist - b.dist; });
    return out;
  }

  /* what declaring war on b would cost a */
  function warCost(a, b) {
    var lines = [], B = civ(b), just = justified(a, b) || isCS(b) || isBarb(b);
    if (napWith(a, b)) lines.push('This breaks your non-aggression pact with them: every nation that knows you will think less of you (\u2212' + R.NAP.betray + '), and the ' + B.name + ' far less.');
    if (isNation(B)) {
      lines.push(just ? 'You have reason enough (grievances or a Congress condemnation): their opinion of you falls, but other nations will not hold it against you.'
                      : 'An unprovoked war: the ' + B.name + ' will think much worse of you (\u221260) and hold a grievance, and every nation that hears of it will remember you started it.');
      if (allied(a, b)) lines.push('Your alliance with them ends, and they will remember the betrayal.');
      if (B.master === a) lines.push('They are your vassal: attacking them sets them free.');
      if (civ(a).master === b) lines.push('They are your master: this is a revolt, and you stop paying tribute.');
      var deals = dealsOf(a).filter(function (d) { return d.a === b || d.b === b; });
      if (deals.length) lines.push('Your ' + deals.length + ' deal' + (deals.length > 1 ? 's' : '') + ' with them (gold every turn, research) will end.');
      if (hasOB(a, b)) lines.push('Open borders end: your units in their land, and theirs in yours, will be sent home.');
      if (S.cities.some(function (c) { return c.civ === a && (c.routes || []).some(function (id) { return cmap[id] && cmap[id].civ === b; }); })) lines.push('Trade routes between your cities and theirs stop earning while the war lasts.');
      S.civs.forEach(function (c) {
        if (c.id === a || c.id === b || !c.alive || c.barb || c.cs) return;
        if (allied(b, c.id) && !atWar(c.id, a) && c.met[a]) lines.push((c.human ? 'Your ally the ' : 'The ') + c.name + ' (their ally) ' + (att(c.id, b) > 0 ? 'will almost certainly join the war against you.' : 'may join the war against you.'));
        if (c.master === b && !atWar(c.id, a)) lines.push('The ' + c.name + ', their vassal, will fight you too.');
      });
      if (B.master != null && B.master !== a && !atWar(B.master, a)) lines.push('Their master, the ' + civ(B.master).name + ', will come to defend them.');
      var css = S.civs.filter(function (c) { return c.cs && c.alive && c.csAlly === b; });
      if (css.length) lines.push('City-states allied to them (' + css.map(function (c) { return c.name; }).join(', ') + ') will be at war with you as well.');
    } else if (isCS(b)) {
      lines.push(B.name + ' will hate you (its influence with you collapses) and ask every nation for help against you.');
      if (B.csAlly != null && B.csAlly >= 0 && B.csAlly !== a) lines.push('Its ally, the ' + civ(B.csAlly).name + ', will not be pleased.');
    }
    return lines;
  }

  /* a record of what has passed between two nations: wars, peace, deals, gifts and slights */
  var HIST_TYPES = { war: 1, peace: 1, diplo: 1, deal: 1, vassal: 1, alliance: 1, contact: 1, captured: 1, razed: 1, liberated: 1, spy: 1, sacked: 1, flip: 1, civilwar: 1, route: 1, emergency: 1 };
  function histKey(a, b) { return a < b ? a + ',' + b : b + ',' + a; }
  function histAdd(a, b, text, kind) {
    if (a == null || b == null || a < 0 || b < 0 || a === b) return;
    if (!isNation(civ(a)) && !isNation(civ(b))) return;
    S.dhist = S.dhist || {}; var k = histKey(a, b), l = S.dhist[k] = S.dhist[k] || [];
    if (l.length && l[l.length - 1].x === text && l[l.length - 1].t === S.turn) return;
    l.push({ t: S.turn, x: text, k: kind || 'other' }); if (l.length > 80) l.shift();
  }
  function histOf(a, b) {
    var out = ((S.dhist || {})[histKey(a, b)] || []).slice();
    [[a, b], [b, a]].forEach(function (p) {
      (civ(p[0]).grLog || []).forEach(function (g) { if (g.by === p[1]) out.push({ t: g.t, x: 'Grievance: the ' + civ(p[1]).name + ' ' + g.x + '.', k: 'grievance' }); });
    });
    out.sort(function (x, y) { return x.t - y.t; });
    return out;
  }

  /* the player's own notes on the map */
  function pins(cid) { var cv = civ(cid); return cv.pins = cv.pins || []; }
  function addPin(cid, x, y, text) {
    var l = pins(cid), c = canon(x, y);
    for (var i = 0; i < l.length; i++) if (l[i].x === c[0] && l[i].y === c[1]) { l[i].text = text; return l[i]; }
    var p = { x: c[0], y: c[1], text: String(text || '').slice(0, 60), t: S.turn }; l.push(p); return p;
  }
  function removePin(cid, x, y) { var l = pins(cid), c = canon(x, y); civ(cid).pins = l.filter(function (p) { return p.x !== c[0] || p.y !== c[1]; }); }

  /* a worker sent to build a road all the way to a city: one step (or one stretch of road) at a time */
  function roadToStep(u) {
    var c = cmap[u.roadTo]; if (!c || U[u.type].kind !== 'worker') { u.roadTo = null; return 'done'; }
    if (u.job) return 'busy';
    var t = tile(u.x, u.y);
    if (!t.road && !cityAt(u.x, u.y) && !isWater(u.x, u.y) && !canImproveAt(u.civ, u.x, u.y, 'road')) { startJob(u, 'road'); return 'building'; }
    if (u.x === c.x && u.y === c.y) { u.roadTo = null; return 'done'; }
    var p = findPath(u, c.x, c.y, 4000);
    if (!p || !p.length) { u.roadTo = null; return 'blocked'; }
    var r = step(u, p[0][0], p[0][1]);
    if (r.err) { u.roadTo = null; return 'blocked'; }
    if (u.mv > 0) { var t2 = tile(u.x, u.y); if (!t2.road && !cityAt(u.x, u.y) && !canImproveAt(u.civ, u.x, u.y, 'road')) startJob(u, 'road'); }
    return 'moving';
  }

  /* ---------- corps and armies ----------
     Two land units of the same type on one tile can join into a corps (Feudalism), and a corps can take in
     a third unit to become an army (Leadership). A corps fights at +30% strength, an army at +55%;
     each still counts as one unit on the map. */
  var CORPS = { mul: [1, 1.3, 1.55], tech: ['', 'feudalism', 'leadership'], name: ['', 'Corps', 'Army'] };
  function corpsMul(u) { return CORPS.mul[u.corps | 0] || 1; }
  function corpsName(u) { return U[u.type].name + (u.corps ? ' ' + CORPS.name[u.corps] : ''); }
  /* which unit on this tile could join u, and why not if none */
  function corpsMate(u) {
    var ut = U[u.type], next = (u.corps | 0) + 1;
    if (!isMil(u) || isShip(u) || isAir(u) || ut.kind === 'great') return { err: 'Only land troops can form corps.' };
    if (next > 2) return { err: 'This is already a full army.' };
    if (!civ(u.civ).techs[CORPS.tech[next]]) return { err: 'Needs ' + TECH[CORPS.tech[next]].name + ' to form ' + (next === 1 ? 'a corps' : 'an army') + '.' };
    var mate = unitsAt(u.x, u.y).filter(function (v) { return v !== u && v.civ === u.civ && v.type === u.type && !(v.corps | 0) && !v.on; })
      .sort(function (a, b) { return (b.xp || 0) - (a.xp || 0); })[0];
    if (!mate) return { err: 'Needs another ' + ut.name + ' (not already in a corps) on the same tile.' };
    return { mate: mate, next: next };
  }
  function formCorps(u) {
    var r = corpsMate(u); if (r.err) return r;
    var m = r.mate;
    u.corps = r.next;
    u.hp = Math.min(10, Math.round((u.hp + m.hp) / 2 + 1));
    u.xp = Math.max(u.xp || 0, m.xp || 0);
    if (m.vet) u.vet = 1;
    (m.pr || []).forEach(function (p) { u.pr = u.pr || []; if (u.pr.indexOf(p) < 0 && u.pr.length < (m.pr.length + 1)) u.pr.push(p); });
    u.mv = Math.min(u.mv, m.mv); u.fort = 0;
    removeUnit(m);
    emit({ type: 'corps', civ: u.civ, quiet: true, x: u.x, y: u.y, text: corpsName(u) + ' formed.' });
    return { ok: 1 };
  }

  /* ---------- supply lines ----------
     Land troops deep in the territory of a nation they are at war with, more than SUPPLY tiles from their
     own cities, cannot heal and lose 1 health a turn (never below 2). A Great General or a medic
     within 2 tiles keeps them supplied. Can be turned off before the game. */
  var SUPPLY = 5;
  function suppliedBy(u) {
    return S.units.some(function (v) { return v.civ === u.civ && v !== u && (v.type === 'ggeneral' || hasPromo(v, 'medic')) && dist(v.x, v.y, u.x, u.y) <= 2; });
  }
  function outOfSupply(u) {
    if (!opt('supply') || !isMil(u) || isShip(u) || isAir(u) || u.on) return false;
    var own = tileOwner(u.x, u.y); if (own < 0 || own === u.civ || !atWar(u.civ, own)) return false;
    if (cityAt(u.x, u.y)) return false;
    var near = 99; citiesOf(u.civ).forEach(function (c) { near = Math.min(near, dist(c.x, c.y, u.x, u.y)); });
    if (near <= SUPPLY) return false;
    if (S.units.some(function (w) { return w.civ === u.civ && U[w.type].supply && dist(w.x, w.y, u.x, u.y) <= 1; })) return false;     // a supply wagon close by
    return !suppliedBy(u);
  }
  function supplyTick() {
    S.units.forEach(function (u) {
      var was = u.nosup; u.nosup = outOfSupply(u) ? 1 : 0;
      if (!u.nosup) return;
      if (u.hp > 2) u.hp--;
      if (!was && civ(u.civ).human) emit({ type: 'info', civ: u.civ, x: u.x, y: u.y, text: corpsName(u) + ' are out of supply, deep in enemy land: they lose health each turn and cannot heal until they come within ' + SUPPLY + ' tiles of one of your cities or a Great General.' });
    });
  }

  /* ---------- how close each nation is to each kind of victory ----------
     victoryStatus() gives, for every living nation, a 0-1 progress figure and a short note for
     conquest, space, culture, diplomacy and score, plus what the human still needs. */
  function nationsAtStart() { return S.civs.filter(function (c) { return isNation(c); }).length; }
  function victoryOf(cv) {
    var alive = S.civs.filter(function (c) { return c.alive && isNation(c); }), V = S.vic || {}, out = {};
    var n0 = Math.max(2, nationsAtStart());
    // conquest: every other nation gone or your vassal
    var left = alive.filter(function (o) { return o.id !== cv.id && o.master !== cv.id; });
    out.conquest = { on: true, p: Math.max(0, 1 - left.length / (n0 - 1)), note: left.length ? left.length + ' nation' + (left.length === 1 ? '' : 's') + ' still free' : 'all others beaten', left: left.map(function (o) { return o.id; }) };
    // space: parts, launch, arrival
    var sp = cv.ship || {}, SP = R.SPACE, parts = Math.min(sp.s || 0, SP.minS) + Math.min(sp.c || 0, SP.minC) + Math.min(sp.m || 0, SP.minM), need = SP.minS + SP.minC + SP.minM;
    var ps = parts / need * 0.7;
    if (sp.launched && !sp.lost) ps = 0.75 + 0.25 * Math.min(1, (S.turn - sp.launched) / Math.max(1, sp.arrive - sp.launched));
    else if (!civ(cv.id).techs.spaceflight && !parts) ps = Math.min(0.35, Object.keys(cv.techs).length / R.TECHS.length * 0.35);
    out.space = { on: V.space !== false, p: ps, note: sp.launched && !sp.lost ? 'launched, arrives ' + yearOf(sp.arrive) : parts ? (sp.s || 0) + '/' + SP.minS + ' structurals, ' + (sp.c || 0) + '/' + SP.minC + ' components, ' + (sp.m || 0) + '/' + SP.minM + ' module' : 'no spaceship yet' };
    // culture: more visiting tourists than each rival has home culture, from the Modern era
    var others = alive.filter(function (o) { return o.id !== cv.id; }), dom = others.filter(function (o) { return dominant(cv.id, o.id); });
    var eraOk = eraOf(cv) >= TOUR.winEra;
    out.culture = { on: V.culture !== false, p: others.length ? dom.length / others.length * (eraOk ? 1 : 0.85) : 0, note: 'dominant over ' + dom.length + ' of ' + others.length + (eraOk ? '' : ' (needs the ' + (R.ERAS ? R.ERAS[TOUR.winEra] : 'Modern') + ' era)'), left: others.filter(function (o) { return dom.indexOf(o) < 0; }).map(function (o) { return o.id; }) };
    // diplomacy: the United Nations vote
    var un = S.wonders.un != null ? cmap[S.wonders.un] : null, last = S.unLast, share = last && last.total ? (last.tally[cv.id] || 0) / last.total : 0;
    out.diplo = { on: V.diplo !== false, p: un ? Math.min(1, 0.25 + share / R.UN.need * 0.75) : 0, note: !un ? 'the United Nations is not built' : last && last.tally[cv.id] != null ? Math.round(share * 100) + '% of the last vote (' + Math.round(R.UN.need * 100) + '% needed)' : un.civ === cv.id ? 'hosts the United Nations' : 'not a candidate yet' };
    // score: the best score when time runs out
    var sc = score(cv.id), best = 0; alive.forEach(function (o) { best = Math.max(best, score(o.id)); });
    out.score = { on: V.score !== false, p: best ? sc / best * Math.min(1, S.turn / maxTurns()) : 0, note: sc + ' points' + (sc >= best ? ', the highest' : ' (best ' + best + ')') + '; game ends ' + yearOf(maxTurns()) };
    return out;
  }
  function victoryStatus() {
    return S.civs.filter(function (c) { return c.alive && isNation(c); }).map(function (c) { return { id: c.id, v: victoryOf(c) }; });
  }
  /* warn the player when a rival comes close to winning */
  function victoryWarnings() {
    var human = S.civs.filter(function (c) { return c.human && c.alive; })[0]; if (!human) return;
    S.vwarn = S.vwarn || {};
    S.civs.forEach(function (cv) {
      if (cv === human || !cv.alive || !isNation(cv)) return;
      var v = victoryOf(cv), say = function (k, text) { var key = cv.id + k; if (S.vwarn[key]) return; S.vwarn[key] = S.turn; emit({ type: 'vicwarn', civ: human.id, other: cv.id, text: text }); };
      var nm0 = human.met[cv.id] ? 'The ' + cv.name : 'A nation you have not met';
      if (v.culture.on && v.culture.p >= 0.75 && v.culture.left.length <= 1 && v.culture.left.length) say('cul', nm0 + ' dominate the culture of every nation but ' + (v.culture.left[0] === human.id ? 'yours' : 'the ' + civ(v.culture.left[0]).name) + ': a culture victory is near.');
      if (v.space.on && (cv.ship || {}).s >= R.SPACE.minS) say('sp', nm0 + ' are building a spaceship. If it launches and their capital stands, they win.');
      if (v.diplo.on && v.diplo.p >= 0.75) say('un', nm0 + ' won more than half of the last United Nations vote: one more good vote makes them World Leader.');
      if (v.conquest.p >= 0.7 && v.conquest.left.length <= 2) say('con', nm0 + ' have conquered or subdued most of the world.');
    });
  }

  /* ---------- the nuclear age ----------
     Once anyone builds the Manhattan Project, nations with Rocketry and Uranium can build Nuclear Missiles.
     A missile stays in its city and can be launched once at any tile within its range: every unit on and
     around the target is destroyed, a city there loses half its people, the land is left polluted with
     fallout, carbon is thrown into the air, and every nation thinks far less of whoever launched it.
     The World Congress can pass Non-Proliferation, which forbids building or launching them. */
  var NK = R.NUKE;
  function nukesOf(cid) { var n = 0; for (var i = 0; i < S.units.length; i++) if (S.units[i].civ === cid && U[S.units[i].type].kind === 'missile') n++; return n; }
  function nukeBanned() { return !!(S.wc && (S.wc.active || []).some(function (r) { return r.id === 'nonprolif'; })); }
  function canLaunch(u, x, y) {
    if (!u || U[u.type].kind !== 'missile') return 'Only nuclear missiles can be launched.';
    if (nukeBanned()) return 'The World Congress has banned nuclear weapons.';
    if (!inb(x, y)) return 'Off the map.';
    if (dist(u.x, u.y, x, y) > (U[u.type].range || 12)) return 'Out of range (' + (U[u.type].range || 12) + ' tiles).';
    if (u.x === x && u.y === y) return 'Not on your own launch site.';
    return null;
  }
  /* what a strike on x,y would do: { units, cities: [{ city, loss }], civs: [ids hit] } */
  function nukePreview(u, x, y) {
    var out = { units: 0, own: 0, cities: [], civs: [] }, seenC = {};
    for (var dy = -NK.radius; dy <= NK.radius; dy++) for (var dx = -NK.radius; dx <= NK.radius; dx++) {
      var X = x + dx, Y = y + dy; if (!inb(X, Y)) continue;
      unitsAt(X, Y).forEach(function (v) { if (v === u) return; out.units++; if (v.civ === u.civ) out.own++; else if (!seenC[v.civ]) { seenC[v.civ] = 1; out.civs.push(v.civ); } });
      var c = cityAt(X, Y); if (c) { out.cities.push({ city: c, loss: Math.max(0, c.size - Math.max(1, Math.floor(c.size * (1 - NK.cityLoss)))) }); if (c.civ !== u.civ && !seenC[c.civ]) { seenC[c.civ] = 1; out.civs.push(c.civ); } }
      var ow = tileOwner(X, Y); if (ow >= 0 && ow !== u.civ && !seenC[ow]) { seenC[ow] = 1; out.civs.push(ow); }
    }
    return out;
  }
  function launchNuke(u, x, y) {
    var err = canLaunch(u, x, y); if (err) return { err: err };
    var by = u.civ, cv = civ(by), pv = nukePreview(u, x, y);
    if (S.aliens && alienActive()) { var sh0 = unitById(S.aliens.ship); if (sh0 && Math.abs(sh0.x - x) <= NK.radius && Math.abs(sh0.y - y) <= NK.radius) S.aliens.hit = by; }
    removeUnit(u);
    for (var dy = -NK.radius; dy <= NK.radius; dy++) for (var dx = -NK.radius; dx <= NK.radius; dx++) {
      var X = x + dx, Y = y + dy; if (!inb(X, Y)) continue;
      unitsAt(X, Y).forEach(function (v) { removeUnit(v); });
      var c = cityAt(X, Y);
      if (c) { c.size = Math.max(1, Math.floor(c.size * (1 - NK.cityLoss))); c.shields = 0; c.nuked = S.turn; if (c.b.walls) delete c.b.walls; assign(c); }
    }
    for (dy = -NK.fallout; dy <= NK.fallout; dy++) for (dx = -NK.fallout; dx <= NK.fallout; dx++) {
      X = x + dx; Y = y + dy; if (!inb(X, Y) || Math.abs(dx) + Math.abs(dy) > NK.fallout + 1) continue;
      var t = tile(X, Y); if (!T[t.t].water && !cityAt(X, Y)) { t.pol = 1; t.fallout = S.turn; }
    }
    S.co2 = (S.co2 || 0) + NK.co2;
    S.nukes = (S.nukes || 0) + 1; cv.launched = (cv.launched || 0) + 1;
    pv.civs.forEach(function (v) {
      if (!civ(v).alive || civ(v).barb) return;
      if (!atWar(by, v)) declareWar(by, v);
      grieve(v, by, NK.grievance, 'used a nuclear weapon on us');
      var vc = civ(v); vc.nukedBy = vc.nukedBy || {}; vc.nukedBy[by] = S.turn;
    });
    S.civs.forEach(function (o) { if (o.id !== by && o.alive && isNation(o)) adjAtt(o.id, by, NK.attitude * (pv.civs.indexOf(o.id) >= 0 ? 1 : 0.5)); });
    var where = pv.cities.length ? pv.cities.map(function (q) { return q.city.name; }).join(' and ') : 'the ' + (pv.civs.length ? civ(pv.civs[0]).name + ' lands' : 'open country');
    emit({ type: 'nuke', civ: by, other: pv.civs.length ? pv.civs[0] : -1, x: x, y: y, text: 'The ' + cv.name + ' launched a nuclear missile at ' + where + '. ' + pv.units + ' units were destroyed' + (pv.cities.length ? ', and the city lost half its people' : '') + '. The world is horrified.' });
    return { ok: 1, units: pv.units, cities: pv.cities.length };
  }

  /* ---------- Carbon Capture: the climate can recover ---------- */
  function captureTick() {
    var n = 0; S.cities.forEach(function (c) { if (hasB(c, 'carboncap')) n++; });
    if (!n) return;
    S.co2 = Math.max(0, (S.co2 || 0) - n * CL.capture);
    var st = S.cstage || 0;
    if (st > 0 && S.co2 < CL.stages[st] * CL.recover) {
      S.cstage = st - 1; S.cstageAt = S.turn;
      emit({ type: 'warming', civ: -1, text: 'Carbon capture is working: the climate eases back to stage ' + (st - 1) + ', ' + CL.names[st - 1] + '. Land already lost to the sea stays lost.' });
    }
  }

  /* ---------- war weariness, war goals and peace terms ----------
     cv.weary[o]: how tired a nation is of its war with o (units and cities lost, and every turn of fighting);
     it fades in peacetime. The side that is clearly winning sets terms for peace: a city near its border,
     or gold every turn for 20 turns. */
  var WP = R.WARPEACE;
  function weary(a, b) { return ((civ(a).weary || {})[b]) || 0; }
  function addWeary(a, b, n) { var cv = civ(a); if (!cv || cv.barb || cv.cs) return; cv.weary = cv.weary || {}; cv.weary[b] = Math.max(0, (cv.weary[b] || 0) + n); }
  function wearyTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv)) return;
      S.civs.forEach(function (o) {
        if (o === cv || !isNation(o)) return;
        if (atWar(cv.id, o.id)) addWeary(cv.id, o.id, WP.perTurn);
        else if (cv.weary && cv.weary[o.id]) { cv.weary[o.id] = Math.max(0, cv.weary[o.id] * WP.fade - 0.5); if (!cv.weary[o.id]) delete cv.weary[o.id]; }
      });
    });
  }
  /* who is winning: >1 means a is ahead of b (strength, cities taken, weariness) */
  function warScore(a, b) {
    var p = militaryPower(a) / Math.max(1, militaryPower(b));
    return p * (1 + weary(b, a) / 60) / (1 + weary(a, b) / 60);
  }
  /* the terms the winner a asks of loser b, spending its war points greedily (a city first, then reparations, a border
     zone, an end to alliances with a's enemies, then gold a turn), or null if a has too few points */
  function peaceTerms(a, b) {
    if (!atWar(a, b)) return null;
    var pts = warPoints(a, b); if (pts < R.TERMS.min) return null;
    var opts = termOptions(a, b), picks = [], left = pts;
    function take(p) { if (p && p.cost <= left) { picks.push(p); left -= p.cost; return true; } return false; }
    if (citiesOf(b).length >= 3) take(opts.filter(function (o) { return o.k === 'cede'; }).sort(function (x, y) { return x.cost - y.cost; })[0]);
    var rep = opts.filter(function (o) { return o.k === 'rep'; })[0];
    if (rep && left >= R.TERMS.rep100) { var amt = Math.min(rep.amt, Math.floor(civ(b).gold * 0.3 / 50) * 50, Math.floor(left / R.TERMS.rep100) * 100); if (amt >= 50) take({ k: 'rep', amt: amt, cost: Math.ceil(amt / 100 * R.TERMS.rep100), text: amt + ' gold in reparations' }); }
    take(opts.filter(function (o) { return o.k === 'dmz'; })[0]);
    opts.filter(function (o) { return o.k === 'ally' && atWar(a, o.id); }).forEach(take);
    var g = opts.filter(function (o) { return o.k === 'gpt'; })[0];
    if (g && left >= R.TERMS.gpt * 2) { var n = Math.min(g.amt, Math.floor(left / R.TERMS.gpt)); take({ k: 'gpt', amt: n, cost: n * R.TERMS.gpt, text: n + ' gold a turn' }); }
    if (!picks.length) return null;
    var t = buildTerms(a, b, picks); t.pts = pts; return t;
  }
  /* peace with terms: b gives a the city and/or pays gold every turn */
  function acceptTerms(a, b, t) {
    if (!atWar(a, b)) return { err: 'They are not at war.' };
    if (t && t.cede) { var c = cityById(t.cede); if (c && c.civ === b && !c.b.palace) flipCity(c, a); }
    if (t && t.rep) { var paid = Math.min(t.rep, Math.max(0, civ(b).gold)); civ(b).gold -= paid; civ(a).gold += paid; }
    if (t && t.ally) t.ally.forEach(function (x) { if (allied(b, x)) breakAlliance(b, x); });
    makePeace(a, b);
    if (t && t.gpt) addDeal({ a: b, b: a, k: 'gpt', amt: t.gpt, until: S.turn + WP.gptTurns, forced: 1 });
    if (t && t.dmz) addDmz(a, b);
    if (t && (t.cede || t.gpt || t.dmz || t.rep || (t.ally && t.ally.length))) emit({ type: 'peaceterms', civ: a, other: b, text: Nm(civ(b)) + ' accepted peace on the terms of ' + nm(civ(a)) + ': ' + termText(t) + '.' });
    return { ok: 1 };
  }
  function termText(t) {
    var p = []; if (t.cede) { var c = cityById(t.cede); p.push('giving up ' + (c ? c.name : 'a city')); }
    if (t.rep) p.push(t.rep + ' gold in reparations');
    if (t.ally) t.ally.forEach(function (x) { p.push('ending their alliance with the ' + civ(x).name); }); if (t.gpt) p.push(t.gpt + ' gold a turn for ' + WP.gptTurns + ' turns'); if (t.dmz) p.push('keeping armies ' + R.DMZ.range + '+ tiles from the winner\u2019s cities for ' + R.DMZ.turns + ' turns');
    return p.join(' and ') || 'no terms';
  }

  /* ---------- defensive pacts ----------
     A pact is lighter than an alliance: for PACT.turns turns each side promises to defend the other if it is
     attacked, and nothing more. A computer leader honours it; you are asked, and breaking it is remembered.
     S.pacts = [{ a, b, until }] */
  var PC = R.PACT;
  function pactsOf(cid) { return (S.pacts || []).filter(function (p) { return p.a === cid || p.b === cid; }); }
  function hasPact(a, b) { return (S.pacts || []).some(function (p) { return (p.a === a && p.b === b) || (p.a === b && p.b === a); }); }
  function signPact(a, b) {
    if (hasPact(a, b) || atWar(a, b) || allied(a, b)) return { err: 'Not possible now.' };
    S.pacts = S.pacts || []; S.pacts.push({ a: a, b: b, until: S.turn + PC.turns });
    adjAtt(a, b, 8); adjAtt(b, a, 8);
    if (civ(a).human) whyNote(b, a, 'pact'); else whyNote(a, b, 'pact');
    emit({ type: 'pact', civ: a, other: b, quiet: !civ(a).human && !civ(b).human, text: Nm(civ(a)) + ' and ' + nm(civ(b)) + ' signed a defensive pact for ' + PC.turns + ' turns.' });
    return { ok: 1 };
  }
  function endPact(a, b, broken) {
    var had = hasPact(a, b); if (!had) return;
    S.pacts = S.pacts.filter(function (p) { return !((p.a === a && p.b === b) || (p.a === b && p.b === a)); });
    if (broken) { whyNote(a, b, 'broke'); adjAtt(b, a, -30); grieve(b, a, 20, 'broke our defensive pact'); remember(b, a, -15, 'broke their word to defend us'); witnessed(a, -4, 'broke a defensive pact', 1, b); emit({ type: 'pact', civ: a, other: b, text: Nm(civ(a)) + ' broke their defensive pact with ' + nm(civ(b)) + '.' }); }
  }
  function pactTick() {
    if (!S.pacts || !S.pacts.length) return;
    S.pacts = S.pacts.filter(function (p) {
      if (!civ(p.a).alive || !civ(p.b).alive) return false;
      if (S.turn < p.until) return true;
      emit({ type: 'pact', civ: p.a, other: p.b, quiet: !civ(p.a).human && !civ(p.b).human, text: 'The defensive pact between ' + nm(civ(p.a)) + ' and ' + nm(civ(p.b)) + ' has ended.' });
      return false;
    });
  }
  /* called when a attacks b: b's pact partners come to its defence */
  function pactCall(a, b) {
    pactsOf(b).forEach(function (p) {
      var c = p.a === b ? p.b : p.a; if (c === a || !civ(c).alive || atWar(c, a)) return;
      if (civ(c).human) pendFor({ from: b, kind: 'pactcall', vs: a }, c);
      else declareWar(c, a, b);
    });
  }

  /* ---------- coalitions against a runaway leader ----------
     When one nation pulls far ahead (close to a victory, or far ahead on score), others who do not love
     them band together: they trade less with the leader, defend each other against it, and are readier to
     go to war with it. The coalition breaks up once the leader is caught. S.coalition = { vs, members, since } */
  var CO = R.COALITION;
  function runaway() {
    var alive = S.civs.filter(function (c) { return c.alive && isNation(c); }); if (alive.length < 3 || S.turn < CO.from) return null;
    var best = null, bp = 0;
    alive.forEach(function (c) { var v = victoryOf(c); ['space', 'culture', 'diplo', 'conquest'].forEach(function (k) { if (v[k].on && v[k].p > bp) { bp = v[k].p; best = c; } }); });
    var sc = alive.map(function (c) { return [c, score(c.id)]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (bp >= CO.near) return { civ: best, why: 'near victory' };
    if (sc[0][1] > sc[1][1] * CO.scoreLead && sc[0][1] > 120) return { civ: sc[0][0], why: 'far ahead' };
    return null;
  }
  function inCoalition(cid) { return !!(S.coalition && S.coalition.members.indexOf(cid) >= 0); }
  function coalitionVs() { return S.coalition ? S.coalition.vs : null; }
  function coalitionTick() {
    if (S.turn % 5) return;
    var co = S.coalition;
    if (co) {
      var L = civ(co.vs), still = runaway();
      co.members = co.members.filter(function (m) { return civ(m).alive && !allied(m, co.vs); });
      if (!L.alive || !co.members.length || S.turn - co.since > CO.lasts || !still || still.civ.id !== co.vs) {
        emit({ type: 'coalition', civ: co.vs, text: 'The coalition against the ' + L.name + ' has broken up.' });
        S.coalition = null;
      }
      return;
    }
    var r = runaway(); if (!r) return;
    var L2 = r.civ, members = S.civs.filter(function (c) {
      return c.alive && isNation(c) && c.id !== L2.id && !c.human && c.met[L2.id] && !allied(c.id, L2.id) && masterOf(c.id) !== L2.id && att(c.id, L2.id) < 30;
    }).map(function (c) { return c.id; });
    if (members.length < 2) return;
    S.coalition = { vs: L2.id, members: members, since: S.turn, why: r.why };
    L2.coalVs = (L2.coalVs || 0) + 1;
    members.forEach(function (m) { members.forEach(function (n) { if (m !== n) adjAtt(m, n, 10); }); adjAtt(m, L2.id, -12); });
    emit({ type: 'coalition', civ: L2.id, others: members, text: 'Alarmed by the ' + L2.name + (r.why === 'near victory' ? ', who are close to winning' : ', who have pulled far ahead') + ', the ' + members.map(function (m) { return civ(m).name; }).join(', the ') + ' have formed a coalition against them.' });
    humans().forEach(function (hu) { if (hu.id !== L2.id && hu.met[L2.id]) pendFor({ from: members[0], kind: 'coalition', vs: L2.id }, hu.id); });
  }
  function joinCoalition(cid) { if (S.coalition && S.coalition.members.indexOf(cid) < 0 && cid !== S.coalition.vs) { S.coalition.members.push(cid); S.coalition.members.forEach(function (m) { if (m !== cid) { adjAtt(m, cid, 10); } }); } }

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

  /* ---------- wonders that change the map ----------
     Panama Canal: digs a channel (t.canal) from its city across the narrowest neck of land to a different sea, which
     ships may sail through (land units still walk over it). Great Wall: while it works, barbarians cannot set foot in
     its owner's land, and the renderer draws the wall along that border. Machu Picchu: must be built beside a
     mountain; it stands on that mountain (S.wonderTile), and mountains the city works give food and gold. */
  function waterBodies() {
    var c = PF.wb; if (c && c.S === S && c.n === S.tiles.length && c.t === S.turn) return c.id;
    var N = S.tiles.length, id = new Int32Array(N).fill(-1), next = 0;
    for (var i = 0; i < N; i++) {
      if (id[i] >= 0 || !T[S.tiles[i].t].water) continue;
      var st = [i]; id[i] = next;
      while (st.length) { var k = st.pop(), x = xOf(k), y = yOf(k); for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (!inb(X, Y)) continue; var n = idx(X, Y); if (id[n] < 0 && T[S.tiles[n].t].water) { id[n] = next; st.push(n); } } }
      next++;
    }
    PF.wb = { S: S, n: N, t: S.turn, id: id }; return id;
  }
  function digCanal(c) {
    var wb = waterBodies(), start = idx(c.x, c.y), mine = {};
    // the seas the city already touches
    for (var d = 0; d < 8; d++) { var X = c.x + DIR8[d][0], Y = c.y + DIR8[d][1]; if (inb(X, Y)) { var n0 = idx(X, Y); if (wb[n0] >= 0) mine[wb[n0]] = 1; } }
    // breadth-first over land (not mountains) until a tile touches another sea
    var from = {}, q = [start], seen = {}; seen[start] = 1; var goal = -1, goalSea = -1;
    for (var h = 0; h < q.length && q.length < 4000; h++) {
      var k = q[h], x = xOf(k), y = yOf(k);
      if (dist(x, y, c.x, c.y) > 12) continue;
      for (d = 0; d < 8; d++) {
        X = x + DIR8[d][0]; Y = y + DIR8[d][1]; if (!inb(X, Y)) continue;
        var n = idx(X, Y), t = S.tiles[n];
        if (wb[n] >= 0) { if (!mine[wb[n]] && k !== start) { goal = k; goalSea = wb[n]; break; } continue; }
        if (seen[n] || t.t === 'mountains' || t.t === 'glacier') continue;
        seen[n] = 1; from[n] = k; q.push(n);
      }
      if (goal >= 0) break;
    }
    if (goal < 0) return 0;
    var len = 0;
    for (var p = goal; p !== start && p != null; p = from[p]) { S.tiles[p].canal = 1; len++; }
    S.tiles[start].canal = 1;
    return len;
  }
  function gwOwner() { var w = S.wonders.greatwall; if (w == null || w < 0) return -1; var c = cmap[w]; return c && !civ(c.civ).techs.metallurgy ? c.civ : -1; }
  function barbBlocked(u, x, y) { if (!civ(u.civ).barb) return false; var o = gwOwner(); return o >= 0 && tileOwner(x, y) === o; }
  function mountainBeside(c) {
    var best = -1;
    for (var d = 0; d < 8; d++) { var X = c.x + DIR8[d][0], Y = c.y + DIR8[d][1]; if (inb(X, Y) && S.tiles[idx(X, Y)].t === 'mountains') { best = idx(X, Y); break; } }
    return best;
  }
  function mapWonderBuilt(c, w) {
    if (w === 'panama' || w === 'suez') {
      var len = digCanal(c);
      emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, text: len ? 'The ' + B[w].name + ' is open: ' + len + ' tile' + (len > 1 ? 's' : '') + ' of channel from ' + c.name + ' join two seas, and ships may now sail across.' : 'The ' + B[w].name + ' is open in ' + c.name + ', though no second sea lay close enough to dig through to.' });
    }
    if (w === 'machupicchu') { var m = mountainBeside(c); if (m >= 0) { S.wonderTile = S.wonderTile || {}; S.wonderTile.machupicchu = m; } }
  }

  /* ---------- what leaders remember ----------
     Beyond grievances (wrongs, which fade), every leader keeps a short record of what each nation has done to them
     and in front of them: gifts, help in war, cities freed or burned, nuclear weapons, broken word, honest trade.
     Each deed weighs on their opinion, fading by half every MEMORY.half turns (longer games, longer memories).
     cv.deeds[other] = [{ t, v, x }] */
  var MEM = R.MEMORY;
  function remember(a, b, v, text) {
    var A = civ(a); if (!A || !isNation(A) || !isNation(civ(b)) || a === b || !v) return;
    A.deeds = A.deeds || {}; var l = A.deeds[b] = A.deeds[b] || [];
    var last = l[l.length - 1];
    if (last && last.x === text && S.turn - last.t <= 3) { last.v = Math.max(-MEM.cap, Math.min(MEM.cap, last.v + v)); last.t = S.turn; }
    else { l.push({ t: S.turn, v: v, x: text }); if (l.length > MEM.keep) l.shift(); }
    for (var tk in turnCache) if (tk.charAt(0) === 'o') delete turnCache[tk];      // opinions are cached per turn; this changes them
  }
  /* everyone who knows b sees it: they remember too, at `share` of the weight */
  function witnessed(b, v, text, share, except) {
    S.civs.forEach(function (o) { if (isNation(o) && o.alive && o.id !== b && o.met[b] && o.id !== except) remember(o.id, b, Math.round(v * share) || (v < 0 ? -1 : 1), text); });
  }
  function deedWeight(d) { return d.v * Math.pow(0.5, (S.turn - d.t) / Math.max(10, MEM.half * paceMul())); }
  function memoryOf(a, b) {
    var l = ((civ(a).deeds || {})[b]) || [];
    return l.map(function (d) { return { v: deedWeight(d), x: d.x, t: d.t }; }).filter(function (d) { return Math.abs(d.v) >= 0.5; });
  }
  /* the remembered deeds as opinion lines: the weightiest few, and their total within the cap */
  function memoryMods(a, b) {
    var m = memoryOf(a, b); if (!m.length) return [];
    var tot = m.reduce(function (s, d) { return s + d.v; }, 0), scale = Math.abs(tot) > MEM.cap ? MEM.cap / Math.abs(tot) : 1;
    m.sort(function (p, q) { return Math.abs(q.v) - Math.abs(p.v); });
    return m.slice(0, 4).map(function (d) { return { v: Math.round(d.v * scale), k: 'memory', x: 'They remember: ' + d.x + ' (' + yearOf(d.t) + ')' }; }).filter(function (o) { return o.v; });
  }
  function deedsFromEvent(e) {
    if (e.type === 'razed' && e.civ != null && e.other != null && isNation(civ(e.civ))) {
      remember(e.other, e.civ, -20, 'burned one of our cities');
      witnessed(e.civ, -6, 'burned a city to the ground', 1, e.other);
    } else if (e.type === 'nuke' && e.civ != null && isNation(civ(e.civ))) {
      witnessed(e.civ, -15, 'used a nuclear weapon', 1, -1);
    } else if (e.type === 'liberated' && e.civ != null && e.other != null) {
      remember(e.other, e.civ, 25, 'set our people free');
    }
  }

  /* ---------- wonder races ----------
     Every wonder under way in the world: who, where, how far along and roughly how many turns are left. */
  function wonderRaces() {
    var out = [];
    S.cities.forEach(function (c) {
      if (!c.build || !B[c.build] || !B[c.build].wonder) return;
      var cost = itemCost(c.build, c.civ, c), p = Math.max(1, cityYield(c).p);
      out.push({ w: c.build, civ: c.civ, city: c.id, name: c.name, pct: Math.min(1, c.shields / Math.max(1, cost)), left: Math.max(1, Math.ceil((cost - c.shields) / p)) });
    });
    return out;
  }

  /* ---------- named regions ----------
     Mountain ranges, deserts, great forests, lakes and seas get names when the world is made. Each is shown on the
     map (in its own colour and lettering) once you have seen its heart, and your explorers announce it the first time.
     S.regions = [{ n: name, k: kind, i: anchor tile, z: size }] */
  var SYL = { a: ['Ar', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Har', 'Ith', 'Kar', 'Lor', 'Mor', 'Nar', 'Or', 'Pel', 'Qua', 'Ral', 'Sar', 'Tor', 'Ul', 'Val', 'Wen', 'Yr', 'Zan', 'Ash', 'Bri', 'Cal', 'Dun', 'Esk', 'Gry'],
              b: ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ou', 'y', 'ea'], c: ['dor', 'mar', 'len', 'thas', 'ric', 'vale', 'mont', 'wyn', 'gard', 'stan', 'mere', 'ros', 'land', 'oth', 'ia', 'ane', 'is', 'ar', 'ent', 'ost'] };
  function regionName(r, kind, size) {
    var base = SYL.a[Math.floor(r() * SYL.a.length)] + (r() < 0.55 ? SYL.b[Math.floor(r() * SYL.b.length)] : '') + SYL.c[Math.floor(r() * SYL.c.length)];
    var pick = function (l) { return l[Math.floor(r() * l.length)]; };
    switch (kind) {
      case 'mountains': return pick(['the ' + base + ' Mountains', 'the ' + base + ' Range', 'the Peaks of ' + base, 'the ' + base + ' Heights']);
      case 'desert': return pick(['the ' + base + ' Desert', 'the ' + base + ' Sands', 'the Waste of ' + base]);
      case 'forest': return pick(['the ' + base + ' Forest', base + ' Wood', 'the ' + base + ' Wilds']);
      case 'jungle': return pick(['the ' + base + ' Jungle', 'the ' + base + ' Rainforest']);
      case 'lake': return pick(['Lake ' + base, base + ' Water', base + ' Mere']);
      case 'ocean': return pick(['the ' + base + ' Ocean', 'the Great ' + base + ' Sea']);
      default: return pick(['the ' + base + ' Sea', 'the Sea of ' + base, 'the ' + base + ' Gulf']);
    }
  }
  function makeRegions(seed) {
    var N = S.tiles.length, comp = new Int32Array(N).fill(-1), out = [], r = (function (s0) { var s = s0 >>> 0 || 1; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(seed || 7);
    var groupOf = function (t) { return t.t === 'mountains' || t.t === 'hills' ? 'mountains' : t.t === 'desert' ? 'desert' : t.t === 'forest' ? 'forest' : t.t === 'jungle' ? 'jungle' : T[t.t].water ? 'water' : null; };
    var used = {};
    for (var i = 0; i < N; i++) {
      if (comp[i] >= 0) continue;
      var t0 = S.tiles[i], g = groupOf(t0); if (!g || t0.pole) continue;
      var st = [i], members = [], mtn = 0; comp[i] = out.length;
      while (st.length) {
        var k = st.pop(); members.push(k); if (S.tiles[k].t === 'mountains') mtn++;
        var x = xOf(k), y = yOf(k);
        for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (!inb(X, Y)) continue; var n = idx(X, Y); if (comp[n] < 0 && !S.tiles[n].pole && groupOf(S.tiles[n]) === g) { comp[n] = comp[i]; st.push(n); } }
      }
      var min = { mountains: 5, desert: 6, forest: 9, jungle: 9, water: 4 }[g];
      if (members.length < min || (g === 'mountains' && mtn < 2)) { out.push(null); continue; }
      if (g === 'water') {
        // a body of water: a small enclosed one is a lake; a big one is split into seas of about 260 tiles each
        var lake = members.length <= 40 && !members.some(function (m) { return S.tiles[m].deep; });
        if (lake) { out.push(region(members, 'lake')); continue; }
        var parts = Math.max(1, Math.round(members.length / 260)), seeds = [];
        for (var p = 0; p < parts; p++) seeds.push(members[Math.floor(r() * members.length)]);
        var buckets = seeds.map(function () { return []; });
        members.forEach(function (m) { var best = 0, bd = 1e9, mx = xOf(m), my = yOf(m); seeds.forEach(function (sd, si) { var dd = dist(mx, my, xOf(sd), yOf(sd)); if (dd < bd) { bd = dd; best = si; } }); buckets[best].push(m); });
        out.push(null);
        buckets.forEach(function (b) { if (b.length >= 30) out.push(region(b, b.length >= 380 ? 'ocean' : 'sea')); });
        continue;
      }
      out.push(region(members, g));
    }
    function region(members, kind) {
      // the anchor: the member nearest the middle of the group
      var sx = 0, sy = 0; members.forEach(function (m) { sx += xOf(m); sy += yOf(m); }); sx /= members.length; sy /= members.length;
      var a = members[0], ad = 1e9; members.forEach(function (m) { var dd = Math.abs(xOf(m) - sx) + Math.abs(yOf(m) - sy); if (dd < ad) { ad = dd; a = m; } });
      var nm; for (var tries = 0; tries < 8; tries++) { nm = regionName(r, kind, members.length); if (!used[nm]) break; }
      used[nm] = 1;
      return { n: nm, k: kind, i: a, z: members.length };
    }
    S.regions = out.filter(Boolean);
  }
  function regionTick() {
    if (!S.regions) return;
    S.civs.forEach(function (cv) {
      if (!cv.human || !cv.alive || !cv.explored) return;
      var seen = cv.regSeen = cv.regSeen || {}, news = [];
      S.regions.forEach(function (rg, ri) { if (!seen[ri] && cv.explored[rg.i]) { seen[ri] = 1; if (S.turn > 1) news.push(rg); } });
      if (news.length === 1) emit({ type: 'info', civ: cv.id, x: xOf(news[0].i), y: yOf(news[0].i), text: 'Your explorers have charted ' + news[0].n + '.' });
      else if (news.length > 1) emit({ type: 'info', civ: cv.id, x: xOf(news[0].i), y: yOf(news[0].i), text: 'Your explorers have charted ' + news.slice(0, -1).map(function (q) { return q.n; }).join(', ') + ' and ' + news[news.length - 1].n + '.' });
    });
  }

  /* ---------- scars of war (shown on the map; no effect on play) ----------
     A captured city smokes for a few turns, a razed one leaves smoking ruins, and battlefields stay scorched a while.
     S.scars = [{ x, y, k: 'burn' | 'ruin' | 'battle', t, until }] */
  function scar(x, y, k, turns) {
    if (x == null || y == null) return;
    S.scars = (S.scars || []).filter(function (q) { return q.until > S.turn && !(q.x === x && q.y === y && q.k === k); });
    S.scars.push({ x: x, y: y, k: k, t: S.turn, until: S.turn + turns });
    if (S.scars.length > 160) S.scars.shift();
  }
  function scarsFromEvent(e) {
    if (e.type === 'captured' || e.type === 'sacked') scar(e.x, e.y, 'burn', 3);
    else if (e.type === 'razed') scar(e.x, e.y, 'ruin', 12);
    else if (e.type === 'combat' && !e.ranged) scar(e.x, e.y, 'battle', 4);
  }
  /* ---------- the living world ----------
     Strategic resources that run out and turn up elsewhere, spring floods along rivers, each nation's historic
     moment, a record of why rivals went to war or made peace, and the World Congress's lobbying and relief fund. */
  var DEP = R.DEPLETE, FLD = R.FLOODS;

  /* a name for where a tile is: the nearest named region, or the nearest city */
  function placeName(x, y) {
    var best = null, bd = 8;
    (S.regions || []).forEach(function (rg) { var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    if (best) return 'the ' + best.n.replace(/^the /i, '');
    var c = S.cities.slice().sort(function (a, b) { return dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y); })[0];
    return c ? 'the land near ' + c.name : 'a distant land';
  }

  /* ---------- resources that run out ---------- */
  function depleteLife(k) { return DEP.life[k] ? Math.max(30, Math.round(DEP.life[k] * paceMul())) : 0; }
  function depleteLeft(i) { var t = S.tiles[i], L = t && t.sp ? depleteLife(t.sp) : 0; return L ? Math.max(0, L - (t.use || 0)) : null; }
  function depleteTick() {
    var changed = false;
    S.cities.forEach(function (c) {
      var cv = civ(c.civ);
      c.worked.forEach(function (i) {
        var t = S.tiles[i], L = t.sp ? depleteLife(t.sp) : 0; if (!L) return;
        t.use = (t.use || 0) + 1;
        var nm0 = R.SPECIALS[t.sp].name;
        if (t.use === Math.round(L * DEP.warn)) emit({ type: 'info', civ: c.civ, quiet: !cv.human, x: xOf(i), y: yOf(i), text: 'The ' + nm0 + ' near ' + c.name + ' is running low: about ' + (L - t.use) + ' more turns of work.' });
        if (t.use >= L) {
          var k = t.sp; t.sp = null; t.use = 0; changed = true;
          S.redep = S.redep || []; S.redep.push({ k: k, at: S.turn + DEP.refind, from: i });
          emit({ type: 'depleted', civ: c.civ, x: xOf(i), y: yOf(i), text: 'The ' + nm0 + ' near ' + c.name + ' is worked out. Prospectors are searching for more.' });
        }
      });
    });
    if (S.redep && S.redep.length) S.redep = S.redep.filter(function (q) { if (S.turn < q.at) return true; if (placeDeposit(q.k, q.from)) changed = true; return false; });
    if (changed) { S.resGen = (S.resGen || 0) + 1; turnCache = { S: null }; }
  }
  function placeDeposit(k, from) {
    var sp = R.SPECIALS[k], fx0 = xOf(from), fy0 = yOf(from), cands = [];
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i], x = xOf(i), y = yOf(i);
      if (t.sp || t.pole || t.canal || sp.on.indexOf(t.t) < 0 || cmap[t.own] && cmap[t.own].x === x && cmap[t.own].y === y) continue;
      if (dist(x, y, fx0, fy0) < 6) continue;
      cands.push(i);
    }
    if (!cands.length) return false;
    var i0 = cands[Math.floor(Math.random() * cands.length)], x0 = xOf(i0), y0 = yOf(i0);
    S.tiles[i0].sp = k; S.tiles[i0].use = 0;
    var where = placeName(x0, y0);
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive || (sp.reveal && !cv.techs[sp.reveal])) return;
      emit({ type: 'info', civ: cv.id, quiet: !cv.human, x: cv.explored && !cv.explored[i0] ? null : x0, y: cv.explored && !cv.explored[i0] ? null : y0, text: 'Prospectors report new ' + sp.name.toLowerCase() + ' deposits in ' + where + '.' });
    });
    return true;
  }

  /* ---------- spring floods ---------- */
  function seasonAt(x, y) { var s = Math.floor(S.turn / 2) % 4; return latOf(x, y) < 0 ? s : (s + 2) % 4; }   // 0 spring
  function flooded(t) { return !!(t.flood && t.flood > S.turn); }
  function floodTick() {
    if (S.turn < FLD.startTurn || S.turn % 2) return;
    S.cities.forEach(function (c) {
      if (seasonAt(c.x, c.y) !== 0) return;
      var riv = [];
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var x = c.x + dx, y = c.y + dy; if (!inb(x, y)) continue;
        var t = tile(x, y); if (t.river && !T[t.t].water && t.t !== 'mountains' && t.t !== 'hills' && !(t.own === c.id && x === c.x && y === c.y)) riv.push(idx(x, y));
      }
      if (riv.length < FLD.rivers || riv.every(function (i) { return flooded(S.tiles[i]); }) || Math.random() >= FLD.chance) return;
      var safe = hasB(c, 'floodbarrier') || hasWonder(c.civ, 'hoover') || hasWonder(c.civ, 'threegorges'), lost = 0;
      riv.forEach(function (i) { var t = S.tiles[i]; t.flood = S.turn + 2; if (!safe && t.farm && Math.random() < FLD.damage) { t.farm = 0; lost++; } });
      var cv = civ(c.civ);
      // now and then (more often as the climate warms) the river bursts into the city itself: a great flood
      var onRiver = tile(c.x, c.y).river || DIR8.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return inb(X, Y) && tile(X, Y).river; });
      if (onRiver && !safe && S.events !== 'off' && Math.random() < (FLD.great + FLD.greatClimate * (S.cstage || 0)) * (S.events === 'few' ? 0.5 : S.events === 'many' ? 1.6 : 1)) {
        c.food = Math.floor(c.food / 2); var drown = c.size > 4 && Math.random() < 0.4; if (drown) { c.size--; assign(c); }
        c.silt = S.turn + 15;
        emit({ type: 'flood', civ: c.civ, quiet: !cv.human, x: c.x, y: c.y, city: c.id, text: 'A great flood! The river burst its banks at ' + c.name + ': half the stored food was lost' + (drown ? ' and the city shrank' : '') + (lost ? ', and ' + lost + ' farm' + (lost > 1 ? 's were' : ' was') + ' washed away' : '') + '. The silt left behind will feed the fields: +2 food for 15 turns.' });
        return;
      }
      emit({ type: 'flood', civ: c.civ, quiet: !cv.human, x: c.x, y: c.y, text: 'The spring flood spreads over the fields near ' + c.name + ': +1 food on ' + riv.length + ' river tiles this spring' + (lost ? ', but it washed away ' + lost + ' farm' + (lost > 1 ? 's' : '') + '.' : '.') });
    });
  }

  /* ---------- historic moments ---------- */
  function histProgress(cv, h) {
    switch (h.cond) {
      case 'cities': return citiesOf(cv.id).length;
      case 'wonders': return wonderCount(cv.id);
      case 'techs': return Object.keys(cv.techs).length;
      case 'gold': return cv.gold;
      case 'culture': return Math.floor(cv.culture || 0);
      case 'ships': return unitsOf(cv.id).filter(function (u) { return isShip(u) && isMil(u); }).length;
      case 'captured': return cv.takenN || 0;
      case 'size': return citiesOf(cv.id).reduce(function (m, c) { return Math.max(m, c.size); }, 0);
      case 'routes': return citiesOf(cv.id).reduce(function (s0, c) { return s0 + (c.routes || []).length; }, 0);
      case 'great': return cv.gpn || 0;
      case 'followers': { var rel = (S.rels || []).filter(function (r) { return r.founder === cv.id; })[0]; return rel ? S.cities.filter(function (c) { return c.rel === rel.id; }).length : 0; }
    }
    return 0;
  }
  var HIST_UNIT = { cities: 'cities', wonders: 'wonders', techs: 'technologies', gold: 'gold in the treasury', culture: 'culture', ships: 'warships', captured: 'cities captured', size: 'citizens in one city', routes: 'trade routes', great: 'great people', followers: 'cities following your religion' };
  function historicOf(cid) {
    var cv = civ(cid), h = cv && R.HISTORIC[cv.name]; if (!h) return null;
    return { name: h.name, text: h.text, cond: h.cond, n: h.n, unit: HIST_UNIT[h.cond], have: histProgress(cv, h), done: cv.hist0 || null };
  }
  function historicTick() {
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive || cv.hist0) return;
      var h = R.HISTORIC[cv.name]; if (!h || histProgress(cv, h) < h.n) return;
      cv.hist0 = S.turn;
      startGolden(cv, Math.max(4, Math.round(R.HISTORIC_TURNS * paceMul())));
      emit({ type: 'historic', civ: cv.id, name: h.name, flavour: h.text, text: 'History is made: ' + h.name + ' of the ' + cv.name + '. ' + h.text });
    });
  }

  /* ---------- why rivals act ----------
     S.why: [{ t, a, b, act: 'war'|'peace'|'pact'|'alliance'|'broke', r: [{ x, h }] }]; h marks a reason from a
     hidden agenda, which only shows once the viewer knows that leader's agenda. */
  var whyHint0 = null;
  function whyHint(text) { whyHint0 = { x: text, t: S.turn }; }
  function whyNote(a, b, act, extra) {
    var A = civ(a), Bc = civ(b);
    if (whyHint0 && act === 'war') { if (whyHint0.t === S.turn) extra = extra || whyHint0.x; whyHint0 = null; }
    if (!A || !Bc || !isNation(A) || !isNation(Bc) || A.human) return;
    var r = [], push = function (x, h) { if (x && r.length < 5 && !r.some(function (q) { return q.x === x; })) r.push({ x: x, h: h ? 1 : 0 }); };
    if (extra) push(extra);
    var ratio = milPow(a) / Math.max(1, milPow(b));
    if (act === 'war') {
      if (A.wp && A.wp.t === b && cmap[A.wp.city]) push('they had been gathering an army to take ' + cmap[A.wp.city].name);
      if (inCoalition(a) && coalitionVs() === b) push('they belong to the coalition against the ' + Bc.name);
      if (emergencyVs(a, b)) push('the world called for action against the ' + Bc.name);
      if (condemned(b)) push('the World Congress condemned the ' + Bc.name);
      if (grievances(a, b) >= GR.justify) push('they had grievances against the ' + Bc.name + ' (' + grievances(a, b) + ')');
      if (ratio >= 1.3) push('their army was ' + (Math.round(ratio * 10) / 10) + ' times as strong');
    } else if (act === 'peace') {
      if (weary(a, b) >= 10) push('their people were tired of the war');
      if (ratio < 0.8) push('they were losing');
      else if (ratio > 1.4) push('they had won what they wanted');
    } else if (act === 'broke') {
      if (ratio > 1.3) push('they no longer needed the ' + Bc.name);
    }
    var mods = opinionMods(a, b).filter(function (q) { return act === 'war' || act === 'broke' ? q.v < 0 : q.v > 0; })
      .sort(function (p, q) { return Math.abs(q.v) - Math.abs(p.v); });
    mods.slice(0, 2).forEach(function (q) { if (q.k === 'grievance' || q.k === 'congress') return; push(phraseMod(q, Bc), q.k === 'hidden'); });
    if (!r.length) push(act === 'war' ? 'they saw an opportunity' : 'it suited them');
    S.why = S.why || []; S.why.push({ t: S.turn, a: a, b: b, act: act, r: r });
    if (S.why.length > 200) S.why.shift();
  }
  /* opinion lines are written to the player ("Big Stick Policy: is a warmonger"); turn them into a reason about b */
  function plural(rest) {
    var w = rest.split(' '), v = w[0];
    w[0] = v === 'is' ? 'are' : v === 'has' ? 'have' : v === 'was' ? 'were' : /ies$/.test(v) ? v.replace(/ies$/, 'y') : /(ss|sh|ch|x)es$/.test(v) ? v.replace(/es$/, '') : /s$/.test(v) && !/ss$/.test(v) ? v.replace(/s$/, '') : v;
    return w.join(' ');
  }
  function phraseMod(q, Bc) {
    var who = Bc.human ? 'you' : 'the ' + Bc.name, m = /^(.*?):\s*(.*)$/.exec(q.x || '');
    if (q.k === 'agenda' || q.k === 'hidden') {
      if (!m) return q.x;
      var nm0 = m[1].replace(/\s*\(hidden agenda\)/, '');
      return 'their ' + (q.k === 'hidden' ? 'hidden ' : '') + 'agenda, ' + nm0 + ': ' + who + ' ' + plural(m[2]);
    }
    if (q.k === 'memory' && m) return 'they remember that ' + who + ' ' + m[2].replace(/\s*\([^)]*\)\s*$/, '');
    var x = q.x || '';
    return Bc.human ? x : x.replace(/\byou\b/g, who).replace(/\byour\b/g, who + '\u2019s');
  }
  function whyFor(viewer, n) {
    var V = civ(viewer);
    return (S.why || []).filter(function (w) { return (w.a === viewer || V.met[w.a]) && (w.b === viewer || V.met[w.b]); }).slice(-(n || 40)).reverse()
      .map(function (w) { return { t: w.t, a: w.a, b: w.b, act: w.act, r: w.r.map(function (q) { return q.h && !agendaKnown(w.a, viewer) ? 'a reason they keep to themselves' : q.x; }) }; });
  }

  /* ---------- the World Congress: the ceasefire, the relief fund and lobbying ---------- */
  function ceasefireOn() { return !!(S.wc && wcActive('ceasefire').length); }
  function ceasefireBlocks(a, b) { return ceasefireOn() && isNation(civ(b)) && !justified(a, b); }
  function reliefTick() {
    if (!S.wc || !wcActive('relief').length) return;
    var ns = S.civs.filter(function (o) { return isNation(o) && o.alive; }).sort(function (p, q) { return q.gold - p.gold; });
    var k = Math.min(3, Math.floor(ns.length / 2)); if (k < 1) return;
    var pot = 0; ns.slice(0, k).forEach(function (o) { var g = Math.min(2, o.gold); o.gold -= g; pot += g; });
    var poor = ns.slice(-k); poor.forEach(function (o, i) { o.gold += Math.floor(pot / k) + (i < pot % k ? 1 : 0); });
  }
  /* each delegation's leaning is settled once per session, so the forecast, the price of lobbying and the vote agree */
  function wcLean(o, r, ri, sess) {
    sess = sess || S.wc && S.wc.sess; if (!sess) return AI.congressVote(o, r);
    sess.sc = sess.sc || {}; var k = ri + ':' + o.id;
    if (sess.sc[k] == null) sess.sc[k] = AI.congressVote(o, r);
    return sess.sc[k];
  }
  function congressForecast(ri) {
    var sess = S.wc && S.wc.sess, r = sess && sess.res[ri]; if (!r) return [];
    var lob = (sess.lobby || {})[ri] || {};
    return S.civs.filter(function (o) { return isNation(o) && o.alive && !o.human; }).map(function (o) {
      var s = wcLean(o, r, ri), v = lob[o.id] || (s > 0.5 ? 'yes' : s < -0.5 ? 'no' : null);
      return { civ: o.id, d: delegates(o.id), s: s, v: v, lobbied: !!lob[o.id] };
    });
  }
  function lobbyCost(ri, cid, want, by) {
    var sess = S.wc && S.wc.sess, r = sess && sess.res[ri], o = civ(cid);
    if (!r || !o || !isNation(o)) return { err: 'There is no vote to lobby for.' };
    if (r.target === cid) return { err: 'The ' + o.name + ' will not vote on a resolution about themselves.' };
    if (atWar(cid, by)) return { err: 'The ' + o.name + ' will not listen to an enemy.' };
    if (att(cid, by) < -25) return { err: 'The ' + o.name + ' dislike you too much to listen.' };
    var s = wcLean(o, r, ri), against = want === 'yes' ? -s : s;
    if (against > 4) return { err: 'The ' + o.name + ' feel too strongly about this.' };
    var cost = Math.round((15 + 10 * eraOf(civ(by))) * delegates(cid) * (1 + Math.max(0, against) / 3));
    return { cost: cost };
  }
  function lobby(ri, cid, want, by) {
    var lc = lobbyCost(ri, cid, want, by); if (lc.err) return lc;
    if (civ(by).gold < lc.cost) return { err: 'Not enough gold.' };
    civ(by).gold -= lc.cost; civ(cid).gold += lc.cost;
    var sess = S.wc.sess; sess.lobby = sess.lobby || {}; sess.lobby[ri] = sess.lobby[ri] || {}; sess.lobby[ri][cid] = want;
    return { ok: 1, cost: lc.cost };
  }

  function livingWorldTick() { depleteTick(); floodTick(); historicTick(); reliefTick(); admiralHeal(); }
  function livingFromEvent(e) {
    if (e.type === 'captured' && e.civ != null && civ(e.civ) && isNation(civ(e.civ))) civ(e.civ).takenN = (civ(e.civ).takenN || 0) + 1;
  }
  /* ---------- Great Admirals, famous battles and the age of leaders ----------
     cv.gap / cv.gan: Great Admiral points and how many have been born. S.battles: fights still being counted;
     S.famous: [{ x, y, name, t0, t1, n, sides: { civ: losses }, by }] battles big enough to be remembered. */
  var GA = R.GA, BT = R.BATTLES;
  function gaNeed(cv) { return Math.round(GA.base * Math.pow(GA.growth, cv.gan || 0)); }
  function admirals() { return S.units.filter(function (v) { return v.type === 'gadmiral'; }); }
  function admiralNear(u) {
    if (!isShip(u) || u.type === 'gadmiral') return null;
    var l = admirals();
    for (var i = 0; i < l.length; i++) if (l[i].civ === u.civ && dist(l[i].x, l[i].y, u.x, u.y) <= GA.auraR) return l[i];
    return null;
  }
  function seaXp(u, n) {
    var cv = civ(u.civ); if (!isNation(cv)) return;
    cv.gap = (cv.gap || 0) + n;
    if (cv.gap >= gaNeed(cv)) bornAdmiral(cv, u);
  }
  function bornAdmiral(cv, at) {
    var x = at.x, y = at.y;
    if (!isWater(x, y) && !cityAt(x, y)) return;
    var g = addUnit(cv.id, 'gadmiral', x, y);
    cv.gan = (cv.gan || 0) + 1; cv.gap = 0;
    var used = {}; admirals().forEach(function (v) { if (v.gname) used[v.gname] = 1; });
    var pool = R.GG_NAMES.filter(function (n) { return !used[n]; }); if (!pool.length) pool = R.GG_NAMES;
    g.gname = pool[Math.floor(Math.random() * pool.length)]; g.nick = 'Admiral ' + g.gname; g.born = S.turn;
    emit({ type: 'great', civ: cv.id, unit: g.id, x: x, y: y, quiet: !cv.human, text: 'A Great Admiral has risen in the fleet of the ' + cv.name + ': ' + g.nick + '. Ships near the admiral fight harder and heal faster.' });
  }
  /* ships near an admiral mend faster */
  function admiralHeal() {
    var l = admirals(); if (!l.length) return;
    S.units.forEach(function (u) {
      if (u.hp >= 10 || !isShip(u)) return;
      if (admiralNear(u)) u.hp = Math.min(10, u.hp + GA.heal);
    });
  }
  /* the best warship a nation can build now */
  function bestWarship(cid) {
    var cv = civ(cid), have = resOf(cid), best = null;
    Object.keys(U).forEach(function (k) {
      var ut = U[k];
      if (ut.kind !== 'ship' || !(ut.a > 0) || ut.nuke || ut.tech === 'nobuild' || !cv.techs[ut.tech]) return;
      if (ut.civ && !uniqMine(cid, k)) return;
      if (ut.res && !have[ut.res]) return;
      if (!best || ut.a + ut.d > U[best].a + U[best].d) best = k;
    });
    return best;
  }
  function raiseFleet(u) {
    var k = bestWarship(u.civ); if (!k) return { err: 'Your shipwrights cannot build a warship yet.' };
    var x = u.x, y = u.y;
    if (!isWater(x, y)) {
      var spot = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!spot && inb(X, Y) && isWater(X, Y)) spot = [X, Y]; });
      if (!cityAt(x, y) && !spot) return { err: 'The admiral must be at sea or in a coastal city.' };
    }
    for (var i = 0; i < GA.fleet; i++) { var s = addUnit(u.civ, k, x, y); s.vet = 1; s.mv = 0; }
    return { ok: 1, k: k };
  }
  function voyage(u) {
    var cv = civ(u.civ), era = eraOf(cv), n = 0;
    if (cv.explored) {
      for (var dy = -14; dy <= 14; dy++) for (var dx = -14; dx <= 14; dx++) {
        var x = u.x + dx, y = u.y + dy; if (!inb(x, y) || dx * dx + dy * dy > 196) continue;
        var i = idx(x, y); if (!cv.explored[i]) { cv.explored[i] = 1; n++; }
      }
    }
    var gold = 60 + 40 * era, cul = 100 + 80 * era;
    cv.gold += gold; cv.culture = (cv.culture || 0) + cul;
    var cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0]; if (cap) cap.cul = (cap.cul || 0) + cul;
    return { gold: gold, cul: cul, seen: n };
  }

  /* ---------- famous battles ---------- */
  function battleName(x, y) {
    var c = S.cities.slice().sort(function (a, b) { return dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y); })[0];
    if (c && dist(x, y, c.x, c.y) <= 4) return 'Battle of ' + c.name;
    var best = null, bd = 6;
    (S.regions || []).forEach(function (rg) { var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    if (best) return 'Battle of the ' + best.n.replace(/^the /i, '');
    return c ? 'Battle near ' + c.name : 'A great battle';
  }
  function battleFromEvent(e) {
    if (e.x == null || e.civ == null || e.other == null) return;
    if (!civ(e.civ) || !civ(e.other) || civ(e.civ).barb || civ(e.other).barb) return;
    S.battles = (S.battles || []).filter(function (b) { return S.turn - b.t1 <= BT.gap; });
    var b = S.battles.filter(function (q) { return dist(q.x, q.y, e.x, e.y) <= BT.r && (q.sides[e.civ] != null || q.sides[e.other] != null); })[0];
    if (!b) { b = { x: e.x, y: e.y, t0: S.turn, t1: S.turn, n: 0, sides: {}, by: {} }; S.battles.push(b); }
    b.n++; b.t1 = S.turn;
    b.sides[e.civ] = (b.sides[e.civ] || 0) + (e.win ? 0 : 1);            // units lost: the loser of each fight
    b.sides[e.other] = (b.sides[e.other] || 0) + (e.win && !e.ranged ? 1 : 0);
    b.by[e.civ] = (b.by[e.civ] || 0) + 1;
    if (b.n >= BT.clashes && !b.famous) {
      // the centre of the fighting is the tile where it started; name it once it is big enough
      b.famous = 1; b.name = battleName(b.x, b.y);
      S.famous = S.famous || [];
      if (S.famous.some(function (f) { return f.name === b.name && S.turn - f.t1 < 40; })) b.name = 'Second ' + b.name;
      S.famous.push(b);
      emit({ type: 'battle', civ: e.civ, other: e.other, x: b.x, y: b.y, text: 'The ' + b.name + ' will be remembered: ' + civ(e.civ).name + ' against ' + civ(e.other).name + '.' });
      var sd = Object.keys(b.sides).map(Number).sort(function (p, q) { return b.sides[p] - b.sides[q]; });
      if (sd.length > 1 && b.sides[sd[0]] < b.sides[sd[1]]) triumph(sd[0], 'the ' + b.name.replace(/^Second /, 'Second '));
    }
  }
  function famousAt(x, y) { return (S.famous || []).filter(function (f) { return f.x === x && f.y === y; })[0] || null; }
  function famousReport(f) {
    var ids = Object.keys(f.sides).map(Number), lines = ids.map(function (id) { return { civ: id, name: civ(id).name, lost: f.sides[id], attacks: f.by[id] || 0 }; });
    lines.sort(function (a, b) { return a.lost - b.lost; });
    var victor = lines.length > 1 && lines[0].lost < lines[1].lost ? lines[0] : null;
    return { name: f.name, from: f.t0, to: f.t1, clashes: f.n, sides: lines, victor: victor };
  }

  /* ---------- the age of leaders ----------
     A leader's look ages over the reign: 0 young, 1 seasoned, 2 grey at the temples, 3 old. */
  function leaderAge(cid) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return 0;
    var span = Math.max(40, maxTurns()), held = S.turn - (cv.reignAt || 0);
    return held < span * 0.12 ? 0 : held < span * 0.3 ? 1 : held < span * 0.55 ? 2 : 3;
  }
  function leaderAgeByName(name) {
    if (!S) return 0;
    var cv = S.civs.filter(function (k) { return k.name === name && isNation(k); })[0];
    return cv ? leaderAge(cv.id) : 0;
  }
  /* ---------- weather that matters ----------
     The storm fronts drawn on the map come from here, so what you see is what happens: a storm at sea batters ships
     in the open water (not in port), and a blizzard slows land units caught in it. A turn ahead, the player is told
     which of their units are in the path of the coming weather. The rule 'weather' (Advanced setup) turns the
     effects off; the clouds still drift by. */
  function wxLcg(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  var wxCache = { t: null, S: null, v: null };
  function weatherFronts(turn) {
    if (turn == null) turn = S.turn;
    if (wxCache.t === turn && wxCache.S === S) return wxCache.v;
    var ep = Math.floor(turn / 6), r = wxLcg((ep * 9301 + (S.seed || 7) * 49297) % 2147483646 + 1), v = [], sea = Math.floor(turn / 2) % 4;
    var n = Math.max(3, Math.round(S.tiles.length / 380));
    var wind = [(r() - 0.5) * 1.6 + 0.9, (r() - 0.5) * 1.6 - 0.4];     // tiles per turn, mostly from the west
    for (var k = 0; k < n; k++) {
      var ti = Math.floor(r() * S.tiles.length), x0 = xOf(ti), y0 = yOf(ti), age = turn - ep * 6;
      var x = Math.round(x0 + wind[0] * age), y = Math.round(y0 + wind[1] * age);
      if (!inb(x, y)) { x = x0; y = y0; }
      var cx = canon(x, y); x = cx[0]; y = cx[1];
      var t = tile(x, y); if (!t) continue;
      var lat0 = latOf(x, y), lat = Math.abs(lat0), s = lat0 < 0 ? sea : (sea + 2) % 4, water = T[t.t].water, roll = r();
      var kind = water ? (roll < 0.55 ? 'storm' : 'rain') : t.t === 'desert' ? (s === 1 || roll < 0.4 ? 'sand' : null) : (s === 3 && lat > 0.38) || lat > 0.7 ? 'snow' : roll < 0.22 ? 'fog' : 'rain';
      if (!kind) continue;
      v.push({ x: x, y: y, kind: kind, rx: 3 + r() * (kind === 'storm' ? 5 : 4), ry: 2 + r() * 3, ph: r() * 1000, wind: wind });
    }
    if (turn === S.turn) wxCache = { t: turn, S: S, v: v };
    return v;
  }
  function inFront(f, x, y) {
    var dx = x - f.x, dy = y - f.y;
    if (TP.band) { var k = Math.round((dy - dx) / (2 * TP.w)); dx += k * TP.w; dy -= k * TP.w; }    // the globe wraps east to west
    return (dx * dx) / (f.rx * f.rx) + (dy * dy) / (f.ry * f.ry) <= 1;
  }
  function weatherAt(x, y, turn) {
    var fs = weatherFronts(turn);
    for (var i = 0; i < fs.length; i++) if ((fs[i].kind === 'storm' || fs[i].kind === 'snow') && inFront(fs[i], x, y)) return fs[i];
    return null;
  }
  function stormHits(u, f) { return f && f.kind === 'storm' && !fx(u.civ).weatherProof && isShip(u) && isWater(u.x, u.y) && !cityAt(u.x, u.y); }
  function blizzardHits(u, f) { return f && f.kind === 'snow' && !fx(u.civ).weatherProof && !isShip(u) && !isAir(u) && !u.on && !isWater(u.x, u.y) && !cityAt(u.x, u.y); }
  function weatherTick() {
    if (!opt('weather')) return;
    var hurt = {}, slowed = {};
    S.units.forEach(function (u) {
      var f = weatherAt(u.x, u.y); if (!f) return;
      if (stormHits(u, f)) {
        var dmg = U[u.type].coast || /trireme|longship|galley/.test(u.type) ? WX0.stormOld : WX0.storm;
        u.hp = Math.max(1, u.hp - dmg); (hurt[u.civ] = hurt[u.civ] || []).push(u);
      } else if (blizzardHits(u, f)) {
        u.chill = S.turn; u.mv = Math.min(u.mv, fullMv(u)); (slowed[u.civ] = slowed[u.civ] || []).push(u);
      }
    });
    Object.keys(hurt).forEach(function (cid) { var l = hurt[cid], cv = civ(+cid); if (cv && cv.human) emit({ type: 'weather', civ: +cid, x: l[0].x, y: l[0].y, text: 'A storm at sea battered ' + l.length + ' of your ship' + (l.length > 1 ? 's' : '') + ' (-' + WX0.storm + ' health or more). Ships in port are safe.' }); });
    Object.keys(slowed).forEach(function (cid) { var l = slowed[cid], cv = civ(+cid); if (cv && cv.human) emit({ type: 'weather', civ: +cid, x: l[0].x, y: l[0].y, text: 'A blizzard slows ' + l.length + ' of your unit' + (l.length > 1 ? 's' : '') + ': one move less this turn.' }); });
    // the forecast: who is in the path of next turn's weather
    S.civs.forEach(function (cv) {
      if (!cv.human || !cv.alive) return;
      var ships = [], land = [];
      unitsOf(cv.id).forEach(function (u) { var f = weatherAt(u.x, u.y, S.turn + 1); if (stormHits(u, f)) ships.push(u); else if (blizzardHits(u, f)) land.push(u); });
      if (ships.length) emit({ type: 'weather', civ: cv.id, x: ships[0].x, y: ships[0].y, text: 'Storm warning: next turn a storm will cross the sea where ' + ships.length + ' of your ship' + (ships.length > 1 ? 's are' : ' is') + '. Sail to port or out of its path.' });
      if (land.length) emit({ type: 'weather', civ: cv.id, x: land[0].x, y: land[0].y, text: 'Blizzard warning: ' + land.length + ' of your unit' + (land.length > 1 ? 's' : '') + ' will be caught in snow next turn and move one tile less.' });
    });
  }
  var WX0 = R.WEATHER;

  /* ---------- pirates ----------
     From the age of seafaring, pirate coves appear on lonely coasts. Each sends out pirate ships that rob trade routes
     at sea, raid farms and mines along the shore, and attack weak ships. A land unit that takes a cove wins a rich
     reward. The rule 'pirates' (Advanced setup) turns them off. */
  var PIR = R.PIRATES;
  function pirateShipType(era) { return PIR.ships[Math.min(PIR.ships.length - 1, era)]; }
  function coves() { return (S.camps || []).filter(function (i) { return S.tiles[i].cove; }); }
  function pirateTick() {
    if (!opt('pirates') || S.barb == null || S.turn < PIR.start) return;
    if (!S.civs.some(function (cv) { return isNation(cv) && cv.alive && cv.techs[PIR.tech]; })) return;
    var era = worldEra(), want = Math.max(1, Math.round(S.tiles.length / PIR.tilesPerCove));
    var human = S.civs.filter(function (c) { return c.human; })[0], hv = human ? visibility(human.id).vis : null;
    // a new cove now and then
    if (coves().length < want && S.turn % PIR.every === 0) {
      for (var tries = 0; tries < 200; tries++) {
        var i = Math.floor(Math.random() * S.tiles.length), x = xOf(i), y = yOf(i), t = S.tiles[i];
        if (T[t.t].water || t.pole || t.own >= 0 || t.camp || t.hut || t.nw || t.t === 'mountains' || t.t === 'glacier' || unitsAt(x, y).length) continue;
        if (hv && hv[i]) continue;
        if (!DIR8.some(function (d) { return inb(x + d[0], y + d[1]) && isWater(x + d[0], y + d[1]); })) continue;
        if (S.cities.some(function (c) { return dist(c.x, c.y, x, y) < PIR.minDist; })) continue;
        t.camp = 1; t.cove = 1; t.cn = S.turn + 3; S.camps = (S.camps || []).concat([i]);
        var g = addUnit(S.barb, CAMP_DEF[barbEra(x, y)], x, y); g.camp = 1; g.fort = 1;
        break;
      }
    }
    // each cove sends out its ships
    coves().forEach(function (ci) {
      var t = S.tiles[ci], x = xOf(ci), y = yOf(ci);
      if (S.turn < (t.cn || 0)) return;
      t.cn = S.turn + PIR.sail + Math.floor(Math.random() * 6);
      var out = S.units.filter(function (u) { return u.pirate && u.from === ci; }).length; if (out >= PIR.perCove) return;
      var spot = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!spot && inb(X, Y) && isWater(X, Y) && !unitsAt(X, Y).length) spot = [X, Y]; });
      if (!spot) return;
      var sh = addUnit(S.barb, pirateShipType(Math.max(0, worldEra() - 1)), spot[0], spot[1]); sh.pirate = 1; sh.from = ci;
      var near = S.cities.slice().sort(function (a, b) { return dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y); })[0];
      if (near && dist(near.x, near.y, x, y) <= 10) emit({ type: 'barbs', civ: S.barb, other: near.civ, x: spot[0], y: spot[1], text: 'Pirates have put to sea near ' + near.name + '!' });
    });
  }
  /* a water tile on a trade route near u that pirates could sit on */
  function seaRouteNear(u, r) {
    var m = routeTiles(), best = -1, bd = r + 1;
    for (var k in m) { var i = +k, x = xOf(i), y = yOf(i); if (!isWater(x, y)) continue; var d = dist(x, y, u.x, u.y); if (d < bd && !unitsAt(x, y).some(function (v) { return v !== u; })) { best = i; bd = d; } }
    return best;
  }
  /* a farm or mine on the shore next to u's tile, owned by a nation */
  function shoreLoot(u, r) {
    var best = null, bd = r + 1;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var x = u.x + dx, y = u.y + dy; if (!inb(x, y) || isWater(x, y) || cityAt(x, y)) continue;
      var t = tile(x, y); if (!(t.farm || t.mine) || t.own < 0) continue;
      var c = cmap[t.own]; if (!c || !isNation(civ(c.civ))) continue;
      var sea = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!sea && inb(X, Y) && isWater(X, Y) && !cityAt(X, Y)) sea = [X, Y]; });
      if (!sea) continue;
      var dd = dist(x, y, u.x, u.y); if (dd < bd) { bd = dd; best = { x: x, y: y, sea: sea, c: c }; }
    }
    return best;
  }
  function pirateRaid(u, x, y) {
    var t = tile(x, y), c = cmap[t.own]; if (!c || dist(u.x, u.y, x, y) > 1) return false;
    var what = t.farm ? 'farm' : 'mine'; t.farm = 0; t.mine = 0;
    var cv = civ(c.civ), g = Math.min(cv.gold, PIR.loot + 5 * eraOf(cv)); cv.gold -= g;
    emit({ type: 'barbs', civ: c.civ, other: S.barb, x: x, y: y, quiet: !cv.human, text: 'Pirates raided the shore near ' + c.name + ', burned a ' + what + (g ? ' and carried off ' + g + ' gold' : '') + '.' });
    return true;
  }
  /* ---------- world events you can enter ----------
     Now and then the world announces a contest (the Olympic Games, the Grand Tour, the Great Exhibition, a scientific
     expedition), WE.warn turns ahead. Nations that pay the entry fee before it opens are scored every turn it runs
     (by the contentment of their people, their culture, their production or their science); the best wins gold,
     culture and a short golden age, the runner-up some gold. S.wev = { k, start, end, fee, in: { cid: 1 }, pts: { cid: n } } */
  var WE = R.WORLD_EVENTS;
  function wevMeasure(k, cid) {
    var m = WE.kinds[k].measure, sum = 0;
    citiesOf(cid).forEach(function (c) {
      if (m === 'culture') { sum += cultureYield(c); return; }
      var y = cityYield(c);
      if (m === 'happy') sum += happiness(c, y).happy * 2 + c.size * 0.25;
      else if (m === 'prod') sum += y.p;
      else if (m === 'sci') sum += y.sci;
    });
    return Math.round(sum);
  }
  function wevFee(k) { return WE.fee + WE.feeEra * worldEra(); }
  function worldEventTick() {
    if (S.turn < WE.start) return;
    var w = S.wev;
    if (!w) {
      if (S.turn < (S.wevNext || WE.start)) return;
      var era = worldEra(), kinds = Object.keys(WE.kinds).filter(function (k) { return WE.kinds[k].era <= era && (S.wevLast !== k); });
      if (!kinds.length) return;
      var k = kinds[Math.floor(Math.random() * kinds.length)], K = WE.kinds[k];
      w = S.wev = { k: k, start: S.turn + WE.warn, end: S.turn + WE.warn + WE.lasts, fee: wevFee(k), in: {}, pts: {} };
      emit({ type: 'wevent', civ: -1, k: k, text: K.name + ' will open in ' + WE.warn + ' turns and run for ' + WE.lasts + ': ' + K.desc + ' Entry costs ' + w.fee + ' gold.' });
      // rivals decide whether to enter: those who would do well, and can afford it
      var ns = S.civs.filter(function (o) { return isNation(o) && o.alive; });
      var sc = ns.map(function (o) { return [o.id, wevMeasure(k, o.id)]; }).sort(function (a, b) { return b[1] - a[1]; });
      sc.forEach(function (q, rank) { var o = civ(q[0]); if (o.human || o.gold < w.fee + 40) return; if (Math.random() < (rank < 3 ? 0.85 : 0.35)) { o.gold -= w.fee; w.in[o.id] = 1; } });
      return;
    }
    if (S.turn >= w.start && S.turn < w.end) Object.keys(w.in).forEach(function (cid) { if (civ(+cid).alive) w.pts[cid] = (w.pts[cid] || 0) + wevMeasure(w.k, +cid); });
    if (S.turn >= w.end) {
      var K2 = WE.kinds[w.k], rank2 = Object.keys(w.in).map(Number).filter(function (cid) { return civ(cid).alive; }).sort(function (a, b) { return (w.pts[b] || 0) - (w.pts[a] || 0); });
      var era2 = worldEra(), gold = WE.prizeGold + WE.prizeGoldEra * era2, cul = WE.prizeCul + WE.prizeCulEra * era2;
      if (rank2.length) {
        var win = civ(rank2[0]); win.gold += gold; win.culture = (win.culture || 0) + cul;
        var cap = citiesOf(win.id).filter(function (c) { return c.b.palace; })[0]; if (cap) cap.cul = (cap.cul || 0) + cul;
        startGolden(win, Math.max(3, Math.round(WE.golden * paceMul())));
        if (rank2[1] != null) civ(rank2[1]).gold += Math.round(gold / 2);
        emit({ type: 'wevent', civ: win.id, k: w.k, done: 1, text: K2.name + ': the results are in. The ' + win.name + ' won (' + (w.pts[win.id] || 0) + ' points), taking ' + gold + ' gold, ' + cul + ' culture and a golden age' + (rank2[1] != null ? '; the ' + civ(rank2[1]).name + ' came second' : '') + '.' });
      } else emit({ type: 'wevent', civ: -1, k: w.k, done: 1, text: K2.name + ': no nation entered.' });
      S.wevLast = w.k; S.wev = null; S.wevNext = S.turn + Math.round(WE.every * paceMul());
    }
  }
  function enterEvent(cid) {
    var w = S.wev; if (!w) return { err: 'There is no contest to enter.' };
    if (w.in[cid]) return { err: 'You have already entered.' };
    if (S.turn >= w.start) return { err: 'Entries have closed.' };
    var cv = civ(cid); if (cv.gold < w.fee) return { err: 'The entry costs ' + w.fee + ' gold.' };
    cv.gold -= w.fee; w.in[cid] = 1; return { ok: 1 };
  }
  function wevStatus(viewer) {
    var w = S.wev; if (!w) return null;
    var K = WE.kinds[w.k], V = civ(viewer), era = worldEra();
    return { k: w.k, name: K.name, desc: K.desc, start: w.start, end: w.end, fee: w.fee, open: S.turn < w.start, running: S.turn >= w.start && S.turn < w.end, entered: !!w.in[viewer],
      prize: (WE.prizeGold + WE.prizeGoldEra * era) + ' gold, ' + (WE.prizeCul + WE.prizeCulEra * era) + ' culture and a golden age',
      table: Object.keys(w.in).map(Number).map(function (cid) { return { civ: cid, known: cid === viewer || V.met[cid], pts: w.pts[cid] || 0, now: wevMeasure(w.k, cid) }; }).sort(function (a, b) { return b.pts - a.pts || b.now - a.now; }) };
  }

  /* ---------- airlifts ----------
     A land unit that has not moved this turn may fly from a city with an Airport to any of its nation's other cities
     with an Airport; each airport sends one unit a turn. */
  function canAirlift(u, to) {
    if (!u || isShip(u) || isAir(u) || u.on) return 'Only land units can be airlifted.';
    var c = cityAt(u.x, u.y);
    if (!c || c.civ !== u.civ || !c.b.airport) return 'The unit must be in one of your cities with an Airport.';
    if (u.mv < fullMv(u)) return 'The unit must not have moved this turn.';
    if (c.airAt === S.turn) return 'This airport has already flown a unit this turn.';
    if (to) { if (to.civ !== u.civ || !to.b.airport) return to.name + ' has no Airport.'; if (to === c) return 'The unit is already there.'; }
    return null;
  }
  function airliftTargets(u) { return canAirlift(u) ? [] : citiesOf(u.civ).filter(function (c) { return c.b.airport && !(c.x === u.x && c.y === u.y); }); }
  function airlift(u, toId) {
    var to = cityById(toId), e = canAirlift(u, to); if (e) return { err: e };
    var from = cityAt(u.x, u.y); from.airAt = S.turn;
    relocate(u, to.x, to.y); u.mv = 0; u.path = null; u.fort = 0; u.sentry = 0;
    return { ok: 1, from: from.name, to: to.name };
  }

  /* ---------- land reclamation: polders ----------
     Workers on a coastal tile wall off and drain the next shallow sea tile, which becomes farmed grassland. */
  function polderTarget(cid, x, y) {
    var best = null, bs = -1;
    DIR8.forEach(function (d) {
      var X = x + d[0], Y = y + d[1]; if (!inb(X, Y)) return;
      var t = tile(X, Y); if (t.t !== 'ocean' || t.deep || t.pole || t.canal || unitsAt(X, Y).length || cityAt(X, Y)) return;
      var ow = tileOwner(X, Y); if (ow >= 0 && ow !== cid) return;
      var land = 0; DIR8.forEach(function (e) { var A = X + e[0], Bb = Y + e[1]; if (inb(A, Bb) && !isWater(A, Bb)) land++; });
      if (land < 2) return;
      if (land > bs) { bs = land; best = [X, Y]; }
    });
    return best;
  }
  /* ---------- hotseat: two to four players taking turns on one computer ----------
     S.hot marks such a game. Every living human nation plays its turn in order (S.hotCur is whose turn it is);
     the rivals move once the last of them ends the turn. Requests from rivals carry p.to, the player they are for,
     and the World Congress and the United Nations wait until every player has voted. */
  function humans() { return S.civs.filter(function (c) { return c.human && c.alive; }); }
  function hotseat() { return !!(S && S.hot); }
  /* the next player after cid in this round, or null when cid was the last */
  function hotNext(cid) { var h = humans(); for (var i = 0; i < h.length; i++) if (h[i].id > cid) return h[i].id; return null; }
  function hotFirst() { var h = humans(); return h.length ? h[0].id : null; }
  /* a request for one player (or for every player when to is omitted) */
  function pendFor(p, to) {
    S.pending = S.pending || [];
    var who = to != null ? [to] : humans().map(function (c) { return c.id; });
    who.forEach(function (cid) { var q = {}; for (var k in p) q[k] = p[k]; q.to = cid; S.pending.push(q); });
  }
  /* is this request for cid? (older saves have no p.to: those are for the only player) */
  function pendingFor(p, cid) { return p.to == null || p.to === cid; }
  /* the World Congress: each player's votes; the session closes once every player has voted */
  function congressVote(cid, votes) {
    var sess = S.wc && S.wc.sess; if (!sess) return null;
    sess.hv = sess.hv || {}; sess.hv[cid] = votes;
    if (humans().every(function (c) { return sess.hv[c.id]; })) return finishCongress({ byCiv: sess.hv });
    return null;
  }
  function congressWaiting(cid) { var sess = S.wc && S.wc.sess; return !!(sess && sess.hv && sess.hv[cid]); }
  /* the United Nations: a player's choice (a candidate's id, or -1 to abstain) */
  function unVoteCast(cid, choice) {
    var v = S.unVote; if (!v) return null;
    v.hv = v.hv || {}; v.hv[cid] = choice;
    if (humans().every(function (c) { return v.cands.indexOf(c.id) >= 0 || v.hv[c.id] != null; })) return finishVote({ byCiv: v.hv });
    return null;
  }
  /* ---------- nations of your own ----------
     A nation made in the creator is an entry of R.CIVS with custom: 1. It borrows a unique unit and building
     from other nations, so who may build a unique thing is decided by the nation's template, not only its name.
     S.custom keeps the templates used in a game, so a saved game carries them to another browser. */
  var BASE_CIVS = R.CIVS.length;
  function tplByName(nm) { for (var i = 0; i < R.CIVS.length; i++) if (R.CIVS[i].name === nm) return R.CIVS[i]; return null; }
  /* may the nation named nm build the unique unit or building `key`? */
  function uniqName(nm, key) {
    var d = U[key] || B[key]; if (!d || !d.civ) return true;
    if (d.civ === nm) return true;
    var t = nm && tplByName(nm); return !!(t && t.custom && (t.uu === key || t.ub === key));
  }
  function uniqMine(cid, key) { var cv = civ(cid); return !!cv && uniqName(cv.name, key); }
  /* add (or refresh) a nation of your own in R.CIVS; returns its index */
  function registerNation(tpl) {
    if (!tpl || !tpl.name) return -1;
    var t = JSON.parse(JSON.stringify(tpl)); t.custom = 1;
    for (var i = BASE_CIVS; i < R.CIVS.length; i++) if (R.CIVS[i].name === t.name) { R.CIVS[i] = t; return i; }
    for (var j = 0; j < BASE_CIVS; j++) if (R.CIVS[j].name === t.name) return -1;     // the name of a nation of the game
    R.CIVS.push(t); return R.CIVS.length - 1;
  }
  function unregisterNation(name) {
    for (var i = BASE_CIVS; i < R.CIVS.length; i++) if (R.CIVS[i].name === name) { R.CIVS.splice(i, 1); return true; }
    return false;
  }
  /* after loading: put back the game's own nations and point each civ at its template */
  function restoreCustom() {
    (S.custom || []).forEach(function (t) { registerNation(t); });
    S.civs.forEach(function (cv) { if (cv.cust) { for (var i = 0; i < R.CIVS.length; i++) if (R.CIVS[i].name === cv.cust) { cv.ci = i; break; } } });
  }
  /* where a nation starts on the Earth map: its own homeland, or the one it borrowed */
  function earthStartOf(earth, nm) { var t = tplByName(nm); return earth.starts[nm] || (t && t.earthAs && earth.starts[t.earthAs]) || null; }

  /* ---------- the space age beyond the spaceship ---------- */
  function orbitBuilt(c, id) {
    var b = B[id]; if (!b || !b.moon) return;
    var cv = civ(c.civ), OR = R.ORBIT, first = !S.moon;
    if (first) S.moon = { civ: cv.id, t: S.turn, city: c.id };
    c.cul = (c.cul || 0) + (first ? OR.moonFirst : OR.moonLater);
    if (first) startGolden(cv, OR.golden);
    emit({ type: 'moon', civ: cv.id, x: c.x, y: c.y, city: c.id, first: first ? 1 : 0,
           text: first ? 'The ' + cv.name + ' have landed on the Moon, the first people ever to walk there.' : 'The ' + cv.name + ' have landed on the Moon too.',
           you: first ? 'Our people walk on the Moon, the first ever to do so! A golden age begins.' : 'Our people have walked on the Moon.' });
  }

  /* ---------- national parks ---------- */
  var PK = R.PARKS;
  function parkStats(c) {
    return tc('pk' + c.id, function () {
      var n = 0, nw = 0;
      RAD.forEach(function (d) {
        var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return;
        var t = tile(X, Y); if (!t.park || t.own !== c.id) return;
        n++;
        var near = !!t.nw; for (var k = 0; k < 8 && !near; k++) { var X2 = X + DIR8[k][0], Y2 = Y + DIR8[k][1]; if (inb(X2, Y2) && tile(X2, Y2).nw) near = true; }
        if (near) nw++;
      });
      return { n: n, nw: nw };
    });
  }
  function parkCulture(c) { var p = parkStats(c); return p.n * PK.cul + p.nw * PK.nw; }
  function parkContent(c) { var p = parkStats(c), k = 0; PK.content.forEach(function (m) { if (p.n >= m) k++; }); return k; }
  function parksOf(cid) { var n = 0; S.tiles.forEach(function (t) { if (t.park && t.own >= 0 && cmap[t.own] && cmap[t.own].civ === cid) n++; }); return n; }

  /* ---------- city nicknames ----------
     Every few turns each title goes to the one city in the world that best earns it (and clears the bar). */
  var NKS = R.NICKS;
  function nickScore(k, c) {
    var y;
    switch (k) {
      case 'scholars': y = cityYield(c); return y.sci;
      case 'forge': return coastal(c) ? 0 : cityYield(c).p;
      case 'port': return coastal(c) ? cityYield(c).p : 0;
      case 'gold': y = cityYield(c); return y.gold;
      case 'wonders': var w = 0; for (var b in c.b) if (B[b] && B[b].wonder) w++; return w;
      case 'culture': return cultureYield(c);
      case 'metropolis': return c.size;
      case 'garden': return parkStats(c).n;
      case 'holy': var best = 0; (S.rels || []).forEach(function (r) { if (r.holy === c.id) best = Math.max(best, 1 + (r.n || 0)); }); return best;
      case 'market': return (c.routes || []).length;
      case 'ancient': return c.founded != null ? S.turn - c.founded : 0;
      case 'stars': var s = 0; for (var o in c.b) if (B[o] && (B[o].orbit || o === 'apollo')) s++; return s + (c.spaceN || 0);
    }
    return 0;
  }
  function nickTick(force) {
    if (!force && S.turn % NKS.every) return;
    S.nicks = S.nicks || {}; S.nickT = S.nickT || {};
    var cs = S.cities.filter(function (c) { var cv = civ(c.civ); return cv && isNation(cv); });
    Object.keys(NKS.kinds).forEach(function (k) {
      var K = NKS.kinds[k], cur = S.nicks[k] != null && cmap[S.nicks[k]] ? cmap[S.nicks[k]] : null, best = null, bs = 0;
      cs.forEach(function (c) { var v = nickScore(k, c); if (v > bs || (v === bs && v > 0 && c === cur)) { best = c; bs = v; } });
      if (best && bs < K.min) best = null;
      if (best === cur) return;
      if (!best) { delete S.nicks[k]; return; }
      S.nicks[k] = best.id; S.nickT[k] = S.turn;
      var bcv = civ(best.civ);
      emit({ type: 'nickname', civ: best.civ, city: best.id, x: best.x, y: best.y, k: k, quiet: !bcv.human,
             text: best.name + ' of the ' + bcv.name + ' is now known as ' + K.name + ': ' + K.why + '.',
             you: best.name + ' is now known as ' + K.name + ': ' + K.why + '.' });
    });
  }
  /* the titles a city holds, oldest first */
  function nicksOf(c) {
    if (!c || !S.nicks) return [];
    return Object.keys(S.nicks).filter(function (k) { return S.nicks[k] === c.id && NKS.kinds[k]; })
      .sort(function (a, b) { return (S.nickT[a] || 0) - (S.nickT[b] || 0); }).map(function (k) { return { k: k, name: NKS.kinds[k].name, why: NKS.kinds[k].why, t: S.nickT[k] }; });
  }
  function nickOf(c) { var l = nicksOf(c); return l.length ? l[0].name : null; }

  /* ---------- what a rival thinks of you, in their own words ---------- */
  function youForm(s) {      // an agenda phrase about a nation, turned to speak to it
    s = s.replace(/\bthey do\b/g, 'we do').replace(/\bthem\b/g, 'us').replace(/\bits\b/g, 'your');
    var w = s.split(' '), v = w[0], rest = w.slice(1).join(' ');
    var V = { has: 'you have', is: 'you are' }[v] || ('you ' + v.replace(/s$/, ''));
    return V + (rest ? ' ' + rest : '');
  }
  var FIX = {
    army: 'Build up your army; I respect only strength.', peace: 'Start no more wars. The world forgets slowly, but it forgets.',
    wonders: 'Build fewer wonders, or bear my envy.', scholar: 'Catch up in learning; I have no time for the backward.',
    culture: 'Grow your culture: build temples, theatres, great works.', zealot: 'Take up our faith.',
    territory: 'Settle no closer to my borders.', merchant: 'Open a trade route with one of my cities.',
    patron: 'Leave the city-states that look to me alone.', navy: 'Keep your fleets smaller than mine.',
    loyal: 'Keep your word to me, for a long time.', wide: 'Found fewer cities.'
  };
  function rivalView(a, b) {
    var A = civ(a), Bc = civ(b); if (!A || !Bc || !isNation(A) || !isNation(Bc) || a === b) return null;
    var v = att(a, b), mods = opinionMods(a, b), m = mem(a, b), says = [], would = [];
    var open = v >= 50 ? 'You are a true friend to the ' + A.name + '.' : v >= 20 ? 'We think well of the ' + Bc.name + '.' : v > -20 ? 'We watch the ' + Bc.name + ' and have not yet made up our minds.' : v > -50 ? 'We do not trust the ' + Bc.name + '.' : 'The ' + Bc.name + ' are our enemies, and every child here knows it.';
    says.push(open);
    var pos = mods.filter(function (x) { return x.v > 0; }).sort(function (p, q) { return q.v - p.v; }).slice(0, 2);
    var neg = mods.filter(function (x) { return x.v < 0; }).sort(function (p, q) { return p.v - q.v; }).slice(0, 3);
    function phrase(x, good) {
      if (x.k === 'agenda' || x.k === 'hidden') {
        var ag = x.k === 'agenda' ? A.agh : A.agx, P = R.AGENDAS[ag]; if (!P) return null;
        if (x.k === 'hidden' && !agendaKnown(a, b)) return good ? 'There is something about you I like, though I will not say what.' : 'There is something about you I cannot abide, and I will not say what.';
        var fr = youForm(good ? P.like : P.dislike); (good ? likeF : hateF).indexOf(fr) < 0 && (good ? likeF : hateF).push(fr); return null;
      }
      if (x.k === 'grievance') return 'You have wronged us, and we keep count.';
      if (x.k === 'congress') return 'The World Congress has condemned you, and we agree with it.';
      if (x.k === 'memory') return 'We remember ' + x.x.replace(/^They remember: /, '').replace(/^you /i, 'how you ') + '.';
      return null;
    }
    var likeF = [], hateF = [], other = [];
    pos.forEach(function (x) { var p = phrase(x, true); if (p) other.push(p); });
    neg.forEach(function (x) { var p = phrase(x, false); if (p) other.push(p); });
    if (likeF.length) says.push('I like that ' + likeF.join(', and that ') + '.');
    if (hateF.length) says.push((likeF.length ? 'But I do not like that ' : 'I do not like that ') + hateF.join(', or that ') + '.');
    other.forEach(function (p) { if (says.indexOf(p) < 0) says.push(p); });
    if (m >= 25) says.push('Our dealings have been good: gifts, trade, and promises kept.');
    else if (m <= -25) says.push('Our history together is a bitter one.');
    // what would change their mind
    if (atWar(a, b)) would.push('Make peace with us' + (milPow(a) > milPow(b) * 1.3 ? ', and pay for it' : '') + '.');
    if (grievances(a, b) > 0) would.push('Time softens grievances; gifts and keeping your word soften them faster.');
    if (condemned(b)) would.push('Win back the World Congress.');
    neg.forEach(function (x) { if (x.k === 'agenda' && FIX[A.agh]) would.push(FIX[A.agh]); if (x.k === 'hidden' && agendaKnown(a, b) && FIX[A.agx]) would.push(FIX[A.agx]); });
    if (!atWar(a, b) && !allied(a, b) && v >= 15) would.push('We would listen if you spoke of an alliance.');
    if (!atWar(a, b) && v < 15 && v > -40) would.push('A gift of gold would be remembered.');
    var foe = null; S.civs.forEach(function (o) { if (!foe && isNation(o) && o.alive && o.id !== b && A.war && A.war[o.id] && Bc.met[o.id] && !atWar(b, o.id)) foe = o; });
    if (foe) would.push('Stand with us against the ' + foe.name + '.');
    var seen = {}; would = would.filter(function (s) { if (seen[s]) return false; seen[s] = 1; return true; }).slice(0, 4);
    return { v: v, says: says, would: would };
  }

  /* ---------- ambassadors' letters ----------
     Now and then a rival writes to a player about something they did lately. What the letter says depends on
     what the writer thinks of them and what the writer cares about. h.deedsL keeps the player's recent deeds. */
  var LT = R.LETTERS;
  var LETTER_DEEDS = { voyage: 1, wonder: 1, battle: 1, captured: 1, golden: 1, religion: 1, space: 1, moon: 1, peace: 1, war: 1, nickname: 1, great: 1, historic: 1, razed: 1, liberated: 1 };
  function letterNote(e) {
    if (!LETTER_DEEDS[e.type] || e.civ == null || !S.civs) return;
    var who = [e.civ]; if ((e.type === 'battle' || e.type === 'war') && e.other != null) who.push(e.other);
    who.forEach(function (cid) {
      var h = civ(cid); if (!h || !h.human || !isNation(h)) return;
      if (e.type === 'golden' && !/begins/.test(e.text || '')) return;
      if (e.type === 'religion' && !e.city) return;
      if (e.type === 'great' && e.quiet) return;
      h.deedsL = h.deedsL || [];
      h.deedsL.push({ t: S.turn, k: e.type, me: e.civ === cid ? 1 : 0, o: e.civ === cid ? e.other : e.civ, w: e.w, city: e.city, nk: e.k, x: e.text });
      if (h.deedsL.length > 12) h.deedsL.shift();
    });
  }
  function letterBody(o, h, d) {
    var v = att(o.id, h.id), warm = v >= 20, cold = v <= -20, A = R.AGENDAS, ag = o.agh;
    var c = d.city != null ? cmap[d.city] : null, cn = c ? c.name : 'your city', on = d.o != null && civ(d.o) ? civ(d.o).name : 'them';
    switch (d.k) {
      case 'wonder':
        var wn = B[d.w] ? 'the ' + B[d.w].name : 'a wonder';
        if (ag === 'wonders') return 'So the ' + h.name + ' have finished ' + wn + '. Every traveller now speaks of ' + cn + '. I confess my own builders are furious; I will not rest until we have one greater.';
        return warm ? 'Our people have heard of ' + wn + ' in ' + cn + ', and many wish to see it. Accept our congratulations; such works honour the whole world.' : cold ? 'You have raised ' + wn + '. Stone is easily piled up; greatness is another matter.' : 'We note that the ' + h.name + ' have finished ' + wn + '. It is said to be very fine.';
      case 'battle':
        return d.me ? (warm ? 'Word of the battle has reached us. Your soldiers fought bravely; we hope the cost was not too great.' : 'We have heard of the battle you fought with the ' + on + '. Battles end; their memory does not.')
          : (warm ? 'We have heard of the fighting the ' + on + ' forced upon you. Our sympathy is with you.' : 'So the ' + on + ' have bloodied you. Perhaps it will teach you caution.');
      case 'captured':
        if (!d.me) return null;
        if (ag === 'peace') return 'You have taken ' + cn + ' by force. I warned that the sword answers nothing; I warn you again.';
        return warm ? 'We see that ' + cn + ' now flies your flag. May its people find you a just ruler.' : cold ? 'Another city taken. The world is watching the ' + h.name + ', and it does not like what it sees.' : 'News reaches us that you hold ' + cn + ' now. We will remember how you came by it.';
      case 'razed':
        return cold || ag === 'peace' ? 'You burned a city to the ground. There is no excuse for it, and none will be accepted.' : 'A city burned. War is a hard thing; we hope it ends soon.';
      case 'golden':
        return warm ? 'They say your cities are full of music and lanterns. Long may your golden age last!' : cold ? 'Your people celebrate. Ours remember that fortune turns.' : 'We hear the ' + h.name + ' are celebrating. Our ambassador sends his greetings, and asks for a lantern.';
      case 'religion':
        return ag === 'zealot' ? 'A new faith from the ' + h.name + '? There is only one truth, and it is not yours.' : warm ? 'We hear a new faith has been born among you. Our priests are curious to learn its teachings.' : 'We note the new faith of the ' + h.name + '. We hope it is a peaceable one.';
      case 'voyage':
        return warm ? 'We have heard that one of your ships sailed round the whole world and came home. Our sailors drink to your captain.' : cold ? 'So your ship went round the world. Ships that go anywhere can come anywhere; we will keep watch on our coasts.' : 'Your famous voyage is the talk of our harbours.';
      case 'space': case 'moon':
        return warm ? 'Your people reach for the stars! Our children watched the skies all night when the news came.' : cold ? 'Rockets and moons. We wonder what else your rockets might carry.' : 'The ' + h.name + ' look to the heavens. We look to the earth, and to our borders.';
      case 'peace':
        return d.me && d.o === o.id ? null : warm ? 'Peace at last between you and the ' + on + '. We are glad of it.' : 'So there is peace with the ' + on + '. We hope it lasts longer than the last one.';
      case 'war':
        if (d.o === o.id) return null;
        return d.me ? (ag === 'peace' || cold ? 'You have gone to war with the ' + on + '. Do not think we have not noticed.' : 'You are at war with the ' + on + '. If your cause is just, you may find friends here.')
          : (warm ? 'The ' + on + ' have declared war on you. We are with you in spirit, and perhaps in more than spirit.' : 'The ' + on + ' have declared war on you. Interesting times.');
      case 'nickname':
        var NKk = NKS.kinds[d.nk]; if (!NKk) return null;
        return warm ? 'Even here they call ' + cn + ' ' + NKk.name + '. You must be very proud.' : cold ? 'They call ' + cn + ' ' + NKk.name + '. Names cost nothing.' : 'Our merchants speak of ' + cn + ', ' + NKk.name + '. We should like to see it some day.';
      case 'great':
        return warm ? 'Word of a great figure among your people has reached us. The world is richer for such lives.' : null;
      case 'historic':
        return 'Our chroniclers have written of your nation\u2019s great moment. ' + (warm ? 'We are glad to have lived to see it.' : 'History is long, and it has room for us too.');
      case 'liberated':
        return d.me ? 'You set a people free. That is not forgotten.' : null;
    }
    return null;
  }
  function letterTick() {
    humansAll().forEach(function (h) {
      if (S.turn - (h.letterAt || 0) < LT.gap || Math.random() >= LT.chance) return;
      var deeds = (h.deedsL || []).filter(function (d) { return S.turn - d.t <= LT.fresh && !d.used; });
      if (!deeds.length) return;
      var writers = S.civs.filter(function (o) { return isNation(o) && o.alive && o.id !== h.id && !o.human && h.met[o.id] && o.met[h.id]; });
      if (!writers.length) return;
      for (var tries = 0; tries < 6; tries++) {
        var d = deeds[Math.floor(Math.random() * deeds.length)], o = writers[Math.floor(Math.random() * writers.length)];
        if (d.o === o.id && d.k !== 'battle') continue;
        var body = letterBody(o, h, d); if (!body) continue;
        d.used = 1; h.letterAt = S.turn;
        var L = { t: S.turn, from: o.id, to: h.id, body: body, mood: att(o.id, h.id) };
        S.letters = S.letters || []; S.letters.push(L); if (S.letters.length > LT.keep * 4) S.letters.shift();
        emit({ type: 'letter', civ: h.id, other: o.id, quiet: true, letter: L, text: 'A letter from ' + o.leader + ' of the ' + o.name + '.' });
        return;
      }
    });
  }
  function lettersFor(cid, from) { return (S.letters || []).filter(function (L) { return L.to === cid && (from == null || L.from === from); }); }
  function humansAll() { return S.civs.filter(function (c) { return c.human && c.alive && isNation(c); }); }
  /* ---------- sailing round the world ----------
     u.voy: a bitmask of the slices of longitude this ship has sailed through. */
  var VY = R.VOYAGE;
  function voySector(x, y) { return Math.min(VY.sectors - 1, Math.floor(eastOf(x, y) * VY.sectors)); }
  function voyAll() { return (1 << VY.sectors) - 1; }
  function voyageStep(u) {
    if (!isShip(u) || !isNation(civ(u.civ))) return;
    u.voy = (u.voy || 0) | (1 << voySector(u.x, u.y));
    if (u.voy !== voyAll()) return;
    var c = cityAt(u.x, u.y); if (!c || c.civ !== u.civ) return;
    var cv = civ(u.civ); S.voyages = S.voyages || [];
    var first = !S.voyages.length, mine = S.voyages.some(function (v) { return v.civ === cv.id; });
    u.voy = 0; u.voyN = (u.voyN || 0) + 1;
    S.voyages.push({ civ: cv.id, t: S.turn, city: c.id, ship: U[u.type].name });
    if (mine) return;            // a nation is honoured once
    var round = !!TP.band, what = round ? 'sailed round the world' : 'sailed from one edge of the world to the other and home again';
    if (first) { cv.gold += Math.round(VY.gold * (1 + eraOf(cv) * 0.25)); c.cul = (c.cul || 0) + VY.cul; } else cv.gold += VY.later;
    emit({ type: 'voyage', civ: cv.id, x: c.x, y: c.y, city: c.id, first: first ? 1 : 0,
           text: (first ? 'A first in history: a ' : 'A ') + U[u.type].name + ' of the ' + cv.name + ' has ' + what + ', coming home to ' + c.name + '.',
           you: (first ? 'A first in history! Our ' : 'Our ') + U[u.type].name + ' has ' + what + ', coming home to ' + c.name + (first ? ': ' + Math.round(VY.gold * (1 + eraOf(cv) * 0.25)) + ' gold and the honour of the world.' : ': ' + VY.later + ' gold.') });
  }
  function voyageOf(u) { var n = 0; for (var i = 0; i < VY.sectors; i++) if ((u.voy || 0) & (1 << i)) n++; return { n: n, of: VY.sectors, round: !!TP.band }; }

  /* ---------- memorials ---------- */
  var MEMR = R.MEMORIAL;
  var GP_TITLE = { science: 'scientist', faith: 'prophet', culture: 'artist', gold: 'merchant', production: 'engineer', navy: 'admiral', war: 'general' };
  function memorialFor(u, why) {
    var g = U[u.type] && U[u.type].gp; if (!g || u.noMem) return;
    var cv = civ(u.civ); if (!cv || !isNation(cv)) return;
    var home = u.home != null && cmap[u.home] && cmap[u.home].civ === u.civ ? cmap[u.home] : null;
    if (!home) { var best = 1e9; citiesOf(u.civ).forEach(function (c) { var d = dist(c.x, c.y, u.x, u.y); if (d < best) { best = d; home = c; } }); }
    if (!home) return;
    var name = u.nick || u.gname || ('a Great ' + GP_TITLE[g].charAt(0).toUpperCase() + GP_TITLE[g].slice(1));
    home.mems = home.mems || []; home.mems.push({ n: name, g: g, t: S.turn, w: why || '' });
    if (home.mems.length > MEMR.keep) home.mems.shift();
    u.noMem = 1;
    emit({ type: 'memorial', civ: u.civ, city: home.id, x: home.x, y: home.y, quiet: !cv.human,
           text: home.name + ' raises a memorial to ' + name + (why ? ', ' + why : '') + '.' });
  }
  function memorialCulture(c) { return Math.min(MEMR.max, (c.mems || []).length) * MEMR.cul; }

  /* ---------- obituaries ---------- */
  function obituary(cid) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return null;
    var ch = S.chron || [], hist = S.hist || [];
    var peak = 0, peakT = 0; hist.forEach(function (h) { var n = h.n && h.n[cid] || 0; if (n > peak) { peak = n; peakT = h.t; } });
    var won = []; for (var w in (S.wonderBy || {})) if (S.wonderBy[w] === cid && B[w]) won.push(B[w].name);
    var lastLoss = ch.filter(function (e) { return (e.type === 'captured' || e.type === 'razed') && e.other === cid; }).pop()
      || (S.log || []).filter(function (e) { return (e.type === 'captured' || e.type === 'razed') && e.other === cid; }).pop();
    var by = lastLoss ? lastLoss.civ : null;
    var o = { cid: cid, t: S.turn, name: cv.name, land: cv.land, leader: cv.leader, color: cv.color,
      peak: peak, peakT: peakT, wonders: won, golden: cv.goldenN || 0,
      greats: ch.filter(function (e) { return e.type === 'great' && e.civ === cid; }).length,
      wars: ch.filter(function (e) { return e.type === 'war' && e.civ === cid; }).length,
      faith: S.rels && cv.rel != null && S.rels[cv.rel] ? S.rels[cv.rel].name : null,
      by: by, byName: by != null && civ(by) ? civ(by).name : null, last: lastLoss ? (lastLoss.text || '') : '',
      heirs: cv.dyn || 0, moon: S.moon && S.moon.civ === cid ? 1 : 0, voyage: (S.voyages || []).some(function (v) { return v.civ === cid; }) ? 1 : 0 };
    S.obits = S.obits || []; S.obits.push(o);
    return o;
  }

  /* ---------- a declaration of war, written down ---------- */
  function warLetter(a, b, cry) {
    var A = civ(a), Bc = civ(b); if (!A || !Bc || !Bc.human || A.human || !isNation(A)) return;
    var w = (S.why || []).filter(function (q) { return q.a === a && q.b === b && q.act === 'war' && q.t === S.turn; }).pop();
    var reasons = w ? w.r.filter(function (q) { return !q.h || agendaKnown(a, b); }).map(function (q) { return q.x; }) : [];
    var body = (cry ? cry + ' ' : '') + (reasons.length ? 'Let it be known why: ' + reasons.slice(0, 3).join('; ') + '.' : '');
    var L = { t: S.turn, from: a, to: b, body: body, mood: -60, war: 1 };
    S.letters = S.letters || []; S.letters.push(L); if (S.letters.length > R.LETTERS.keep * 4) S.letters.shift();
    return L;
  }
  /* ---------- abilities of the later nations ---------- */
  /* the Maya long count: five turns in every twenty */
  function longCount() { return S.turn % 20 < 5; }
  /* Brazil: +1 culture for each jungle tile the city works, up to 4 */
  function jungleCulture(c) {
    var n = 0; (c.worked || []).forEach(function (i) { if (S.tiles[i] && S.tiles[i].t === 'jungle') n++; });
    return Math.min(4, n * (fx(c.civ).jungleCul || 0));
  }
  /* a city-state that shares its name with a city of a nation in this game does not appear */
  function csNameTaken(i) {
    var nm = R.CITY_STATES[i] && R.CITY_STATES[i].name; if (!nm || !S || !S.civs) return false;
    return S.civs.some(function (cv) { var t = !cv.cs && R.CIVS[cv.ci]; return t && t.cities && t.cities.indexOf(nm) >= 0; });
  }
  /* ---------- alternative leaders ---------- */
  function altOf(cv) { return cv && cv.alt ? R.ALT_LEADERS[cv.name] || null : null; }

  /* ---------- city paths (a game option) ---------- */
  var CPATH = R.CITYPATH;
  function pathsOn() { return opt('paths'); }
  function pathOf(c) { return c && c.path && CPATH.kinds[c.path] ? c.path : null; }
  function canChoosePath(c, k) {
    var K = CPATH.kinds[k]; if (!K || !c) return 'No such path.';
    if (!pathsOn()) return 'City paths are off in this game.';
    if (pathOf(c)) return c.name + ' has already chosen its path.';
    if (c.size < CPATH.size) return c.name + ' must reach size ' + CPATH.size + ' first.';
    if (K.coastal && !coastal(c)) return 'Only a city on the coast can become a port city.';
    return null;
  }
  /* a city's yields now, as the path window shows them */
  function pathYields(c) { var y = cityYield(c); return { sci: y.sci, p: y.p, cul: cultureYield(c), gold: y.gold, faith: faithYield(c), f: y.surplus }; }
  /* what path k would change in city c: its yields with the path tried on and taken off again */
  function pathPreview(c, k) {
    var before = pathYields(c), oldPath = c.path, key = 'path_' + k, had = c.b[key];
    c.path = k; c.b[key] = 1; fxChanged();
    var after = pathYields(c);
    c.path = oldPath; if (had) c.b[key] = had; else delete c.b[key]; fxChanged();
    var d = {}; for (var q in after) d[q] = Math.round((after[q] - before[q]) * 10) / 10;
    return { now: before, after: after, diff: d };
  }
  function choosePath(c, k) {
    var e = canChoosePath(c, k); if (e) return { err: e };
    c.path = k; c.b['path_' + k] = 1; delete c.pathAsk;
    var cv = civ(c.civ);
    emit({ type: 'path', civ: c.civ, city: c.id, x: c.x, y: c.y, k: k, quiet: !cv.human, text: c.name + ' becomes a ' + CPATH.kinds[k].name.toLowerCase() + '.' });
    return { ok: true };
  }
  function aiPath(c) {
    var p = persOf(civ(c.civ)), y = cityYield(c), sc = {
      scholar: p.science * 2 + y.sci / 4, holy: p.faith * 2, fortress: p.war * 1.5 + (borderCity(c) ? 6 : 0),
      market: p.trade * 2 + y.gold / 5, port: coastal(c) ? p.trade + p.navy * 1.5 : -99, industry: 6 + y.p / 5
    }, best = 'industry', bs = -1e9;
    for (var k in sc) if (sc[k] + Math.random() * 3 > bs) { bs = sc[k] + Math.random() * 3; best = k; }
    return best;
  }
  function borderCity(c) { for (var r = 1; r <= 5; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var X = c.x + dx, Y = c.y + dy; if (inb(X, Y)) { var o = tileOwner(X, Y); if (o >= 0 && o !== c.civ && isNation(civ(o))) return true; } } return false; }
  function pathTick() {
    if (!pathsOn()) return;
    S.cities.forEach(function (c) {
      if (c.size < CPATH.size || pathOf(c)) return;
      var cv = civ(c.civ); if (!cv || !isNation(cv)) return;
      if (!cv.human) { choosePath(c, aiPath(c)); return; }
      if (!c.pathAsk) { c.pathAsk = S.turn; emit({ type: 'pathask', civ: c.civ, city: c.id, x: c.x, y: c.y, text: c.name + ' has grown large enough to choose its path.' }); }
    });
  }

  /* ---------- trade goods and fashions ---------- */
  var GD = R.GOODS;
  function goodOf(c) {
    return tc('gd' + c.id, function () {
      var lux = [];
      RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return; var t = tile(X, Y); if (t.own === c.id && t.sp && R.SPECIALS[t.sp] && R.SPECIALS[t.sp].kind === 'luxury' && lux.indexOf(t.sp) < 0) lux.push(t.sp); });
      if (lux.length) { lux.sort(); var k = lux[c.id % lux.length]; return { k: k, name: R.SPECIALS[k].name }; }
      var cv = civ(c.civ), t0 = cv && R.CIVS[cv.ci], list = GD.culture[(t0 && t0.style) || 'european'] || GD.culture.european;
      return { k: null, name: list[(c.id + Math.min(3, eraOf(cv))) % list.length] };
    });
  }
  /* the goods in fashion in a nation: foreign goods its trade routes bring that it does not have itself */
  function fashionsOf(cid) {
    return tc('fa' + cid, function () {
      var mine = {}, have = resOf(cid), out = [], seen = {};
      citiesOf(cid).forEach(function (c) { mine[goodOf(c).name] = 1; });
      citiesOf(cid).forEach(function (c) {
        (c.routes || []).forEach(function (id) {
          var o = cmap[id]; if (!o || o.civ === cid || embargoed(cid, o.civ)) return;
          var g = goodOf(o); if (seen[g.name] || mine[g.name] || (g.k && have[g.k])) return;
          seen[g.name] = 1; out.push({ name: g.name, k: g.k, from: o.civ, city: o.id });
        });
      });
      return out;
    });
  }
  function fashionLux(cid) { return Math.min(GD.max, fashionsOf(cid).length); }

  /* ---------- rivers crossed at fords and bridges (a game option) ---------- */
  function fordsOn() { return !!(S && S.opts && S.opts.fords === true); }
  function placeFords() {
    var every = R.FORDS.every;
    S.tiles.forEach(function (t, i) { if (t.river && t.t !== 'ocean' && ((i * 2654435761) >>> 0) % every === 0) t.ford = 1; });
  }
  function riverBlocks(ax, ay, x, y, u) {
    if (!fordsOn() || !u || isShip(u) || isAir(u)) return false;
    var to = tile(x, y), from = tile(ax, ay);
    return !!(to.river && !from.river && !to.ford && !hasRoad(x, y) && !cityAt(x, y));
  }

  /* ---------- peace conferences ---------- */
  var CF = R.CONFERENCE;
  function warKey(a, b) { return Math.min(a, b) + ',' + Math.max(a, b); }
  function warsNow() {
    var out = [], ns = S.civs.filter(function (c) { return c.alive && isNation(c); });
    for (var i = 0; i < ns.length; i++) for (var j = i + 1; j < ns.length; j++) {
      var a = ns[i].id, b = ns[j].id; if (!atWar(a, b)) continue;
      var since = (S.warT || {})[warKey(a, b)]; if (since == null) since = -999;
      out.push({ a: a, b: b, since: since });
    }
    return out;
  }
  function conferenceTerms(wars) {
    var give = [];
    wars.forEach(function (w) {
      var ab = S.cities.filter(function (c) { return c.civ === w.a && c.takenFrom === w.b && c.takenT >= w.since; });
      var ba = S.cities.filter(function (c) { return c.civ === w.b && c.takenFrom === w.a && c.takenT >= w.since; });
      if (ab.length > ba.length) ba.forEach(function (c) { give.push({ city: c.id, from: w.b, to: w.a }); });
      else if (ba.length > ab.length) ab.forEach(function (c) { give.push({ city: c.id, from: w.a, to: w.b }); });
      else ab.concat(ba).forEach(function (c) { give.push({ city: c.id, from: c.civ, to: c.takenFrom }); });
    });
    return give;
  }
  function conferenceTick(force) {     // force (for tests): call it now, and every nation led by the computer signs
    if (S.conf && S.turn - S.conf.t > 2) {      // a player who never answered has, in effect, refused
      var cf0 = S.conf, silent = null; S.conf = null;
      cf0.wars.forEach(function (w) { [w.a, w.b].forEach(function (p) { if (silent == null && civ(p).human && cf0.ans[p] == null) silent = p; }); });
      finishConference(cf0, false, silent != null ? silent : cf0.wars[0].a);
    }
    if (S.conf || S.turn - (S.confAt == null ? -999 : S.confAt) < CF.every) return;
    var wars = warsNow().filter(function (w) { return S.turn - w.since >= CF.minWar; });
    var who = {}; wars.forEach(function (w) { who[w.a] = 1; who[w.b] = 1; });
    if (wars.length < CF.wars || Object.keys(who).length < CF.nations || (!force && Math.random() > 0.5)) return;
    var host = S.civs.filter(function (c) { return c.alive && isNation(c) && !who[c.id]; }).sort(function (p, q) { return score(q.id) - score(p.id); })[0];
    S.confAt = S.turn;
    var conf = { t: S.turn, host: host ? host.id : null, wars: wars.map(function (w) { return { a: w.a, b: w.b, since: w.since }; }), give: conferenceTerms(wars), ans: {} };
    // the nations led by the computer decide now; players are asked
    var parties = Object.keys(who).map(Number), refuse = null;
    parties.forEach(function (cid) {
      var cv = civ(cid); if (cv.human) return;
      var gives = conf.give.filter(function (g) { return g.from === cid; }).length, gets = conf.give.filter(function (g) { return g.to === cid; }).length;
      var tired = wars.some(function (w) { var o = w.a === cid ? w.b : w.a; return (w.a === cid || w.b === cid) && (S.turn - w.since > 40 || ((cv.weary || {})[o] || 0) > 20); });
      var p = 0.55 + gets * 0.15 - gives * 0.2 + (tired ? 0.25 : 0) - ((persOf(cv).war || 5) - 5) * 0.04;
      conf.ans[cid] = force ? true : Math.random() < p;
      if (!conf.ans[cid] && refuse == null) refuse = cid;
    });
    var hostName = host ? 'the ' + host.name : 'the nations of the world';
    var humansIn = parties.filter(function (cid) { return civ(cid).human; });
    emit({ type: 'conference', civ: -1, quiet: !humansIn.length && !parties.some(function (cid) { return humansAll().some(function (h) { return h.met[cid]; }); }),
           text: 'A peace conference is called by ' + hostName + ' to end the wars of ' + parties.map(function (cid) { return 'the ' + civ(cid).name; }).join(', ') + '.' });
    if (refuse != null) { finishConference(conf, false, refuse); return; }
    if (humansIn.length) { S.conf = conf; humansIn.forEach(function (h) { pendFor({ from: conf.host != null ? conf.host : h, kind: 'conference' }, h); }); return; }
    finishConference(conf, true);
  }
  /* a player's answer to the conference in S.conf */
  function conferenceAnswer(cid, yes) {
    var conf = S.conf; if (!conf) return null;
    conf.ans[cid] = !!yes;
    var parties = {}; conf.wars.forEach(function (w) { parties[w.a] = 1; parties[w.b] = 1; });
    if (!yes) { S.conf = null; return finishConference(conf, false, cid); }
    if (Object.keys(parties).every(function (p) { return conf.ans[p] != null; })) { S.conf = null; return finishConference(conf, true); }
    return null;
  }
  function finishConference(conf, ok, refuser) {
    if (!ok) {
      emit({ type: 'conference', civ: -1, text: 'The peace conference fails: the ' + civ(refuser).name + ' will not sign.' });
      return { ok: false };
    }
    var moved = [];
    conf.give.forEach(function (g) {
      var c = cmap[g.city]; if (!c || c.civ !== g.from || !civ(g.to) || !civ(g.to).alive) return;
      var home = citiesOf(g.from).filter(function (k) { return k !== c; }).sort(function (p, q) { return dist(p.x, p.y, c.x, c.y) - dist(q.x, q.y, c.x, c.y); })[0];
      S.units.filter(function (u) { return u.x === c.x && u.y === c.y && u.civ === g.from; }).forEach(function (u) { if (home) { relocate(u, home.x, home.y); u.path = null; } else removeUnit(u); });
      flipCity(c, g.to); delete c.takenFrom; delete c.takenT;
      moved.push(c.name + ' to the ' + civ(g.to).name);
    });
    conf.wars.forEach(function (w) { if (atWar(w.a, w.b)) makePeace(w.a, w.b); });
    emit({ type: 'conference', civ: -1, signed: 1, text: 'Peace is signed at the conference' + (conf.host != null ? ' called by the ' + civ(conf.host).name : '') + '. ' + (moved.length ? 'Cities return: ' + moved.join('; ') + '.' : 'Every side keeps what it holds.') });
    return { ok: true, moved: moved };
  }
  /* ---------- named great people ---------- */
  function gpName(cv, type) {
    var t = R.CIVS[cv.ci], st = (t && t.style) || 'european', L = (R.GP_NAMES[st] || {})[type] || [];
    S.gpUsed = S.gpUsed || {};
    for (var i = 0; i < L.length; i++) if (S.gpUsed[L[i]] == null) { S.gpUsed[L[i]] = cv.id; return L[i]; }
    return null;
  }
  function leaderTrait(cv) { var a = altOf(cv); return a ? a.trait : (!cv.cust && R.LEADER_TRAITS[cv.name]) || null; }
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
  /* ---------- fishing boats ----------
     A Work Boat on a sea resource inside its nation's borders builds fishing boats there (t.boats) and is used up.
     The tile then yields more (R.BOATS). */
  function boatYield(t) { return t && t.boats && t.sp && R.BOATS[t.sp] || null; }
  function canBuildBoats(u) {
    if (!u || !U[u.type].boat) return 'Only a Work Boat can build fishing boats.';
    var t = tile(u.x, u.y);
    if (!t.sp || !R.BOATS[t.sp]) return 'There is no sea resource here that fishing boats would help.';
    if (spSeen(t, u.civ) !== t.sp) return 'There is no sea resource here that fishing boats would help.';
    if (tileOwner(u.x, u.y) !== u.civ) return 'The water must be inside your borders.';
    if (t.boats) return 'There are fishing boats here already.';
    return null;
  }
  /* the reason a Work Boat could not build boats at (x, y), or null if it could */
  function canBuildBoatsAt(u, x, y) { var ox = u.x, oy = u.y; u.x = x; u.y = y; var r = canBuildBoats(u); u.x = ox; u.y = oy; return r; }
  function buildBoats(u) {
    var why = canBuildBoats(u); if (why) return { err: why };
    var t = tile(u.x, u.y); t.boats = 1;
    var b = R.BOATS[t.sp], cv = civ(u.civ), x = u.x, y = u.y;
    removeUnit(u); resChanged();
    emit({ type: 'boats', civ: cv.id, x: x, y: y, quiet: !cv.human, text: (cv.human ? 'Your' : 'The ' + cv.name + '\u2019s') + ' fishing boats are out on the ' + R.SPECIALS[t.sp].name.toLowerCase() + ' grounds' + boatGain(b) + '.' });
    return { ok: true };
  }
  function boatGain(b) { var p = []; if (b.f) p.push('+' + b.f + ' food'); if (b.p) p.push('+' + b.p + ' shield' + (b.p > 1 ? 's' : '')); if (b.t) p.push('+' + b.t + ' trade'); return p.length ? ' (' + p.join(', ') + ')' : ''; }

  /* ---------- cities that fire back ----------
     Once a turn every city with walls (or better) fires at the weakest enemy within range (R.CITY_STRIKE). */
  var CSK = R.CITY_STRIKE;
  function cityStrikeOf(c) {
    var best = null;
    ['defencegrid', 'starfort', 'castle', 'walls'].some(function (k) { if (CSK[k] && (hasB(c, k) || (k === 'walls' && hasWalls(c)))) { best = { k: k, a: CSK[k].a, r: CSK[k].r }; return true; } return false; });
    if (!best) return null;
    best.a *= 1 + c.size * CSK.perSize;
    return best;
  }
  /* the enemy unit a city would fire at, and its odds */
  function cityTarget(c) {
    var st = cityStrikeOf(c); if (!st) return null;
    var best = null, bv = 1e9;
    for (var dy = -st.r; dy <= st.r; dy++) for (var dx = -st.r; dx <= st.r; dx++) {
      if (!dx && !dy) continue;
      var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y) || cityAt(X, Y)) continue;
      var here = unitsAt(X, Y); if (!here.length) continue;
      var foe = here[0].civ; if (foe === c.civ || !(atWar(c.civ, foe) || isBarb(foe))) continue;
      var d = null, ds = -1; here.forEach(function (o) { if (aloft(o)) return; var v0 = defStrength(o, null); if (v0 > ds) { ds = v0; d = o; } }); if (!d) continue;   // the stack's best defender takes the shot
      var v = d.hp + dist(c.x, c.y, X, Y) * 0.5;                    // the weakest and nearest first
      if (v < bv) { bv = v; best = { d: d, x: X, y: Y }; }
    }
    if (!best) return null;
    var D = defStrength(best.d, null), p = st.a / (st.a + D);
    return { d: best.d, x: best.x, y: best.y, p: p, st: st };
  }
  function cityStrike(c, force) {
    if (c.struck === S.turn && !force) return null;
    var tg = cityTarget(c); if (!tg) return null;
    c.struck = S.turn;
    var d = tg.d, hits = 0;
    for (var i = 0; i < CSK.rounds && d.hp - hits > 0; i++) if (Math.random() < tg.p) hits++;
    d.hp -= hits;
    var killed = d.hp <= 0, dn = civ(d.civ), dName = U[d.type].name, bName = B[tg.st.k] ? B[tg.st.k].name : 'walls';
    if (killed) { removeUnit(d); csKill(c.civ, d.civ, tg.x, tg.y); }
    emit({ type: 'combat', civ: c.civ, other: d.civ, win: true, ranged: true, cityStrike: 1, x: tg.x, y: tg.y, fx: c.x, fy: c.y, aLoss: 0, dLoss: hits, quiet: !civ(c.civ).human && !dn.human,
      text: 'The ' + bName.replace(/^City /, '').toLowerCase() + ' of ' + c.name + (killed ? ' destroyed ' : hits ? ' fired on ' : ' fired at ') + (dn.barb ? 'a barbarian ' : 'the ' + dn.name + ' ') + dName + (killed ? '.' : hits ? ' (' + hits + ' damage).' : ', and missed.') });
    if (killed) checkElim(d.civ);
    return { hits: hits, killed: killed, target: d };
  }
  function cityStrikeTick() {
    S.cities.slice().forEach(function (c) { if (cmap[c.id]) cityStrike(c); });
  }

  /* ---------- great works with real names ---------- */
  function realWorkTitle(person) {
    var L = person && R.GREAT_WORKS && R.GREAT_WORKS[person]; if (!L) return null;
    S.wkUsed = S.wkUsed || {};
    for (var i = 0; i < L.length; i++) if (S.wkUsed[L[i]] == null) { S.wkUsed[L[i]] = 1; return L[i]; }
    return null;
  }
  /* who made a work, for display: "Homer, of the Greeks", "the Greeks", "excavated by the Greeks" */
  function workBy(w) {
    var nat = w.civ != null && civ(w.civ) ? civ(w.civ).name : (w.by || '').replace(/^Excavated by the /, '');
    if (w.k === 'artifact') return 'excavated by the ' + nat;
    return w.person ? w.person + ', of the ' + nat : 'the ' + nat;
  }
  /* the nearest named place to (x, y), for naming finds */
  function placeNear(x, y) {
    var best = null, bd = 1e9;
    (S.regions || []).forEach(function (rg) { if (rg.k === 'sea' || rg.k === 'ocean' || rg.k === 'lake') return; var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    return best && bd <= 12 ? best.n : null;
  }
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
  /* ---------- the census: taken when a nation enters a new era ----------
     cv.census = [{ era, t, people, cities, biggest: [[name, size]], faiths: { name: cities }, work: { farmers, makers, traders,
     fishers, specialists }, techs, rank: { people, cities, techs, of } }] */
  var PEOPLE_PER_SIZE = 50000;          // as on the Demographics report
  function takeCensus(cid) {
    var cv = civ(cid), cs = citiesOf(cid), people = 0, faiths = {}, work = { farmers: 0, makers: 0, traders: 0, fishers: 0, specialists: 0 };
    cs.forEach(function (c) {
      people += c.size * PEOPLE_PER_SIZE;
      var rn = c.rel != null && S.rels && S.rels[c.rel] ? S.rels[c.rel].name : 'no faith'; faiths[rn] = (faiths[rn] || 0) + 1;
      (c.worked || []).forEach(function (i) {
        var x = xOf(i), y = yOf(i); if (x === c.x && y === c.y) return;
        if (T[tile(x, y).t].water) { work.fishers++; return; }
        var yy = tileYield(x, y, c);
        if (yy.f >= yy.p && yy.f >= yy.t) work.farmers++; else if (yy.p >= yy.t) work.makers++; else work.traders++;
      });
      var sp = c.size - (c.worked || []).filter(function (i) { return !(xOf(i) === c.x && yOf(i) === c.y); }).length; if (sp > 0) work.specialists += sp;
    });
    var big = cs.slice().sort(function (a, b) { return b.size - a.size; }).slice(0, 3).map(function (c) { return [c.name, c.size]; });
    var known = S.civs.filter(function (o) { return o.alive && isNation(o) && (o.id === cid || cv.met[o.id]); });
    function rank(f) { var mine = f(cv); return 1 + known.filter(function (o) { return f(o) > mine; }).length; }
    var r = { people: rank(function (o) { return popOf(o.id); }), cities: rank(function (o) { return citiesOf(o.id).length; }), techs: rank(function (o) { return Object.keys(o.techs).length; }), of: known.length };
    return { era: eraOf(cv), t: S.turn, people: people, cities: cs.length, biggest: big, faiths: faiths, work: work, techs: Object.keys(cv.techs).length, rank: r, gold: cv.gold };
  }
  function censusTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv) || !cv.human) return;
      var e = eraOf(cv);
      if (cv.cenEra == null) { cv.cenEra = e; cv.census = [takeCensus(cv.id)]; return; }
      if (e <= cv.cenEra) return;
      cv.cenEra = e; cv.census = cv.census || [];
      var snap = takeCensus(cv.id); cv.census.push(snap);
      emit({ type: 'census', civ: cv.id, text: 'The census of the ' + R.ERAS[e] + ' era: ' + Math.round(snap.people / 1000).toLocaleString() + ' thousand people in ' + snap.cities + ' cities.' });
    });
  }

  /* ---------- the World Games ----------
     S.games = [{ t, host, city, name, medals: [cid, cid, cid] }]; S.gamesNext is the turn of the next games. A human who would
     host is asked first (pending 'gameshost'); otherwise the best-placed computer nation hosts. */
  var GM = R.GAMES;
  function gamesCost(cv) { return GM.cost + GM.perEra * eraOf(cv); }
  function gamesHosts() {
    return S.civs.filter(function (o) { return o.alive && isNation(o) && citiesOf(o.id).length >= 2 && o.gold >= gamesCost(o) && !wars(o.id); })
      .sort(function (a, b) { return (civCulture(b.id) + b.gold) - (civCulture(a.id) + a.gold); });
  }
  function wars(cid) { return S.civs.some(function (o) { return o.alive && o.id !== cid && isNation(o) && atWar(cid, o.id); }); }
  function gamesTick(force) {
    if (!opt('games') && !force) return;
    if (S.gamesNext == null) S.gamesNext = GM.from;
    if (S.turn < S.gamesNext && !force) return;
    if (S.gamesAsk) { if (S.turn - S.gamesAsk.t >= 2) gamesAnswer(S.gamesAsk.civ, false); return; }   // waiting for a human host's answer; no answer is a no
    var hosts = gamesHosts(); if (!hosts.length) { S.gamesNext = S.turn + 5; return; }
    var h = hosts[0];
    if (h.human) { S.gamesAsk = { civ: h.id, t: S.turn, alt: hosts[1] ? hosts[1].id : null }; pendFor({ from: h.id, kind: 'gameshost', cost: gamesCost(h) }, h.id); return; }
    holdGames(h.id);
  }
  /* a human's answer to hosting: yes, or no (then the next nation hosts) */
  function gamesAnswer(cid, yes) {
    var ask = S.gamesAsk; if (!ask || ask.civ !== cid) return null;
    S.gamesAsk = null;
    if (yes && civ(cid).gold >= gamesCost(civ(cid))) return holdGames(cid);
    var alt = gamesHosts().filter(function (o) { return o.id !== cid; })[0];
    if (alt) return holdGames(alt.id);
    S.gamesNext = S.turn + 5; return null;
  }
  /* how well a nation does at the games: its people, its trained soldiers, its great people, its contentment, and luck */
  function gamesScore(cid) {
    var cv = civ(cid), lv = 0, gp = 0;
    unitsOf(cid).forEach(function (u) { if (isMil(u)) lv += unitLevel(u); if (U[u.type].kind === 'great') gp++; });
    var content = 0; citiesOf(cid).forEach(function (c) { var h = happiness(c); content += Math.max(0, h.happy - h.unhappy); });
    return popOf(cid) * 0.6 + Math.min(20, lv) * 0.8 + gp * 2 + content * 0.5 + Math.random() * 10;
  }
  function holdGames(hid) {
    var h = civ(hid), cost = gamesCost(h), cap = citiesOf(hid).filter(function (c) { return c.b.palace; })[0] || citiesOf(hid)[0];
    h.gold -= cost;
    var field = S.civs.filter(function (o) { return o.alive && isNation(o); }).map(function (o) { return { cid: o.id, s: gamesScore(o.id) + (o.id === hid ? 3 : 0) }; })
      .sort(function (a, b) { return b.s - a.s; });
    var medals = field.slice(0, 3).map(function (f) { return f.cid; });
    var n = (S.games = S.games || []).length + 1, name = 'the ' + ordinalWord(n) + ' World Games, in ' + cap.name;
    S.games.push({ t: S.turn, host: hid, city: cap.id, name: name, medals: medals });
    S.gamesNext = S.turn + GM.every;
    // the host: culture now, and visitors for a while
    cap.cul = (cap.cul || 0) + GM.hostCul; h.culture = (h.culture || 0) + GM.hostCul; cap.gamesTour = S.turn + GM.tourTurns;
    medals.forEach(function (cid, i) { var o = civ(cid); var cu = GM.medals[i]; o.culture = (o.culture || 0) + cu; var oc = citiesOf(cid).filter(function (c) { return c.b.palace; })[0] || citiesOf(cid)[0]; if (oc) oc.cul = (oc.cul || 0) + cu; });
    S.civs.forEach(function (o) { if (o.alive && isNation(o) && o.id !== medals[0] && o.met[medals[0]]) adjAtt(o.id, medals[0], GM.admire); });
    var MED = ['gold', 'silver', 'bronze'];
    emit({ type: 'games', civ: hid, city: cap.id, x: cap.x, y: cap.y, medals: medals,
      text: 'At ' + name + ', ' + medals.map(function (cid, i) { return 'the ' + civ(cid).name + ' took ' + MED[i]; }).join(', ') + '.' });
    return { ok: true, host: hid, medals: medals, name: name };
  }
  function ordinalWord(n) { var W = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']; return W[n - 1] || n + 'th'; }
  function medalTable() {
    var t = {}; (S.games || []).forEach(function (g) { g.medals.forEach(function (cid, i) { var r = t[cid] = t[cid] || [0, 0, 0]; r[i]++; }); });
    return Object.keys(t).map(function (k) { return { cid: +k, m: t[k] }; }).sort(function (a, b) { return b.m[0] - a.m[0] || b.m[1] - a.m[1] || b.m[2] - a.m[2]; });
  }
  /* ---------- first contact (a game option, off unless chosen before the game) ----------
     Late in the game, lights are seen over a land; next turn a ship from another world lands there. Its crew come in one of
     three moods, and S.aliens = { warn, x, y, ship, t, mood, next, asks, ask: { cid: offer }, hit, gone, fell } keeps the story:
       trade:   every few turns they offer each nation a technology it lacks, for gold; then they leave
       tribute: every few turns they demand gold from each nation; a nation that refuses has saucers dropped on its land
       invade:  saucers pour out of the ship and go for the nearest cities. Every war between nations ends, and none can begin,
                until the ship falls. The nation that brings it down learns from the wreck and is admired by the world.
     The ship and saucers fight on the barbarians' side. While the Visitors come in peace their ship is shielded. */
  var AL = R.ALIENS;
  function aliensOn() { return !!(S.opts && S.opts.aliens === true); }
  function isAlien(u) { return !!(u && U[u.type] && U[u.type].alien); }
  function alienActive() { return !!(S.aliens && S.aliens.ship != null && !S.aliens.gone); }
  function alienTruce() { return alienActive() && S.aliens.mood === 'invade'; }
  function alienShielded(u) { return !!(u && U[u.type] && U[u.type].mother && S.aliens && !S.aliens.gone && S.aliens.mood !== 'invade'); }
  function alienShieldAt(x, y) { return unitsAt(x, y).some(alienShielded); }
  function alienFree(x, y) { return inb(x, y) && !isWater(x, y) && !tile(x, y).pole && tile(x, y).t !== 'glacier' && !cityAt(x, y) && !unitsAt(x, y).length && !tile(x, y).camp && !tile(x, y).nw; }
  /* where they land: open land as far from any city as can be found (but no more than a few tiles), on the landmass with
     the most cities if there is room there, else on any settled landmass */
  function alienSite() {
    var byComp = {};
    S.cities.forEach(function (c) { var k = tile(c.x, c.y).c; byComp[k] = (byComp[k] || 0) + 1; });
    var comps = Object.keys(byComp).sort(function (a, b) { return byComp[b] - byComp[a]; }).map(Number);
    for (var ci = 0; ci < comps.length; ci++) {
      var cand = [], best = 1;
      for (var i = 0; i < S.tiles.length; i++) {
        var t = S.tiles[i]; if (t.c !== comps[ci]) continue;
        var x = xOf(i), y = yOf(i); if (!alienFree(x, y) || t.t === 'mountains') continue;
        var nd = 99; for (var k = 0; k < S.cities.length; k++) { var d = dist(x, y, S.cities[k].x, S.cities[k].y); if (d < nd) nd = d; }
        nd = Math.min(nd, AL.minDist + 2);
        if (nd > best) { best = nd; cand = []; }
        if (nd === best && nd >= 2) cand.push([x, y]);
      }
      if (cand.length && (best >= 3 || ci === comps.length - 1)) return cand[Math.floor(Math.random() * cand.length)];
    }
    return null;
  }
  function alienTick() {
    if (!aliensOn() || S.barb == null) return;
    var A = S.aliens;
    if (!A) {
      if (!(S.wonders.apollo != null || worldEra() >= AL.era || S.turn >= maxTurns() * AL.late)) return;
      if (Math.random() > AL.chance) return;
      var site = alienSite(); if (!site) return;
      S.aliens = { warn: S.turn, x: site[0], y: site[1], asks: 0, ask: {} };
      emit({ type: 'aliens', k: 'warn', x: site[0], y: site[1], text: 'Strange lights hang in the sky over ' + placeName(site[0], site[1]) + '. Astronomers in every nation watch them grow brighter.' });
      return;
    }
    if (A.gone) return;
    if (A.ship == null) { alienLand(); return; }
    if (!unitById(A.ship)) { alienFell(A.hit); return; }
    Object.keys(A.ask).forEach(function (k) { if (S.turn - A.ask[k].t >= 2) alienAnswer(+k, false); });   // no answer is a no
    if (A.mood === 'invade') {
      if (S.turn - A.t >= AL.invadeStay) { alienLeave('The Visitors\u2019 ship has risen into the sky and gone, leaving scorched land behind it.'); return; }
      if ((S.turn - A.t) % AL.spawnEvery === 0) saucersAt(A.x, A.y, A.wave || AL.wave, null);
      return;
    }
    if (S.turn < A.next) return;
    if (A.asks >= AL.rounds) { alienLeave(A.mood === 'trade' ? 'Their trading done, the Visitors\u2019 ship has risen into the sky and gone.' : 'The Visitors have taken what they came for, and their ship has risen into the sky and gone.'); return; }
    A.asks++; A.next = S.turn + AL.every;
    S.civs.forEach(function (cv) { if (cv.alive && isNation(cv) && citiesOf(cv.id).length) alienOffer(cv); });
  }
  function alienLand() {
    var A = S.aliens;
    if (!alienFree(A.x, A.y)) { var s2 = alienSite(); if (!s2) return; A.x = s2[0]; A.y = s2[1]; }
    var ship = addUnit(S.barb, 'mothership', A.x, A.y);
    var r = Math.random() * (AL.moods.trade + AL.moods.tribute + AL.moods.invade);
    A.mood = r < AL.moods.trade ? 'trade' : r < AL.moods.trade + AL.moods.tribute ? 'tribute' : 'invade';
    if (S.alienMood) A.mood = S.alienMood;                    // tests and the scenario editor may choose
    A.ship = ship.id; A.t = S.turn; A.next = S.turn + 1; A.asks = 0;
    var where = placeName(A.x, A.y), why = {
      trade: 'Its crew have come to trade: they will sell their knowledge to any nation, for gold.',
      tribute: 'Its crew demand tribute from every nation on Earth, and threaten any that refuse.',
      invade: 'It has come to conquer. Saucers pour from its hold. Every war between the nations of Earth is over: the world must stand together until the ship falls.'
    }[A.mood];
    emit({ type: 'aliens', k: 'land', mood: A.mood, x: A.x, y: A.y, text: 'A great ship from another world has landed in ' + where + '. ' + why });
    if (A.mood === 'invade') {
      S.civs.forEach(function (a) { S.civs.forEach(function (b) { if (a.id < b.id && a.alive && b.alive && isNation(a) && isNation(b) && atWar(a.id, b.id)) makePeace(a.id, b.id); }); });
      saucersAt(A.x, A.y, A.wave || AL.wave, null);
    }
  }
  function saucerCount() { var n = 0; S.units.forEach(function (u) { if (isAlien(u) && !U[u.type].mother) n++; }); return n; }
  /* n saucers on free land near (x, y), going for prey's cities (or anyone's) */
  function saucersAt(x, y, n, prey, cityId) {
    var made = 0;
    for (var d = 1; d <= 3 && made < n; d++) {
      for (var dy = -d; dy <= d && made < n; dy++) for (var dx = -d; dx <= d && made < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        var X = x + dx, Y = y + dy;
        if (!alienFree(X, Y) || tile(X, Y).c !== tile(x, y).c || saucerCount() >= (S.aliens.max || AL.maxSaucers)) continue;
        var s = addUnit(S.barb, 'saucer', X, Y); if (prey != null) s.prey = prey; if (cityId != null) s.raid = cityId; made++;
      }
    }
    return made;
  }
  function alienOffer(cv) {
    var A = S.aliens, q;
    if (A.mood === 'trade') {
      var opts = researchOptions(cv); if (!opts.length) return;
      q = { k: 'trade', tech: opts[Math.floor(Math.random() * opts.length)], price: AL.techGold + AL.techEra * eraOf(cv), t: S.turn };
    } else q = { k: 'tribute', amount: Math.max(AL.tributeMin, Math.round(cv.gold * AL.tribute)), t: S.turn };
    A.ask[cv.id] = q;
    if (cv.human) { pendFor({ from: S.barb, kind: 'aliens', k: q.k, tech: q.tech, price: q.price, amount: q.amount }, cv.id); return; }
    if (q.k === 'trade') alienAnswer(cv.id, cv.gold >= q.price + 80);
    else alienAnswer(cv.id, cv.gold >= q.amount && Math.random() < 0.65);
  }
  /* a nation's answer to the Visitors' offer or demand */
  function alienAnswer(cid, yes) {
    var A = S.aliens, q = A && A.ask[cid]; if (!q) return null;
    delete A.ask[cid];
    var cv = civ(cid); if (!cv.alive) return null;
    if (q.k === 'trade') {
      if (!yes || cv.gold < q.price || cv.techs[q.tech]) return { ok: false };
      cv.gold -= q.price; cv.techs[q.tech] = S.turn; fxChanged(); if (cv.research === q.tech) cv.research = null;
      emit({ type: 'aliens', k: 'bought', civ: cid, text: 'The ' + cv.name + ' bought the secrets of ' + TECH[q.tech].name + ' from the Visitors.' });
      return { ok: true, tech: q.tech };
    }
    if (yes && cv.gold >= q.amount) {
      cv.gold -= q.amount;
      emit({ type: 'aliens', k: 'paid', civ: cid, text: 'The ' + cv.name + ' paid the Visitors ' + q.amount + ' gold in tribute.' });
      return { ok: true };
    }
    var home = citiesOf(cid).slice().sort(function (a, b) { return b.size - a.size; })[0], n = 0;
    if (home) {
      // drop the raiders two or three tiles out from the city, on its landmass
      var spots = [];
      for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) { var X = home.x + dx, Y = home.y + dy, dd = Math.max(Math.abs(dx), Math.abs(dy)); if (dd >= 2 && alienFree(X, Y) && tile(X, Y).c === tile(home.x, home.y).c) spots.push([X, Y]); }
      spots.sort(function () { return Math.random() - 0.5; });
      for (var i = 0; i < spots.length && n < AL.raiders; i++) { var s = addUnit(S.barb, 'saucer', spots[i][0], spots[i][1]); s.prey = cid; s.raid = home.id; n++; }
    }
    emit({ type: 'aliens', k: 'raid', civ: cid, x: home ? home.x : A.x, y: home ? home.y : A.y, text: 'The ' + cv.name + ' refused the Visitors\u2019 demand. Saucers are descending on ' + (home ? home.name : 'their land') + '!' });
    return { ok: false, raid: n };
  }
  function alienLeave(text) {
    var A = S.aliens; A.gone = S.turn;
    S.units.filter(isAlien).forEach(function (u) { removeUnit(u); });
    emit({ type: 'aliens', k: 'leave', x: A.x, y: A.y, text: text });
  }
  /* the ship has fallen: the saucers flee, and whoever brought it down learns from the wreck */
  function alienFell(by) {
    var A = S.aliens; if (!A || A.gone) return;
    A.gone = S.turn; A.fell = by;
    S.units.filter(isAlien).forEach(function (u) { removeUnit(u); });
    var cv = by != null ? civ(by) : null, got = [];
    if (cv && isNation(cv) && cv.alive) {
      for (var i = 0; i < AL.reward.techs; i++) { var o = researchOptions(cv); if (!o.length) break; var t = o[Math.floor(Math.random() * o.length)]; cv.techs[t] = S.turn; got.push(TECH[t].name); if (cv.research === t) cv.research = null; }
      fxChanged();
      cv.gold += AL.reward.gold; cv.culture = (cv.culture || 0) + AL.reward.culture;
      var cap = citiesOf(by).filter(function (c) { return c.b.palace; })[0]; if (cap) cap.cul = (cap.cul || 0) + AL.reward.culture;
      S.civs.forEach(function (o2) { if (o2.alive && isNation(o2) && o2.id !== by) { o2.met[by] = 1; cv.met[o2.id] = 1; adjAtt(o2.id, by, AL.reward.admire); } });
    }
    emit({ type: 'aliens', k: 'fell', civ: cv && isNation(cv) ? by : null, x: A.x, y: A.y, got: got,
      text: cv && isNation(cv) ? 'The ' + cv.name + ' brought down the Visitors\u2019 ship! Their scholars are learning from the wreck' + (got.length ? ' (' + got.join(', ') + ')' : '') + ', and the world is grateful.' : 'The Visitors\u2019 ship has fallen, and their saucers have fled.' });
  }
  /* ---------- the war tally and peace terms of your choosing ----------
     S.tally['a,b'] = { since, w: { cid: battles won }, c: { cid: cities taken } } for the war that began at `since`.
     warPoints(a, b), -100..100, is a's war score over b: battles and cities won, the balance of armies and weariness.
     The winner spends points on terms (R.TERMS): a city near its border, reparations in gold, gold every turn, a border
     zone with no armies, or an end to the loser's alliances. */
  var TM = R.TERMS;
  function tallyOf(a, b) {
    S.tally = S.tally || {};
    var k = a < b ? a + ',' + b : b + ',' + a, st = Math.max(civ(a).war[b] || 0, civ(b).war[a] || 0), t = S.tally[k];
    if (!t || t.since !== st) t = S.tally[k] = { since: st, w: {}, c: {} };
    return t;
  }
  function tallyWin(win, lose, city) {
    if (!civ(win) || !civ(lose) || !isNation(civ(win)) || !isNation(civ(lose)) || !atWar(win, lose)) return;
    var t = tallyOf(win, lose); if (city) t.c[win] = (t.c[win] || 0) + 1; else t.w[win] = (t.w[win] || 0) + 1;
  }
  function warPoints(a, b) {
    if (!atWar(a, b)) return 0;
    var t = tallyOf(a, b), bw = (t.w[a] || 0) - (t.w[b] || 0), cw = (t.c[a] || 0) - (t.c[b] || 0);
    var pr = Math.log(Math.max(0.25, Math.min(4, militaryPower(a) / Math.max(1, militaryPower(b))))) / Math.LN2;
    return Math.max(-100, Math.min(100, Math.round(bw * TM.battle + cw * TM.city + pr * TM.power + (weary(b, a) - weary(a, b)) / 4)));
  }
  /* what a could ask of b, each with its price in war points */
  function termOptions(a, b) {
    var out = [], L = civ(b);
    citiesOf(b).forEach(function (c) {
      if (c.b.palace) return;
      var d = 99; citiesOf(a).forEach(function (k) { d = Math.min(d, dist(k.x, k.y, c.x, c.y)); });
      if (d <= R.WARPEACE.cedeRange) out.push({ k: 'cede', id: c.id, cost: TM.cede + c.size * 2, text: 'the city of ' + c.name + ' (size ' + c.size + ')' });
    });
    var rep = Math.min(Math.floor(L.gold / 50) * 50, TM.repMax); if (rep >= 50) out.push({ k: 'rep', amt: rep, cost: Math.ceil(rep / 100 * TM.rep100), text: rep + ' gold in reparations' });
    var gpt = Math.max(2, Math.min(R.WARPEACE.gptMax, Math.round(citiesOf(b).length * 1.5))); out.push({ k: 'gpt', amt: gpt, cost: gpt * TM.gpt, text: gpt + ' gold a turn for ' + R.WARPEACE.gptTurns + ' turns' });
    if (citiesOf(b).some(function (c) { return citiesOf(a).some(function (k) { return dist(k.x, k.y, c.x, c.y) <= 10; }); })) out.push({ k: 'dmz', cost: TM.dmz, text: 'no armies within ' + R.DMZ.range + ' tiles of your cities' });
    S.civs.forEach(function (o) { if (o.alive && o.id !== a && allied(b, o.id)) out.push({ k: 'ally', id: o.id, cost: TM.ally, text: 'an end to their alliance with the ' + o.name }); });
    return out;
  }
  function termsCost(t) { return (t._cost != null) ? t._cost : 0; }
  /* turn a list of chosen options into terms */
  function buildTerms(a, b, picks) {
    var t = { cede: null, gpt: 0, dmz: false, rep: 0, ally: [], _cost: 0 };
    picks.forEach(function (p) {
      t._cost += p.cost;
      if (p.k === 'cede') { t.cede = p.id; t.cityName = (cityById(p.id) || {}).name; }
      else if (p.k === 'rep') t.rep = p.amt; else if (p.k === 'gpt') t.gpt = p.amt; else if (p.k === 'dmz') t.dmz = true; else if (p.k === 'ally') t.ally.push(p.id);
    });
    return t;
  }

  /* after every melee fight: the war tally, and whatever the scenario does with battles */
  function combatAfter(u, d, won, x, y) {
    var w = won ? u : d, l = won ? d : u;
    tallyWin(w.civ, l.civ, false);
    reignAdd(w.civ, 'b');
    if (isShip(l) && S.units.indexOf(l) < 0) addWreck(l);
    if (typeof twistCombat === 'function') twistCombat(u, d, won, x, y);
  }

  /* ---------- occupation and puppets ----------
     A conquered city is occupied (c.occ turns): it yields less, and one citizen is unhappy, until it settles. A garrison
     and a courthouse each settle it a turn faster. The conqueror may instead make it a puppet (c.puppet): no occupation,
     it picks its own builds and makes a quarter less science and culture, and it does not count towards empire size.
     A puppet can be annexed at any time; it is then occupied for half the usual time. */
  var OC = R.OCCUPY;
  function occupy(c, by) { if (!isNation(civ(by))) return; c.occ = OC.turns; delete c.puppet; }
  function occCut(c) { return c.occ ? OC.cut * c.occ / OC.turns : 0; }
  function occTick() {
    S.cities.forEach(function (c) {
      if (!c.occ) return;
      var dec = 1 + (unitsAt(c.x, c.y).some(function (u) { return u.civ === c.civ && isMil(u) && !u.on; }) ? 1 : 0) + (hasB(c, 'courthouse') ? 1 : 0);
      c.occ = Math.max(0, c.occ - dec);
      if (!c.occ) { delete c.occ; emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: c.name + ' has settled under your rule: the occupation is over.' }); }
    });
  }
  function makePuppet(cid, cityId) {
    var c = cityById(cityId); if (!c || c.civ !== cid) return { err: 'Not your city.' };
    c.puppet = 1; delete c.occ; c.queue = []; c.build = AI.chooseBuild(c); fxChanged();
    emit({ type: 'info', civ: cid, x: c.x, y: c.y, city: c.id, text: c.name + ' is now a puppet state: it chooses its own builds.' });
    return { ok: 1 };
  }
  function annex(cid, cityId) {
    var c = cityById(cityId); if (!c || c.civ !== cid || !c.puppet) return { err: 'Not a puppet.' };
    delete c.puppet; c.occ = Math.ceil(OC.turns / 2); fxChanged();
    emit({ type: 'info', civ: cid, x: c.x, y: c.y, city: c.id, text: c.name + ' is annexed. It will take ' + c.occ + ' turns to settle.' });
    return { ok: 1 };
  }

  /* ---------- trade fairs ----------
     Once every R.FAIR.every turns, a nation may hold a fair in a city with a marketplace: it pays the cost, and every
     trade route between it and another nation brings gold; the host city gains culture and the guests think better of it. */
  var FR = R.FAIR;
  function foreignRoutes(cid) {
    var n = 0, guests = {};
    S.cities.forEach(function (c) {
      (c.routes || []).forEach(function (id) {
        var o = cityById(id); if (!o) return;
        if (c.civ === cid && o.civ !== cid && isNation(civ(o.civ))) { n++; guests[o.civ] = 1; }
        else if (o.civ === cid && c.civ !== cid && isNation(civ(c.civ))) { n++; guests[c.civ] = 1; }
      });
    });
    return { n: n, guests: Object.keys(guests).map(Number) };
  }
  function fairBlock(cid, c) {
    var cv = civ(cid);
    if (!c || c.civ !== cid) return 'Not your city.';
    if (!hasB(c, 'marketplace')) return 'A fair needs a Marketplace.';
    var wait = FR.every - (S.turn - (cv.fairAt == null ? -999 : cv.fairAt)); if (wait > 0) return 'Your last fair was too recent: ' + wait + ' more turns.';
    if (foreignRoutes(cid).n < FR.minRoutes) return 'No trade routes with other nations: no one would come.';
    if (cv.gold < FR.cost) return 'A fair costs ' + FR.cost + ' gold.';
    return null;
  }
  function holdFair(cid, cityId) {
    var c = cityById(cityId), bl = fairBlock(cid, c); if (bl) return { err: bl };
    var cv = civ(cid), fr = foreignRoutes(cid), gain = fr.n * FR.perRoute, cul = FR.culture * (1 + eraOf(cv));
    cv.gold += gain - FR.cost; cv.fairAt = S.turn;
    c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
    fr.guests.forEach(function (g) { adjAtt(g, cid, FR.att); });
    emit({ type: 'fair', civ: cid, x: c.x, y: c.y, city: c.id, text: 'The great fair of ' + c.name + ': merchants of ' + fr.guests.length + ' nation' + (fr.guests.length === 1 ? '' : 's') + ' came, bringing ' + gain + ' gold, and the city gained ' + cul + ' culture.' });
    return { ok: 1, gain: gain, cul: cul, guests: fr.guests.length };
  }

  /* ---------- victory parades ----------
     Winning a famous battle, or taking an enemy capital, brings a triumph in the capital: two more content citizens for
     R.TRIUMPH.turns turns, culture, and a monument raised beside the city (tile.monu = { by, n, t, era }). */
  var TR = R.TRIUMPH;
  function triumph(cid, why) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return;
    var cap = citiesOf(cid).filter(function (c) { return c.b.palace; })[0]; if (!cap) return;
    cap.triumph = S.turn + TR.turns;
    var cul = TR.culture * (1 + eraOf(cv)); cap.cul = (cap.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
    var era = eraOf(cv), kind = era >= 4 ? 'Victory Column' : 'Triumphal Arch', spot = null;
    for (var r = 1; r <= 2 && !spot; r++) for (var dy = -r; dy <= r && !spot; dy++) for (var dx = -r; dx <= r && !spot; dx++) {
      var X = cap.x + dx, Y = cap.y + dy; if (!inb(X, Y) || (dx === 0 && dy === 0)) continue;
      var t = tile(X, Y); if (!isWater(X, Y) && !t.monu && !cityAt(X, Y) && t.t !== 'mountains' && t.owner === cid) spot = [X, Y];
    }
    var name = kind + ' of ' + why;
    if (spot) tile(spot[0], spot[1]).monu = { by: cid, n: name, t: S.turn, era: era };
    emit({ type: 'triumph', civ: cid, x: cap.x, y: cap.y, city: cap.id, text: 'A triumph in ' + cap.name + ' for ' + why + '! ' + (spot ? 'The ' + name + ' rises beside the city.' : '') });
  }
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
  /* ---------- great firsts ----------
     Five feats that only one nation in the world can be first to: sailing around the world (one ship visiting every
     eighth of the map from west to east), reaching the North Pole and the South Pole (any unit on the polar ice at the
     top or bottom of the map), climbing the highest peak (a unit standing on the mountain picked at the start), and the
     first flight (an aircraft moving under its own power). The first nation gains culture, fame (era score) and the
     admiration of the world, and plants its flag. A game that starts in a later era counts the old feats as done.
     S.firsts = { open: n, peak: [x, y], got: { id: { civ, t, name, x, y } } }. */
  var FT = R.FIRSTS;
  function firstsInit() {
    var F = S.firsts = { got: {}, open: 0 };
    // the highest peak: the mountain with the most mountains around it
    var best = -1;
    for (var i = 0; i < S.tiles.length; i++) {
      if (S.tiles[i].t !== 'mountains' || S.tiles[i].nw) continue;
      var x = xOf(i), y = yOf(i), n = 0;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (inb(x + dx, y + dy) && tile(x + dx, y + dy).t === 'mountains') n++;
      n += Math.random() * 0.5;
      if (n > best) { best = n; F.peak = [x, y]; }
    }
    if (F.peak) tile(F.peak[0], F.peak[1]).peak = 1;
    var era = S.era || 0;
    Object.keys(FT.feats).forEach(function (k) {
      if (k === 'peak' && !F.peak) return;
      if (era >= FT.feats[k].era) F.got[k] = { civ: null, t: S.turn, pre: 1 };
      else F.open++;
    });
  }
  function firstGot(k) { return S.firsts && S.firsts.got[k]; }
  /* a unit has just moved to (x, y): has it done something no one has done before? */
  function firstsMove(u, x, y) {
    var F = S.firsts; if (!F || !F.open) return;
    var cv = civ(u.civ); if (!cv || !isNation(cv) || !cv.alive) return;
    if (isShip(u) && !firstGot('circum')) {
      var sec = Math.min(7, Math.floor(eastOf(x, y) * 8));
      u.lon = (u.lon || 0) | (1 << sec);
      if (u.lon === 255) claimFirst('circum', u, x, y);
    }
    if (isAir(u) && !firstGot('flight')) claimFirst('flight', u, x, y);
    if (!isAir(u) && !isShip(u)) {
      var t = tile(x, y), lat = latOf(x, y);
      if ((t.pole || t.t === 'glacier') && lat <= -FT.poleLat && !firstGot('north')) claimFirst('north', u, x, y);
      if ((t.pole || t.t === 'glacier') && lat >= FT.poleLat && !firstGot('south')) claimFirst('south', u, x, y);
      if (t.peak && !firstGot('peak')) claimFirst('peak', u, x, y);
    }
  }
  function claimFirst(k, u, x, y) {
    var F = S.firsts, cv = civ(u.civ), D = FT.feats[k], era = eraOf(cv);
    F.got[k] = { civ: cv.id, t: S.turn, unit: U[u.type].name, x: x, y: y }; F.open--;
    if (k !== 'circum' && k !== 'flight') tile(x, y).flag = cv.id;          // a flag planted where it happened
    var cul = FT.culture * (1 + era), cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0];
    cv.culture = (cv.culture || 0) + cul; if (cap) cap.cul = (cap.cul || 0) + cul;
    moment(cv.id, 'first', FT.fame, D.name);
    S.civs.forEach(function (o) { if (o.alive && isNation(o) && o.id !== cv.id && o.met[cv.id]) adjAtt(o.id, cv.id, FT.admire); });
    emit({ type: 'first', k: k, civ: cv.id, x: x, y: y, cul: cul, text: 'The ' + cv.name + ' are the first ' + D.text + '! (' + U[u.type].name + ', near ' + placeName(x, y) + ')' });
  }
  /* ---------- non-aggression pacts ----------
     cv.nap[o] = the turn the pact with o ends. While it holds both think better of each other; breaking it (declaring war)
     ends it, and every nation that knows the breaker thinks less of it, and the victim holds a grievance. */
  var NAP = R.NAP;
  function napWith(a, b) { var A = civ(a); return !!(A && A.nap && A.nap[b] > S.turn); }
  function napBlock(a, b) {
    if (a === b) return 'Not with yourself.';
    if (atWar(a, b)) return 'You are at war.';
    if (napWith(a, b)) return 'A pact already holds.';
    if (allied(a, b)) return 'You are allies already.';
    return null;
  }
  function signNap(a, b) {
    var bl = napBlock(a, b); if (bl) return { err: bl };
    var until = S.turn + NAP.turns;
    civ(a).nap = civ(a).nap || {}; civ(b).nap = civ(b).nap || {};
    civ(a).nap[b] = until; civ(b).nap[a] = until;
    emit({ type: 'info', civ: a, other: b, quiet: !civ(a).human && !civ(b).human, text: 'The ' + civ(a).name + ' and the ' + civ(b).name + ' signed a non-aggression pact for ' + NAP.turns + ' turns.' });
    return { ok: 1 };
  }
  function breakNap(a, b) {
    if (!napWith(a, b)) return;
    delete civ(a).nap[b]; if (civ(b).nap) delete civ(b).nap[a];
    S.civs.forEach(function (o) { if (o.alive && isNation(o) && o.id !== a && o.met[a]) adjAtt(o.id, a, o.id === b ? -NAP.betray * 2 : -NAP.betray); });
    grieve(b, a, NAP.grievance, 'broke their non-aggression pact');
    emit({ type: 'info', civ: a, other: b, text: 'The ' + civ(a).name + ' broke their non-aggression pact with the ' + civ(b).name + '. The world will not forget it.' });
  }

  /* ---------- nuclear arms and the Non-Proliferation treaty ----------
     While the World Congress bans nuclear weapons, a missile can still be built, in secret, in breach of the treaty
     (u.breach). Each turn every nation holding such missiles may be found out: a small chance for each missile, more for
     every foreign spy in its cities. A nation found out is condemned by the world. */
  var ARMS = R.ARMS;
  function armsTick() {
    if (!nukeBanned()) return;
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv)) return;
      var held = S.units.filter(function (u) { return u.civ === cv.id && u.breach; }); if (!held.length) return;
      var spies = 0; citiesOf(cv.id).forEach(function (c) { spies += agentsIn(c).filter(function (a) { return a.civ !== cv.id; }).length; });
      if (Math.random() >= ARMS.catch * held.length + ARMS.perSpy * spies) return;
      held.forEach(function (u) { delete u.breach; });
      if (!condemned(cv.id) && S.wc) { (S.wc.active = S.wc.active || []).push({ id: 'condemn', target: cv.id, by: -1, breach: 1 }); fxChanged(); }
      S.civs.forEach(function (o) { if (o.alive && isNation(o) && o.id !== cv.id && o.met[cv.id]) adjAtt(o.id, cv.id, -ARMS.att); });
      emit({ type: 'breach', civ: cv.id, text: 'The ' + cv.name + ' were caught building nuclear missiles in breach of the Non-Proliferation treaty. The world condemns them.' });
    });
  }

  /* ---------- historic city names ----------
     Some cities take a new name as their owner reaches a later era (Byzantium, then Constantinople, then Istanbul).
     R.CITY_ERAS[first name] = [[era, name], ...]. A city keeps its old names in c.names; a city its owner has renamed by
     hand is left alone. */
  var CE = R.CITY_ERAS;
  function eraName(base, era) { var n = base, l = CE[base]; if (!l) return base; for (var i = 0; i < l.length; i++) if (era >= l[i][0]) n = l[i][1]; return n; }
  function cityNameTick() {
    S.cities.forEach(function (c) {
      if (c.hBase == null) { if (!CE[c.name]) return; c.hBase = c.name; c.hName = c.name; }
      if (c.name !== c.hName) return;                         // renamed by hand
      var want = eraName(c.hBase, eraOf(civ(c.civ)));
      if (want === c.name || S.cities.some(function (k) { return k !== c && k.name === want; })) return;
      (c.names = c.names || []).push({ n: c.name, t: S.turn });
      var old = c.name; c.name = want; c.hName = want;
      emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: old + ' is now called ' + want + '.' });
    });
  }

  /* ---------- resorts ----------
     A worker improvement on a beach (land by the sea) or a snowy mountain: +1 trade (+1 more with Flight), and tourism
     for the city that works it (more with Flight and with Mass Media). */
  var RS = R.RESORT;
  function resortSpot(x, y) {
    var t = tile(x, y);
    if (t.t === 'mountains') return Math.abs(latOf(x, y)) >= RS.snowLat || DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && (tile(X, Y).t === 'glacier' || tile(X, Y).t === 'tundra'); }) ? 'ski' : null;
    if ((t.t === 'grass' || t.t === 'plains' || t.t === 'desert') && DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return inb(X, Y) && T[tile(X, Y).t].water && tile(X, Y).t !== 'lake'; })) return 'beach';
    return null;
  }
  function resortTour(c) {
    var cv = civ(c.civ), n = 0;
    (c.worked || []).forEach(function (i) { if (S.tiles[i].resort) n++; });
    return n * (RS.tour + (knows(cv, 'flight') ? RS.tour : 0) + (knows(cv, 'massmedia') ? RS.tour : 0));
  }
  /* ---------- leader epithets ----------
     cv.rs = what the ruler now on the throne has done: { b: battles won, c: cities taken, r: cities razed, w: wonders,
     t: technologies, d: wars declared }. The first title earned sticks (cv.ep) and goes into the list of rulers with them
     when they die. A ruler who reigns long in peace becomes "the Peaceful". */
  var EP = R.EPITHETS;
  function reignAdd(cid, k, n) {
    var cv = civ(cid); if (!cv || !isNation(cv) || !cv.alive) return;
    var rs = cv.rs = cv.rs || {}; rs[k] = (rs[k] || 0) + (n || 1);
    if (!cv.ep) checkEpithet(cv);
  }
  function checkEpithet(cv) {
    var rs = cv.rs || {}, reign = S.turn - (cv.reignAt != null ? cv.reignAt : 1);
    for (var i = 0; i < EP.list.length; i++) {
      var e = EP.list[i], v = e.k === 'peace' ? (reign >= e.n && !(rs.d || 0) && !S.civs.some(function (o) { return o.alive && o.id !== cv.id && atWar(cv.id, o.id) && isNation(o); }) ? e.n : 0) : (rs[e.k] || 0);
      if (v >= e.n) {
        cv.ep = e.title;
        emit({ type: 'epithet', civ: cv.id, text: cv.leader + ' of the ' + cv.name + ' will be remembered as ' + cv.leader + ' ' + e.title + ' (' + e.why + ').' });
        return;
      }
    }
  }
  function leaderTitle(cv) { return cv.leader + (cv.ep ? ' ' + cv.ep : ''); }
  function epithetTick() { S.civs.forEach(function (cv) { if (cv.alive && isNation(cv) && !cv.ep && S.turn % 5 === 0) checkEpithet(cv); }); }

  /* ---------- realm names (shown across each nation's land on the map) ---------- */
  function realmName(cid) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return cv ? cv.name : '';
    var land = (R.CIVS[cv.ci] && R.CIVS[cv.ci].land) || cv.name, g = cv.gov || 'despotism';
    var t = R.REALM[g] || '{L}';
    if (g === 'monarchy' && citiesOf(cid).length >= R.REALM.empireAt) t = R.REALM.empire;
    return t.replace('{L}', land);
  }

  /* ---------- moving the capital ----------
     A New Palace (B.newpalace) can be built in any city but the capital; when it is done the palace moves there. */
  function movePalace(c) {
    var old = citiesOf(c.civ).filter(function (k) { return k.b.palace; })[0];
    if (old) delete old.b.palace;
    c.b.palace = 1; fxChanged();
    emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'The ' + civ(c.civ).name + ' have moved their capital ' + (old ? 'from ' + old.name + ' ' : '') + 'to ' + c.name + '.' });
  }

  /* ---------- lending great works ----------
     A work lent abroad keeps w.loan = { home: city id, by: lender, until }: it sits in the borrower's city (and gives its
     culture and tourism there) and comes home when the time is up, if war breaks out, or if its new city changes hands.
     The borrower pays a fee; both think better of each other. */
  var LN = R.LOAN;
  function loanFee(w) { return LN.fee * (1 + (w.era || 0)); }
  function loanable(cid) { return (S.works || []).filter(function (w) { var c = cityById(w.c); return c && c.civ === cid && !w.loan; }); }
  function loanBlock(lender, wid, to) {
    var w = (S.works || []).filter(function (x) { return x.id === wid; })[0], c = w && cityById(w.c);
    if (!w || !c || c.civ !== lender || w.loan) return 'That work is not yours to lend.';
    if (atWar(lender, to) || embargoed(lender, to)) return 'Not to a nation you are at war with or under embargo.';
    var room = citiesOf(to).filter(function (k) { return workRoom(k, w.k); })[0];
    if (!room) return 'They have no room for it (a slot for ' + w.k + ').';
    if (civ(to).gold < loanFee(w)) return 'They cannot pay the fee of ' + loanFee(w) + ' gold.';
    return null;
  }
  function lendWork(lender, wid, to) {
    var bl = loanBlock(lender, wid, to); if (bl) return { err: bl };
    var w = (S.works || []).filter(function (x) { return x.id === wid; })[0], fee = loanFee(w);
    var room = citiesOf(to).filter(function (k) { return workRoom(k, w.k); }).sort(function (a, b) { return b.size - a.size; })[0];
    w.loan = { home: w.c, by: lender, to: to, until: S.turn + LN.turns }; w.c = room.id;
    civ(to).gold -= fee; civ(lender).gold += fee;
    adjAtt(to, lender, LN.att); adjAtt(lender, to, LN.att);
    emit({ type: 'info', civ: lender, other: to, x: room.x, y: room.y, text: 'The ' + civ(lender).name + ' lent \u201c' + w.title + '\u201d to the ' + civ(to).name + ' (' + room.name + ') for ' + LN.turns + ' turns, for ' + fee + ' gold.' });
    return { ok: 1, fee: fee, city: room.id };
  }
  function loanTick() {
    (S.works || []).forEach(function (w) {
      if (!w.loan) return;
      var here = cityById(w.c), by = w.loan.by, to = here ? here.civ : null;
      if (S.turn < w.loan.until && here && !atWar(by, to) && civ(by).alive && (w.loan.to == null || w.loan.to === to)) return;
      var home = cityById(w.loan.home);
      if (!home || home.civ !== by) home = citiesOf(by).filter(function (k) { return workRoom(k, w.k); })[0] || citiesOf(by)[0];
      delete w.loan;
      if (home) { w.c = home.id; emit({ type: 'info', civ: by, x: home.x, y: home.y, city: home.id, quiet: !civ(by).human, text: '\u201c' + w.title + '\u201d has come home to ' + home.name + '.' }); }
    });
  }

  /* ---------- sister cities ----------
     c.twin = the id of a foreign city twinned with c (and it with c). Both gain culture and trade, and their nations think
     better of each other; the twinning ends if they go to war. */
  var TWN = R.TWIN;
  function twinBlock(a, b) {
    if (!a || !b) return 'No such city.';
    if (a.civ === b.civ) return 'A sister city must be in another nation.';
    if (a.twin != null || b.twin != null) return 'Each city can have only one sister city.';
    if (atWar(a.civ, b.civ)) return 'Not while at war.';
    if (!civ(a.civ).met[b.civ]) return 'You have not met them.';
    return null;
  }
  function twinCities(aid, bid) {
    var a = cityById(aid), b = cityById(bid), bl = twinBlock(a, b); if (bl) return { err: bl };
    a.twin = b.id; b.twin = a.id;
    emit({ type: 'info', civ: a.civ, other: b.civ, x: a.x, y: a.y, city: a.id, text: a.name + ' and ' + b.name + ' are now sister cities.' });
    return { ok: 1 };
  }
  function untwinAt(p, q) {
    S.cities.forEach(function (c) {
      var o = c.twin != null ? cityById(c.twin) : null;
      if (o && ((c.civ === p && o.civ === q) || (c.civ === q && o.civ === p))) { delete c.twin; delete o.twin; }
      else if (c.twin != null && !o) delete c.twin;
    });
  }
  function twinsBetween(p, q) { return S.cities.filter(function (c) { var o = c.twin != null ? cityById(c.twin) : null; return c.civ === p && o && o.civ === q; }).length; }

  /* ---------- time capsules ----------
     A city may bury one time capsule (B.capsule). S.capsules = [{ city, civ, t, at, snap }]: it is opened R.CAPSULE.turns
     later by whoever then holds the city, bringing culture and a look back at the world as it was. */
  var CAP = R.CAPSULE;
  function capsuleSnap(c) {
    var nat = S.civs.filter(function (o) { return o.alive && isNation(o); });
    var big = S.cities.slice().sort(function (a, b) { return b.size - a.size; })[0];
    var top = nat.slice().sort(function (a, b) { return score(b.id) - score(a.id); })[0];
    var wars = []; nat.forEach(function (a) { nat.forEach(function (b) { if (a.id < b.id && atWar(a.id, b.id)) wars.push(a.name + ' and ' + b.name); }); });
    var cv = civ(c.civ);
    return { leader: leaderTitle(cv), nation: cv.name, city: c.name, size: c.size, year: yearOf(S.turn), nations: nat.length, big: big ? big.name + ' (' + big.size + ')' : '', top: top ? top.name : '', wars: wars.slice(0, 3), techs: Object.keys(cv.techs).length };
  }
  function buryCapsule(c) {
    S.capsules = S.capsules || [];
    c.capsule = 1;
    S.capsules.push({ city: c.id, civ: c.civ, t: S.turn, at: S.turn + CAP.turns, snap: capsuleSnap(c) });
    emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'The people of ' + c.name + ' buried a time capsule, to be opened in ' + CAP.turns + ' turns.' });
  }
  function capsuleTick() {
    (S.capsules || []).forEach(function (k) {
      if (k.open || S.turn < k.at) return;
      k.open = S.turn;
      var c = cityById(k.city); if (!c) return;
      var cv = civ(c.civ), cul = CAP.culture * (1 + eraOf(cv)); c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
      var s0 = k.snap;
      emit({ type: 'capsule', civ: c.civ, x: c.x, y: c.y, city: c.id, cul: cul, snap: s0, same: k.civ === c.civ,
        text: 'A time capsule buried in ' + s0.city + ' in ' + s0.year + ' has been opened in ' + c.name + '.' });
    });
  }

  /* ---------- a base on the Moon ---------- */
  function moonBaseBuilt(c) {
    S.moonBase = S.moonBase || {};
    var first = !Object.keys(S.moonBase).length; S.moonBase[c.civ] = S.turn;
    if (first) { var cv = civ(c.civ), cul = R.MOONBASE.culture * (1 + eraOf(cv)); c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul; }
    emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'The ' + civ(c.civ).name + ' have built ' + (first ? 'the first ' : 'a ') + 'base on the Moon.' });
  }
  /* ---------- sieges ----------
     A city with enemy troops or warships on R.SIEGE.need of the eight tiles around it is under siege: c.besieged counts
     the turns. Its trade routes carry nothing, it loses food, and its people grow restless. A city that holds out for
     R.SIEGE.fame turns and is still its owner's when the siege lifts earns culture and a place in the chronicle. */
  var SG = R.SIEGE;
  function foesAround(c) {
    var ix = unitIndex(), n = 0, by = {};
    DIR8.forEach(function (d) {
      var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return;
      var here = ix.at.get(idx(X, Y)); if (!here) return;
      for (var i = 0; i < here.length; i++) { var u = here[i]; if (u.civ !== c.civ && !u.on && isMil(u) && !isAir(u) && atWar(u.civ, c.civ)) { n++; by[u.civ] = (by[u.civ] || 0) + 1; break; } }
    });
    return { n: n, by: by };
  }
  function siegeTick() {
    S.cities.forEach(function (c) {
      var f = foesAround(c);
      if (f.n >= SG.need) {
        if (!c.besieged || c.sgCiv !== c.civ) {
          c.besieged = 0; c.sgCiv = c.civ;
          var top = Object.keys(f.by).sort(function (a, b) { return f.by[b] - f.by[a]; })[0];
          c.sgBy = top != null ? +top : null;
          emit({ type: 'siege', civ: c.civ, other: c.sgBy, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human && !(c.sgBy != null && civ(c.sgBy).human),
            text: c.name + ' is under siege' + (c.sgBy != null ? ' by the ' + civ(c.sgBy).name : '') + ': its trade is cut off and its food is running short.' });
        }
        c.besieged++;
      } else if (c.besieged) {
        var held = c.besieged, mine = c.sgCiv === c.civ;
        delete c.besieged; delete c.sgCiv; delete c.sgBy;
        if (mine && held >= SG.fame) {
          var cv = civ(c.civ), cul = SG.culture * (1 + eraOf(cv)); c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
          c.heldSiege = held;
          emit({ type: 'siegeheld', civ: c.civ, x: c.x, y: c.y, city: c.id, cul: cul, text: 'The siege of ' + c.name + ' is lifted after ' + held + ' turns. Its defenders will be remembered (+' + cul + ' culture).' });
        } else if (mine) emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: 'The siege of ' + c.name + ' is lifted.' });
      }
    });
  }
  function siegeUnrest(c) { return c.besieged ? Math.min(SG.maxUnrest, 1 + Math.floor(c.besieged / SG.unrest)) : 0; }

  /* ---------- rationing ----------
     cv.ration = the turn rationing began. Only at war: more production everywhere, less food and luxury, and the people's
     patience wears thin the longer it lasts. It ends by choice or when the last war ends. */
  var RA = R.RATION;
  function rationBlock(cv) {
    if (cv.ration) return null;
    if (!S.civs.some(function (o) { return o.alive && o.id !== cv.id && isNation(o) && atWar(cv.id, o.id); })) return 'Only while at war with another nation.';
    return null;
  }
  function setRation(cid, on) {
    var cv = civ(cid);
    if (on) { var bl = rationBlock(cv); if (bl) return { err: bl }; if (!cv.ration) { cv.ration = S.turn; fxChanged(); emit({ type: 'info', civ: cid, quiet: !cv.human, text: 'The ' + cv.name + ' have brought in rationing to feed the war.' }); } }
    else if (cv.ration) { cv.rationEnd = S.turn; cv.rationLen = S.turn - cv.ration; delete cv.ration; fxChanged(); emit({ type: 'info', civ: cid, quiet: !cv.human, text: 'Rationing has ended among the ' + cv.name + '.' }); }
    return { ok: 1 };
  }
  function rationUnrest(c) {
    var cv = civ(c.civ);
    if (cv.ration) return Math.min(RA.max, Math.floor((S.turn - cv.ration) / RA.every));
    if (cv.rationEnd && S.turn - cv.rationEnd < RA.fade) return Math.min(RA.max, Math.floor((cv.rationLen || 0) / RA.every)) > 0 ? 1 : 0;   // a grumble while it fades
    return 0;
  }
  function rationTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !cv.ration) return;
      if (!S.civs.some(function (o) { return o.alive && o.id !== cv.id && isNation(o) && atWar(cv.id, o.id); })) setRation(cv.id, false);
    });
  }

  /* ---------- museum ships ----------
     A veteran ship (level R.MSHIP.lvl or more) in one of its own cities can be laid up as a museum: c.mships keeps it,
     and it gives the city culture and tourism for ever. */
  var MS = R.MSHIP;
  function museumBlock(u) {
    if (!isShip(u) || !U[u.type].a) return 'Only warships can become museum ships.';
    if (unitLevel(u) < MS.lvl) return 'Only a veteran ship (with ' + MS.lvl + ' promotions or more) is famous enough.';
    var c = cityAt(u.x, u.y); if (!c || c.civ !== u.civ) return 'Bring it into one of your harbours first.';
    if ((c.mships || []).length >= MS.max) return c.name + ' already has ' + MS.max + ' museum ships.';
    return null;
  }
  function museumShip(u) {
    var bl = museumBlock(u); if (bl) return { err: bl };
    var c = cityAt(u.x, u.y), name = u.nick || (U[u.type].name + ' of ' + c.name);
    c.mships = (c.mships || []).concat([{ n: name, k: u.type, t: S.turn, w: u.xp || 0 }]);
    removeUnit(u);
    emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: 'The veteran ' + name + ' is laid up in ' + c.name + ' as a museum ship.' });
    return { ok: 1, city: c.id };
  }
  function mshipCul(c) { return (c.mships || []).length * MS.cul; }
  function mshipTour(c) { return (c.mships || []).length * MS.tour; }
  function shipObsolete(u) { var up = U[u.type].up; return !!(up && U[up] && knows(civ(u.civ), U[up].tech)); }

  /* ---------- shipwrecks and salvage ----------
     S.wrecks = [{ x, y, t, era, civ, k, old }]: ships sunk in battle leave a wreck, and a few ancient wrecks lie on the
     sea floor from the start. Once a nation knows R.WRECK.tech, any of its ships on a wreck can salvage it: gold, and from
     an old wreck perhaps a treasure that becomes an Artifact in a museum. */
  var WR = R.WRECK;
  function wreckInit() {
    S.wrecks = S.wrecks || [];
    var tries = 0, want = WR.start;
    while (S.wrecks.length < want && tries++ < 4000) {
      var i = Math.floor(Math.random() * S.tiles.length), x = xOf(i), y = yOf(i);
      if (!isWater(x, y) || isPole(x, y) || S.wrecks.some(function (w) { return dist(w.x, w.y, x, y) < 6; })) continue;
      if (!DIR8.some(function (d) { return inb(x + d[0], y + d[1]) && !isWater(x + d[0], y + d[1]); })) continue;   // near a shore
      S.wrecks.push({ x: x, y: y, t: 0, era: 0, civ: null, k: 'trireme', old: 1 }); tile(x, y).wk = 1;
    }
  }
  function addWreck(u) {
    if (!isShip(u) || !inb(u.x, u.y) || !isWater(u.x, u.y)) return;
    S.wrecks = S.wrecks || [];
    if (S.wrecks.some(function (w) { return w.x === u.x && w.y === u.y; })) return;
    S.wrecks.push({ x: u.x, y: u.y, t: S.turn, era: civ(u.civ) ? eraOf(civ(u.civ)) : 0, civ: u.civ, k: u.type }); tile(u.x, u.y).wk = 1;
    if (S.wrecks.length > WR.cap) { var o = S.wrecks.shift(); delete tile(o.x, o.y).wk; }
  }
  function wreckAt(x, y) { return (S.wrecks || []).filter(function (w) { return w.x === x && w.y === y; })[0] || null; }
  function salvageBlock(u) {
    if (!isShip(u)) return 'Only ships can salvage wrecks.';
    var w = wreckAt(u.x, u.y); if (!w) return 'There is no wreck here.';
    if (!knows(civ(u.civ), WR.tech)) return 'Needs ' + TECH[WR.tech].name + '.';
    if (u.mv <= 0) return 'No moves left this turn.';
    return null;
  }
  function salvage(u) {
    var bl = salvageBlock(u); if (bl) return { err: bl };
    var w = wreckAt(u.x, u.y), cv = civ(u.civ), era = eraOf(cv);
    var gold = WR.gold + WR.goldEra * Math.max(0, era - w.era); cv.gold += gold;
    S.wrecks = S.wrecks.filter(function (q) { return q !== w; }); delete tile(w.x, w.y).wk; u.mv = 0;
    var find = null, oldish = w.old || era - w.era >= 2;
    if (oldish && Math.random() < WR.treasure) {
      var room = citiesOf(cv.id).filter(function (k) { return workRoom(k, 'artifact'); })[0];
      if (room) {
        var F = WR.finds, title = F[Math.floor(Math.random() * F.length)].replace('{who}', w.civ != null && civ(w.civ) ? civ(w.civ).name : 'an ancient people');
        S.works = S.works || []; S.wkN = (S.wkN || 0) + 1;
        find = { id: S.wkN, k: 'artifact', title: title, by: w.civ != null && civ(w.civ) ? civ(w.civ).name : 'Unknown', civ: cv.id, t: S.turn, c: room.id, era: era, wreck: 1 };
        S.works.push(find);
      }
    }
    emit({ type: 'salvage', civ: cv.id, x: u.x, y: u.y, quiet: !cv.human, gold: gold, find: find ? find.title : null,
      text: 'Divers of the ' + cv.name + ' salvaged a sunken ' + U[w.k].name.toLowerCase() + ': +' + gold + ' gold' + (find ? ', and \u201c' + find.title + '\u201d for the museum of ' + cityById(find.c).name : '') + '.' });
    return { ok: 1, gold: gold, find: find };
  }

  /* ---------- notable citizens ----------
     Now and then a big city brings forth a named local figure: a scholar, a poet, an athlete, a merchant, an inventor
     or a preacher, according to what the city has built. Each gives a small one-off gift; c.notables keeps the last few. */
  var NT = R.NOTABLE;
  function notableTick() {
    S.cities.forEach(function (c) {
      var cv = civ(c.civ); if (!isNation(cv) || c.size < NT.size) return;
      if (Math.random() >= NT.chance * c.size / NT.size) return;
      var kinds = NT.kinds.filter(function (k) { return !k.need || hasB(c, k.need); }); if (!kinds.length) return;
      var K = kinds[Math.floor(Math.random() * kinds.length)], era = eraOf(cv), v = Math.round(K.v * (1 + era * 0.5));
      var name = NT.names[Math.floor(Math.random() * NT.names.length)];
      if (K.k === 'scholar') cv.beakers += v;
      else if (K.k === 'poet') { c.cul = (c.cul || 0) + v; cv.culture = (cv.culture || 0) + v; }
      else if (K.k === 'athlete') c.fest = Math.max(c.fest || 0, S.turn + K.turns);
      else if (K.k === 'merchant') cv.gold += v;
      else if (K.k === 'inventor') c.shields += v;
      else if (K.k === 'preacher') cv.faith = (cv.faith || 0) + v;
      var line = K.line.replace('{n}', name).replace('{c}', c.name);
      c.notables = (c.notables || []).concat([{ n: name, k: K.k, t: S.turn }]).slice(-6);
      emit({ type: 'notable', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: line + ' (' + K.gift.replace('{v}', v).replace('{t}', K.turns) + ')' });
    });
  }

  /* ---------- double agents ----------
     cv.doubles[o] = { name, until }: a spy of nation o, caught by cv and turned. While it serves, o's missions against cv
     fail more often, cv is warned of them, and cv can read o's research and treasury. It may be found out. */
  var DA = R.DOUBLE;
  function doubleOf(cid, o) { var d = (civ(cid).doubles || {})[o]; return d && d.until > S.turn ? d : null; }
  function turnAgent(cid, o, name) {
    var cv = civ(cid); cv.doubles = cv.doubles || {};
    cv.doubles[o] = { name: name || 'the agent', until: S.turn + DA.turns, t: S.turn };
    emit({ type: 'info', civ: cid, other: o, quiet: !cv.human, text: 'Agent ' + (name || '') + ' of the ' + civ(o).name + ' now works for the ' + cv.name + ', and sends false reports home.' });
    return { ok: 1 };
  }
  function doubleTick() {
    S.civs.forEach(function (cv) {
      if (!cv.doubles) return;
      Object.keys(cv.doubles).forEach(function (o) {
        var d = cv.doubles[o];
        if (d.until <= S.turn || !civ(+o).alive) { delete cv.doubles[o]; return; }
        if (Math.random() < DA.expose) {
          delete cv.doubles[o]; adjAtt(+o, cv.id, -DA.att);
          emit({ type: 'info', civ: cv.id, other: +o, quiet: !cv.human && !civ(+o).human, text: 'The ' + civ(+o).name + ' have found out that agent ' + d.name + ' was working for the ' + cv.name + '.' });
        }
      });
    });
  }
  /* a spy of `spyCiv` begins a mission in a city of `owner`: warn the owner if they have a double agent there */
  function doubleWarn(spyCiv, owner, m, c) {
    if (!doubleOf(owner, spyCiv) || m === 'intel' || m === 'counter') return;
    var M = R.SPY.MISSIONS[m];
    emit({ type: 'spy', civ: owner, other: spyCiv, x: c.x, y: c.y, city: c.id, quiet: !civ(owner).human, victim: true,
      text: 'Our double agent warns that the ' + civ(spyCiv).name + ' have sent a spy to ' + c.name + ' (' + ((M && M.name) || m) + ').' });
  }

  /* ---------- flags and mottos ----------
     cv.fl = { a: field colour, b: second colour, p: pattern, e: emblem }; cv.motto. Every nation has one from the start;
     the player can change theirs. */
  var FG = R.FLAGS;
  function flagInit() {
    S.civs.forEach(function (cv) {
      if (cv.fl || !isNation(cv)) return;
      var h = 0, s = cv.name || ''; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      cv.fl = { a: cv.color, b: FG.seconds[h % FG.seconds.length], p: FG.patterns[(h >>> 3) % FG.patterns.length], e: FG.emblems[(h >>> 7) % FG.emblems.length] };
      if (!cv.motto) cv.motto = FG.mottos[(h >>> 11) % FG.mottos.length];
    });
  }
  function setFlag(cid, fl, motto) {
    var cv = civ(cid); if (!cv) return { err: 'No such nation.' };
    if (fl) cv.flMine = 1;
    if (fl) cv.fl = { a: fl.a || cv.fl.a, b: fl.b || cv.fl.b, p: FG.patterns.indexOf(fl.p) >= 0 ? fl.p : cv.fl.p, e: FG.emblems.indexOf(fl.e) >= 0 ? fl.e : cv.fl.e };
    if (motto != null) cv.motto = String(motto).slice(0, 60);
    return { ok: 1 };
  }
  /* ---------- history: scores for the graph, map snapshots for the replay ---------- */
  function popOf(cid) { var p = 0; citiesOf(cid).forEach(function (c) { p += c.size; }); return p; }
  function snapOwners() {
    // one character per tile: '.' sea, '-' unclaimed land, 'A'+civ id for owned land, lower case for a city
    var out = '';
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i];
      if (T[t.t].water) { out += '.'; continue; }
      var o = t.own >= 0 && cmap[t.own] ? cmap[t.own] : null;
      if (!o) { out += '-'; continue; }
      out += snapCh(o.civ, o.x === xOf(i) && o.y === (yOf(i)));
    }
    // run-length encode
    var rle = '', k = 0;
    while (k < out.length) { var ch2 = out[k], n = 1; while (k + n < out.length && out[k + n] === ch2 && n < 999) n++; rle += (n > 1 ? n : '') + ch2; k += n; }
    return rle;
  }
  /* nations 0-25 are A-Z (a-z for a city); later ids (city-states) use Latin Extended-A pairs */
  function snapCh(id, city) { if (id < 26) { var ch = String.fromCharCode(65 + id); return city ? ch.toLowerCase() : ch; } return String.fromCharCode(0x100 + (id - 26) * 2 + (city ? 1 : 0)); }
  function snapId(ch) { var n = ch.charCodeAt(0); return n >= 0x100 ? 26 + ((n - 0x100) >> 1) : ch.toUpperCase().charCodeAt(0) - 65; }
  function snapCity(ch) { var n = ch.charCodeAt(0); return n >= 0x100 ? (n - 0x100) % 2 === 1 : ch !== ch.toUpperCase(); }
  function unRLE(r, len) { var out = '', num = ''; for (var i = 0; i < r.length; i++) { var c = r[i]; if (c >= '0' && c <= '9') num += c; else { out += c.repeat(num ? +num : 1); num = ''; } } return out; }
  function recordHistory() {
    S.hist = S.hist || []; S.snaps = S.snaps || [];
    if (S.turn % 2 === 0) {
      var live = function (f) { return S.civs.map(function (c) { return !isNation(c) || !c.alive ? 0 : f(c); }); };
      S.hist.push({ t: S.turn, s: live(function (c) { return score(c.id); }), p: S.civs.map(function (c) { return isNation(c) ? popOf(c.id) : 0; }),
        r: live(function (c) { return Object.keys(c.techs).length; }), m: live(function (c) { return Math.round(militaryPower(c.id)); }), c: live(function (c) { return Math.round(c.culture || 0); }),
        n: live(function (c) { return citiesOf(c.id).length; }), g: live(function (c) { return Math.round(c.gold || 0); }) });
    }
    if (S.turn % (S.w * S.h > 5000 ? 8 : 4) === 0 || S.turn === 2) S.snaps.push({ t: S.turn, m: snapOwners() });
  }
  /* ---------- the United Nations ---------- */
  function unCheck() {
    if (S.over || S.wonders.un == null || (S.vic && S.vic.diplo === false)) return;
    var home = cmap[S.wonders.un]; if (!home) return;
    S.unNext = S.unNext || S.turn + 2;
    if (S.turn < S.unNext) return;
    S.unNext = S.turn + R.UN.every;
    var owner = home.civ, alive = S.civs.filter(function (c) { return c.alive && isNation(c); });
    if (!isNation(civ(owner))) return;
    var rival = alive.filter(function (c) { return c.id !== owner; }).sort(function (a, b) { return popOf(b.id) - popOf(a.id); })[0];
    if (!rival) return;
    S.unVote = { cands: [owner, rival.id], turn: S.turn };
    var voters = alive.filter(function (c) { return c.human && S.unVote.cands.indexOf(c.id) < 0; });
    if (voters.length) { voters.forEach(function (h) { pendFor({ from: owner, kind: 'unvote', cands: S.unVote.cands }, h.id); }); return; }
    finishVote(null);
  }
  /* humanChoice: the civ id the human votes for, or -1 to abstain (ignored if no human) */
  function finishVote(humanChoice) {
    var v = S.unVote; if (!v) return null;
    S.unVote = null;
    var tally = {}, total = 0, picks = {};
    v.cands.forEach(function (k) { tally[k] = 0; });
    S.civs.forEach(function (c) {
      if (!c.alive || !isNation(c)) return;
      var pop = popOf(c.id); total += pop;
      var pick;
      if (v.cands.indexOf(c.id) >= 0) pick = c.id;
      else if (c.human) pick = humanChoice && typeof humanChoice === 'object' ? (humanChoice.byCiv[c.id] != null ? humanChoice.byCiv[c.id] : -1) : humanChoice;
      else {
        var a = v.cands[0], b = v.cands[1];
        var sa = att(c.id, a) + (allied(c.id, a) ? 40 : 0) - (atWar(c.id, a) ? 100 : 0) + (c.met[a] ? 0 : -20);
        var sb = att(c.id, b) + (allied(c.id, b) ? 40 : 0) - (atWar(c.id, b) ? 100 : 0) + (c.met[b] ? 0 : -20);
        pick = Math.abs(sa - sb) < 20 ? -1 : sa > sb ? (sa >= 25 ? a : -1) : (sb >= 25 ? b : -1);
      }
      picks[c.id] = pick;
      if (pick != null && pick >= 0 && tally[pick] != null) tally[pick] += pop;
    });
    // city-states vote with their ally
    S.civs.forEach(function (c) {
      if (!c.alive || !c.cs) return;
      var pop = popOf(c.id), a = c.csAlly, pick = -1; total += pop;
      if (a >= 0) pick = v.cands.indexOf(a) >= 0 ? a : picks[a];
      if (pick != null && pick >= 0 && tally[pick] != null) tally[pick] += pop;
    });
    var winner = null;
    v.cands.forEach(function (k) { if (total && tally[k] / total >= R.UN.need) winner = k; });
    var txt = 'United Nations vote for World Leader: ' + v.cands.map(function (k) { return civ(k).name + ' ' + Math.round(tally[k] / Math.max(1, total) * 100) + '%'; }).join(', ') + ' (two thirds of the world\u2019s people needed).';
    emit({ type: 'unvote', civ: -1, text: winner != null ? txt + ' The ' + civ(winner).name + ' are elected World Leader!' : txt + ' No one is elected.', tally: tally, total: total });
    S.unLast = { tally: tally, total: total, turn: S.turn };
    if (winner != null) S.unWinner = winner;
    checkOver();
    return { tally: tally, total: total, winner: winner };
  }

  function visibility(cid) {
    var v = new Uint8Array(S.w * S.h);
    function mark(x, y, r) { for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var X = x + dx, Y = y + dy; if (inb(X, Y)) v[idx(X, Y)] = 1; } }
    var extra = fx(cid).sight || 0;
    var shipX = fx(cid).shipSight || 0, radar = fx(cid).radar;
    S.units.forEach(function (u) { if (u.civ === cid) { var t = tile(u.x, u.y).t; mark(u.x, u.y, (U[u.type].sight || (isAir(u) || t === 'hills' || t === 'mountains' ? 2 : 1)) + extra + (isShip(u) ? shipX : 0)); } });
    S.cities.forEach(function (c) { if (c.civ === cid) { RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (inb(X, Y)) v[idx(X, Y)] = 1; }); mark(c.x, c.y, radar ? 4 : 2); } });
    var cv = civ(cid), added = 0;
    if (fx(cid).satSight) v.fill(1);       // Spy Satellites: the whole world, as it is now
    if (cv.explored) for (var i = 0; i < v.length; i++) if (v[i] && !cv.explored[i]) { cv.explored[i] = 1; added++; }
    if (isNation(cv)) (S.nws || []).forEach(function (w) { if (v[idx(w.x, w.y)] && !(cv.nwSeen || {})[w.k]) nwFound(cid, w); });
    return { vis: v, added: added };
  }

  function yearOf(turn) {
    var x = Math.min(turn - 1, maxTurns()) / maxTurns();
    var y = -4000 + 6000 * (1 - Math.pow(1 - x * 0.97, 2.3)) / (1 - Math.pow(0.03, 2.3));
    y = y < -1000 ? Math.round(y / 10) * 10 : Math.round(y);
    if (y === 0) y = 1;
    return y < 0 ? (-y) + ' BC' : y + ' AD';
  }

  return {
    RAD: RAD, DIR8: DIR8, TECH: TECH,
    get S() { return S; },
    on: function (f) { listeners.push(f); },
    notify: function (e) { emit(e); },
    newGame: newGame, save: save, load: load,
    idx: idx, inb: inb, tile: tile, dist: dist, civ: civ, cityAt: cityAt, cityById: cityById, unitsAt: unitsAt,
    unitById: unitById, citiesOf: citiesOf, unitsOf: unitsOf, tileOwner: tileOwner, isWater: isWater, knows: knows, eraOf: eraOf,
    hasWonder: hasWonder, hasWalls: hasWalls, isMil: isMil, isShip: isShip, fullMv: fullMv, coastal: coastal, hasRoad: hasRoad,
    cargoOf: cargoOf, shipWithRoom: shipWithRoom, board: board, unload: unload,
    canImprove: canImprove, canImproveAt: canImproveAt, startJob: startJob, jobTime: jobTime, jobLeft: jobLeft,
    diff: D, diffKey: diffKey, tileYield: tileYield, cityYield: cityYield, happiness: happiness, fixOrder: fixOrder, growCost: growCost, sizeCap: sizeCap, assign: assign, siteScore: siteScore,
    canFound: canFound, foundCity: foundCity, captureCity: captureCity,
    itemCost: itemCost, itemName: itemName, canBuild: canBuild, buildOptions: buildOptions, setBuild: setBuild, buyCost: buyCost, buy: buy,
    addUnit: addUnit, removeUnit: removeUnit, step: step, findPath: findPath, followPath: followPath, odds: odds,
    atkStrength: atkStrength, defStrength: defStrength, defenderOf: defenderOf, moveCost: moveCost, enemyOn: enemyOn,
    atWar: atWar, declareWar: declareWar, makePeace: makePeace, militaryPower: militaryPower,
    activeEmergencies: activeEmergencies, emergencyVs: emergencyVs, joinEmergency: joinEmergency, compStandings: compStandings,
    routePairs: routePairs, plundered: plundered, nearRouteTile: nearRouteTile, routeTiles: routeTiles,
    slotsOf: slotsOf, worksIn: worksIn, workRoom: workRoom, totalSlots: totalSlots, createWork: createWork, cityTourism: cityTourism, tourismOf: tourismOf,
    tourMods: tourMods, visitors: visitors, domestic: domestic, dominant: dominant, cultureWinner: cultureWinner,
    districtSlots: districtSlots, districtCount: districtCount, districtSites: districtSites, districtSiteOK: districtSiteOK, districtAdj: districtAdj,
    districtValue: districtValue, bestDistrictSite: bestDistrictSite, districtYield: districtYield, hasDistrict: hasDistrict,
    cityEmission: cityEmission, cityFloodRisk: cityFloodRisk, floodStage: floodStage, climateStage: climateStage, climateEta: climateEta,
    loyalty: loyalty, gvrOf: gvrOf, gvrAt: gvrAt, gvrFx: gvrFx, appointGov: appointGov, promoteGov: promoteGov,
    promoChoices: promoChoices, promoOK: promoOK, promote: promote, promoPending: promoPending, unitLevel: unitLevel, nextXp: nextXp, hasPromo: hasPromo,
    unitDom: unitDom, ggNear: ggNear, ggNeed: ggNeed, canCitadel: canCitadel, gainXp: gainXp, atkStrength: atkStrength, defStrength: defStrength,
    mem: mem, opinionMods: opinionMods, grievances: grievances, grieve: grieve, justified: justified, persOf: persOf, temperament: temperament,
    agendaName: agendaName, agendaKnown: agendaKnown, agendaVal: agendaVal, condemned: condemned,
    ageKind: ageKind, isGoldenAge: isGoldenAge, ageThresh: ageThresh, ageName: ageName, dedSlots: dedSlots, setDedications: setDedications, moment: moment,
    delegates: delegates, embargoed: embargoed, luxBanned: luxBanned, resText: resText, resTitle: resTitle, finishCongress: finishCongress, wcActive: wcActive, wcEvery: wcEvery,
    nwOfCity: nwOfCity, mainRel: mainRel, tradeLinks: tradeLinks, wonderCount: wonderCount, shipCount: shipCount,
    att: att, adjAtt: adjAtt, allied: allied, makeAlliance: makeAlliance, breakAlliance: breakAlliance,
    giveTech: giveTech, giveGold: giveGold, techsOnlyA: techsOnlyA, techValue: techValue,
    xOf: xOf, yOf: yOf, canon: canon, latOf: latOf, eastOf: eastOf, isPole: isPole, topo: function () { return TP; }, enterVillage: enterVillage, enemyReach: enemyReach, airReach: airReach, foundPreview: foundPreview, workedBy: workedBy, routeOptions: routeOptions, warCost: warCost, histAdd: histAdd, histOf: histOf, pins: pins, addPin: addPin, removePin: removePin, roadToStep: roadToStep, emit: emit, flipCity: flipCity, makeRegions: makeRegions, placeName: placeName, depleteLeft: depleteLeft, depleteLife: depleteLife, flooded: flooded, seasonAt: seasonAt, historicOf: historicOf, whyFor: whyFor, whyNote: whyNote, whyHint: whyHint, ceasefireOn: ceasefireOn, ceasefireBlocks: ceasefireBlocks, congressForecast: congressForecast, lobbyCost: lobbyCost, lobby: lobby, placeDeposit: placeDeposit, worldEventTick: worldEventTick, enterEvent: enterEvent, wevStatus: wevStatus, wevMeasure: wevMeasure, canAirlift: canAirlift, airlift: airlift, airliftTargets: airliftTargets, polderTarget: polderTarget, editRefresh: editRefresh, reindex: reindex, mapFromState: mapFromState, scenarioStatus: scenarioStatus, scenarioTick: scenarioTick, dailySetup: dailySetup, weeklySetup: weeklySetup, weekKey: weekKey, withSeededRandom: withSeededRandom, goalProgress: goalProgress, weatherFronts: weatherFronts, inFront: inFront, weatherAt: weatherAt, weatherTick: weatherTick, pirateTick: pirateTick, seaRouteNear: seaRouteNear, shoreLoot: shoreLoot, pirateRaid: pirateRaid, pirateShipType: pirateShipType, whatIf: whatIf, gaNeed: gaNeed, admiralNear: admiralNear, bestWarship: bestWarship, famousAt: famousAt, famousReport: famousReport, leaderAge: leaderAge, leaderAgeByName: leaderAgeByName, battleFromEvent: battleFromEvent, depleteTick: depleteTick, floodTick: floodTick, historicTick: historicTick, reliefTick: reliefTick, wonderRaces: wonderRaces, remember: remember, memoryOf: memoryOf, gwOwner: gwOwner, digCanal: digCanal, mountainBeside: mountainBeside, RULES_MARKET_CAP: R.MARKET.cap, harvestOf: harvestOf, harvestFood: harvestFood, reliefCost: reliefCost, famineRelief: famineRelief, marketData: marketData, marketIncome: marketIncome, freeCity: freeCity, generalNear: generalNear, generalAge: generalAge, nameGeneral: nameGeneral, dmzOf: dmzOf, dmzIntruders: dmzIntruders, addDmz: addDmz, isProject: isProject, hasPact: hasPact, pactsOf: pactsOf, signPact: signPact, endPact: endPact, inCoalition: inCoalition, coalitionVs: coalitionVs, joinCoalition: joinCoalition, runaway: runaway, turnSteps: turnSteps, weary: weary, warScore: warScore, peaceTerms: peaceTerms, acceptTerms: acceptTerms, termText: termText, paceMul: paceMul, touchUnits: touchUnits, corpsMate: corpsMate, formCorps: formCorps, corpsName: corpsName, corpsMul: corpsMul, outOfSupply: outOfSupply, SUPPLY: SUPPLY, victoryOf: victoryOf, nukesOf: nukesOf, nukeBanned: nukeBanned, canLaunch: canLaunch, nukePreview: nukePreview, launchNuke: launchNuke, victoryStatus: victoryStatus, citySites: citySites, unitsAtRisk: unitsAtRisk, bordersOpen: bordersOpen, closedTo: closedTo, hasOB: hasOB, obLeft: obLeft, signOB: signOB, endOB: endOB, unitClass: unitClass, rangeOf: rangeOf, canRanged: canRanged, rangedAttack: rangedAttack, rangedOdds: rangedOdds, combatPreview: combatPreview, exploreStep: exploreStep, exploreTarget: exploreTarget, expel: expel,
    isBarb: isBarb, govOf: govOf, canGov: canGov, revolution: revolution, wakeSentries: wakeSentries, nextInQueue: nextInQueue,
    canRoute: canRoute, establishRoute: establishRoute, helpWonder: helpWonder, routeValue: routeValue, routeTrade: routeTrade,
    techCost: techCost, researchOptions: researchOptions, setResearch: setResearch, canResearch: canResearch, unlocks: unlocks,
    endTurn: endTurn, visibility: visibility, score: score, yearOf: yearOf, checkOver: checkOver,
    spSeen: spSeen, resOf: resOf, haveRes: haveRes, nLux: nLux, mapGain: mapGain, mapValue: mapValue, shareMap: shareMap, mountainShut: mountainShut, siegeTick: siegeTick, siegeUnrest: siegeUnrest, foesAround: foesAround, rationBlock: rationBlock, setRation: setRation, rationUnrest: rationUnrest, museumBlock: museumBlock, museumShip: museumShip, shipObsolete: shipObsolete, addWreck: addWreck, wreckAt: wreckAt, salvageBlock: salvageBlock, salvage: salvage, notableTick: notableTick, doubleOf: doubleOf, turnAgent: turnAgent, doubleTick: doubleTick, setFlag: setFlag, flagInit: flagInit, reignAdd: reignAdd, leaderTitle: leaderTitle, realmName: realmName, movePalace: movePalace, loanFee: loanFee, loanable: loanable, loanBlock: loanBlock, lendWork: lendWork, loanTick: loanTick, twinBlock: twinBlock, twinCities: twinCities, twinsBetween: twinsBetween, buryCapsule: buryCapsule, capsuleTick: capsuleTick, napWith: napWith, napBlock: napBlock, signNap: signNap, armsTick: armsTick, cityNameTick: cityNameTick, eraName: eraName, resortSpot: resortSpot, resortTour: resortTour, firstsInit: firstsInit, firstsMove: firstsMove, firstGot: firstGot, occTick: occTick, twistOn: twistOn, worldTruce: worldTruce, GODS: GODS, godOf: godOf, choosePatron: choosePatron, favourPrice: favourPrice, favourBlock: favourBlock, callGod: callGod, switchOff: switchOff, twistSetup: twistSetup, twistTick: twistTick, raiseIsland: raiseIsland, tallyOf: tallyOf, warPoints: warPoints, termOptions: termOptions, buildTerms: buildTerms, occupy: occupy, makePuppet: makePuppet, annex: annex, foreignRoutes: foreignRoutes, fairBlock: fairBlock, holdFair: holdFair, triumph: triumph, botanicKinds: botanicKinds, alienTick: alienTick, alienAnswer: alienAnswer, isAlien: isAlien, alienActive: alienActive, alienTruce: alienTruce, alienShielded: alienShielded, alienShieldAt: alienShieldAt, alienFell: alienFell, alienSite: alienSite, gamesTick: gamesTick, gamesAnswer: gamesAnswer, holdGames: holdGames, gamesCost: gamesCost, medalTable: medalTable, gamesScore: gamesScore, takeCensus: takeCensus, censusTick: censusTick, themesIn: themesIn, themeName: themeName, upgradePlan: upgradePlan, upgradeAll: upgradeAll, boosted: boosted, techNeed: techNeed, boostTick: boostTick, boostStats: boostStats, missionBar: missionBar, greatNear: greatNear, pillageTarget: pillageTarget, pillage: pillage, pillageName: pillageName, pathYields: pathYields, pathPreview: pathPreview, luxContent: luxContent, boatYield: boatYield, canBuildBoats: canBuildBoats, canBuildBoatsAt: canBuildBoatsAt, buildBoats: buildBoats, boatGain: boatGain, cityStrikeOf: cityStrikeOf, cityTarget: cityTarget, cityStrike: cityStrike, cityStrikeTick: cityStrikeTick, realWorkTitle: realWorkTitle, workBy: workBy, placeNear: placeNear, giveRes: giveRes, resOnlyA: resOnlyA, missingRes: missingRes, markDeep: markDeep, placeResources: placeResources,
    fx: fx, isAir: isAir, aloft: aloft, hasB: hasB, ownU: ownU, ownB: ownB, bList: bList, bSum: bSum, hasRail: hasRail, upgradeOf: upgradeOf,
    maxTurns: maxTurns, finishVote: finishVote, humans: humans, hotseat: hotseat, religionProgress: religionProgress, religionWinner: religionWinner, economyShares: economyShares, economyWinner: economyWinner, economyTick: economyTick, settleTick: settleTick, summitTick: summitTick, summitAnswer: summitAnswer, doSummit: doSummit, rulersOf: rulersOf, worldNumbers: worldNumbers, recTick: recTick, nameRegions: nameRegions, practiceBattle: practiceBattle, PRACTICE: PRACTICE, partisans: partisans, gpName: gpName, leaderTrait: leaderTrait, altOf: altOf, choosePath: choosePath, canChoosePath: canChoosePath, pathOf: pathOf, pathsOn: pathsOn, aiPath: aiPath, pathTick: pathTick, goodOf: goodOf, fashionsOf: fashionsOf, fashionLux: fashionLux, fordsOn: fordsOn, placeFords: placeFords, conferenceTick: conferenceTick, conferenceAnswer: conferenceAnswer, conferenceTerms: conferenceTerms, warsNow: warsNow, nLux: nLux, luxContent: luxContent, moveCost: moveCost, checkElim: checkElim, voySector: voySector, voyageOf: voyageOf, voyageStep: voyageStep, memorialFor: memorialFor, memorialCulture: memorialCulture, obituary: obituary, warLetter: warLetter, registerNation: registerNation, unregisterNation: unregisterNation, uniqName: uniqName, BASE_CIVS: BASE_CIVS, parkStats: parkStats, parkCulture: parkCulture, parkContent: parkContent, parksOf: parksOf, nickTick: nickTick, nicksOf: nicksOf, nickOf: nickOf, rivalView: rivalView, letterTick: letterTick, lettersFor: lettersFor, letterBody: letterBody, hotNext: hotNext, hotFirst: hotFirst, pendingFor: pendingFor, congressVote: congressVote, congressWaiting: congressWaiting, unVoteCast: unVoteCast, popOf: popOf, unRLE: unRLE, snapOwners: snapOwners,
    cultureYield: cultureYield, cultureLevel: cultureLevel, borderR: borderR, civCulture: civCulture, expandBorders: expandBorders, gpNeed: gpNeed,
    greatActs: greatActs, greatAct: greatAct, GREAT_ACT: GREAT_ACT, startGolden: startGolden,
    upgradeCost: upgradeCost, canUpgrade: canUpgrade, upgrade: upgrade, diploOptions: diploOptions, diploAction: diploAction, inciteCost: inciteCost, canRefuel: canRefuel,
    spaceReady: spaceReady, spaceTravel: spaceTravel, launch: launch, pollutionChance: pollutionChance, workRate: workRate, wallMul: wallMul,
    snapId: snapId, snapCity: snapCity, worldEra: worldEra, barbEra: barbEra, lostWonderGold: lostWonderGold, turnsLeft: turnsLeft,
    techPath: techPath, setGoal: setGoal, opt: opt, agentsOf: agentsOf, agentsIn: agentsIn, stationAgent: stationAgent, setMission: setMission, recallAgent: recallAgent, missionChance: missionChance, agentReport: agentReport,
    dealsOf: dealsOf, addDeal: addDeal, startResearchDeal: startResearchDeal, researchCost: researchCost, cancelDeal: cancelDeal, gptIn: gptIn, corpsIn: corpsIn, corpFoundable: corpFoundable, foundCorp: foundCorp,
    setFocus: setFocus, chooseHeir: chooseHeir, splitNation: splitNation, techInfo: techInfo, masterOf: masterOf, vassalsOf: vassalsOf, tributeOf: tributeOf, surrenderBlock: surrenderBlock, makeVassal: makeVassal, freeVassal: freeVassal,
    stratSupply: stratSupply, stratUsed: stratUsed, stratInfo: stratInfo, resFree: resFree, appeal: appeal, digAt: digAt, canSeeDigs: canSeeDigs, excavate: excavate, addDig: addDig,
    isCS: isCS, isNation: isNation, nm: nm, Nm: Nm, csCity: csCity, csInf: inf, csTier: csTier, csStatus: csStatus, csBonus: csBonus,
    giftValue: giftValue, giftGold: giftGold, giftUnitTo: giftUnitTo, giftUnit: giftUnit, unitGiftValue: unitGiftValue, questText: questText, liberate: liberate, addInf: addInf,
    campAt: campAt, campCap: campCap, nwCulture: nwCulture, resolveEvent: resolveEvent,
    faithYield: faithYield, prophetCost: prophetCost, missionaryCost: missionaryCost, freePantheons: freePantheons, freeNames: freeNames, freeBeliefs: freeBeliefs,
    choosePantheon: choosePantheon, canFoundReligion: canFoundReligion, foundReligion: foundReligion, canEnhance: canEnhance, enhanceReligion: enhanceReligion,
    festivalCost: festivalCost, canFestival: canFestival, holyFestival: holyFestival, faithBuyCost: faithBuyCost, buyWithFaith: buyWithFaith, spreadTargets: spreadTargets, spreadReligion: spreadReligion, buyMissionary: buyMissionary, relMax: relMax, unitRel: unitRel, relB: relB,
    polSlots: polSlots, polAvailable: polAvailable, polCanChange: polCanChange, polWait: polWait, setPolicies: setPolicies, fx: fx, fxChanged: fxChanged, canBully: canBully, bully: bully, bullyPower: bullyPower, bullyTribute: bullyTribute
  };
})();
