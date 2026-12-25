  /* ---------- Great Admirals, famous battles and the age of leaders ----------
     cv.gap / cv.gan: Great Admiral points and how many have been born. S.battles: fights still being counted;
     S.famous: [{ x, y, name, t0, t1, n, sides: { civ: losses }, by }] battles big enough to be remembered. */
  var GA = R.GA, BT = R.BATTLES;
  function gaNeed(cv) { return Math.round(GA.base * Math.pow(GA.growth, cv.gan || 0)); }
  function admirals() { return S.units.filter(function (v) { return v.type === 'gadmiral'; }); }
  function admiralNear(u) {
    if (!isShip(u) || u.type === 'gadmiral') return null;
    var l = admirals();
    for (var i = 0; i < l.length; i++) if (l[i].civ === u.civ && dist(l[i].x, l[i].y, u.x, u.y) <= GA.auraR) return l[i];
    return null;
  }
  function seaXp(u, n) {
    var cv = civ(u.civ); if (!isNation(cv)) return;
    cv.gap = (cv.gap || 0) + n;
    if (cv.gap >= gaNeed(cv)) bornAdmiral(cv, u);
  }
  function bornAdmiral(cv, at) {
    var x = at.x, y = at.y;
    if (!isWater(x, y) && !cityAt(x, y)) return;
    var g = addUnit(cv.id, 'gadmiral', x, y);
    cv.gan = (cv.gan || 0) + 1; cv.gap = 0;
    var used = {}; admirals().forEach(function (v) { if (v.gname) used[v.gname] = 1; });
    var pool = R.GG_NAMES.filter(function (n) { return !used[n]; }); if (!pool.length) pool = R.GG_NAMES;
    g.gname = pool[Math.floor(Math.random() * pool.length)]; g.nick = 'Admiral ' + g.gname; g.born = S.turn;
    emit({ type: 'great', civ: cv.id, unit: g.id, x: x, y: y, quiet: !cv.human, text: 'A Great Admiral has risen in the fleet of the ' + cv.name + ': ' + g.nick + '. Ships near the admiral fight harder and heal faster.' });
  }
  /* ships near an admiral mend faster */
  function admiralHeal() {
    var l = admirals(); if (!l.length) return;
    S.units.forEach(function (u) {
      if (u.hp >= 10 || !isShip(u)) return;
      if (admiralNear(u)) u.hp = Math.min(10, u.hp + GA.heal);
    });
  }
  /* the best warship a nation can build now */
  function bestWarship(cid) {
    var cv = civ(cid), have = resOf(cid), best = null;
    Object.keys(U).forEach(function (k) {
      var ut = U[k];
      if (ut.kind !== 'ship' || !(ut.a > 0) || ut.nuke || ut.tech === 'nobuild' || !cv.techs[ut.tech]) return;
      if (ut.civ && !uniqMine(cid, k)) return;
      if (ut.res && !have[ut.res]) return;
      if (!best || ut.a + ut.d > U[best].a + U[best].d) best = k;
    });
    return best;
  }
  function raiseFleet(u) {
    var k = bestWarship(u.civ); if (!k) return { err: 'Your shipwrights cannot build a warship yet.' };
    var x = u.x, y = u.y;
    if (!isWater(x, y)) {
      var spot = null; DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!spot && inb(X, Y) && isWater(X, Y)) spot = [X, Y]; });
      if (!cityAt(x, y) && !spot) return { err: 'The admiral must be at sea or in a coastal city.' };
    }
    for (var i = 0; i < GA.fleet; i++) { var s = addUnit(u.civ, k, x, y); s.vet = 1; s.mv = 0; }
    return { ok: 1, k: k };
  }
  function voyage(u) {
    var cv = civ(u.civ), era = eraOf(cv), n = 0;
    if (cv.explored) {
      for (var dy = -14; dy <= 14; dy++) for (var dx = -14; dx <= 14; dx++) {
        var x = u.x + dx, y = u.y + dy; if (!inb(x, y) || dx * dx + dy * dy > 196) continue;
        var i = idx(x, y); if (!cv.explored[i]) { cv.explored[i] = 1; n++; }
      }
    }
    var gold = 60 + 40 * era, cul = 100 + 80 * era;
    cv.gold += gold; cv.culture = (cv.culture || 0) + cul;
    var cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0]; if (cap) cap.cul = (cap.cul || 0) + cul;
    return { gold: gold, cul: cul, seen: n };
  }

  /* ---------- famous battles ---------- */
  function battleName(x, y) {
    var c = S.cities.slice().sort(function (a, b) { return dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y); })[0];
    if (c && dist(x, y, c.x, c.y) <= 4) return 'Battle of ' + c.name;
    var best = null, bd = 6;
    (S.regions || []).forEach(function (rg) { var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    if (best) return 'Battle of the ' + best.n.replace(/^the /i, '');
    return c ? 'Battle near ' + c.name : 'A great battle';
  }
  function battleFromEvent(e) {
    if (e.x == null || e.civ == null || e.other == null) return;
    if (!civ(e.civ) || !civ(e.other) || civ(e.civ).barb || civ(e.other).barb) return;
    S.battles = (S.battles || []).filter(function (b) { return S.turn - b.t1 <= BT.gap; });
    var b = S.battles.filter(function (q) { return dist(q.x, q.y, e.x, e.y) <= BT.r && (q.sides[e.civ] != null || q.sides[e.other] != null); })[0];
    if (!b) { b = { x: e.x, y: e.y, t0: S.turn, t1: S.turn, n: 0, sides: {}, by: {} }; S.battles.push(b); }
    b.n++; b.t1 = S.turn;
    b.sides[e.civ] = (b.sides[e.civ] || 0) + (e.win ? 0 : 1);            // units lost: the loser of each fight
    b.sides[e.other] = (b.sides[e.other] || 0) + (e.win && !e.ranged ? 1 : 0);
    b.by[e.civ] = (b.by[e.civ] || 0) + 1;
    if (b.n >= BT.clashes && !b.famous) {
      // the centre of the fighting is the tile where it started; name it once it is big enough
      b.famous = 1; b.name = battleName(b.x, b.y);
      S.famous = S.famous || [];
      if (S.famous.some(function (f) { return f.name === b.name && S.turn - f.t1 < 40; })) b.name = 'Second ' + b.name;
      S.famous.push(b);
      emit({ type: 'battle', civ: e.civ, other: e.other, x: b.x, y: b.y, text: 'The ' + b.name + ' will be remembered: ' + civ(e.civ).name + ' against ' + civ(e.other).name + '.' });
      var sd = Object.keys(b.sides).map(Number).sort(function (p, q) { return b.sides[p] - b.sides[q]; });
      if (sd.length > 1 && b.sides[sd[0]] < b.sides[sd[1]]) triumph(sd[0], 'the ' + b.name.replace(/^Second /, 'Second '));
    }
  }
  function famousAt(x, y) { return (S.famous || []).filter(function (f) { return f.x === x && f.y === y; })[0] || null; }
  function famousReport(f) {
    var ids = Object.keys(f.sides).map(Number), lines = ids.map(function (id) { return { civ: id, name: civ(id).name, lost: f.sides[id], attacks: f.by[id] || 0 }; });
    lines.sort(function (a, b) { return a.lost - b.lost; });
    var victor = lines.length > 1 && lines[0].lost < lines[1].lost ? lines[0] : null;
    return { name: f.name, from: f.t0, to: f.t1, clashes: f.n, sides: lines, victor: victor };
  }

  /* ---------- the age of leaders ----------
     A leader's look ages over the reign: 0 young, 1 seasoned, 2 grey at the temples, 3 old. */
  function leaderAge(cid) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return 0;
    var span = Math.max(40, maxTurns()), held = S.turn - (cv.reignAt || 0);
    return held < span * 0.12 ? 0 : held < span * 0.3 ? 1 : held < span * 0.55 ? 2 : 3;
  }
  function leaderAgeByName(name) {
    if (!S) return 0;
    var cv = S.civs.filter(function (k) { return k.name === name && isNation(k); })[0];
    return cv ? leaderAge(cv.id) : 0;
  }
