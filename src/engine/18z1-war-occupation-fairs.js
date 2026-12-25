  /* ---------- the war tally and peace terms of your choosing ----------
     S.tally['a,b'] = { since, w: { cid: battles won }, c: { cid: cities taken } } for the war that began at `since`.
     warPoints(a, b), -100..100, is a's war score over b: battles and cities won, the balance of armies and weariness.
     The winner spends points on terms (R.TERMS): a city near its border, reparations in gold, gold every turn, a border
     zone with no armies, or an end to the loser's alliances. */
  var TM = R.TERMS;
  function tallyOf(a, b) {
    S.tally = S.tally || {};
    var k = a < b ? a + ',' + b : b + ',' + a, st = Math.max(civ(a).war[b] || 0, civ(b).war[a] || 0), t = S.tally[k];
    if (!t || t.since !== st) t = S.tally[k] = { since: st, w: {}, c: {} };
    return t;
  }
  function tallyWin(win, lose, city) {
    if (!civ(win) || !civ(lose) || !isNation(civ(win)) || !isNation(civ(lose)) || !atWar(win, lose)) return;
    var t = tallyOf(win, lose); if (city) t.c[win] = (t.c[win] || 0) + 1; else t.w[win] = (t.w[win] || 0) + 1;
  }
  function warPoints(a, b) {
    if (!atWar(a, b)) return 0;
    var t = tallyOf(a, b), bw = (t.w[a] || 0) - (t.w[b] || 0), cw = (t.c[a] || 0) - (t.c[b] || 0);
    var pr = Math.log(Math.max(0.25, Math.min(4, militaryPower(a) / Math.max(1, militaryPower(b))))) / Math.LN2;
    return Math.max(-100, Math.min(100, Math.round(bw * TM.battle + cw * TM.city + pr * TM.power + (weary(b, a) - weary(a, b)) / 4)));
  }
  /* what a could ask of b, each with its price in war points */
  function termOptions(a, b) {
    var out = [], L = civ(b);
    citiesOf(b).forEach(function (c) {
      if (c.b.palace) return;
      var d = 99; citiesOf(a).forEach(function (k) { d = Math.min(d, dist(k.x, k.y, c.x, c.y)); });
      if (d <= R.WARPEACE.cedeRange) out.push({ k: 'cede', id: c.id, cost: TM.cede + c.size * 2, text: 'the city of ' + c.name + ' (size ' + c.size + ')' });
    });
    var rep = Math.min(Math.floor(L.gold / 50) * 50, TM.repMax); if (rep >= 50) out.push({ k: 'rep', amt: rep, cost: Math.ceil(rep / 100 * TM.rep100), text: rep + ' gold in reparations' });
    var gpt = Math.max(2, Math.min(R.WARPEACE.gptMax, Math.round(citiesOf(b).length * 1.5))); out.push({ k: 'gpt', amt: gpt, cost: gpt * TM.gpt, text: gpt + ' gold a turn for ' + R.WARPEACE.gptTurns + ' turns' });
    if (citiesOf(b).some(function (c) { return citiesOf(a).some(function (k) { return dist(k.x, k.y, c.x, c.y) <= 10; }); })) out.push({ k: 'dmz', cost: TM.dmz, text: 'no armies within ' + R.DMZ.range + ' tiles of your cities' });
    S.civs.forEach(function (o) { if (o.alive && o.id !== a && allied(b, o.id)) out.push({ k: 'ally', id: o.id, cost: TM.ally, text: 'an end to their alliance with the ' + o.name }); });
    return out;
  }
  function termsCost(t) { return (t._cost != null) ? t._cost : 0; }
  /* turn a list of chosen options into terms */
  function buildTerms(a, b, picks) {
    var t = { cede: null, gpt: 0, dmz: false, rep: 0, ally: [], _cost: 0 };
    picks.forEach(function (p) {
      t._cost += p.cost;
      if (p.k === 'cede') { t.cede = p.id; t.cityName = (cityById(p.id) || {}).name; }
      else if (p.k === 'rep') t.rep = p.amt; else if (p.k === 'gpt') t.gpt = p.amt; else if (p.k === 'dmz') t.dmz = true; else if (p.k === 'ally') t.ally.push(p.id);
    });
    return t;
  }

  /* after every melee fight: the war tally, and whatever the scenario does with battles */
  function combatAfter(u, d, won, x, y) {
    var w = won ? u : d, l = won ? d : u;
    tallyWin(w.civ, l.civ, false);
    reignAdd(w.civ, 'b');
    if (isShip(l) && S.units.indexOf(l) < 0) addWreck(l);
    if (typeof twistCombat === 'function') twistCombat(u, d, won, x, y);
  }

  /* ---------- occupation and puppets ----------
     A conquered city is occupied (c.occ turns): it yields less, and one citizen is unhappy, until it settles. A garrison
     and a courthouse each settle it a turn faster. The conqueror may instead make it a puppet (c.puppet): no occupation,
     it picks its own builds and makes a quarter less science and culture, and it does not count towards empire size.
     A puppet can be annexed at any time; it is then occupied for half the usual time. */
  var OC = R.OCCUPY;
  function occupy(c, by) { if (!isNation(civ(by))) return; c.occ = OC.turns; delete c.puppet; }
  function occCut(c) { return c.occ ? OC.cut * c.occ / OC.turns : 0; }
  function occTick() {
    S.cities.forEach(function (c) {
      if (!c.occ) return;
      var dec = 1 + (unitsAt(c.x, c.y).some(function (u) { return u.civ === c.civ && isMil(u) && !u.on; }) ? 1 : 0) + (hasB(c, 'courthouse') ? 1 : 0);
      c.occ = Math.max(0, c.occ - dec);
      if (!c.occ) { delete c.occ; emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: c.name + ' has settled under your rule: the occupation is over.' }); }
    });
  }
  function makePuppet(cid, cityId) {
    var c = cityById(cityId); if (!c || c.civ !== cid) return { err: 'Not your city.' };
    c.puppet = 1; delete c.occ; c.queue = []; c.build = AI.chooseBuild(c); fxChanged();
    emit({ type: 'info', civ: cid, x: c.x, y: c.y, city: c.id, text: c.name + ' is now a puppet state: it chooses its own builds.' });
    return { ok: 1 };
  }
  function annex(cid, cityId) {
    var c = cityById(cityId); if (!c || c.civ !== cid || !c.puppet) return { err: 'Not a puppet.' };
    delete c.puppet; c.occ = Math.ceil(OC.turns / 2); fxChanged();
    emit({ type: 'info', civ: cid, x: c.x, y: c.y, city: c.id, text: c.name + ' is annexed. It will take ' + c.occ + ' turns to settle.' });
    return { ok: 1 };
  }

  /* ---------- trade fairs ----------
     Once every R.FAIR.every turns, a nation may hold a fair in a city with a marketplace: it pays the cost, and every
     trade route between it and another nation brings gold; the host city gains culture and the guests think better of it. */
  var FR = R.FAIR;
  function foreignRoutes(cid) {
    var n = 0, guests = {};
    S.cities.forEach(function (c) {
      (c.routes || []).forEach(function (id) {
        var o = cityById(id); if (!o) return;
        if (c.civ === cid && o.civ !== cid && isNation(civ(o.civ))) { n++; guests[o.civ] = 1; }
        else if (o.civ === cid && c.civ !== cid && isNation(civ(c.civ))) { n++; guests[c.civ] = 1; }
      });
    });
    return { n: n, guests: Object.keys(guests).map(Number) };
  }
  function fairBlock(cid, c) {
    var cv = civ(cid);
    if (!c || c.civ !== cid) return 'Not your city.';
    if (!hasB(c, 'marketplace')) return 'A fair needs a Marketplace.';
    var wait = FR.every - (S.turn - (cv.fairAt == null ? -999 : cv.fairAt)); if (wait > 0) return 'Your last fair was too recent: ' + wait + ' more turns.';
    if (foreignRoutes(cid).n < FR.minRoutes) return 'No trade routes with other nations: no one would come.';
    if (cv.gold < FR.cost) return 'A fair costs ' + FR.cost + ' gold.';
    return null;
  }
  function holdFair(cid, cityId) {
    var c = cityById(cityId), bl = fairBlock(cid, c); if (bl) return { err: bl };
    var cv = civ(cid), fr = foreignRoutes(cid), gain = fr.n * FR.perRoute, cul = FR.culture * (1 + eraOf(cv));
    cv.gold += gain - FR.cost; cv.fairAt = S.turn;
    c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
    fr.guests.forEach(function (g) { adjAtt(g, cid, FR.att); });
    emit({ type: 'fair', civ: cid, x: c.x, y: c.y, city: c.id, text: 'The great fair of ' + c.name + ': merchants of ' + fr.guests.length + ' nation' + (fr.guests.length === 1 ? '' : 's') + ' came, bringing ' + gain + ' gold, and the city gained ' + cul + ' culture.' });
    return { ok: 1, gain: gain, cul: cul, guests: fr.guests.length };
  }

  /* ---------- victory parades ----------
     Winning a famous battle, or taking an enemy capital, brings a triumph in the capital: two more content citizens for
     R.TRIUMPH.turns turns, culture, and a monument raised beside the city (tile.monu = { by, n, t, era }). */
  var TR = R.TRIUMPH;
  function triumph(cid, why) {
    var cv = civ(cid); if (!cv || !isNation(cv)) return;
    var cap = citiesOf(cid).filter(function (c) { return c.b.palace; })[0]; if (!cap) return;
    cap.triumph = S.turn + TR.turns;
    var cul = TR.culture * (1 + eraOf(cv)); cap.cul = (cap.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
    var era = eraOf(cv), kind = era >= 4 ? 'Victory Column' : 'Triumphal Arch', spot = null;
    for (var r = 1; r <= 2 && !spot; r++) for (var dy = -r; dy <= r && !spot; dy++) for (var dx = -r; dx <= r && !spot; dx++) {
      var X = cap.x + dx, Y = cap.y + dy; if (!inb(X, Y) || (dx === 0 && dy === 0)) continue;
      var t = tile(X, Y); if (!isWater(X, Y) && !t.monu && !cityAt(X, Y) && t.t !== 'mountains' && t.owner === cid) spot = [X, Y];
    }
    var name = kind + ' of ' + why;
    if (spot) tile(spot[0], spot[1]).monu = { by: cid, n: name, t: S.turn, era: era };
    emit({ type: 'triumph', civ: cid, x: cap.x, y: cap.y, city: cap.id, text: 'A triumph in ' + cap.name + ' for ' + why + '! ' + (spot ? 'The ' + name + ' rises beside the city.' : '') });
  }
