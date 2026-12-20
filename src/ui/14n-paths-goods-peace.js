  /* ---------- city paths ---------- */
  function showPathChooser(c) {
    if (!c || c.civ !== me || E.pathOf(c) || !E.pathsOn()) return runModalQueue();
    var K = R.CITYPATH.kinds;
    var Y = E.pathYields(c), YK = [['sci', 'Science', '#7fc3ff'], ['p', 'Production', '#e0a35a'], ['cul', 'Culture', '#d79be8'], ['gold', 'Gold', '#f2cf5a'], ['faith', 'Faith', '#f4f0dc']];
    var h = '<p style="font-size:16px;margin-top:0">' + esc(c.name) + ' has grown to size ' + c.size + '. What will it be known for? The choice is for good.</p>' +
      '<div class="pathnow"><span class="pl">' + esc(c.name) + ' now, per turn</span>' + YK.map(function (q) { return '<span class="pv" style="color:' + q[2] + '"><b>' + Y[q[0]] + '</b> ' + q[1].toLowerCase() + '</span>'; }).join('') + '</div><div class="pathgrid">' +
      Object.keys(K).map(function (k) { var no = E.canChoosePath(c, k); return '<button class="btn pathbtn" data-path="' + k + '"' + (no ? ' disabled title="' + esc(no) + '"' : '') + '><b>' + esc(K[k].name) + '</b><small>' + esc(K[k].desc) + '</small>' + pathGain(c, k, YK) + '</button>'; }).join('') +
      '</div><div class="go"><button class="btn" data-close>Decide later (in the city screen)</button></div>';
    showModal('The path of ' + c.name, h);
    $('mbody').querySelectorAll('[data-path]').forEach(function (b) { b.onclick = function () { var r = E.choosePath(c, b.dataset.path); if (r.err) { toast(r.err, 'alert'); return; } closeModal(); flushEvents(); renderPanel(); if (window.Sound) Sound.play('great'); }; });
  }
  /* what a path would add to this city now, e.g. "Here: +4 science, +2 culture" */
  function pathGain(c, k, YK) {
    var d = E.pathPreview(c, k).diff, parts = YK.filter(function (q) { return d[q[0]]; }).map(function (q) { return '<span style="color:' + q[2] + '">' + (d[q[0]] > 0 ? '+' : '') + d[q[0]] + ' ' + q[1].toLowerCase() + '</span>'; });
    var K = R.CITYPATH.kinds[k], none = (K.sm || K.gm || K.pm) ? 'Here: less than 1 more a turn at today\u2019s output' : (K.def || K.mil) ? 'Here: its gains are in defence and building units, not yields' : 'Here: no change to yields now';
    return '<span class="pathgain"' + (parts.length ? '' : ' style="color:var(--mute);font-weight:400"') + '>' + (parts.length ? 'Here: ' + parts.join(', ') : none) + '</span>';
  }
  /* ---------- peace conferences ---------- */
  function showConference() {
    var cf = E.S.conf; if (!cf) return runModalQueue();
    var host = cf.host != null ? E.civ(cf.host) : null, mine = cf.wars.filter(function (w) { return w.a === me || w.b === me; });
    var give = cf.give.map(function (g) { var c = E.cityById(g.city); return c ? '<li>' + esc(c.name) + ' goes back from the ' + esc(E.civ(g.from).name) + ' to the ' + esc(E.civ(g.to).name) + (g.from === me ? ' <b style="color:#ff9f80">(you give it up)</b>' : g.to === me ? ' <b style="color:#9fe08a">(it comes back to you)</b>' : '') + '</li>' : ''; }).join('');
    var h = '<p style="font-size:16px;margin-top:0">' + (host ? 'The ' + esc(host.name) + ' have' : 'The nations of the world have') + ' called a conference to end the wars of ' +
      esc(Array.from(new Set([].concat.apply([], cf.wars.map(function (w) { return [w.a, w.b]; })))).map(function (cid) { return cid === me ? 'your nation' : 'the ' + E.civ(cid).name; }).join(', ')) + '.</p>' +
      '<p>Every war among them would end at once: ' + mine.map(function (w) { return 'yours with the ' + esc(E.civ(w.a === me ? w.b : w.a).name); }).join(', ') + ', and the others.</p>' +
      '<div class="lbl">Terms</div>' + (give ? '<ul style="font-size:15px">' + give + '</ul>' : '<p>Every side keeps what it holds now.</p>') +
      '<p style="color:var(--mute);font-size:13.5px">Each side keeps the cities it took in these wars if it took more than it lost; otherwise they go back. If anyone refuses, the conference fails.</p>' +
      '<div class="go"><button class="btn primary" id="cfYes">Sign the peace</button><button class="btn" id="cfNo">Refuse</button></div>';
    showModal('A peace conference', h);
    $('cfYes').onclick = function () { var r = E.conferenceAnswer(me, true); closeModal(); flushEvents(); renderTop(); dirty = miniDirty = true; if (!r) toast('Your signature is on the treaty. It is waiting for the other players.', 'good'); };
    $('cfNo').onclick = function () { E.conferenceAnswer(me, false); closeModal(); flushEvents(); };
  }
  /* ---------- wonders being built now (Reports → Wonders) ---------- */
  function wondersUnderway() {
    var races = E.wonderRaces().filter(function (r) { return r.civ === me || myCiv().met[r.civ]; });
    if (!races.length) return '<p style="color:var(--mute)">No nation you know is building a wonder.</p>';
    races.sort(function (a, b) { return (B[a.w].name > B[b.w].name ? 1 : -1) || a.left - b.left; });
    return '<table class="wrace"><thead><tr><th>Wonder</th><th>Nation</th><th>City</th><th>Progress</th><th>Turns</th></tr></thead><tbody>' + races.map(function (r) {
      var cv = E.civ(r.civ), mineR = r.civ === me, pct = mineR ? Math.round(r.pct * 100) : Math.round(r.pct * 10) * 10;      // a rival's progress is only known roughly
      var rival = races.some(function (q) { return q.w === r.w && q.civ !== r.civ; });
      return '<tr' + (rival ? ' class="contest"' : '') + '><td><b>' + esc(B[r.w].name) + '</b>' + (rival ? ' <span style="color:#f0b050;font-size:12px">race</span>' : '') + '</td><td><span class="sw" style="background:' + cv.color + '"></span> ' + (mineR ? 'You' : esc(cv.name)) + '</td><td>' + esc(r.name) + '</td>' +
        '<td><div class="wbar"><i style="width:' + pct + '%;background:' + cv.color + '"></i></div> <small>' + (mineR ? '' : 'about ') + pct + '%</small></td><td class="num">' + (mineR ? r.left : 'about ' + Math.max(1, Math.round(r.left / 2) * 2)) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  /* ---------- trade goods (Reports → Resources, and the city screen) ---------- */
  function goodsHtml() {
    var fa = E.fashionsOf(me), sent = {};
    E.citiesOf(me).forEach(function (c) { if ((c.routes || []).length) { var g = E.goodOf(c); sent[g.name] = (sent[g.name] || 0) + 1; } });
    return '<div class="lbl">Trade goods</div><p style="font-size:14.5px">Your caravans and ships carry ' + (Object.keys(sent).length ? Object.keys(sent).map(esc).join(', ') : '<span style="color:var(--mute)">nothing yet: no trade routes</span>') + '.</p>' +
      '<p style="font-size:14.5px">In fashion among your people (each counts as a luxury, up to ' + R.GOODS.max + '): ' + (fa.length ? fa.map(function (f) { return '<b>' + esc(f.name) + '</b> <small style="color:var(--mute)">from the ' + esc(E.civ(f.from).name) + '</small>'; }).join(', ') : '<span style="color:var(--mute)">nothing yet. Trade routes to foreign cities bring their goods.</span>') + '</p>';
  }
