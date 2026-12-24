  /* ---------- selection & turn flow ---------- */
  function needsOrders(u) { return u.civ === me && u.mv > 0 && !u.fort && !u.job && !u.on && !u.auto && !u.sentry && !u.explore && !u.roadTo && !(u.path && u.path.length) && !skipped[u.id]; }
  function fmtMv(m) { var w = Math.floor(m / 3), f = m % 3; return (w || !f ? w : '') + (f === 1 ? '\u2153' : f === 2 ? '\u2154' : ''); }
  function select(u) {
    if (u !== sel) group = false;
    sel = u; pathPrev = null; pendingTap = null; gotoMode = false; hideTip();
    if (u && !onScreen(u.x, u.y)) centerOn(u.x, u.y);
    renderPanel(); dirty = true;
  }
  var waitPulse = 0;
  function nextUnit() {
    clearTimeout(nextTimer);
    var list = E.unitsOf(me).filter(needsOrders);
    $('endturn').classList.toggle('pulse', !list.length);
    if (!list.length) { select(null); if (E.S && E.S.turn > 0) maybeAutoEnd(); return; }
    var from = sel ? [sel.x, sel.y] : null;
    if (from) list.sort(function (a, b) { return E.dist(a.x, a.y, from[0], from[1]) - E.dist(b.x, b.y, from[0], from[1]); });
    select(list[0]);
    centerOn(list[0].x, list[0].y);
    waitPulse = performance.now();
  }
  function updateVis() { vis = watching() || editing() ? new Uint8Array(E.S.w * E.S.h).fill(1) : E.visibility(me).vis; dirty = miniDirty = true; }
  function afterAction() {
    updateVis(); flushEvents(); renderTop(); renderPanel(); renderAdvisor(); dirty = true;
    if (E.S.over) { setTimeout(showGameOver, 600); return; }
    if (!sel || !E.unitById(sel.id) || sel.mv <= 0 || sel.fort) {
      if (sel && !E.unitById(sel.id)) sel = null;
      clearTimeout(nextTimer); nextTimer = setTimeout(nextUnit, 260);
    }
    runModalQueue();
  }
  function startHumanTurn() {
    if (watching()) return watchTurn();
    skipped = {}; inputLock = false;
    if (window.Sound) Sound.play('turn');
    E.unitsOf(me).slice().forEach(function (u) { if (u.auto && E.unitById(u.id)) { try { AI.workerTurn(u); } catch (e) { console.error(e); } } });
    E.unitsOf(me).slice().forEach(function (u) { if (!u.auto && u.path && u.path.length && E.unitById(u.id)) E.followPath(u); });
    runRoadWorkers();
    E.unitsOf(me).slice().forEach(function (u) { if (u.explore && E.unitById(u.id)) { if (E.S.units.some(function (v) { return E.atWar(me, v.civ) && E.isMil(v) && E.dist(v.x, v.y, u.x, u.y) <= 2; })) { u.explore = 0; toast(U[u.type].name + ' stopped exploring: enemies nearby.', 'alert', { x: u.x, y: u.y }); } else E.exploreStep(u); } });
    E.wakeSentries(me).forEach(function (u) { toast(U[u.type].name + ' on watch spotted enemies nearby.', 'alert', { x: u.x, y: u.y }); });
    undoStack = []; multi = []; ovCache = null; reachFor = null;
    updateVis(); playReplay(); flushEvents();
    try { wonderRaceCheck(); } catch (err) { console.error(err); }
    var mc = myCiv(); mc.campSeen = mc.campSeen || {};
    (E.S.camps || []).forEach(function (i) {
      if (!vis[i] || mc.campSeen[i]) return;
      mc.campSeen[i] = 1;
      var at = { x: E.xOf(i), y: E.yOf(i) };
      if (!mc.campTip) { mc.campTip = 1; modalQueue.push(function () { showModal('A barbarian camp', '<div class="talkhead"><canvas id="campPic" width="96" height="80" style="width:96px;height:80px;box-shadow:none"></canvas><div><p style="font-size:17px;margin:0">Your people have found a barbarian camp.</p><p style="font-size:15px;color:var(--mute);margin:8px 0 0">Raiders set out from it every so often against the nearest cities. Defeat its guard and march a military unit into the camp to destroy it and claim its gold. City-states nearby may reward you for it too.</p></div></div><div class="go"><button class="btn primary" id="campGo">Show me</button><button class="btn" data-close>Close</button></div>'); $('campPic').getContext('2d').drawImage(Render.campSprite(), 0, 0, 96, 80); $('campGo').onclick = function () { closeModal(); centerOn(at.x, at.y); }; }); }
      else toast('A barbarian camp has been spotted.', 'alert', at);
    });
    var S = E.S;
    if (S.pending && S.pending.length) {
      var later = S.pending.filter(function (p) { return !E.pendingFor(p, me); });     // hotseat: requests for the other players wait for their turns
      S.pending.filter(function (p) { return E.pendingFor(p, me); }).forEach(function (p) {
        var o = E.civ(p.from);
        if (!o || (!o.alive && p.kind !== 'conference')) return;
        if (p.kind === 'conference') { modalQueue.push(showConference); return; }
        if (p.kind === 'gameshost') { modalQueue.push(function () { showGamesHost(p); }); return; }
        if (p.kind === 'aliens') { modalQueue.push(function () { showAlienOffer(p); }); return; }
        if (p.kind === 'summit') { modalQueue.push(function () { showSummit(o, p); }); return; }
        if (p.kind && p.kind !== 'peace') { modalQueue.push(function () { proposal(o, p); }); return; }
        if (!E.atWar(me, p.from)) return;
        modalQueue.push(function () {
          showModal('An envoy arrives', '<p style="font-size:17px">' + esc(o.leader) + ' of the ' + esc(o.name) + ' proposes peace between our peoples.</p><div class="go"><button class="btn primary" id="pAcc">Accept peace</button><button class="btn" data-close>Refuse</button></div>');
          $('pAcc').onclick = function () { E.makePeace(me, p.from); closeModal(); flushEvents(); };
        });
      });
      S.pending = later;
    }
    Legacy.checkNow().forEach(function (a) { toast('Achievement earned: ' + a.name + ' \u2014 ' + a.desc, 'good'); turnNews.push('<b style="color:var(--gold)">Achievement earned: ' + esc(a.name) + '</b>'); if (window.Sound) Sound.play('tech'); });
    modalQueue.push(turnReport);
    E.citiesOf(me).forEach(function (c) { if (c.pick) modalQueue.push(function () { if (E.cityById(c.id) && c.civ === me) openCity(c); else runModalQueue(); }); });
    if (!myCiv().research && E.researchOptions(myCiv()).length && E.citiesOf(me).length) modalQueue.push(function () { openResearch(true); });
    autosave(); renderTop();
    if (S.over) { showGameOver(); return; }
    autoEndArmed = true; nextUnit(); runModalQueue();
  }
  function idleCities() { return E.citiesOf(me).filter(function (c) { return c.pick || !c.build || (!U[c.build] && !R.PROJECTS[c.build] && !E.canBuild(c, c.build) && !(B[c.build] && B[c.build].space)); }); }
  function endTurn(force) {
    if (inputLock || !E.S || E.S.over || modalOpen) return;
    var idle = idleCities(), warn = true; try { warn = localStorage.getItem('con.idlewarn') !== 'off'; } catch (e) { }
    if (idle.length && force !== true && warn) {
      showModal('Cities waiting for orders', '<p style="font-size:16px;margin-top:0">' + (idle.length === 1 ? esc(idle[0].name) + ' has' : idle.length + ' cities have') + ' nothing chosen to build:</p>' +
        idle.map(function (c, i) { return '<div class="row" style="font-size:15px;align-items:center"><span><b>' + esc(c.name) + '</b> (size ' + c.size + ')</span><button class="btn" data-idle="' + i + '" style="min-height:32px">Choose</button></div>'; }).join('') +
        '<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;color:var(--mute);margin-top:10px"><input type="checkbox" id="idleOff"> Don\u2019t warn me about this again</label>' +
        '<div class="go"><button class="btn" id="idleGo">End turn anyway</button><button class="btn primary" data-close>Back</button></div>');
      $('mbody').querySelectorAll('[data-idle]').forEach(function (b) { b.onclick = function () { var c = idle[+b.dataset.idle]; closeModal(); centerOn(c.x, c.y); openCity(c); }; });
      $('idleOff').onchange = function () { try { localStorage.setItem('con.idlewarn', this.checked ? 'off' : 'on'); } catch (e) { } };
      $('idleGo').onclick = function () { closeModal(); setTimeout(function () { endTurn(true); }, 60); };
      return;
    }
    sizesBefore = {}; E.citiesOf(me).forEach(function (c) { sizesBefore[c.id] = c.size; });
    if (E.hotseat() && !watching()) { var nxt = E.hotNext(me); if (nxt != null) { select(null); hotHandTo(nxt, startHumanTurn); return; } }     // hotseat: the next player's turn before the rivals move
    inputLock = true; select(null); $('busy').hidden = false; $('endturn').classList.remove('pulse');
    startRecording();
    // the rivals move a few at a time between frames, so the map can still be scrolled and watched
    document.body.classList.add('turning');
    var steps = E.turnSteps(), k = 0, label = $('busy').querySelector('span'), label0 = label.textContent;
    var quick = quickTurns() && !watching(), lastDraw = 0;
    hideDigest();
    function run() {
      var t0 = performance.now();
      try { while (k < steps.length && performance.now() - t0 < (quick ? 45 : 12)) steps[k++](); }
      catch (err) { console.error(err); k = steps.length; setTimeout(function () { throw err; }, 0); }
      if (!quick || t0 - lastDraw > 400) { dirty = miniDirty = true; lastDraw = t0; } else skipDraw = true;      // quick: redraw the map only now and then
      watchFollow();
      if (k < steps.length) {
        var nx = steps[k], who = nx.civ != null ? E.civ(nx.civ) : null;
        label.textContent = who && E.isNation(who) && (myCiv().met[who.id]) ? 'The ' + who.name + ' are moving\u2026' : who && E.isNation(who) ? 'An unknown nation is moving\u2026' : who ? 'Distant peoples are moving\u2026' : 'The world turns\u2026';
        requestAnimationFrame(run); return;
      }
      label.textContent = label0; $('busy').hidden = true; document.body.classList.remove('turning'); skipDraw = false; dirty = miniDirty = true;
      var first = E.hotseat() && !watching() && !E.S.over ? E.hotFirst() : null;
      if (first != null && (first !== me || E.humans().length > 1)) hotHandTo(first, startHumanTurn); else startHumanTurn();
    }
    setTimeout(run, 30);
  }
  /* saves are deflated and base64-encoded ("z:" prefix) where the browser supports it; plain text still loads */
  function pack(str) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(str);
    var cs = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Response(cs).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf), out = '', CH = 0x8000;
      for (var i = 0; i < b.length; i += CH) out += String.fromCharCode.apply(null, b.subarray(i, i + CH));
      return 'z:' + btoa(out);
    }).catch(function () { return str; });
  }
  function unpack(str) {
    if (!str || str.slice(0, 2) !== 'z:') return Promise.resolve(str);
    var bin = atob(str.slice(2)), b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  var saving = null;
  var AUTO_N = 5, quotaWarned = false;
  function autoMeta(k) { try { return JSON.parse(localStorage.getItem(SAVE + '-ameta-' + k) || 'null'); } catch (e) { return null; } }
  /* store, and if the browser is full drop the oldest autosaves until it fits */
  function storeSafe(key, val) {
    for (var tries = 0; tries <= AUTO_N; tries++) {
      try { localStorage.setItem(key, val); return true; } catch (e) {
        var old = null, ot = 1e9;
        for (var k = 0; k < AUTO_N; k++) { var m = autoMeta(k); if (m && SAVE + '-auto-' + k !== key && m.at < ot) { ot = m.at; old = k; } }
        if (old == null) break;
        try { localStorage.removeItem(SAVE + '-auto-' + old); localStorage.removeItem(SAVE + '-ameta-' + old); } catch (e2) { }
      }
    }
    if (!quotaWarned) { quotaWarned = true; toast('Browser storage is full: the game could not be saved. Export your save from the Menu to keep it.', 'alert'); }
    return false;
  }
  function autosave() {
    if (E.S && E.S.watch) return;           // a game you only watch is never saved over yours
    var data = E.save(), who = me, turn = E.S.turn;
    saving = pack(data).then(function (z) {
      storeSafe(SAVE, JSON.stringify({ me: who, data: z }));
      var last = -1, lt = -1;
      for (var k = 0; k < AUTO_N; k++) { var m = autoMeta(k); if (m && m.at > lt) { lt = m.at; last = k; } }
      var lm = last >= 0 ? autoMeta(last) : null;
      if (!lm || lm.turn !== turn || lm.seed !== E.S.seed) {
        var slot = 0, ot = 1e18;
        for (k = 0; k < AUTO_N; k++) { var m2 = autoMeta(k); if (!m2) { slot = k; ot = -1; break; } if (m2.at < ot) { ot = m2.at; slot = k; } }
        var meta = JSON.stringify(saveMeta());
        if (storeSafe(SAVE + '-auto-' + slot, JSON.stringify({ me: who, data: z }))) storeSafe(SAVE + '-ameta-' + slot, meta);
      }
      saving = null;
    });
    return saving;
  }

  /* ---------- moving units ---------- */
  function mates(u) {
    if (!group) return [];
    return E.unitsAt(u.x, u.y).filter(function (v) { return v !== u && v.civ === me && !v.on && E.isShip(v) === E.isShip(u) && v.mv > 0 && !v.job; });
  }
  function snapshot(u) {
    var ex = myCiv().explored, n = 0; for (var i = 0; i < ex.length; i++) n += ex[i] ? 1 : 0;
    return { id: u.id, x: u.x, y: u.y, mv: u.mv, fort: u.fort, sentry: u.sentry, moved: u.moved, job: u.job, on: u.on, heal: u.heal, guard: u.guard, explored: n, ev: evCount, turn: E.S.turn };
  }
  /* moves can be taken back one at a time, newest first, as long as each revealed nothing and nothing else happened */
  function canUndo() {
    var s0 = undoStack[undoStack.length - 1]; if (!s0 || s0.turn !== E.S.turn || inputLock) return false;
    var u = E.unitById(s0.id); if (!u || u.on || s0.on || evCount !== s0.ev || (u.x === s0.x && u.y === s0.y)) return false;
    var ex = myCiv().explored, n = 0; for (var i = 0; i < ex.length; i++) n += ex[i] ? 1 : 0;
    if (n !== s0.explored) return false;
    if (E.unitsAt(s0.x, s0.y).some(function (v) { return v.civ !== me; })) return false;
    return true;
  }
  function undoMove() {
    if (!canUndo()) { toast(undoStack.length ? 'That move cannot be undone: it revealed new land, or something happened.' : 'Nothing to undo.', 'alert'); undoStack = []; renderPanel(); return; }
    var s0 = undoStack.pop(), u = E.unitById(s0.id);
    u.x = s0.x; u.y = s0.y; E.touchUnits(); u.mv = s0.mv; u.fort = s0.fort; u.sentry = s0.sentry; u.moved = s0.moved; u.job = s0.job; u.heal = s0.heal; u.guard = s0.guard; u.path = null;
    select(u); updateVis(); renderPanel(); dirty = true; toast('Move undone.' + (canUndo() ? ' Ctrl Z again to take back the one before.' : ''));
  }
  function moveMulti(tx, ty) {
    var sent = 0, failed = 0;
    multi.forEach(function (id) {
      var v = E.unitById(id); if (!v || v.civ !== me) return;
      if (v.x === tx && v.y === ty) return;
      var p = E.findPath(v, tx, ty, 4000);
      if (!p) { failed++; return; }
      v.path = p; v.fort = 0; v.sentry = 0; v.heal = 0; v.guard = 0; v.explore = 0; E.followPath(v); sent++;
    });
    toast(sent + ' unit' + (sent === 1 ? '' : 's') + ' on the march' + (failed ? '; ' + failed + ' found no route' : '') + '.');
    multi = []; afterAction();
  }
  function moveSel(tx, ty) {
    if (inputLock || !E.inb(tx, ty)) return;
    if (multi.length > 1) { moveMulti(tx, ty); return; }
    if (!sel) return;
    var u = sel, crew = mates(u);
    if (E.rangeOf(u) && E.canRanged(u, tx, ty)) { doRanged(u, tx, ty); return; }
    if (!crew.length) { undoStack.push(snapshot(u)); if (undoStack.length > 12) undoStack.shift(); }
    if (crew.length) {
      var gp = E.dist(u.x, u.y, tx, ty) === 1 ? [[tx, ty]] : E.findPath(u, tx, ty);
      if (!gp) { toast('No route for the group.', 'alert'); return; }
      crew.forEach(function (v) { v.path = gp.map(function (q) { return q.slice(); }); v.fort = 0; v.sentry = 0; });
      u.path = gp; u.crew = crew.map(function (v) { return v.id; }); runPath(u); return;
    }
    if (E.dist(u.x, u.y, tx, ty) === 1) { doStep(u, tx, ty); return; }
    var p = E.findPath(u, tx, ty);
    if (!p && E.closedTo(u, tx, ty) >= 0) { toast('The ' + E.civ(E.closedTo(u, tx, ty)).name + ' keep their borders closed. Agree open borders with them in Talks first.', 'alert'); return; }
    if (!p) { toast(E.isShip(u) ? 'No sea route there. Ships can only enter water and your own coastal cities.' : 'No land route to that spot.', 'alert'); return; }
    u.path = p; runPath(u);
  }
  function doStep(u, x, y) { var fx = u.x, fy = u.y; tutFlag('moved'); handle(u, E.step(u, x, y), fx, fy, x, y); }
  function doRanged(u, x, y) {
    var r = E.rangedAttack(u, x, y); undoStack = [];
    if (r.err) { toast(r.err, 'alert'); return; }
    Render.clash(u.x, u.y, x, y, { win: true, aLoss: 0, dLoss: r.dLoss, aId: u.id, aLives: true, ranged: true });
    setTimeout(function () { Render.boom(x, y); dirty = true; }, 260);
    if (window.Sound) { Sound.play('attack'); if (r.killed) Sound.play('win'); if (r.promoted) setTimeout(function () { Sound.play('promote'); }, 700); }
    Render.floatText(x, y, r.killed ? 'Destroyed' : '\u2212' + r.dLoss + ' hp', r.killed ? '#a8e88a' : '#ffd34d');
    if (r.ransom) toast('Victory brings ' + r.ransom + ' gold.', 'good');
    queue = queue.filter(function (e) { return e.type !== 'combat'; });
    afterAction();
  }
  function handle(u, r, fx, fy, x, y) {
    if (r.needWar != null) {
      var foe = E.civ(r.needWar);
      showModal('Declare war?', '<p style="font-size:17px">You are at peace with ' + esc(E.nm(foe)) + '. Attacking will start a war with ' + esc(foe.leader) + '.' + (foe.cs ? ' Your influence with ' + esc(foe.name) + ' will drop to ' + R.CS.war + ', and conquering it will anger every other city-state.' : '') + '</p><div class="go"><button class="btn primary" id="dw">Declare war</button><button class="btn" data-close>Stay at peace</button></div>');
      $('dw').onclick = function () { closeModal(); confirmWar(r.needWar, function () { doStep(u, x, y); }); };
      return;
    }
    if (r.diplomat) { openDiplomat(u, E.cityById(r.diplomat)); return; }
    if (r.err) { if (r.wait) { toast('Out of movement for this turn. The unit will continue next turn.'); } else toast(r.err); }
    if (r.combat) {
      Render.clash(r.from[0], r.from[1], x, y, { win: r.win, aLoss: r.aLoss, dLoss: r.dLoss, aId: u.id, aLives: r.win });
      setTimeout(function () { Render.boom(x, y); dirty = true; }, 260);
      if (window.Sound) { Sound.play('attack'); Sound.play(r.win ? 'win' : 'lose'); if (r.promoted) setTimeout(function () { Sound.play('promote'); }, 700); }
      Render.floatText(x, y, r.win ? 'Victory' : 'Defeat', r.win ? '#a8e88a' : '#ff8466');
      if (r.promoted) setTimeout(function () { Render.floatText(r.win ? r.x : r.from[0], r.win ? r.y : r.from[1], 'Promotion ready \u2191', '#7ed36b'); }, 400);
      queue = queue.filter(function (e) { return e.type !== 'combat'; });
    } else if (r.moved) { Render.animate(u, fx, fy); if (window.Sound) Sound.play('move'); }
    if (r.captured) toast('You took ' + r.captured + '!', 'good');
    if (r.camp) Render.floatText(x, y, '+' + r.camp + ' gold', '#ffd34d');
    if (r.liberate != null && E.cityAt(x, y)) {
      var lc = E.cityAt(x, y), lcs = E.civ(r.liberate);
      modalQueue.push(function () {
        if (!E.cityById(lc.id) || lc.civ !== me) return runModalQueue();
        showModal('Liberate ' + lcs.name + '?', '<div class="talkhead"><canvas id="libEm" width="192" height="192"></canvas><div><p style="font-size:17px;margin:0">' + esc(lc.name) + ' was once the free ' + esc(R.CS.TYPES[lcs.cs.type].name.toLowerCase()) + ' city-state of ' + esc(lcs.name) + ', until it was conquered.</p>' +
          '<p style="font-size:15px;color:var(--mute);margin:8px 0 0">Set it free and the city goes back to its people, and ' + esc(lcs.name) + ' starts out as your ally (+' + R.CS.liberate + ' influence). Or keep it as one of your own cities.</p></div></div>' +
          '<div class="go"><button class="btn primary" id="libYes">Liberate ' + esc(lcs.name) + '</button><button class="btn" id="libNo">Keep the city</button></div>');
        $('libEm').getContext('2d').drawImage(Render.csEmblem(lcs.cs.type, lcs.color, 96), 0, 0, 192, 192);
        $('libYes').onclick = function () { var lr = E.liberate(me, lc); closeModal(); if (lr.err) toast(lr.err, 'alert'); if (sel && !E.unitById(sel.id)) sel = null; afterAction(); };
        $('libNo').onclick = function () { closeModal(); };
      });
    }
    if (r.ransom) toast('Victory brings ' + r.ransom + ' gold.', 'good');
    if (r.boarded) toast(U[u.type].name + ' boarded the ' + U[E.unitById(r.boarded).type].name + '. Move them onto land to go ashore.');
    afterAction();
  }
  function runPath(u) {
    inputLock = true;
    (function stepOnce() {
      if (!E.unitById(u.id) || !u.path || !u.path.length || u.mv <= 0) {
        inputLock = false; if (u.path && !u.path.length) u.path = null;
        (u.crew || []).forEach(function (id) { var v = E.unitById(id); if (v && v.path && !v.path.length) v.path = null; });
        u.crew = null; afterAction(); return;
      }
      var nx = u.path[0][0], ny = u.path[0][1], fx = u.x, fy = u.y;
      if (u.path.length > 1 && (E.enemyOn(me, nx, ny) || (E.cityAt(nx, ny) && E.cityAt(nx, ny).civ !== me))) { u.path = null; inputLock = false; toast('The way is blocked.'); afterAction(); return; }
      var r = E.step(u, nx, ny);
      if (r.diplomat) { u.path = null; inputLock = false; handle(u, r, fx, fy, nx, ny); return; }
      if (r.moved && !r.combat && !r.captured) {
        u.path.shift(); Render.animate(u, fx, fy);
        (u.crew || []).forEach(function (id) {
          var v = E.unitById(id); if (!v || v.x !== fx || v.y !== fy) return;
          var vr = E.step(v, nx, ny); if (vr.moved && !vr.combat) { v.path && v.path.shift(); Render.animate(v, fx, fy); }
        });
        updateVis();
        if (!onScreen(u.x, u.y)) centerOn(u.x, u.y);
        setTimeout(stepOnce, 140);
      } else {
        if (!r.wait) u.path = null;
        inputLock = false;
        if (r.wait) { afterAction(); return; }
        handle(u, r, fx, fy, nx, ny);
      }
    })();
  }
  var battleAt = null;                     // the attack the battle card shows: { x, y, pv }
  function preview(x, y) {
    pathPrev = null; pathAttack = false; battleAt = null;
    if (!sel || !E.inb(x, y) || (sel.x === x && sel.y === y) || !myCiv().explored[idx(x, y)]) { hideTip(); return null; }
    var enemy = E.enemyOn(me, x, y), c = E.cityAt(x, y), foeCity = c && c.civ !== me;
    var tip = '';
    if (multi.length > 1) { pathPrev = E.findPath(sel, x, y, 3000); dirty = true; return 'Send ' + multi.length + ' selected units here'; }
    if (E.rangeOf(sel) && vis && vis[idx(x, y)] && E.canRanged(sel, x, y)) { pathPrev = [[x, y]]; pathAttack = true; dirty = true; var rpv = E.combatPreview(sel, x, y); if (rpv) { battleAt = { x: x, y: y, pv: rpv }; return ''; } return oddsText(sel, x, y); }
    if (E.dist(sel.x, sel.y, x, y) === 1) pathPrev = [[x, y]];
    else pathPrev = E.findPath(sel, x, y, 3000);
    if (!pathPrev) { var shut = E.closedTo(sel, x, y); return shut >= 0 ? 'Borders closed: the ' + E.civ(shut).name + ' have not agreed open borders' : 'No route'; }
    if ((enemy || foeCity) && pathPrev.length) {
      pathAttack = true;
      var mpv = enemy && U[sel.type].a && pathPrev.length === 1 ? E.combatPreview(sel, x, y) : null;
      if (mpv) { battleAt = { x: x, y: y, pv: mpv }; dirty = true; return ''; }
      if (enemy && U[sel.type].a) tip = pathPrev.length === 1 ? oddsText(sel, x, y) : 'Attack: ' + Math.round(E.odds(sel, x, y) * 100) + '% chance to win (from where it stands now)';
      else if (foeCity && U[sel.type].a) tip = (E.civ(c.civ).cs ? 'Capture the city-state of ' : 'Capture ') + c.name;
      else tip = 'Cannot attack';
      if (pathPrev.length > 1) tip += ' · ' + pathTurns(pathPrev) + ' turns away';
    } else {
      var t = pathTurns(pathPrev);
      tip = t <= 1 ? 'Move here this turn' : t + ' turns';
      if (E.campAt(x, y)) tip = (E.isMil(sel) ? 'Destroy the barbarian camp' : 'Only military units can clear a camp') + ' \u00b7 ' + tip;
    }
    dirty = true; return tip;
  }
  function oddsText(u, x, y) {
    var pv = E.combatPreview(u, x, y); if (!pv) return 'Attack';
    var f1 = function (v) { return v.toFixed(1); };
    var t = pv.ranged ? 'Ranged attack on ' + pv.def + ': about ' + f1(pv.dmg) + ' damage, ' + Math.round(pv.kill * 100) + '% to destroy, no damage back'
      : 'Attack ' + pv.def + ': ' + Math.round(pv.win * 100) + '% to win \u00b7 deal ~' + f1(pv.dmg) + ', take ~' + f1(pv.taken);
    t += ' \u00b7 strength ' + f1(pv.A) + ' vs ' + f1(pv.D);
    if (pv.mods.length) t += ' \u00b7 ' + pv.mods.map(function (m) { return m[0] + (m[1] ? ' ' + m[1] : ''); }).join(', ');
    return t;
  }
  /* the battle card: what an attack would bring, big enough to read at a glance */
  function battleVerdict(p) { return p >= 0.7 ? ['Likely win', Render.cbc('good', '#6fcf6a')] : p >= 0.4 ? ['Risky', Render.cbc('mid', '#e8c24a')] : ['Likely loss', Render.cbc('bad', '#e0543e')]; }
  function showBattle(mx, my) {
    var b = $('battle'); if (!b) { b = document.createElement('div'); b.id = 'battle'; document.body.appendChild(b); }
    if (!battleAt || !sel) { b.hidden = true; return; }
    var pv = battleAt.pv, f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, foe = E.civ(pv.defCiv);
    var p = pv.ranged ? pv.kill : pv.win, vd = battleVerdict(pv.ranged ? Math.max(pv.kill, Math.min(1, pv.dmg / Math.max(1, pv.dHp))) : p);
    var big = pv.ranged ? f1(pv.dmg) + ' <small>damage</small>' : Math.round(p * 100) + '%';
    var sub = pv.ranged ? Math.round(pv.kill * 100) + '% to destroy it · no damage back' : vd[0];
    var aAfter = Math.max(0, pv.aHp - (pv.taken || 0)), dAfter = Math.max(0, pv.dHp - pv.dmg);
    function hp(now, after, col) { return '<div class="bhp"><i style="width:' + after * 10 + '%;background:' + col + '"></i><i class="lost" style="width:' + (now - after) * 10 + '%"></i></div><div class="bhpt">' + now + ' → ~' + f1(after) + ' health</div>'; }
    var mods = pv.mods.map(function (m) { var good = m[2] > 0; return '<div class="bmod" style="color:' + (good ? Render.cbc('good', '#8fe07a') : Render.cbc('bad', '#ff8a70')) + '">' + (good ? '▲ ' : '▼ ') + esc(m[0]) + (m[1] ? ' <b>' + esc(m[1]) + '</b>' : '') + '</div>'; }).join('');
    b.innerHTML = '<div class="bh">⚔ ' + (pv.ranged ? 'Ranged attack' : 'Attack') + ': <b>' + esc(pv.att) + '</b> vs <b>' + esc(pv.def) + '</b> <span>(' + esc(foe.barb ? (/^(Saucer|Mothership)$/.test(pv.def) ? 'the Visitors' : 'barbarians') : 'the ' + foe.name) + ')</span></div>' +
      '<div class="bv" style="color:' + vd[1] + '">' + big + '<span>' + esc(sub) + '</span></div>' +
      (pv.ranged ? '' : '<div class="bbar"><i style="width:' + Math.round(p * 100) + '%;background:' + vd[1] + '"></i></div>') +
      '<div class="bsides"><div><div class="bl">Your ' + esc(pv.att) + '</div><div class="bs">Strength <b>' + f1(pv.A) + '</b></div>' + hp(pv.aHp, aAfter, '#7fb8e0') + '</div>' +
      '<div><div class="bl">Their ' + esc(pv.def) + '</div><div class="bs">Strength <b>' + f1(pv.D) + '</b></div>' + hp(pv.dHp, dAfter, '#e09a7a') + '</div></div>' +
      (mods ? '<div class="bmods">' + mods + '</div>' : '') + '<div class="bfoot">Click to attack</div>';
    b.hidden = false;
    var w = b.offsetWidth, h = b.offsetHeight;
    b.style.left = Math.max(8, Math.min(mx + 22, innerWidth - w - 8)) + 'px';
    b.style.top = Math.max(8, Math.min(my + 22, innerHeight - h - 8)) + 'px';
  }
  function hideBattle() { var b = $('battle'); if (b) b.hidden = true; }
  /* the turn (1 = this turn) on which the unit reaches each step of a path */
  function pathTurnList(p) {
    var full = E.fullMv(sel), mv = sel.mv, turns = 1, px = sel.x, py = sel.y, sea = E.isShip(sel), out = [];
    p.forEach(function (pt) { var c = sea || sel.on ? 3 : E.moveCost(px, py, pt[0], pt[1]); if (mv <= 0 || (mv < c && mv < full)) { turns++; mv = full; } mv -= c; px = pt[0]; py = pt[1]; out.push(turns); });
    return out;
  }
  function pathTurns(p) { var l = pathTurnList(p); return l.length ? l[l.length - 1] : 1; }
  function showTip(t, x, y) { var tp = $('tip'); tp.textContent = t; tp.hidden = false; tp.style.left = Math.min(x + 16, innerWidth - tp.offsetWidth - 8) + 'px'; tp.style.top = (y + 18) + 'px'; }
  /* "Persian city of Susa" / "Persian Warriors" for anything foreign under the cursor */
  function whoTip(x, y) {
    if (!E.inb(x, y) || !vis || !vis[idx(x, y)]) return null;
    var c = E.cityAt(x, y), us = E.unitsAt(x, y).filter(function (u) { return u.civ !== me && !u.on; });
    var o = c && c.civ !== me ? E.civ(c.civ) : us.length ? E.civ(us[0].civ) : null;
    if (!o) return null;
    var rel = o.barb ? 'barbarians' : o.cs && myCiv().met[o.id] ? { ally: 'your ally', friend: 'your friend', angry: 'angry with you', war: 'at war with you', neutral: 'neutral' }[E.csStatus(o, me)] + ', influence ' + E.csInf(o, me) : E.atWar(me, o.id) ? 'at war with you' : E.allied(me, o.id) ? 'your ally' : myCiv().met[o.id] ? 'at peace' : 'not yet met';
    var who = o.barb ? 'Barbarian' : 'The ' + o.name + '\u2019';
    var relT = c && c.rel != null && E.S.rels[c.rel] ? ' \u00b7 follows ' + E.S.rels[c.rel].name : '';
    if (c && c.civ !== me && o.cs) return R.CS.TYPES[o.cs.type].name + ' city-state of ' + c.name + relT + ', size ' + c.size + ' (' + rel + ')' + (us.length ? ' \u00b7 ' + us.length + ' unit' + (us.length > 1 ? 's' : '') : '');
    if (c && c.civ !== me) return (o.barb ? '' : who + ' city of ') + c.name + relT + ', size ' + c.size + ' (' + rel + ')' + (us.length ? ' \u00b7 ' + us.length + ' unit' + (us.length > 1 ? 's' : '') : '');
    var u = us[0];
    if (E.isAlien(u)) { var sh = us.some(E.alienShielded); return 'The Visitors\u2019 ' + U[u.type].name + (us.length > 1 ? ' and ' + (us.length - 1) + ' more' : '') + ' (' + (sh ? 'shielded: they come in peace' : 'hostile') + ')'; }
    if (o.barb && E.campAt(x, y)) return 'Barbarian camp guarded by ' + U[u.type].name + (us.length > 1 ? ' and ' + (us.length - 1) + ' more' : '');
    return (o.barb ? 'Barbarian ' : o.name + ': ') + U[u.type].name + (us.length > 1 ? ' and ' + (us.length - 1) + ' more' : '') + ' (' + rel + ')';
  }
  function hideTip() { $('tip').hidden = true; hideBattle(); }

