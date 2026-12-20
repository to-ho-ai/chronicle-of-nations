  /* ---------- natural wonder powers ---------- */
  var nwAdjCache = {};
  function nwAdjAt(i) {
    if (nwAdjCache.S !== S || nwAdjCache.n !== (S.nws || []).length) {
      var m = {};
      (S.nws || []).forEach(function (w) {
        var a = (R.NATURAL[w.k].pow || {}).adj; if (!a) return;
        DIR8.forEach(function (d) { var X = w.x + d[0], Y = w.y + d[1]; if (!inb(X, Y)) return; var k = idx(X, Y), o = m[k] = m[k] || { f: 0, p: 0, t: 0 }; o.f += a.f || 0; o.p += a.p || 0; o.t += a.t || 0; });
      });
      nwAdjCache = { S: S, n: (S.nws || []).length, m: m };
    }
    return nwAdjCache.m[i];
  }
  /* the natural wonders whose tile lies inside city c's borders */
  function nwOfCity(c) { var out = []; (S.nws || []).forEach(function (w) { if (tile(w.x, w.y).own === c.id) out.push(R.NATURAL[w.k]); }); return out; }
  function nwCityPow(c, key) { var v = 0; nwOfCity(c).forEach(function (N) { v += ((N.pow || {}).city || {})[key] || 0; }); return v; }
  /* bonuses from natural wonders held by the same nation within reach of the city */
  function nwNear(c, key) {
    var v = 0;
    (S.nws || []).forEach(function (w) {
      var nr = (R.NATURAL[w.k].pow || {}).near; if (!nr || !nr[key]) return;
      if (tileOwner(w.x, w.y) === c.civ && dist(w.x, w.y, c.x, c.y) <= nr.r) v += nr[key];
    });
    return v;
  }
  function nwDef(v) {
    var m = 0;
    (S.nws || []).forEach(function (w) {
      var d = (R.NATURAL[w.k].pow || {}).def; if (!d || tileOwner(w.x, w.y) !== v.civ) return;
      var c = cityAt(v.x, v.y);
      if (dist(w.x, w.y, v.x, v.y) <= 1 || (c && tile(w.x, w.y).own === c.id)) m = Math.max(m, d);
    });
    return m;
  }
  function nwHeals(u) {
    return (S.nws || []).some(function (w) {
      if (!(R.NATURAL[w.k].pow || {}).heal || tileOwner(w.x, w.y) !== u.civ) return false;
      var c = cityAt(u.x, u.y);
      return dist(w.x, w.y, u.x, u.y) <= 1 || (c && tile(w.x, w.y).own === c.id);
    });
  }
  function nwVolcano() {
    (S.nws || []).forEach(function (w) {
      if (!(R.NATURAL[w.k].pow || {}).erupt || Math.random() > 1 / 140) return;
      var hurt = 0;
      S.units.forEach(function (u) { if (dist(u.x, u.y, w.x, w.y) <= 2 && u.hp > 1) { u.hp = Math.max(1, u.hp - 3); hurt++; } });
      var rich = [];
      S.cities.forEach(function (c) { if (dist(c.x, c.y, w.x, w.y) <= 4) { c.silt = S.turn + 10; rich.push(c.name); } });
      emit({ type: 'disaster', civ: -1, x: w.x, y: w.y, quiet: !rich.length && !hurt,
        text: R.NATURAL[w.k].name + ' erupts!' + (hurt ? ' Units nearby are hurt.' : '') + (rich.length ? ' Ash will make the fields of ' + rich.join(', ') + ' rich for 10 turns.' : '') });
    });
  }

  /* ---------- policy cards ---------- */
  function polSlots(cv) { return R.POLICY_SLOTS[cv.gov || 'despotism'] || R.POLICY_SLOTS.despotism; }
  function polAvailable(cv) { return Object.keys(R.POLICIES).filter(function (id) { return knows(cv, R.POLICIES[id].tech); }); }
  function polCanChange(cv) { return !!cv.polFree || S.turn - (cv.polAt == null ? -999 : cv.polAt) >= R.POLICY_EVERY; }
  function polWait(cv) { return polCanChange(cv) ? 0 : R.POLICY_EVERY - (S.turn - cv.polAt); }
  /* drop cards that no longer have a slot (after a change of government) */
  function polTrim(cv) {
    cv.pol = cv.pol || {}; var sl = polSlots(cv);
    for (var k in R.POLICY_KINDS) { cv.pol[k] = (cv.pol[k] || []).filter(function (id) { return R.POLICIES[id] && R.POLICIES[id].slot === k; }).slice(0, sl[k]); }
    fxChanged();
  }
  /* put a whole new set of cards in play: { military: [...], economic: [...], civic: [...] } */
  function setPolicies(cid, set) {
    var cv = civ(cid);
    if (!polCanChange(cv)) return { err: 'You can change policies again in ' + polWait(cv) + ' turns.' };
    var sl = polSlots(cv), out = {}, used = {};
    for (var k in R.POLICY_KINDS) {
      var l = (set[k] || []).filter(function (id) { return id && !used[id]; });
      if (l.length > sl[k]) return { err: 'Your government has only ' + sl[k] + ' ' + R.POLICY_KINDS[k].toLowerCase() + ' slot' + (sl[k] === 1 ? '' : 's') + '.' };
      for (var i = 0; i < l.length; i++) {
        var P = R.POLICIES[l[i]];
        if (!P || P.slot !== k) return { err: 'That card does not fit that slot.' };
        if (!knows(cv, P.tech)) return { err: P.name + ' needs ' + TECH[P.tech].name + '.' };
        used[l[i]] = 1;
      }
      out[k] = l;
    }
    var same = cv.pol && Object.keys(R.POLICY_KINDS).every(function (k) { return (cv.pol[k] || []).join() === out[k].join(); });
    if (same) return { ok: true, same: true };
    cv.pol = out; cv.polAt = S.turn; cv.polFree = 0; fxChanged(); resChanged();
    if (cv.human) emit({ type: 'policy', civ: cid, quiet: true, text: 'New policies are in force.' });
    return { ok: true };
  }
  function nwCulture(c) {
    var v = 0, l = S.nws || [];
    for (var i = 0; i < l.length; i++) if (tile(l[i].x, l[i].y).own === c.id) v += R.NATURAL[l[i].k].cult || 0;
    return v;
  }
  function isAir(u) { return U[u.type].kind === 'air'; }
  /* buildings whose effects count: a unique building replaces (and also counts as) a standard one */
  function bList(c) {
    var out = [], rep = null;
    for (var k in c.b) { var b = B[k]; if (!b || b.space) continue; out.push(k); if (b.replaces) (rep = rep || {})[b.replaces] = 1; }
    return rep ? out.filter(function (k) { return !rep[k]; }) : out;
  }
  function bSum(c, f) { var s = 0, l = bList(c); for (var i = 0; i < l.length; i++) if (B[l[i]][f]) s += B[l[i]][f]; return s; }
  function bMax(c, f) { var s = 0, l = bList(c); for (var i = 0; i < l.length; i++) if (B[l[i]][f] > s) s = B[l[i]][f]; return s; }
  function fullMv(u) {                                        // movement is counted in thirds (roads cost 1)
    var ut = U[u.type], m = ut.m, f = fx(u.civ);
    if (ut.kind === 'ship') m += (f.shipMoves || 0) + (hasWonder(u.civ, 'lighthouse') && eraOf(civ(u.civ)) < 4 ? 1 : 0) + (hasWonder(u.civ, 'magellan') ? 2 : 0);
    if (ut.mounted) m += f.mountedMoves || 0;
    if (u.pr) m += promoMoves(u);
    if (u.chill === S.turn && m > 1) m -= 1;                  // caught in a blizzard
    return m * 3;
  }
  function coastal(c) { for (var k = 0; k < 8; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && isWater(X, Y)) return true; } return false; }
  function hasRoad(x, y) { return !!tile(x, y).road || !!cityAt(x, y); }
  function cargoOf(ship) { return S.units.filter(function (c) { return c.on === ship.id; }); }
  function shipWithRoom(cid, x, y, air) {
    var here = unitsAt(x, y);
    for (var i = 0; i < here.length; i++) {
      var s = here[i]; if (s.civ !== cid || !isShip(s)) continue;
      var cargo = cargoOf(s), nAir = cargo.filter(isAir).length;
      if (air ? (U[s.type].aircap || 0) > nAir : (U[s.type].cap || 0) > cargo.length - nAir) return s;
    }
    return null;
  }

