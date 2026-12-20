
  /* ---------- named regions ----------
     Mountain ranges, deserts, great forests, lakes and seas get names when the world is made. Each is shown on the
     map (in its own colour and lettering) once you have seen its heart, and your explorers announce it the first time.
     S.regions = [{ n: name, k: kind, i: anchor tile, z: size }] */
  var SYL = { a: ['Ar', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Har', 'Ith', 'Kar', 'Lor', 'Mor', 'Nar', 'Or', 'Pel', 'Qua', 'Ral', 'Sar', 'Tor', 'Ul', 'Val', 'Wen', 'Yr', 'Zan', 'Ash', 'Bri', 'Cal', 'Dun', 'Esk', 'Gry'],
              b: ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ou', 'y', 'ea'], c: ['dor', 'mar', 'len', 'thas', 'ric', 'vale', 'mont', 'wyn', 'gard', 'stan', 'mere', 'ros', 'land', 'oth', 'ia', 'ane', 'is', 'ar', 'ent', 'ost'] };
  function regionName(r, kind, size) {
    var base = SYL.a[Math.floor(r() * SYL.a.length)] + (r() < 0.55 ? SYL.b[Math.floor(r() * SYL.b.length)] : '') + SYL.c[Math.floor(r() * SYL.c.length)];
    var pick = function (l) { return l[Math.floor(r() * l.length)]; };
    switch (kind) {
      case 'mountains': return pick(['the ' + base + ' Mountains', 'the ' + base + ' Range', 'the Peaks of ' + base, 'the ' + base + ' Heights']);
      case 'desert': return pick(['the ' + base + ' Desert', 'the ' + base + ' Sands', 'the Waste of ' + base]);
      case 'forest': return pick(['the ' + base + ' Forest', base + ' Wood', 'the ' + base + ' Wilds']);
      case 'jungle': return pick(['the ' + base + ' Jungle', 'the ' + base + ' Rainforest']);
      case 'lake': return pick(['Lake ' + base, base + ' Water', base + ' Mere']);
      case 'ocean': return pick(['the ' + base + ' Ocean', 'the Great ' + base + ' Sea']);
      default: return pick(['the ' + base + ' Sea', 'the Sea of ' + base, 'the ' + base + ' Gulf']);
    }
  }
  function makeRegions(seed) {
    var N = S.tiles.length, comp = new Int32Array(N).fill(-1), out = [], r = (function (s0) { var s = s0 >>> 0 || 1; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(seed || 7);
    var groupOf = function (t) { return t.t === 'mountains' || t.t === 'hills' ? 'mountains' : t.t === 'desert' ? 'desert' : t.t === 'forest' ? 'forest' : t.t === 'jungle' ? 'jungle' : T[t.t].water ? 'water' : null; };
    var used = {};
    for (var i = 0; i < N; i++) {
      if (comp[i] >= 0) continue;
      var t0 = S.tiles[i], g = groupOf(t0); if (!g || t0.pole) continue;
      var st = [i], members = [], mtn = 0; comp[i] = out.length;
      while (st.length) {
        var k = st.pop(); members.push(k); if (S.tiles[k].t === 'mountains') mtn++;
        var x = xOf(k), y = yOf(k);
        for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (!inb(X, Y)) continue; var n = idx(X, Y); if (comp[n] < 0 && !S.tiles[n].pole && groupOf(S.tiles[n]) === g) { comp[n] = comp[i]; st.push(n); } }
      }
      var min = { mountains: 5, desert: 6, forest: 9, jungle: 9, water: 4 }[g];
      if (members.length < min || (g === 'mountains' && mtn < 2)) { out.push(null); continue; }
      if (g === 'water') {
        // a body of water: a small enclosed one is a lake; a big one is split into seas of about 260 tiles each
        var lake = members.length <= 40 && !members.some(function (m) { return S.tiles[m].deep; });
        if (lake) { out.push(region(members, 'lake')); continue; }
        var parts = Math.max(1, Math.round(members.length / 260)), seeds = [];
        for (var p = 0; p < parts; p++) seeds.push(members[Math.floor(r() * members.length)]);
        var buckets = seeds.map(function () { return []; });
        members.forEach(function (m) { var best = 0, bd = 1e9, mx = xOf(m), my = yOf(m); seeds.forEach(function (sd, si) { var dd = dist(mx, my, xOf(sd), yOf(sd)); if (dd < bd) { bd = dd; best = si; } }); buckets[best].push(m); });
        out.push(null);
        buckets.forEach(function (b) { if (b.length >= 30) out.push(region(b, b.length >= 380 ? 'ocean' : 'sea')); });
        continue;
      }
      out.push(region(members, g));
    }
    function region(members, kind) {
      // the anchor: the member nearest the middle of the group
      var sx = 0, sy = 0; members.forEach(function (m) { sx += xOf(m); sy += yOf(m); }); sx /= members.length; sy /= members.length;
      var a = members[0], ad = 1e9; members.forEach(function (m) { var dd = Math.abs(xOf(m) - sx) + Math.abs(yOf(m) - sy); if (dd < ad) { ad = dd; a = m; } });
      var nm; for (var tries = 0; tries < 8; tries++) { nm = regionName(r, kind, members.length); if (!used[nm]) break; }
      used[nm] = 1;
      return { n: nm, k: kind, i: a, z: members.length };
    }
    S.regions = out.filter(Boolean);
  }
  function regionTick() {
    if (!S.regions) return;
    S.civs.forEach(function (cv) {
      if (!cv.human || !cv.alive || !cv.explored) return;
      var seen = cv.regSeen = cv.regSeen || {}, news = [];
      S.regions.forEach(function (rg, ri) { if (!seen[ri] && cv.explored[rg.i]) { seen[ri] = 1; if (S.turn > 1) news.push(rg); } });
      if (news.length === 1) emit({ type: 'info', civ: cv.id, x: xOf(news[0].i), y: yOf(news[0].i), text: 'Your explorers have charted ' + news[0].n + '.' });
      else if (news.length > 1) emit({ type: 'info', civ: cv.id, x: xOf(news[0].i), y: yOf(news[0].i), text: 'Your explorers have charted ' + news.slice(0, -1).map(function (q) { return q.n; }).join(', ') + ' and ' + news[news.length - 1].n + '.' });
    });
  }

  /* ---------- scars of war (shown on the map; no effect on play) ----------
     A captured city smokes for a few turns, a razed one leaves smoking ruins, and battlefields stay scorched a while.
     S.scars = [{ x, y, k: 'burn' | 'ruin' | 'battle', t, until }] */
  function scar(x, y, k, turns) {
    if (x == null || y == null) return;
    S.scars = (S.scars || []).filter(function (q) { return q.until > S.turn && !(q.x === x && q.y === y && q.k === k); });
    S.scars.push({ x: x, y: y, k: k, t: S.turn, until: S.turn + turns });
    if (S.scars.length > 160) S.scars.shift();
  }
  function scarsFromEvent(e) {
    if (e.type === 'captured' || e.type === 'sacked') scar(e.x, e.y, 'burn', 3);
    else if (e.type === 'razed') scar(e.x, e.y, 'ruin', 12);
    else if (e.type === 'combat' && !e.ranged) scar(e.x, e.y, 'battle', 4);
  }
