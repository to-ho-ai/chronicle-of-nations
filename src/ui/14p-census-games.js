  /* ---------- the census ---------- */
  function censusHtml(s, prev) {
    function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' million' : Math.round(n / 1000).toLocaleString() + ' thousand'; }
    function chg(a, b) { if (b == null || !b) return ''; var d = a - b, pc = Math.round(d / b * 100); return ' <span style="color:' + (d >= 0 ? 'var(--food)' : 'var(--acc)') + '">(' + (d >= 0 ? '+' : '') + pc + '% since the last census)</span>'; }
    var w = s.work, tot = w.farmers + w.makers + w.traders + w.fishers + w.specialists || 1;
    var jobs = [['farmers', 'work the fields', '#9fd468'], ['makers', 'work in mines, forests and workshops', '#e0a35a'], ['traders', 'live by trade', '#e6c35c'], ['fishers', 'fish the waters', '#7fb8e0'], ['specialists', 'are scholars, artists and merchants in the cities', '#c6a6f0']].filter(function (j) { return w[j[0]]; });
    var faiths = Object.keys(s.faiths).sort(function (a, b) { return s.faiths[b] - s.faiths[a]; });
    function ord(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }
    return '<div class="census"><div class="cbig"><b>' + fmt(s.people) + '</b> people' + chg(s.people, prev && prev.people) + '</div>' +
      '<div>' + s.cities + ' cit' + (s.cities === 1 ? 'y' : 'ies') + (prev ? ' (' + (s.cities - prev.cities >= 0 ? '+' : '') + (s.cities - prev.cities) + ')' : '') + ' · ' + s.techs + ' technologies known</div>' +
      (s.biggest.length ? '<div class="lbl">The largest cities</div>' + s.biggest.map(function (b) { return '<div>' + esc(b[0]) + ', ' + fmt(b[1] * 50000) + '</div>'; }).join('') : '') +
      '<div class="lbl">How the people live</div><div class="cbar">' + jobs.map(function (j) { return '<i style="width:' + (w[j[0]] / tot * 100) + '%;background:' + j[2] + '" title="' + j[0] + '"></i>'; }).join('') + '</div>' +
      jobs.map(function (j) { return '<div><span class="cdot" style="background:' + j[2] + '"></span>' + Math.round(w[j[0]] / tot * 100) + '% ' + j[1] + '</div>'; }).join('') +
      '<div class="lbl">Faith</div>' + faiths.map(function (f) { return '<div>' + esc(f === 'no faith' ? 'No faith' : f) + ': ' + s.faiths[f] + ' cit' + (s.faiths[f] === 1 ? 'y' : 'ies') + '</div>'; }).join('') +
      (s.rank.of > 1 ? '<div class="lbl">Among the ' + s.rank.of + ' nations you know</div><div>' + ord(s.rank.people) + ' in people · ' + ord(s.rank.cities) + ' in cities · ' + ord(s.rank.techs) + ' in learning</div>' : '') + '</div>';
  }
  function showCensus() {
    var cv = myCiv(), L = cv.census || []; if (!L.length) return runModalQueue();
    var s = L[L.length - 1], prev = L.length > 1 ? L[L.length - 2] : null;
    showModal('The census of the ' + R.ERAS[s.era] + ' era', '<p style="margin-top:0;color:var(--mute)">Taken in ' + E.yearOf(s.t) + ', as your people enter a new age.</p>' + censusHtml(s, prev) + '<div class="go"><button class="btn primary" data-close>Continue</button></div>');
  }
  /* Reports → Census: every census taken so far */
  function censusTab() {
    var L = myCiv().census || [];
    if (!L.length) return '<p style="color:var(--mute)">A census is taken as your nation enters each new era.</p>';
    return '<p style="color:var(--mute);margin-top:0">A census is taken as your nation enters each new era.</p>' + L.slice().reverse().map(function (s, i, arr) {
      var prev = L[L.indexOf(s) - 1];
      return '<details' + (i === 0 ? ' open' : '') + '><summary style="cursor:pointer;font-weight:700;font-size:16px;margin:8px 0">' + esc(R.ERAS[s.era]) + ' era \u00b7 ' + E.yearOf(s.t) + '</summary>' + censusHtml(s, prev) + '</details>';
    }).join('');
  }

  /* ---------- the World Games ---------- */
  function showGamesHost(p) {
    var cv = myCiv(), cost = E.gamesCost(cv), G = R.GAMES, n = (E.S.games || []).length + 1;
    showModal('The World Games', '<p style="font-size:16px;margin-top:0">The nations of the world would gather in your capital for the games. Will you host them?</p>' +
      '<p>Hosting costs <b>' + cost + ' gold</b> (you have ' + cv.gold + '). Your capital gains <b>+' + G.hostCul + ' culture</b> and <b>+' + G.hostTour + ' tourism</b> for ' + G.tourTurns + ' turns, and your athletes get a small home advantage. Medals bring culture: ' + G.medals.join(', ') + ' for gold, silver and bronze, and the winner is admired abroad.</p>' +
      '<div class="go"><button class="btn primary" id="gmYes"' + (cv.gold < cost ? ' disabled' : '') + '>Host the games</button><button class="btn" id="gmNo">Let another nation host</button></div>');
    $('gmYes').onclick = function () { E.gamesAnswer(me, true); closeModal(); flushEvents(); renderTop(); };
    $('gmNo').onclick = function () { E.gamesAnswer(me, false); closeModal(); flushEvents(); };
  }
  function gamesTab() {
    var G = E.S.games || [], h = '<p style="color:var(--mute);margin-top:0">Every ' + R.GAMES.every + ' turns from ' + E.yearOf(R.GAMES.from) + ', a nation hosts the World Games. A nation\u2019s athletes do well with many people, seasoned soldiers, great people and contented cities.' + (E.S.gamesNext ? ' The next games: ' + E.yearOf(E.S.gamesNext) + '.' : '') + '</p>';
    if (!G.length) return h + '<p>No games have been held yet.</p>';
    var mt = E.medalTable();
    h += '<div class="lbl">Medal table</div><table><thead><tr><th>Nation</th><th class="r">\ud83e\udd47</th><th class="r">\ud83e\udd48</th><th class="r">\ud83e\udd49</th></tr></thead><tbody>' +
      mt.map(function (r) { var o = E.civ(r.cid); return '<tr><td><span class="cdot" style="background:' + o.color + '"></span>' + esc(o.name) + '</td><td class="r num">' + r.m[0] + '</td><td class="r num">' + r.m[1] + '</td><td class="r num">' + r.m[2] + '</td></tr>'; }).join('') + '</tbody></table>';
    h += '<div class="lbl">The games</div>' + G.slice().reverse().map(function (g) { return '<div style="margin:3px 0">' + E.yearOf(g.t) + ': ' + esc(g.name.charAt(0).toUpperCase() + g.name.slice(1)) + ' \u2014 ' + g.medals.map(function (cid, i) { return ['\ud83e\udd47', '\ud83e\udd48', '\ud83e\udd49'][i] + ' ' + esc(E.civ(cid).name); }).join(' ') + '</div>'; }).join('');
    return h;
  }

  /* ---------- first contact ---------- */
  function alienEvent(e) {
    var A = E.S.aliens || {};
    if (e.k === 'warn') { toast('\u2728 ' + e.text, 'alert', e); turnNews.push('<b style="color:#9fe0ff">' + esc(e.text) + '</b>'); return; }
    if (e.k === 'land') {
      var how = { trade: 'They will offer your nation their knowledge for gold every few turns, then leave. Their ship is shielded while they come in peace.',
        tribute: 'Every few turns they will demand gold. Refuse, and saucers will descend on your largest city. Their ship is shielded while they come in peace.',
        invade: 'Every war between nations has ended, and none can begin while the ship stands. Its saucers will go for the nearest cities. The nation that brings the ship down learns from the wreck (' + R.ALIENS.reward.techs + ' technologies, ' + R.ALIENS.reward.gold + ' gold, ' + R.ALIENS.reward.culture + ' culture) and earns the gratitude of the world.' }[e.mood];
      modalQueue.push(function () {
        showModal('First contact', '<p style="font-size:17px;margin-top:0">' + esc(e.text) + '</p><p style="font-size:15px;color:var(--mute)">' + esc(how) + '</p><div class="go"><button class="btn primary" id="alGo">Show me the ship</button><button class="btn" data-close>Close</button></div>');
        $('alGo').onclick = function () { closeModal(); centerOn(e.x, e.y); };
      });
      turnNews.push('<b style="color:#9fe0ff">' + esc(e.text) + '</b>');
      return;
    }
    if (e.k === 'fell') {
      var mine = e.civ === me;
      modalQueue.push(function () { showModal(mine ? 'The ship has fallen!' : 'The Visitors are beaten', '<p style="font-size:17px;margin-top:0">' + esc(e.text) + '</p>' + (mine ? '<p style="font-size:15px">+' + R.ALIENS.reward.gold + ' gold and +' + R.ALIENS.reward.culture + ' culture, and every nation thinks better of you.</p>' : '') + '<p style="color:var(--mute)">The truce between nations is over.</p><div class="go"><button class="btn primary" data-close>Close</button></div>'); });
      turnNews.push('<b>' + esc(e.text) + '</b>'); return;
    }
    if (e.k === 'raid' && e.civ === me) { toast(e.text, 'alert', e); turnNews.push('<b style="color:#ff8a70">' + esc(e.text) + '</b>'); return; }
    if ((e.k === 'bought' || e.k === 'paid') && e.civ === me) { toast(e.text, e.k === 'bought' ? 'good' : '', e); return; }
    if (e.k === 'leave') { toast(e.text, '', e); turnNews.push(esc(e.text)); return; }
    if (e.civ !== me && myCiv().met[e.civ]) turnNews.push(esc(e.text));
  }
  function showAlienOffer(p) {
    var cv = myCiv();
    if (p.k === 'trade') {
      showModal('The Visitors offer knowledge', '<p style="font-size:16px;margin-top:0">The Visitors offer the secrets of <b>' + esc(R.TECHS.filter(function (t) { return t.id === p.tech; })[0].name) + '</b> for <b>' + p.price + ' gold</b>. You have ' + cv.gold + '.</p>' +
        '<div class="go"><button class="btn primary" id="alYes"' + (cv.gold < p.price ? ' disabled' : '') + '>Buy it</button><button class="btn" id="alNo">No, thank you</button></div>');
    } else {
      showModal('The Visitors demand tribute', '<p style="font-size:16px;margin-top:0">The Visitors demand <b>' + p.amount + ' gold</b> (you have ' + cv.gold + '). Refuse, and their saucers will descend on your largest city.</p>' +
        '<div class="go"><button class="btn primary" id="alYes"' + (cv.gold < p.amount ? ' disabled' : '') + '>Pay them</button><button class="btn" id="alNo" style="background:#8a2f22;border-color:#c0503c">Refuse</button></div>');
    }
    $('alYes').onclick = function () { E.alienAnswer(me, true); closeModal(); flushEvents(); renderTop(); };
    $('alNo').onclick = function () { E.alienAnswer(me, false); closeModal(); flushEvents(); renderTop(); };
  }

  /* ---------- occupation, puppets and fairs in the city screen ---------- */
  function cityStatusHtml(c) {
    var h = '';
    if (c.occ) h += '<div class="picknote" style="border-color:#c0503c">Occupied: ' + c.occ + ' more turns to settle (' + Math.round(R.OCCUPY.cut * c.occ / R.OCCUPY.turns * 100) + '% less production, gold and science, and one unhappy citizen). A garrison and a Courthouse each settle it a turn faster.</div>';
    if (c.puppet) h += '<div class="picknote">A puppet state: it chooses its own builds and makes ' + Math.round(R.OCCUPY.puppetCut * 100) + '% less science and culture, but suffers no occupation and does not count towards empire size. <button class="btn" id="cAnnex" style="min-height:28px;padding:2px 10px">Annex it</button></div>';
    if (E.hasB(c, 'marketplace')) {
      var bl = E.fairBlock(me, c), fr = E.foreignRoutes(me);
      h += '<div class="row" style="font-size:13.5px;margin:4px 0"><span>Trade fair: ' + fr.n + ' foreign route' + (fr.n === 1 ? '' : 's') + ' would bring ' + fr.n * R.FAIR.perRoute + ' gold for ' + R.FAIR.cost + '</span><button class="btn" id="cFair" style="min-height:30px"' + (bl ? ' disabled title="' + esc(bl) + '"' : '') + '>Hold a fair</button></div>';
    }
    return h;
  }
  /* after taking a city: keep it (occupied) or make it a puppet */
  function captureChoice(e) {
    var c = E.cityById(e.city); if (!c || c.civ !== me) return;
    modalQueue.push(function () {
      if (!E.cityById(c.id) || c.civ !== me) return;
      showModal('You hold ' + c.name, '<p style="font-size:16px;margin-top:0">How will you rule ' + esc(c.name) + '?</p>' +
        '<p><b>Annex it:</b> it is yours to run, but it is occupied for ' + R.OCCUPY.turns + ' turns: less production, gold and science, and one unhappy citizen until it settles.</p>' +
        '<p><b>Make it a puppet:</b> no occupation and no strain on your empire, but it builds what it likes and makes ' + Math.round(R.OCCUPY.puppetCut * 100) + '% less science and culture. You can annex it later.</p>' +
        '<div class="go"><button class="btn primary" id="capAnnex">Annex it</button><button class="btn" id="capPuppet">Make it a puppet</button></div>');
      $('capAnnex').onclick = function () { closeModal(); };
      $('capPuppet').onclick = function () { E.makePuppet(me, c.id); closeModal(); flushEvents(); renderTop(); };
    });
  }
  /* ---------- the strange worlds ---------- */
  function twistEvent(e) {
    if (e.big) {
      modalQueue.push(function () {
        showModal(E.S.scen ? E.S.scen.name : 'News', '<p style="font-size:17px;margin-top:0">' + esc(e.text) + '</p><div class="go">' + (e.x != null ? '<button class="btn primary" id="twGo">Show me</button>' : '') + '<button class="btn' + (e.x != null ? '' : ' primary') + '" data-close>Close</button></div>');
        if ($('twGo')) $('twGo').onclick = function () { closeModal(); centerOn(e.x, e.y); };
      });
    } else toast(e.text, e.civ === me ? 'good' : '', e.x != null ? e : null);
    turnNews.push('<b style="color:#c9b6ff">' + esc(e.text) + '</b>');
  }
  /* the patron god of the Age of Myth: choosing one, and calling on it */
  function choosePatronModal() {
    var G = E.GODS;
    showModal('Choose your patron god', '<p style="font-size:15px;margin-top:0">Your people will pray to one god above all. Each answers in its own way, for a price in faith that rises every time.</p><div class="scgrid">' +
      Object.keys(G).map(function (k) { return '<div class="sccard"><b style="font-size:17px">' + esc(G[k].name) + '</b><div style="color:var(--mute);font-size:13px">' + esc(G[k].power) + '</div><p style="margin:6px 0">' + esc(G[k].desc) + '</p><button class="btn primary" data-god="' + k + '">Pray to ' + esc(G[k].name) + '</button></div>'; }).join('') + '</div>');
    $('mbody').querySelectorAll('[data-god]').forEach(function (b) { b.onclick = function () { E.choosePatron(me, b.dataset.god); closeModal(); toast('The ' + myCiv().name + ' pray to ' + G[b.dataset.god].name + '.', 'good'); }; });
  }
  function twistGoalsHtml() {
    var S = E.S, tw = S.twist; if (!tw) return '';
    if (tw.k === 'myth' && E.godOf(me)) {
      var G = E.GODS[E.godOf(me)], bl = E.favourBlock(me);
      return '<div class="lbl" style="margin-top:12px">Your patron: ' + esc(G.name) + '</div><div class="row"><span>' + esc(G.power) + ': ' + esc(G.desc) + ' (' + E.favourPrice(me) + ' faith)</span><button class="btn primary" id="twCall"' + (bl ? ' disabled title="' + esc(bl) + '"' : '') + '>Call on ' + esc(G.name) + '</button></div>' + (bl ? '<div style="font-size:13px;color:var(--mute)">' + esc(bl) + '</div>' : '');
    }
    if (tw.k === 'machine' && tw.owner === me && !tw.off && !tw.core) return '<div class="lbl" style="margin-top:12px">Your artificial mind</div><div class="row"><span>+' + Math.round(R.TWIST.machine.sci * 100) + '% science, ' + R.TWIST.machine.upkeep + ' gold a turn to keep it aligned. The chance it breaks free this turn: ' + (tw.risk * 100).toFixed(1) + '%.</span><button class="btn" id="twOff">Switch it off for good</button></div>';
    if (tw.k === 'asteroid' && !tw.done) { var t = 0; for (var k in tw.pool) t += tw.pool[k]; return '<div style="margin-top:10px;font-size:14px">The asteroid strikes near ' + esc(tw.place) + ' in ' + Math.max(0, tw.at - S.turn) + ' turns. The world has given ' + t + ' of ' + tw.need + ' shields; you have given ' + (tw.pool[me] || 0) + '. Build Planetary Defence in your cities.</div>'; }
    return '';
  }
  function bindTwistGoals() {
    if ($('twCall')) $('twCall').onclick = function () { var r = E.callGod(me); flushEvents(); renderTop(); closeModal(); if (r.err) toast(r.err, 'alert'); };
    if ($('twOff')) $('twOff').onclick = function () { E.switchOff(me); flushEvents(); renderTop(); closeModal(); };
  }
