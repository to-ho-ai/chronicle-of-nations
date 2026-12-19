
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
