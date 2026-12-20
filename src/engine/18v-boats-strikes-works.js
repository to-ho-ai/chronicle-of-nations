  /* ---------- fishing boats ----------
     A Work Boat on a sea resource inside its nation's borders builds fishing boats there (t.boats) and is used up.
     The tile then yields more (R.BOATS). */
  function boatYield(t) { return t && t.boats && t.sp && R.BOATS[t.sp] || null; }
  function canBuildBoats(u) {
    if (!u || !U[u.type].boat) return 'Only a Work Boat can build fishing boats.';
    var t = tile(u.x, u.y);
    if (!t.sp || !R.BOATS[t.sp]) return 'There is no sea resource here that fishing boats would help.';
    if (spSeen(t, u.civ) !== t.sp) return 'There is no sea resource here that fishing boats would help.';
    if (tileOwner(u.x, u.y) !== u.civ) return 'The water must be inside your borders.';
    if (t.boats) return 'There are fishing boats here already.';
    return null;
  }
  /* the reason a Work Boat could not build boats at (x, y), or null if it could */
  function canBuildBoatsAt(u, x, y) { var ox = u.x, oy = u.y; u.x = x; u.y = y; var r = canBuildBoats(u); u.x = ox; u.y = oy; return r; }
  function buildBoats(u) {
    var why = canBuildBoats(u); if (why) return { err: why };
    var t = tile(u.x, u.y); t.boats = 1;
    var b = R.BOATS[t.sp], cv = civ(u.civ), x = u.x, y = u.y;
    removeUnit(u); resChanged();
    emit({ type: 'boats', civ: cv.id, x: x, y: y, quiet: !cv.human, text: (cv.human ? 'Your' : 'The ' + cv.name + '\u2019s') + ' fishing boats are out on the ' + R.SPECIALS[t.sp].name.toLowerCase() + ' grounds' + boatGain(b) + '.' });
    return { ok: true };
  }
  function boatGain(b) { var p = []; if (b.f) p.push('+' + b.f + ' food'); if (b.p) p.push('+' + b.p + ' shield' + (b.p > 1 ? 's' : '')); if (b.t) p.push('+' + b.t + ' trade'); return p.length ? ' (' + p.join(', ') + ')' : ''; }

  /* ---------- cities that fire back ----------
     Once a turn every city with walls (or better) fires at the weakest enemy within range (R.CITY_STRIKE). */
  var CSK = R.CITY_STRIKE;
  function cityStrikeOf(c) {
    var best = null;
    ['defencegrid', 'starfort', 'castle', 'walls'].some(function (k) { if (CSK[k] && (hasB(c, k) || (k === 'walls' && hasWalls(c)))) { best = { k: k, a: CSK[k].a, r: CSK[k].r }; return true; } return false; });
    if (!best) return null;
    best.a *= 1 + c.size * CSK.perSize;
    return best;
  }
  /* the enemy unit a city would fire at, and its odds */
  function cityTarget(c) {
    var st = cityStrikeOf(c); if (!st) return null;
    var best = null, bv = 1e9;
    for (var dy = -st.r; dy <= st.r; dy++) for (var dx = -st.r; dx <= st.r; dx++) {
      if (!dx && !dy) continue;
      var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y) || cityAt(X, Y)) continue;
      var here = unitsAt(X, Y); if (!here.length) continue;
      var foe = here[0].civ; if (foe === c.civ || !(atWar(c.civ, foe) || isBarb(foe))) continue;
      var d = null, ds = -1; here.forEach(function (o) { if (aloft(o)) return; var v0 = defStrength(o, null); if (v0 > ds) { ds = v0; d = o; } }); if (!d) continue;   // the stack's best defender takes the shot
      var v = d.hp + dist(c.x, c.y, X, Y) * 0.5;                    // the weakest and nearest first
      if (v < bv) { bv = v; best = { d: d, x: X, y: Y }; }
    }
    if (!best) return null;
    var D = defStrength(best.d, null), p = st.a / (st.a + D);
    return { d: best.d, x: best.x, y: best.y, p: p, st: st };
  }
  function cityStrike(c, force) {
    if (c.struck === S.turn && !force) return null;
    var tg = cityTarget(c); if (!tg) return null;
    c.struck = S.turn;
    var d = tg.d, hits = 0;
    for (var i = 0; i < CSK.rounds && d.hp - hits > 0; i++) if (Math.random() < tg.p) hits++;
    d.hp -= hits;
    var killed = d.hp <= 0, dn = civ(d.civ), dName = U[d.type].name, bName = B[tg.st.k] ? B[tg.st.k].name : 'walls';
    if (killed) { removeUnit(d); csKill(c.civ, d.civ, tg.x, tg.y); }
    emit({ type: 'combat', civ: c.civ, other: d.civ, win: true, ranged: true, cityStrike: 1, x: tg.x, y: tg.y, fx: c.x, fy: c.y, aLoss: 0, dLoss: hits, quiet: !civ(c.civ).human && !dn.human,
      text: 'The ' + bName.replace(/^City /, '').toLowerCase() + ' of ' + c.name + (killed ? ' destroyed ' : hits ? ' fired on ' : ' fired at ') + (dn.barb ? 'a barbarian ' : 'the ' + dn.name + ' ') + dName + (killed ? '.' : hits ? ' (' + hits + ' damage).' : ', and missed.') });
    if (killed) checkElim(d.civ);
    return { hits: hits, killed: killed, target: d };
  }
  function cityStrikeTick() {
    S.cities.slice().forEach(function (c) { if (cmap[c.id]) cityStrike(c); });
  }

  /* ---------- great works with real names ---------- */
  function realWorkTitle(person) {
    var L = person && R.GREAT_WORKS && R.GREAT_WORKS[person]; if (!L) return null;
    S.wkUsed = S.wkUsed || {};
    for (var i = 0; i < L.length; i++) if (S.wkUsed[L[i]] == null) { S.wkUsed[L[i]] = 1; return L[i]; }
    return null;
  }
  /* who made a work, for display: "Homer, of the Greeks", "the Greeks", "excavated by the Greeks" */
  function workBy(w) {
    var nat = w.civ != null && civ(w.civ) ? civ(w.civ).name : (w.by || '').replace(/^Excavated by the /, '');
    if (w.k === 'artifact') return 'excavated by the ' + nat;
    return w.person ? w.person + ', of the ' + nat : 'the ' + nat;
  }
  /* the nearest named place to (x, y), for naming finds */
  function placeNear(x, y) {
    var best = null, bd = 1e9;
    (S.regions || []).forEach(function (rg) { if (rg.k === 'sea' || rg.k === 'ocean' || rg.k === 'lake') return; var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    return best && bd <= 12 ? best.n : null;
  }
