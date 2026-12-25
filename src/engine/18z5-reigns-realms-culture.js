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
