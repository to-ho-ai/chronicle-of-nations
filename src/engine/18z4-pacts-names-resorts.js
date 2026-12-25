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
