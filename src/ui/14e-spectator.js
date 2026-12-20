  /* ---------- spectator mode ----------
     "Watch a game" starts a game where every nation is played by the computer. Turns run by themselves at the chosen
     speed, the camera follows the fighting, and the top bar can show any nation. You can pause, take over the nation
     you are watching and play on, or stop. Nothing is saved and nothing counts toward the Hall of Fame. */
  var watch = { paused: false, speed: 1, follow: true, t: null, last: null, moved: 0 };
  var WATCH_DELAY = [2600, 1100, 250];
  var WATCH_NEWS = { wonder: 1, war: 1, peace: 1, captured: 1, razed: 1, historic: 1, elim: 1, religion: 1, alliance: 1, space: 1, coalition: 1, nuke: 1, golden: 1, age: 1, civilwar: 1, independence: 1, congress: 1 };
  var WATCH_PRI = { nuke: 9, captured: 7, razed: 7, wonder: 6, landing: 5, sacked: 5, combat: 3, city: 2 };
  function watching() { return !!(E.S && E.S.watch && started); }
  function startWatching() {
    if (window.Sound) Sound.init();
    var sd = parseInt(($('aSeed').value || '').replace(/[^0-9]/g, ''), 10);
    E.newGame({ civ: opt.civ, rivals: opt.rivals, size: opt.size, difficulty: opt.difficulty, mapType: opt.mapType, seed: sd || undefined, adv: adv, allAI: true });
    E.S.watch = 1; me = 0; sel = null;
    watch.paused = false; watch.last = null;
    enterGame();
    view.z = Math.max(0.7, view.z * 0.7);
    toast('Watching a game of ' + E.S.civs.filter(function (k) { return E.isNation(k); }).length + ' nations. Every nation is played by the computer.', 'good');
    renderWatchBar();
    watchTurn();
  }
  /* the turn has come round: no orders to give, so the next turn starts after a pause */
  function watchTurn() {
    inputLock = true; select(null); modalQueue = []; if (modalOpen) closeModal();
    var wo = $('wOk'); if (wo) wo.click();
    E.S.pending = [];
    flushEvents(); renderTop(); renderWatchBar(); dirty = miniDirty = true;
    if (E.S.over) { watchOver(); return; }
    clearTimeout(watch.t);
    if (!watch.paused) watch.t = setTimeout(watchNext, WATCH_DELAY[watch.speed]);
  }
  function watchNext() {
    if (!watching() || watch.paused || E.S.over) return;
    if (modalOpen) closeModal();
    inputLock = false; endTurn(true);
  }
  /* during the turn: move the camera to the most dramatic thing that just happened */
  function watchFollow() {
    if (!watching() || !watch.follow) return;
    var log = E.S.log, best = null, bp = 0;
    for (var k = log.length - 1; k >= 0 && log[k] !== watch.last; k--) {
      var e = log[k], p = WATCH_PRI[e.type] || 0;
      if (e.x != null && p > bp) { bp = p; best = e; }
    }
    watch.last = log[log.length - 1] || null;
    var now = performance.now();
    if (best && (bp >= 6 || now - watch.moved > 1400)) { watch.moved = now; centerOn(best.x, best.y); }
  }
  function watchNews(e) {
    if (!WATCH_NEWS[e.type] || e.quiet) return;
    if (e.type === 'golden' && !/begins/.test(e.text || '')) return;
    toast(e.text, e.type === 'war' || e.type === 'captured' || e.type === 'razed' || e.type === 'nuke' || e.type === 'elim' ? 'alert' : 'good', e.x != null ? e : null);
  }
  function watchOver() {
    var o = E.S.over, L = o.leader != null ? E.civ(o.leader) : null;
    var how = { conquest: 'by conquest', culture: 'by culture', diplomatic: 'by diplomacy', space: 'by reaching Alpha Centauri', score: 'on score' }[o.how] || '';
    var rows = E.S.civs.filter(function (k) { return E.isNation(k); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); }).map(function (k) {
      return '<tr><td><span class="sw" style="background:' + k.color + '"></span>' + esc(k.name) + (k.alive ? '' : ' \u2014 destroyed') + '</td><td class="r num">' + E.score(k.id) + '</td></tr>';
    }).join('');
    showModal('The game is over', '<p style="font-size:17px;margin-top:0">' + (L ? 'The <b>' + esc(L.name) + '</b> won ' + how + ' in ' + E.yearOf(E.S.turn) + '.' : 'The age has ended.') + '</p><table><tbody>' + rows + '</tbody></table>' +
      '<div class="go"><button class="btn" id="wHist">Read the history</button><button class="btn primary" id="wBack">Back to the start</button></div>');
    $('wBack').onclick = function () { closeModal(); stopWatching(); };
    $('wHist').onclick = function () { closeModal(); openReports('chron'); };
  }
  function renderWatchBar() {
    var bar = $('watchbar');
    document.body.classList.toggle('watching', watching());
    if (!watching()) { if (bar) bar.hidden = true; return; }
    var S = E.S, ns = S.civs.filter(function (k) { return E.isNation(k) && k.alive; });
    bar.hidden = false;
    bar.innerHTML = '<b>Watching</b><span class="wb-turn">' + E.yearOf(S.turn) + '</span>' +
      '<button class="btn" id="wbPause">' + (watch.paused ? 'Play \u25b6' : 'Pause \u275a\u275a') + '</button>' +
      '<span class="seg">' + ['Slow', 'Normal', 'Fast'].map(function (n, i) { return '<button data-ws="' + i + '"' + (watch.speed === i ? ' class="on"' : '') + '>' + n + '</button>'; }).join('') + '</span>' +
      '<label><input type="checkbox" id="wbFollow"' + (watch.follow ? ' checked' : '') + '> Follow the action</label>' +
      '<label>Show <select id="wbCiv">' + ns.map(function (k) { return '<option value="' + k.id + '"' + (k.id === me ? ' selected' : '') + '>the ' + esc(k.name) + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn" id="wbTake" title="Play on as the nation shown in the top bar">Take over</button><button class="btn" id="wbStop">Stop</button>';
    $('wbPause').onclick = function () { watch.paused = !watch.paused; renderWatchBar(); if (!watch.paused && !document.body.classList.contains('turning')) { clearTimeout(watch.t); watch.t = setTimeout(watchNext, 200); } };
    bar.querySelectorAll('[data-ws]').forEach(function (b) { b.onclick = function () { watch.speed = +b.dataset.ws; renderWatchBar(); }; });
    $('wbFollow').onchange = function () { watch.follow = this.checked; };
    $('wbCiv').onchange = function () { me = +this.value; var c = E.citiesOf(me)[0]; if (c) centerOn(c.x, c.y); updateVis(); renderTop(); renderPanel(); };
    $('wbTake').onclick = takeOver;
    $('wbStop').onclick = function () {
      showModal('Stop watching?', '<p>Leave this game and go back to the start screen? It is not saved.</p><div class="go"><button class="btn" data-close>Keep watching</button><button class="btn primary" id="wbStopGo">Stop</button></div>');
      $('wbStopGo').onclick = function () { closeModal(); stopWatching(); };
    };
  }
  function takeOver() {
    watch.paused = true; clearTimeout(watch.t);
    var go = function () {
      if (document.body.classList.contains('turning')) { setTimeout(go, 120); return; }          // let the turn under way finish first
      var cv = myCiv();
      E.S.watch = 0; cv.human = true; cv.explored = new Array(E.S.w * E.S.h).fill(1);
      $('watchbar').hidden = true; document.body.classList.remove('watching');
      toast('You now lead the ' + cv.name + '. Good luck.', 'good');
      updateVis(); renderTop(); renderPanel(); startHumanTurn();
    };
    go();
  }
  function stopWatching() { clearTimeout(watch.t); watch.paused = true; if (E.S) E.S.watch = 0; $('watchbar').hidden = true; document.body.classList.remove('watching'); backToStart(); }
  $('watchBtn').onclick = startWatching;

  /* ---------- control groups ----------
     Shift+1..9 keeps the selected units (or the selected unit and those on its tile) as a numbered group; Alt+1..9,
     or a click on the group bar, selects the group again. Groups are saved with the game. */
  function cgroups() { var S = E.S; S.cg = S.cg || {}; S.cg[me] = S.cg[me] || {}; return S.cg[me]; }
  function cgAlive(n) { return (cgroups()[n] || []).map(function (id) { return E.unitById(id); }).filter(function (u) { return u && u.civ === me; }); }
  function cgAssign(n) {
    var ids = multi.length > 1 ? multi.slice() : sel && sel.civ === me ? [sel.id].concat(E.unitsAt(sel.x, sel.y).filter(function (v) { return v !== sel && v.civ === me && !v.on && E.isMil(v) === E.isMil(sel); }).map(function (v) { return v.id; })) : [];
    if (!ids.length) { toast('Select a unit first, then press Shift+' + n + ' to keep it as group ' + n + '.'); return; }
    cgroups()[n] = ids; renderGroups();
    toast('Group ' + n + ': ' + ids.length + ' unit' + (ids.length > 1 ? 's' : '') + '. Press Alt+' + n + ' (or click it below) to select them again.', 'good');
  }
  function cgRecall(n) {
    var l = cgAlive(n);
    if (!l.length) { delete cgroups()[n]; renderGroups(); toast('Group ' + n + ' is empty. Select units and press Shift+' + n + ' to make it.'); return; }
    cgroups()[n] = l.map(function (u) { return u.id; });
    var lead = l.filter(needsOrders)[0] || l[0];
    select(lead); centerOn(lead.x, lead.y);
    multi = l.length > 1 ? l.map(function (u) { return u.id; }) : [];
    renderPanel(); renderGroups(); dirty = true;
  }
  function renderGroups() {
    var bar = $('cgBar'); if (!bar) return;
    if (!started || !E.S || (E.S.watch)) { bar.hidden = true; return; }
    var g = cgroups(), keys = Object.keys(g).filter(function (k) { return cgAlive(k).length; }).sort();
    bar.hidden = !keys.length;
    bar.innerHTML = keys.map(function (k) {
      var l = cgAlive(k), on = sel && l.some(function (u) { return u.id === sel.id; });
      return '<button class="btn' + (on ? ' primary' : '') + '" data-cg="' + k + '" title="Group ' + k + ': ' + esc(l.slice(0, 6).map(function (u) { return U[u.type].name; }).join(', ')) + (l.length > 6 ? '\u2026' : '') + ' (Alt+' + k + ')"><b>' + k + '</b> \u00d7' + l.length + '</button>';
    }).join('');
    bar.querySelectorAll('[data-cg]').forEach(function (b) { b.onclick = function () { cgRecall(b.dataset.cg); }; });
  }
  function cgKey(e) {
    var m = /^Digit([1-9])$/.exec(e.code || ''); if (!m || e.ctrlKey || e.metaKey) return false;
    if (e.shiftKey && !e.altKey) { e.preventDefault(); cgAssign(m[1]); return true; }
    if (e.altKey && !e.shiftKey) { e.preventDefault(); cgRecall(m[1]); return true; }
    return false;
  }
