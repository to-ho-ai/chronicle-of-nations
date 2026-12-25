
  /* ---------- aids for the player: reach, ranges, sites, who works what, history, the cost of war, pins ---------- */

  /* where a unit could stand, and what it could strike, on its next turn (full moves, ignoring other units) */
  function enemyReach(u) {
    var sea = isShip(u), air = isAir(u), mv = fullMv(u), N = S.tiles.length, best = new Int16Array(N).fill(-1);
    var s0 = idx(u.x, u.y), q = [[u.x, u.y, mv]], stand = [s0];
    best[s0] = mv;
    for (var h = 0; h < q.length && h < 4000; h++) {
      var p = q[h];
      for (var d = 0; d < 8; d++) {
        var X = p[0] + DIR8[d][0], Y = p[1] + DIR8[d][1]; if (!inb(X, Y)) continue;
        var j = idx(X, Y); if (isPole(X, Y) && !air) continue;
        var w = isWater(X, Y); if (!air && (sea ? !w : w)) continue;
        if (cityAt(X, Y) && cityAt(X, Y).civ !== u.civ) continue;
        var left = Math.max(0, p[2] - (air ? 3 : moveCost(p[0], p[1], X, Y, u)));
        if (left <= best[j]) continue;
        if (best[j] < 0) stand.push(j);
        best[j] = left;
        if (left > 0) { var c = canon(X, Y); q.push([c[0], c[1], left]); }
      }
    }
    var reach = rangeOf(u) || 1, strike = {};
    // it can attack any tile next to (or in range of) a tile it reaches with moves to spare
    if (U[u.type].a > 0) stand.forEach(function (i) {
      if (i !== s0 && best[i] <= 0 && !rangeOf(u)) return;
      var x = xOf(i), y = yOf(i);
      strike[i] = 1;
      for (var dy = -reach; dy <= reach; dy++) for (var dx = -reach; dx <= reach; dx++) {
        if (!inb(x + dx, y + dy)) continue;
        var cc = canon(x + dx, y + dy), k = idx(cc[0], cc[1]);
        if (!air && !sea && isWater(cc[0], cc[1]) && !rangeOf(u)) continue;
        strike[k] = 1;
      }
    });
    return { stand: stand, strike: Object.keys(strike).map(Number) };
  }

  /* how far an aircraft can fly now, how far before it must land, and where it can refuel */
  function airReach(u) {
    var ut = U[u.type], per = Math.floor(fullMv(u) / 3), fuel = ut.fuel ? (u.fl == null ? ut.fuel : u.fl) : 0;
    var max = ut.fuel ? per * fuel : per, bases = [];
    S.cities.forEach(function (c) { if ((c.civ === u.civ || allied(c.civ, u.civ)) && dist(c.x, c.y, u.x, u.y) <= max) bases.push([c.x, c.y, 'city']); });
    S.tiles.forEach(function (t, i) { if (t.airbase && dist(xOf(i), yOf(i), u.x, u.y) <= max) bases.push([xOf(i), yOf(i), 'airbase']); });
    S.units.forEach(function (v) { if (v.civ === u.civ && U[v.type].aircap && dist(v.x, v.y, u.x, u.y) <= max) bases.push([v.x, v.y, 'carrier']); });
    return { now: Math.floor(u.mv / 3), max: max, fuel: fuel, bases: bases };
  }

  /* the tiles a new city on (x, y) would claim straight away */
  function foundPreview(cid, x, y) {
    var out = [];
    RAD.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (inb(X, Y) && (tile(X, Y).own < 0 || (d[0] === 0 && d[1] === 0))) out.push(idx(X, Y)); });
    return out;
  }

  /* the city working a tile, if any */
  function workedBy(x, y) {
    var i = idx(x, y), t = S.tiles[i], c = t.own >= 0 ? cmap[t.own] : null;
    if (c && (c.worked || []).indexOf(i) >= 0) return c;
    if (c && c.x === x && c.y === y) return c;
    return null;
  }

  /* every trade route a caravan could open from its home city, best first */
  function routeOptions(u) {
    var home = cmap[u.home]; if (!home) return [];
    var out = [];
    S.cities.forEach(function (c) {
      if (c === home || (c.civ !== u.civ && !civ(u.civ).met[c.civ])) return;
      if (civ(u.civ).explored && !civ(u.civ).explored[idx(c.x, c.y)]) return;
      var why = canRoute(u, c), v = routeValue(home, c), d = dist(u.x, u.y, c.x, c.y);
      out.push({ city: c, value: v, bonus: v * 8, dist: d, why: why, foreign: c.civ !== u.civ, sea: tile(home.x, home.y).c !== tile(c.x, c.y).c });
    });
    out.sort(function (a, b) { return (a.why ? 1 : 0) - (b.why ? 1 : 0) || b.value - a.value || a.dist - b.dist; });
    return out;
  }

  /* what declaring war on b would cost a */
  function warCost(a, b) {
    var lines = [], B = civ(b), just = justified(a, b) || isCS(b) || isBarb(b);
    if (napWith(a, b)) lines.push('This breaks your non-aggression pact with them: every nation that knows you will think less of you (\u2212' + R.NAP.betray + '), and the ' + B.name + ' far less.');
    if (isNation(B)) {
      lines.push(just ? 'You have reason enough (grievances or a Congress condemnation): their opinion of you falls, but other nations will not hold it against you.'
                      : 'An unprovoked war: the ' + B.name + ' will think much worse of you (\u221260) and hold a grievance, and every nation that hears of it will remember you started it.');
      if (allied(a, b)) lines.push('Your alliance with them ends, and they will remember the betrayal.');
      if (B.master === a) lines.push('They are your vassal: attacking them sets them free.');
      if (civ(a).master === b) lines.push('They are your master: this is a revolt, and you stop paying tribute.');
      var deals = dealsOf(a).filter(function (d) { return d.a === b || d.b === b; });
      if (deals.length) lines.push('Your ' + deals.length + ' deal' + (deals.length > 1 ? 's' : '') + ' with them (gold every turn, research) will end.');
      if (hasOB(a, b)) lines.push('Open borders end: your units in their land, and theirs in yours, will be sent home.');
      if (S.cities.some(function (c) { return c.civ === a && (c.routes || []).some(function (id) { return cmap[id] && cmap[id].civ === b; }); })) lines.push('Trade routes between your cities and theirs stop earning while the war lasts.');
      S.civs.forEach(function (c) {
        if (c.id === a || c.id === b || !c.alive || c.barb || c.cs) return;
        if (allied(b, c.id) && !atWar(c.id, a) && c.met[a]) lines.push((c.human ? 'Your ally the ' : 'The ') + c.name + ' (their ally) ' + (att(c.id, b) > 0 ? 'will almost certainly join the war against you.' : 'may join the war against you.'));
        if (c.master === b && !atWar(c.id, a)) lines.push('The ' + c.name + ', their vassal, will fight you too.');
      });
      if (B.master != null && B.master !== a && !atWar(B.master, a)) lines.push('Their master, the ' + civ(B.master).name + ', will come to defend them.');
      var css = S.civs.filter(function (c) { return c.cs && c.alive && c.csAlly === b; });
      if (css.length) lines.push('City-states allied to them (' + css.map(function (c) { return c.name; }).join(', ') + ') will be at war with you as well.');
    } else if (isCS(b)) {
      lines.push(B.name + ' will hate you (its influence with you collapses) and ask every nation for help against you.');
      if (B.csAlly != null && B.csAlly >= 0 && B.csAlly !== a) lines.push('Its ally, the ' + civ(B.csAlly).name + ', will not be pleased.');
    }
    return lines;
  }

  /* a record of what has passed between two nations: wars, peace, deals, gifts and slights */
  var HIST_TYPES = { war: 1, peace: 1, diplo: 1, deal: 1, vassal: 1, alliance: 1, contact: 1, captured: 1, razed: 1, liberated: 1, spy: 1, sacked: 1, flip: 1, civilwar: 1, route: 1, emergency: 1 };
  function histKey(a, b) { return a < b ? a + ',' + b : b + ',' + a; }
  function histAdd(a, b, text, kind) {
    if (a == null || b == null || a < 0 || b < 0 || a === b) return;
    if (!isNation(civ(a)) && !isNation(civ(b))) return;
    S.dhist = S.dhist || {}; var k = histKey(a, b), l = S.dhist[k] = S.dhist[k] || [];
    if (l.length && l[l.length - 1].x === text && l[l.length - 1].t === S.turn) return;
    l.push({ t: S.turn, x: text, k: kind || 'other' }); if (l.length > 80) l.shift();
  }
  function histOf(a, b) {
    var out = ((S.dhist || {})[histKey(a, b)] || []).slice();
    [[a, b], [b, a]].forEach(function (p) {
      (civ(p[0]).grLog || []).forEach(function (g) { if (g.by === p[1]) out.push({ t: g.t, x: 'Grievance: the ' + civ(p[1]).name + ' ' + g.x + '.', k: 'grievance' }); });
    });
    out.sort(function (x, y) { return x.t - y.t; });
    return out;
  }

  /* the player's own notes on the map */
  function pins(cid) { var cv = civ(cid); return cv.pins = cv.pins || []; }
  function addPin(cid, x, y, text) {
    var l = pins(cid), c = canon(x, y);
    for (var i = 0; i < l.length; i++) if (l[i].x === c[0] && l[i].y === c[1]) { l[i].text = text; return l[i]; }
    var p = { x: c[0], y: c[1], text: String(text || '').slice(0, 60), t: S.turn }; l.push(p); return p;
  }
  function removePin(cid, x, y) { var l = pins(cid), c = canon(x, y); civ(cid).pins = l.filter(function (p) { return p.x !== c[0] || p.y !== c[1]; }); }

  /* a worker sent to build a road all the way to a city: one step (or one stretch of road) at a time */
  function roadToStep(u) {
    var c = cmap[u.roadTo]; if (!c || U[u.type].kind !== 'worker') { u.roadTo = null; return 'done'; }
    if (u.job) return 'busy';
    var t = tile(u.x, u.y);
    if (!t.road && !cityAt(u.x, u.y) && !isWater(u.x, u.y) && !canImproveAt(u.civ, u.x, u.y, 'road')) { startJob(u, 'road'); return 'building'; }
    if (u.x === c.x && u.y === c.y) { u.roadTo = null; return 'done'; }
    var p = findPath(u, c.x, c.y, 4000);
    if (!p || !p.length) { u.roadTo = null; return 'blocked'; }
    var r = step(u, p[0][0], p[0][1]);
    if (r.err) { u.roadTo = null; return 'blocked'; }
    if (u.mv > 0) { var t2 = tile(u.x, u.y); if (!t2.road && !cityAt(u.x, u.y) && !canImproveAt(u.civ, u.x, u.y, 'road')) startJob(u, 'road'); }
    return 'moving';
  }
