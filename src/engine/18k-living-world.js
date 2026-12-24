  /* ---------- the living world ----------
     Strategic resources that run out and turn up elsewhere, spring floods along rivers, each nation's historic
     moment, a record of why rivals went to war or made peace, and the World Congress's lobbying and relief fund. */
  var DEP = R.DEPLETE, FLD = R.FLOODS;

  /* a name for where a tile is: the nearest named region, or the nearest city */
  function placeName(x, y) {
    var best = null, bd = 8;
    (S.regions || []).forEach(function (rg) { var d = dist(x, y, xOf(rg.i), yOf(rg.i)); if (d < bd) { bd = d; best = rg; } });
    if (best) return 'the ' + best.n.replace(/^the /i, '');
    var c = S.cities.slice().sort(function (a, b) { return dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y); })[0];
    return c ? 'the land near ' + c.name : 'a distant land';
  }

  /* ---------- resources that run out ---------- */
  function depleteLife(k) { return DEP.life[k] ? Math.max(30, Math.round(DEP.life[k] * paceMul())) : 0; }
  function depleteLeft(i) { var t = S.tiles[i], L = t && t.sp ? depleteLife(t.sp) : 0; return L ? Math.max(0, L - (t.use || 0)) : null; }
  function depleteTick() {
    var changed = false;
    S.cities.forEach(function (c) {
      var cv = civ(c.civ);
      c.worked.forEach(function (i) {
        var t = S.tiles[i], L = t.sp ? depleteLife(t.sp) : 0; if (!L) return;
        t.use = (t.use || 0) + 1;
        var nm0 = R.SPECIALS[t.sp].name;
        if (t.use === Math.round(L * DEP.warn)) emit({ type: 'info', civ: c.civ, quiet: !cv.human, x: xOf(i), y: yOf(i), text: 'The ' + nm0 + ' near ' + c.name + ' is running low: about ' + (L - t.use) + ' more turns of work.' });
        if (t.use >= L) {
          var k = t.sp; t.sp = null; t.use = 0; changed = true;
          S.redep = S.redep || []; S.redep.push({ k: k, at: S.turn + DEP.refind, from: i });
          emit({ type: 'depleted', civ: c.civ, x: xOf(i), y: yOf(i), text: 'The ' + nm0 + ' near ' + c.name + ' is worked out. Prospectors are searching for more.' });
        }
      });
    });
    if (S.redep && S.redep.length) S.redep = S.redep.filter(function (q) { if (S.turn < q.at) return true; if (placeDeposit(q.k, q.from)) changed = true; return false; });
    if (changed) { S.resGen = (S.resGen || 0) + 1; turnCache = { S: null }; }
  }
  function placeDeposit(k, from) {
    var sp = R.SPECIALS[k], fx0 = xOf(from), fy0 = yOf(from), cands = [];
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i], x = xOf(i), y = yOf(i);
      if (t.sp || t.pole || t.canal || sp.on.indexOf(t.t) < 0 || cmap[t.own] && cmap[t.own].x === x && cmap[t.own].y === y) continue;
      if (dist(x, y, fx0, fy0) < 6) continue;
      cands.push(i);
    }
    if (!cands.length) return false;
    var i0 = cands[Math.floor(Math.random() * cands.length)], x0 = xOf(i0), y0 = yOf(i0);
    S.tiles[i0].sp = k; S.tiles[i0].use = 0;
    var where = placeName(x0, y0);
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive || (sp.reveal && !cv.techs[sp.reveal])) return;
      emit({ type: 'info', civ: cv.id, quiet: !cv.human, x: cv.explored && !cv.explored[i0] ? null : x0, y: cv.explored && !cv.explored[i0] ? null : y0, text: 'Prospectors report new ' + sp.name.toLowerCase() + ' deposits in ' + where + '.' });
    });
    return true;
  }

  /* ---------- spring floods ---------- */
  function seasonAt(x, y) { var s = Math.floor(S.turn / 2) % 4; return latOf(x, y) < 0 ? s : (s + 2) % 4; }   // 0 spring
  function flooded(t) { return !!(t.flood && t.flood > S.turn); }
  function floodTick() {
    if (S.turn < FLD.startTurn || S.turn % 2) return;
    S.cities.forEach(function (c) {
      if (seasonAt(c.x, c.y) !== 0) return;
      var riv = [];
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var x = c.x + dx, y = c.y + dy; if (!inb(x, y)) continue;
        var t = tile(x, y); if (t.river && !T[t.t].water && t.t !== 'mountains' && t.t !== 'hills' && !(t.own === c.id && x === c.x && y === c.y)) riv.push(idx(x, y));
      }
      if (riv.length < FLD.rivers || riv.every(function (i) { return flooded(S.tiles[i]); }) || Math.random() >= FLD.chance) return;
      var safe = hasB(c, 'floodbarrier') || hasWonder(c.civ, 'hoover') || hasWonder(c.civ, 'threegorges'), lost = 0;
      riv.forEach(function (i) { var t = S.tiles[i]; t.flood = S.turn + 2; if (!safe && t.farm && Math.random() < FLD.damage) { t.farm = 0; lost++; } });
      var cv = civ(c.civ);
      // now and then (more often as the climate warms) the river bursts into the city itself: a great flood
      var onRiver = tile(c.x, c.y).river || DIR8.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return inb(X, Y) && tile(X, Y).river; });
      if (onRiver && !safe && S.events !== 'off' && Math.random() < (FLD.great + FLD.greatClimate * (S.cstage || 0)) * (S.events === 'few' ? 0.5 : S.events === 'many' ? 1.6 : 1)) {
        c.food = Math.floor(c.food / 2); var drown = c.size > 4 && Math.random() < 0.4; if (drown) { c.size--; assign(c); }
        c.silt = S.turn + 15;
        emit({ type: 'flood', civ: c.civ, quiet: !cv.human, x: c.x, y: c.y, city: c.id, text: 'A great flood! The river burst its banks at ' + c.name + ': half the stored food was lost' + (drown ? ' and the city shrank' : '') + (lost ? ', and ' + lost + ' farm' + (lost > 1 ? 's were' : ' was') + ' washed away' : '') + '. The silt left behind will feed the fields: +2 food for 15 turns.' });
        return;
      }
      emit({ type: 'flood', civ: c.civ, quiet: !cv.human, x: c.x, y: c.y, text: 'The spring flood spreads over the fields near ' + c.name + ': +1 food on ' + riv.length + ' river tiles this spring' + (lost ? ', but it washed away ' + lost + ' farm' + (lost > 1 ? 's' : '') + '.' : '.') });
    });
  }

  /* ---------- historic moments ---------- */
  function histProgress(cv, h) {
    switch (h.cond) {
      case 'cities': return citiesOf(cv.id).length;
      case 'wonders': return wonderCount(cv.id);
      case 'techs': return Object.keys(cv.techs).length;
      case 'gold': return cv.gold;
      case 'culture': return Math.floor(cv.culture || 0);
      case 'ships': return unitsOf(cv.id).filter(function (u) { return isShip(u) && isMil(u); }).length;
      case 'captured': return cv.takenN || 0;
      case 'size': return citiesOf(cv.id).reduce(function (m, c) { return Math.max(m, c.size); }, 0);
      case 'routes': return citiesOf(cv.id).reduce(function (s0, c) { return s0 + (c.routes || []).length; }, 0);
      case 'great': return cv.gpn || 0;
      case 'followers': { var rel = (S.rels || []).filter(function (r) { return r.founder === cv.id; })[0]; return rel ? S.cities.filter(function (c) { return c.rel === rel.id; }).length : 0; }
    }
    return 0;
  }
  var HIST_UNIT = { cities: 'cities', wonders: 'wonders', techs: 'technologies', gold: 'gold in the treasury', culture: 'culture', ships: 'warships', captured: 'cities captured', size: 'citizens in one city', routes: 'trade routes', great: 'great people', followers: 'cities following your religion' };
  function historicOf(cid) {
    var cv = civ(cid), h = cv && R.HISTORIC[cv.name]; if (!h) return null;
    return { name: h.name, text: h.text, cond: h.cond, n: h.n, unit: HIST_UNIT[h.cond], have: histProgress(cv, h), done: cv.hist0 || null };
  }
  function historicTick() {
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive || cv.hist0) return;
      var h = R.HISTORIC[cv.name]; if (!h || histProgress(cv, h) < h.n) return;
      cv.hist0 = S.turn;
      startGolden(cv, Math.max(4, Math.round(R.HISTORIC_TURNS * paceMul())));
      emit({ type: 'historic', civ: cv.id, name: h.name, flavour: h.text, text: 'History is made: ' + h.name + ' of the ' + cv.name + '. ' + h.text });
    });
  }

  /* ---------- why rivals act ----------
     S.why: [{ t, a, b, act: 'war'|'peace'|'pact'|'alliance'|'broke', r: [{ x, h }] }]; h marks a reason from a
     hidden agenda, which only shows once the viewer knows that leader's agenda. */
  var whyHint0 = null;
  function whyHint(text) { whyHint0 = { x: text, t: S.turn }; }
  function whyNote(a, b, act, extra) {
    var A = civ(a), Bc = civ(b);
    if (whyHint0 && act === 'war') { if (whyHint0.t === S.turn) extra = extra || whyHint0.x; whyHint0 = null; }
    if (!A || !Bc || !isNation(A) || !isNation(Bc) || A.human) return;
    var r = [], push = function (x, h) { if (x && r.length < 5 && !r.some(function (q) { return q.x === x; })) r.push({ x: x, h: h ? 1 : 0 }); };
    if (extra) push(extra);
    var ratio = milPow(a) / Math.max(1, milPow(b));
    if (act === 'war') {
      if (A.wp && A.wp.t === b && cmap[A.wp.city]) push('they had been gathering an army to take ' + cmap[A.wp.city].name);
      if (inCoalition(a) && coalitionVs() === b) push('they belong to the coalition against the ' + Bc.name);
      if (emergencyVs(a, b)) push('the world called for action against the ' + Bc.name);
      if (condemned(b)) push('the World Congress condemned the ' + Bc.name);
      if (grievances(a, b) >= GR.justify) push('they had grievances against the ' + Bc.name + ' (' + grievances(a, b) + ')');
      if (ratio >= 1.3) push('their army was ' + (Math.round(ratio * 10) / 10) + ' times as strong');
    } else if (act === 'peace') {
      if (weary(a, b) >= 10) push('their people were tired of the war');
      if (ratio < 0.8) push('they were losing');
      else if (ratio > 1.4) push('they had won what they wanted');
    } else if (act === 'broke') {
      if (ratio > 1.3) push('they no longer needed the ' + Bc.name);
    }
    var mods = opinionMods(a, b).filter(function (q) { return act === 'war' || act === 'broke' ? q.v < 0 : q.v > 0; })
      .sort(function (p, q) { return Math.abs(q.v) - Math.abs(p.v); });
    mods.slice(0, 2).forEach(function (q) { if (q.k === 'grievance' || q.k === 'congress') return; push(phraseMod(q, Bc), q.k === 'hidden'); });
    if (!r.length) push(act === 'war' ? 'they saw an opportunity' : 'it suited them');
    S.why = S.why || []; S.why.push({ t: S.turn, a: a, b: b, act: act, r: r });
    if (S.why.length > 200) S.why.shift();
  }
  /* opinion lines are written to the player ("Big Stick Policy: is a warmonger"); turn them into a reason about b */
  function plural(rest) {
    var w = rest.split(' '), v = w[0];
    w[0] = v === 'is' ? 'are' : v === 'has' ? 'have' : v === 'was' ? 'were' : /ies$/.test(v) ? v.replace(/ies$/, 'y') : /(ss|sh|ch|x)es$/.test(v) ? v.replace(/es$/, '') : /s$/.test(v) && !/ss$/.test(v) ? v.replace(/s$/, '') : v;
    return w.join(' ');
  }
  function phraseMod(q, Bc) {
    var who = Bc.human ? 'you' : 'the ' + Bc.name, m = /^(.*?):\s*(.*)$/.exec(q.x || '');
    if (q.k === 'agenda' || q.k === 'hidden') {
      if (!m) return q.x;
      var nm0 = m[1].replace(/\s*\(hidden agenda\)/, '');
      return 'their ' + (q.k === 'hidden' ? 'hidden ' : '') + 'agenda, ' + nm0 + ': ' + who + ' ' + plural(m[2]);
    }
    if (q.k === 'memory' && m) return 'they remember that ' + who + ' ' + m[2].replace(/\s*\([^)]*\)\s*$/, '');
    var x = q.x || '';
    return Bc.human ? x : x.replace(/\byou\b/g, who).replace(/\byour\b/g, who + '\u2019s');
  }
  function whyFor(viewer, n) {
    var V = civ(viewer);
    return (S.why || []).filter(function (w) { return (w.a === viewer || V.met[w.a]) && (w.b === viewer || V.met[w.b]); }).slice(-(n || 40)).reverse()
      .map(function (w) { return { t: w.t, a: w.a, b: w.b, act: w.act, r: w.r.map(function (q) { return q.h && !agendaKnown(w.a, viewer) ? 'a reason they keep to themselves' : q.x; }) }; });
  }

  /* ---------- the World Congress: the ceasefire, the relief fund and lobbying ---------- */
  function ceasefireOn() { return !!(S.wc && wcActive('ceasefire').length); }
  function ceasefireBlocks(a, b) { return ceasefireOn() && isNation(civ(b)) && !justified(a, b); }
  function reliefTick() {
    if (!S.wc || !wcActive('relief').length) return;
    var ns = S.civs.filter(function (o) { return isNation(o) && o.alive; }).sort(function (p, q) { return q.gold - p.gold; });
    var k = Math.min(3, Math.floor(ns.length / 2)); if (k < 1) return;
    var pot = 0; ns.slice(0, k).forEach(function (o) { var g = Math.min(2, o.gold); o.gold -= g; pot += g; });
    var poor = ns.slice(-k); poor.forEach(function (o, i) { o.gold += Math.floor(pot / k) + (i < pot % k ? 1 : 0); });
  }
  /* each delegation's leaning is settled once per session, so the forecast, the price of lobbying and the vote agree */
  function wcLean(o, r, ri, sess) {
    sess = sess || S.wc && S.wc.sess; if (!sess) return AI.congressVote(o, r);
    sess.sc = sess.sc || {}; var k = ri + ':' + o.id;
    if (sess.sc[k] == null) sess.sc[k] = AI.congressVote(o, r);
    return sess.sc[k];
  }
  function congressForecast(ri) {
    var sess = S.wc && S.wc.sess, r = sess && sess.res[ri]; if (!r) return [];
    var lob = (sess.lobby || {})[ri] || {};
    return S.civs.filter(function (o) { return isNation(o) && o.alive && !o.human; }).map(function (o) {
      var s = wcLean(o, r, ri), v = lob[o.id] || (s > 0.5 ? 'yes' : s < -0.5 ? 'no' : null);
      return { civ: o.id, d: delegates(o.id), s: s, v: v, lobbied: !!lob[o.id] };
    });
  }
  function lobbyCost(ri, cid, want, by) {
    var sess = S.wc && S.wc.sess, r = sess && sess.res[ri], o = civ(cid);
    if (!r || !o || !isNation(o)) return { err: 'There is no vote to lobby for.' };
    if (r.target === cid) return { err: 'The ' + o.name + ' will not vote on a resolution about themselves.' };
    if (atWar(cid, by)) return { err: 'The ' + o.name + ' will not listen to an enemy.' };
    if (att(cid, by) < -25) return { err: 'The ' + o.name + ' dislike you too much to listen.' };
    var s = wcLean(o, r, ri), against = want === 'yes' ? -s : s;
    if (against > 4) return { err: 'The ' + o.name + ' feel too strongly about this.' };
    var cost = Math.round((15 + 10 * eraOf(civ(by))) * delegates(cid) * (1 + Math.max(0, against) / 3));
    return { cost: cost };
  }
  function lobby(ri, cid, want, by) {
    var lc = lobbyCost(ri, cid, want, by); if (lc.err) return lc;
    if (civ(by).gold < lc.cost) return { err: 'Not enough gold.' };
    civ(by).gold -= lc.cost; civ(cid).gold += lc.cost;
    var sess = S.wc.sess; sess.lobby = sess.lobby || {}; sess.lobby[ri] = sess.lobby[ri] || {}; sess.lobby[ri][cid] = want;
    return { ok: 1, cost: lc.cost };
  }

  function livingWorldTick() { depleteTick(); floodTick(); historicTick(); reliefTick(); admiralHeal(); }
  function livingFromEvent(e) {
    if (e.type === 'captured' && e.civ != null && civ(e.civ) && isNation(civ(e.civ))) civ(e.civ).takenN = (civ(e.civ).takenN || 0) + 1;
  }
