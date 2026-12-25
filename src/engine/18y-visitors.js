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
