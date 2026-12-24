  /* ---------- history: scores for the graph, map snapshots for the replay ---------- */
  function popOf(cid) { var p = 0; citiesOf(cid).forEach(function (c) { p += c.size; }); return p; }
  function snapOwners() {
    // one character per tile: '.' sea, '-' unclaimed land, 'A'+civ id for owned land, lower case for a city
    var out = '';
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i];
      if (T[t.t].water) { out += '.'; continue; }
      var o = t.own >= 0 && cmap[t.own] ? cmap[t.own] : null;
      if (!o) { out += '-'; continue; }
      out += snapCh(o.civ, o.x === xOf(i) && o.y === (yOf(i)));
    }
    // run-length encode
    var rle = '', k = 0;
    while (k < out.length) { var ch2 = out[k], n = 1; while (k + n < out.length && out[k + n] === ch2 && n < 999) n++; rle += (n > 1 ? n : '') + ch2; k += n; }
    return rle;
  }
  /* nations 0-25 are A-Z (a-z for a city); later ids (city-states) use Latin Extended-A pairs */
  function snapCh(id, city) { if (id < 26) { var ch = String.fromCharCode(65 + id); return city ? ch.toLowerCase() : ch; } return String.fromCharCode(0x100 + (id - 26) * 2 + (city ? 1 : 0)); }
  function snapId(ch) { var n = ch.charCodeAt(0); return n >= 0x100 ? 26 + ((n - 0x100) >> 1) : ch.toUpperCase().charCodeAt(0) - 65; }
  function snapCity(ch) { var n = ch.charCodeAt(0); return n >= 0x100 ? (n - 0x100) % 2 === 1 : ch !== ch.toUpperCase(); }
  function unRLE(r, len) { var out = '', num = ''; for (var i = 0; i < r.length; i++) { var c = r[i]; if (c >= '0' && c <= '9') num += c; else { out += c.repeat(num ? +num : 1); num = ''; } } return out; }
  function recordHistory() {
    S.hist = S.hist || []; S.snaps = S.snaps || [];
    if (S.turn % 2 === 0) {
      var live = function (f) { return S.civs.map(function (c) { return !isNation(c) || !c.alive ? 0 : f(c); }); };
      S.hist.push({ t: S.turn, s: live(function (c) { return score(c.id); }), p: S.civs.map(function (c) { return isNation(c) ? popOf(c.id) : 0; }),
        r: live(function (c) { return Object.keys(c.techs).length; }), m: live(function (c) { return Math.round(militaryPower(c.id)); }), c: live(function (c) { return Math.round(c.culture || 0); }),
        n: live(function (c) { return citiesOf(c.id).length; }), g: live(function (c) { return Math.round(c.gold || 0); }) });
    }
    if (S.turn % (S.w * S.h > 5000 ? 8 : 4) === 0 || S.turn === 2) S.snaps.push({ t: S.turn, m: snapOwners() });
  }
  /* ---------- the United Nations ---------- */
  function unCheck() {
    if (S.over || S.wonders.un == null || (S.vic && S.vic.diplo === false)) return;
    var home = cmap[S.wonders.un]; if (!home) return;
    S.unNext = S.unNext || S.turn + 2;
    if (S.turn < S.unNext) return;
    S.unNext = S.turn + R.UN.every;
    var owner = home.civ, alive = S.civs.filter(function (c) { return c.alive && isNation(c); });
    if (!isNation(civ(owner))) return;
    var rival = alive.filter(function (c) { return c.id !== owner; }).sort(function (a, b) { return popOf(b.id) - popOf(a.id); })[0];
    if (!rival) return;
    S.unVote = { cands: [owner, rival.id], turn: S.turn };
    var voters = alive.filter(function (c) { return c.human && S.unVote.cands.indexOf(c.id) < 0; });
    if (voters.length) { voters.forEach(function (h) { pendFor({ from: owner, kind: 'unvote', cands: S.unVote.cands }, h.id); }); return; }
    finishVote(null);
  }
  /* humanChoice: the civ id the human votes for, or -1 to abstain (ignored if no human) */
  function finishVote(humanChoice) {
    var v = S.unVote; if (!v) return null;
    S.unVote = null;
    var tally = {}, total = 0, picks = {};
    v.cands.forEach(function (k) { tally[k] = 0; });
    S.civs.forEach(function (c) {
      if (!c.alive || !isNation(c)) return;
      var pop = popOf(c.id); total += pop;
      var pick;
      if (v.cands.indexOf(c.id) >= 0) pick = c.id;
      else if (c.human) pick = humanChoice && typeof humanChoice === 'object' ? (humanChoice.byCiv[c.id] != null ? humanChoice.byCiv[c.id] : -1) : humanChoice;
      else {
        var a = v.cands[0], b = v.cands[1];
        var sa = att(c.id, a) + (allied(c.id, a) ? 40 : 0) - (atWar(c.id, a) ? 100 : 0) + (c.met[a] ? 0 : -20);
        var sb = att(c.id, b) + (allied(c.id, b) ? 40 : 0) - (atWar(c.id, b) ? 100 : 0) + (c.met[b] ? 0 : -20);
        pick = Math.abs(sa - sb) < 20 ? -1 : sa > sb ? (sa >= 25 ? a : -1) : (sb >= 25 ? b : -1);
      }
      picks[c.id] = pick;
      if (pick != null && pick >= 0 && tally[pick] != null) tally[pick] += pop;
    });
    // city-states vote with their ally
    S.civs.forEach(function (c) {
      if (!c.alive || !c.cs) return;
      var pop = popOf(c.id), a = c.csAlly, pick = -1; total += pop;
      if (a >= 0) pick = v.cands.indexOf(a) >= 0 ? a : picks[a];
      if (pick != null && pick >= 0 && tally[pick] != null) tally[pick] += pop;
    });
    var winner = null;
    v.cands.forEach(function (k) { if (total && tally[k] / total >= R.UN.need) winner = k; });
    var txt = 'United Nations vote for World Leader: ' + v.cands.map(function (k) { return civ(k).name + ' ' + Math.round(tally[k] / Math.max(1, total) * 100) + '%'; }).join(', ') + ' (two thirds of the world\u2019s people needed).';
    emit({ type: 'unvote', civ: -1, text: winner != null ? txt + ' The ' + civ(winner).name + ' are elected World Leader!' : txt + ' No one is elected.', tally: tally, total: total });
    S.unLast = { tally: tally, total: total, turn: S.turn };
    if (winner != null) S.unWinner = winner;
    checkOver();
    return { tally: tally, total: total, winner: winner };
  }

  function visibility(cid) {
    var v = new Uint8Array(S.w * S.h);
    function mark(x, y, r) { for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var X = x + dx, Y = y + dy; if (inb(X, Y)) v[idx(X, Y)] = 1; } }
    var extra = fx(cid).sight || 0;
    var shipX = fx(cid).shipSight || 0, radar = fx(cid).radar;
    S.units.forEach(function (u) { if (u.civ === cid) { var t = tile(u.x, u.y).t; mark(u.x, u.y, (U[u.type].sight || (isAir(u) || t === 'hills' || t === 'mountains' ? 2 : 1)) + extra + (isShip(u) ? shipX : 0)); } });
    S.cities.forEach(function (c) { if (c.civ === cid) { RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (inb(X, Y)) v[idx(X, Y)] = 1; }); mark(c.x, c.y, radar ? 4 : 2); } });
    var cv = civ(cid), added = 0;
    if (fx(cid).satSight) v.fill(1);       // Spy Satellites: the whole world, as it is now
    if (cv.explored) for (var i = 0; i < v.length; i++) if (v[i] && !cv.explored[i]) { cv.explored[i] = 1; added++; }
    if (isNation(cv)) (S.nws || []).forEach(function (w) { if (v[idx(w.x, w.y)] && !(cv.nwSeen || {})[w.k]) nwFound(cid, w); });
    return { vis: v, added: added };
  }

  function yearOf(turn) {
    var x = Math.min(turn - 1, maxTurns()) / maxTurns();
    var y = -4000 + 6000 * (1 - Math.pow(1 - x * 0.97, 2.3)) / (1 - Math.pow(0.03, 2.3));
    y = y < -1000 ? Math.round(y / 10) * 10 : Math.round(y);
    if (y === 0) y = 1;
    return y < 0 ? (-y) + ' BC' : y + ' AD';
  }

