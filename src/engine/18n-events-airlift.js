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
