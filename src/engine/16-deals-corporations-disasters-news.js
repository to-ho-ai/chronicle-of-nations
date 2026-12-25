  /* ---------- deals over time ---------- S.deals = [{ id, a (payer), b, k: 'gpt' | 'research', amt, until, t0 }] */
  var DL = R.DEALS;
  function dealsOf(cid) { return (S.deals || []).filter(function (d) { return d.a === cid || d.b === cid; }); }
  function addDeal(d) { S.deals = S.deals || []; d.id = (S.dealN = (S.dealN || 0) + 1); d.t0 = S.turn; S.deals.push(d); if (!d.forced) { remember(d.a, d.b, 2, 'traded honestly with us'); remember(d.b, d.a, 2, 'traded honestly with us'); } return d; }
  function researchCost(cid) { return DL.research.cost[Math.min(DL.research.cost.length - 1, eraOf(civ(cid)))]; }
  function startResearchDeal(a, b) {
    var cost = Math.max(researchCost(a), researchCost(b));
    if (civ(a).gold < cost || civ(b).gold < cost) return { err: 'A research agreement costs each side ' + cost + ' gold.' };
    if (dealsOf(a).some(function (d) { return d.k === 'research' && (d.b === b || d.a === b); })) return { err: 'You already have a research agreement with them.' };
    civ(a).gold -= cost; civ(b).gold -= cost;
    addDeal({ a: a, b: b, k: 'research', amt: cost, until: S.turn + DL.research.turns });
    return { ok: true, cost: cost };
  }
  function cancelDeal(id, by) {
    var d = (S.deals || []).filter(function (x) { return x.id === id; })[0]; if (!d) return;
    S.deals = S.deals.filter(function (x) { return x !== d; });
    var other = d.a === by ? d.b : d.a;
    if (by != null && other != null) { adjAtt(other, by, DL.cancelAtt); grieve(other, by, 5, 'broke a deal'); }
    emit({ type: 'deal', civ: by, other: other, text: Nm(civ(by)) + ' ended a ' + (d.k === 'gpt' ? 'gold deal' : 'research agreement') + ' with ' + nm(civ(other)) + '.' });
  }
  function dealTick() {
    if (!S.deals || !S.deals.length) return;
    S.deals = S.deals.filter(function (d) {
      var A = civ(d.a), B0 = civ(d.b);
      if (!A.alive || !B0.alive) return false;
      if (atWar(d.a, d.b)) { emit({ type: 'deal', civ: d.a, other: d.b, text: 'War ended the deals between ' + nm(A) + ' and ' + nm(B0) + '.' }); return false; }
      if (d.k === 'gpt') {
        if (A.gold < d.amt) { emit({ type: 'deal', civ: d.a, other: d.b, text: Nm(A) + ' could not pay ' + nm(B0) + ' and the gold deal lapsed.' }); adjAtt(d.b, d.a, -8); return false; }
        A.gold -= d.amt; B0.gold += d.amt;
      }
      if (S.turn >= d.until) {
        if (d.k === 'research') [d.a, d.b].forEach(function (k) {
          var cv = civ(k), o = researchOptions(cv);
          var t = cv.research && o.indexOf(cv.research) >= 0 ? cv.research : o[Math.floor(Math.random() * o.length)];
          if (t) { cv.techs[t] = S.turn; fxChanged(); if (cv.research === t) { cv.research = null; cv.beakers = 0; } emit({ type: 'tech', civ: k, tech: t, quiet: !cv.human, text: (cv.human ? 'Your' : 'The ' + cv.name) + ' research agreement bore fruit: ' + TECH[t].name + '.' }); }
        });
        else emit({ type: 'deal', civ: d.a, other: d.b, quiet: !(A.human || B0.human), text: 'The gold deal between ' + nm(A) + ' and ' + nm(B0) + ' has ended.' });
        return false;
      }
      return true;
    });
  }
  function gptIn(cid) { var n = 0; (S.deals || []).forEach(function (d) { if (d.k !== 'gpt') return; if (d.b === cid) n += d.amt; if (d.a === cid) n -= d.amt; }); return n; }

  /* ---------- corporations ---------- S.corps = [{ id, name, r, owner, hq, br: [city ids], t }] */
  var CRP = R.CORP;
  function corpsIn(c) { return (S.corps || []).filter(function (k) { return k.hq === c.id || k.br.indexOf(c.id) >= 0; }); }
  function corpFoundable(cid) {
    var cv = civ(cid); if (!knows(cv, 'thecorporation')) return [];
    if ((S.corps || []).filter(function (k) { return k.owner === cid; }).length >= CRP.max) return [];
    var have = resOf(cid), taken = {}; (S.corps || []).forEach(function (k) { taken[k.r] = 1; });
    return Object.keys(have).filter(function (r) { return have[r] === 'own' && !taken[r] && R.SPECIALS[r].kind !== 'food'; });
  }
  function foundCorp(c, r) {
    var cv = civ(c.civ);
    if (corpFoundable(c.civ).indexOf(r) < 0) return { err: 'You cannot found a corporation on that resource.' };
    if (cv.gold < CRP.cost) return { err: 'Founding a corporation costs ' + CRP.cost + ' gold.' };
    if (corpsIn(c).length >= CRP.perCity) return { err: c.name + ' already hosts ' + CRP.perCity + ' corporations.' };
    cv.gold -= CRP.cost; S.corps = S.corps || [];
    var k = { id: (S.corpN = (S.corpN || 0) + 1), name: R.SPECIALS[r].name + ' Company of ' + c.name, r: r, owner: c.civ, hq: c.id, br: [], t: S.turn };
    S.corps.push(k);
    emit({ type: 'corp', civ: c.civ, x: c.x, y: c.y, city: c.id, text: 'The ' + k.name + ' was founded by the ' + cv.name + '.' });
    return { ok: true, corp: k };
  }
  function corpTick() {
    if (!S.corps || !S.corps.length) return;
    S.corps = S.corps.filter(function (k) { var hq = cityById(k.hq); if (!hq || hq.civ !== k.owner) { emit({ type: 'corp', civ: k.owner, text: 'The ' + k.name + ' collapsed when its headquarters was lost.' }); return false; } return true; });
    S.corps.forEach(function (k) {
      // branches in cities now at war with the owner close
      k.br = k.br.filter(function (id) { var c = cityById(id); return c && !atWar(c.civ, k.owner) && isNation(civ(c.civ)); });
      var own = 0, abroad = 0;
      k.br.forEach(function (id) { if (cityById(id).civ === k.owner) own++; else abroad++; });
      civ(k.owner).gold += own * CRP.own + abroad * CRP.abroad; k.lastGold = own * CRP.own + abroad * CRP.abroad;
      if ((S.turn - k.t) % CRP.every || S.turn === k.t) return;
      var hq = cityById(k.hq), best = null, bs = -1e9;
      S.cities.forEach(function (c) {
        if (c.id === k.hq || k.br.indexOf(c.id) >= 0 || corpsIn(c).length >= CRP.perCity || !isNation(civ(c.civ))) return;
        var d = dist(c.x, c.y, hq.x, hq.y); if (d > CRP.range && !(c.routes || []).length) return;
        var foreign = c.civ !== k.owner; if (foreign && (atWar(c.civ, k.owner) || !civ(k.owner).met[c.civ])) return;
        var s0 = c.size - d * 0.3 + (foreign ? 1 : 3) + ((hq.routes || []).indexOf(c.id) >= 0 ? 3 : 0);
        if (s0 > bs) { bs = s0; best = c; }
      });
      if (best) { k.br.push(best.id); emit({ type: 'corpbranch', civ: k.owner, other: best.civ, x: best.x, y: best.y, city: best.id, quiet: !(civ(k.owner).human || civ(best.civ).human), text: 'The ' + k.name + ' opened a branch in ' + best.name + '.' }); }
    });
  }
  function corpTrade(c) { var n = 0; (S.corps || []).forEach(function (k) { if (k.br.indexOf(c.id) >= 0) n += CRP.host; }); return n; }
  function corpTourism(cid) { var n = 0; (S.corps || []).forEach(function (k) { if (k.owner !== cid) return; k.br.forEach(function (id) { var c = cityById(id); if (c && c.civ !== cid) n += CRP.tour; }); }); return n; }

  /* ---------- great disasters, with a warning ---------- S.cata = [{ k, x, y, city, at }] */
  var CT = R.CATASTROPHES;
  function cataTick() {
    S.cata = (S.cata || []).filter(function (d) {
      if (d.at > S.turn) return true;
      strike(d); return false;
    });
    var p = CT.chance[S.events || 'normal'] || 0; if (!p || S.cata.length || Math.random() > p || S.turn < 30) return;
    var kinds = ['volcano', 'hurricane', 'tsunami'], k = kinds[Math.floor(Math.random() * kinds.length)];
    var cand = S.cities.filter(function (c) {
      if (!isNation(civ(c.civ))) return false;
      if (k === 'volcano') return DIR8.some(function (d) { var X = c.x + d[0] * 2, Y = c.y + d[1] * 2; return inb(X, Y) && tile(X, Y).t === 'mountains'; }) || DIR8.some(function (d) { var X = c.x + d[0], Y = c.y + d[1]; return inb(X, Y) && tile(X, Y).t === 'mountains'; });
      if (k === 'hurricane') return coastal(c) && Math.abs(latOf(c.x, c.y)) < 0.45;
      return coastal(c);
    });
    if (!cand.length) return;
    var c = cand[Math.floor(Math.random() * cand.length)], x = c.x, y = c.y;
    if (k === 'volcano') { var m = []; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (inb(c.x + dx, c.y + dy) && tile(c.x + dx, c.y + dy).t === 'mountains') m.push([c.x + dx, c.y + dy]); if (m.length) { var pk = m[Math.floor(Math.random() * m.length)]; x = pk[0]; y = pk[1]; } }
    S.cata.push({ k: k, x: x, y: y, city: c.id, at: S.turn + 1 });
    emit({ type: 'cwarn', civ: c.civ, k: k, x: x, y: y, city: c.id, quiet: !civ(c.civ).human, text: CT[k].warn.replace('{city}', c.name) });
  }
  function strike(d) {
    var c = cityById(d.city); if (!c) return;
    var cv = civ(c.civ), lines = [], barrier = hasB(c, 'floodbarrier');
    if ((d.k === 'hurricane' || d.k === 'tsunami') && barrier) {
      emit({ type: 'disaster', civ: c.civ, k: d.k, x: c.x, y: c.y, city: c.id, text: 'A ' + CT[d.k].name.toLowerCase() + ' struck ' + c.name + ', but the Flood Barrier held.' });
      return;
    }
    var r = d.k === 'volcano' ? 1 : 2, ruined = 0;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var X = d.x + dx, Y = d.y + dy; if (!inb(X, Y)) continue; var t = tile(X, Y);
      if (d.k !== 'volcano' && !T[t.t].water && !DIR8.some(function (q) { return inb(X + q[0], Y + q[1]) && isWater(X + q[0], Y + q[1]); })) continue;   // the sea hits the shore
      if (Math.random() < (d.k === 'volcano' ? 0.8 : 0.5)) { if (t.farm || t.mine || t.road) ruined++; t.farm = 0; t.mine = 0; if (d.k !== 'hurricane') { t.road = 0; t.rail = 0; } }
      if (d.k === 'volcano' && !T[t.t].water && t.t !== 'mountains') t.ash = 1;          // fertile ash later
      unitsAt(X, Y).slice().forEach(function (u) {
        if (cityAt(X, Y)) return;
        if (d.k === 'volcano' && Math.abs(dx) + Math.abs(dy) <= 1) { removeUnit(u); lines.push('a unit was lost'); }
        else if (d.k === 'hurricane' && isShip(u)) { u.hp = Math.max(1, u.hp - 5); }
      });
    }
    if (ruined) lines.push(ruined + ' improvements ruined');
    if (d.k !== 'volcano' || dist(c.x, c.y, d.x, d.y) <= 1) { var loss = d.k === 'tsunami' ? 2 : 1; if (c.size > loss + 1) { c.size -= loss; assign(c); lines.push(c.name + ' lost ' + loss + ' population'); } }
    if (d.k === 'volcano') lines.push('the ash will make the land richer');
    emit({ type: 'disaster', civ: c.civ, k: d.k, x: d.x, y: d.y, city: c.id, text: CT[d.k].name + ' near ' + c.name + ': ' + (lines.join(', ') || 'little damage was done') + '.' });
    resChanged();
  }

  /* ---------- civil war ---------- */
  var CW = R.CIVILWAR;
  function civilWarTick() {
    S.civs.slice().forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      var cs = citiesOf(cv.id); if (cs.length < CW.minCities) { cv.strife = 0; return; }
      var bad = cs.filter(function (c) { return !c.b.palace && (c.riot || (c.loy != null && c.loy < CW.loyalty) || happiness(c).disorder); });
      if (bad.length >= cs.length * CW.share) cv.strife = (cv.strife || 0) + 1; else cv.strife = 0;
      if (cv.strife === CW.turns - 1 && cv.human) emit({ type: 'info', civ: cv.id, text: 'Rebellion is brewing in ' + bad.length + ' of your cities. If unrest goes on, they may break away. Restore order (luxuries, temples, garrisons) now.' });
      if (cv.strife >= CW.turns && S.turn - (cv.cwAt || -999) >= CW.cooldown) splitNation(cv, bad);
    });
  }
  function splitNation(cv, bad) {
    var usedCi = {}; S.civs.forEach(function (o) { if (o.ci != null) usedCi[o.ci] = 1; });
    var free = R.CIVS.map(function (t, i) { return i; }).filter(function (i) { return !usedCi[i]; });
    if (!free.length || S.civs.length >= 31) return;
    var cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0] || bad[0];
    bad = bad.slice().sort(function (a, b) { return dist(b.x, b.y, cap.x, cap.y) - dist(a.x, a.y, cap.x, cap.y); }).slice(0, Math.max(2, Math.floor(citiesOf(cv.id).length * CW.maxShare)));
    var ci = free[Math.floor(Math.random() * free.length)], tpl = R.CIVS[ci], id = S.civs.length;
    var nv = { id: id, ci: ci, name: tpl.name, land: tpl.land, leader: tpl.leader, color: tpl.color, human: false, gold: Math.round(cv.gold * 0.3), beakers: 0, research: null, techs: {}, sci: 60, alive: true, explored: null, lux: 0,
      war: {}, met: {}, att: {}, ally: {}, gov: cv.gov === 'anarchy' ? 'despotism' : cv.gov, nameIdx: 0, aggr: 0.5, lastNet: 0, lastSci: 0, rebelOf: cv.id, born: S.turn };
    for (var t in cv.techs) nv.techs[t] = cv.techs[t];
    cv.gold -= Math.round(cv.gold * 0.3);
    S.civs.push(nv); rollPersonality(nv); nv.maxEra = eraOf(nv);
    S.civs.forEach(function (o) { if (o.id !== id && cv.met[o.id]) { nv.met[o.id] = 1; o.met[id] = 1; } });
    nv.met[cv.id] = 1; cv.met[id] = 1;
    bad.forEach(function (c) {
      flipCity(c, id);
      c.riot = 0; c.loy = 75;
    });
    ensurePalace(id);
    nv.research = AI.chooseTech(nv);
    cv.cwAt = S.turn; cv.strife = 0;
    declareWar(id, cv.id, null);
    emit({ type: 'civilwar', civ: cv.id, other: id, text: 'Civil war! ' + bad.length + ' cities broke away from the ' + cv.name + ' and formed a new nation: the ' + nv.name + ', led by ' + nv.leader + '.' });
    fxChanged(); resChanged();
  }

  /* ---------- city focus ---------- */
  function setFocus(c, k) {
    if (!R.FOCUS[k] || k === 'wait') return { err: 'Unknown focus.' };
    if (c.focus === k) return { ok: true };
    if (c.focusAt != null && S.turn - c.focusAt < R.FOCUS.wait && (c.focus || 'none') !== 'none') return { err: c.name + ' can change its focus in ' + (R.FOCUS.wait - (S.turn - c.focusAt)) + ' turns.' };
    c.focus = k === 'none' ? null : k; c.focusAt = S.turn; return { ok: true };
  }

  /* ---------- leader succession ---------- */
  var SC = R.SUCCESSION;
  function reignLen() { var r = SC.reign; return Math.round((r[0] + Math.random() * (r[1] - r[0])) * maxTurns() / R.MAX_TURNS); }
  function successionTick() {
    if (!opt('succession')) return;
    S.civs.forEach(function (cv) {
      if (!isNation(cv) || !cv.alive) return;
      if (cv.reignEnd == null) { cv.reignEnd = S.turn + reignLen(); cv.dyn = cv.dyn || 0; return; }
      if (S.turn < cv.reignEnd) return;
      var names = SC.NAMES[cv.name] || [], old = cv.leader;
      cv.dyn = (cv.dyn || 0) + 1;
      var nx = names[(cv.dyn - 1) % Math.max(1, names.length)] || (R.CIVS[cv.ci].leader + ' ' + ['II', 'III', 'IV', 'V', 'VI'][(cv.dyn - 1) % 5]);
      cv.rulers = cv.rulers || []; cv.rulers.push({ n: old, ep: cv.ep || null, from: cv.reignAt != null ? cv.reignAt : 1, to: S.turn });
      if (cv.ep) old = old + ' ' + cv.ep; cv.ep = null; cv.rs = {};
      cv.leader = nx; cv.reignEnd = S.turn + reignLen(); cv.reignAt = S.turn;
      if (cv.human) pendFor({ from: cv.id, kind: 'heir', old: old }, cv.id);
      else {
        var hk = Object.keys(SC.HEIRS); cv.heir = { k: hk[Math.floor(Math.random() * hk.length)], until: S.turn + SC.heirTurns };
        var keys = Object.keys(AGD).filter(function (k) { return k !== cv.agh; }); cv.agx = keys[Math.floor(Math.random() * keys.length)];
        S.civs.forEach(function (o) { if (o.id !== cv.id && cv.att && cv.att[o.id]) cv.att[o.id] = Math.round(cv.att[o.id] / 2); });   // a new ruler, a fresh start
        fxChanged();
      }
      emit({ type: 'succession', civ: cv.id, text: old + ' of the ' + cv.name + ' has died. ' + nx + ' now leads them.' });
    });
  }
  function chooseHeir(cid, k) { if (!SC.HEIRS[k]) return; civ(cid).heir = { k: k, until: S.turn + SC.heirTurns }; fxChanged(); }
  function heirFx(o, cv) { if (cv.heir && cv.heir.until > S.turn && SC.HEIRS[cv.heir.k]) fxMerge(o, SC.HEIRS[cv.heir.k].fx); }

  /* ---------- the world news ----------
     An edition each time the world enters a new era, and every 60 turns: S.news = [{ t, era, items: [{ type, text, civ, other }] }] */
  function newsTick() {
    var we = worldEra();
    S.newsEra = S.newsEra == null ? we : S.newsEra;
    var last = S.news && S.news.length ? S.news[S.news.length - 1].t : 0;
    if (!(we > S.newsEra || S.turn - last >= 60) || S.turn < 20) return;
    S.newsEra = we;
    var pick = { wonder: 5, war: 4, elim: 6, captured: 3, religion: 3, vassal: 4, civilwar: 6, succession: 2, peace: 2, alliance: 2, congress: 2, unvote: 4, space: 6, disaster: 3, corp: 1, monopoly: 2, age: 1, nwfound: 1, flip: 2, liberated: 2, golden: 1 };
    var items = (S.chron || []).filter(function (e) { return e.t > last && pick[e.type]; });
    items.sort(function (a, b) { return (pick[b.type] || 0) - (pick[a.type] || 0) || b.t - a.t; });
    S.news = S.news || [];
    S.news.push({ t: S.turn, era: we, items: items.slice(0, 14).map(function (e) { return { type: e.type, text: e.text, civ: e.civ, t: e.t }; }) });
    if (S.news.length > 40) S.news.shift();
    emit({ type: 'news', civ: -1, quiet: true, text: 'A new edition of the world news.' });
  }

