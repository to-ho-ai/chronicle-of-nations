  /* ---------- promotions and Great Generals ---------- */
  function choosePromotions(u) {
    var ut = U[u.type], k = ut.kind, defender = ut.d > ut.a;
    for (var guard = 0; guard < 12 && Engine.promoPending(u); guard++) {
      var ch = Engine.promoChoices(u); if (!ch.length) return;
      var sc = function (p) {
        var v = Math.random();
        if (p === 'veteran') v += 5;
        if (/^combat/.test(p)) v += 2;
        if (defender && /garrison|drill/.test(p)) v += 2.5;
        if (!defender && /shock|raider/.test(p)) v += 2.5;
        if (k === 'siege' && /raider/.test(p)) v += 3;
        if (p === 'blitz' || p === 'mobility') v += 2.2;
        if (p === 'medic' || p === 'march') v += 1.2;
        if (p === 'ambush') v += 1.5;
        if (p === 'gunnery' && ut.a >= ut.d) v += 2;
        if (p === 'amphibious') v -= 1;
        return v;
      };
      var sv = {}; ch.forEach(function (p) { sv[p] = sc(p); });
      ch.sort(function (a, b) { return sv[b] - sv[a]; });
      Engine.promote(u, ch[0]);
    }
  }
  function nearestOwnCity(cv, u) {
    var best = null, bd = 1e9, cu = compOf(u.x, u.y);
    Engine.citiesOf(cv.id).forEach(function (c) { var d = Engine.dist(c.x, c.y, u.x, u.y); if (compOf(c.x, c.y) === cu && d < bd) { bd = d; best = c; } });
    return best;
  }
  /* a Great General goes with the biggest body of our land troops, nearest the enemy when at war, and may build a citadel on the border */
  function generalTurn(u, cv) {
    var foes = wars(cv), s = S();
    if (foes.length && Engine.canCitadel(u) && Math.random() < 0.35 &&
        s.units.some(function (v) { return foes.indexOf(v.civ) >= 0 && Engine.dist(v.x, v.y, u.x, u.y) <= 3; })) { Engine.greatAct(u, 'citadel'); return; }
    if (!foes.length && Math.random() < 0.01) { var a0 = Engine.greatActs(u); if (a0.indexOf('school') >= 0) { Engine.greatAct(u, 'school'); return; } }
    var mine = s.units.filter(function (v) { return v.civ === cv.id && !v.on && Engine.isMil(v) && Engine.unitDom(v) === 'land'; });
    var enemies = foes.length ? s.units.filter(function (v) { return foes.indexOf(v.civ) >= 0 && Engine.isMil(v); }) : [];
    var best = null, bs = -1e9, cu = compOf(u.x, u.y);
    mine.forEach(function (v) {
      var d = Engine.dist(v.x, v.y, u.x, u.y); if (d > 14 || compOf(v.x, v.y) !== cu) return;
      var n = 0; mine.forEach(function (w) { if (Engine.dist(w.x, w.y, v.x, v.y) <= 2) n++; });
      var front = enemies.some(function (e) { return Engine.dist(e.x, e.y, v.x, v.y) <= 5; }) ? 4 : 0;
      var danger = enemies.some(function (e) { return Engine.dist(e.x, e.y, v.x, v.y) <= 1; }) ? -6 : 0;
      var s0 = n * 3 + front + danger - d * 0.3 + (Engine.cityAt(v.x, v.y) ? 1 : 0);
      if (s0 > bs) { bs = s0; best = v; }
    });
    if (!best) { var home = nearestOwnCity(cv, u); if (home && (home.x !== u.x || home.y !== u.y)) { u.path = Engine.findPath(u, home.x, home.y); if (u.path) Engine.followPath(u); } return; }
    if (best.x === u.x && best.y === u.y) { u.fort = 1; return; }
    u.path = Engine.findPath(u, best.x, best.y, 2000);
    if (u.path) Engine.followPath(u);
  }

  /* ---------- governors ---------- */
  var GOV_FLAVOR = { steward: 'expand', treasurer: 'trade', marshal: 'war', scholar: 'science', cleric: 'faith', architect: 'wonder', envoy: 'loyal' };
  function govCityFor(cv, k) {
    var cs = Engine.citiesOf(cv.id), taken = {};
    for (var o in (cv.gvr || {})) if (o !== k && cv.gvr[o].c >= 0) taken[cv.gvr[o].c] = 1;
    var foes = wars(cv), best = null, bs = -1e9;
    cs.forEach(function (c) {
      if (taken[c.id]) return;
      var y = Engine.cityYield(c), v = 0;
      if (k === 'steward') v = y.surplus * 2 + c.size;
      else if (k === 'treasurer') v = y.t + (c.routes || []).length * 3;
      else if (k === 'scholar') v = y.sci;
      else if (k === 'architect') v = y.p + (B[c.build] && B[c.build].wonder ? 15 : 0);
      else if (k === 'cleric') v = Engine.faithYield(c) * 2 + (cv.rel != null && S().rels[cv.rel] && S().rels[cv.rel].holy === c.id ? 20 : 0) + Engine.happiness(c).unhappy * 2;
      else if (k === 'marshal') { v = c.b.palace ? 5 : 0; S().units.forEach(function (u) { if (foes.indexOf(u.civ) >= 0 && Engine.isMil(u) && Engine.dist(u.x, u.y, c.x, c.y) <= 6) v += 3; }); v += c.size / 4; }
      else if (k === 'envoy') v = 100 - (c.loy == null ? 100 : c.loy) - (c.ld || 0) * 3 + (c.b.palace ? -20 : 0);
      if (v > bs) { bs = v; best = c; }
    });
    return best;
  }
  function governors(cv) {
    cv.gvr = cv.gvr || {};
    var keys = Object.keys(R.GOVERNORS), mine = Object.keys(cv.gvr), cs = Engine.citiesOf(cv.id);
    // spend titles: new governors while we have cities for them, then promotions
    for (var guard = 0; guard < 6 && cv.gtitles > 0; guard++) {
      var shaky = cs.some(function (c) { return (c.loy || 100) < 60; });
      var free = keys.filter(function (k) { return !cv.gvr[k]; });
      if (free.length && mine.length < Math.min(cs.length, 5)) {
        free.sort(function (a, b) { return (fl(cv, GOV_FLAVOR[b]) + (b === 'envoy' && shaky ? 8 : 0)) - (fl(cv, GOV_FLAVOR[a]) + (a === 'envoy' && shaky ? 8 : 0)) + (Math.random() - 0.5) * 3; });
        var c0 = govCityFor(cv, free[0]); if (!c0) break;
        if (Engine.appointGov(cv.id, free[0], c0.id).err) break;
        mine = Object.keys(cv.gvr); continue;
      }
      var opts = [];
      mine.forEach(function (k) { Object.keys(R.GOVERNORS[k].titles).forEach(function (t) { if (cv.gvr[k].t.indexOf(t) < 0) opts.push([k, t, fl(cv, GOV_FLAVOR[k]) + Math.random() * 4]); }); });
      if (!opts.length) break;
      opts.sort(function (a, b) { return b[2] - a[2]; });
      if (Engine.promoteGov(cv.id, opts[0][0], opts[0][1]).err) break;
    }
    // place governors without a city; the envoy goes where loyalty is weakest; the marshal goes to the front
    mine.forEach(function (k) {
      var g = cv.gvr[k];
      if (g.c < 0) { var c = govCityFor(cv, k); if (c) Engine.appointGov(cv.id, k, c.id); return; }
      if ((k === 'envoy' || k === 'marshal') && S().turn % 20 === cv.id % 20) {
        var c2 = govCityFor(cv, k), cur = Engine.cityById(g.c);
        if (c2 && cur && c2 !== cur && (k === 'envoy' ? (c2.loy || 100) < 50 && Engine.dist(c2.x, c2.y, cur.x, cur.y) > 9 : true)) Engine.appointGov(cv.id, k, c2.id);
      }
    });
  }

  /* ---------- ages: dedications and dark-age policies ---------- */
  var DED_FLAVOR = { monumentality: 'expand', inquiry: 'science', pen: 'wonder', arms: 'war', coinage: 'trade', evangel: 'faith' };
  function chooseDedications(cv) {
    var n = Engine.dedSlots(cv);
    var list = Object.keys(R.AGES.DEDICATIONS).map(function (d) {
      var v = fl(cv, DED_FLAVOR[d]) + Math.random() * 3;
      if (d === 'evangel' && cv.rel == null) v -= 5;
      if (d === 'arms' && wars(cv).length) v += 3;
      if (d === 'monumentality' && !hasSites(cv)) v -= 4;
      return [d, v];
    }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n).map(function (p) { return p[0]; });
    var dark = null;
    if (Engine.ageKind(cv) === 'dark') {
      var dv = { isolation: fl(cv, 'expand') - fl(cv, 'trade') / 2 + 4, barons: fl(cv, 'trade'), valour: fl(cv, 'war') + (wars(cv).length ? 3 : 0), monastic: fl(cv, 'science') };
      dark = Object.keys(dv).sort(function (a, b) { return dv[b] - dv[a]; })[0];
    }
    Engine.setDedications(cv.id, list, dark);
  }
  /* ---------- emergencies: join if we dislike or fear the target, or have a stake ---------- */
  function joinEmergency(cv, e) {
    var t = e.target, a = Engine.att(cv.id, t);
    if (Engine.allied(cv.id, t)) return false;
    var v = -a / 25 + (fl(cv, 'war') - 5) / 5 + (fl(cv, 'loyal') - 5) / 10;
    if (Engine.atWar(cv.id, t)) v += 2;
    if (e.victim >= 0 && Engine.allied(cv.id, e.victim)) v += 2;
    if (e.k === 'hegemony') v += 0.8;
    var near = Engine.citiesOf(cv.id).some(function (c) { return Engine.citiesOf(t).some(function (k) { return Engine.dist(c.x, c.y, k.x, k.y) <= 12; }); });
    if (!near) v -= 0.8;
    return v + (Math.random() - 0.5) > 0.5;
  }

  /* ---------- the World Congress: how a leader votes (above 0.5 yes, below -0.5 no) ---------- */
  function congressVote(cv, r) {
    var t = r.target, v = 0, me = cv.id, nations = S().civs.filter(function (o) { return o.alive && !o.cs && !o.barb; });
    switch (r.id) {
      case 'luxban': v = Engine.resOf(me)[t] ? -3 : 1; break;
      case 'embargo': v = t === me ? -10 : -Engine.att(me, t) / 15 - Engine.tradeLinks(me, t) * 1.5 - 0.3; break;
      case 'condemn': v = t === me ? -10 : -Engine.att(me, t) / 15 + (Engine.atWar(me, t) ? 3 : 0) - 0.3; break;
      case 'worldrel': {
        var rel = S().rels[t]; if (!rel) break;
        v = rel.founder === me ? 6 : Engine.mainRel(me) === t ? 2 : cv.rel != null ? -3 : 0; break;
      }
      case 'arms': {
        var avg = 0; nations.forEach(function (o) { avg += Engine.militaryPower(o.id); }); avg /= Math.max(1, nations.length);
        var ratio = Engine.militaryPower(me) / Math.max(1, avg);
        v = (ratio < 0.8 ? 1.5 : ratio > 1.3 ? -1.5 : 0) - (fl(cv, 'war') - 5) / 3; break;
      }
      case 'patronage': v = 0.3 + (fl(cv, 'wonder') - 5) / 4; break;
      case 'science': {
        var at = 0; nations.forEach(function (o) { at += Object.keys(o.techs).length; }); at /= Math.max(1, nations.length);
        v = (Object.keys(cv.techs).length < at ? 1.2 : -0.2) + (fl(cv, 'science') - 5) / 5; break;
      }
      case 'heritage': {
        var aw = 0; nations.forEach(function (o) { aw += Engine.wonderCount(o.id); }); aw /= Math.max(1, nations.length);
        v = (Engine.wonderCount(me) - aw) / 1.5 + (fl(cv, 'wonder') - 5) / 5; break;
      }
      case 'urban': v = 0.8 + (fl(cv, 'expand') - 5) / 6; break;
      case 'mercs': v = (wars(cv).length ? 1.2 : -0.3) + (fl(cv, 'war') - 5) / 4; break;
      case 'seas': { var cst = Engine.citiesOf(me).filter(function (c) { return Engine.coastal(c); }).length; v = cst / Math.max(1, Engine.citiesOf(me).length) * 2 - 0.4 + (fl(cv, 'navy') - 5) / 5; break; }
      case 'ceasefire': {
        var avg2 = 0; nations.forEach(function (o) { avg2 += Engine.militaryPower(o.id); }); avg2 /= Math.max(1, nations.length);
        v = (Engine.militaryPower(me) / Math.max(1, avg2) < 0.9 ? 1.5 : -0.5) - (fl(cv, 'war') - 5) / 2.5 + (cv.wp ? -2 : 0); break;
      }
      case 'relief': {
        var rk = nations.slice().sort(function (p, q) { return q.gold - p.gold; }).indexOf(cv);
        v = rk < 3 ? -1.5 : rk >= nations.length - 3 ? 2 : 0.2; break;
      }
      case 'climate': {
        var pol = 0, risk = 0; Engine.citiesOf(me).forEach(function (c) { pol += Engine.pollutionChance(c); var fr = Engine.cityFloodRisk(c); risk += fr[1] + fr[2] + fr[3] + (fr.center ? 3 : 0); });
        v = (pol > 20 ? -2 : 1) + Math.min(3, risk / 6) + Engine.climateStage() * 0.3; break;
      }
    }
    if (r.by === me) v += 3;
    else if (r.by != null && cv.met[r.by]) v += Engine.att(me, r.by) / 50;
    return v + (Math.random() - 0.5) * 0.6;
  }

  /* ---------- policy cards ---------- */
  function polScore(cv, id) {
    var s = S(), war = wars(cv).length > 0, cs = Engine.citiesOf(cv.id), n = cs.length;
    var coastN = cs.filter(function (c) { return Engine.coastal(c); }).length, routes = 0;
    cs.forEach(function (c) { routes += (c.routes || []).length; });
    var met = s.civs.filter(function (o) { return o.cs && o.alive && cv.met[o.id]; }).length;
    var building = cs.some(function (c) { return B[c.build] && B[c.build].wonder; });
    var v = {
      drill: war ? 6 : 2 + cv.aggr * 3, garrison: war ? 5 : 2, naval: coastN > n / 2 ? 3 + (war ? 2 : 0) : 1, levies: 1 + n * 0.4,
      medics: war ? 5 : 1, professional: 2 + (war ? 2 : 0), wareconomy: war ? 7 : 1 + cv.aggr * 2, totalwar: war ? 7 : 1 + cv.aggr * 2,
      granary: 1 + n * 0.8, godking: building ? 5 : 1.5, colonies: n < 6 && hasSites(cv) ? 5 : 0.5, craftsmen: 1 + n * 0.8,
      caravans: 1 + routes * 1.2, scholasticism: 1 + n * 0.6, mercantilism: 2 + n * 0.5, freemarket: 1 + n * 1.2, fiveyear: 1 + n * 1.1,
      faith: 1 + cs.filter(function (c) { return Engine.hasB(c, 'temple'); }).length * 0.5, patronage: met ? 1 + met * 0.6 : 0, diplomacy: met ? 1 + met * 0.5 : 0,
      meritocracy: n > 6 ? 2 + (n - 6) * 0.6 : 0.5, bread: 1 + n * 0.9, aesthetics: 1 + n * 0.5, arts: 3, propaganda: war && Engine.govOf(cv).weary ? 6 : 0.5,
      censorship: 0.8 + n * 0.5 - fl(cv, 'science') * 0.15, welfare: cv.lastNet > n * 3 ? 1 + n * 0.8 : 0.3, secretpolice: 1 + (cs.some(function (c) { return c.riot; }) ? 3 : 0),
      tariffs: 1 + routes * 0.9 - fl(cv, 'trade') * 0.1, rationing: war ? 4 : 0.2, autarky: Engine.nLux(cv.id) < 2 ? 2 + n * 0.3 : 0.5
    }[id];
    var P = R.POLICIES[id], lean = P.slot === 'military' ? flm(cv, 'war', 0.06) : 1;
    if (id === 'naval') lean = flm(cv, 'navy', 0.08); if (id === 'caravans' || id === 'mercantilism' || id === 'freemarket') lean = flm(cv, 'trade', 0.06);
    if (id === 'faith') lean = flm(cv, 'faith', 0.08); if (id === 'godking' || id === 'aesthetics' || id === 'arts') lean = flm(cv, 'wonder', 0.06);
    if (id === 'scholasticism') lean = flm(cv, 'science', 0.08); if (id === 'colonies') lean = flm(cv, 'expand', 0.08); if (id === 'patronage' || id === 'diplomacy') lean = flm(cv, 'loyal', 0.05);
    return (v || 1) * lean + Math.random() * 0.5;
  }
  function choosePolicies(cv) {
    if (!Engine.polCanChange(cv) || !(cv.polFree || S().turn % 15 === cv.id % 15 || cv.pol == null)) return;
    var sl = Engine.polSlots(cv), avail = Engine.polAvailable(cv), set = {};
    Object.keys(R.POLICY_KINDS).forEach(function (k) {
      set[k] = avail.filter(function (id) { return R.POLICIES[id].slot === k; })
        .map(function (id) { return [id, polScore(cv, id) + (((cv.pol || {})[k] || []).indexOf(id) >= 0 ? 1 : 0)]; })   // a little loyalty to cards in play
        .sort(function (a, b) { return b[1] - a[1]; }).slice(0, sl[k]).map(function (p) { return p[0]; });
    });
    Engine.setPolicies(cv.id, set);
    cv.polFree = 0;
  }

