
  /* ---------- the historians' verdict ----------
     At the end of a game, a short written history of your nation, built from what actually happened: how it
     began, how it rose (or did not), its wars and works, how it ended, and a closing judgement. */
  /* how automated workers and explorers behave (kept per game, for your nation) */
  function openAutoPrefs() {
    var ap = myCiv().autoPrefs = myCiv().autoPrefs || {};
    var cb = function (k, label, def) { var on = ap[k] != null ? !!ap[k] : def; return '<label style="display:flex;gap:8px;align-items:center;font-size:15px;margin:0 0 8px"><input type="checkbox" data-ap="' + k + '"' + (on ? ' checked' : '') + '> ' + label + '</label>'; };
    showModal('Automation settings', '<div class="lbl">Automated workers</div>' + cb('workBorders', 'Stay inside my borders', false) + cb('roadsFirst', 'Build roads and railroads first', false) + cb('keepForests', 'Never fell forests or jungle (and leave land I improved by hand)', false) +
      '<div class="lbl" style="margin-top:10px">Automated explorers</div>' + cb('exploreSafe', 'Keep away from enemies, barbarians and their camps', true) + cb('exploreHuts', 'Go out of the way for villages', true) +
      '<label style="display:flex;gap:8px;align-items:center;font-size:15px;margin:0 0 8px">Range <select id="apNear"><option value="0">Anywhere</option><option value="8">Within 8 tiles of my cities</option><option value="15">Within 15 tiles of my cities</option></select></label>' +
      '<p style="font-size:13.5px;color:var(--mute)">These apply to every automated worker and explorer of yours, from their next move.</p>');
    if (ap.exploreSafe == null) ap.exploreSafe = 1;
    $('apNear').value = String(ap.exploreNear || 0);
    $('apNear').onchange = function () { ap.exploreNear = +this.value; };
    $('mbody').querySelectorAll('[data-ap]').forEach(function (b) { b.onchange = function () { ap[b.dataset.ap] = b.checked ? 1 : 0; }; });
  }
  /* wonder race warnings: at the start of your turn, if a rival you have met is building a wonder you are building and
     will finish first (or is within 3 turns of finishing), say so once, with the choice to buy it, switch, or carry on */
  function wonderRaceCheck() {
    var c0 = myCiv(), races = E.wonderRaces(), seen = c0.raceSeen = c0.raceSeen || {};
    races.filter(function (r) { return r.civ === me; }).forEach(function (m) {
      var rv = races.filter(function (r) { return r.w === m.w && r.civ !== me && c0.met[r.civ]; }).sort(function (a, b) { return a.left - b.left; })[0];
      if (!rv) return;
      var key = m.w + ':' + rv.civ, urgent = rv.left < m.left || rv.left <= 3;
      if (!urgent || (seen[key] && E.S.turn - seen[key] < 8)) return;
      seen[key] = E.S.turn;
      var c = E.cityById(m.city), cost = E.buyCost(c), can = c0.gold >= cost;
      modalQueue.push(function () {
        if (!E.cityById(c.id) || c.build !== m.w) return runModalQueue();
        showModal('A wonder race', '<div style="display:flex;gap:14px;align-items:flex-start"><canvas id="wrPic" width="200" height="112" style="border-radius:8px;flex:none"></canvas><div>' +
          '<p style="font-size:17px;margin-top:0">The ' + esc(E.civ(rv.civ).name) + ' are building the <b>' + esc(B[m.w].name) + '</b> in ' + esc(rv.name) + ', and should finish in about ' + rv.left + ' turn' + (rv.left > 1 ? 's' : '') + '.</p>' +
          '<p style="font-size:15.5px">' + esc(c.name) + ' needs about ' + m.left + ' more turn' + (m.left > 1 ? 's' : '') + (rv.left < m.left ? ': <b style="color:#ff9f80">they are ahead</b>.' : ': it will be close.') + ' If they finish first, the shields already spent go to whatever ' + esc(c.name) + ' builds next.</p></div></div>' +
          '<div class="go"><button class="btn primary" id="wrBuy"' + (can ? '' : ' disabled title="Not enough gold"') + '>Buy it now (' + cost + ' gold)</button><button class="btn" id="wrCity">Open ' + esc(c.name) + ' to switch</button><button class="btn" id="wrKeep">Keep building</button></div>', null);
        try { if (window.WonderArt) WonderArt.draw($('wrPic'), m.w, 'gold'); } catch (e) { }
        $('wrBuy').onclick = function () { if (E.buy(c)) { if (window.Sound) Sound.play('coin'); toast('The ' + B[m.w].name + ' will be finished next turn.', 'good'); renderTop(); } closeModal(); };
        $('wrCity').onclick = function () { closeModal(); openCity(c); };
        $('wrKeep').onclick = function () { closeModal(); };
      });
    });
    if (modalQueue.length) runModalQueue();
  }
  /* Reports \u2192 Rival watch: the nations you have met, the wonders they are racing for and how close each is to winning */
  /* a leader's open agenda, and the hidden one once you have known them long enough (or have an embassy) */
  function agendaCell(o) {
    var h = esc(E.agendaName(o, 'h'));
    if (o.agx == null || !R.AGENDAS[o.agx]) return h;
    if (E.agendaKnown(o.id, me)) return h + '<br><span style="color:var(--acc2)">' + esc(R.AGENDAS[o.agx].name) + '</span> <span style="color:var(--mute)">(hidden)</span>';
    var t = (myCiv().metT || {})[o.id], left = t == null ? null : Math.max(1, R.AGENDA_REVEAL - (E.S.turn - t));
    return h + '<br><span style="color:var(--mute)" title="An embassy reveals it at once">Hidden agenda: ' + (left ? 'known in ~' + left + ' turns' : 'unknown') + '</span>';
  }
  var WHY_ACT = { war: ['declared war on', '#ff9f80'], peace: ['made peace with', 'var(--food)'], pact: ['signed a defensive pact with', 'var(--acc2)'], alliance: ['allied with', 'var(--gold)'], broke: ['broke their pact with', '#ff9f80'] };
  function whyHtml(n) {
    var l = E.whyFor(me, n || 25);
    if (!l.length) return '<p style="color:var(--mute)">No rival has gone to war, made peace or signed a pact with a nation you know yet.</p>';
    return '<ul style="margin:4px 0 12px;padding-left:18px">' + l.map(function (w) {
      var A = E.civ(w.a), Bn = w.b === me ? 'you' : 'the ' + esc(E.civ(w.b).name), act = WHY_ACT[w.act] || [w.act, 'inherit'];
      return '<li style="margin-bottom:5px"><span style="color:var(--mute)">' + E.yearOf(w.t) + ':</span> the <b>' + esc(A.name) + '</b> <b style="color:' + act[1] + '">' + act[0] + '</b> ' + Bn + ', because ' + esc(w.r.join('; ')) + '.</li>';
    }).join('') + '</ul>';
  }
  function historicHtml() {
    var S = E.S, c0 = myCiv(), list = S.civs.filter(function (k) { return E.isNation(k) && k.alive && (k.id === me || c0.met[k.id]); });
    return '<table><thead><tr><th>Nation</th><th>Historic moment</th><th>Goal</th><th class="r">Progress</th></tr></thead><tbody>' + list.map(function (o) {
      var h = E.historicOf(o.id); if (!h) return '';
      var done = h.done != null, pct = Math.min(100, Math.round(h.have / h.n * 100));
      return '<tr><td><span class="sw" style="background:' + o.color + '"></span>' + (o.id === me ? '<b>You</b>' : esc(o.name)) + '</td><td><b>' + esc(h.name) + '</b><br><span style="color:var(--mute);font-size:12.5px">' + esc(h.text) + '</span></td><td>' + h.n + ' ' + esc(h.unit) + '</td>' +
        '<td class="r num">' + (done ? '<b style="color:var(--gold)">' + E.yearOf(h.done) + '</b>' : pct + '%') + '</td></tr>';
    }).join('') + '</tbody></table><p style="font-size:13px;color:var(--mute)">Reaching its historic moment begins a golden age for that nation.</p>';
  }
  function rivalWatchHtml() {
    var S = E.S, c0 = myCiv(), races = E.wonderRaces(), vs = {}, mineW = {};
    E.victoryStatus().forEach(function (r) { vs[r.id] = r.v; });
    races.forEach(function (r) { if (r.civ === me) mineW[r.w] = r; });
    var rivals = S.civs.filter(function (k) { return E.isNation(k) && k.alive && k.id !== me && c0.met[k.id]; });
    if (!rivals.length) return '<p>You have not met any other nation yet.</p>';
    var myTech = Object.keys(c0.techs).length, myMil = E.militaryPower(me) || 1;
    var h = '<p style="margin-top:0">What your envoys and merchants hear about the nations you have met.</p>';
    // the races you are in
    var clash = races.filter(function (r) { return r.civ !== me && mineW[r.w] && c0.met[r.civ]; });
    if (clash.length) h += '<div class="lbl">Racing you for a wonder</div><ul style="margin:4px 0 12px">' + clash.map(function (r) { var m = mineW[r.w]; return '<li><b>' + esc(B[r.w].name) + '</b>: the ' + esc(S.civs[r.civ].name) + ' in ' + esc(r.name) + ', about ' + r.left + ' turn' + (r.left > 1 ? 's' : '') + ' left (you: ' + m.left + ')' + (r.left < m.left ? ' <b style="color:#ff9f80">\u2014 they are ahead</b>' : '') + '</li>'; }).join('') + '</ul>';
    h += '<table><thead><tr><th>Nation</th><th>Wonders under way</th><th class="r">Techs</th><th class="r">Army</th><th>Closest to winning</th><th>Agendas</th><th>Mood</th></tr></thead><tbody>';
    rivals.sort(function (a, b) { return E.score(b.id) - E.score(a.id); }).forEach(function (o) {
      var ws = races.filter(function (r) { return r.civ === o.id; }).map(function (r) { return esc(B[r.w].name) + ' <span style="color:var(--mute)">(' + Math.round(r.pct * 100) + '%, ~' + r.left + 't)</span>'; });
      var v = vs[o.id] || {}, best = null;
      ['space', 'culture', 'diplo', 'conquest'].forEach(function (k) { if (v[k] && v[k].on && (!best || v[k].p > v[best].p)) best = k; });
      var bp = best ? Math.round(v[best].p * 100) : 0, nt = Object.keys(o.techs).length, mil = E.militaryPower(o.id) / myMil;
      h += '<tr><td><span class="sw" style="background:' + o.color + '"></span>' + esc(o.name) + (E.atWar(me, o.id) ? ' <b style="color:#ff8a70">at war</b>' : '') + '</td><td>' + (ws.join(', ') || '<span style="color:var(--mute)">none</span>') + '</td>' +
        '<td class="r num"' + (nt > myTech ? ' style="color:#ff9f80"' : '') + '>' + nt + (nt !== myTech ? ' <span style="color:var(--mute)">(' + (nt > myTech ? '+' : '') + (nt - myTech) + ')</span>' : '') + '</td>' +
        '<td class="r num"' + (mil > 1.3 ? ' style="color:#ff9f80"' : '') + '>' + (mil >= 10 ? Math.round(mil) : mil.toFixed(1)) + '\u00d7</td>' +
        '<td>' + (best ? ({ space: 'Space', culture: 'Culture', diplo: 'Diplomatic', conquest: 'Conquest' })[best] + ' ' + bp + '%' + (bp >= 70 ? ' <b style="color:#ff9f80">!</b>' : '') : '\u2014') + '</td><td style="font-size:13px">' + agendaCell(o) + '</td><td>' + mood2(E.att(o.id, me)) + '</td></tr>';
    });
    h += '</tbody></table><p style="font-size:13px;color:var(--mute)">Army is their strength compared with yours (1\u00d7 = equal). Turns left on wonders are estimates at their current production.</p>';
    h += '<div class="lbl" style="margin-top:14px">Why they did it</div>' + whyHtml(20);
    h += '<div class="lbl" style="margin-top:14px">Historic moments</div>' + historicHtml();
    return h;
  }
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
    var endTxt = o.win ? (o.how === 'space' ? 'In the end it was the ' + esc(c.name) + ' who reached the stars first.' : o.how === 'culture' ? 'In the end their culture outshone every other.' : o.how === 'diplomatic' ? 'In the end the nations of the world chose them to lead.' : o.how === 'religious' ? 'In the end their faith was sung in the cities of every nation.' : o.how === 'economic' ? 'In the end the whole world traded in their coin.' : o.how === 'conquest' ? 'In the end every rival bowed before them.' : 'When the age closed, they stood first among the nations.')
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

  /* ---------- famous battles ---------- */
  function openBattle(f) {
    var r = E.famousReport(f), me0 = me;
    var rows = r.sides.map(function (s0) {
      var o = E.civ(s0.civ);
      return '<tr><td><span class="sw" style="background:' + o.color + '"></span>' + (s0.civ === me0 ? '<b>You</b>' : 'The ' + esc(o.name)) + '</td><td class="r num">' + s0.attacks + '</td><td class="r num">' + s0.lost + '</td></tr>';
    }).join('');
    var span = r.from === r.to ? 'in ' + E.yearOf(r.from) : 'from ' + E.yearOf(r.from) + ' to ' + E.yearOf(r.to);
    var verdict = r.victor ? (r.victor.civ === me0 ? 'You carried the day, losing fewer men than your enemy.' : 'The ' + esc(r.victor.name) + ' carried the day, losing fewer men than their enemy.') : 'Neither side could claim victory.';
    showModal(r.name, '<p style="font-size:16px;margin-top:0">Fought ' + span + ': ' + r.clashes + ' clashes in all. ' + verdict + '</p>' +
      '<table><thead><tr><th>Side</th><th class="r">Attacks</th><th class="r">Units lost</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="go"><button class="btn" id="fbGo">Show on the map</button><button class="btn primary" data-close>Close</button></div>');
    $('fbGo').onclick = function () { closeModal(); centerOn(f.x, f.y); };
  }
