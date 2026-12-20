
  /* ---------- what leaders remember ----------
     Beyond grievances (wrongs, which fade), every leader keeps a short record of what each nation has done to them
     and in front of them: gifts, help in war, cities freed or burned, nuclear weapons, broken word, honest trade.
     Each deed weighs on their opinion, fading by half every MEMORY.half turns (longer games, longer memories).
     cv.deeds[other] = [{ t, v, x }] */
  var MEM = R.MEMORY;
  function remember(a, b, v, text) {
    var A = civ(a); if (!A || !isNation(A) || !isNation(civ(b)) || a === b || !v) return;
    A.deeds = A.deeds || {}; var l = A.deeds[b] = A.deeds[b] || [];
    var last = l[l.length - 1];
    if (last && last.x === text && S.turn - last.t <= 3) { last.v = Math.max(-MEM.cap, Math.min(MEM.cap, last.v + v)); last.t = S.turn; }
    else { l.push({ t: S.turn, v: v, x: text }); if (l.length > MEM.keep) l.shift(); }
    for (var tk in turnCache) if (tk.charAt(0) === 'o') delete turnCache[tk];      // opinions are cached per turn; this changes them
  }
  /* everyone who knows b sees it: they remember too, at `share` of the weight */
  function witnessed(b, v, text, share, except) {
    S.civs.forEach(function (o) { if (isNation(o) && o.alive && o.id !== b && o.met[b] && o.id !== except) remember(o.id, b, Math.round(v * share) || (v < 0 ? -1 : 1), text); });
  }
  function deedWeight(d) { return d.v * Math.pow(0.5, (S.turn - d.t) / Math.max(10, MEM.half * paceMul())); }
  function memoryOf(a, b) {
    var l = ((civ(a).deeds || {})[b]) || [];
    return l.map(function (d) { return { v: deedWeight(d), x: d.x, t: d.t }; }).filter(function (d) { return Math.abs(d.v) >= 0.5; });
  }
  /* the remembered deeds as opinion lines: the weightiest few, and their total within the cap */
  function memoryMods(a, b) {
    var m = memoryOf(a, b); if (!m.length) return [];
    var tot = m.reduce(function (s, d) { return s + d.v; }, 0), scale = Math.abs(tot) > MEM.cap ? MEM.cap / Math.abs(tot) : 1;
    m.sort(function (p, q) { return Math.abs(q.v) - Math.abs(p.v); });
    return m.slice(0, 4).map(function (d) { return { v: Math.round(d.v * scale), k: 'memory', x: 'They remember: ' + d.x + ' (' + yearOf(d.t) + ')' }; }).filter(function (o) { return o.v; });
  }
  function deedsFromEvent(e) {
    if (e.type === 'razed' && e.civ != null && e.other != null && isNation(civ(e.civ))) {
      remember(e.other, e.civ, -20, 'burned one of our cities');
      witnessed(e.civ, -6, 'burned a city to the ground', 1, e.other);
    } else if (e.type === 'nuke' && e.civ != null && isNation(civ(e.civ))) {
      witnessed(e.civ, -15, 'used a nuclear weapon', 1, -1);
    } else if (e.type === 'liberated' && e.civ != null && e.other != null) {
      remember(e.other, e.civ, 25, 'set our people free');
    }
  }

  /* ---------- wonder races ----------
     Every wonder under way in the world: who, where, how far along and roughly how many turns are left. */
  function wonderRaces() {
    var out = [];
    S.cities.forEach(function (c) {
      if (!c.build || !B[c.build] || !B[c.build].wonder) return;
      var cost = itemCost(c.build, c.civ, c), p = Math.max(1, cityYield(c).p);
      out.push({ w: c.build, civ: c.civ, city: c.id, name: c.name, pct: Math.min(1, c.shields / Math.max(1, cost)), left: Math.max(1, Math.ceil((cost - c.shields) / p)) });
    });
    return out;
  }
