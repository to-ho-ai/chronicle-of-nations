
  /* ---------- corps and armies ----------
     Two land units of the same type on one tile can join into a corps (Feudalism), and a corps can take in
     a third unit to become an army (Leadership). A corps fights at +30% strength, an army at +55%;
     each still counts as one unit on the map. */
  var CORPS = { mul: [1, 1.3, 1.55], tech: ['', 'feudalism', 'leadership'], name: ['', 'Corps', 'Army'] };
  function corpsMul(u) { return CORPS.mul[u.corps | 0] || 1; }
  function corpsName(u) { return U[u.type].name + (u.corps ? ' ' + CORPS.name[u.corps] : ''); }
  /* which unit on this tile could join u, and why not if none */
  function corpsMate(u) {
    var ut = U[u.type], next = (u.corps | 0) + 1;
    if (!isMil(u) || isShip(u) || isAir(u) || ut.kind === 'great') return { err: 'Only land troops can form corps.' };
    if (next > 2) return { err: 'This is already a full army.' };
    if (!civ(u.civ).techs[CORPS.tech[next]]) return { err: 'Needs ' + TECH[CORPS.tech[next]].name + ' to form ' + (next === 1 ? 'a corps' : 'an army') + '.' };
    var mate = unitsAt(u.x, u.y).filter(function (v) { return v !== u && v.civ === u.civ && v.type === u.type && !(v.corps | 0) && !v.on; })
      .sort(function (a, b) { return (b.xp || 0) - (a.xp || 0); })[0];
    if (!mate) return { err: 'Needs another ' + ut.name + ' (not already in a corps) on the same tile.' };
    return { mate: mate, next: next };
  }
  function formCorps(u) {
    var r = corpsMate(u); if (r.err) return r;
    var m = r.mate;
    u.corps = r.next;
    u.hp = Math.min(10, Math.round((u.hp + m.hp) / 2 + 1));
    u.xp = Math.max(u.xp || 0, m.xp || 0);
    if (m.vet) u.vet = 1;
    (m.pr || []).forEach(function (p) { u.pr = u.pr || []; if (u.pr.indexOf(p) < 0 && u.pr.length < (m.pr.length + 1)) u.pr.push(p); });
    u.mv = Math.min(u.mv, m.mv); u.fort = 0;
    removeUnit(m);
    emit({ type: 'corps', civ: u.civ, quiet: true, x: u.x, y: u.y, text: corpsName(u) + ' formed.' });
    return { ok: 1 };
  }

  /* ---------- supply lines ----------
     Land troops deep in the territory of a nation they are at war with, more than SUPPLY tiles from their
     own cities, cannot heal and lose 1 health a turn (never below 2). A Great General or a medic
     within 2 tiles keeps them supplied. Can be turned off before the game. */
  var SUPPLY = 5;
  function suppliedBy(u) {
    return S.units.some(function (v) { return v.civ === u.civ && v !== u && (v.type === 'ggeneral' || hasPromo(v, 'medic')) && dist(v.x, v.y, u.x, u.y) <= 2; });
  }
  function outOfSupply(u) {
    if (!opt('supply') || !isMil(u) || isShip(u) || isAir(u) || u.on) return false;
    var own = tileOwner(u.x, u.y); if (own < 0 || own === u.civ || !atWar(u.civ, own)) return false;
    if (cityAt(u.x, u.y)) return false;
    var near = 99; citiesOf(u.civ).forEach(function (c) { near = Math.min(near, dist(c.x, c.y, u.x, u.y)); });
    if (near <= SUPPLY) return false;
    if (S.units.some(function (w) { return w.civ === u.civ && U[w.type].supply && dist(w.x, w.y, u.x, u.y) <= 1; })) return false;     // a supply wagon close by
    return !suppliedBy(u);
  }
  function supplyTick() {
    S.units.forEach(function (u) {
      var was = u.nosup; u.nosup = outOfSupply(u) ? 1 : 0;
      if (!u.nosup) return;
      if (u.hp > 2) u.hp--;
      if (!was && civ(u.civ).human) emit({ type: 'info', civ: u.civ, x: u.x, y: u.y, text: corpsName(u) + ' are out of supply, deep in enemy land: they lose health each turn and cannot heal until they come within ' + SUPPLY + ' tiles of one of your cities or a Great General.' });
    });
  }
