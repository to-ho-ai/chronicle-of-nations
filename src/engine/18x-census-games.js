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
