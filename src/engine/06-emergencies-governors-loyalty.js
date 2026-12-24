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

