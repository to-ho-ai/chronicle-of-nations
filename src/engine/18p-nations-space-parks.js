  /* ---------- nations of your own ----------
     A nation made in the creator is an entry of R.CIVS with custom: 1. It borrows a unique unit and building
     from other nations, so who may build a unique thing is decided by the nation's template, not only its name.
     S.custom keeps the templates used in a game, so a saved game carries them to another browser. */
  var BASE_CIVS = R.CIVS.length;
  function tplByName(nm) { for (var i = 0; i < R.CIVS.length; i++) if (R.CIVS[i].name === nm) return R.CIVS[i]; return null; }
  /* may the nation named nm build the unique unit or building `key`? */
  function uniqName(nm, key) {
    var d = U[key] || B[key]; if (!d || !d.civ) return true;
    if (d.civ === nm) return true;
    var t = nm && tplByName(nm); return !!(t && t.custom && (t.uu === key || t.ub === key));
  }
  function uniqMine(cid, key) { var cv = civ(cid); return !!cv && uniqName(cv.name, key); }
  /* add (or refresh) a nation of your own in R.CIVS; returns its index */
  function registerNation(tpl) {
    if (!tpl || !tpl.name) return -1;
    var t = JSON.parse(JSON.stringify(tpl)); t.custom = 1;
    for (var i = BASE_CIVS; i < R.CIVS.length; i++) if (R.CIVS[i].name === t.name) { R.CIVS[i] = t; return i; }
    for (var j = 0; j < BASE_CIVS; j++) if (R.CIVS[j].name === t.name) return -1;     // the name of a nation of the game
    R.CIVS.push(t); return R.CIVS.length - 1;
  }
  function unregisterNation(name) {
    for (var i = BASE_CIVS; i < R.CIVS.length; i++) if (R.CIVS[i].name === name) { R.CIVS.splice(i, 1); return true; }
    return false;
  }
  /* after loading: put back the game's own nations and point each civ at its template */
  function restoreCustom() {
    (S.custom || []).forEach(function (t) { registerNation(t); });
    S.civs.forEach(function (cv) { if (cv.cust) { for (var i = 0; i < R.CIVS.length; i++) if (R.CIVS[i].name === cv.cust) { cv.ci = i; break; } } });
  }
  /* where a nation starts on the Earth map: its own homeland, or the one it borrowed */
  function earthStartOf(earth, nm) { var t = tplByName(nm); return earth.starts[nm] || (t && t.earthAs && earth.starts[t.earthAs]) || null; }

  /* ---------- the space age beyond the spaceship ---------- */
  function orbitBuilt(c, id) {
    var b = B[id]; if (!b || !b.moon) return;
    var cv = civ(c.civ), OR = R.ORBIT, first = !S.moon;
    if (first) S.moon = { civ: cv.id, t: S.turn, city: c.id };
    c.cul = (c.cul || 0) + (first ? OR.moonFirst : OR.moonLater);
    if (first) startGolden(cv, OR.golden);
    emit({ type: 'moon', civ: cv.id, x: c.x, y: c.y, city: c.id, first: first ? 1 : 0,
           text: first ? 'The ' + cv.name + ' have landed on the Moon, the first people ever to walk there.' : 'The ' + cv.name + ' have landed on the Moon too.',
           you: first ? 'Our people walk on the Moon, the first ever to do so! A golden age begins.' : 'Our people have walked on the Moon.' });
  }

  /* ---------- national parks ---------- */
  var PK = R.PARKS;
  function parkStats(c) {
    return tc('pk' + c.id, function () {
      var n = 0, nw = 0;
      RAD.forEach(function (d) {
        var X = c.x + d[0], Y = c.y + d[1]; if (!inb(X, Y)) return;
        var t = tile(X, Y); if (!t.park || t.own !== c.id) return;
        n++;
        var near = !!t.nw; for (var k = 0; k < 8 && !near; k++) { var X2 = X + DIR8[k][0], Y2 = Y + DIR8[k][1]; if (inb(X2, Y2) && tile(X2, Y2).nw) near = true; }
        if (near) nw++;
      });
      return { n: n, nw: nw };
    });
  }
  function parkCulture(c) { var p = parkStats(c); return p.n * PK.cul + p.nw * PK.nw; }
  function parkContent(c) { var p = parkStats(c), k = 0; PK.content.forEach(function (m) { if (p.n >= m) k++; }); return k; }
  function parksOf(cid) { var n = 0; S.tiles.forEach(function (t) { if (t.park && t.own >= 0 && cmap[t.own] && cmap[t.own].civ === cid) n++; }); return n; }

  /* ---------- city nicknames ----------
     Every few turns each title goes to the one city in the world that best earns it (and clears the bar). */
  var NKS = R.NICKS;
  function nickScore(k, c) {
    var y;
    switch (k) {
      case 'scholars': y = cityYield(c); return y.sci;
      case 'forge': return coastal(c) ? 0 : cityYield(c).p;
      case 'port': return coastal(c) ? cityYield(c).p : 0;
      case 'gold': y = cityYield(c); return y.gold;
      case 'wonders': var w = 0; for (var b in c.b) if (B[b] && B[b].wonder) w++; return w;
      case 'culture': return cultureYield(c);
      case 'metropolis': return c.size;
      case 'garden': return parkStats(c).n;
      case 'holy': var best = 0; (S.rels || []).forEach(function (r) { if (r.holy === c.id) best = Math.max(best, 1 + (r.n || 0)); }); return best;
      case 'market': return (c.routes || []).length;
      case 'ancient': return c.founded != null ? S.turn - c.founded : 0;
      case 'stars': var s = 0; for (var o in c.b) if (B[o] && (B[o].orbit || o === 'apollo')) s++; return s + (c.spaceN || 0);
    }
    return 0;
  }
  function nickTick(force) {
    if (!force && S.turn % NKS.every) return;
    S.nicks = S.nicks || {}; S.nickT = S.nickT || {};
    var cs = S.cities.filter(function (c) { var cv = civ(c.civ); return cv && isNation(cv); });
    Object.keys(NKS.kinds).forEach(function (k) {
      var K = NKS.kinds[k], cur = S.nicks[k] != null && cmap[S.nicks[k]] ? cmap[S.nicks[k]] : null, best = null, bs = 0;
      cs.forEach(function (c) { var v = nickScore(k, c); if (v > bs || (v === bs && v > 0 && c === cur)) { best = c; bs = v; } });
      if (best && bs < K.min) best = null;
      if (best === cur) return;
      if (!best) { delete S.nicks[k]; return; }
      S.nicks[k] = best.id; S.nickT[k] = S.turn;
      var bcv = civ(best.civ);
      emit({ type: 'nickname', civ: best.civ, city: best.id, x: best.x, y: best.y, k: k, quiet: !bcv.human,
             text: best.name + ' of the ' + bcv.name + ' is now known as ' + K.name + ': ' + K.why + '.',
             you: best.name + ' is now known as ' + K.name + ': ' + K.why + '.' });
    });
  }
  /* the titles a city holds, oldest first */
  function nicksOf(c) {
    if (!c || !S.nicks) return [];
    return Object.keys(S.nicks).filter(function (k) { return S.nicks[k] === c.id && NKS.kinds[k]; })
      .sort(function (a, b) { return (S.nickT[a] || 0) - (S.nickT[b] || 0); }).map(function (k) { return { k: k, name: NKS.kinds[k].name, why: NKS.kinds[k].why, t: S.nickT[k] }; });
  }
  function nickOf(c) { var l = nicksOf(c); return l.length ? l[0].name : null; }

  /* ---------- what a rival thinks of you, in their own words ---------- */
  function youForm(s) {      // an agenda phrase about a nation, turned to speak to it
    s = s.replace(/\bthey do\b/g, 'we do').replace(/\bthem\b/g, 'us').replace(/\bits\b/g, 'your');
    var w = s.split(' '), v = w[0], rest = w.slice(1).join(' ');
    var V = { has: 'you have', is: 'you are' }[v] || ('you ' + v.replace(/s$/, ''));
    return V + (rest ? ' ' + rest : '');
  }
  var FIX = {
    army: 'Build up your army; I respect only strength.', peace: 'Start no more wars. The world forgets slowly, but it forgets.',
    wonders: 'Build fewer wonders, or bear my envy.', scholar: 'Catch up in learning; I have no time for the backward.',
    culture: 'Grow your culture: build temples, theatres, great works.', zealot: 'Take up our faith.',
    territory: 'Settle no closer to my borders.', merchant: 'Open a trade route with one of my cities.',
    patron: 'Leave the city-states that look to me alone.', navy: 'Keep your fleets smaller than mine.',
    loyal: 'Keep your word to me, for a long time.', wide: 'Found fewer cities.'
  };
  function rivalView(a, b) {
    var A = civ(a), Bc = civ(b); if (!A || !Bc || !isNation(A) || !isNation(Bc) || a === b) return null;
    var v = att(a, b), mods = opinionMods(a, b), m = mem(a, b), says = [], would = [];
    var open = v >= 50 ? 'You are a true friend to the ' + A.name + '.' : v >= 20 ? 'We think well of the ' + Bc.name + '.' : v > -20 ? 'We watch the ' + Bc.name + ' and have not yet made up our minds.' : v > -50 ? 'We do not trust the ' + Bc.name + '.' : 'The ' + Bc.name + ' are our enemies, and every child here knows it.';
    says.push(open);
    var pos = mods.filter(function (x) { return x.v > 0; }).sort(function (p, q) { return q.v - p.v; }).slice(0, 2);
    var neg = mods.filter(function (x) { return x.v < 0; }).sort(function (p, q) { return p.v - q.v; }).slice(0, 3);
    function phrase(x, good) {
      if (x.k === 'agenda' || x.k === 'hidden') {
        var ag = x.k === 'agenda' ? A.agh : A.agx, P = R.AGENDAS[ag]; if (!P) return null;
        if (x.k === 'hidden' && !agendaKnown(a, b)) return good ? 'There is something about you I like, though I will not say what.' : 'There is something about you I cannot abide, and I will not say what.';
        var fr = youForm(good ? P.like : P.dislike); (good ? likeF : hateF).indexOf(fr) < 0 && (good ? likeF : hateF).push(fr); return null;
      }
      if (x.k === 'grievance') return 'You have wronged us, and we keep count.';
      if (x.k === 'congress') return 'The World Congress has condemned you, and we agree with it.';
      if (x.k === 'memory') return 'We remember ' + x.x.replace(/^They remember: /, '').replace(/^you /i, 'how you ') + '.';
      return null;
    }
    var likeF = [], hateF = [], other = [];
    pos.forEach(function (x) { var p = phrase(x, true); if (p) other.push(p); });
    neg.forEach(function (x) { var p = phrase(x, false); if (p) other.push(p); });
    if (likeF.length) says.push('I like that ' + likeF.join(', and that ') + '.');
    if (hateF.length) says.push((likeF.length ? 'But I do not like that ' : 'I do not like that ') + hateF.join(', or that ') + '.');
    other.forEach(function (p) { if (says.indexOf(p) < 0) says.push(p); });
    if (m >= 25) says.push('Our dealings have been good: gifts, trade, and promises kept.');
    else if (m <= -25) says.push('Our history together is a bitter one.');
    // what would change their mind
    if (atWar(a, b)) would.push('Make peace with us' + (milPow(a) > milPow(b) * 1.3 ? ', and pay for it' : '') + '.');
    if (grievances(a, b) > 0) would.push('Time softens grievances; gifts and keeping your word soften them faster.');
    if (condemned(b)) would.push('Win back the World Congress.');
    neg.forEach(function (x) { if (x.k === 'agenda' && FIX[A.agh]) would.push(FIX[A.agh]); if (x.k === 'hidden' && agendaKnown(a, b) && FIX[A.agx]) would.push(FIX[A.agx]); });
    if (!atWar(a, b) && !allied(a, b) && v >= 15) would.push('We would listen if you spoke of an alliance.');
    if (!atWar(a, b) && v < 15 && v > -40) would.push('A gift of gold would be remembered.');
    var foe = null; S.civs.forEach(function (o) { if (!foe && isNation(o) && o.alive && o.id !== b && A.war && A.war[o.id] && Bc.met[o.id] && !atWar(b, o.id)) foe = o; });
    if (foe) would.push('Stand with us against the ' + foe.name + '.');
    var seen = {}; would = would.filter(function (s) { if (seen[s]) return false; seen[s] = 1; return true; }).slice(0, 4);
    return { v: v, says: says, would: would };
  }

  /* ---------- ambassadors' letters ----------
     Now and then a rival writes to a player about something they did lately. What the letter says depends on
     what the writer thinks of them and what the writer cares about. h.deedsL keeps the player's recent deeds. */
  var LT = R.LETTERS;
  var LETTER_DEEDS = { voyage: 1, wonder: 1, battle: 1, captured: 1, golden: 1, religion: 1, space: 1, moon: 1, peace: 1, war: 1, nickname: 1, great: 1, historic: 1, razed: 1, liberated: 1 };
  function letterNote(e) {
    if (!LETTER_DEEDS[e.type] || e.civ == null || !S.civs) return;
    var who = [e.civ]; if ((e.type === 'battle' || e.type === 'war') && e.other != null) who.push(e.other);
    who.forEach(function (cid) {
      var h = civ(cid); if (!h || !h.human || !isNation(h)) return;
      if (e.type === 'golden' && !/begins/.test(e.text || '')) return;
      if (e.type === 'religion' && !e.city) return;
      if (e.type === 'great' && e.quiet) return;
      h.deedsL = h.deedsL || [];
      h.deedsL.push({ t: S.turn, k: e.type, me: e.civ === cid ? 1 : 0, o: e.civ === cid ? e.other : e.civ, w: e.w, city: e.city, nk: e.k, x: e.text });
      if (h.deedsL.length > 12) h.deedsL.shift();
    });
  }
  function letterBody(o, h, d) {
    var v = att(o.id, h.id), warm = v >= 20, cold = v <= -20, A = R.AGENDAS, ag = o.agh;
    var c = d.city != null ? cmap[d.city] : null, cn = c ? c.name : 'your city', on = d.o != null && civ(d.o) ? civ(d.o).name : 'them';
    switch (d.k) {
      case 'wonder':
        var wn = B[d.w] ? 'the ' + B[d.w].name : 'a wonder';
        if (ag === 'wonders') return 'So the ' + h.name + ' have finished ' + wn + '. Every traveller now speaks of ' + cn + '. I confess my own builders are furious; I will not rest until we have one greater.';
        return warm ? 'Our people have heard of ' + wn + ' in ' + cn + ', and many wish to see it. Accept our congratulations; such works honour the whole world.' : cold ? 'You have raised ' + wn + '. Stone is easily piled up; greatness is another matter.' : 'We note that the ' + h.name + ' have finished ' + wn + '. It is said to be very fine.';
      case 'battle':
        return d.me ? (warm ? 'Word of the battle has reached us. Your soldiers fought bravely; we hope the cost was not too great.' : 'We have heard of the battle you fought with the ' + on + '. Battles end; their memory does not.')
          : (warm ? 'We have heard of the fighting the ' + on + ' forced upon you. Our sympathy is with you.' : 'So the ' + on + ' have bloodied you. Perhaps it will teach you caution.');
      case 'captured':
        if (!d.me) return null;
        if (ag === 'peace') return 'You have taken ' + cn + ' by force. I warned that the sword answers nothing; I warn you again.';
        return warm ? 'We see that ' + cn + ' now flies your flag. May its people find you a just ruler.' : cold ? 'Another city taken. The world is watching the ' + h.name + ', and it does not like what it sees.' : 'News reaches us that you hold ' + cn + ' now. We will remember how you came by it.';
      case 'razed':
        return cold || ag === 'peace' ? 'You burned a city to the ground. There is no excuse for it, and none will be accepted.' : 'A city burned. War is a hard thing; we hope it ends soon.';
      case 'golden':
        return warm ? 'They say your cities are full of music and lanterns. Long may your golden age last!' : cold ? 'Your people celebrate. Ours remember that fortune turns.' : 'We hear the ' + h.name + ' are celebrating. Our ambassador sends his greetings, and asks for a lantern.';
      case 'religion':
        return ag === 'zealot' ? 'A new faith from the ' + h.name + '? There is only one truth, and it is not yours.' : warm ? 'We hear a new faith has been born among you. Our priests are curious to learn its teachings.' : 'We note the new faith of the ' + h.name + '. We hope it is a peaceable one.';
      case 'voyage':
        return warm ? 'We have heard that one of your ships sailed round the whole world and came home. Our sailors drink to your captain.' : cold ? 'So your ship went round the world. Ships that go anywhere can come anywhere; we will keep watch on our coasts.' : 'Your famous voyage is the talk of our harbours.';
      case 'space': case 'moon':
        return warm ? 'Your people reach for the stars! Our children watched the skies all night when the news came.' : cold ? 'Rockets and moons. We wonder what else your rockets might carry.' : 'The ' + h.name + ' look to the heavens. We look to the earth, and to our borders.';
      case 'peace':
        return d.me && d.o === o.id ? null : warm ? 'Peace at last between you and the ' + on + '. We are glad of it.' : 'So there is peace with the ' + on + '. We hope it lasts longer than the last one.';
      case 'war':
        if (d.o === o.id) return null;
        return d.me ? (ag === 'peace' || cold ? 'You have gone to war with the ' + on + '. Do not think we have not noticed.' : 'You are at war with the ' + on + '. If your cause is just, you may find friends here.')
          : (warm ? 'The ' + on + ' have declared war on you. We are with you in spirit, and perhaps in more than spirit.' : 'The ' + on + ' have declared war on you. Interesting times.');
      case 'nickname':
        var NKk = NKS.kinds[d.nk]; if (!NKk) return null;
        return warm ? 'Even here they call ' + cn + ' ' + NKk.name + '. You must be very proud.' : cold ? 'They call ' + cn + ' ' + NKk.name + '. Names cost nothing.' : 'Our merchants speak of ' + cn + ', ' + NKk.name + '. We should like to see it some day.';
      case 'great':
        return warm ? 'Word of a great figure among your people has reached us. The world is richer for such lives.' : null;
      case 'historic':
        return 'Our chroniclers have written of your nation\u2019s great moment. ' + (warm ? 'We are glad to have lived to see it.' : 'History is long, and it has room for us too.');
      case 'liberated':
        return d.me ? 'You set a people free. That is not forgotten.' : null;
    }
    return null;
  }
  function letterTick() {
    humansAll().forEach(function (h) {
      if (S.turn - (h.letterAt || 0) < LT.gap || Math.random() >= LT.chance) return;
      var deeds = (h.deedsL || []).filter(function (d) { return S.turn - d.t <= LT.fresh && !d.used; });
      if (!deeds.length) return;
      var writers = S.civs.filter(function (o) { return isNation(o) && o.alive && o.id !== h.id && !o.human && h.met[o.id] && o.met[h.id]; });
      if (!writers.length) return;
      for (var tries = 0; tries < 6; tries++) {
        var d = deeds[Math.floor(Math.random() * deeds.length)], o = writers[Math.floor(Math.random() * writers.length)];
        if (d.o === o.id && d.k !== 'battle') continue;
        var body = letterBody(o, h, d); if (!body) continue;
        d.used = 1; h.letterAt = S.turn;
        var L = { t: S.turn, from: o.id, to: h.id, body: body, mood: att(o.id, h.id) };
        S.letters = S.letters || []; S.letters.push(L); if (S.letters.length > LT.keep * 4) S.letters.shift();
        emit({ type: 'letter', civ: h.id, other: o.id, quiet: true, letter: L, text: 'A letter from ' + o.leader + ' of the ' + o.name + '.' });
        return;
      }
    });
  }
  function lettersFor(cid, from) { return (S.letters || []).filter(function (L) { return L.to === cid && (from == null || L.from === from); }); }
  function humansAll() { return S.civs.filter(function (c) { return c.human && c.alive && isNation(c); }); }
