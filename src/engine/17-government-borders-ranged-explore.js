  /* ---------- government ---------- */
  function canGov(cv, g) { var G = R.GOVS[g]; return !!G && g !== 'anarchy' && knows(cv, G.tech); }
  function revolution(cv, g) {
    if (!canGov(cv, g) || cv.gov === g) return false;
    if (hasWonder(cv.id, 'liberty')) {
      cv.gov = g; cv.govAt = S.turn; polTrim(cv); cv.polFree = 1;
      emit({ type: 'gov', civ: cv.id, text: 'Thanks to the Statue of Liberty, the ' + cv.name + ' adopted ' + R.GOVS[g].name + ' without anarchy.', quiet: !cv.human });
      return true;
    }
    cv.gov = 'anarchy'; cv.anarchy = fx(cv.id).fastRevolution ? 1 : R.REVOLUTION_TURNS; cv.nextGov = g; cv.govAt = S.turn; polTrim(cv);
    emit({ type: 'gov', civ: cv.id, text: 'Revolution! The ' + cv.name + ' fall into anarchy on the way to ' + R.GOVS[g].name + '.' , quiet: !cv.human });
    return true;
  }
  function wakeSentries(cid) {
    var woke = [];
    S.units.forEach(function (u) {
      if (u.civ !== cid || !(u.sentry || u.guard || u.heal)) return;
      if (S.units.some(function (v) { return atWar(cid, v.civ) && isMil(v) && dist(u.x, u.y, v.x, v.y) <= 2; })) { u.sentry = 0; u.guard = 0; u.heal = 0; u.fort = 0; woke.push(u); }
    });
    return woke;
  }

  /* ---------- city sites and danger, for the map overlays ---------- */
  function citySites(cid, settler) {
    var cv = civ(cid), ex = cv.explored, cand = [], seen = {};
    var centres = settler ? [[settler.x, settler.y, 10]] : citiesOf(cid).map(function (c) { return [c.x, c.y, 8]; }).concat(S.units.filter(function (u) { return u.civ === cid && U[u.type].kind === 'settler'; }).map(function (u) { return [u.x, u.y, 10]; }));
    centres.forEach(function (q) {
      for (var dy = -q[2]; dy <= q[2]; dy++) for (var dx = -q[2]; dx <= q[2]; dx++) {
        var x = q[0] + dx, y = q[1] + dy, k = x + ',' + y;
        if (!inb(x, y) || seen[k]) continue; seen[k] = 1;
        if (ex && !ex[idx(x, y)]) continue;
        var t = tile(x, y);
        if (T[t.t].water || t.t === 'mountains' || t.t === 'glacier' || t.nw || t.camp) continue;
        if (t.own >= 0 && tileOwner(x, y) !== cid) continue;
        var near = 99; for (var i = 0; i < S.cities.length; i++) near = Math.min(near, dist(S.cities[i].x, S.cities[i].y, x, y));
        if (near < 4) continue;
        var sc = siteScore(x, y, true); if (sc <= 0) continue;
        var dd = settler ? dist(x, y, settler.x, settler.y) : 0;
        cand.push({ x: x, y: y, s: sc, v: sc - dd * 0.8 });
      }
    });
    cand.sort(function (a, b) { return b.v - a.v; });
    var out = [];
    for (var j = 0; j < cand.length && out.length < 8; j++) { var c = cand[j]; if (out.every(function (o) { return dist(o.x, o.y, c.x, c.y) >= 3; })) out.push(c); }
    var top = out.length ? out[0].s : 1;
    out.forEach(function (o) {
      var why = [], food = 0, res = 0, coast = false, river = tile(o.x, o.y).river, lux = 0;
      RAD.forEach(function (d) { var X = o.x + d[0], Y = o.y + d[1]; if (!inb(X, Y)) return; var tt = tile(X, Y); if (tt.own >= 0) return; var yy = tileYield(X, Y); if (yy.f >= 3) food++; if (tt.sp) { res++; if (R.SPECIALS[tt.sp] && R.SPECIALS[tt.sp].kind === 'luxury') lux++; } });
      DIR8.forEach(function (d) { var X = o.x + d[0], Y = o.y + d[1]; if (inb(X, Y) && isWater(X, Y)) coast = true; });
      if (river) why.push('on a river (fresh water, defence)');
      if (coast) why.push('coastal (harbour, ships)');
      if (tile(o.x, o.y).t === 'hills') why.push('on hills (+50% defence)');
      if (food >= 4) why.push(food + ' rich food tiles'); else if (food <= 1) why.push('little food');
      if (res) why.push(res + ' resource' + (res > 1 ? 's' : '') + (lux ? ' (' + lux + ' luxury)' : ''));
      if (settler) why.push(dist(o.x, o.y, settler.x, settler.y) + ' tiles away');
      o.rank = Math.max(1, Math.round(o.s / top * 10)); o.why = why;
    });
    return out;
  }
  function unitsAtRisk(cid, vis) {
    var risk = {}, threats = [];
    S.units.forEach(function (v) {
      if (!atWar(cid, v.civ) || !isMil(v) || v.on || isAir(v) || (vis && !vis[idx(v.x, v.y)])) return;
      var reach = Math.ceil(fullMv(v) / 3) + 1, hit = false;
      S.units.forEach(function (u) {
        if (u.civ !== cid || u.on || dist(u.x, u.y, v.x, v.y) > reach) return;
        if (isShip(v) !== isShip(u) && !(isShip(v) && !isWater(u.x, u.y))) return;
        if (!isShip(v) && isWater(u.x, u.y)) return;
        var k = idx(u.x, u.y), p = U[v.type].a ? odds(v, u.x, u.y) : 0;
        if (p > 0.15) { hit = true; if (!risk[k] || risk[k].p < p) risk[k] = { x: u.x, y: u.y, p: p }; }
      });
      if (hit) threats.push({ x: v.x, y: v.y, reach: reach });
    });
    return { units: Object.keys(risk).map(function (k) { return risk[k]; }), threats: threats };
  }

  /* ---------- open borders ---------- */
  var OB_FREE = { diplomat: 1, caravan: 1, missionary: 1, great: 1, archaeologist: 1, explorer: 1 };
  function obKey(a, b) { return a < b ? a + ',' + b : b + ',' + a; }
  function hasOB(a, b) { var t = (S.ob || {})[obKey(a, b)]; return t != null && t >= S.turn; }
  function obLeft(a, b) { var t = (S.ob || {})[obKey(a, b)]; return t != null && t >= S.turn ? t - S.turn : 0; }
  /* may civ a's units walk into civ b's land? */
  function bordersOpen(a, b) {
    if (a === b || b < 0 || !opt('borders')) return true;
    var A = S.civs[a], B = S.civs[b]; if (!A || !B) return true;
    if (A.barb || B.barb || A.cs || B.cs || !isNation(A) || !isNation(B)) return true;
    if (atWar(a, b) || allied(a, b)) return true;
    if (A.master === b || B.master === a || (A.master != null && A.master === B.master)) return true;
    return hasOB(a, b);
  }
  /* the civ whose closed land this tile is, for this unit, or -1 */
  function closedTo(u, x, y) {
    if (!opt('borders') || isAir(u) || isShip(u) || OB_FREE[U[u.type].kind] || isWater(x, y)) return -1;
    var o = tileOwner(x, y);
    return o < 0 || bordersOpen(u.civ, o) ? -1 : o;
  }
  function signOB(a, b, turns) {
    S.ob = S.ob || {}; S.ob[obKey(a, b)] = S.turn + (turns || R.OB.turns);
    emit({ type: 'diplo', civ: a, other: b, text: civ(a).name + ' and ' + civ(b).name + ' agree to open their borders for ' + (turns || R.OB.turns) + ' turns.', quiet: !civ(a).human && !civ(b).human });
  }
  function endOB(a, b) { if (S.ob) delete S.ob[obKey(a, b)]; }
  /* units standing in land that is closed to them are walked home */
  function expel(u) {
    var seen = {}, q = [[u.x, u.y]], k = 0; seen[u.x + ',' + u.y] = 1;
    while (k < q.length && k < 900) {
      var p = q[k++];
      for (var d = 0; d < 8; d++) {
        var X = p[0] + DIR8[d][0], Y = p[1] + DIR8[d][1], key = X + ',' + Y;
        if (!inb(X, Y) || seen[key] || isWater(X, Y)) continue;
        seen[key] = 1;
        var c = cityAt(X, Y);
        if (closedTo(u, X, Y) < 0 && !(c && c.civ !== u.civ) && !unitsAt(X, Y).some(function (v) { return v.civ !== u.civ; }) && !isPole(X, Y)) { var cq = canon(X, Y); u.x = cq[0]; u.y = cq[1]; UV++; u.path = null; u.fort = 0; return true; }
        q.push([X, Y]);
      }
    }
    var cap = citiesOf(u.civ).filter(function (c) { return c.b.palace; })[0] || citiesOf(u.civ)[0];
    if (cap) { u.x = cap.x; u.y = cap.y; UV++; u.path = null; u.fort = 0; return true; }
    removeUnit(u); return false;
  }
  function obTick() {
    if (!S.ob) S.ob = {};
    Object.keys(S.ob).forEach(function (k) {
      if (S.ob[k] >= S.turn) return;
      var ab = k.split(',').map(Number); delete S.ob[k];
      ab.forEach(function (x, i) { if (civ(x).human) emit({ type: 'info', civ: x, text: 'Open borders with the ' + civ(ab[1 - i]).name + ' have ended. Your units in their land will be sent home.' }); });
    });
    if (!opt('borders')) return;
    var sent = {};
    S.units.slice().forEach(function (u) {
      if (u.on || !unitById(u.id)) return;
      var o = closedTo(u, u.x, u.y); if (o < 0) return;
      if (expel(u) && civ(u.civ).human) sent[o] = (sent[o] || 0) + 1;
    });
    Object.keys(sent).forEach(function (o) { var h = S.civs.filter(function (c) { return c.human; })[0]; if (h) emit({ type: 'info', civ: h.id, text: sent[o] + ' of your units left the land of the ' + civ(+o).name + ', whose borders are closed to you.' }); });
  }

  /* ---------- unit classes and ranged attacks ---------- */
  function unitClass(type) {
    var ut = U[type]; if (!ut) return 'civilian';
    if (!ut.a) return 'civilian';
    if (ut.kind === 'air') return 'air';
    if (ut.kind === 'ship') return R.RANGED.units[type] ? 'naval ranged' : 'naval';
    if (ut.kind === 'siege') return 'siege';
    if (R.RANGED.units[type]) return 'ranged';
    if (ut.kind === 'tank') return 'armour';
    if (ut.kind === 'horse') return 'mounted';
    return 'melee';
  }
  function rangeOf(u) { var r = R.RANGED.units[u.type] || 0; if (r === 1 && U[u.type].kind === 'siege' && fx(u.civ).siegeRange) r = 2; return r; }   // Ballistics
  function canRanged(u, x, y) {
    var r = rangeOf(u); if (!r || u.mv <= 0 || !inb(x, y)) return false;
    var d = dist(u.x, u.y, x, y); if (d < 1 || d > r) return false;
    if (u.on && isWater(u.x, u.y)) return false;
    var df = defenderOf(x, y, u); if (!df || !atWar(u.civ, df.civ)) return false;
    if (isShip(u) && !isShip(df) && !isWater(x, y) && !DIR8.some(function (q) { return inb(x + q[0], y + q[1]) && isWater(x + q[0], y + q[1]); })) return false;
    if (!isShip(u) && isShip(df) && d > 1) return false;
    return true;
  }
  function rangedOdds(u, x, y) {
    var d = defenderOf(x, y, u); if (!d) return null;
    var A = atkStrength(u, d, x, y) * R.RANGED.mul, D = defStrength(d, u), p = A / (A + D), n = R.RANGED.rounds;
    var kill = 0, binom = function (k) { var c = 1; for (var i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c * Math.pow(p, k) * Math.pow(1 - p, n - k); };
    for (var k = d.hp; k <= n; k++) kill += binom(k);
    return { A: A, D: D, p: p, dmg: Math.min(d.hp, p * n), kill: kill, d: d };
  }
  function rangedAttack(u, x, y) {
    if (!canRanged(u, x, y)) return { err: 'Nothing in range to shoot at.' };
    var o = rangedOdds(u, x, y), d = o.d, dh0 = d.hp, hits = 0;
    if (U[d.type].mother && S.aliens) S.aliens.hit = u.civ;
    if (U[d.type].still && S.twist) S.twist.hit = u.civ;
    for (var i = 0; i < R.RANGED.rounds && d.hp - hits > 0; i++) if (Math.random() < o.p) hits++;
    d.hp -= hits;
    u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.job = null; u.sentry = 0;
    var res = { combat: true, ranged: true, x: x, y: y, from: [u.x, u.y], aType: u.type, dType: d.type, aCiv: u.civ, dCiv: d.civ, aId: u.id, dId: d.id, aLoss: 0, dLoss: hits };
    var an = civ(u.civ).name, dn = civ(d.civ).name;
    if (d.hp <= 0) {
      removeUnit(d); res.win = true; res.killed = true;
      if (isBarb(d.civ) && !isBarb(u.civ)) { civ(u.civ).gold += 10; res.ransom = 10; }
      if (gainXp(u, R.XP.win, d.civ)) res.promoted = true;
      csKill(u.civ, d.civ, x, y);
    } else { res.win = true; if (gainXp(u, 1, d.civ)) res.promoted = true; }
    res.hpLeft = Math.max(0, d.hp);
    emit({ type: 'combat', civ: u.civ, other: d.civ, win: true, ranged: true, x: x, y: y, fx: u.x, fy: u.y, aLoss: 0, dLoss: hits, aId: u.id,
      text: an + ' ' + U[u.type].name + (res.killed ? ' destroyed ' : ' bombarded ') + dn + ' ' + U[d.type].name + (res.killed ? ' from afar.' : ' (' + hits + ' damage).') });
    checkElim(d.civ);
    return res;
  }
  /* the numbers behind a fight, for the tooltip */
  function combatPreview(u, x, y) {
    var d = defenderOf(x, y, u); if (!d) return null;
    var out = { att: U[u.type].name, def: U[d.type].name, defCiv: d.civ, aHp: u.hp, dHp: d.hp, mods: [] };
    if (rangeOf(u) && canRanged(u, x, y)) {
      var ro = rangedOdds(u, x, y);
      out.ranged = true; out.A = ro.A; out.D = ro.D; out.dmg = ro.dmg; out.kill = ro.kill; out.taken = 0;
    } else {
      out.A = atkStrength(u, d, x, y); out.D = defStrength(d, u);
      var p = out.A / (out.A + out.D);
      out.win = winProb(out.A, out.D, u.hp, d.hp);
      out.dmg = Math.min(d.hp, p / Math.max(0.01, 1 - p) * u.hp); out.taken = Math.min(u.hp, (1 - p) / Math.max(0.01, p) * d.hp);
    }
    var t = tile(d.x, d.y), c = cityAt(d.x, d.y), m = out.mods;
    if (u.vet) m.push(['Veteran attacker', '+50%', 1]);
    if (u.pr && u.pr.length) m.push(['Attacker promotions', u.pr.length + '', 1]);
    if (!isShip(d) && T[t.t].def !== 1) m.push([T[t.t].name + ' terrain', (T[t.t].def > 1 ? '+' : '') + Math.round((T[t.t].def - 1) * 100) + '%', -1]);
    if (!isShip(d) && t.river) m.push(['River', '+25%', -1]);
    if (c) { var wm = wallMul(c); if (wm > 1 && !U[u.type].ignoreWalls) m.push(['City walls', '+' + Math.round((wm - 1) * 100) + '%', -1]); }
    else if (t.fortress && !isShip(d)) m.push(['Fortress', '+100%', -1]);
    if (d.fort || c) m.push([c ? 'Defending a city' : 'Fortified', '+50%', -1]);
    if (d.vet) m.push(['Veteran defender', '+50%', -1]);
    if (U[d.type].anti && U[u.type].mounted) m.push(['Anti-mounted defender', '+100%', -1]);
    if (u.hp < 10) m.push(['Attacker wounded', u.hp + '/10', -1]);
    if (d.hp < 10) m.push(['Defender wounded', d.hp + '/10', 1]);
    if (out.ranged) m.push(['Ranged: no retaliation', '', 1]);
    return out;
  }

  /* ---------- auto-explore ---------- */
  function exploreTarget(u) {
    var cv = civ(u.civ), ex = cv.explored; if (!ex) return null;
    var ap = cv.autoPrefs || {}, homes = ap.exploreNear ? citiesOf(u.civ) : null, danger = ap.exploreSafe ? S.units.filter(function (v) { return v.civ !== u.civ && isMil(v) && (atWar(u.civ, v.civ) || civ(v.civ).barb); }) : null;
    var sea = isShip(u), W = S.w, start = idx(u.x, u.y), seen = new Uint8Array(S.w * S.h), q = [start], k = 0, best = null, bv = -1e9;
    seen[start] = 1;
    while (k < q.length && k < 2500) {
      var cur = q[k++], cx = xOf(cur), cy = yOf(cur), dd = dist(cx, cy, u.x, u.y);
      if (cur !== start) {
        var unk = 0;
        for (var ry = -1; ry <= 1; ry++) for (var rx = -1; rx <= 1; rx++) { var X = cx + rx, Y = cy + ry; if (inb(X, Y) && !ex[idx(X, Y)]) unk++; }
        var t = S.tiles[cur], v = unk * 2 - dd * 1.2 + (t.hut && !sea && ap.exploreHuts !== false ? 12 : 0) + (!sea && (t.t === 'hills' || t.t === 'mountains') && unk ? 2 : 0);
        if (homes && homes.length && !homes.some(function (c) { return dist(c.x, c.y, cx, cy) <= ap.exploreNear; })) v -= 1e6;
        if (danger && (t.camp || danger.some(function (e) { return dist(e.x, e.y, cx, cy) <= 2; }))) v -= 30;
        if ((unk || (t.hut && !sea)) && v > bv && v > -1e5) { bv = v; best = [cx, cy]; }
      }
      for (var d = 0; d < 8; d++) {
        var nx = cx + DIR8[d][0], ny = cy + DIR8[d][1]; if (!inb(nx, ny)) continue;
        var n = idx(nx, ny); if (seen[n]) continue; seen[n] = 1; nx = xOf(n); ny = yOf(n); if (isPole(nx, ny)) continue;
        if (!ex[n]) continue;                               // only walk through what we have seen
        var wn = isWater(nx, ny);
        if (sea ? !wn || (U[u.type].coast && S.tiles[n].deep) : wn) continue;
        if (unitsAt(nx, ny).some(function (v) { return v.civ !== u.civ; }) || (cityAt(nx, ny) && cityAt(nx, ny).civ !== u.civ) || S.tiles[n].camp) continue;
        if (closedTo(u, nx, ny) >= 0) continue;
        q.push(n);
      }
    }
    return best;
  }
  function exploreStep(u) {
    for (var tries = 0; tries < 4 && u.mv > 0 && unitById(u.id); tries++) {
      var tg = exploreTarget(u);
      if (!tg) { u.explore = 0; if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, text: U[u.type].name + ' has nothing left to explore nearby.', x: u.x, y: u.y }); return false; }
      u.path = findPath(u, tg[0], tg[1], 3000);
      if (!u.path || !u.path.length) { u.path = null; u.explore = 0; return false; }
      var mv0 = u.mv, r = followPath(u);
      visibility(u.civ);
      if (!unitById(u.id) || (r && (r.err || r.hut))) break;
      if (u.mv === mv0) break;
    }
    if (u.path) u.path = null;
    return true;
  }

  /* ---------- start distance ---------- */
  function spreadStarts(starts, top, cands, mode, minGap) {
    var n = starts.length;
    if (minGap) top = cands;     // a set distance between nations: any decent site will do
    if (!mode || mode === 'normal' || n < 2) return starts;
    function rivals(h, pool, ok) {
      for (var gap = Math.max(14, minGap || 0); gap >= 3; gap--) {
        var out = [h];
        for (var k = 0; k < pool.length && out.length < n; k++) { var c = pool[k]; if (c === h || !ok(c)) continue; if (out.every(function (s) { return dist(s.x, s.y, c.x, c.y) >= gap; })) out.push(c); }
        if (out.length === n) return out;
      }
      return null;
    }
    if (mode === 'close') {
      var h = starts[0], bd = 1e9;
      starts.forEach(function (s) { var tot = 0; starts.forEach(function (q) { tot += dist(s.x, s.y, q.x, q.y); }); if (tot < bd) { bd = tot; h = s; } });
      var hc = tile(h.x, h.y).c, near = cands.filter(function (c) { return tile(c.x, c.y).c === hc; }).sort(function (a, b) { return dist(a.x, a.y, h.x, h.y) - dist(b.x, b.y, h.x, h.y); });
      for (var gap = minGap || 7; gap >= Math.min(5, minGap || 5); gap--) {
        var out = [h];
        for (var k = 0; k < near.length && out.length < n; k++) { var c = near[k]; if (out.every(function (s) { return dist(s.x, s.y, c.x, c.y) >= gap; })) out.push(c); }
        if (out.length === n) return out;
      }
      return starts;
    }
    var pool = (mode === 'isolated' ? cands : top), sample = [], step = Math.max(1, Math.floor(pool.length / 24));
    for (var i = 0; i < pool.length; i += step) sample.push(pool[i]);
    var best = null, bestGap = -1, iso = false;
    sample.forEach(function (h) {
      var hc = tile(h.x, h.y).c;
      if (mode === 'isolated') {
        var r0 = rivals(h, top, function (c) { return tile(c.x, c.y).c !== hc; });
        if (r0) { var g0 = 1000 + Math.min.apply(null, r0.slice(1).map(function (c) { return dist(c.x, c.y, h.x, h.y); })); if (g0 > bestGap) { bestGap = g0; best = r0; iso = true; } return; }
        if (iso) return;
      }
      for (var fg = Math.floor(Math.max(S.w, S.h) * 0.6); fg >= 6 && fg > bestGap; fg -= 3) {
        var r = rivals(h, top, function (c) { return dist(c.x, c.y, h.x, h.y) >= fg; });
        if (r) { bestGap = fg; best = r; break; }
      }
    });
    return best || starts;
  }

