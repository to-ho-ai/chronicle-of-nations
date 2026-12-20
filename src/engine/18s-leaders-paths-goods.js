  /* ---------- alternative leaders ---------- */
  function altOf(cv) { return cv && cv.alt ? R.ALT_LEADERS[cv.name] || null : null; }

  /* ---------- city paths (a game option) ---------- */
  var CPATH = R.CITYPATH;
  function pathsOn() { return opt('paths'); }
  function pathOf(c) { return c && c.path && CPATH.kinds[c.path] ? c.path : null; }
  function canChoosePath(c, k) {
    var K = CPATH.kinds[k]; if (!K || !c) return 'No such path.';
    if (!pathsOn()) return 'City paths are off in this game.';
    if (pathOf(c)) return c.name + ' has already chosen its path.';
    if (c.size < CPATH.size) return c.name + ' must reach size ' + CPATH.size + ' first.';
    if (K.coastal && !coastal(c)) return 'Only a city on the coast can become a port city.';
    return null;
  }
  /* a city's yields now, as the path window shows them */
  function pathYields(c) { var y = cityYield(c); return { sci: y.sci, p: y.p, cul: cultureYield(c), gold: y.gold, faith: faithYield(c), f: y.surplus }; }
  /* what path k would change in city c: its yields with the path tried on and taken off again */
  function pathPreview(c, k) {
    var before = pathYields(c), oldPath = c.path, key = 'path_' + k, had = c.b[key];
    c.path = k; c.b[key] = 1; fxChanged();
    var after = pathYields(c);
    c.path = oldPath; if (had) c.b[key] = had; else delete c.b[key]; fxChanged();
    var d = {}; for (var q in after) d[q] = Math.round((after[q] - before[q]) * 10) / 10;
    return { now: before, after: after, diff: d };
  }
  function choosePath(c, k) {
    var e = canChoosePath(c, k); if (e) return { err: e };
    c.path = k; c.b['path_' + k] = 1; delete c.pathAsk;
    var cv = civ(c.civ);
    emit({ type: 'path', civ: c.civ, city: c.id, x: c.x, y: c.y, k: k, quiet: !cv.human, text: c.name + ' becomes a ' + CPATH.kinds[k].name.toLowerCase() + '.' });
    return { ok: true };
  }
  function aiPath(c) {
    var p = persOf(civ(c.civ)), y = cityYield(c), sc = {
      scholar: p.science * 2 + y.sci / 4, holy: p.faith * 2, fortress: p.war * 1.5 + (borderCity(c) ? 6 : 0),
      market: p.trade * 2 + y.gold / 5, port: coastal(c) ? p.trade + p.navy * 1.5 : -99, industry: 6 + y.p / 5
    }, best = 'industry', bs = -1e9;
    for (var k in sc) if (sc[k] + Math.random() * 3 > bs) { bs = sc[k] + Math.random() * 3; best = k; }
    return best;
  }
  function borderCity(c) { for (var r = 1; r <= 5; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var X = c.x + dx, Y = c.y + dy; if (inb(X, Y)) { var o = tileOwner(X, Y); if (o >= 0 && o !== c.civ && isNation(civ(o))) return true; } } return false; }
  function pathTick() {
    if (!pathsOn()) return;
    S.cities.forEach(function (c) {
      if (c.size < CPATH.size || pathOf(c)) return;
      var cv = civ(c.civ); if (!cv || !isNation(cv)) return;
      if (!cv.human) { choosePath(c, aiPath(c)); return; }
      if (!c.pathAsk) { c.pathAsk = S.turn; emit({ type: 'pathask', civ: c.civ, city: c.id, x: c.x, y: c.y, text: c.name + ' has grown large enough to choose its path.' }); }
    });
  }

  /* ---------- trade goods and fashions ---------- */
  var GD = R.GOODS;
  function goodOf(c) {
    return tc('gd' + c.id, function () {
      var lux = [];
      RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return; var t = tile(X, Y); if (t.own === c.id && t.sp && R.SPECIALS[t.sp] && R.SPECIALS[t.sp].kind === 'luxury' && lux.indexOf(t.sp) < 0) lux.push(t.sp); });
      if (lux.length) { lux.sort(); var k = lux[c.id % lux.length]; return { k: k, name: R.SPECIALS[k].name }; }
      var cv = civ(c.civ), t0 = cv && R.CIVS[cv.ci], list = GD.culture[(t0 && t0.style) || 'european'] || GD.culture.european;
      return { k: null, name: list[(c.id + Math.min(3, eraOf(cv))) % list.length] };
    });
  }
  /* the goods in fashion in a nation: foreign goods its trade routes bring that it does not have itself */
  function fashionsOf(cid) {
    return tc('fa' + cid, function () {
      var mine = {}, have = resOf(cid), out = [], seen = {};
      citiesOf(cid).forEach(function (c) { mine[goodOf(c).name] = 1; });
      citiesOf(cid).forEach(function (c) {
        (c.routes || []).forEach(function (id) {
          var o = cmap[id]; if (!o || o.civ === cid || embargoed(cid, o.civ)) return;
          var g = goodOf(o); if (seen[g.name] || mine[g.name] || (g.k && have[g.k])) return;
          seen[g.name] = 1; out.push({ name: g.name, k: g.k, from: o.civ, city: o.id });
        });
      });
      return out;
    });
  }
  function fashionLux(cid) { return Math.min(GD.max, fashionsOf(cid).length); }

  /* ---------- rivers crossed at fords and bridges (a game option) ---------- */
  function fordsOn() { return !!(S && S.opts && S.opts.fords === true); }
  function placeFords() {
    var every = R.FORDS.every;
    S.tiles.forEach(function (t, i) { if (t.river && t.t !== 'ocean' && ((i * 2654435761) >>> 0) % every === 0) t.ford = 1; });
  }
  function riverBlocks(ax, ay, x, y, u) {
    if (!fordsOn() || !u || isShip(u) || isAir(u)) return false;
    var to = tile(x, y), from = tile(ax, ay);
    return !!(to.river && !from.river && !to.ford && !hasRoad(x, y) && !cityAt(x, y));
  }

  /* ---------- peace conferences ---------- */
  var CF = R.CONFERENCE;
  function warKey(a, b) { return Math.min(a, b) + ',' + Math.max(a, b); }
  function warsNow() {
    var out = [], ns = S.civs.filter(function (c) { return c.alive && isNation(c); });
    for (var i = 0; i < ns.length; i++) for (var j = i + 1; j < ns.length; j++) {
      var a = ns[i].id, b = ns[j].id; if (!atWar(a, b)) continue;
      var since = (S.warT || {})[warKey(a, b)]; if (since == null) since = -999;
      out.push({ a: a, b: b, since: since });
    }
    return out;
  }
  function conferenceTerms(wars) {
    var give = [];
    wars.forEach(function (w) {
      var ab = S.cities.filter(function (c) { return c.civ === w.a && c.takenFrom === w.b && c.takenT >= w.since; });
      var ba = S.cities.filter(function (c) { return c.civ === w.b && c.takenFrom === w.a && c.takenT >= w.since; });
      if (ab.length > ba.length) ba.forEach(function (c) { give.push({ city: c.id, from: w.b, to: w.a }); });
      else if (ba.length > ab.length) ab.forEach(function (c) { give.push({ city: c.id, from: w.a, to: w.b }); });
      else ab.concat(ba).forEach(function (c) { give.push({ city: c.id, from: c.civ, to: c.takenFrom }); });
    });
    return give;
  }
  function conferenceTick(force) {     // force (for tests): call it now, and every nation led by the computer signs
    if (S.conf && S.turn - S.conf.t > 2) {      // a player who never answered has, in effect, refused
      var cf0 = S.conf, silent = null; S.conf = null;
      cf0.wars.forEach(function (w) { [w.a, w.b].forEach(function (p) { if (silent == null && civ(p).human && cf0.ans[p] == null) silent = p; }); });
      finishConference(cf0, false, silent != null ? silent : cf0.wars[0].a);
    }
    if (S.conf || S.turn - (S.confAt == null ? -999 : S.confAt) < CF.every) return;
    var wars = warsNow().filter(function (w) { return S.turn - w.since >= CF.minWar; });
    var who = {}; wars.forEach(function (w) { who[w.a] = 1; who[w.b] = 1; });
    if (wars.length < CF.wars || Object.keys(who).length < CF.nations || (!force && Math.random() > 0.5)) return;
    var host = S.civs.filter(function (c) { return c.alive && isNation(c) && !who[c.id]; }).sort(function (p, q) { return score(q.id) - score(p.id); })[0];
    S.confAt = S.turn;
    var conf = { t: S.turn, host: host ? host.id : null, wars: wars.map(function (w) { return { a: w.a, b: w.b, since: w.since }; }), give: conferenceTerms(wars), ans: {} };
    // the nations led by the computer decide now; players are asked
    var parties = Object.keys(who).map(Number), refuse = null;
    parties.forEach(function (cid) {
      var cv = civ(cid); if (cv.human) return;
      var gives = conf.give.filter(function (g) { return g.from === cid; }).length, gets = conf.give.filter(function (g) { return g.to === cid; }).length;
      var tired = wars.some(function (w) { var o = w.a === cid ? w.b : w.a; return (w.a === cid || w.b === cid) && (S.turn - w.since > 40 || ((cv.weary || {})[o] || 0) > 20); });
      var p = 0.55 + gets * 0.15 - gives * 0.2 + (tired ? 0.25 : 0) - ((persOf(cv).war || 5) - 5) * 0.04;
      conf.ans[cid] = force ? true : Math.random() < p;
      if (!conf.ans[cid] && refuse == null) refuse = cid;
    });
    var hostName = host ? 'the ' + host.name : 'the nations of the world';
    var humansIn = parties.filter(function (cid) { return civ(cid).human; });
    emit({ type: 'conference', civ: -1, quiet: !humansIn.length && !parties.some(function (cid) { return humansAll().some(function (h) { return h.met[cid]; }); }),
           text: 'A peace conference is called by ' + hostName + ' to end the wars of ' + parties.map(function (cid) { return 'the ' + civ(cid).name; }).join(', ') + '.' });
    if (refuse != null) { finishConference(conf, false, refuse); return; }
    if (humansIn.length) { S.conf = conf; humansIn.forEach(function (h) { pendFor({ from: conf.host != null ? conf.host : h, kind: 'conference' }, h); }); return; }
    finishConference(conf, true);
  }
  /* a player's answer to the conference in S.conf */
  function conferenceAnswer(cid, yes) {
    var conf = S.conf; if (!conf) return null;
    conf.ans[cid] = !!yes;
    var parties = {}; conf.wars.forEach(function (w) { parties[w.a] = 1; parties[w.b] = 1; });
    if (!yes) { S.conf = null; return finishConference(conf, false, cid); }
    if (Object.keys(parties).every(function (p) { return conf.ans[p] != null; })) { S.conf = null; return finishConference(conf, true); }
    return null;
  }
  function finishConference(conf, ok, refuser) {
    if (!ok) {
      emit({ type: 'conference', civ: -1, text: 'The peace conference fails: the ' + civ(refuser).name + ' will not sign.' });
      return { ok: false };
    }
    var moved = [];
    conf.give.forEach(function (g) {
      var c = cmap[g.city]; if (!c || c.civ !== g.from || !civ(g.to) || !civ(g.to).alive) return;
      var home = citiesOf(g.from).filter(function (k) { return k !== c; }).sort(function (p, q) { return dist(p.x, p.y, c.x, c.y) - dist(q.x, q.y, c.x, c.y); })[0];
      S.units.filter(function (u) { return u.x === c.x && u.y === c.y && u.civ === g.from; }).forEach(function (u) { if (home) { relocate(u, home.x, home.y); u.path = null; } else removeUnit(u); });
      flipCity(c, g.to); delete c.takenFrom; delete c.takenT;
      moved.push(c.name + ' to the ' + civ(g.to).name);
    });
    conf.wars.forEach(function (w) { if (atWar(w.a, w.b)) makePeace(w.a, w.b); });
    emit({ type: 'conference', civ: -1, signed: 1, text: 'Peace is signed at the conference' + (conf.host != null ? ' called by the ' + civ(conf.host).name : '') + '. ' + (moved.length ? 'Cities return: ' + moved.join('; ') + '.' : 'Every side keeps what it holds.') });
    return { ok: true, moved: moved };
  }
