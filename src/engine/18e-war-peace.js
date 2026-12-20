
  /* ---------- war weariness, war goals and peace terms ----------
     cv.weary[o]: how tired a nation is of its war with o (units and cities lost, and every turn of fighting);
     it fades in peacetime. The side that is clearly winning sets terms for peace: a city near its border,
     or gold every turn for 20 turns. */
  var WP = R.WARPEACE;
  function weary(a, b) { return ((civ(a).weary || {})[b]) || 0; }
  function addWeary(a, b, n) { var cv = civ(a); if (!cv || cv.barb || cv.cs) return; cv.weary = cv.weary || {}; cv.weary[b] = Math.max(0, (cv.weary[b] || 0) + n); }
  function wearyTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !isNation(cv)) return;
      S.civs.forEach(function (o) {
        if (o === cv || !isNation(o)) return;
        if (atWar(cv.id, o.id)) addWeary(cv.id, o.id, WP.perTurn);
        else if (cv.weary && cv.weary[o.id]) { cv.weary[o.id] = Math.max(0, cv.weary[o.id] * WP.fade - 0.5); if (!cv.weary[o.id]) delete cv.weary[o.id]; }
      });
    });
  }
  /* who is winning: >1 means a is ahead of b (strength, cities taken, weariness) */
  function warScore(a, b) {
    var p = militaryPower(a) / Math.max(1, militaryPower(b));
    return p * (1 + weary(b, a) / 60) / (1 + weary(a, b) / 60);
  }
  /* the terms the winner a asks of loser b for peace, or null if a is not clearly winning */
  function peaceTerms(a, b) {
    if (!atWar(a, b)) return null;
    var sc = warScore(a, b); if (sc < WP.winBy) return null;
    var lc = citiesOf(b).filter(function (c) { return !c.b.palace; }), best = null, bd = 1e9;
    lc.forEach(function (c) {
      var d = 99; citiesOf(a).forEach(function (k) { d = Math.min(d, dist(k.x, k.y, c.x, c.y)); });
      // the nearest city to the winner, ideally one they already surround
      if (d < bd && d <= WP.cedeRange) { bd = d; best = c; }
    });
    var gpt = Math.max(2, Math.min(WP.gptMax, Math.round(citiesOf(b).length * 1.5)));
    // neighbours with cities close together: the loser also keeps its armies away from the winner's cities
    var near = citiesOf(b).some(function (c) { return citiesOf(a).some(function (k) { return dist(k.x, k.y, c.x, c.y) <= 10; }); });
    if (best && sc >= WP.cedeBy && citiesOf(b).length >= 3) return { cede: best.id, cityName: best.name, gpt: 0, dmz: near };
    return { cede: null, gpt: gpt, dmz: near };
  }
  /* peace with terms: b gives a the city and/or pays gold every turn */
  function acceptTerms(a, b, t) {
    if (!atWar(a, b)) return { err: 'They are not at war.' };
    if (t && t.cede) { var c = cityById(t.cede); if (c && c.civ === b && !c.b.palace) flipCity(c, a); }
    makePeace(a, b);
    if (t && t.gpt) addDeal({ a: b, b: a, k: 'gpt', amt: t.gpt, until: S.turn + WP.gptTurns, forced: 1 });
    if (t && t.dmz) addDmz(a, b);
    if (t && (t.cede || t.gpt || t.dmz)) emit({ type: 'peaceterms', civ: a, other: b, text: Nm(civ(b)) + ' accepted peace on the terms of ' + nm(civ(a)) + ': ' + termText(t) + '.' });
    return { ok: 1 };
  }
  function termText(t) {
    var p = []; if (t.cede) { var c = cityById(t.cede); p.push('giving up ' + (c ? c.name : 'a city')); } if (t.gpt) p.push(t.gpt + ' gold a turn for ' + WP.gptTurns + ' turns'); if (t.dmz) p.push('keeping armies ' + R.DMZ.range + '+ tiles from the winner\u2019s cities for ' + R.DMZ.turns + ' turns');
    return p.join(' and ') || 'no terms';
  }
