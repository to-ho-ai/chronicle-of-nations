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
