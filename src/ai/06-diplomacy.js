  /* ---------- diplomacy ---------- */
  function sharedEnemy(a, b) {
    var A = S().civs[a], Bc = S().civs[b];
    for (var k in A.war) if (A.war[k] && Bc.war[k] && S().civs[k].alive) return +k;
    return null;
  }
  /* will cv, losing a war against other, surrender as its vassal? */
  function considerSurrender(cv, other) {
    if (Engine.surrenderBlock(other, cv.id)) return false;
    return Math.random() < 0.55 + (5 - fl(cv, 'war')) * 0.06;
  }
  /* the losing side weighs the winner's terms: it takes them when tired of the war or clearly beaten */
  function considerTerms(cv, winner, t) {
    if (!t) return false;
    var tired = Engine.weary(cv.id, winner), pts = Engine.warPoints(winner, cv.id), cost = t._cost || 0;
    if (pts < RULES.TERMS.min) return false;
    // terms within the winner's war score are fair; asking more needs a very tired loser
    if (Engine.warScore(winner, cv.id) < 1.3) return false;              // not beaten in the field: fight on
    return cost <= pts ? (tired + pts > 40 || Math.random() < 0.15) : (tired > 50 + (cost - pts) && Math.random() < 0.4);
  }
  /* a defensive pact appeals when both fear the same stronger neighbour, or one is already at war */
  function considerPact(cv, other) {
    if (Engine.atWar(cv.id, other) || Engine.allied(cv.id, other) || Engine.hasPact(cv.id, other)) return false;
    if (Engine.att(cv.id, other) < 12) return false;
    var me0 = Engine.militaryPower(cv.id), s = S();
    var feared = s.civs.some(function (t) { return t.alive && Engine.isNation(t) && t.id !== cv.id && t.id !== other && cv.met[t.id] && s.civs[other].met[t.id] && Engine.att(cv.id, t.id) < 10 && Engine.militaryPower(t.id) > me0 * 1.25; });
    return feared || wars(cv).length > 0 || Engine.coalitionVs() != null && Engine.inCoalition(cv.id) && Engine.inCoalition(other);
  }
  function considerPeace(cv, other) {
    var mst = Engine.masterOf(cv.id); if (mst != null && mst !== other && Engine.atWar(mst, other)) return false;   // a vassal makes peace only with its master
    var since = Engine.S.turn - (cv.war[other] || Engine.S.turn);
    var ratio = Engine.militaryPower(cv.id) / Math.max(1, Engine.militaryPower(other));
    var a = Engine.att(cv.id, other);
    var grudge = Engine.grievances(cv.id, other) >= 40 ? 0.12 : 0;
    return since >= 5 && (ratio < 1 || Math.random() < 0.3 + Math.max(0, a + 60) / 300 + (5 - fl(cv, 'war')) * 0.03 - grudge);
  }
  /* deals offered to an AI. offer/ask: { tech, gold } from the proposer's point of view */
  /* what access to a resource is worth to nation cid */
  function resValue(r, cid) {
    var sp = RULES.SPECIALS[r], cv = S().civs[cid];
    if (sp.kind === 'luxury') return 45;
    var use = 0;
    for (var k in U) if (U[k].res === r && Engine.knows(cv, U[k].tech)) use++;
    for (k in B) if (B[k].res === r && Engine.knows(cv, B[k].tech)) use += 2;
    return use ? 50 + use * 12 : 15;
  }
  function considerTrade(cv, other, offer, ask) {
    if (Engine.atWar(cv.id, other)) return false;
    if (Engine.coalitionVs() === other && Engine.inCoalition(cv.id)) return false;      // no help for the runaway leader
    if (Engine.embargoed(cv.id, other) && (offer.tech || offer.res || ask.tech || ask.res)) return false;
    var a = Engine.att(cv.id, other);
    if ((ask.tech || ask.res) && a < -30) return false;
    if (ask.map && a < -10) return false;                                                // no maps for those they distrust
    var gain = (offer.tech ? Engine.techValue(offer.tech) : 0) + (offer.gold || 0) + (offer.res ? resValue(offer.res, cv.id) : 0) + (offer.gpt || 0) * R.DEALS.turns * 0.8 + (offer.map ? Engine.mapValue(other, cv.id) : 0);
    var cost = (ask.tech ? Engine.techValue(ask.tech) : 0) + (ask.gold || 0) + (ask.res ? resValue(ask.res, other) * 0.5 : 0) + (ask.gpt || 0) * R.DEALS.turns +
      (ask.map ? Engine.mapValue(cv.id, other) * (1 + (cv.aggr || 0.5) * 0.6) + 10 : 0);      // a warlike leader guards its map more closely
    if (ask.gpt && cv.lastNet != null && cv.lastNet < ask.gpt) return false;          // cannot afford it every turn
    if (!cost) return true;
    var need = a >= 40 ? 0.75 : a >= 10 ? 0.9 : a >= -20 ? 1.0 : 1.35;
    return gain >= cost * need;
  }
  /* "What would they accept?": fill in a deal this leader would take, changing as little as possible.
     If you only ask, it finds what you could add from your side; if you only give, what they would give back. */
  function balanceDeal(cv, other, give, ask) {
    var me = Engine.civ(other), empty = function (d) { return !d.tech && !d.res && !d.gold && !d.gpt && !d.map; };
    if (Engine.atWar(cv.id, other)) return null;
    function merge(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (k in b) if (b[k] && !o[k]) o[k] = b[k]; return o; }
    var golds = [25, 50, 100, 200, 400], emb = Engine.embargoed(cv.id, other);
    if (empty(ask)) {
      if (empty(give)) return null;
      // what would they give back for this?
      var theirs = emb ? [] : Engine.techsOnlyA(cv.id, other).sort(function (a, b) { return Engine.techValue(b) - Engine.techValue(a); });
      for (var i = 0; i < theirs.length; i++) if (considerTrade(cv, other, give, { tech: theirs[i] })) return { give: give, ask: { tech: theirs[i] } };
      if (!give.map && Engine.mapGain(cv.id, other) >= 8 && considerTrade(cv, other, give, { map: 1 })) return { give: give, ask: { map: 1 } };
      for (i = golds.length - 1; i >= 0; i--) if (golds[i] <= cv.gold && considerTrade(cv, other, give, { gold: golds[i] })) return { give: give, ask: { gold: golds[i] } };
      return { give: give, ask: {} };
    }
    if (considerTrade(cv, other, give, ask)) return { give: give, ask: ask };
    // what could you add from your side?  smallest first
    var adds = [];
    if (!give.gold && !ask.gold) golds.forEach(function (g) { if (g <= me.gold) adds.push({ gold: g }); });     // never gold for gold
    if (!give.tech && !emb) Engine.techsOnlyA(other, cv.id).forEach(function (t) { adds.push({ tech: t }); });
    if (!give.res && !emb) Engine.resOnlyA(other, cv.id).forEach(function (r) { adds.push({ res: r }); });
    if (!give.gpt && !ask.gpt) R.DEALS.gpt.forEach(function (g) { adds.push({ gpt: g }); });
    if (!give.map && !ask.map && Engine.mapGain(other, cv.id) >= 8) adds.push({ map: 1 });
    function worth(d) { return (d.gold || 0) + (d.tech ? Engine.techValue(d.tech) : 0) + (d.res ? resValue(d.res, cv.id) : 0) + (d.gpt || 0) * R.DEALS.turns * 0.8 + (d.map ? Engine.mapValue(other, cv.id) : 0); }
    adds.sort(function (a, b) { return worth(a) - worth(b); });
    for (i = 0; i < adds.length; i++) { var g1 = merge(give, adds[i]); if (considerTrade(cv, other, g1, ask)) return { give: g1, ask: ask }; }
    for (i = 0; i < adds.length; i++) for (var j = i + 1; j < adds.length; j++) {
      if (Object.keys(adds[i])[0] === Object.keys(adds[j])[0]) continue;
      var g2 = merge(merge(give, adds[i]), adds[j]); if (considerTrade(cv, other, g2, ask)) return { give: g2, ask: ask };
    }
    return null;
  }
  /* when an offer is turned down: the nearest deal they would take, either by adding from your side
     (as balanceDeal does) or by asking them for less. null if there is none. */
  function counterOffer(cv, other, give, ask) {
    var b = balanceDeal(cv, other, give, ask);
    if (b && (b.ask.tech || b.ask.res || b.ask.gold || b.ask.gpt || b.ask.map || !(ask.tech || ask.res || ask.gold || ask.gpt || ask.map))) return { give: b.give, ask: b.ask, how: 'more' };
    if (Engine.atWar(cv.id, other)) return null;
    function copy(d) { var o = {}; for (var k in d) o[k] = d[k]; return o; }
    var tries = [];
    if (ask.gold) [400, 200, 100, 50, 25].filter(function (g) { return g < ask.gold; }).forEach(function (g) { var a = copy(ask); a.gold = g; tries.push(a); });
    if (ask.gpt) R.DEALS.gpt.filter(function (g) { return g < ask.gpt; }).reverse().forEach(function (g) { var a = copy(ask); a.gpt = g; tries.push(a); });
    if (ask.tech) Engine.techsOnlyA(cv.id, other).filter(function (t) { return Engine.techValue(t) < Engine.techValue(ask.tech); })
      .sort(function (a, b) { return Engine.techValue(b) - Engine.techValue(a); }).forEach(function (t) { var a = copy(ask); a.tech = t; tries.push(a); });
    var parts = ['tech', 'res', 'gold', 'gpt', 'map'].filter(function (k) { return ask[k]; });
    if (parts.length > 1) parts.forEach(function (k) { var a = copy(ask); delete a[k]; tries.push(a); });
    for (var i = 0; i < tries.length; i++) if (considerTrade(cv, other, give, tries[i])) return { give: give, ask: tries[i], how: 'less' };
    return null;
  }
  function considerResearchDeal(cv, other) {
    if (Engine.atWar(cv.id, other)) return false;
    return Engine.att(cv.id, other) >= 5 && cv.gold >= Engine.researchCost(cv.id) + 30 && fl(cv, 'science') >= 4;
  }
  /* open borders: friends say yes; the wary and the warlike keep their gates shut */
  function considerOpenBorders(cv, other) {
    if (Engine.atWar(cv.id, other)) return false;
    var a = Engine.att(cv.id, other);
    return a >= 10 - (fl(cv, 'trade') || 5) * 2 + (cv.aggr || 0.5) * 10;
  }
  /* a non-aggression pact: yes, unless we hate them, are planning a war on them, or they have wronged us */
  function considerNap(cv, other) {
    if (Engine.napBlock(cv.id, other)) return false;
    if (Engine.att(cv.id, other) < -5 || (cv.wp && cv.wp.t === other) || Engine.justified(cv.id, other)) return false;
    return fl(cv, 'war') < 8 || Engine.militaryPower(other) > Engine.militaryPower(cv.id);
  }
  function considerAlliance(cv, other) {
    if (Engine.atWar(cv.id, other) || Engine.allied(cv.id, other)) return false;
    var a = Engine.att(cv.id, other);
    var need = 60 - (fl(cv, 'loyal') - 5) * 4;
    if ((cv.betray || {})[other] != null) return false;
    return sharedEnemy(cv.id, other) != null ? a >= 10 : a >= need;
  }
  function considerTribute(cv, other, amount) {
    var ratio = Engine.militaryPower(cv.id) / Math.max(1, Engine.militaryPower(other));
    Engine.grieve(cv.id, other, R.GRIEVANCE.tribute, 'demanded tribute', true);
    if (ratio < 0.6 && cv.gold >= amount) { Engine.adjAtt(cv.id, other, -25); return true; }
    Engine.adjAtt(cv.id, other, -15);
    if (ratio > 1.2 && Math.random() < cv.aggr * 0.6 && !Engine.ceasefireBlocks(cv.id, other)) { Engine.whyHint('the ' + S().civs[other].name + ' demanded tribute from them'); Engine.declareWar(cv.id, other); }
    return false;
  }
  function tributeRefused(cv, other) {
    Engine.adjAtt(cv.id, other, -20);
    if (Math.random() < 0.35 + cv.aggr * 0.4 && !Engine.ceasefireBlocks(cv.id, other)) { Engine.whyHint('the ' + S().civs[other].name + ' refused to pay them tribute'); Engine.declareWar(cv.id, other); }
  }
  function pickResSwap(a, b) {
    var give = Engine.resOnlyA(a, b), get = Engine.resOnlyA(b, a);
    if (!give.length || !get.length) return null;
    give.sort(function (x, y) { return resValue(x, b) - resValue(y, b); });
    get.sort(function (x, y) { return resValue(y, a) - resValue(x, a); });
    return { give: give[0], get: get[0] };
  }
  function pickSwap(a, b) {
    var give = Engine.techsOnlyA(a, b), get = Engine.techsOnlyA(b, a);
    if (!give.length || !get.length) return null;
    give.sort(function (x, y) { return Engine.techValue(x) - Engine.techValue(y); });
    get.sort(function (x, y) { return Engine.techValue(y) - Engine.techValue(x); });
    return { give: give[0], get: get[0] };
  }
  function ask(cv, kind, gap) { cv.askAt = cv.askAt || {}; if ((cv.askAt[kind] || -99) > S().turn - gap) return false; cv.askAt[kind] = S().turn; return true; }
  function diplomacy(cv) {
    var s = S();
    if (s.turn < 30) return;
    var myP = Engine.militaryPower(cv.id), myWars = wars(cv);
    s.pending = s.pending || [];
    s.civs.forEach(function (o) {
      if (o.id === cv.id || !o.alive || !cv.met[o.id] || o.barb || o.cs) return;
      var ratio = myP / Math.max(1, Engine.militaryPower(o.id));
      // attitude drifts toward how things stand between us
      var shared = sharedEnemy(cv.id, o.id) != null;
      var goal = (Engine.allied(cv.id, o.id) ? 60 : cv.war[o.id] ? -60 : 0) + (shared ? 20 : 0);
      var cur = Engine.mem(cv.id, o.id); if (cur !== goal) Engine.adjAtt(cv.id, o.id, cur < goal ? Math.min(2, goal - cur) : -Math.min(2, cur - goal));
      var a = Engine.att(cv.id, o.id);
      if (o.human && !cv.cs) chat(cv, o);
      if (!cv.war[o.id]) {
        if (o.human) {
          if (s.turn > 50 && ratio > 1.8 && a < 10 && o.gold >= 30 && Math.random() < 0.01 + cv.aggr * 0.02 && ask(cv, 'tribute', 30)) {
            s.pending.push({ from: cv.id, to: o.id, kind: 'tribute', amount: Math.max(30, Math.min(300, Math.round(o.gold * 0.4))) });
            Engine.grieve(o.id, cv.id, R.GRIEVANCE.tribute, 'demanded tribute', true);
          }
          else if (a >= -10 && Math.random() < 0.03 && ask(cv, 'trade', 25)) { var sw = pickSwap(cv.id, o.id); if (sw) s.pending.push({ from: cv.id, to: o.id, kind: 'trade', give: sw.give, get: sw.get }); }
          else if (a >= -10 && Math.random() < 0.04 && ask(cv, 'restrade', 20)) { var rsw = pickResSwap(cv.id, o.id); if (rsw) s.pending.push({ from: cv.id, to: o.id, kind: 'restrade', give: rsw.give, get: rsw.get }); }
          else if (shared && a >= 12 && !Engine.allied(cv.id, o.id) && Math.random() < 0.05 && ask(cv, 'alliance', 30)) s.pending.push({ from: cv.id, to: o.id, kind: 'alliance', vs: sharedEnemy(cv.id, o.id) });
          else if (Engine.opt('borders') && !Engine.bordersOpen(cv.id, o.id) && a >= 15 && Math.random() < 0.03 && ask(cv, 'borders', 30)) s.pending.push({ from: cv.id, to: o.id, kind: 'borders' });
          else if (a >= 25 && Math.random() < 0.03 && considerPact(cv, o.id) && ask(cv, 'pact', 40)) s.pending.push({ from: cv.id, to: o.id, kind: 'pact' });
          else if (a >= 0 && Math.random() < 0.015 && considerNap(cv, o.id) && ask(cv, 'nap', 40)) s.pending.push({ from: cv.id, to: o.id, kind: 'nap' });
        } else if (cv.id < o.id && !Engine.embargoed(cv.id, o.id)) {
          if (Engine.opt('borders') && !Engine.bordersOpen(cv.id, o.id) && a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.08) Engine.signOB(cv.id, o.id);
          if (a >= 20 && Engine.att(o.id, cv.id) >= 20 && Math.random() < 0.03) { var sw2 = pickSwap(cv.id, o.id); if (sw2) { Engine.giveTech(cv.id, o.id, sw2.give); Engine.giveTech(o.id, cv.id, sw2.get); } }
          if (a >= 30 && Engine.att(o.id, cv.id) >= 30 && Math.random() < 0.02 && Engine.mapGain(cv.id, o.id) >= 10 && Engine.mapGain(o.id, cv.id) >= 10) { Engine.shareMap(cv.id, o.id); Engine.shareMap(o.id, cv.id); }   // good friends swap maps
          if (a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.12) { var rs = pickResSwap(cv.id, o.id); if (rs) { Engine.giveRes(cv.id, o.id, rs.give); Engine.giveRes(o.id, cv.id, rs.get); } }
          if (shared && a >= 15 && Engine.att(o.id, cv.id) >= 15 && !Engine.allied(cv.id, o.id) && Math.random() < 0.04) Engine.makeAlliance(cv.id, o.id);
          else if (a >= 20 && Engine.att(o.id, cv.id) >= 20 && Math.random() < 0.04 && considerPact(cv, o.id) && considerPact(o, cv.id)) Engine.signPact(cv.id, o.id);
          else if (a >= 0 && Engine.att(o.id, cv.id) >= 0 && Math.random() < 0.02 && considerNap(cv, o.id) && considerNap(o, cv.id)) Engine.signNap(cv.id, o.id);
          if (a >= 10 && Engine.att(o.id, cv.id) >= 10 && Math.random() < 0.015) {                // sister cities
            var ta = Engine.citiesOf(cv.id).filter(function (c) { return c.twin == null; }).sort(function (p, q) { return q.size - p.size; })[0];
            var tb = Engine.citiesOf(o.id).filter(function (c) { return c.twin == null; }).sort(function (p, q) { return q.size - p.size; })[0];
            if (ta && tb) Engine.twinCities(ta.id, tb.id);
          }
          if (a >= 5 && Math.random() < 0.02) {                                                  // lend a great work
            var lw = Engine.loanable(cv.id)[0];
            if (lw && !Engine.loanBlock(cv.id, lw.id, o.id) && o.gold >= Engine.loanFee(lw) + 60) Engine.lendWork(cv.id, lw.id, o.id);
          }
        }
      }
      if (cv.war[o.id]) {
        var len = s.turn - cv.war[o.id];
        var invading = (cv.inv && Engine.cityById(cv.inv.t) && Engine.cityById(cv.inv.t).civ === o.id) ||
                       (o.inv && Engine.cityById(o.inv.t) && Engine.cityById(o.inv.t).civ === cv.id);
        if (invading && ratio > 0.5) return;
        // a crushing win: demand the loser's surrender
        if (ratio > 2.5 && Engine.masterOf(cv.id) == null && !Engine.surrenderBlock(cv.id, o.id)) {
          if (o.human) { if (ask(cv, 'surrender', 25)) s.pending.push({ from: cv.id, to: o.id, kind: 'surrender' }); }
          else if (Math.random() < 0.2 && considerSurrender(o, cv.id)) { Engine.makeVassal(o.id, cv.id); return; }
        }
        var mst0 = Engine.masterOf(cv.id); if (mst0 != null && mst0 !== o.id && Engine.atWar(mst0, o.id)) return;
        // war weariness, a war goal reached, or plain losing bring a leader to the table; the winner sets terms
        var tired = Engine.weary(cv.id, o.id), goal = cv.goalMet && cv.goalMet.civ === o.id && s.turn - cv.goalMet.turn < 15;
        var wantPeace = len > 8 && (tired > 22 + fl(cv, 'war') * 3 || ratio < 0.75 || goal || Math.random() < 0.03);
        if (!wantPeace) return;
        var asking = (cv.lastAsk || 0) < s.turn - 12;
        var terms = Engine.peaceTerms(cv.id, o.id), owe = Engine.peaceTerms(o.id, cv.id);
        s.pending = s.pending || [];
        if (terms) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peaceterms', terms: terms }); } }
          else if (considerTerms(o, cv.id, terms)) Engine.acceptTerms(cv.id, o.id, terms);
        } else if (owe) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peaceoffer', terms: owe }); } }
          else if (considerTerms(cv, o.id, owe)) Engine.acceptTerms(o.id, cv.id, owe);          // the loser takes the winner's terms
          else if (len > 20 && Math.random() < 0.3) Engine.makePeace(cv.id, o.id);             // or a long war just peters out
        } else if (len > (o.human ? 10 : 14)) {
          if (o.human) { if (asking) { cv.lastAsk = s.turn; s.pending.push({ from: cv.id, to: o.id, kind: 'peace' }); } }
          else if (Math.random() < 0.5) Engine.makePeace(cv.id, o.id);
        }
        return;
      }
      if (cv.peaceAt && cv.peaceAt[o.id] && s.turn - cv.peaceAt[o.id] < 20) return;
      if (cv.lastDecl && s.turn - cv.lastDecl < R.WARPEACE.cooldown) return;          // one new war at a time, with a rest between
      if (Engine.allied(cv.id, o.id)) return;
      if (Engine.napWith(cv.id, o.id) && Math.random() > 0.05 * (1 + cv.aggr)) return;   // a pact holds most leaders back
      if (Engine.masterOf(cv.id) != null || o.master === cv.id || Engine.masterOf(o.id) === Engine.masterOf(cv.id) && o.master != null) return;   // vassals start no wars; nobody attacks their own vassals
      if (o.human && s.turn < 45) return;
      if (myWars.length && ratio < 2) return;
      var near = 99;
      Engine.citiesOf(cv.id).forEach(function (a) { Engine.citiesOf(o.id).forEach(function (b) { near = Math.min(near, Engine.dist(a.x, a.y, b.x, b.y)); }); });
      var diffMul = Engine.diff().war;
      var attMul = a > 40 ? 0.15 : a > 15 ? 0.5 : a < -30 ? 1.6 : 1;
      if (Engine.justified(cv.id, o.id)) attMul *= 2;              // they have wronged us
      if (Engine.fx(o.id).deter && !Engine.fx(cv.id).deter) attMul *= 0.67;   // nuclear deterrence
      if (Engine.nukesOf(o.id) && !Engine.nukesOf(cv.id)) attMul *= 0.35;       // they have missiles and we do not
      if (Engine.allied(o.id, cv.id) || (cv.betray || {})[o.id] == null && fl(cv, 'loyal') >= 8 && a > 0) attMul *= 0.5;
      var aggrMul = { peaceful: 0.4, normal: 1, aggressive: 1.8 }[s.aggr || 'normal'] || 1;
      var coTarget = Engine.coalitionVs() === o.id && Engine.inCoalition(cv.id);
      if (coTarget) attMul *= 2.5;
      if (ratio > (fl(cv, 'war') <= 3 ? 2 : 1.3) * (coTarget ? 0.75 : 1) && near < 26 && Math.random() < (0.004 + cv.aggr * 0.045) * diffMul * attMul * aggrMul * R.WARPEACE.declMul) { if (!startPlan(cv, o.id)) Engine.declareWar(cv.id, o.id); }
      else if (Engine.emergencyVs(cv.id, o.id) && ratio > 0.7 && near < 30 && Math.random() < 0.08) Engine.declareWar(cv.id, o.id);
    });
  }


  /* ---------- leaders who speak up ----------
     Besides trades and treaties, a rival now raises things with the player: a new city too close to theirs,
     troops massing on their border, a request to join their war (for pay), a plea for help when losing,
     and a gift between friends. Some answers are promises; breaking one is remembered. */
  function chat(cv, o) {
    var s = S(), a = Engine.att(cv.id, o.id), mine = Engine.citiesOf(cv.id); if (!mine.length) return;
    var push = function (kind, gap, extra) { if (!ask(cv, kind, gap)) return false; var p = { from: cv.id, to: o.id, kind: kind }; for (var k in extra) p[k] = extra[k]; s.pending.push(p); return true; };
    var pr = cv.promise = cv.promise || {};
    if (!Engine.atWar(cv.id, o.id)) {
      // a city of theirs founded close to ours
      var close = Engine.citiesOf(o.id).filter(function (c) { return s.turn - (c.founded || 0) <= 2 && mine.some(function (k) { return Engine.dist(k.x, k.y, c.x, c.y) <= 6; }); })[0];
      if (close) {
        if (pr.settle && pr.settle.until >= s.turn) { brokePromise(cv, o, 'settle', 'settled near our cities after promising not to'); }
        else if (a < 50) { push('settlecomplaint', 15, { city: close.id }); return; }
      }
      // their troops gathered on our border
      var near = Engine.unitsOf(o.id).filter(function (u) { return Engine.isMil(u) && !Engine.isShip(u) && mine.some(function (k) { return Engine.dist(k.x, k.y, u.x, u.y) <= 3; }); }).length;
      if (pr.troops && pr.troops.until < s.turn) { if (near >= 3) brokePromise(cv, o, 'troops', 'kept their troops on our border after promising to pull back'); delete pr.troops; }
      if (near >= 4 && !pr.troops && a < 40) { push('troopscomplaint', 20, { n: near }); return; }
      // a gift between friends
      if (a >= 45 && cv.gold > 150 && Math.random() < 0.025 && push('gift', 40, { amount: Math.min(80, Math.round(cv.gold * 0.15)) })) return;
      // join our war, for pay
      var foe = wars(cv).filter(function (f) { return o.met[f] && !Engine.atWar(o.id, f) && !Engine.allied(o.id, f) && Engine.masterOf(o.id) == null; })[0];
      if (foe != null && a >= 10 && cv.gold > 80 && Math.random() < 0.06) { push('joinwar', 25, { vs: foe, amount: Math.min(200, Math.round(cv.gold * 0.4)) }); return; }
      // losing a war: ask for help
      var losing = wars(cv).filter(function (f) { return Engine.warScore(f, cv.id) > 1.5; })[0];
      if (losing != null && a >= 20 && o.gold > 100 && Math.random() < 0.05) { push('helpplea', 30, { vs: losing, amount: Math.min(120, Math.round(o.gold * 0.25)) }); return; }
    }
  }
  function brokePromise(cv, o, k, why) {
    delete cv.promise[k];
    Engine.adjAtt(cv.id, o.id, -20); Engine.grieve(cv.id, o.id, 15, why);
    Engine.emit({ type: 'promise', civ: o.id, other: cv.id, text: cv.leader + ' of the ' + cv.name + ' is furious: you ' + why.replace(/^settled/, 'settled').replace(/^kept their/, 'kept your') + '.' });
  }
