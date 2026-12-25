  /* ---------- diplomats and spies ---------- */
  function diploOptions(u, c) {
    var cv = civ(u.civ), o = [];
    if (!(cv.emb || {})[c.civ]) o.push('embassy');
    if (techsOnlyA(c.civ, u.civ).length && !(c.stolen || {})[u.civ]) o.push('steal');
    o.push('sabotage');
    if (!c.b.palace) o.push('incite');
    if (opt('spy') && !agentsOf(u.civ).some(function (a) { return a.city === c.id; })) o.push('station');
    return o;
  }
  function inciteCost(c, cid) {
    var ov = civ(c.civ), cap = citiesOf(c.civ).filter(function (k) { return k.b.palace; })[0];
    var d = cap ? dist(cap.x, cap.y, c.x, c.y) : 16;
    var v = (250 + ov.gold / 2) * c.size * 4 / (4 + Math.min(20, d));
    if (c.riot) v /= 2;
    if (ov.gov === 'democracy') v *= 1.5;
    v += S.units.filter(function (x) { return x.x === c.x && x.y === c.y && x.civ === c.civ; }).length * 30;
    return Math.round(v);
  }
  function incident(victim, by, n) { if (atWar(victim, by)) return; if (isCS(victim)) { addInf(civ(victim), by, -n); return; } adjAtt(victim, by, -n); grieve(victim, by, Math.round(n / 2), 'spied on them'); if (!civ(victim).human && att(victim, by) < -50 && Math.random() < 0.15 + (civ(victim).aggr || 0.5) * 0.5) declareWar(victim, by); }
  function diploAction(u, c, act) {
    var cv = civ(u.civ), ov = civ(c.civ), spy = !!U[u.type].spy, opts = diploOptions(u, c);
    if (opts.indexOf(act) < 0) return { err: 'That cannot be done here.' };
    if (act === 'station') return stationAgent(u, c);
    cv.met[c.civ] = 1; ov.met[u.civ] = 1;
    if (act === 'embassy') {
      cv.emb = cv.emb || {}; cv.emb[c.civ] = 1; adjAtt(c.civ, u.civ, 5);
      emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'The ' + cv.name + ' opened an embassy in ' + c.name + '.', x: c.x, y: c.y });
      if (!spy) removeUnit(u); else u.mv = 0;
      return { ok: true, text: 'Embassy established with the ' + ov.name + '. You can now see their state on the Nations screen.' };
    }
    if (act === 'incite') { var ic = inciteCost(c, u.civ); if (cv.gold < ic) return { err: 'Inciting a revolt in ' + c.name + ' costs ' + ic + ' gold.' }; }
    // defending diplomats and spies
    var guards = S.units.filter(function (g) { return g.civ === c.civ && g.x === c.x && g.y === c.y && U[g.type].kind === 'diplomat'; });
    for (var i = 0; i < guards.length; i++) {
      var pw = 0.5 + (spy ? 0.15 : 0) - (U[guards[i].type].spy ? 0.15 : 0) + (u.vet ? 0.1 : 0);
      if (Math.random() < pw) removeUnit(guards[i]);
      else { removeUnit(u); emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'A ' + U[u.type].name + ' of the ' + cv.name + ' was caught by agents in ' + c.name + '.', x: c.x, y: c.y }); incident(c.civ, u.civ, 10); return { ok: false, text: 'Your ' + U[u.type].name + ' was caught by enemy agents.' }; }
    }
    var chance = { steal: 0.85, sabotage: 0.7, incite: 0.9 }[act] + (spy ? 0.1 : 0) + (u.vet ? 0.05 : 0);
    if (Math.random() > chance) {
      removeUnit(u); incident(c.civ, u.civ, 15);
      emit({ type: 'diplo', civ: u.civ, other: c.civ, text: 'A ' + U[u.type].name + ' of the ' + cv.name + ' was captured in ' + c.name + '.', x: c.x, y: c.y });
      return { ok: false, text: 'Your ' + U[u.type].name + ' was captured.' };
    }
    var text;
    if (act === 'steal') {
      var l = techsOnlyA(c.civ, u.civ), t = l[Math.floor(Math.random() * l.length)];
      giveTech(c.civ, u.civ, t); c.stolen = c.stolen || {}; c.stolen[u.civ] = 1; incident(c.civ, u.civ, 25);
      text = 'Stole the secret of ' + TECH[t].name + ' from ' + c.name + '.';
    } else if (act === 'sabotage') {
      var bl = Object.keys(c.b).filter(function (k) { return B[k] && !B[k].wonder && k !== 'palace'; });
      if (bl.length && Math.random() < 0.6) { var k = bl[Math.floor(Math.random() * bl.length)]; delete c.b[k]; text = 'Sabotaged the ' + B[k].name + ' in ' + c.name + '.'; }
      else { c.shields = 0; text = 'Sabotaged production in ' + c.name + '.'; }
      incident(c.civ, u.civ, 35);
    } else {
      var cost = inciteCost(c, u.civ), old = c.civ;
      cv.gold -= cost; flipCity(c, u.civ); incident(old, u.civ, 50);
      text = c.name + ' rose in revolt and joined the ' + cv.name + ' (' + cost + ' gold).';
    }
    emit({ type: 'diplo', civ: u.civ, other: act === 'incite' ? undefined : c.civ, text: 'The ' + cv.name + ' ' + text.charAt(0).toLowerCase() + text.slice(1), x: c.x, y: c.y });
    if (spy && Math.random() < 0.66) {
      var home = citiesOf(u.civ).sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); })[0];
      if (home) { u.x = home.x; u.y = home.y; UV++; u.mv = 0; u.on = 0; u.vet = 1; text += ' Your spy escaped home to ' + home.name + '.'; }
      else removeUnit(u);
    } else removeUnit(u);
    return { ok: true, text: text };
  }
  function flipCity(c, newCiv) {
    fxChanged();
    for (var nb in c.b) if (B[nb] && B[nb].national) delete c.b[nb];     // national wonders are lost with the city
    var old = c.civ;
    c.loy = R.LOYALTY.captured; c.lw = 0;
    S.units.forEach(function (x) { if (x.x === c.x && x.y === c.y && x.civ === old) { x.civ = newCiv; x.home = c.id; x.path = null; } });
    c.civ = newCiv; delete c.b.palace; c.riot = 0; c.queue = []; c.rally = null; c.build = AI.chooseBuild(c);
    reindex(); assign(c); ensurePalace(old); checkElim(old);
  }

  /* ---------- space race ---------- */
  function spaceReady(cv) { var sp = cv.ship || {}; return (sp.s || 0) >= R.SPACE.minS && (sp.c || 0) >= R.SPACE.minC && (sp.m || 0) >= R.SPACE.minM; }
  function spaceTravel(cv) { var sp = cv.ship || {}; return Math.max(6, Math.round(R.SPACE.baseTravel * 2 / (1 + (sp.c || 0) / 2))); }
  function launch(cv) {
    if (!spaceReady(cv)) return { err: 'The spaceship needs at least ' + R.SPACE.minS + ' structurals, ' + R.SPACE.minC + ' components and ' + R.SPACE.minM + ' module.' };
    if (cv.ship.launched) return { err: 'Already launched.' };
    if (!citiesOf(cv.id).some(function (c) { return c.b.palace; })) return { err: 'You need a capital to launch from.' };
    cv.ship.launched = S.turn; cv.ship.arrive = S.turn + spaceTravel(cv);
    emit({ type: 'space', civ: cv.id, text: 'The ' + cv.name + ' launched a spaceship to Alpha Centauri! It will arrive in ' + yearOf(cv.ship.arrive) + ' unless their capital falls.' });
    return { ok: true };
  }

  /* take the next buildable item from the city's queue */
  function nextInQueue(c, required) {
    c.queue = c.queue || [];
    while (c.queue.length) { var id = c.queue.shift(); if (canBuild(c, id)) { c.build = id; return true; } }
    return false;
  }

  /* ---------- units ---------- */
  function addUnit(cid, type, x, y) {
    if (TP.band) { var cq = canon(x, y); x = cq[0]; y = cq[1]; }
    var u = { id: S.nid++, civ: cid, type: type, x: x, y: y, hp: 10, mv: U[type].m * 3, fort: 0, vet: 0, path: null, moved: 0, on: 0, job: null };
    if (U[type].fuel) u.fl = U[type].fuel;
    var live0 = uixLive(); S.units.push(u); UV++; if (live0) { uixPut(u); UIX.id.set(u.id, u); UIX.n = S.units.length; UIX.v = UV; } u.mv = fullMv(u); return u;
  }
  function removeUnit(u) {
    if (U[u.type] && U[u.type].gp && !u.noMem && S.units.indexOf(u) >= 0) memorialFor(u);
    var live1 = uixLive(), i = S.units.indexOf(u); if (i >= 0) { S.units.splice(i, 1); if (live1) { uixDrop(u); UIX.id.delete(u.id); UIX.n = S.units.length; } } UV++; if (live1 && i >= 0) UIX.v = UV;
    if (isShip(u)) S.units = S.units.filter(function (c) { return c.on !== u.id; });   // cargo (and aircraft) go down with the ship
    if (i >= 0 && U[u.type] && U[u.type].mother && S.aliens && !S.aliens.gone) alienFell(S.aliens.hit);
    if (i >= 0 && U[u.type] && U[u.type].still && S.twist && S.twist.core === u.id) machineFell(S.twist.hit);
  }
  function unitById(id) { return unitIndex().id.get(id) || null; }
  /* cost in thirds of a move; roads (and cities) on both ends cost 1, railroads cost nothing */
  function hasRail(x, y) { var t = tile(x, y); if (t.rail) return true; var c = cityAt(x, y); return !!(c && civ(c.civ).techs.railroad); }
  function moveCost(ax, ay, x, y, u) {
    if (x === undefined) return T[tile(ax, ay).t].move * 3;
    if (hasRail(ax, ay) && hasRail(x, y)) return 0;
    if (hasRoad(ax, ay) && hasRoad(x, y)) return 1;
    if (riverBlocks(ax, ay, x, y, u)) return 99;          // a river with no ford or bridge takes all of a unit's moves
    var tt = tile(x, y).t, m = T[tt].move * 3;
    if (u) {
      var ut = U[u.type];
      if (ut.kind === 'explorer') return 1;
      if (ut.allTerrain) return 3;
      if ((tt === 'hills' || tt === 'mountains') && fx(u.civ).hillsMove) return 3;
    }
    return m;
  }
  function aloft(v) { return isAir(v) && !v.on && U[v.type].fuel > 0 && !cityAt(v.x, v.y); }

  function atkStrength(u, foe, x, y) {
    var ut = U[u.type], a = ut.a * (u.vet ? 1.5 : 1) * attDiff(u.civ) * corpsMul(u), f = fx(u.civ), m = 1;
    if (x == null) { x = foe ? foe.x : u.x; y = foe ? foe.y : u.y; }
    m += promoMod(u, foe, x, y, true);
    if (foe) m += emBonus(u.civ, foe.civ);
    if (ut.kind !== 'ship' && ut.kind !== 'air') m += f.attackMul || 0;
    if (civ(u.civ).fury > S.turn) m += 0.5;                     // the fury of Ares
    if (ut.mounted) m += f.mountedAtk || 0;
    if (ut.gun) m += f.gunAtk || 0;
    if (ut.bow) m += f.bowAtk || 0;
    if (f.goldenFoe && foe && civ(foe.civ) && civ(foe.civ).golden > 0) m += f.goldenFoe;
    return a * m;
  }
  function defStrength(v, att) {
    var ut = U[v.type], d = ut.d * (v.vet ? 1.5 : 1) * corpsMul(v), t = tile(v.x, v.y), c = cityAt(v.x, v.y);
    var ak = att ? U[att.type].kind : 'foot', f = fx(v.civ);
    if (aloft(v)) return d;
    if (!isShip(v)) {
      d *= T[t.t].def;
      if (t.river) d *= 1.25;
      if (f.wildDef && (t.t === 'jungle' || t.t === 'swamp' || t.t === 'forest')) d *= 1 + f.wildDef;
      if (c) {
        if (ak === 'ship') d *= Math.max(1, bMax(c, 'defSea'));
        else if (ak === 'air') d *= Math.max(1, bMax(c, 'defAir'));
        else if (!(att && U[att.type].ignoreWalls && !bMax(c, 'siegeProof'))) d *= wallMul(c);
        d *= 1 + (f.cityDef || 0) + (c.path === 'fortress' && c.civ === v.civ ? CPATH.kinds.fortress.def : 0);
      } else if (t.fortress) d *= 2;
    }
    if (v.fort || c) d *= 1.5;
    if (tileOwner(v.x, v.y) === v.civ) d *= 1 + (f.homeDef || 0);
    if (S.nws && S.nws.length && !isShip(v)) d *= 1 + nwDef(v);
    if (ut.anti && att && U[att.type].mounted) d *= 2;
    if (ut.antiTank && att && U[att.type].kind === 'tank') d *= ut.antiTank;
    if (ut.antiAir && ak === 'air') d *= ut.antiAir;
    d *= 1 + promoMod(v, att, v.x, v.y, false) + (att ? emBonus(v.civ, att.civ) : 0);
    var dc = cityAt(v.x, v.y); if (dc && dc.civ === v.civ) d *= 1 + gvrF(dc, 'cityDef') + (hasDistrict(dc, 'encampment') ? DST.encampment.def : 0);
    var vcv = civ(v.civ); if (vcv.human) d *= D().youDef; else d *= attDiff(v.civ);
    return d;
  }
  function defenderOf(x, y, att) {
    var best = null, bs = -1, ship = null, ss = -1, water = isWater(x, y), a2a = att && U[att.type].a2a;
    var here = unitIndex().at.get(idx(x, y)) || [];
    for (var i = 0; i < here.length; i++) {
      var v = here[i];
      if (v.civ === att.civ || v.on || alienShielded(v)) continue;
      if (aloft(v) && !a2a) continue;
      if (a2a && !aloft(v) && !isAir(att)) continue;
      var s = defStrength(v, att) * v.hp;
      if (isShip(v)) { if (s > ss) { ss = s; ship = v; } }
      else if (s > bs) { bs = s; best = v; }
    }
    return water ? (ship || best) : (best || ship);
  }
  function winProb(A, D, ah, dh) {          // exact: chance attacker wins
    var p = A / (A + D), q = 1 - p, P = [];
    for (var a = 0; a <= ah; a++) { P[a] = []; for (var d = 0; d <= dh; d++) {
      if (d === 0 && a > 0) P[a][d] = 1; else if (a === 0) P[a][d] = 0;
      else P[a][d] = p * P[a][d - 1] + q * P[a - 1][d];
    } }
    return P[ah][dh];
  }
  function odds(u, x, y) {
    var d = defenderOf(x, y, u);
    if (!d) return alienShieldAt(x, y) ? 0 : 1;
    if (!U[u.type].a) return 0;
    if (rangeOf(u) && canRanged(u, x, y)) return Math.max(0.8, rangedOdds(u, x, y).kill);
    return winProb(atkStrength(u, d, x, y), defStrength(d, u), u.hp, d.hp);
  }
  function attack(u, x, y) {
    var d = defenderOf(x, y, u);
    if (!d) return { err: 'Nothing there to attack.' };
    if (U[d.type].mother && S.aliens) S.aliens.hit = u.civ;
    if (U[d.type].still && S.twist) S.twist.hit = u.civ;
    var A = atkStrength(u, d, x, y), D = defStrength(d, u), p = A / (A + D), pw = winProb(A, D, u.hp, d.hp);
    var ah = u.hp, dh = d.hp, ah0 = u.hp, dh0 = d.hp;
    while (ah > 0 && dh > 0) { if (Math.random() < p) dh--; else ah--; }
    var from = [u.x, u.y], blitz = hasPromo(u, 'blitz') && u.bz !== S.turn;
    u.mv = Math.max(0, u.mv - (blitz ? 1 : 3)); u.fort = 0; u.moved = 1; u.job = null;
    if (blitz) u.bz = S.turn;
    var res = { combat: true, x: x, y: y, from: from, aType: u.type, dType: d.type, aCiv: u.civ, dCiv: d.civ, aId: u.id, dId: d.id };
    if (dh <= 0) {
      removeUnit(d); u.hp = ah; res.win = true; addWeary(d.civ, u.civ, WP.unit);
      if (isBarb(d.civ) && !isBarb(u.civ)) { civ(u.civ).gold += 10; res.ransom = 10; }
      var pl = fx(u.civ).plunder; if (pl && !isBarb(u.civ)) { civ(u.civ).gold += pl; res.ransom = (res.ransom || 0) + pl; }
      if (gainXp(u, R.XP.win + (pw < 0.5 ? R.XP.upset : 0), d.civ)) res.promoted = true;
    } else {
      d.hp = dh; removeUnit(u); res.win = false; addWeary(u.civ, d.civ, WP.unit);
      if (gainXp(d, R.XP.defend, u.civ)) res.dPromoted = true;
    }
    res.hpLeft = res.win ? ah : dh; res.aLoss = ah0 - Math.max(0, ah); res.dLoss = dh0 - Math.max(0, dh);
    combatAfter(u, d, res.win, x, y);
    if (res.win) csKill(u.civ, d.civ, x, y); else csKill(d.civ, u.civ, from[0], from[1]);
    var wk = res.win ? u.civ : d.civ, wf = fx(wk).warFaith; if (wf) civ(wk).faith = (civ(wk).faith || 0) + wf;
    function own(v, cap) { return isAlien(v) ? (cap ? 'The' : 'the') + ' Visitors\u2019' : (U[v.type].undead || U[v.type].beast || U[v.type].machine) ? (cap ? 'The' : 'the') : civ(v.civ).name; }
    var an = own(u, true), dn = own(d, false);
    emit({ type: 'combat', civ: u.civ, other: d.civ, win: res.win, x: x, y: y, fx: from[0], fy: from[1], aLoss: res.aLoss, dLoss: res.dLoss, aId: u.id,
      text: res.win ? an + ' ' + U[u.type].name + ' defeated ' + dn + ' ' + U[d.type].name + '.'
                    : an + ' ' + U[u.type].name + ' were defeated by ' + dn + ' ' + U[d.type].name + '.' });
    if (Math.random() < R.DIGS.battle && isNation(civ(u.civ)) || Math.random() < R.DIGS.battle && isNation(civ(d.civ))) addDig(x, y, 'battle', u.civ, d.civ);
    checkElim(d.civ); checkElim(u.civ);
    return res;
  }
  /* One step to an adjacent tile. Returns {moved}|{combat..}|{captured}|{needWar:civ}|{err} */
  /* mountains cannot be crossed (a game option, on by default) unless a tunnel runs through them; workers may still climb
     up to dig a mine or a tunnel */
  function mountainShut(u, x, y) {
    if (!opt('mountains') || isAir(u) || isShip(u)) return false;
    var t = tile(x, y); if (t.t !== 'mountains' || t.tunnel || cityAt(x, y)) return false;
    return U[u.type].kind !== 'worker' && !U[u.type].hover;
  }
  function step(u, x, y) {
    if (!inb(x, y) || dist(u.x, u.y, x, y) !== 1) return { err: 'Too far.' };
    if (TP.band) { var cq = canon(x, y); x = cq[0]; y = cq[1]; if (isPole(x, y) && !isAir(u)) return { err: 'The polar ice cannot be crossed.' }; }
    if (u.mv <= 0) return { err: 'No moves left this turn.' };
    var wat = isWater(x, y), here = unitsAt(x, y), city = cityAt(x, y), foe = -1;
    for (var i = 0; i < here.length; i++) if (here[i].civ !== u.civ) { foe = here[i].civ; break; }
    var hasEnemyUnits = here.some(function (v) { return v.civ !== u.civ && !v.on; });
    if (hasEnemyUnits && here.some(alienShielded) && !here.some(function (v) { return v.civ !== u.civ && !v.on && !alienShielded(v); })) return { err: 'The Visitors\u2019 ship is shielded. It cannot be attacked while they come in peace.' };
    if (foe < 0 && city && city.civ !== u.civ) foe = city.civ;
    if (isAir(u)) {
      if (foe >= 0) {
        if (!atWar(u.civ, foe)) return { needWar: foe };
        if (!U[u.type].a) return { err: 'This aircraft cannot attack.' };
        if (!hasEnemyUnits) return { err: 'Aircraft cannot capture cities.' };
        if (!defenderOf(x, y, u)) return { err: 'Only fighters can attack aircraft in flight.' };
        return attack(u, x, y);
      }
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.on = 0; u.sentry = 0;
      if (wat) { var cr = shipWithRoom(u.civ, x, y, true); if (cr) u.on = cr.id; }
      return { moved: true };
    }
    if (U[u.type].kind === 'diplomat' && city && city.civ !== u.civ && !wat) {
      return { diplomat: city.id };
    }
    if (isShip(u)) {
      if (foe >= 0) {
        if (!atWar(u.civ, foe)) return { needWar: foe };
        if (!U[u.type].a) return { err: 'This ship cannot attack.' };
        if (!hasEnemyUnits) return { err: 'Ships cannot capture cities. Land an army.' };
        return attack(u, x, y);
      }
      if (!wat && !(city && city.civ === u.civ) && !tile(x, y).canal) return { err: 'Ships must stay at sea or in your own coastal cities.' };
      if (wat && U[u.type].coast && tile(x, y).deep) return { err: U[u.type].name + 's must keep within two tiles of land. Deep ocean needs a Caravel or better.' };
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1;
      for (i = 0; i < S.units.length; i++) if (S.units[i].on === u.id) relocate(S.units[i], x, y);
      return { moved: true };
    }
    if (!wat && barbBlocked(u, x, y) && !city) return { err: 'The Great Wall keeps barbarians out.' };
    if (wat && U[u.type].skim) {                    // a hovercraft skims over coastal water
      if (tile(x, y).deep) return { err: 'A hovercraft keeps to coastal waters.' };
      if (foe >= 0) { if (!atWar(u.civ, foe)) return { needWar: foe }; if (!defenderOf(x, y, u)) return { err: 'Nothing there to attack.' }; return attack(u, x, y); }
      relocate(u, x, y); u.mv = Math.max(0, u.mv - 3); u.fort = 0; u.moved = 1; u.job = null; u.on = 0;
      return { moved: true };
    }
    if (wat) {
      if (foe >= 0) return { err: 'Land units cannot attack ships at sea.' };
      var carrier = shipWithRoom(u.civ, x, y);
      if (!carrier) return { err: 'Land units need a ship with room to cross water.' };
      relocate(u, x, y); u.on = carrier.id; u.mv = 0; u.fort = 0; u.moved = 1; u.job = null;
      return { moved: true, boarded: carrier.id };
    }
    if (city && city.civ !== u.civ && !atWar(u.civ, city.civ) && U[u.type].kind === 'caravan') {
      var rr = establishRoute(u, city);
      return rr.err ? { err: rr.err } : { route: rr, moved: true };
    }
    if (foe >= 0) {
      if (!atWar(u.civ, foe)) return { needWar: foe };
      if (!U[u.type].a) return { err: 'This unit cannot attack.' };
      if (u.on && isWater(u.x, u.y) && !U[u.type].amphibious && !fx(u.civ).amphibious && !hasPromo(u, 'amphibious')) return { err: 'Land on an empty shore first, then attack (Marines can attack from ships).' };
      if (hasEnemyUnits && !defenderOf(x, y, u)) return { err: 'Only fighters can attack aircraft in flight.' };
      if (!hasEnemyUnits && isBarb(u.civ)) return sack(u, city);
      if (hasEnemyUnits && rangeOf(u) && defenderOf(x, y, u)) return rangedAttack(u, x, y);
      if (hasEnemyUnits) return attack(u, x, y);
      relocate(u, x, y); u.mv = 0; u.fort = 0; u.moved = 1; u.on = 0;
      if (isCS(u.civ)) return { err: 'A city-state does not take cities.' };
      var name = city.name;
      var cr = captureCity(city, u.civ);
      return { captured: name, moved: true, liberate: cr ? cr.liberate : undefined };
    }
    if (mountainShut(u, x, y)) return { err: 'Mountains cannot be crossed. A tunnel (Explosives) would open a way through.' };
    if (tile(x, y).camp && !isBarb(u.civ) && !isMil(u)) return { err: 'Only military units can clear a barbarian camp.' };
    var shut = closedTo(u, x, y);
    if (shut >= 0 && closedTo(u, u.x, u.y) !== shut) return { err: 'The ' + civ(shut).name + ' keep their borders closed to your ' + U[u.type].name + '. Agree open borders with them in Talks (or declare war).', closed: shut };
    var cost = u.on ? 3 : moveCost(u.x, u.y, x, y, u);
    if (u.mv < cost && u.mv < fullMv(u)) return { err: 'Not enough movement left.', wait: true };
    if (S.recMoves && !civ(u.civ).human) (u.trail = u.trail || [[u.x, u.y]]).push([x, y]);     // shown to the player as a replay of the moves they saw
    relocate(u, x, y); u.mv = Math.max(0, u.mv - cost); u.fort = 0; u.moved = 1; u.job = null; u.sentry = 0;
    if (isShip(u)) voyageStep(u);
    if (u.on) { u.on = 0; if (!u.mv) u.mv = 0; }
    if (tile(x, y).camp && !isBarb(u.civ)) return { moved: true, camp: clearCamp(u) };
    if (tile(x, y).hut && !isBarb(u.civ) && !isCS(u.civ)) return { moved: true, hut: enterVillage(u) };
    return { moved: true };
  }
