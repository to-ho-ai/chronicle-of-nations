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

