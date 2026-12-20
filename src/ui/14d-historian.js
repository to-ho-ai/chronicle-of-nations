
  /* ---------- the historians' verdict ----------
     At the end of a game, a short written history of your nation, built from what actually happened: how it
     began, how it rose (or did not), its wars and works, how it ended, and a closing judgement. */
  function verdictHtml() {
    var S = E.S, c = myCiv(), H = S.hist || [], ERAS = R.ERAS, o = S.over || {};
    var nations = S.civs.filter(function (k) { return E.isNation(k); });
    var mine = function (e) { return e.civ === me || e.other === me; };
    var chron = (S.chron || []).filter(mine), story = S.story || [];
    var yr = function (t) { return E.yearOf(t); };
    var myCities = S.cities.filter(function (k) { return k.civ === me; });
    var allMine = S.cities.filter(function (k) { return k.founder === me || k.civ === me; });
    var cap = myCities.filter(function (k) { return k.b.palace; })[0];
    var firstCity = story.filter(function (e) { return e.type === 'city' && e.k === 'me'; })[0];
    // rank over time, from the score history
    var ranks = H.map(function (h) { var s = h.s || [], mineS = s[me] || 0; return { t: h.t, r: 1 + s.filter(function (v, i) { return v > mineS && i !== me; }).length, n: s.filter(function (v) { return v > 0; }).length }; }).filter(function (q) { return q.n; });
    var best = ranks.reduce(function (a, q) { return !a || q.r < a.r ? q : a; }, null), worst = ranks.reduce(function (a, q) { return !a || q.r > a.r ? q : a; }, null);
    var last = ranks[ranks.length - 1];
    var peakCities = H.reduce(function (m, h) { return Math.max(m, (h.n || [])[me] || 0); }, 0);
    var wonders = Object.keys(S.wonders).filter(function (w) { var wc = E.cityById(S.wonders[w]); return wc && wc.civ === me && B[w]; }).map(function (w) { return B[w].name; });
    var wars = chron.filter(function (e) { return e.type === 'war'; }), peaces = chron.filter(function (e) { return e.type === 'peace' || e.type === 'peaceterms'; });
    var foes = {}; wars.forEach(function (e) { var f = e.civ === me ? e.other : e.civ; if (f != null && E.civ(f)) foes[f] = (foes[f] || 0) + 1; });
    var archFoe = Object.keys(foes).sort(function (a, b) { return foes[b] - foes[a]; })[0];
    var rel = (S.rels || []).filter(function (r) { return r && r.founder === me; })[0];
    var took = c.tookC || 0, lost = c.lostC || 0, started = c.warsStarted || 0;
    var greats = story.filter(function (e) { return e.type === 'great' && e.k === 'me'; }).length;
    var eraT = c.eraAt || {}, eraList = Object.keys(eraT).map(Number).sort(function (a, b) { return a - b; });
    var p = [];

    // 1. beginnings
    p.push('The ' + esc(c.name) + ' entered history in ' + esc(yr(firstCity ? firstCity.t : 1)) + ' under ' + esc(c.leader) + (cap ? ', with ' + esc(cap.name) + ' as the heart of a new nation' : '') + '. ' +
      (peakCities >= 12 ? 'They spread quickly and far, until at their height they held ' + peakCities + ' cities.' : peakCities >= 6 ? 'They grew steadily, to ' + peakCities + ' cities at their height.' : peakCities <= 1 ? 'They remained a small people, never holding more than a single city.' : 'They remained a small people, never holding more than ' + peakCities + ' cities.'));

    // 2. the rise, era by era
    if (eraList.length) {
      var fast = eraList.slice(-2).map(function (e) { return (ERAS[e] || 'Atomic') + ' in ' + yr(eraT[e]); });
      p.push('Their scholars carried them through ' + eraList.length + ' new era' + (eraList.length > 1 ? 's' : '') + ', reaching the ' + esc(fast.join(' and the ')) + '. ' +
        (best ? (best.r === 1 ? 'By ' + esc(yr(best.t)) + ' they stood first among the nations of the world' : 'At their best, around ' + esc(yr(best.t)) + ', they ranked ' + ordinal(best.r) + ' among ' + best.n + ' nations') + (worst && worst.r > best.r + 2 ? ', though there were darker years around ' + esc(yr(worst.t)) + ' when they fell to ' + ordinal(worst.r) : '') + '.' : ''));
    }

    // 3. war
    if (wars.length || took || lost) {
      var wtxt = wars.length ? 'The ' + esc(c.name) + ' knew ' + (wars.length >= 8 ? 'almost constant war' : wars.length >= 4 ? 'many wars' : wars.length >= 2 ? 'war more than once' : 'war once') : 'Though they rarely declared war';
      wtxt += started ? ', ' + (started >= wars.length * 0.6 ? 'most of it of their own choosing' : 'some of it of their own choosing') : wars.length ? ', none of it of their own choosing' : '';
      wtxt += '. ' + (took ? 'Their armies took ' + took + ' cit' + (took > 1 ? 'ies' : 'y') : 'Their armies took no cities') + (lost ? ', and ' + lost + ' of their own fell to enemies.' : ', and they never lost one of their own.');
      if (archFoe != null) wtxt += ' Their oldest enemy was the ' + esc(E.civ(+archFoe).name) + (foes[archFoe] > 1 ? ', with whom they fought ' + foes[archFoe] + ' times' : '') + '.';
      p.push(wtxt);
    } else p.push('Remarkably, the ' + esc(c.name) + ' never fought a war against another nation. Their borders were kept by diplomacy, distance or luck.');

    // 4. works: wonders, faith, great people
    var w = [];
    if (wonders.length) w.push(wonders.length === 1 ? 'they raised the ' + esc(wonders[0]) : 'they raised ' + wonders.length + ' wonders, among them the ' + esc(wonders.slice(0, 3).join(', the ')));
    if (rel) w.push('their prophets founded ' + esc(rel.name || 'a faith') + ', which spread to ' + (rel.nf || 0) + ' cit' + ((rel.nf || 0) === 1 ? 'y' : 'ies'));
    if (greats) w.push(greats + ' great ' + (greats > 1 ? 'figures' : 'figure') + ' rose among them');
    if (w.length) p.push('In peace ' + w.join('; ') + '.');

    // 5. the end
    var endTxt = o.win ? (o.how === 'space' ? 'In the end it was the ' + esc(c.name) + ' who reached the stars first.' : o.how === 'culture' ? 'In the end their culture outshone every other.' : o.how === 'diplomatic' ? 'In the end the nations of the world chose them to lead.' : o.how === 'conquest' ? 'In the end every rival bowed before them.' : 'When the age closed, they stood first among the nations.')
      : o.how === 'defeat' ? 'In the end their last city fell, and the ' + esc(c.name) + ' passed into memory.' : 'When the age closed, the ' + esc(E.civ(o.leader != null ? o.leader : me).name) + ' were the greatest power in the world' + (last ? ', and the ' + esc(c.name) + ' stood ' + ordinal(last.r) + ' of ' + last.n : '') + '.';
    p.push(endTxt);

    // 6. the verdict
    var builder = wonders.length >= 4, warrior = took >= 5 || started >= 3, survivor = lost >= 3 && c.alive, peaceful = !wars.length;
    var label = o.win ? (warrior && !builder ? 'a conqueror\u2019s empire' : builder ? 'a builders\u2019 golden age' : 'a quiet triumph')
      : o.how === 'defeat' ? 'a cautionary tale' : survivor ? 'a story of survival' : peaceful ? 'a peaceful people' : best && best.r === 1 ? 'a great power that slipped' : 'a nation of the second rank';
    var stars = o.win ? (E.diffKey && ['emperor', 'deity'].indexOf(E.diffKey()) >= 0 ? 5 : 4) : o.how === 'defeat' ? 1 : last && last.r <= 2 ? 3 : last && last.r <= Math.ceil(last.n / 2) ? 2 : 1;
    var judge = { 5: 'Historians count the ' + esc(c.name) + ' among the very greatest peoples who ever lived.', 4: 'Historians remember the ' + esc(c.name) + ' as one of the great nations of their age.', 3: 'Historians give the ' + esc(c.name) + ' an honoured place, if not the first.', 2: 'Historians mention the ' + esc(c.name) + ' with respect, but briefly.', 1: 'Historians write of the ' + esc(c.name) + ' mostly in the margins of other peoples\u2019 stories.' }[stars];

    return '<div class="verdict"><h3 style="margin:0 0 2px;font-family:var(--serif,serif);font-size:24px">The ' + esc(c.name) + ': ' + esc(label) + '</h3>' +
      '<div style="color:var(--gold);font-size:20px;letter-spacing:3px;margin-bottom:10px" title="The historians\u2019 rating">' + '\u2605\u2605\u2605\u2605\u2605'.slice(0, stars) + '<span style="color:#5a5446">' + '\u2605\u2605\u2605\u2605\u2605'.slice(stars) + '</span></div>' +
      p.map(function (t) { return '<p style="font-size:16px;line-height:1.55;margin:0 0 10px">' + t + '</p>'; }).join('') +
      '<p style="font-size:16px;line-height:1.55;font-style:italic;margin:12px 0 0">' + judge + '</p></div>';
  }
