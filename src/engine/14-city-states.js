  /* ---------- city-states ----------
     A city-state is a civ with cv.cs = { type, lux }. cv.inf[nation] is that nation's influence; cv.csAlly the ally (-1 none);
     cv.q its current quest; cv.help a plea for help against an attacker; cv.tier[nation] the last bonus tier seen. */
  var CSR = R.CS;
  function csCity(cs) { return citiesOf(cs.id)[0] || null; }
  function inf(cs, cid) { return (cs && cs.inf && cs.inf[cid]) || 0; }
  /* 0 none, 1 friend, 2 ally */
  function csTier(cs, cid) {
    if (!cs.alive || atWar(cs.id, cid)) return 0;
    if (cs.csAlly === cid) return 2;
    return inf(cs, cid) >= CSR.friend ? 1 : 0;
  }
  function csStatus(cs, cid) {
    if (atWar(cs.id, cid)) return 'war';
    if (cs.csAlly === cid) return 'ally';
    var v = inf(cs, cid);
    return v >= CSR.friend ? 'friend' : v <= -20 ? 'angry' : 'neutral';
  }
  /* everything nation cid gets from its city-state friends and allies */
  function csBonus(cid) {
    var o = { food: 0, foodAll: 0, gold: 0, cult: 0, units: 0, unique: [] };
    if (!isNation(S.civs[cid])) return o;
    var em = 1 + worldEra() * 0.5;
    for (var i = 0; i < S.civs.length; i++) {
      var cs = S.civs[i]; if (!cs.cs || !cs.alive) continue;
      var tier = csTier(cs, cid); if (!tier) continue;
      var b = CSR.TYPES[cs.cs.type][tier === 2 ? 'ally' : 'friend'];
      if (tier === 2) o.unique.push(cs.id);
      o.food += b.food || 0; o.foodAll += b.foodAll || 0;
      o.gold += Math.round((b.gold || 0) * em); o.cult += Math.round((b.cult || 0) * em);
      if (b.unit) o.units++;
    }
    return o;
  }
  /* who is the ally now, and tell everyone whose standing changed */
  function csRefresh(cs) {
    if (!cs.cs) return;
    cs.inf = cs.inf || {}; cs.tier = cs.tier || {};
    var old = cs.csAlly != null ? cs.csAlly : -1, cur = old, best = -1, bv = CSR.ally - 1;
    if (cur >= 0 && (!civ(cur).alive || atWar(cs.id, cur) || inf(cs, cur) < CSR.ally)) cur = -1;
    if (cur >= 0) { best = cur; bv = inf(cs, cur); }
    for (var k in cs.inf) {       // only strictly more influence takes the alliance from the current ally
      var id = +k, v = cs.inf[k];
      if (v > bv && civ(id) && civ(id).alive && isNation(civ(id)) && !atWar(cs.id, id)) { bv = v; best = id; }
    }
    if (!cs.alive) best = -1;
    var c = csCity(cs);
    if (best !== old) {
      cs.csAlly = best; resChanged(); fxChanged();
      emit({ type: 'csally', civ: best, other: cs.id, prev: old, x: c ? c.x : undefined, y: c ? c.y : undefined,
        text: best >= 0 ? Nm(civ(best)) + (civ(best).name.slice(-1) === 's' ? ' are' : ' is') + ' now the ally of ' + cs.name + '.' : cs.name + ' no longer has an ally.',
        you: best >= 0 ? 'You are now the ally of ' + cs.name + '.' : null,
        lost: old >= 0 ? (best >= 0 ? Nm(civ(best)) + ' have replaced you as the ally of ' + cs.name + '.' : 'You are no longer the ally of ' + cs.name + '.') : null });
      csSyncWars(cs);
    }
    for (var n = 0; n < S.civs.length; n++) {
      var o = S.civs[n]; if (!isNation(o)) continue;
      var t = csTier(cs, o.id), was = cs.tier[o.id] || 0;
      if (t === was) continue;
      cs.tier[o.id] = t; resChanged();
      if (t === 1 && was === 0) emit({ type: 'csfriend', civ: o.id, other: cs.id, up: true, quiet: !o.human, text: cs.name + ' now counts ' + nm(o) + ' among its friends.', you: cs.name + ' now counts you among its friends.' });
      if (t === 0 && was === 1) emit({ type: 'csfriend', civ: o.id, other: cs.id, up: false, quiet: !o.human, text: cs.name + ' is no longer friends with ' + nm(o) + '.', you: cs.name + ' is no longer your friend: your influence has fallen below ' + CSR.friend + '.' });
    }
  }
  function addInf(cs, cid, d) {
    if (!cs || !cs.cs || !isNation(civ(cid))) return 0;
    cs.inf = cs.inf || {};
    var before = cs.inf[cid] || 0, after = Math.max(CSR.min, Math.min(CSR.max, Math.round(before + d)));
    cs.inf[cid] = after;
    csRefresh(cs);
    return after - before;
  }
  /* influence bought by a gift of gold: less as your own era advances */
  function giftValue(cid, gold) { return Math.floor(gold / (5 + eraOf(civ(cid)) * 2.5) * (1 + (fx(cid).giftMul || 0))); }
  function giftGold(cid, csId, gold) {
    var cv = civ(cid), cs = civ(csId);
    if (!cs || !cs.cs || !cs.alive) return { err: 'There is no such city-state.' };
    if (atWar(cid, csId)) return { err: cs.name + ' will not take gifts from an enemy.' };
    if (!(gold > 0) || cv.gold < gold) return { err: 'Not enough gold.' };
    cv.gold -= gold; cs.gold += gold;
    return { ok: true, inf: addInf(cs, cid, giftValue(cid, gold)) };
  }
  /* a military unit standing in a city-state's land can be given to it */
  function giftUnitTo(u) {
    if ((!isMil(u) && U[u.type].kind !== 'great') || isShip(u) || isAir(u) || u.on) return null;
    var o = tileOwner(u.x, u.y);
    if (o < 0 || !isCS(o) || !civ(o).alive || atWar(o, u.civ) || !civ(u.civ).met[o]) return null;
    return o;
  }
  function unitGiftValue(u) { return U[u.type].kind === 'great' ? CSR.greatGift : Math.max(3, Math.round(U[u.type].cost * (u.vet ? 1.3 : 1) / 2.5)); }
  function giftUnit(u) {
    var o = giftUnitTo(u); if (o == null) return { err: 'Stand inside a city-state’s land to give it this unit.' };
    var cs = civ(o), c = csCity(cs), g = unitGiftValue(u), giver = u.civ;
    if (U[u.type].kind === 'great') {        // a great person goes to live there; the city-state is honoured
      removeUnit(u);
      var gi = addInf(cs, giver, g);
      if (cs.q && cs.q.k === 'gp') questDone(cs, giver);
      return { ok: true, inf: gi, cs: o };
    }
    u.civ = o; u.home = c ? c.id : 0; u.path = null; u.fort = 0; u.g = 0; u.inv = 0; u.auto = 0; u.sentry = 0; u.job = null; u.mv = 0; u.crew = null;
    return { ok: true, inf: addInf(cs, giver, g), cs: o };
  }

  function questText(q, cs) {
    if (!q) return '';
    if (q.k === 'camp') return 'clear the barbarian camp near ' + cs.name;
    if (q.k === 'route') return 'open a trade route with ' + cs.name;
    if (q.k === 'wonder') return 'build the ' + B[q.w].name;
    if (q.k === 'res') return 'connect a source of ' + R.SPECIALS[q.r].name;
    if (q.k === 'nw') return 'find ' + R.NATURAL[q.n].name;
    if (q.k === 'gp') return 'send them a Great Person';
    if (q.k === 'tech') return 'be first to discover ' + TECH[q.tech].name;
    if (q.k === 'feud') return 'conquer their rival, ' + civ(q.cs).name;
    return '';
  }
  function questDoneText(q) {
    return q.k === 'camp' ? 'clearing the barbarian camp' : q.k === 'route' ? 'opening a trade route' : q.k === 'wonder' ? 'building the ' + B[q.w].name :
      q.k === 'nw' ? 'finding ' + R.NATURAL[q.n].name : q.k === 'gp' ? 'sending a Great Person' : q.k === 'tech' ? 'discovering ' + TECH[q.tech].name :
      q.k === 'feud' ? 'conquering ' + civ(q.cs).name : 'connecting ' + R.SPECIALS[q.r].name;
  }
  function questReward(q) { return q.k === 'feud' ? CSR.feud : CSR.quest; }
  function questDone(cs, cid) {
    var q = cs.q; if (!q) return;
    cs.q = null; cs.qNext = S.turn + 3 + Math.floor(Math.random() * 6);
    addInf(cs, cid, questReward(q));
    var c = csCity(cs);
    emit({ type: 'csdone', civ: cid, other: cs.id, x: c ? c.x : undefined, y: c ? c.y : undefined, quiet: !civ(cid).human,
      text: cs.name + ' rewards ' + nm(civ(cid)) + ' for ' + questDoneText(q) + '.',
      you: 'Quest complete: ' + cs.name + ' rewards you for ' + questDoneText(q) + ' (+' + questReward(q) + ' influence).' });
  }
  function csQuestNew(cs, c) {
    var met = S.civs.filter(function (o) { return isNation(o) && o.alive && o.met[cs.id] && !atWar(o.id, cs.id); });
    if (!met.length) return;
    var opts = [];
    (S.camps || []).forEach(function (i) { var x = xOf(i), y = yOf(i); if (dist(x, y, c.x, c.y) <= 10) { opts.push({ k: 'camp', x: x, y: y }); opts.push({ k: 'camp', x: x, y: y }); } });
    if (met.some(function (o) { return o.techs.trade; })) opts.push({ k: 'route' });
    var ws = Object.keys(B).filter(function (w) { return B[w].wonder && S.wonders[w] == null && met.some(function (o) { return knows(o, B[w].tech); }); });
    if (ws.length) opts.push({ k: 'wonder', w: ws[Math.floor(Math.random() * ws.length)] });
    var onMap = {}, rq = []; S.tiles.forEach(function (t) { if (t.sp && R.SPECIALS[t.sp].kind !== 'food') onMap[t.sp] = 1; });
    Object.keys(onMap).forEach(function (r) {
      var who = {}, any = false;
      met.forEach(function (o) { if (knows(o, R.SPECIALS[r].reveal) && !resOf(o.id)[r]) { who[o.id] = 1; any = true; } });
      if (any) rq.push({ k: 'res', r: r, who: who });
    });
    if (rq.length) opts.push(rq[Math.floor(Math.random() * rq.length)]);
    // find a natural wonder that some of them have never seen
    var nq = [];
    (S.nws || []).forEach(function (w) {
      var who = {}, any = false;
      met.forEach(function (o) { if (!(o.nwSeen || {})[w.k]) { who[o.id] = 1; any = true; } });
      if (any && dist(w.x, w.y, c.x, c.y) <= 30) nq.push({ k: 'nw', n: w.k, x: w.x, y: w.y, who: who });
    });
    if (nq.length) opts.push(nq[Math.floor(Math.random() * nq.length)]);
    // a great person, once great people are being born
    if (met.some(function (o) { return (o.gpn || 0) > 0; })) opts.push({ k: 'gp' });
    // a technology nobody they know has yet, but someone could research now
    var tq = R.TECHS.filter(function (t) { return !met.some(function (o) { return o.techs[t.id]; }) && met.some(function (o) { return canResearch(o, t.id); }); });
    if (tq.length) opts.push({ k: 'tech', tech: tq[Math.floor(Math.random() * tq.length)].id });
    // an old feud with another city-state nearby (rarely)
    if (Math.random() < 0.3) {
      var foes = S.civs.filter(function (o) { var oc = o.cs && o.alive && o.id !== cs.id ? csCity(o) : null; return oc && dist(oc.x, oc.y, c.x, c.y) <= 24 && met.some(function (m) { return m.met[o.id]; }); });
      if (foes.length) { var fo = foes[Math.floor(Math.random() * foes.length)], fc = csCity(fo); opts.push({ k: 'feud', cs: fo.id, x: fc.x, y: fc.y }); }
    }
    if (!opts.length) return;
    var q = opts[Math.floor(Math.random() * opts.length)];
    q.t = S.turn; q.until = S.turn + CSR.questTurns; cs.q = q;
    emit({ type: 'csquest', civ: cs.id, x: q.x != null ? q.x : c.x, y: q.y != null ? q.y : c.y, text: cs.name + ' asks: ' + questText(q, cs) + ' (+' + questReward(q) + ' influence).' });
  }
  /* protecting a city-state, or answering its call for help, wins its favour */
  function csKill(killer, victim, x, y) {
    if (!isNation(civ(killer))) return;
    S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive || cs.id === victim || atWar(cs.id, killer) || !civ(killer).met[cs.id]) return;
      var c = csCity(cs); if (!c) return;
      if ((isBarb(victim) || atWar(cs.id, victim)) && dist(c.x, c.y, x, y) <= 4) {
        addInf(cs, killer, CSR.protect);
        emit({ type: 'csinf', civ: killer, other: cs.id, quiet: true, text: cs.name + ' is grateful to ' + nm(civ(killer)) + '.', you: cs.name + ' is grateful for your protection (+' + CSR.protect + ' influence).', x: x, y: y });
      }
      var h = cs.help;
      if (h && h.vs === victim && !h.done[killer]) {
        h.kills[killer] = (h.kills[killer] || 0) + 1;
        if (h.kills[killer] >= CSR.helpKills) {
          h.done[killer] = 1; addInf(cs, killer, CSR.help);
          emit({ type: 'csdone', civ: killer, other: cs.id, quiet: !civ(killer).human, x: c.x, y: c.y, text: cs.name + ' thanks ' + nm(civ(killer)) + ' for fighting ' + nm(civ(victim)) + '.', you: 'Quest complete: ' + cs.name + ' thanks you for fighting ' + nm(civ(victim)) + ' (+' + CSR.help + ' influence).' });
        }
      }
    });
  }
  /* by (a nation) sets the city-state's old home free */
  function liberate(by, c) {
    var cs = c && c.csOf != null ? civ(c.csOf) : null;
    if (!cs || cs.alive || c.civ !== by) return { err: 'This city cannot be liberated.' };
    var old = c.civ, spot = null;
    for (var k = 0; k < 8 && !spot; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).some(function (v) { return v.civ !== by; })) spot = [X, Y]; }
    S.units.slice().forEach(function (u) {
      if (u.x !== c.x || u.y !== c.y || u.civ !== by) return;
      if (u.on || isShip(u)) { removeUnit(u); return; }
      if (spot) { spot = canon(spot[0], spot[1]); u.x = spot[0]; u.y = spot[1]; UV++; u.path = null; u.fort = 0; } else removeUnit(u);
    });
    c.civ = cs.id; delete c.csOf; c.b.palace = 1; c.riot = 0; c.queue = []; c.rally = null; c.shields = 0;
    cs.alive = true; cs.war[by] = 0; civ(by).war[cs.id] = 0; cs.help = null; cs.q = null;
    cs.inf = cs.inf || {}; cs.inf[by] = Math.max(0, inf(cs, by)) + CSR.liberate;
    reindex(); assign(c); c.build = AI.chooseBuild(c);
    var d = addUnit(cs.id, AI.bestUnit(c, 'def'), c.x, c.y); d.fort = 1; d.home = c.id;
    csRefresh(cs);
    emit({ type: 'liberated', civ: by, other: cs.id, text: Nm(civ(by)) + ' liberated ' + cs.name + '. The city-state is free again.', you: 'You set ' + cs.name + ' free. Its people will not forget it.', x: c.x, y: c.y });
    return { ok: true };
  }
  /* city-states keep up with the world: they learn what half the nations already know */
  function csCatchUp(cs) {
    var nations = S.civs.filter(function (o) { return isNation(o) && o.alive; }), cnt = {};
    nations.forEach(function (o) { for (var k in o.techs) if (TECH[k]) cnt[k] = (cnt[k] || 0) + 1; });
    for (var t in cnt) if (!cs.techs[t] && cnt[t] * 2 >= nations.length) { cs.techs[t] = S.turn; fxChanged(); if (cs.research === t) cs.research = null; }
  }
  /* militaristic city-states send their friends a trained unit now and then */
  function csGifts(cs, c) {
    cs.gt = cs.gt || {};
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive) return;
      var tier = csTier(cs, o.id);
      if (!tier) { delete cs.gt[o.id]; return; }
      var every = CSR.TYPES.militaristic[tier === 2 ? 'ally' : 'friend'].unit;
      if (cs.gt[o.id] == null || cs.gt[o.id] - S.turn > every) { cs.gt[o.id] = S.turn + Math.ceil(every / 2); return; }
      if (S.turn < cs.gt[o.id]) return;
      cs.gt[o.id] = S.turn + every;
      var home = null, hd = 1e9;
      citiesOf(o.id).forEach(function (k) { var d = dist(k.x, k.y, c.x, c.y); if (d < hd) { hd = d; home = k; } });
      if (!home) return;
      var type = AI.bestUnit(home, Math.random() < 0.6 ? 'atk' : 'def');
      var u = addUnit(o.id, type, home.x, home.y); u.home = home.id; u.vet = 1;
      emit({ type: 'csgift', civ: o.id, other: cs.id, unit: u.id, x: home.x, y: home.y, quiet: !o.human,
        text: cs.name + ' sent ' + nm(o) + ' a gift of ' + U[type].name + '.', you: cs.name + ' sends you veteran ' + U[type].name + ', waiting in ' + home.name + '.' });
    });
  }
  /* once a turn, after every nation has moved */
  function cityStates() {
    S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive) return;
      var c = csCity(cs); if (!c) return;
      cs.inf = cs.inf || {};
      for (var k in cs.inf) {         // influence drifts back toward zero, a point every other turn (not while at war)
        var id = +k, v = cs.inf[k];
        if (!civ(id) || !civ(id).alive) { delete cs.inf[k]; continue; }
        if (atWar(cs.id, id) || (S.turn + id) % (fx(id).infSlow ? 4 : 2)) continue;
        var floor0 = papalFloor(cs, id);
        if (v > floor0) cs.inf[k] = v - 1; else if (v < floor0) cs.inf[k] = v + 1;
      }
      S.cities.forEach(function (o) { var g = gvrF(o, 'csInf'); if (g && isNation(civ(o.civ)) && !atWar(cs.id, o.civ) && dist(o.x, o.y, c.x, c.y) <= 10) addInf(cs, o.civ, g); });
      if ((S.turn + cs.id) % 5 === 0) csCatchUp(cs);
      var q = cs.q;
      if (q) {
        if (q.k === 'res') for (var w in q.who) {
          var o = civ(+w);
          if (o && o.alive && o.met[cs.id] && !atWar(o.id, cs.id) && resOf(o.id)[q.r] === 'own') { questDone(cs, o.id); break; }
        }
        if (cs.q && q.k === 'nw') for (var w2 in q.who) {
          var o2 = civ(+w2);
          if (o2 && o2.alive && o2.met[cs.id] && !atWar(o2.id, cs.id) && (o2.nwSeen || {})[q.n]) { questDone(cs, o2.id); break; }
        }
        if (cs.q && q.k === 'tech') {
          var first = S.civs.filter(function (o3) { return isNation(o3) && o3.alive && o3.techs[q.tech] && o3.met[cs.id] && !atWar(o3.id, cs.id); })
            .sort(function (a3, b3) { return a3.techs[q.tech] - b3.techs[q.tech]; })[0];
          if (first) questDone(cs, first.id);
          else if (S.civs.some(function (o3) { return isNation(o3) && o3.techs[q.tech]; })) cs.q = null;     // someone they don't deal with got it first
        }
        q = cs.q;
        if (q && (S.turn > q.until || (q.k === 'camp' && !campAt(q.x, q.y)) || (q.k === 'wonder' && S.wonders[q.w] != null) || (q.k === 'feud' && !civ(q.cs).alive))) { cs.q = null; cs.qNext = S.turn + 4; }
      } else if (S.turn >= (cs.qNext || 8) && Math.random() < CSR.questChance) csQuestNew(cs, c);
      if (cs.help && (!civ(cs.help.vs).alive || !atWar(cs.id, cs.help.vs))) cs.help = null;
      // barbarians at the gates: ask for protection
      if (S.turn - (cs.plea || -99) > 12 && S.units.some(function (u) { return u.civ === S.barb && isMil(u) && !u.camp && dist(u.x, u.y, c.x, c.y) <= 3; })) {
        cs.plea = S.turn;
        emit({ type: 'cshelp', civ: cs.id, other: S.barb, x: c.x, y: c.y, text: 'Barbarians threaten ' + cs.name + '. Defeat them near the city for +' + CSR.protect + ' influence each.' });
      }
      if (cs.cs.type === 'militaristic') csGifts(cs, c);
      csRefresh(cs);
      csSyncWars(cs);
    });
  }
  /* A city-state is at war with whoever its ally is fighting, and makes peace when the ally does or the alliance ends. */
  var syncing = false;
  function csSyncWars(cs) {
    if (!cs.cs || !cs.alive || syncing) return;
    syncing = true;
    cs.joined = cs.joined || {};
    var a = cs.csAlly;
    S.civs.forEach(function (o) {
      if (!isNation(o) || !o.alive || o.id === a) return;
      var should = a >= 0 && atWar(a, o.id) && civ(a).met[o.id];
      if (should && !atWar(cs.id, o.id)) { cs.joined[o.id] = a; declareWar(cs.id, o.id, a); }
      else if (!should && cs.joined[o.id] != null && atWar(cs.id, o.id)) { delete cs.joined[o.id]; makePeace(cs.id, o.id); }
      else if (!atWar(cs.id, o.id)) delete cs.joined[o.id];
    });
    syncing = false;
  }
  function csSyncFor(a, b) { S.civs.forEach(function (cs) { if (cs.cs && cs.alive && (cs.csAlly === a || cs.csAlly === b)) csSyncWars(cs); }); }
  /* ---------- bullying: a strong neighbour can demand tribute ---------- */
  function bullyPower(cid, cs) {
    var c = csCity(cs), near = 0;
    if (c) S.units.forEach(function (u) { if (u.civ === cid && isMil(u) && !isAir(u) && !u.on && dist(u.x, u.y, c.x, c.y) <= 6) near += (U[u.type].a + U[u.type].d) * (u.vet ? 1.5 : 1) * u.hp / 10; });
    return { near: Math.round(near), theirs: Math.round(militaryPower(cs.id)), need: Math.round(militaryPower(cs.id) * CSR.bullyRatio) };
  }
  function bullyTribute(cid) { return 25 + 25 * eraOf(civ(cid)); }
  function canBully(cid, csId) {
    var cs = civ(csId), cv = civ(cid);
    if (!cs || !cs.cs || !cs.alive || !isNation(cv) || !cv.met[csId]) return 'You have not met them.';
    if (atWar(cid, csId)) return 'You are at war with them.';
    var since = S.turn - ((cs.bullied || {})[cid] || -99);
    if (since < CSR.bullyEvery) return 'You demanded tribute ' + since + ' turn' + (since === 1 ? '' : 's') + ' ago. Wait ' + (CSR.bullyEvery - since) + ' more.';
    var p = bullyPower(cid, cs);
    if (p.near < p.need || p.near <= 0) return 'They do not fear you. Bring more troops within 6 tiles of the city: you have ' + p.near + ' strength there and need ' + Math.max(1, p.need) + '.';
    return null;
  }
  function bully(cid, csId, what) {
    var why = canBully(cid, csId); if (why) return { err: why };
    var cs = civ(csId), cv = civ(cid), c = csCity(cs), got = '';
    if (what === 'worker') {
      var spot = [c.x, c.y], wt = knows(cv, U.engineers.tech) ? 'engineers' : 'workers';
      for (var k = 0; k < 8; k++) { var X = c.x + DIR8[k][0], Y = c.y + DIR8[k][1]; if (inb(X, Y) && !isWater(X, Y) && !cityAt(X, Y) && !unitsAt(X, Y).some(function (v) { return v.civ !== cid; })) { spot = [X, Y]; break; } }
      if (spot[0] === c.x && spot[1] === c.y) return { err: 'There is no room outside the city for the workers to leave.' };
      var u = addUnit(cid, wt, spot[0], spot[1]); u.mv = 0; got = U[wt].name;
      addInf(cs, cid, CSR.bullyWorker);
    } else {
      var g = bullyTribute(cid); cs.gold = Math.max(0, cs.gold - g); cv.gold += g; got = g + ' gold';
      addInf(cs, cid, CSR.bullyGold);
    }
    if (cs.csAlly >= 0 && cs.csAlly !== cid) grieve(cs.csAlly, cid, R.GRIEVANCE.bullyAlly, 'bullied their ally ' + cs.name);
    cs.bullied = cs.bullied || {}; cs.bullied[cid] = S.turn;
    S.civs.forEach(function (o) { if (o.cs && o.alive && o.id !== csId && o.met[cid]) addInf(o, cid, CSR.bullyOthers); });
    emit({ type: 'csbully', civ: cid, other: csId, x: c.x, y: c.y, text: Nm(cv) + ' forced ' + cs.name + ' to pay tribute.', you: cs.name + ' hands over ' + got + '. The other city-states take note.' });
    return { ok: true, got: got };
  }
  /* create the city-states at the start of a game. Returns their positions. */
  function makeCityState(tpl, ti, x, y) {
    var id = S.civs.length, era = S.era || 0;
    var cv = { id: id, ci: -1, cs: { type: tpl.type, lux: tpl.lux || null, t: ti }, name: tpl.name, land: tpl.name, leader: tpl.leader, color: tpl.color, style: tpl.style,
      human: false, gold: 40 + 40 * era, beakers: 0, research: null, techs: { bronze: 1, masonry: 1 }, sci: 40, alive: true, explored: null, lux: 0,
      war: {}, met: {}, att: {}, ally: {}, gov: 'monarchy', nameIdx: 0, aggr: 0, lastNet: 0, lastSci: 0, inf: {}, csAlly: -1, tier: {}, start: [x, y] };
    R.TECHS.forEach(function (t) { if (t.era < era) cv.techs[t.id] = 1; });
    S.civs.push(cv);
    var t = tile(x, y); t.hut = 0;
    var c = { id: S.nid++, civ: id, name: tpl.name, x: x, y: y, size: 1 + era, food: 0, shields: 0, build: null, b: { palace: 1 }, worked: [], founded: S.turn };
    S.cities.push(c); reindex(); claim(c); assign(c);
    c.build = AI.chooseBuild(c);
    var def = 'warrior';
    for (var k in U) { var uk = U[k]; if (uk.kind !== 'foot' || uk.civ || uk.res || !uk.tech || uk.tech === 'nobuild' || !knows(cv, uk.tech)) continue; if (uk.d > U[def].d || (uk.d === U[def].d && uk.a > U[def].a)) def = k; }
    for (var n = 0; n < 2; n++) { var u = addUnit(id, def, x, y); u.fort = 1; u.home = c.id; }
    return c;
  }
  function placeCityStates(want, earthKey, starts, g) {
    var out = [], n = Math.max(0, Math.min(want, 31 - S.civs.length, R.CITY_STATES.length));
    if (!n) return out;
    var all = R.CITY_STATES.map(function (c, i) { return i; }).filter(function (i) { return !csNameTaken(i); });
    n = Math.min(n, all.length);
    for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = all[i]; all[i] = all[j]; all[j] = tmp; }
    var used = function (x, y, d1, d2) {
      return starts.some(function (s) { return dist(s.x, s.y, x, y) < d1; }) || out.some(function (s) { return dist(s.x, s.y, x, y) < d2; });
    };
    if (earthKey) {
      var gap = earthKey === 'small' ? 3 : 4;
      all.forEach(function (ti) {
        if (out.length >= n) return;
        var p = earthPos(EARTH[earthKey], R.CITY_STATES[ti].earth[earthKey]), best = null, bd = 99;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          var X = p[0] + dx, Y = p[1] + dy; if (!inb(X, Y)) continue;
          var tt = tile(X, Y); if (T[tt.t].water || tt.t === 'glacier' || tt.own >= 0) continue;
          var d = Math.max(Math.abs(dx), Math.abs(dy)) + (tt.t === 'mountains' ? 1.5 : 0);
          if (d < bd && !used(X, Y, gap, gap)) { bd = d; best = canon(X, Y); }
        }
        if (best) { makeCityState(R.CITY_STATES[ti], ti, best[0], best[1]); out.push({ x: best[0], y: best[1] }); }
      });
      return out;
    }
    // random worlds: a mix of all four kinds, spread out between the nations (islands welcome)
    var byType = {}; all.forEach(function (ti) { var ty = R.CITY_STATES[ti].type; (byType[ty] = byType[ty] || []).push(ti); });
    var types = Object.keys(byType); for (i = types.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); tmp = types[i]; types[i] = types[j]; types[j] = tmp; }
    var order = []; for (var r0 = 0; order.length < all.length; r0++) types.forEach(function (ty) { if (byType[ty][r0] != null) order.push(byType[ty][r0]); });
    var cands = [];
    for (var ci0 = 0; ci0 < S.tiles.length; ci0++) {
      var x = xOf(ci0), y = yOf(ci0); if (TP.band ? Math.abs(latOf(x, y)) > 0.85 : (x < 1 || y < 1 || x >= S.w - 1 || y >= S.h - 1)) continue;
      var tl = S.tiles[ci0]; if (T[tl.t].water || tl.t === 'mountains' || tl.t === 'glacier' || tl.hut || g.sizes[tl.c] < 10) continue;
      var sc = siteScore(x, y); if (sc > 8) cands.push({ x: x, y: y, s: sc, coast: coastal({ x: x, y: y }) });
    }
    var scale = Math.sqrt(S.w * S.h / (58 * 38));
    for (var k = 0; k < n; k++) {
      var tpl = R.CITY_STATES[order[k]], best2 = null, bs = -1e9;
      for (var minS = Math.round(7 * scale); minS >= 4 && !best2; minS--) {
        cands.forEach(function (cd) {
          if (used(cd.x, cd.y, minS, minS - 1) || tile(cd.x, cd.y).own >= 0) return;
          var ds = 99; starts.concat(out).forEach(function (s) { ds = Math.min(ds, dist(s.x, s.y, cd.x, cd.y)); });
          var v = Math.min(ds, 12 * scale) + cd.s * 0.12 + (tpl.type === 'maritime' && cd.coast ? 3 : 0) + Math.random() * 4;
          if (v > bs) { bs = v; best2 = cd; }
        });
      }
      if (!best2) break;
      makeCityState(tpl, order[k], best2.x, best2.y); out.push({ x: best2.x, y: best2.y });
    }
    return out;
  }

  /* board a ship in the same city / get off one in port */
  function board(u) {
    if (isShip(u) || u.on) return { err: 'Already aboard.' };
    var s = shipWithRoom(u.civ, u.x, u.y);
    if (!s) return { err: 'No ship with room here.' };
    u.on = s.id; u.fort = 0; u.job = null; u.path = null; return { ok: true, ship: s };
  }
  function unload(u) { if (!u.on || isWater(u.x, u.y)) return { err: 'Can only disembark on land.' }; u.on = 0; return { ok: true }; }

  /* A* path for a land unit. Enemy units/cities block except the goal tile. */
  var PF = { g: null };
  function findPath(u, tx, ty, maxNodes) {
    if (!inb(tx, ty)) return null;
    var sea = isShip(u), air = isAir(u), coastOnly = sea && U[u.type].coast;
    if (air) { /* aircraft fly straight */ }
    else if (sea) { var gc = cityAt(tx, ty); if (!isWater(tx, ty) && !(gc && gc.civ === u.civ) && !tile(tx, ty).canal && !enemyOn(u.civ, tx, ty)) return null; }
    else if (isWater(tx, ty) && !U[u.type].skim) return null;
    if (u.x === tx && u.y === ty) return [];
    var W = S.w, N = S.w * S.h, goal = idx(tx, ty), i;
    // a tile is blocked by another nation's unit or city (looked up only for tiles the search reaches)
    var uat = unitIndex().at, me0 = u.civ;
    function blocked(n) {
      var l = uat.get(n); if (l) for (var q = 0; q < l.length; q++) if (l[q].civ !== me0) return true;
      var oc = cmap[S.tiles[n].own]; return !!(oc && oc.civ !== me0 && idx(oc.x, oc.y) === n);
    }
    var shutC = null, here0 = closedTo(u, u.x, u.y), gw0 = civ(u.civ).barb ? gwOwner() : -1, mtnShut = !air && !sea && opt('mountains') && U[u.type].kind !== 'worker' && !U[u.type].hover;
    if (!air && !sea && !OB_FREE[U[u.type].kind] && opt('borders')) {
      shutC = {};
      for (i = 0; i < S.cities.length; i++) { var sc0 = S.cities[i]; if (sc0.civ !== here0 && !bordersOpen(u.civ, sc0.civ)) shutC[sc0.id] = 1; }
    }
    // search buffers are kept between calls; a node counts as touched only if its stamp is this search's
    if (!PF.g || PF.g.length !== N) { PF.g = new Float32Array(N); PF.from = new Int32Array(N); PF.st = new Uint32Array(N); PF.cl = new Uint32Array(N); PF.gen = 0; }
    var gen = ++PF.gen; if (gen > 4e9) { PF.st.fill(0); PF.cl.fill(0); gen = PF.gen = 1; }
    var G = PF.g, F = PF.from, ST = PF.st, CL = PF.cl;
    function gOf(n) { return ST[n] === gen ? G[n] : 1e9; }
    var heap = [], start = idx(u.x, u.y);
    function push(n, f) { heap.push([f, n]); var k = heap.length - 1; while (k > 0) { var p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; var t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; var t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; } } return top; }
    ST[start] = gen; G[start] = 0; F[start] = -1; push(start, 0);
    var count = 0, limit = maxNodes || 4000;
    while (heap.length && count++ < limit) {
      var cur = pop()[1];
      if (cur === goal) break;
      if (CL[cur] === gen) continue; CL[cur] = gen;
      var cx = xOf(cur), cy = yOf(cur);
      for (var d = 0; d < 8; d++) {
        var nx = cx + DIR8[d][0], ny = cy + DIR8[d][1];
        if (!inb(nx, ny)) continue;
        var n = idx(nx, ny);
        if (TP.band) { nx = xOf(n); ny = yOf(n); if (!air && isPole(nx, ny)) continue; }
        if (CL[n] === gen) continue;
        var wn = T[S.tiles[n].t].water;
        if (air) { /* anywhere */ }
        else if (sea) { if (!wn && n !== goal && !S.tiles[n].canal) { var pc = cmap[S.tiles[n].own]; if (!(pc && pc.x === nx && pc.y === ny && pc.civ === u.civ)) continue; } if (wn && coastOnly && S.tiles[n].deep) continue; }
        else if (wn && !(U[u.type].skim && !S.tiles[n].deep)) continue;
        else if (mtnShut && S.tiles[n].t === 'mountains' && !S.tiles[n].tunnel) { var mc0 = cmap[S.tiles[n].own]; if (!(mc0 && mc0.x === nx && mc0.y === ny)) continue; }   // mountains without a tunnel (a city on one is fine)
        if (shutC && !wn && S.tiles[n].own >= 0 && shutC[S.tiles[n].own]) continue;
        if (gw0 >= 0 && !wn && n !== goal && tileOwner(nx, ny) === gw0) continue;     // barbarians cannot cross the Great Wall
        if (n !== goal && blocked(n)) continue;
        var ng = G[cur] + (sea || air ? 3 : Math.max(0.2, moveCost(cx, cy, nx, ny, u))) + (d >= 4 ? 0.001 : 0);
        if (ng < gOf(n)) { ST[n] = gen; G[n] = ng; F[n] = cur; push(n, ng + dist(nx, ny, tx, ty) * (air || sea ? 3 : 0.9)); }
      }
    }
    if (ST[goal] !== gen || goal === start) return null;
    var path = [], k = goal;
    while (k !== start) { path.push([xOf(k), yOf(k)]); k = F[k]; }
    return path.reverse();
  }
  /* Follow u.path as far as moves allow. Returns last step result. */
  function followPath(u) {
    var last = null;
    while (u.path && u.path.length && u.mv > 0) {
      var nx = u.path[0][0], ny = u.path[0][1];
      // only fight if the goal itself is the target
      if (u.path.length > 1 && (enemyOn(u.civ, nx, ny) || (cityAt(nx, ny) && cityAt(nx, ny).civ !== u.civ))) { u.path = null; return { err: 'Path blocked.' }; }
      var r = step(u, nx, ny);
      last = r;
      if (r.moved && !r.combat) u.path.shift();
      else { if (!r.wait) u.path = null; break; }
      if (!unitById(u.id)) break;
    }
    if (u.path && !u.path.length) u.path = null;
    return last;
  }

