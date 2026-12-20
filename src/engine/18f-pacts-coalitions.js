
  /* ---------- defensive pacts ----------
     A pact is lighter than an alliance: for PACT.turns turns each side promises to defend the other if it is
     attacked, and nothing more. A computer leader honours it; you are asked, and breaking it is remembered.
     S.pacts = [{ a, b, until }] */
  var PC = R.PACT;
  function pactsOf(cid) { return (S.pacts || []).filter(function (p) { return p.a === cid || p.b === cid; }); }
  function hasPact(a, b) { return (S.pacts || []).some(function (p) { return (p.a === a && p.b === b) || (p.a === b && p.b === a); }); }
  function signPact(a, b) {
    if (hasPact(a, b) || atWar(a, b) || allied(a, b)) return { err: 'Not possible now.' };
    S.pacts = S.pacts || []; S.pacts.push({ a: a, b: b, until: S.turn + PC.turns });
    adjAtt(a, b, 8); adjAtt(b, a, 8);
    if (civ(a).human) whyNote(b, a, 'pact'); else whyNote(a, b, 'pact');
    emit({ type: 'pact', civ: a, other: b, quiet: !civ(a).human && !civ(b).human, text: Nm(civ(a)) + ' and ' + nm(civ(b)) + ' signed a defensive pact for ' + PC.turns + ' turns.' });
    return { ok: 1 };
  }
  function endPact(a, b, broken) {
    var had = hasPact(a, b); if (!had) return;
    S.pacts = S.pacts.filter(function (p) { return !((p.a === a && p.b === b) || (p.a === b && p.b === a)); });
    if (broken) { whyNote(a, b, 'broke'); adjAtt(b, a, -30); grieve(b, a, 20, 'broke our defensive pact'); remember(b, a, -15, 'broke their word to defend us'); witnessed(a, -4, 'broke a defensive pact', 1, b); emit({ type: 'pact', civ: a, other: b, text: Nm(civ(a)) + ' broke their defensive pact with ' + nm(civ(b)) + '.' }); }
  }
  function pactTick() {
    if (!S.pacts || !S.pacts.length) return;
    S.pacts = S.pacts.filter(function (p) {
      if (!civ(p.a).alive || !civ(p.b).alive) return false;
      if (S.turn < p.until) return true;
      emit({ type: 'pact', civ: p.a, other: p.b, quiet: !civ(p.a).human && !civ(p.b).human, text: 'The defensive pact between ' + nm(civ(p.a)) + ' and ' + nm(civ(p.b)) + ' has ended.' });
      return false;
    });
  }
  /* called when a attacks b: b's pact partners come to its defence */
  function pactCall(a, b) {
    pactsOf(b).forEach(function (p) {
      var c = p.a === b ? p.b : p.a; if (c === a || !civ(c).alive || atWar(c, a)) return;
      if (civ(c).human) { S.pending = S.pending || []; S.pending.push({ from: b, kind: 'pactcall', vs: a }); }
      else declareWar(c, a, b);
    });
  }

  /* ---------- coalitions against a runaway leader ----------
     When one nation pulls far ahead (close to a victory, or far ahead on score), others who do not love
     them band together: they trade less with the leader, defend each other against it, and are readier to
     go to war with it. The coalition breaks up once the leader is caught. S.coalition = { vs, members, since } */
  var CO = R.COALITION;
  function runaway() {
    var alive = S.civs.filter(function (c) { return c.alive && isNation(c); }); if (alive.length < 3 || S.turn < CO.from) return null;
    var best = null, bp = 0;
    alive.forEach(function (c) { var v = victoryOf(c); ['space', 'culture', 'diplo', 'conquest'].forEach(function (k) { if (v[k].on && v[k].p > bp) { bp = v[k].p; best = c; } }); });
    var sc = alive.map(function (c) { return [c, score(c.id)]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (bp >= CO.near) return { civ: best, why: 'near victory' };
    if (sc[0][1] > sc[1][1] * CO.scoreLead && sc[0][1] > 120) return { civ: sc[0][0], why: 'far ahead' };
    return null;
  }
  function inCoalition(cid) { return !!(S.coalition && S.coalition.members.indexOf(cid) >= 0); }
  function coalitionVs() { return S.coalition ? S.coalition.vs : null; }
  function coalitionTick() {
    if (S.turn % 5) return;
    var co = S.coalition;
    if (co) {
      var L = civ(co.vs), still = runaway();
      co.members = co.members.filter(function (m) { return civ(m).alive && !allied(m, co.vs); });
      if (!L.alive || !co.members.length || S.turn - co.since > CO.lasts || !still || still.civ.id !== co.vs) {
        emit({ type: 'coalition', civ: co.vs, text: 'The coalition against the ' + L.name + ' has broken up.' });
        S.coalition = null;
      }
      return;
    }
    var r = runaway(); if (!r) return;
    var L2 = r.civ, members = S.civs.filter(function (c) {
      return c.alive && isNation(c) && c.id !== L2.id && !c.human && c.met[L2.id] && !allied(c.id, L2.id) && masterOf(c.id) !== L2.id && att(c.id, L2.id) < 30;
    }).map(function (c) { return c.id; });
    if (members.length < 2) return;
    S.coalition = { vs: L2.id, members: members, since: S.turn, why: r.why };
    L2.coalVs = (L2.coalVs || 0) + 1;
    members.forEach(function (m) { members.forEach(function (n) { if (m !== n) adjAtt(m, n, 10); }); adjAtt(m, L2.id, -12); });
    emit({ type: 'coalition', civ: L2.id, others: members, text: 'Alarmed by the ' + L2.name + (r.why === 'near victory' ? ', who are close to winning' : ', who have pulled far ahead') + ', the ' + members.map(function (m) { return civ(m).name; }).join(', the ') + ' have formed a coalition against them.' });
    var hu = S.civs.filter(function (c) { return c.human && c.alive; })[0];
    if (hu && hu.id !== L2.id && hu.met[L2.id]) { S.pending = S.pending || []; S.pending.push({ from: members[0], kind: 'coalition', vs: L2.id }); }
  }
  function joinCoalition(cid) { if (S.coalition && S.coalition.members.indexOf(cid) < 0 && cid !== S.coalition.vs) { S.coalition.members.push(cid); S.coalition.members.forEach(function (m) { if (m !== cid) { adjAtt(m, cid, 10); } }); } }
