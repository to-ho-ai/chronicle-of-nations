  /* ---------- research ---------- */
  /* the cost of the next technology. Costs follow a curve tuned for a tree of R.TECH_COST.ref technologies; a tree
     with more of them spreads that same total research over more steps, so new branches (or a mod's) do not make
     the whole game longer. */
  function techCost(cv) {
    var k = R.TECH_COST || { base: 16, per: 10, sq: 1.95 }, sc = (k.ref || R.TECHS.length) / R.TECHS.length, n = Object.keys(cv.techs).length * sc;
    return Math.round((k.base + k.per * n + k.sq * n * n) * sc * maxTurns() / R.MAX_TURNS * (R.BOOST ? R.BOOST.costMul || 1 : 1));
  }
  function canResearch(cv, id) { var t = TECH[id]; return !cv.techs[id] && t.req.every(function (r) { return cv.techs[r]; }); }
  function researchOptions(cv) { return R.TECHS.filter(function (t) { return canResearch(cv, t.id); }).map(function (t) { return t.id; }); }
  function setResearch(cv, id) { if (canResearch(cv, id)) cv.research = id; }
  /* every technology still needed for `goal`, in an order that can be researched (prerequisites first) */
  function techPath(cv, goal) {
    var out = [], seen = {};
    (function need(id) { if (seen[id] || cv.techs[id]) return; seen[id] = 1; TECH[id].req.forEach(need); out.push(id); })(goal);
    return out;
  }
  /* set a research goal: research heads toward it, one step at a time */
  function setGoal(cv, goal) {
    if (!goal || cv.techs[goal]) { cv.goal = null; return; }
    cv.goal = goal;
    var p = techPath(cv, goal);
    if (!cv.research || p.indexOf(cv.research) < 0) { var nx = p.filter(function (t) { return canResearch(cv, t); })[0]; if (nx) cv.research = nx; }
  }
  function unlocks(id, cid) {
    var out = [], nm = cid != null && S.civs[cid] ? S.civs[cid].name : null;
    for (var k in U) if (U[k].tech === id && (U[k].civ ? uniqName(nm, k) : cid == null || ownU(cid, k) === k)) out.push(U[k].name);
    for (k in B) if (B[k].tech === id && (B[k].civ ? uniqName(nm, k) : cid == null || ownB(cid, k) === k)) out.push(B[k].name);
    for (k in R.IMPROVE) if (R.IMPROVE[k].tech === id) out.push(R.IMPROVE[k].name);
    for (k in R.GOVS) if (R.GOVS[k].tech === id) out.push(R.GOVS[k].name);
    return out;
  }

  /* everything a technology gives, grouped, as nation cid would get it (its own unique units and buildings) */
  function techInfo(id, cid) {
    var nm = cid != null && S.civs[cid] ? S.civs[cid].name : null, o = { units: [], buildings: [], wonders: [], districts: [], govs: [], policies: [], improve: [], reveals: [], obsoletes: [], leadsTo: [] };
    o.desc = (R.TECH_DESC || {})[id] || '';
    o.bonus = R.TECH_BONUS && R.TECH_BONUS[id] ? R.TECH_BONUS[id].desc : '';
    o.notes = R.TECH_NOTES && R.TECH_NOTES[id] || '';
    for (var k in U) {
      var u = U[k]; if (u.tech !== id || (u.civ ? !uniqName(nm, k) : cid != null && ownU(cid, k) !== k)) continue;
      o.units.push({ id: k, name: u.name, a: u.a, d: u.d, m: u.m, kind: u.kind, res: u.res, uniq: !!u.civ });
      for (var j in U) if (U[j].up === k || (u.replaces && U[j].up === u.replaces)) if (!U[j].civ || uniqName(nm, j)) o.obsoletes.push(U[j].name);
    }
    for (k in B) {
      var b = B[k]; if (b.tech !== id || (b.civ ? !uniqName(nm, k) : cid != null && ownB(cid, k) !== k)) continue;
      var row = { id: k, name: b.name, desc: b.desc || '', res: b.res, uniq: !!b.civ };
      (b.wonder ? o.wonders : b.district ? o.districts : o.buildings).push(row);
    }
    for (k in R.GOVS) if (R.GOVS[k].tech === id) o.govs.push({ name: R.GOVS[k].name, desc: R.GOVS[k].desc });
    for (k in R.POLICIES) if (R.POLICIES[k].tech === id) o.policies.push({ name: R.POLICIES[k].name, slot: R.POLICIES[k].slot, desc: R.POLICIES[k].desc });
    for (k in R.IMPROVE) if (R.IMPROVE[k].tech === id) o.improve.push({ name: R.IMPROVE[k].name, desc: R.IMPROVE[k].desc || '' });
    for (k in R.SPECIALS) if (R.SPECIALS[k].reveal === id) o.reveals.push(R.SPECIALS[k].name);
    R.TECHS.forEach(function (t) { if (t.req.indexOf(id) >= 0) o.leadsTo.push(t.name); });
    return o;
  }
  /* ---------- turn processing ---------- */
  function civEndTurn(cv) {
    var sci = 0, gold = 0, cs = citiesOf(cv.id), csb = csBonus(cv.id);
    cs.forEach(function (c) {
      if (!cv.human || c.autoOrder) fixOrder(c); else assign(c);
      var y = cityYield(c), hp = happiness(c, y);
      if (hp.disorder) {
        c.riot = (c.riot || 0) + 1;
        if (c.riot === 1) emit({ type: 'unrest', civ: cv.id, text: 'Civil disorder in ' + c.name + '! Production and trade have stopped.', x: c.x, y: c.y, city: c.id });
        if (y.surplus < 0) c.food += y.surplus;
        if (c.food < 0) c.food = 0;
        gold -= y.upkeep; c.bought = 0;
        return;
      }
      if (c.riot) { emit({ type: 'order', civ: cv.id, text: 'Order has been restored in ' + c.name + '.', x: c.x, y: c.y, city: c.id, quiet: !cv.human }); c.riot = 0; }
      var rat = fx(cv.id).ration && S.civs.some(function (o) { return o.alive && isNation(o) && o.id !== cv.id && atWar(cv.id, o.id); });
      if (rat) { if (c.food + y.surplus < growCost(c.size, c.civ)) c.food = Math.max(0, c.food + y.surplus); }   // Rationing: no famine, no growth
      else c.food += y.surplus;
      if (rat) {} else if (c.food >= growCost(c.size, c.civ)) {
        if (c.size < sizeCap(c)) {
          c.size++; c.food = bSum(c, 'granary') ? Math.floor(growCost(c.size - 1, c.civ) / 2) : 0; assign(c);
        } else {
          c.food = growCost(c.size, c.civ);
          if (c.capWarned !== c.size && cv.human) { c.capWarned = c.size; emit({ type: 'info', civ: cv.id, text: c.name + ' needs ' + (c.size >= 16 ? 'a Sewer System' : 'an Aqueduct') + ' to grow past size ' + c.size + '.', x: c.x, y: c.y, city: c.id }); }
        }
      } else if (c.food < 0) {
        if (c.size > 1) { c.size--; emit({ type: 'famine', civ: cv.id, text: 'Famine in ' + c.name + '! The city shrank.', x: c.x, y: c.y, city: c.id }); assign(c); }
        c.food = 0;
      }
      cityProduce(c, y);
      c.bought = 0;
      sci += y.sci; gold += y.gold - y.upkeep;
      pollute(c, y);
      var cu = cultureYield(c) + (c.b.palace ? csb.cult : 0), lv0 = cultureLevel(c);
      c.cul = (c.cul || 0) + cu; cv.culture = (cv.culture || 0) + cu;
      if (!cv.cs) cv.gpp = (cv.gpp || 0) + (cu / 2 + Object.keys(c.b).filter(function (k) { return B[k] && B[k].wonder; }).length + (c.ent || 0) * 0.5) * (1 + (fx(cv.id).gpMul || 0) + gvrF(c, 'gpPct'));
      var lv1 = cultureLevel(c);
      c.bp = (c.bp || 0) + cu;
      var bNeed = R.CULTURE.tileBase + R.CULTURE.tileGrow * (c.bt || 0);
      if (c.bp >= bNeed) { if (expandBorders(c, 1)) { c.bp -= bNeed; c.bt = (c.bt || 0) + 1; } else c.bp = bNeed; }
      if (lv1 > lv0) { expandBorders(c, R.CULTURE.levelTiles); if (lv1 >= 2) moment(c.civ, 'culture', AG.MOMENTS.culture, c.name + ' became ' + R.CULTURE.names[lv1]); if (cv.human) emit({ type: 'info', civ: cv.id, text: c.name + ' is now ' + R.CULTURE.names[lv1] + ': its borders grow.', x: c.x, y: c.y, city: c.id }); }
    });
    if ((cv.gpp || 0) >= gpNeed(cv)) bornGreat(cv);
    if (cv.golden > 0 && --cv.golden === 0) emit({ type: 'golden', civ: cv.id, text: 'The celebrations of the ' + cv.name + ' are over.', quiet: !cv.human });
    // per-turn wonder effects
    if (hasWonder(cv.id, 'greatlib')) {
      var cnt = {};
      S.civs.forEach(function (o) { if (o === cv || !o.alive || !isNation(o) || !cv.met[o.id]) return; for (var k in o.techs) if (!cv.techs[k] && TECH[k]) cnt[k] = (cnt[k] || 0) + 1; });
      var got = Object.keys(cnt).filter(function (k) { return cnt[k] >= 2; })[0];
      if (got) { cv.techs[got] = S.turn; fxChanged(); if (cv.research === got) cv.research = null; emit({ type: 'tech', civ: cv.id, tech: got, text: 'The Great Library taught the ' + cv.name + ' ' + TECH[got].name + '.', quiet: !cv.human }); }
    }
    if (hasWonder(cv.id, 'leonardo')) {
      var us0 = S.units.filter(function (u) { return u.civ === cv.id; });
      for (var li = 0; li < us0.length; li++) { var to = upgradeOf(us0[li]); if (to && !(isShip(us0[li]) && (U[to].cap || 0) < cargoOf(us0[li]).length)) { var fromN = U[us0[li].type].name; us0[li].type = to; us0[li].vet = 0; if (U[to].fuel) us0[li].fl = U[to].fuel; emit({ type: 'info', civ: cv.id, text: "Leonardo's Workshop upgraded " + fromN + ' to ' + U[to].name + '.', x: us0[li].x, y: us0[li].y, quiet: !cv.human }); break; } }
    }
    gold += csb.gold;      // mercantile city-states
    if (!cv.cs) gold += marketIncome(cv.id);      // surplus luxuries sold on the world market
    if (!cv.cs) {
      var fa = 0; cs.forEach(function (c) { fa += faithYield(c); });
      var myr = cv.rel != null ? S.rels[cv.rel] : null;
      if (myr && myr.founder === cv.id) {
        if (myr.fb === 'tithe') gold += myr.n || 0;
        if (myr.fb === 'pilgrimage') fa += 2 * (myr.nf || 0);
        if (myr.fb === 'holyland') fa += myr.n || 0;
        if (myr.fb === 'interfaith') sci += 2 * (myr.nf || 0);
        if (myr.fb === 'scripture') sci += myr.n || 0;
        if (myr.fb === 'worldchurch' && myr.n) { var cap1 = cs.filter(function (k) { return k.b.palace; })[0] || cs[0]; if (cap1) { cap1.cul = (cap1.cul || 0) + myr.n; cv.culture = (cv.culture || 0) + myr.n; } }
      }
      cv.faith = (cv.faith || 0) + fa; cv.lastFaith = fa;
      faithMilestones(cv);
    }
    var mil = S.units.filter(function (u) { return u.civ === cv.id; }).length;
    var free = cs.length * (govOf(cv).free + (fx(cv.id).unitFree || 0)) + 2;
    var unitCost = Math.max(0, mil - free);
    gold -= unitCost;
    cv.gold += gold; cv.lastNet = gold; cv.lastSci = sci;
    cv.beakers += sci;
    if (!cv.research) cv.research = cv.human ? null : AI.chooseTech(cv);
    if (cv.research && cv.beakers >= techNeed(cv)) {
      cv.beakers -= techNeed(cv);
      var t = cv.research, era0 = eraOf(cv); cv.techs[t] = S.turn; cv.research = null; fxChanged(); reignAdd(cv.id, 't');
      if (eraOf(cv) > era0) { cv.eraAt = cv.eraAt || {}; cv.eraAt[eraOf(cv)] = S.turn; }
      if (eraOf(cv) > era0 && cv.human) emit({ type: 'era', civ: cv.id, quiet: true, text: 'The ' + cv.name + ' entered the ' + R.ERAS[eraOf(cv)] + ' era with ' + TECH[t].name + '.' });
      emit({ type: 'tech', civ: cv.id, tech: t, text: (cv.human ? 'Your scholars' : 'The ' + cv.name) + ' discovered ' + TECH[t].name + '.', quiet: !cv.human });
      if (!cv.human) cv.research = AI.chooseTech(cv);
      else if (cv.goal) { if (cv.techs[cv.goal]) { emit({ type: 'info', civ: cv.id, text: 'Research goal reached: ' + TECH[cv.goal].name + '.' }); cv.goal = null; } else setGoal(cv, cv.goal); }
    }
    if (cv.imp) for (var ri in cv.imp) if (cv.imp[ri].until <= S.turn) { delete cv.imp[ri]; resChanged(); if (cv.human) emit({ type: 'info', civ: cv.id, text: 'Your ' + R.SPECIALS[ri].name + ' deal has ended.' }); }
    if (cv.ship && cv.ship.launched && !cv.ship.lost && !citiesOf(cv.id).some(function (k) { return k.b.palace; })) cv.ship.lost = 1;
    if (cv.gov === 'anarchy' && --cv.anarchy <= 0) {
      cv.gov = cv.nextGov || 'despotism'; polTrim(cv); cv.polFree = 1;
      emit({ type: 'gov', civ: cv.id, text: 'The ' + cv.name + ' have established ' + R.GOVS[cv.gov].name + '.', quiet: !cv.human });
    }
    if (cv.gold < 0) {
      // sell the costliest building, else disband a unit
      var sold = false;
      for (var i = 0; i < cs.length && !sold; i++) for (var b in cs[i].b) if (B[b] && B[b].up >= 2 && !B[b].wonder) {
        delete cs[i].b[b]; cv.gold += Math.floor(B[b].cost / 2); sold = true;
        emit({ type: 'info', civ: cv.id, text: 'Out of gold: ' + B[b].name + ' in ' + cs[i].name + ' was sold.', x: cs[i].x, y: cs[i].y });
        break;
      }
      if (!sold) {
        var us = S.units.filter(function (u) { return u.civ === cv.id && isMil(u) && !cityAt(u.x, u.y); });
        if (!us.length) us = S.units.filter(function (u) { return u.civ === cv.id && isMil(u); });
        if (us.length) { var dead = us[us.length - 1]; removeUnit(dead); emit({ type: 'info', civ: cv.id, text: 'Out of gold: a unit of ' + U[dead.type].name + ' was disbanded.', x: dead.x, y: dead.y }); }
      }
      cv.gold = Math.max(0, cv.gold);
    }
  }

  /* ---------- culture, borders, Great People, celebrations ---------- */
  function cultureYield(c) {
    var F = fx(c.civ), v = bSum(c, 'cult') + (c.b.palace ? R.CULTURE.palace : 0) + (F.cityCul || 0) + nwCulture(c) + (relB(c, 'choral') ? 2 : 0) + (relB(c, 'scriptoria') ? 1 : 0) + parkCulture(c) + memorialCulture(c) + (F.jungleCul ? jungleCulture(c) : 0);
    v += gvrF(c, 'cul') + (c.d ? districtYield(c).cul : 0);
    if (S.works && S.works.length) { worksIn(c).forEach(function (w) { v += WK[w.k].cul; }); v += themesIn(c).length * R.THEME.cul; }
    if (F.heritage) { v += nwCulture(c); for (var wk in c.b) if (B[wk] && B[wk].wonder) v += B[wk].cult || 0; }
    if (c.twin != null && cityById(c.twin)) v += TWN.cul;
    v += mshipCul(c);
    if (c.obeliskT != null && hasB(c, 'obelisk')) v += Math.min(6, 1 + Math.floor((S.turn - c.obeliskT) / 20));    // an obelisk grows in standing as it ages
    if (civ(c.civ).golden > 0) v = Math.round(v * 1.5);
    if (c.puppet) v = Math.round(v * (1 - OC.puppetCut));
    if (F.cultureMul) v = Math.max(0, Math.round(v * (1 + F.cultureMul)));
    return v;
  }
  function cultureLevel(c) { var L = R.CULTURE.levels, n = 0; for (var i = 0; i < L.length; i++) if ((c.cul || 0) >= L[i]) n = i; return n; }
  function borderR(c) { return R.CULTURE.radius[cultureLevel(c)]; }
  function civCulture(cid) { return civ(cid).culture || 0; }
  /* push the city's borders out to its culture radius: free tiles, and foreign tiles that sit outside their own
     city's working radius and under weaker culture */
  function expandBorders(c, n) {
    var r = borderR(c), lv = cultureLevel(c), list = [];
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
      var d = Math.max(Math.abs(dx), Math.abs(dy)); if (d > r) continue;
      var t = tile(X, Y);
      if (t.own === c.id) continue;
      if (!DIR8.some(function (q) { var a = X + q[0], b = Y + q[1]; return inb(a, b) && tile(a, b).own === c.id; })) continue;   // borders grow outward, tile by tile
      if (t.own < 0) { if (T[t.t].water && d > 2) continue; }
      else {
        var o = cmap[t.own]; if (!o || o.civ === c.civ) continue;
        var od = dist(o.x, o.y, X, Y); if (od <= 2) continue;
        if (!(lv * 2 - d > cultureLevel(o) * 2 - od + 1)) continue;
      }
      var v = -d * 3 + (t.res ? 4 : 0) + (t.nw ? 6 : 0) + (T[t.t].water ? -1 : 1) + (t.river ? 1 : 0) + (t.own >= 0 ? -1 : 0);
      list.push({ t: t, v: v });
    }
    list.sort(function (a, b) { return b.v - a.v; });
    var got = list.slice(0, n || 99);
    got.forEach(function (q) { q.t.own = c.id; });
    if (got.length) resChanged();
    return got.length > 0;
  }
  function gpNeed(cv) { return Math.round(R.GREAT.base * Math.pow(R.GREAT.growth, cv.gpn || 0)); }
  var GP_TYPES = { science: 'gscientist', culture: 'gartist', gold: 'gmerchant', production: 'gengineer', war: 'ggeneral' };
  function bornGreat(cv) {
    var cs = citiesOf(cv.id); if (!cs.length) return;
    var c = cs.slice().sort(function (a, b) { return cultureYield(b) - cultureYield(a) || b.size - a.size; })[0];
    var w = { science: 1 + bSum(c, 'sm') * 2, culture: 1 + cultureYield(c) / 4, gold: 1 + bSum(c, 'gm') * 2, production: 1 + bSum(c, 'pm') * 2 + (B[c.build] && B[c.build].wonder ? 1.5 : 0),
              war: 0 };      // Great Generals are born from battle (gainXp), not from the great-person pool
    var tot = 0, k; for (k in w) tot += w[k];
    var pick = Math.random() * tot, type = 'science';
    for (k in w) { pick -= w[k]; if (pick <= 0) { type = k; break; } }
    var gpt = GP_TYPES[type];
    if (type === 'culture') { var r0 = Math.random(); gpt = r0 < 0.34 ? 'gwriter' : r0 < 0.67 ? 'gartist' : 'gmusician'; }
    var u = addUnit(cv.id, gpt, c.x, c.y); u.home = c.id; var gnm = gpName(cv, gpt); if (gnm) u.nick = gnm;
    cv.gpn = (cv.gpn || 0) + 1; cv.gpp = 0;
    emit({ type: 'great', civ: cv.id, unit: u.id, text: (gnm ? gnm + ', a ' : 'A ') + U[u.type].name + (gnm ? ', has been born in ' : ' has been born in ') + c.name + '!', x: c.x, y: c.y, city: c.id, quiet: !cv.human });
  }
  function startGolden(cv, turns) {
    var was = cv.golden > 0;
    cv.golden = (cv.golden || 0) + (turns || R.GOLDEN_TURNS);
    emit({ type: 'golden', civ: cv.id, text: was ? 'The celebrations of the ' + cv.name + ' go on (' + cv.golden + ' turns).' : 'A celebration begins for the ' + cv.name + '! +1 shield and +1 trade on every productive tile for ' + cv.golden + ' turns.', quiet: !cv.human });
  }
  function greatActs(u) {
    var g = U[u.type].gp; if (!g) return [];
    var c = cityAt(u.x, u.y), own = c && c.civ === u.civ, out = [];
    if (g === 'science') { out.push('discover'); if (own && !c.b.gpacademy) out.push('academy'); }
    if (g === 'culture' && own) { if (U[u.type].work && workRoom(c, U[u.type].work)) out.push('work'); out.push('masterpiece'); }
    if (g === 'gold') out.push(c && c.civ !== u.civ && !atWar(u.civ, c.civ) ? 'mission' : 'fortune');
    if (g === 'production' && own && c.build && !PJ[c.build]) out.push('hurry');
    if (g === 'war') { out.push('inspire'); if (own && !c.b.gpschool) out.push('school'); if (canCitadel(u)) out.push('citadel'); }
    if (g === 'navy') { out.push('fleet'); out.push('voyage'); }
    if (g === 'faith') {
      if (!canFoundReligion(u)) out.push('found');
      if (!canEnhance(u)) out.push('enhance');
      if (spreadTargets(u).length) out.push('spread');
    }
    out.push('golden');
    return out;
  }
  var GREAT_ACT = {
    discover: ['Discover', 'Learn a technology at once (the one you are researching, if any).'],
    academy: ['Found an Academy', '+50% science and +3 culture in this city for ever.'],
    work: ['Create a Great Work', 'A lasting work for a free slot in this city: culture and tourism every turn.'],
    masterpiece: ['Create a masterpiece', 'A burst of culture in this city that pushes its borders outward.'],
    fortune: ['Trade fortune', 'Bring home a fortune in gold.'],
    mission: ['Trade mission', 'A large sum of gold, and the hosts like you better.'],
    hurry: ['Hurry production', 'Finish what this city is building, wonders included.'],
    inspire: ['Inspire the troops', 'Your land units on and next to this tile become veterans and heal fully.'],
    citadel: ['Build a citadel', 'A fortress that claims the tiles around it, doubles defence and wounds enemy units next to it every turn.'],
    found: ['Found a religion', 'Found a new religion with this city as its holy city, and choose its beliefs.'],
    enhance: ['Enhance religion', 'Add a second follower belief to your religion.'],
    spread: ['Spread religion', 'Preach powerfully in this or a neighbouring city.'],
    fleet: ['Raise a fleet', R.GA.fleet + ' veteran warships of the best kind you can build join the admiral\u2019s flag here.'],
    voyage: ['A famous voyage', 'Charts the seas and coasts for 14 tiles around, and brings home gold and culture.'],
    school: ['Found a Military Academy', 'Every unit built in this city starts as a veteran.'],
    golden: ['Start a celebration', '+1 shield and +1 trade on productive tiles and +50% culture for ' + R.GOLDEN_TURNS + ' turns.']
  };
  function greatAct(u, act) {
    if (greatActs(u).indexOf(act) < 0) return { err: 'That cannot be done here.' };
    if (act === 'found' || act === 'enhance' || act === 'spread') return { err: 'Choose the details first.' };
    var cv = civ(u.civ), c = cityAt(u.x, u.y), era = eraOf(cv), text;
    if (act === 'discover') {
      var opts = researchOptions(cv); if (!opts.length) return { err: 'There is nothing left to discover.' };
      var t = cv.research && opts.indexOf(cv.research) >= 0 ? cv.research : opts[Math.floor(Math.random() * opts.length)];
      cv.techs[t] = S.turn; fxChanged(); if (cv.research === t) { cv.research = null; cv.beakers = 0; }
      text = 'Your Great Scientist revealed ' + TECH[t].name + '.';
      emit({ type: 'tech', civ: cv.id, tech: t, text: 'The ' + cv.name + ' learned ' + TECH[t].name + '.', quiet: true });
    } else if (act === 'academy') { c.b.gpacademy = 1; text = c.name + ' founded an Academy.'; }
    else if (act === 'work') { var rw = createWork(u, c); if (rw.err) return rw; text = (civ(u.civ).human ? 'Your ' : 'A ') + U[u.type].name + ' created \u201c' + rw.work.title + '\u201d in ' + c.name + '.'; }
    else if (act === 'masterpiece') { var add = 250 + 150 * era; c.cul = (c.cul || 0) + add; cv.culture = (cv.culture || 0) + add; expandBorders(c, 4); text = 'A masterpiece is unveiled in ' + c.name + ' (+' + add + ' culture).'; }
    else if (act === 'fortune' || act === 'mission') {
      var g = Math.round((150 + 80 * era) * (act === 'mission' ? 1.5 : 1)); cv.gold += g;
      if (act === 'mission') { if (isCS(c.civ)) addInf(civ(c.civ), u.civ, 35); else adjAtt(c.civ, u.civ, 15); }
      text = 'Your Great Merchant brought home ' + g + ' gold.';
    } else if (act === 'hurry') { c.shields = Math.max(c.shields, itemCost(c.build, c.civ, c)); text = 'Your Great Engineer will finish ' + itemName(c.build) + ' in ' + c.name + ' this turn.'; }
    else if (act === 'inspire') {
      var n = 0; S.units.forEach(function (v) { if (v.civ === u.civ && v !== u && isMil(v) && !isShip(v) && !isAir(v) && dist(v.x, v.y, u.x, u.y) <= 1) { v.vet = 1; v.hp = 10; n++; } });
      text = n + ' units were inspired by your Great General.';
    } else if (act === 'school') { c.b.gpschool = 1; text = c.name + ' founded a Military Academy.'; }
    else if (act === 'citadel') { if (!canCitadel(u) || !buildCitadel(u)) return { err: 'A citadel cannot be built here.' }; text = 'Your Great General built a citadel.'; }
    else if (act === 'golden') { startGolden(cv); text = 'A celebration begins.'; }
    else if (act === 'fleet') { var rf = raiseFleet(u); if (rf.err) return rf; text = (u.nick || 'Your admiral') + ' raised a fleet of ' + R.GA.fleet + ' ' + U[rf.k].name + 's.'; }
    else if (act === 'voyage') { var vy = voyage(u); text = (u.nick || 'Your admiral') + '\u2019s voyage charted ' + vy.seen + ' tiles and brought home ' + vy.gold + ' gold and ' + vy.cul + ' culture.'; }
    removeUnit(u);
    if (!cv.human) emit({ type: 'info', civ: cv.id, text: 'The ' + cv.name + ': ' + text, quiet: true });
    return { ok: true, text: text };
  }
  /* each turn: unhappy cities under strong foreign culture may change sides */
  /* ---------- pollution and global warming ---------- */
  function pollutionChance(c, y) {
    y = y || cityYield(c);
    var cv = civ(c.civ), n = bList(c).filter(function (k) { return B[k].pollutes; }).length;
    var prod = y.rawP * (1 + 0.25 * n) * (hasWonder(c.civ, 'hoover') ? 0.75 : 1) * (1 - bMax(c, 'cleanProd'));
    var pop = !cv.techs.industrialization || hasB(c, 'masstransit') ? 0 : c.size * (cv.techs.automobile ? 1 : 0.5) * (cv.techs.massproduction ? 1.5 : 1);
    return Math.max(0, Math.round((prod + pop - R.POLLUTION.prodFree) * (1 - (fx(c.civ).cleanAir || 0))));
  }
  function pollute(c, y) {
    var ch = pollutionChance(c, y); if (ch && bList(c).some(function (k) { return B[k].clean; })) ch = ch / 2;      // a Solar Farm
    if (!ch || Math.random() * 100 >= ch) return;
    var opts = [];
    RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (inb(X, Y) && !isWater(X, Y) && !tile(X, Y).pol && !tile(X, Y).park) opts.push([X, Y]); });
    if (!opts.length) return;
    var o = opts[Math.floor(Math.random() * opts.length)]; tile(o[0], o[1]).pol = 1;
    emit({ type: 'pollution', civ: c.civ, text: 'Pollution near ' + c.name + '. Send Workers to clean it up (P).', x: o[0], y: o[1], city: c.id, quiet: !civ(c.civ).human });
  }
  function fixTile(t) {
    if (t.sp && R.SPECIALS[t.sp].on.indexOf(t.t) < 0) t.sp = null;
    if (t.mine && R.IMPROVE.mine.on.indexOf(t.t) < 0) t.mine = 0;
    if (t.farm && R.IMPROVE.farm.on.indexOf(t.t) < 0) t.farm = 0;
  }

  /* ---------- workers ---------- */
  function jobTime(k, t, tl) { var tm = R.IMPROVE[k].time, b = tm[t] || tm._ || 0; if (b && tl && tl.ruin === k) b /= PILLAGE.repair;    // repairing a pillaged improvement is quicker
    return b ? Math.max(1, Math.round(b * Math.sqrt(paceMul()))) : 0; }
  function canImprove(u, k) {
    if (U[u.type].kind !== 'worker') return 'Only Workers can do that.';
    if (u.on && isWater(u.x, u.y)) return 'Workers must be on land.';
    if (R.IMPROVE[k] && R.IMPROVE[k].engineers && !U[u.type].work) return 'Only Engineers can transform terrain.';
    return canImproveAt(u.civ, u.x, u.y, k);
  }
  function canImproveAt(cid, x, y, k) {
    var t = tile(x, y), I = R.IMPROVE[k];
    if (!I) return 'Unknown job.';
    if (T[t.t].water) return 'Workers must be on land.';
    if (t.park && k !== 'clean') return k === 'park' ? 'This is already a national park.' : 'A national park: nothing may be built here.';
    if (t.nw && k !== 'park') return R.NATURAL[t.nw].name + ' cannot be changed.';
    if (I.tech && !knows(civ(cid), I.tech)) return 'Needs ' + TECH[I.tech].name + '.';
    var ow = tileOwner(x, y); if (ow >= 0 && ow !== cid) return 'This land belongs to another nation.';
    if (k === 'clean') return t.pol ? null : 'There is no pollution here.';
    if (I.on.indexOf(t.t) < 0 || !jobTime(k, t.t)) return 'No ' + I.name.toLowerCase() + ' on ' + T[t.t].name.toLowerCase() + '.';
    if (cityAt(x, y)) return k === 'road' || k === 'rail' ? 'Cities already count as roads and railroads.' : 'Not inside a city.';
    if ((k === 'road' || k === 'rail') && t.t === 'mountains' && !t.tunnel && opt('mountains')) return 'Roads cannot cross mountains: dig a tunnel first (Explosives).';
    if (k === 'rail' && !t.road) return 'Build a road here first.';
    if (k === 'polder') return polderTarget(cid, x, y) ? null : 'There is no shallow sea next to this tile to drain (it must not belong to another nation).';
    if (k === 'plant') return null;
    if (k === 'resort' && !resortSpot(x, y)) return t.t === 'mountains' ? 'A ski resort needs a snowy mountain (far from the equator, or next to tundra or ice).' : 'A beach resort must be next to the sea.';
    if (k === 'park') {
      if (ow !== cid) return 'A park must be on your own land.';
      if (t.farm || t.mine || t.road || t.rail || t.fortress || t.airbase || t.pol || t.polder || t.citadel || t.dk) return 'Only unspoiled land can become a park: nothing may be built on it.';
      return null;
    }
    if (k === 'transform' && !I.into[t.t]) return 'Cannot transform ' + T[t.t].name.toLowerCase() + '.';
    if (t[k]) return 'This tile already has a ' + I.name.toLowerCase() + '.';
    if (k === 'farm') {
      var ok = !!t.river;
      for (var d = 0; d < 8 && !ok; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (inb(X, Y) && (isWater(X, Y) || tile(X, Y).farm || tile(X, Y).river || cityAt(X, Y))) ok = true; }
      if (!ok) return 'Farms need water next to them: ocean, a river, another farm or a city.';
    }
    return null;
  }
  function workRate(u, k) { return (k === 'polder' && civ(u.civ).name === 'Dutch' ? 2 : 1) * (U[u.type].fastBuild && (k === 'fortress' || k === 'road' || k === 'rail') ? 2 : 1) * (U[u.type].work || 1) * ((k === 'road' || k === 'rail') ? (fx(u.civ).roadSpeed || 1) : 1) * (1 + (fx(u.civ).workMul || 0)); }
  function startJob(u, k) { var e = canImprove(u, k); if (e) return { err: e }; u.job = k; u.path = null; u.fort = 0; u.mv = 0; return { ok: true }; }
  function jobLeft(u) { if (!u.job) return 0; var t = tile(u.x, u.y), done = t.jp && t.jp.k === u.job ? t.jp.n : 0; var crew = 0; S.units.forEach(function (w) { if (w.job === u.job && w.x === u.x && w.y === u.y) crew += workRate(w, w.job); }); return Math.max(1, Math.ceil((jobTime(u.job, t.t, t) - done) / Math.max(1, crew))); }
  function processJobs() {
    S.units.slice().forEach(function (u) {
      if (!u.job) return;
      if (canImprove(u, u.job)) { u.job = null; return; }
      var t = tile(u.x, u.y);
      if (!t.jp || t.jp.k !== u.job) t.jp = { k: u.job, n: 0 };
      t.jp.n += workRate(u, u.job);
      if (t.jp.n >= jobTime(u.job, t.t, t)) {
        var k = u.job, I = R.IMPROVE[k]; if (t.ruin === k) delete t.ruin;
        if (k === 'clear') { t.t = I.into[t.t] || 'plains'; fixTile(t); }
        else if (k === 'transform') { t.t = I.into[t.t] || t.t; fixTile(t); }
        else if (k === 'clean') t.pol = 0;
        else if (k === 'tunnel') { t.tunnel = 1; t.road = 1; }                 // the way through carries a road
        else if (k === 'plant') { t.t = 'forest'; t.farm = 0; fixTile(t); }
        else if (k === 'polder') {
          var pt = polderTarget(u.civ, u.x, u.y);
          if (pt) { var nt = tile(pt[0], pt[1]); nt.t = 'grass'; nt.farm = 1; nt.polder = 1; nt.river = 0; nt.sp = null; delete nt.deep; nt.c = t.c; fixTile(nt);
            if (civ(u.civ).human) emit({ type: 'improve', civ: u.civ, x: pt[0], y: pt[1], text: 'A polder: the sea has been drained into new farmland.' }); }
        }
        else { t[k] = 1; if (k === 'farm') t.mine = 0; if (k === 'mine') t.farm = 0; if (k === 'resort') { t.farm = 0; t.mine = 0; } if ((k === 'farm' || k === 'mine') && t.resort) t.resort = 0; }
        if (civ(u.civ).human && !u.auto && k !== 'clean') t.hand = u.civ;     // remembered, so gentle automation leaves it alone
        resChanged();
        t.jp = null;
        S.units.forEach(function (w) { if (w.job === k && w.x === u.x && w.y === u.y) w.job = null; });
        emit({ type: 'improve', civ: u.civ, k: k, text: U[u.type].name + ' finished: ' + R.IMPROVE[k].name.toLowerCase() + '.', x: u.x, y: u.y, quiet: true });
      }
    });
  }

  /* aircraft must end their turn in a city, on an airbase or aboard a carrier */
  function canRefuel(u) { var c = cityAt(u.x, u.y); return !!u.on || !!(c && (c.civ === u.civ || allied(c.civ, u.civ))) || !!tile(u.x, u.y).airbase; }
  function fuel() {
    S.units.slice().forEach(function (u) {
      if (!isAir(u) || !U[u.type].fuel) return;
      if (canRefuel(u)) { u.fl = U[u.type].fuel; return; }
      u.fl = (u.fl == null ? U[u.type].fuel : u.fl) - 1;
      if (u.fl <= 0) { removeUnit(u); emit({ type: 'crash', civ: u.civ, text: 'A ' + U[u.type].name + ' ran out of fuel and crashed.', x: u.x, y: u.y }); }
    });
  }
  /* a turn in steps: technologies take effect, each rival moves, then the world turns. The page runs these
     a few at a time between frames so the map stays live while rivals move; endTurn() runs them all at once. */
  function endTurn() { var st = turnSteps(); for (var i = 0; i < st.length; i++) st[i](); }
  function turnSteps() {
    if (S.over) return [];
    var steps = [function () { fxChanged(); }];          // technologies gained in any way (villages, Great Library, theft) take effect
    S.civs.filter(function (c) { return c.alive && !c.human; }).forEach(function (cv) {
      var f = function () { if (cv.alive && !S.over) { if (cv.barb) AI.barbTurn(cv); else if (cv.cs) AI.csTurn(cv); else AI.takeTurn(cv); } };
      f.civ = cv.id; steps.push(f);
    });
    steps.push(finishTurn);
    return steps;
  }
  function finishTurn() {
    processJobs();
    fuel();
    S.civs.forEach(function (cv) { if (cv.alive && !cv.barb) civEndTurn(cv); });
    cityStates();
    religionTick();
    grievanceTick();
    nwScan();
    nwVolcano();
    randomEvents();
    climateTick();
    loyaltyTick();
    governorTick();
    spawnBarbarians();
    citadelTick();
    S.turn++;
    var medics = S.units.filter(function (v) { return hasPromo(v, 'medic') || U[v.type].medic; });
    supplyTick(); wearyTick(); pactTick(); coalitionTick();
    if (S.turn % 2 === 0) victoryWarnings();
    S.units.forEach(function (u) {
      if ((!u.moved || hasPromo(u, 'march')) && u.hp < 10 && !u.nosup) {
        var c = cityAt(u.x, u.y);
        var hm = fx(u.civ).healFast ? 2 : 1, hp0 = u.hp;
        if (S.nws && S.nws.length && nwHeals(u)) u.hp = 10;
        else if (c && c.civ === u.civ && (gvrF(c, 'heal') || relB(c, 'hospitals') || hasB(c, 'hospital'))) u.hp = 10;
        else if (c) u.hp = Math.min(10, u.hp + hm * (bList(c).some(function (k) { return B[k].vet; }) || (isShip(u) && hasB(c, 'harbour')) || (isAir(u) && hasB(c, 'airport')) ? 10 : 3));
        else if (!isShip(u) && !isAir(u)) u.hp = Math.min(10, u.hp + hm * (tile(u.x, u.y).fortress ? 3 : u.fort ? 2 : 1));
        if (u.pr || medics.length) u.hp = Math.min(10, u.hp + promoHeal(u, medics));
        if (u.hp > hp0 && fx(u.civ).healPlus) u.hp = Math.min(10, u.hp + fx(u.civ).healPlus);
      }
      u.mv = u.job ? 0 : fullMv(u); u.moved = 0;
      if (u.heal && u.hp >= 10) { u.heal = 0; u.fort = 0; if (civ(u.civ).human) emit({ type: 'info', civ: u.civ, text: U[u.type].name + ' is back to full strength and awaits orders.', x: u.x, y: u.y }); }
    });
    updateContacts();
    recordHistory();
    unCheck();
    tourismTick();
    routeTick();
    emergencyTick();
    competitionTick();
    ageTick();
    congressTick();
    wonderRace();
    monoTick(); vassalTick(); migrationTick();
    spyTick(); dealTick(); corpTick(); cataTick(); civilWarTick(); independenceTick(); regionTick(); livingWorldTick(); weatherTick(); pirateTick(); scenarioTick(); dailyTick(); worldEventTick(); nickTick(); letterTick(); pathTick(); conferenceTick(); economyTick(); settleTick(); summitTick(); recTick(); cityStrikeTick(); boostTick(); censusTick(); gamesTick(); alienTick(); occTick(); twistTick(); armsTick(); cityNameTick(); loanTick(); capsuleTick(); epithetTick(); siegeTick(); rationTick(); notableTick(); doubleTick(); harvestTick(); generalTick(); dmzTick(); successionTick(); newsTick(); obTick(); canonAll();
    checkOver();
  }
