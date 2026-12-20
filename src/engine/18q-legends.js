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
