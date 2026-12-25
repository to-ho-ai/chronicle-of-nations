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

