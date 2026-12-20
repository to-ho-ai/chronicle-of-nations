  /* ---------- experience, promotions and Great Generals ----------
     u.xp: experience; u.pr: promotions taken; u.bz: turn of the last blitz attack. cv.ggp / cv.ggn: Great General
     points and how many have been born. S.citadels: [[x, y]] tiles where a Great General built a citadel. */
  var PR = R.PROMOS;
  function unitDom(u) { var k = U[u.type].kind; return k === 'ship' ? 'sea' : k === 'air' ? 'air' : (k === 'foot' || k === 'horse' || k === 'siege' || k === 'tank') ? 'land' : null; }
  function hasPromo(u, p) { return !!(u.pr && u.pr.indexOf(p) >= 0); }
  function unitLevel(u) { var x = u.xp || 0, n = 0; while (n < R.PROMO_XP.length && x >= R.PROMO_XP[n]) n++; return n; }
  function nextXp(u) { var l = unitLevel(u); return l < R.PROMO_XP.length ? R.PROMO_XP[l] : null; }
  function promoPending(u) { return unitDom(u) && isMil(u) ? Math.max(0, unitLevel(u) - (u.pr || []).length) : 0; }
  function promoOK(u, p) {
    var P = PR[p], d = unitDom(u); if (!P || !d || hasPromo(u, p)) return false;
    if (P.vetPick) return !u.vet;
    if (P.dom !== 'all' && P.dom !== d) return false;
    if (P.kinds && P.kinds.indexOf(U[u.type].kind) < 0) return false;
    if (P.req && !P.req.some(function (r) { return hasPromo(u, r); })) return false;
    if (P.amph && U[u.type].amphibious) return false;
    return true;
  }
  function promoChoices(u) { return Object.keys(PR).filter(function (p) { return promoOK(u, p); }); }
  function promote(u, p) {
    if (!promoPending(u)) return { err: 'This unit has no promotion to take.' };
    if (!promoOK(u, p)) return { err: 'That promotion is not available to this unit.' };
    u.pr = (u.pr || []).concat([p]);
    if (PR[p].vetPick) u.vet = 1;
    if (PR[p].moves) u.mv += 3 * PR[p].moves;
    u.hp = Math.min(10, u.hp + 2);
    return { ok: true };
  }
  function ggNeed(cv) { return Math.round(R.GG.base * Math.pow(R.GG.growth, cv.ggn || 0)); }
  var ggCache = {};
  function generals() {
    if (ggCache.S !== S || ggCache.t !== S.turn || ggCache.n !== S.units.length) ggCache = { S: S, t: S.turn, n: S.units.length, list: S.units.filter(function (v) { return v.type === 'ggeneral'; }) };
    return ggCache.list;
  }
  function ggNear(u) {
    if (u.type === 'ggeneral' || unitDom(u) !== 'land') return false;
    var gs = generals();
    for (var i = 0; i < gs.length; i++) { var g = gs[i]; if (g.civ === u.civ && !g.on && dist(g.x, g.y, u.x, u.y) <= R.GG.auraR) return true; }
    return false;
  }
  function bornGeneral(cv, at) {
    var x = at.x, y = at.y;
    if (at.on || isWater(x, y)) {
      var cs = citiesOf(cv.id).slice().sort(function (a, b) { return dist(a.x, a.y, at.x, at.y) - dist(b.x, b.y, at.x, at.y); });
      if (!cs.length) return; x = cs[0].x; y = cs[0].y;
    }
    var g = addUnit(cv.id, 'ggeneral', x, y);
    cv.ggn = (cv.ggn || 0) + 1; cv.ggp = 0;
    nameGeneral(g, cv);
    emit({ type: 'great', civ: cv.id, unit: g.id, x: x, y: y, quiet: !cv.human, text: 'A Great General has risen from the ranks of the ' + cv.name + ': ' + g.nick + ' (' + R.GGT[g.trait].desc + ').' });
  }
  /* u earned n XP fighting nation `foe`. Returns true if it reached a new level. */
  function gainXp(u, n, foe) {
    if (!u || !unitDom(u) || !isMil(u)) return false;
    if (foe != null && isBarb(foe) && (u.xp || 0) >= R.XP.barbCap) return false;
    var gl = generalNear(u);
    if (gl) { n += R.XP.gg + ((ggTraitOf(gl) || {}).xp || 0); gl.wins = (gl.wins || 0) + 1; }
    var before = unitLevel(u), cv = civ(u.civ);
    u.xp = (u.xp || 0) + n;
    if (isNation(cv) && unitDom(u) === 'sea') seaXp(u, n);
    else if (isNation(cv)) {
      cv.ggp = (cv.ggp || 0) + n * (1 + (hasWonder(u.civ, 'suntzu') ? R.GG.sunTzu : 0));
      if (cv.ggp >= ggNeed(cv)) bornGeneral(cv, u);
    }
    var up = unitLevel(u) > before;
    if (up && !cv.human) AI.choosePromotions(u);
    return up;
  }
  function isRough(x, y) { var t = tile(x, y); return !T[t.t].water && (T[t.t].def > 1 || t.t === 'swamp' || t.t === 'jungle' || t.t === 'forest'); }
  function promoMod(u, foe, x, y, atk) {
    var m = 0, pr = u.pr;
    if (pr) for (var i = 0; i < pr.length; i++) {
      var P = PR[pr[i]]; if (!P) continue;
      if (atk) {
        m += P.atk || 0;
        if (P.open && !isWater(x, y) && !cityAt(x, y) && !isRough(x, y)) m += P.open;
        if (P.city && cityAt(x, y)) m += P.city;
        if (P.vsLand && foe && !isShip(foe) && !isAir(foe)) m += P.vsLand;
        if (P.rough && isRough(x, y)) m += P.rough;
      } else {
        m += P.def || 0;
        if (P.garrison && cityAt(u.x, u.y)) m += P.garrison;
        if (P.rough && isRough(u.x, u.y)) m += P.rough;
      }
      if (P.vsMounted && foe && (U[foe.type].mounted || U[foe.type].kind === 'tank')) m += P.vsMounted;
      if (P.vsAir && foe && isAir(foe)) m += P.vsAir;
    }
    if (isShip(u) && admiralNear(u)) m += GA.aura;
    var gl = generalNear(u);
    if (gl) {
      m += R.GG.aura;
      var gt = ggTraitOf(gl);
      if (gt) { if (atk) { m += gt.atk || 0; if (gt.city && cityAt(x, y)) m += gt.city; } else m += gt.def || 0; }
    }
    return m;
  }
  function promoMoves(u) { var m = 0; (u.pr || []).forEach(function (p) { m += (PR[p] && PR[p].moves) || 0; }); return m; }
  /* extra healing from promotions: Medic nearby, Damage Control at sea */
  function promoHeal(u, medics) {
    var h = 0;
    if (hasPromo(u, 'damagectl') && isWater(u.x, u.y)) h += PR.damagectl.heal;
    if (unitDom(u) === 'land') for (var i = 0; i < medics.length; i++) { var m = medics[i]; if (m.civ === u.civ && dist(m.x, m.y, u.x, u.y) <= 1) { h += 1; break; } }
    return h;
  }
  function canCitadel(u) {
    if (U[u.type].gp !== 'war' || u.on || isWater(u.x, u.y) || cityAt(u.x, u.y)) return false;
    var t = tile(u.x, u.y); if (t.citadel || t.nw) return false;
    if (tileOwner(u.x, u.y) === u.civ) return true;
    return tileOwner(u.x, u.y) < 0 && DIR8.some(function (d) { var X = u.x + d[0], Y = u.y + d[1]; return inb(X, Y) && tileOwner(X, Y) === u.civ; });
  }
  function buildCitadel(u) {
    var cs = citiesOf(u.civ).slice().sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); }), home = cs[0];
    if (!home) return false;
    var t = tile(u.x, u.y); t.citadel = 1; t.fortress = 1; t.own = home.id;
    DIR8.forEach(function (d) {
      var X = u.x + d[0], Y = u.y + d[1]; if (!inb(X, Y)) return;
      var tt = tile(X, Y), o = tt.own >= 0 ? cmap[tt.own] : null;
      if (o && o.civ !== u.civ && dist(o.x, o.y, X, Y) <= 1) return;   // never a city's own ring
      if (!o || o.civ === u.civ || !atWar(u.civ, o.civ)) { if (!o || o.civ === u.civ || dist(o.x, o.y, X, Y) > 2) tt.own = home.id; }
    });
    S.citadels = S.citadels || []; S.citadels.push([u.x, u.y]);
    resChanged();
    return true;
  }
  function citadelTick() {
    (S.citadels || []).forEach(function (q) {
      var owner = tileOwner(q[0], q[1]); if (owner < 0) return;
      S.units.forEach(function (v) {
        if (v.on || v.civ === owner || dist(v.x, v.y, q[0], q[1]) > 1 || !atWar(owner, v.civ) || isAir(v)) return;
        v.hp = Math.max(1, v.hp - R.GG.citadelDmg);
      });
    });
  }

