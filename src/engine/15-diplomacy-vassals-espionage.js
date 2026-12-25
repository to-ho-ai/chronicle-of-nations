  /* ---------- diplomacy ---------- */
  function atWar(a, b) { if (a === b) return false; if (isBarb(a) || isBarb(b)) return true; return !!S.civs[a].war[b]; }
  function adjAtt(a, b, d) { var cv = civ(a); cv.att = cv.att || {}; cv.att[b] = Math.max(-100, Math.min(100, (cv.att[b] || 0) + d)); }
  function allied(a, b) { return !!(civ(a).ally && civ(a).ally[b]); }
  function makeAlliance(a, b) {
    if (atWar(a, b) || allied(a, b)) return;
    civ(a).ally[b] = S.turn; civ(b).ally[a] = S.turn; adjAtt(a, b, 20); adjAtt(b, a, 20);
    if (civ(a).human) whyNote(b, a, 'alliance'); else whyNote(a, b, 'alliance');
    emit({ type: 'alliance', civ: a, other: b, text: 'The ' + civ(a).name + ' and the ' + civ(b).name + ' formed an alliance.' });
  }
  function breakAlliance(a, b) {
    if (!allied(a, b)) return;
    delete civ(a).ally[b]; delete civ(b).ally[a]; adjAtt(b, a, -30);
    if (!atWar(a, b)) { grieve(b, a, R.GRIEVANCE.breakAlliance, 'broke their alliance'); civ(b).betray = civ(b).betray || {}; civ(b).betray[a] = S.turn; }
    emit({ type: 'alliance', civ: a, other: b, text: 'The ' + civ(a).name + ' ended their alliance with the ' + civ(b).name + '.' });
  }
  function declareWar(a, b, join) {
    if (worldTruce() && isNation(civ(a)) && isNation(civ(b))) return;
    if (napWith(a, b)) breakNap(a, b);
    untwinAt(a, b); reignAdd(a, 'd');                                         // war breaks a non-aggression pact          // the world stands together against the Visitors
    if (!join && civ(a) && isNation(civ(a)) && civ(b) && isNation(civ(b))) civ(a).lastDecl = S.turn;
    if (atWar(a, b)) return;
    S.warT = S.warT || {}; S.warT[Math.min(a, b) + ',' + Math.max(a, b)] = S.turn;
    if (civ(b).master === a) freeVassal(b, 'betrayed');          // a master who attacks its vassal ends the bond
    if (civ(a).master === b) freeVassal(a, 'revolt');            // a vassal who attacks its master breaks free
    var wasAlly = allied(a, b), just = justified(a, b) || join != null || isCS(b) || isBarb(b);
    if (wasAlly) breakAlliance(a, b);
    if (hasPact(a, b)) endPact(a, b, true);
    if (dmzOf(b, a)) { var dz0 = dmzOf(b, a); S.dmz.splice(S.dmz.indexOf(dz0), 1); breakDmz(dz0); }
    civ(a).war[b] = S.turn; civ(b).war[a] = S.turn;
    civ(a).met[b] = 1; civ(b).met[a] = 1;
    if (civ(a).human && isNation(civ(b))) civ(a).warsStarted = (civ(a).warsStarted || 0) + 1;
    civ(a).wd = civ(a).wd || {}; civ(b).wd = civ(b).wd || {}; civ(a).wd[b] = a; civ(b).wd[a] = a;
    if (join == null) adjAtt(b, a, just ? -30 : -60);
    if (join != null && isNation(civ(join)) && isNation(civ(a))) remember(join, a, 12, 'fought beside us against the ' + civ(b).name);
    if (join == null && !just && isNation(civ(a)) && isNation(civ(b))) witnessed(a, -4, 'started a war without cause', 1, b);
    if (join == null && !just && isNation(civ(a)) && isNation(civ(b)) && ceasefireOn()) { witnessed(a, -10, 'broke the Global Ceasefire', 1, -1); emit({ type: 'congress', civ: a, other: b, text: 'The ' + civ(a).name + ' broke the Global Ceasefire. Every nation condemns them.' }); }
    whyNote(a, b, 'war', join != null && civ(join) && isNation(civ(join)) ? 'they came to the aid of the ' + civ(join).name : null);
    if (isNation(civ(a)) && isNation(civ(b))) {
      if (!just) { civ(a).lastWarAt = S.turn; grieve(b, a, R.GRIEVANCE.war, 'declared war on them'); }
      if (wasAlly || mem(b, a) >= 40) { civ(b).betray = civ(b).betray || {}; civ(b).betray[a] = S.turn; }
    }
    if (join != null) emit({ type: 'war', civ: a, other: b, join: join, text: civ(a).name + ' joined ' + nm(civ(join)) + ' in their war against ' + nm(civ(b)) + '.' });
    else { var ev0 = { type: 'war', civ: a, other: b, text: Nm(civ(a)) + ' declared war on ' + nm(civ(b)) + '!', cry: civ(b).human && !civ(a).human && isNation(civ(a)) ? warCry(a, b, just) : null }; emit(ev0); if (ev0.cry) ev0.letter = warLetter(a, b, ev0.cry); }
    if (isCS(b) && isNation(civ(a))) {      // the city-state turns against the attacker and asks the world for help
      var cs = civ(b), cc = csCity(cs);
      cs.inf = cs.inf || {}; cs.inf[a] = Math.min(inf(cs, a), CSR.war);
      cs.help = { vs: a, kills: {}, done: {}, t: S.turn };
      csRefresh(cs);
      emit({ type: 'cshelp', civ: b, other: a, text: cs.name + ' is under attack by ' + nm(civ(a)) + ' and asks for help: defeat ' + CSR.helpKills + ' of their units for +' + CSR.help + ' influence.', x: cc ? cc.x : undefined, y: cc ? cc.y : undefined });
    }
    // pact partners defend the victim; a coalition defends its members against the leader
    if (isNation(civ(a)) && isNation(civ(b))) {
      pactCall(a, b);
      var co = S.coalition;
      if (co && co.vs === a && co.members.indexOf(b) >= 0) co.members.forEach(function (m) { if (m !== b && !atWar(m, a) && !civ(m).human && civ(m).alive) declareWar(m, a, b); });
    }
    // the victim's allies come to its aid
    S.civs.forEach(function (c) {
      if (c.id === a || c.id === b || !c.alive || c.barb || !allied(b, c.id) || atWar(c.id, a) || !c.met[a]) return;
      if (c.human) emit({ type: 'info', civ: c.id, other: b, text: 'Your ally, the ' + civ(b).name + ', has been attacked by the ' + civ(a).name + '. You may join the war from the Nations screen.' });
      else if (att(c.id, b) > 0) declareWar(c.id, a);
    });
    if (isNation(civ(a)) && isNation(civ(b))) {
      csSyncFor(a, b);
      // vassals fight their master's wars, and a master defends its vassals
      vassalsOf(a).forEach(function (v) { if (v.id !== b && !atWar(v.id, b)) declareWar(v.id, b, a); });
      vassalsOf(b).forEach(function (v) { if (v.id !== a && !atWar(v.id, a)) declareWar(v.id, a, b); });
      var mb = masterOf(b);
      if (mb != null && mb !== a && !atWar(mb, a)) {
        if (civ(mb).human) emit({ type: 'info', civ: mb, other: b, text: 'Your vassal, the ' + civ(b).name + ', has been attacked by the ' + civ(a).name + '. You may defend them from the Nations screen.' });
        else declareWar(mb, a, b);
      }
    }
  }
  /* what a leader says on declaring war, in keeping with their temperament and their reasons */
  function warCry(a, b, just) {
    var A = civ(a), p = persOf(A), you = civ(b).name, n = (S.turn + a) % 3;
    if (just && condemned(b)) return ['The whole world has condemned the ' + you + '. We only do what all agree must be done.', 'The Congress has spoken. Now our armies will.', 'You stand condemned by every nation. We will see the sentence carried out.'][n];
    if (just) return ['You have wronged us once too often.', 'We have not forgotten what you did. Now you will answer for it.', 'Our grievances against the ' + you + ' will be settled on the field.'][n];
    var m = opinionMods(a, b).filter(function (x) { return x.v < 0 && (x.k === 'agenda' || x.k === 'hidden'); })[0];
    if (m && n === 0) return 'We will not stand by while the ' + you + ' ' + (m.k === 'agenda' ? AGD[A.agh].dislike : AGD[A.agx].dislike) + '.';
    var top = R.FLAVORS.slice().sort(function (x, y) { return p[y] - p[x]; })[0];
    var L = {
      war: ['Our blades are sharp and our patience short. Prepare yourselves.', 'Glory waits for those who take it. We come for yours.', 'The strong do as they will. Today we will.'],
      expand: ['Your lands are rich, and our people need room.', 'The borders of our realm were never meant to stop at yours.', 'What you cannot hold, we will.'],
      wonder: ['Your cities will make fine homes for our monuments.', 'History remembers builders and conquerors. We will be both.', 'We will raise our wonders on your ruins.'],
      science: ['Your ignorance makes you dangerous. We will end it.', 'Reason demands it: you are in our way.', 'We have weighed the matter carefully. War it is.'],
      faith: ['The gods have spoken against you.', 'Our faith commands us to march.', 'May heaven judge between us.'],
      trade: ['You have cost us too much. Now it will cost you.', 'Your markets will be ours.', 'There is profit in war, and we mean to have it.'],
      navy: ['Our fleets have ruled the seas. Now they will rule your shores.', 'The tide has turned against you.', 'You should have looked to the sea.'],
      loyal: ['We kept faith with you as long as we could.', 'Our friends ask this of us. We will not fail them.', 'Honour demands it.']
    };
    return (L[top] || L.war)[n];
  }
  function giveTech(from, to, t) { if (!civ(to).techs[t]) { remember(to, from, 6, 'shared their knowledge with us'); civ(to).techs[t] = S.turn; if (civ(to).research === t) civ(to).research = null; fxChanged(); } }
  function giveGold(from, to, n) { n = Math.max(0, Math.min(n, civ(from).gold)); civ(from).gold -= n; civ(to).gold += n; if (n >= 20) remember(to, from, Math.min(15, Math.round(n / 15)), 'gave us gold'); return n; }
  function techsOnlyA(a, b) { return Object.keys(civ(a).techs).filter(function (t) { return !civ(b).techs[t] && TECH[t]; }); }
  function techValue(t) { return (TECH[t].era + 1) * 25; }
  function makePeace(a, b) {
    if (!atWar(a, b)) return;
    civ(a).war[b] = 0; civ(b).war[a] = 0;
    civ(a).peaceAt = civ(a).peaceAt || {}; civ(b).peaceAt = civ(b).peaceAt || {};
    civ(a).peaceAt[b] = S.turn; civ(b).peaceAt[a] = S.turn;
    if (civ(a).human) whyNote(b, a, 'peace'); else whyNote(a, b, 'peace');
    emit({ type: 'peace', civ: a, other: b, text: Nm(civ(a)) + ' and ' + nm(civ(b)) + ' made peace.' });
    [[a, b], [b, a]].forEach(function (p) { var cs = civ(p[0]); if (cs.cs) { if (cs.help && cs.help.vs === p[1]) cs.help = null; if (cs.joined) delete cs.joined[p[1]]; csRefresh(cs); } });
    if (isNation(civ(a)) && isNation(civ(b))) {
      csSyncFor(a, b);
      vassalsOf(a).forEach(function (v) { if (v.id !== b) makePeace(v.id, b); });
      vassalsOf(b).forEach(function (v) { if (v.id !== a) makePeace(v.id, a); });
    }
  }
  function militaryPower(cid) {
    var s = 0; S.units.forEach(function (u) { if (u.civ === cid && isMil(u)) s += (U[u.type].a + U[u.type].d) * (u.vet ? 1.5 : 1) * corpsMul(u) * u.hp / 10; else if (u.civ === cid && U[u.type].kind === 'missile') s += 40; }); return s;
  }
  function updateContacts() {
    // which civs stand on each tile (bitmask), then which pairs come within 3 tiles of each other
    var N = S.w * S.h, mask = new Int32Array(N), pts = [], near = {};
    function put(cid, x, y) { if (S.civs[cid].barb || cid > 30) return; var i0 = idx(x, y); if (!mask[i0]) pts.push(i0); mask[i0] |= 1 << cid; }
    S.units.forEach(function (u) { put(u.civ, u.x, u.y); });
    S.cities.forEach(function (c) { put(c.civ, c.x, c.y); });
    pts.forEach(function (i0) {
      var x0 = xOf(i0), y0 = yOf(i0), m0 = mask[i0], acc = 0;
      for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) { var X = x0 + dx, Y = y0 + dy; if (inb(X, Y)) acc |= mask[idx(X, Y)]; }
      for (var a0 = 0; a0 < 31; a0++) if (m0 & (1 << a0)) for (var b0 = 0; b0 < 31; b0++) if (b0 !== a0 && (acc & (1 << b0))) near[a0 < b0 ? a0 + ',' + b0 : b0 + ',' + a0] = 1;
    });
    for (var a = 0; a < S.civs.length; a++) for (var b = a + 1; b < S.civs.length; b++) {
      if (S.civs[a].met[b] || !S.civs[a].alive || !S.civs[b].alive || S.civs[a].barb || S.civs[b].barb) continue;
      var hit = !!near[a + ',' + b], i, j;
      // computer nations who both sail find each other across the sea; a human meets a nation only by actually seeing it
      if (!hit && !S.civs[a].human && !S.civs[b].human && (S.civs[a].techs.mapmaking || S.civs[b].techs.mapmaking)) {
        var ca = citiesOf(a), cb = citiesOf(b);
        for (i = 0; i < ca.length && !hit; i++) for (j = 0; j < cb.length; j++) if (dist(ca[i].x, ca[i].y, cb[j].x, cb[j].y) <= 16) { hit = true; break; }
      }
      if (hit) {
        S.civs[a].met[b] = 1; S.civs[b].met[a] = 1;
        emit({ type: 'contact', civ: a, other: b, text: Nm(S.civs[a]) + ' made contact with ' + nm(S.civs[b]) + '.' });
      }
    }
  }
  function checkElim(cid) {
    var cv = civ(cid); if (!cv.alive || cv.barb) return;
    if (citiesOf(cid).length) return;
    if (S.units.some(function (u) { return u.civ === cid && U[u.type].kind === 'settler'; })) return;
    cv.alive = false;
    S.units = S.units.filter(function (u) { return u.civ !== cid; }); UV++;
    var obit = isNation(cv) ? obituary(cid) : null;
    emit({ type: 'elim', civ: cid, obit: obit ? S.obits.length - 1 : undefined, text: cv.cs ? 'The city-state of ' + cv.name + ' is no more.' : 'The ' + cv.name + ' have been wiped from history.' });
    if (cv.cs) { cv.q = null; cv.help = null; cv.csAlly = -1; resChanged(); }
    checkOver();
  }
  function score(cid) {
    var s = 0;
    citiesOf(cid).forEach(function (c) { s += c.size * 2 + 3; });
    s += Object.keys(civ(cid).techs).length * 4;
    for (var w in S.wonders) if (hasWonder(cid, w)) s += 20;
    var sp = civ(cid).ship; if (sp && sp.launched && !sp.lost) s += 100;
    s += Math.floor((civ(cid).culture || 0) / 300);
    return s;
  }
  function checkOver() {
    if (S.over) return;
    if (S.hot) return checkOverHot();
    var human = S.civs.filter(function (c) { return c.human; })[0];
    var alive = S.civs.filter(function (c) { return c.alive && isNation(c); });
    if (human && !human.alive) S.over = { win: false, how: 'defeat' };
    else if (human && alive.every(function (c) { return c.id === human.id || c.master === human.id; })) S.over = { win: true, how: 'conquest' };
    else {
      var arrived = alive.filter(function (c) { return c.ship && c.ship.launched && !c.ship.lost && S.turn >= c.ship.arrive; })[0];
      var cultured = cultureWinner();
      var V = S.vic || {}; if (V.space === false) arrived = null; if (V.culture === false) cultured = null;
      var faithW = V.religion === false ? null : religionWinner(), econW = V.economy === false ? null : economyWinner();
      if (arrived) S.over = { win: human ? arrived.id === human.id : false, how: 'space', leader: arrived.id };
      else if (cultured) S.over = { win: human ? cultured.id === human.id : false, how: 'culture', leader: cultured.id };
      else if (S.unWinner != null && civ(S.unWinner).alive) S.over = { win: human ? S.unWinner === human.id : false, how: 'diplomatic', leader: S.unWinner };
      else if (faithW) S.over = { win: human ? faithW.id === human.id : false, how: 'religious', leader: faithW.id };
      else if (econW) S.over = { win: human ? econW.id === human.id : false, how: 'economic', leader: econW.id };
      else if (S.turn > maxTurns() && (!S.vic || S.vic.score)) {
        var best = alive.slice().sort(function (a, b) { return score(b.id) - score(a.id); })[0];
        S.over = { win: human ? best.id === human.id : false, how: 'score', leader: best.id };
      }
    }
    if (S.over) emit({ type: 'over', civ: human ? human.id : 0, text: 'Game over.' });
  }

  /* hotseat: the game goes on while any player lives; S.over.leader is the winner (win: a player won) */
  function checkOverHot() {
    var hs = humans(), alive = S.civs.filter(function (c) { return c.alive && isNation(c); }), V = S.vic || {}, w = null, how = null;
    if (!hs.length) { S.over = { win: false, how: 'defeat' }; }
    else {
      var lord = hs.filter(function (h) { return alive.every(function (c) { return c.id === h.id || c.master === h.id; }); })[0];
      var arrived = V.space === false ? null : alive.filter(function (c) { return c.ship && c.ship.launched && !c.ship.lost && S.turn >= c.ship.arrive; })[0];
      var cultured = V.culture === false ? null : cultureWinner();
      if (lord) { w = lord; how = 'conquest'; }
      else if (arrived) { w = arrived; how = 'space'; }
      else if (cultured) { w = cultured; how = 'culture'; }
      else if (S.unWinner != null && civ(S.unWinner).alive) { w = civ(S.unWinner); how = 'diplomatic'; }
      else if (V.religion !== false && religionWinner()) { w = religionWinner(); how = 'religious'; }
      else if (V.economy !== false && economyWinner()) { w = economyWinner(); how = 'economic'; }
      else if (S.turn > maxTurns() && (!S.vic || S.vic.score)) { w = alive.slice().sort(function (a, b) { return score(b.id) - score(a.id); })[0]; how = 'score'; }
      if (w) S.over = { win: !!w.human, how: how, leader: w.id, hot: 1 };
    }
    if (S.over) emit({ type: 'over', civ: S.over.leader != null ? S.over.leader : 0, text: 'Game over.' });
  }
  /* ---------- vassals ----------
     cv.master = the nation it serves (cv.vassalAt = since when). A vassal pays tribute each turn, is at war with whoever
     its master fights, makes peace when its master does and starts no wars of its own. */
  var VS = R.VASSAL;
  function masterOf(cid) { var cv = civ(cid), m = cv && cv.master; return m != null && civ(m) && civ(m).alive ? m : null; }
  function vassalsOf(cid) { return S.civs.filter(function (o) { return o.alive && o.master === cid; }); }
  function tributeOf(cid) { var v = civ(cid); return Math.min(Math.floor(v.gold * VS.cap), VS.base + VS.perCity * citiesOf(cid).length); }
  /* why b would not surrender to a yet (null if it would): b is losing a war against a */
  function surrenderBlock(a, b) {
    var A = civ(a), B0 = civ(b);
    if (!isNation(A) || !isNation(B0) || !A.alive || !B0.alive) return 'Only nations can become vassals.';
    if (!atWar(a, b)) return 'Only a nation you are at war with can surrender to you.';
    if (masterOf(b) != null) return 'They already serve the ' + civ(masterOf(b)).name + '.';
    if (vassalsOf(b).length) return 'They have vassals of their own.';
    if (S.turn - (A.war[b] || S.turn) < 6) return 'The war is too young: no one surrenders in the first turns.';
    var ratio = militaryPower(b) / Math.max(1, militaryPower(a));
    if (ratio >= VS.surrender) return 'Their army is still ' + Math.round(ratio * 100) + '% the size of yours; they will not surrender above ' + Math.round(VS.surrender * 100) + '%.';
    if (citiesOf(b).length > Math.max(3, citiesOf(a).length * 0.6)) return 'They still hold too many cities to give up.';
    return null;
  }
  function makeVassal(v, m) {
    var V = civ(v), M = civ(m);
    if (atWar(v, m)) makePeace(v, m);
    V.master = m; V.vassalAt = S.turn;
    for (var k in V.ally) if (V.ally[k] && atWar(+k, m)) breakAlliance(v, +k);
    adjAtt(v, m, 10); adjAtt(m, v, 20);
    emit({ type: 'vassal', civ: v, other: m, text: Nm(V) + ' surrendered and became vassals of ' + nm(M) + '.' });
    // the vassal takes up its master's wars
    S.civs.forEach(function (o) { if (o.alive && o.id !== v && o.id !== m && atWar(m, o.id) && isNation(o) && !atWar(v, o.id)) declareWar(v, o.id, m); });
    fxChanged(); checkOver();
  }
  function freeVassal(v, why) {
    var V = civ(v), m = V.master; if (m == null) return;
    V.master = null; V.freeAt = S.turn;
    var M = civ(m);
    emit({ type: 'vassal', civ: v, other: m, free: true, text: why === 'released' ? Nm(M) + ' released ' + nm(V) + ' from vassalage.' : why === 'betrayed' ? Nm(M) + ' turned on their own vassals, ' + nm(V) + '.' : why === 'fallen' ? Nm(V) + ' are free: their master is no more.' : Nm(V) + ' declared their independence from ' + nm(M) + '.' });
    if (why === 'released') adjAtt(v, m, 30);
    else if (why === 'revolt' && !M.human && M.alive && militaryPower(m) > militaryPower(v) * 1.2 && Math.random() < 0.6) declareWar(m, v);
    fxChanged();
  }
  function vassalTick() {
    S.civs.forEach(function (V) {
      if (!V.alive || V.master == null) return;
      var m = masterOf(V.id);
      if (m == null) { freeVassal(V.id, 'fallen'); return; }
      var t = tributeOf(V.id); if (t > 0) { V.gold -= t; civ(m).gold += t; V.tribLast = t; }
      // an AI vassal breaks free once strong enough
      if (!V.human && S.turn - (V.vassalAt || 0) >= VS.minTurns && militaryPower(V.id) >= militaryPower(m) * VS.free && Math.random() < 0.1) freeVassal(V.id, 'revolt');
    });
  }

  /* ---------- strategic resources in amounts, and luxury monopolies ---------- */
  var stratCache = {};
  /* how many units of each strategic resource a nation can field */
  function stratSupply(cid) {
    var key = S.turn + ':' + S.cities.length + ':' + (S.resGen || 0), hit = stratCache[cid];
    if (hit && hit.key === key && hit.S === S) return hit.v;
    var v = {}, cv = civ(cid), seen = {};
    citiesOf(cid).forEach(function (c) {
      var br = borderR(c);
      for (var dy = -br; dy <= br; dy++) for (var dx = -br; dx <= br; dx++) {
        var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
        var i = idx(X, Y), t = S.tiles[i]; if (t.own !== c.id || seen[i]) continue;
        var sp = spSeen(t, cid); if (!sp || R.SPECIALS[sp].kind !== 'strategic') continue;
        if (t.road || t.mine || t.farm || T[t.t].water || (X === c.x && Y === c.y)) { seen[i] = 1; v[sp] = (v[sp] || 0) + R.STRATEGIC.perSource; }
      }
    });
    var have = resOf(cid);
    for (var r in have) if (R.SPECIALS[r].kind === 'strategic' && have[r] !== 'own') v[r] = (v[r] || 0) + R.STRATEGIC.perImport;
    stratCache[cid] = { key: key, S: S, v: v };
    return v;
  }
  function stratUsed(cid, r) { var n = 0; for (var i = 0; i < S.units.length; i++) { var u = S.units[i]; if (u.civ === cid && U[u.type].res === r) n++; } return n; }
  /* can nation cid field one more unit needing r? (`was` = the resource the unit already uses, for upgrades) */
  function resFree(cid, r, was) {
    if (!r) return true;
    if (!haveRes(cid, r)) return false;
    if (R.SPECIALS[r].kind !== 'strategic' || r === was || civ(cid).barb) return true;
    return stratUsed(cid, r) < (stratSupply(cid)[r] || 0);
  }
  function stratInfo(cid) {
    var sup = stratSupply(cid), o = [];
    for (var r in R.SPECIALS) if (R.SPECIALS[r].kind === 'strategic' && (sup[r] || stratUsed(cid, r))) o.push({ r: r, have: sup[r] || 0, used: stratUsed(cid, r) });
    return o;
  }
  var MONO = R.MONOPOLY;
  function monoTick() {
    var tot = {}, by = {};
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i], sp = t.sp; if (!sp || R.SPECIALS[sp].kind !== 'luxury') continue;
      tot[sp] = (tot[sp] || 0) + 1;
      var c = t.own >= 0 ? cmap[t.own] : null; if (!c || !isNation(civ(c.civ))) continue;
      by[sp] = by[sp] || {}; by[sp][c.civ] = (by[sp][c.civ] || 0) + 1;
    }
    var old = S.mono || {}, now = {};
    for (var r in tot) {
      if (tot[r] < MONO.min) continue;
      var bk = null, bn = 0, second = 0;
      for (var k in by[r] || {}) { var n0 = by[r][k]; if (n0 > bn) { second = bn; bn = n0; bk = +k; } else if (n0 > second) second = n0; }
      if (bk != null && bn > second && bn >= Math.max(MONO.min, tot[r] * MONO.share)) now[r] = bk;
    }
    var changed = false;
    for (r in MONO) if (MONO[r] && MONO[r].fx && old[r] !== now[r]) {
      changed = true;
      if (now[r] != null) emit({ type: 'monopoly', civ: now[r], r: r, text: Nm(civ(now[r])) + ' now hold a monopoly on ' + R.SPECIALS[r].name + ' (' + MONO[r].desc.replace(/\.$/, '') + ').', you: 'You hold a monopoly on ' + R.SPECIALS[r].name + ': ' + MONO[r].desc });
      if (old[r] != null && civ(old[r]).alive) emit({ type: 'monopoly', civ: old[r], r: r, lost: true, text: Nm(civ(old[r])) + ' lost their monopoly on ' + R.SPECIALS[r].name + '.', you: 'You lost your monopoly on ' + R.SPECIALS[r].name + '.' });
    }
    S.mono = now; S.monoTot = tot; S.monoBy = by;
    if (changed) fxChanged();
  }
  function monopolyFx(o, cid) { if (S.mono) for (var r in S.mono) if (S.mono[r] === cid && MONO[r] && MONO[r].fx) fxMerge(o, MONO[r].fx); }

  /* ---------- migration ---------- */
  var MIG = R.MIGRATION;
  function appeal(c) {
    var y = cityYield(c), h = happiness(c, y);
    return h.happy - h.unhappy + Math.max(-4, Math.min(4, y.surplus / 2)) + (c.b.palace ? 1 : 0) + Math.min(3, (c.cul || 0) / 400) - (h.disorder ? 4 : 0) - (y.surplus < 0 ? 4 : 0);
  }
  function migrationTick() {
    if (S.turn % MIG.every) return;
    var moves = 0;
    S.cities.slice().forEach(function (c) {
      if (moves >= 8 || c.size < MIG.minSize || S.turn - (c.migAt || -99) < MIG.gap) return;
      var cv = civ(c.civ); if (!isNation(cv)) return;
      var y = cityYield(c), h = happiness(c, y);
      if (!(h.disorder || c.riot || y.surplus < 0) || Math.random() > MIG.chance) return;
      var a0 = appeal(c), best = null, bs = -1e9;
      S.cities.forEach(function (k) {
        if (k === c || k.size >= sizeCap(k) || dist(k.x, k.y, c.x, c.y) > MIG.range) return;
        var kc = civ(k.civ); if (!isNation(kc)) return;
        var foreign = k.civ !== c.civ;
        if (foreign && (atWar(k.civ, c.civ) || !kc.met[c.civ] || Math.random() > MIG.foreign)) return;
        var ky = cityYield(k); if (ky.surplus < 2 || happiness(k, ky).disorder) return;
        var s0 = appeal(k) - dist(k.x, k.y, c.x, c.y) * 0.2 - (foreign ? 1.5 : 0);
        if (s0 >= a0 + 3 && s0 > bs) { bs = s0; best = k; }
      });
      if (!best) return;
      c.size--; assign(c); best.size++; assign(best); c.migAt = best.migAt = S.turn; moves++;
      var foreign = best.civ !== c.civ;
      if (foreign) { best.strain = S.turn + 3; adjAtt(c.civ, best.civ, -2); }
      emit({ type: 'migration', civ: c.civ, other: best.civ, foreign: foreign, x: best.x, y: best.y, city: best.id,
             text: 'Unhappy with life in ' + c.name + ', people left for ' + best.name + (foreign ? ' (' + civ(best.civ).name + ')' : '') + '.', quiet: !(cv.human || civ(best.civ).human) });
    });
  }

  /* ---------- archaeology ----------
     S.digs = { tile index: { k: 'battle' | 'ruins' | 'camp' | 'village' | 'ancient', t: turn, a, b (civs), n: place name } } */
  var DG = R.DIGS;
  function nearName(x, y) { var best = null, bd = 1e9; S.cities.forEach(function (c) { var d = dist(c.x, c.y, x, y); if (d < bd) { bd = d; best = c; } }); return best && bd <= 8 ? best.name : null; }
  function addDig(x, y, k, a, b) {
    if (!inb(x, y) || isWater(x, y)) return;
    S.digs = S.digs || {}; var i = idx(x, y); if (S.digs[i]) return;
    S.digs[i] = { k: k, t: S.turn, a: a, b: b, n: nearName(x, y) };
    var keys = Object.keys(S.digs); if (keys.length > DG.max) delete S.digs[keys[0]];
  }
  function placeAncientDigs(r) {
    var land = []; for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].t !== 'ocean' && S.tiles[i].t !== 'glacier') land.push(i);
    var n = Math.round(land.length / 100 * DG.ancient);
    for (var k = 0; k < n; k++) { var j = land[Math.floor(r() * land.length)]; addDig(xOf(j), yOf(j), 'ancient'); }
  }
  function digAt(x, y) { return S.digs && S.digs[idx(x, y)] || null; }
  function canSeeDigs(cid) { return knows(civ(cid), 'archaeology'); }
  var DIG_TITLE = {
    battle: function (d) { return 'Relics of ' + (d.n ? 'the Battle of ' + d.n : 'a Forgotten Battle') + ', ' + yearOf(d.t); },
    ruins: function (d) { return 'Treasures of Ruined ' + (d.n || 'City') + ', ' + yearOf(d.t); },
    camp: function (d) { return 'Barbarian Trophies' + (d.n ? ' from near ' + d.n : '') + ', ' + yearOf(d.t); },
    village: function (d) { return 'Tribal Carvings' + (d.n ? ' from near ' + d.n : '') + ', ' + yearOf(d.t); },
    ancient: function (d) { var pl = d.x != null ? placeNear(d.x, d.y) : null; return ['Ancient Pottery Shards', 'A Bronze Age Hoard', 'Bones of a Lost People', 'Stone Tablets in an Unknown Script', 'A Buried Chariot', 'A Gold Funeral Mask'][(d.t * 7 + (d.n || '').length) % 6] + (pl ? ' from ' + pl.replace(/^The /, 'the ') : ''); }
  };
  /* the archaeologist u digs up the site it stands on; the artifact goes to the nearest of its nation's cities with room */
  function excavate(u) {
    if (U[u.type].kind !== 'archaeologist') return { err: 'Only Archaeologists can excavate.' };
    var d = digAt(u.x, u.y); if (!d) return { err: 'There is no dig site here.' };
    var own = tileOwner(u.x, u.y);
    if (own >= 0 && own !== u.civ && atWar(own, u.civ)) return { err: 'You cannot dig in the land of a nation you are at war with.' };
    var room = citiesOf(u.civ).filter(function (c) { return workRoom(c, 'artifact'); }).sort(function (a, b) { return dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y); })[0];
    if (!room) return { err: 'None of your cities has room for an artifact. Build a Museum (2 slots); a Palace or Theater Square can also hold one.' };
    delete S.digs[idx(u.x, u.y)];
    S.works = S.works || []; S.wkN = (S.wkN || 0) + 1;
    var w = { id: S.wkN, k: 'artifact', title: (d.x = u.x, d.y = u.y, DIG_TITLE[d.k](d)), by: 'Excavated by the ' + civ(u.civ).name, civ: u.civ, t: S.turn, c: room.id };
    w.era = eraOf(civ(u.civ)); S.works.push(w);
    if (own >= 0 && own !== u.civ && isNation(civ(own))) { adjAtt(own, u.civ, -8); grieve(own, u.civ, 5, 'dug up their history'); }
    u.digs = (u.digs == null ? U[u.type].digs : u.digs) - 1; u.mv = 0;
    moment(u.civ, 'work', 1, 'Excavated ' + w.title);
    emit({ type: 'artifact', civ: u.civ, text: 'Archaeologists of the ' + civ(u.civ).name + ' unearthed ' + w.title + '.', you: 'Your archaeologists unearthed “' + w.title + '”. It is displayed in ' + room.name + '.', x: u.x, y: u.y, quiet: !civ(u.civ).human });
    if (u.digs <= 0) removeUnit(u);
    return { ok: true, work: w, city: room };
  }

  /* ====================================================================================================
     The living world: espionage, deals over time, corporations, great disasters, civil war, city focus,
     leader succession and the world news.
     ==================================================================================================== */
  function opt(k) { return !S.opts || S.opts[k] !== false; }

  /* ---------- espionage ----------
     cv.agents = [{ id, city, m: mission, p: progress, rank, name }]: spies stationed in cities (their own or foreign). */
  var SPY = R.SPY, SPY_NAMES = ['Falcon', 'Shadow', 'Lantern', 'Whisper', 'Raven', 'Mantis', 'Ember', 'Jackal', 'Lotus', 'Cipher', 'Sparrow', 'Viper'];
  function agentsOf(cid) { return civ(cid).agents || (civ(cid).agents = []); }
  function agentsIn(c) { var out = []; S.civs.forEach(function (o) { (o.agents || []).forEach(function (a) { if (a.city === c.id) out.push({ civ: o.id, a: a }); }); }); return out; }
  /* station unit u as an agent in city c (a foreign city: a spy; your own city: a counter-agent) */
  function stationAgent(u, c) {
    if (!opt('spy')) return { err: 'Espionage is switched off for this game.' };
    if (U[u.type].kind !== 'diplomat') return { err: 'Only Diplomats and Spies can be stationed.' };
    var cv = civ(u.civ);
    if (agentsOf(u.civ).some(function (a) { return a.city === c.id; })) return { err: 'You already have an agent in ' + c.name + '.' };
    var a = { id: (S.agN = (S.agN || 0) + 1), city: c.id, m: c.civ === u.civ ? 'counter' : 'intel', p: 0, rank: U[u.type].spy ? 1 : 0, name: SPY_NAMES[(S.agN * 7) % SPY_NAMES.length] };
    agentsOf(u.civ).push(a); removeUnit(u);
    if (c.civ !== u.civ) { cv.met[c.civ] = 1; civ(c.civ).met[u.civ] = 1; }
    return { ok: true, agent: a, text: 'Agent ' + a.name + ' is now ' + (c.civ === u.civ ? 'watching for enemy spies in ' : 'working undercover in ') + c.name + '.' };
  }
  /* the reason mission m cannot be run in city c, or null */
  function missionBar(m, c) {
    var M = SPY.MISSIONS[m]; if (!M || !c) return 'No such mission.';
    if (M.cs && !isCS(c.civ)) return 'Only in a city-state.';
    if (M.nation && !isNation(civ(c.civ))) return 'Only in a nation\u2019s city.';
    if (!M.cs && isCS(c.civ) && m !== 'intel') return 'Not in a city-state: try staging a coup.';
    return null;
  }
  function setMission(cid, aid, m) {
    var a = agentsOf(cid).filter(function (x) { return x.id === aid; })[0]; if (!a || !SPY.MISSIONS[m] && m !== 'counter') return false;
    var c = cityById(a.city); if (!c) return false;
    if (m !== 'counter' && missionBar(m, c)) return false;
    if (m === 'counter' ? c.civ !== cid : c.civ === cid) return false;
    a.m = m; a.p = 0; if (m !== 'counter') doubleWarn(cid, c.civ, m, c); return true;
  }
  function recallAgent(cid, aid) {
    var list = agentsOf(cid), a = list.filter(function (x) { return x.id === aid; })[0]; if (!a) return null;
    civ(cid).agents = list.filter(function (x) { return x !== a; });
    var home = citiesOf(cid).filter(function (k) { return k.b.palace; })[0] || citiesOf(cid)[0];
    if (home) { var u = addUnit(cid, ownU(cid, 'spy') && knows(civ(cid), U.spy.tech) ? 'spy' : 'diplomat', home.x, home.y); u.mv = 0; return u; }
    return null;
  }
  function missionChance(cid, a, c) {
    var M = SPY.MISSIONS[a.m]; if (!M) return 0;
    var p = M.chance + a.rank * SPY.rankBonus;
    // counter-agents nearby
    S.civs.forEach(function (o) { if (o.id !== c.civ) return; (o.agents || []).forEach(function (g) { var gc = cityById(g.city); if (g.m === 'counter' && gc && gc.civ === o.id && dist(gc.x, gc.y, c.x, c.y) <= SPY.counterRange) p -= SPY.counter + g.rank * 0.05; }); });
    if (c.b.palace) p -= 0.1;
    if (fx(c.civ).secretPolice) p -= 0.2;
    if (hasB(c, 'police')) p -= 0.15;
    if (doubleOf(c.civ, cid)) p -= DA.cut;                                          // a double agent betrays the plan
    return Math.max(0.05, Math.min(0.95, p));
  }
  function spyTick() {
    if (!opt('spy')) return;
    S.civs.forEach(function (cv) {
      if (!cv.alive || !cv.agents || !cv.agents.length) return;
      cv.agents = cv.agents.filter(function (a) {
        var c = cityById(a.city); if (!c) return false;
        if (c.civ === cv.id && a.m !== 'counter') a.m = 'counter';
        var M = SPY.MISSIONS[a.m]; if (!M || !M.turns) return true;
        if (++a.p < Math.ceil(M.turns * (fx(cv.id).spyFast ? 0.75 : 1))) return true;
        a.p = 0;
        var ok = Math.random() < missionChance(cv.id, a, c), owner = civ(c.civ), text;
        if (ok) {
          if (a.m === 'steal') { var l = techsOnlyA(c.civ, cv.id); if (l.length) { var t = l[Math.floor(Math.random() * l.length)]; giveTech(c.civ, cv.id, t); text = 'stole the secret of ' + TECH[t].name + ' from ' + c.name; } else text = 'found nothing new to steal in ' + c.name; }
          else if (a.m === 'sabotage') { var lost = c.shields; c.shields = 0; text = 'sabotaged production in ' + c.name + ' (' + lost + ' shields lost)'; }
          else if (a.m === 'unrest') { c.loy = Math.max(0, (c.loy == null ? 100 : c.loy) - 25); if (Math.random() < 0.5) c.riot = Math.max(c.riot || 0, 1); text = 'stirred up unrest in ' + c.name; }
          else if (a.m === 'assassin') { var gp = greatNear(c); if (gp) { text = 'assassinated ' + (gp.nick ? gp.nick + ', ' : '') + 'a ' + U[gp.type].name + ' of the ' + owner.name + ', near ' + c.name; removeUnit(gp); } else text = 'found no great person to strike near ' + c.name; }
          else if (a.m === 'artheft') { text = stealWork(cv.id, c); }
          else if (a.m === 'coup') { text = stageCoup(cv.id, owner); }
          else if (a.m === 'wonder') { if (B[c.build] && B[c.build].wonder) { c.shields = Math.floor(c.shields / 2); text = 'set back the ' + B[c.build].name + ' in ' + c.name; } else text = 'found no wonder being built in ' + c.name; }
          a.rank = Math.min(3, a.rank + 1); a.m = 'intel';
          emit({ type: 'spy', civ: cv.id, other: c.civ, ok: true, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: 'Agent ' + a.name + ' ' + text + '.' });
          if (owner.human && Math.random() < 0.5) emit({ type: 'spy', civ: c.civ, other: cv.id, victim: true, x: c.x, y: c.y, city: c.id, text: 'Foreign agents ' + text.replace(/ from .*| in .*/, '') + ' in ' + c.name + '. We do not know who sent them.' });
          return true;
        }
        // failure: caught or escaped
        var caught = Math.random() < 0.6;
        if (caught) { incident(c.civ, cv.id, SPY.caughtGrievance * (M.caught || 1));
          if (isNation(owner) && !doubleOf(owner.id, cv.id)) {
            if (owner.human) emit({ type: 'spycaught', civ: owner.id, other: cv.id, agent: a.name, x: c.x, y: c.y, city: c.id, text: 'Agent ' + a.name + ' of the ' + cv.name + ' was caught in ' + c.name + '.' });
            else if (Math.random() < DA.ai) turnAgent(owner.id, cv.id, a.name);
          } emit({ type: 'spy', civ: cv.id, other: c.civ, ok: false, caught: true, x: c.x, y: c.y, city: c.id, quiet: !cv.human && !owner.human, text: 'Agent ' + a.name + ' of the ' + cv.name + ' was caught in ' + c.name + ' by the ' + owner.name + '.' }); return false; }
        emit({ type: 'spy', civ: cv.id, other: c.civ, ok: false, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: 'Agent ' + a.name + ' failed in ' + c.name + ' but escaped notice.' });
        a.m = 'intel'; return true;
      });
    });
  }
  /* the great person an assassin would strike: the owner's, within 4 tiles of the city */
  function greatNear(c) {
    var best = null, bd = 99;
    S.units.forEach(function (u) { if (u.civ !== c.civ) return; var k = U[u.type].kind; if (k !== 'great' && !U[u.type].admiral) return; var d = dist(u.x, u.y, c.x, c.y); if (d <= 4 && d < bd) { bd = d; best = u; } });
    return best;
  }
  /* carry a work from city c to a city of cid's with room for it */
  function stealWork(cid, c) {
    var ws = (S.works || []).filter(function (w) { return w.c === c.id; });
    if (!ws.length) return 'found no great work to steal in ' + c.name;
    var w = ws.sort(function (a, b) { return (b.real ? 1 : 0) - (a.real ? 1 : 0); })[0];
    var home = citiesOf(cid).filter(function (k) { return workRoom(k, w.k); })[0];
    if (!home) return 'could have stolen \u201c' + w.title + '\u201d from ' + c.name + ', but your cities have no room for it';
    w.c = home.id; w.stolen = S.turn; w.from = c.civ;
    return 'stole \u201c' + w.title + '\u201d from ' + c.name + ' and brought it to ' + home.name;
  }
  /* a coup in a city-state: you become its ally, and the old ally loses most of its influence */
  function stageCoup(cid, cs) {
    var old = cs.csAlly != null && cs.csAlly >= 0 ? cs.csAlly : -1;
    if (old === cid) return 'found ' + cs.name + ' already loyal to you';
    var top = 0; for (var k in cs.inf || {}) top = Math.max(top, cs.inf[k]);
    if (old >= 0) addInf(cs, old, -Math.max(30, Math.round((cs.inf[old] || 0) * 0.6)));
    addInf(cs, cid, Math.max(R.CS.ally + 10, top + 10) - ((cs.inf || {})[cid] || 0));
    if (old >= 0) grieve(old, cid, 10, 'overthrew their friends in ' + cs.name, true);
    return 'staged a coup in ' + cs.name + (old >= 0 ? ', overthrowing the friends of the ' + civ(old).name : '');
  }
  function rigVotes(cid) { if (!opt('spy')) return 0; return (civ(cid).agents || []).filter(function (a) { var c = cityById(a.city); return a.m === 'rig' && c && c.civ !== cid; }).length; }
  /* what an agent sees: a quick report on the city */
  function agentReport(cid, a) {
    var c = cityById(a.city); if (!c) return null; var o = civ(c.civ), y = cityYield(c);
    return { city: c.name, civ: o.name, size: c.size, build: c.build ? itemName(c.build) : 'nothing', shields: c.shields, prod: y.p, research: o.research ? TECH[o.research].name : 'nothing', gold: o.gold, units: unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ; }).length, chance: Math.round(missionChance(cid, a, c) * 100) };
  }

