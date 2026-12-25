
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
  /* the terms the winner a asks of loser b, spending its war points greedily (a city first, then reparations, a border
     zone, an end to alliances with a's enemies, then gold a turn), or null if a has too few points */
  function peaceTerms(a, b) {
    if (!atWar(a, b)) return null;
    var pts = warPoints(a, b); if (pts < R.TERMS.min) return null;
    var opts = termOptions(a, b), picks = [], left = pts;
    function take(p) { if (p && p.cost <= left) { picks.push(p); left -= p.cost; return true; } return false; }
    if (citiesOf(b).length >= 3) take(opts.filter(function (o) { return o.k === 'cede'; }).sort(function (x, y) { return x.cost - y.cost; })[0]);
    var rep = opts.filter(function (o) { return o.k === 'rep'; })[0];
    if (rep && left >= R.TERMS.rep100) { var amt = Math.min(rep.amt, Math.floor(civ(b).gold * 0.3 / 50) * 50, Math.floor(left / R.TERMS.rep100) * 100); if (amt >= 50) take({ k: 'rep', amt: amt, cost: Math.ceil(amt / 100 * R.TERMS.rep100), text: amt + ' gold in reparations' }); }
    take(opts.filter(function (o) { return o.k === 'dmz'; })[0]);
    opts.filter(function (o) { return o.k === 'ally' && atWar(a, o.id); }).forEach(take);
    var g = opts.filter(function (o) { return o.k === 'gpt'; })[0];
    if (g && left >= R.TERMS.gpt * 2) { var n = Math.min(g.amt, Math.floor(left / R.TERMS.gpt)); take({ k: 'gpt', amt: n, cost: n * R.TERMS.gpt, text: n + ' gold a turn' }); }
    if (!picks.length) return null;
    var t = buildTerms(a, b, picks); t.pts = pts; return t;
  }
  /* peace with terms: b gives a the city and/or pays gold every turn */
  function acceptTerms(a, b, t) {
    if (!atWar(a, b)) return { err: 'They are not at war.' };
    if (t && t.cede) { var c = cityById(t.cede); if (c && c.civ === b && !c.b.palace) flipCity(c, a); }
    if (t && t.rep) { var paid = Math.min(t.rep, Math.max(0, civ(b).gold)); civ(b).gold -= paid; civ(a).gold += paid; }
    if (t && t.ally) t.ally.forEach(function (x) { if (allied(b, x)) breakAlliance(b, x); });
    makePeace(a, b);
    if (t && t.gpt) addDeal({ a: b, b: a, k: 'gpt', amt: t.gpt, until: S.turn + WP.gptTurns, forced: 1 });
    if (t && t.dmz) addDmz(a, b);
    if (t && (t.cede || t.gpt || t.dmz || t.rep || (t.ally && t.ally.length))) emit({ type: 'peaceterms', civ: a, other: b, text: Nm(civ(b)) + ' accepted peace on the terms of ' + nm(civ(a)) + ': ' + termText(t) + '.' });
    return { ok: 1 };
  }
  function termText(t) {
    var p = []; if (t.cede) { var c = cityById(t.cede); p.push('giving up ' + (c ? c.name : 'a city')); }
    if (t.rep) p.push(t.rep + ' gold in reparations');
    if (t.ally) t.ally.forEach(function (x) { p.push('ending their alliance with the ' + civ(x).name); }); if (t.gpt) p.push(t.gpt + ' gold a turn for ' + WP.gptTurns + ' turns'); if (t.dmz) p.push('keeping armies ' + R.DMZ.range + '+ tiles from the winner\u2019s cities for ' + R.DMZ.turns + ' turns');
    return p.join(' and ') || 'no terms';
  }
