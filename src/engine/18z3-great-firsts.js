  /* ---------- great firsts ----------
     Five feats that only one nation in the world can be first to: sailing around the world (one ship visiting every
     eighth of the map from west to east), reaching the North Pole and the South Pole (any unit on the polar ice at the
     top or bottom of the map), climbing the highest peak (a unit standing on the mountain picked at the start), and the
     first flight (an aircraft moving under its own power). The first nation gains culture, fame (era score) and the
     admiration of the world, and plants its flag. A game that starts in a later era counts the old feats as done.
     S.firsts = { open: n, peak: [x, y], got: { id: { civ, t, name, x, y } } }. */
  var FT = R.FIRSTS;
  function firstsInit() {
    var F = S.firsts = { got: {}, open: 0 };
    // the highest peak: the mountain with the most mountains around it
    var best = -1;
    for (var i = 0; i < S.tiles.length; i++) {
      if (S.tiles[i].t !== 'mountains' || S.tiles[i].nw) continue;
      var x = xOf(i), y = yOf(i), n = 0;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (inb(x + dx, y + dy) && tile(x + dx, y + dy).t === 'mountains') n++;
      n += Math.random() * 0.5;
      if (n > best) { best = n; F.peak = [x, y]; }
    }
    if (F.peak) tile(F.peak[0], F.peak[1]).peak = 1;
    var era = S.era || 0;
    Object.keys(FT.feats).forEach(function (k) {
      if (k === 'peak' && !F.peak) return;
      if (era >= FT.feats[k].era) F.got[k] = { civ: null, t: S.turn, pre: 1 };
      else F.open++;
    });
  }
  function firstGot(k) { return S.firsts && S.firsts.got[k]; }
  /* a unit has just moved to (x, y): has it done something no one has done before? */
  function firstsMove(u, x, y) {
    var F = S.firsts; if (!F || !F.open) return;
    var cv = civ(u.civ); if (!cv || !isNation(cv) || !cv.alive) return;
    if (isShip(u) && !firstGot('circum')) {
      var sec = Math.min(7, Math.floor(eastOf(x, y) * 8));
      u.lon = (u.lon || 0) | (1 << sec);
      if (u.lon === 255) claimFirst('circum', u, x, y);
    }
    if (isAir(u) && !firstGot('flight')) claimFirst('flight', u, x, y);
    if (!isAir(u) && !isShip(u)) {
      var t = tile(x, y), lat = latOf(x, y);
      if ((t.pole || t.t === 'glacier') && lat <= -FT.poleLat && !firstGot('north')) claimFirst('north', u, x, y);
      if ((t.pole || t.t === 'glacier') && lat >= FT.poleLat && !firstGot('south')) claimFirst('south', u, x, y);
      if (t.peak && !firstGot('peak')) claimFirst('peak', u, x, y);
    }
  }
  function claimFirst(k, u, x, y) {
    var F = S.firsts, cv = civ(u.civ), D = FT.feats[k], era = eraOf(cv);
    F.got[k] = { civ: cv.id, t: S.turn, unit: U[u.type].name, x: x, y: y }; F.open--;
    if (k !== 'circum' && k !== 'flight') tile(x, y).flag = cv.id;          // a flag planted where it happened
    var cul = FT.culture * (1 + era), cap = citiesOf(cv.id).filter(function (c) { return c.b.palace; })[0];
    cv.culture = (cv.culture || 0) + cul; if (cap) cap.cul = (cap.cul || 0) + cul;
    moment(cv.id, 'first', FT.fame, D.name);
    S.civs.forEach(function (o) { if (o.alive && isNation(o) && o.id !== cv.id && o.met[cv.id]) adjAtt(o.id, cv.id, FT.admire); });
    emit({ type: 'first', k: k, civ: cv.id, x: x, y: y, cul: cul, text: 'The ' + cv.name + ' are the first ' + D.text + '! (' + U[u.type].name + ', near ' + placeName(x, y) + ')' });
  }
