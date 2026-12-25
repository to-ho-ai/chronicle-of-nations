  /* ---------- sieges ----------
     A city with enemy troops or warships on R.SIEGE.need of the eight tiles around it is under siege: c.besieged counts
     the turns. Its trade routes carry nothing, it loses food, and its people grow restless. A city that holds out for
     R.SIEGE.fame turns and is still its owner's when the siege lifts earns culture and a place in the chronicle. */
  var SG = R.SIEGE;
  function foesAround(c) {
    var ix = unitIndex(), n = 0, by = {};
    DIR8.forEach(function (d) {
      var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return;
      var here = ix.at.get(idx(X, Y)); if (!here) return;
      for (var i = 0; i < here.length; i++) { var u = here[i]; if (u.civ !== c.civ && !u.on && isMil(u) && !isAir(u) && atWar(u.civ, c.civ)) { n++; by[u.civ] = (by[u.civ] || 0) + 1; break; } }
    });
    return { n: n, by: by };
  }
  function siegeTick() {
    S.cities.forEach(function (c) {
      var f = foesAround(c);
      if (f.n >= SG.need) {
        if (!c.besieged || c.sgCiv !== c.civ) {
          c.besieged = 0; c.sgCiv = c.civ;
          var top = Object.keys(f.by).sort(function (a, b) { return f.by[b] - f.by[a]; })[0];
          c.sgBy = top != null ? +top : null;
          emit({ type: 'siege', civ: c.civ, other: c.sgBy, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human && !(c.sgBy != null && civ(c.sgBy).human),
            text: c.name + ' is under siege' + (c.sgBy != null ? ' by the ' + civ(c.sgBy).name : '') + ': its trade is cut off and its food is running short.' });
        }
        c.besieged++;
      } else if (c.besieged) {
        var held = c.besieged, mine = c.sgCiv === c.civ;
        delete c.besieged; delete c.sgCiv; delete c.sgBy;
        if (mine && held >= SG.fame) {
          var cv = civ(c.civ), cul = SG.culture * (1 + eraOf(cv)); c.cul = (c.cul || 0) + cul; cv.culture = (cv.culture || 0) + cul;
          c.heldSiege = held;
          emit({ type: 'siegeheld', civ: c.civ, x: c.x, y: c.y, city: c.id, cul: cul, text: 'The siege of ' + c.name + ' is lifted after ' + held + ' turns. Its defenders will be remembered (+' + cul + ' culture).' });
        } else if (mine) emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: 'The siege of ' + c.name + ' is lifted.' });
      }
    });
  }
  function siegeUnrest(c) { return c.besieged ? Math.min(SG.maxUnrest, 1 + Math.floor(c.besieged / SG.unrest)) : 0; }

  /* ---------- rationing ----------
     cv.ration = the turn rationing began. Only at war: more production everywhere, less food and luxury, and the people's
     patience wears thin the longer it lasts. It ends by choice or when the last war ends. */
  var RA = R.RATION;
  function rationBlock(cv) {
    if (cv.ration) return null;
    if (!S.civs.some(function (o) { return o.alive && o.id !== cv.id && isNation(o) && atWar(cv.id, o.id); })) return 'Only while at war with another nation.';
    return null;
  }
  function setRation(cid, on) {
    var cv = civ(cid);
    if (on) { var bl = rationBlock(cv); if (bl) return { err: bl }; if (!cv.ration) { cv.ration = S.turn; fxChanged(); emit({ type: 'info', civ: cid, quiet: !cv.human, text: 'The ' + cv.name + ' have brought in rationing to feed the war.' }); } }
    else if (cv.ration) { cv.rationEnd = S.turn; cv.rationLen = S.turn - cv.ration; delete cv.ration; fxChanged(); emit({ type: 'info', civ: cid, quiet: !cv.human, text: 'Rationing has ended among the ' + cv.name + '.' }); }
    return { ok: 1 };
  }
  function rationUnrest(c) {
    var cv = civ(c.civ);
    if (cv.ration) return Math.min(RA.max, Math.floor((S.turn - cv.ration) / RA.every));
    if (cv.rationEnd && S.turn - cv.rationEnd < RA.fade) return Math.min(RA.max, Math.floor((cv.rationLen || 0) / RA.every)) > 0 ? 1 : 0;   // a grumble while it fades
    return 0;
  }
  function rationTick() {
    S.civs.forEach(function (cv) {
      if (!cv.alive || !cv.ration) return;
      if (!S.civs.some(function (o) { return o.alive && o.id !== cv.id && isNation(o) && atWar(cv.id, o.id); })) setRation(cv.id, false);
    });
  }

  /* ---------- museum ships ----------
     A veteran ship (level R.MSHIP.lvl or more) in one of its own cities can be laid up as a museum: c.mships keeps it,
     and it gives the city culture and tourism for ever. */
  var MS = R.MSHIP;
  function museumBlock(u) {
    if (!isShip(u) || !U[u.type].a) return 'Only warships can become museum ships.';
    if (unitLevel(u) < MS.lvl) return 'Only a veteran ship (with ' + MS.lvl + ' promotions or more) is famous enough.';
    var c = cityAt(u.x, u.y); if (!c || c.civ !== u.civ) return 'Bring it into one of your harbours first.';
    if ((c.mships || []).length >= MS.max) return c.name + ' already has ' + MS.max + ' museum ships.';
    return null;
  }
  function museumShip(u) {
    var bl = museumBlock(u); if (bl) return { err: bl };
    var c = cityAt(u.x, u.y), name = u.nick || (U[u.type].name + ' of ' + c.name);
    c.mships = (c.mships || []).concat([{ n: name, k: u.type, t: S.turn, w: u.xp || 0 }]);
    removeUnit(u);
    emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !civ(c.civ).human, text: 'The veteran ' + name + ' is laid up in ' + c.name + ' as a museum ship.' });
    return { ok: 1, city: c.id };
  }
  function mshipCul(c) { return (c.mships || []).length * MS.cul; }
  function mshipTour(c) { return (c.mships || []).length * MS.tour; }
  function shipObsolete(u) { var up = U[u.type].up; return !!(up && U[up] && knows(civ(u.civ), U[up].tech)); }

  /* ---------- shipwrecks and salvage ----------
     S.wrecks = [{ x, y, t, era, civ, k, old }]: ships sunk in battle leave a wreck, and a few ancient wrecks lie on the
     sea floor from the start. Once a nation knows R.WRECK.tech, any of its ships on a wreck can salvage it: gold, and from
     an old wreck perhaps a treasure that becomes an Artifact in a museum. */
  var WR = R.WRECK;
  function wreckInit() {
    S.wrecks = S.wrecks || [];
    var tries = 0, want = WR.start;
    while (S.wrecks.length < want && tries++ < 4000) {
      var i = Math.floor(Math.random() * S.tiles.length), x = xOf(i), y = yOf(i);
      if (!isWater(x, y) || isPole(x, y) || S.wrecks.some(function (w) { return dist(w.x, w.y, x, y) < 6; })) continue;
      if (!DIR8.some(function (d) { return inb(x + d[0], y + d[1]) && !isWater(x + d[0], y + d[1]); })) continue;   // near a shore
      S.wrecks.push({ x: x, y: y, t: 0, era: 0, civ: null, k: 'trireme', old: 1 }); tile(x, y).wk = 1;
    }
  }
  function addWreck(u) {
    if (!isShip(u) || !inb(u.x, u.y) || !isWater(u.x, u.y)) return;
    S.wrecks = S.wrecks || [];
    if (S.wrecks.some(function (w) { return w.x === u.x && w.y === u.y; })) return;
    S.wrecks.push({ x: u.x, y: u.y, t: S.turn, era: civ(u.civ) ? eraOf(civ(u.civ)) : 0, civ: u.civ, k: u.type }); tile(u.x, u.y).wk = 1;
    if (S.wrecks.length > WR.cap) { var o = S.wrecks.shift(); delete tile(o.x, o.y).wk; }
  }
  function wreckAt(x, y) { return (S.wrecks || []).filter(function (w) { return w.x === x && w.y === y; })[0] || null; }
  function salvageBlock(u) {
    if (!isShip(u)) return 'Only ships can salvage wrecks.';
    var w = wreckAt(u.x, u.y); if (!w) return 'There is no wreck here.';
    if (!knows(civ(u.civ), WR.tech)) return 'Needs ' + TECH[WR.tech].name + '.';
    if (u.mv <= 0) return 'No moves left this turn.';
    return null;
  }
  function salvage(u) {
    var bl = salvageBlock(u); if (bl) return { err: bl };
    var w = wreckAt(u.x, u.y), cv = civ(u.civ), era = eraOf(cv);
    var gold = WR.gold + WR.goldEra * Math.max(0, era - w.era); cv.gold += gold;
    S.wrecks = S.wrecks.filter(function (q) { return q !== w; }); delete tile(w.x, w.y).wk; u.mv = 0;
    var find = null, oldish = w.old || era - w.era >= 2;
    if (oldish && Math.random() < WR.treasure) {
      var room = citiesOf(cv.id).filter(function (k) { return workRoom(k, 'artifact'); })[0];
      if (room) {
        var F = WR.finds, title = F[Math.floor(Math.random() * F.length)].replace('{who}', w.civ != null && civ(w.civ) ? civ(w.civ).name : 'an ancient people');
        S.works = S.works || []; S.wkN = (S.wkN || 0) + 1;
        find = { id: S.wkN, k: 'artifact', title: title, by: w.civ != null && civ(w.civ) ? civ(w.civ).name : 'Unknown', civ: cv.id, t: S.turn, c: room.id, era: era, wreck: 1 };
        S.works.push(find);
      }
    }
    emit({ type: 'salvage', civ: cv.id, x: u.x, y: u.y, quiet: !cv.human, gold: gold, find: find ? find.title : null,
      text: 'Divers of the ' + cv.name + ' salvaged a sunken ' + U[w.k].name.toLowerCase() + ': +' + gold + ' gold' + (find ? ', and \u201c' + find.title + '\u201d for the museum of ' + cityById(find.c).name : '') + '.' });
    return { ok: 1, gold: gold, find: find };
  }

  /* ---------- notable citizens ----------
     Now and then a big city brings forth a named local figure: a scholar, a poet, an athlete, a merchant, an inventor
     or a preacher, according to what the city has built. Each gives a small one-off gift; c.notables keeps the last few. */
  var NT = R.NOTABLE;
  function notableTick() {
    S.cities.forEach(function (c) {
      var cv = civ(c.civ); if (!isNation(cv) || c.size < NT.size) return;
      if (Math.random() >= NT.chance * c.size / NT.size) return;
      var kinds = NT.kinds.filter(function (k) { return !k.need || hasB(c, k.need); }); if (!kinds.length) return;
      var K = kinds[Math.floor(Math.random() * kinds.length)], era = eraOf(cv), v = Math.round(K.v * (1 + era * 0.5));
      var name = NT.names[Math.floor(Math.random() * NT.names.length)];
      if (K.k === 'scholar') cv.beakers += v;
      else if (K.k === 'poet') { c.cul = (c.cul || 0) + v; cv.culture = (cv.culture || 0) + v; }
      else if (K.k === 'athlete') c.fest = Math.max(c.fest || 0, S.turn + K.turns);
      else if (K.k === 'merchant') cv.gold += v;
      else if (K.k === 'inventor') c.shields += v;
      else if (K.k === 'preacher') cv.faith = (cv.faith || 0) + v;
      var line = K.line.replace('{n}', name).replace('{c}', c.name);
      c.notables = (c.notables || []).concat([{ n: name, k: K.k, t: S.turn }]).slice(-6);
      emit({ type: 'notable', civ: c.civ, x: c.x, y: c.y, city: c.id, quiet: !cv.human, text: line + ' (' + K.gift.replace('{v}', v).replace('{t}', K.turns) + ')' });
    });
  }

  /* ---------- double agents ----------
     cv.doubles[o] = { name, until }: a spy of nation o, caught by cv and turned. While it serves, o's missions against cv
     fail more often, cv is warned of them, and cv can read o's research and treasury. It may be found out. */
  var DA = R.DOUBLE;
  function doubleOf(cid, o) { var d = (civ(cid).doubles || {})[o]; return d && d.until > S.turn ? d : null; }
  function turnAgent(cid, o, name) {
    var cv = civ(cid); cv.doubles = cv.doubles || {};
    cv.doubles[o] = { name: name || 'the agent', until: S.turn + DA.turns, t: S.turn };
    emit({ type: 'info', civ: cid, other: o, quiet: !cv.human, text: 'Agent ' + (name || '') + ' of the ' + civ(o).name + ' now works for the ' + cv.name + ', and sends false reports home.' });
    return { ok: 1 };
  }
  function doubleTick() {
    S.civs.forEach(function (cv) {
      if (!cv.doubles) return;
      Object.keys(cv.doubles).forEach(function (o) {
        var d = cv.doubles[o];
        if (d.until <= S.turn || !civ(+o).alive) { delete cv.doubles[o]; return; }
        if (Math.random() < DA.expose) {
          delete cv.doubles[o]; adjAtt(+o, cv.id, -DA.att);
          emit({ type: 'info', civ: cv.id, other: +o, quiet: !cv.human && !civ(+o).human, text: 'The ' + civ(+o).name + ' have found out that agent ' + d.name + ' was working for the ' + cv.name + '.' });
        }
      });
    });
  }
  /* a spy of `spyCiv` begins a mission in a city of `owner`: warn the owner if they have a double agent there */
  function doubleWarn(spyCiv, owner, m, c) {
    if (!doubleOf(owner, spyCiv) || m === 'intel' || m === 'counter') return;
    var M = R.SPY.MISSIONS[m];
    emit({ type: 'spy', civ: owner, other: spyCiv, x: c.x, y: c.y, city: c.id, quiet: !civ(owner).human, victim: true,
      text: 'Our double agent warns that the ' + civ(spyCiv).name + ' have sent a spy to ' + c.name + ' (' + ((M && M.name) || m) + ').' });
  }

  /* ---------- flags and mottos ----------
     cv.fl = { a: field colour, b: second colour, p: pattern, e: emblem }; cv.motto. Every nation has one from the start;
     the player can change theirs. */
  var FG = R.FLAGS;
  function flagInit() {
    S.civs.forEach(function (cv) {
      if (cv.fl || !isNation(cv)) return;
      var h = 0, s = cv.name || ''; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      cv.fl = { a: cv.color, b: FG.seconds[h % FG.seconds.length], p: FG.patterns[(h >>> 3) % FG.patterns.length], e: FG.emblems[(h >>> 7) % FG.emblems.length] };
      if (!cv.motto) cv.motto = FG.mottos[(h >>> 11) % FG.mottos.length];
    });
  }
  function setFlag(cid, fl, motto) {
    var cv = civ(cid); if (!cv) return { err: 'No such nation.' };
    if (fl) cv.flMine = 1;
    if (fl) cv.fl = { a: fl.a || cv.fl.a, b: fl.b || cv.fl.b, p: FG.patterns.indexOf(fl.p) >= 0 ? fl.p : cv.fl.p, e: FG.emblems.indexOf(fl.e) >= 0 ? fl.e : cv.fl.e };
    if (motto != null) cv.motto = String(motto).slice(0, 60);
    return { ok: 1 };
  }
