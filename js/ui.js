/* Chronicle of Nations — ui.js
   Input, camera, panels and screens. Talks to Engine for rules and Render for pictures.
   Built from the parts in src/ui/ by tools/build.js: edit those, then run  node tools/build.js
*/
(function () {
  'use strict';
  var E = Engine, R = RULES, U = R.UNITS, B = R.BUILDINGS;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('map'), ctx = cv.getContext('2d'), mini = $('mini');
  var view = { cx: 0, cy: 0, z: 1.1, W: 0, H: 0, dpr: 1 }, camT = null;
  var me = 0, started = false, sel = null, hover = null, info = null, vis = null;
  var dirty = true, miniDirty = true, lastDraw = 0, inputLock = false, gotoMode = false;
  var group = false, rallyFor = null, distPick = null, overlay = null, multi = [], undoStack = [], evCount = 0, sizesBefore = null, ovCache = null;
  var skipped = {}, pathPrev = null, pathAttack = false, pendingTap = null, nextTimer = 0;
  var queue = [], modalQueue = [], modalOpen = false, modalOnClose = null, overShown = false;
  var SAVE = 'chronicle-of-nations-save-v1';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function myCiv() { return E.civ(me); }
  function idx(x, y) { return E.idx(x, y); }

  /* ---------- canvas & camera ---------- */
  /* map sharpness: on a high-density screen a slow frame drops to normal density (Auto), or always (Fast) */
  var lowRes = false, qSwitch = 0;
  function mapQuality() { return prefGet('quality', 'auto'); }
  function resize() {
    var full = Math.min(2, window.devicePixelRatio || 1), q = mapQuality();
    view.dpr = q === 'fast' || (q === 'auto' && lowRes) ? 1 : full; view.W = innerWidth; view.H = innerHeight;
    cv.width = Math.round(view.W * view.dpr); cv.height = Math.round(view.H * view.dpr);
    cv.style.width = view.W + 'px'; cv.style.height = view.H + 'px'; dirty = miniDirty = true;
  }
  function clampCam() {
    var S = E.S; if (!S) return;
    if (S.topo === 'band') {       // a globe: endless east and west, ice at top and bottom
      view.z = Math.max(view.z, minZoom());
      view.cy = Math.max(Math.min(S.h * 8, view.H / 2 / view.z - 40), Math.min(Math.max(S.h * 8, S.h * 16 - view.H / 2 / view.z + 40), view.cy));
      return;
    }
    view.cx = Math.max(-S.h * 32, Math.min(S.w * 32, view.cx));
    view.cy = Math.max(0, Math.min((S.w + S.h) * 16, view.cy));
  }
  /* on a globe the view may not be wider than the world, or the far side would show twice */
  function prefOn(k) { try { return localStorage.getItem(k) !== 'off'; } catch (e) { return true; } }
  function quickTurns() { try { return localStorage.getItem('con.quick') === 'on'; } catch (e) { return false; } }
  var skipDraw = false;          // quick rival turns: the map is redrawn only now and then while rivals move
  Render.setWaterAnim(prefOn('con.water')); Render.setWeather(prefOn('con.weather')); Render.setWildlife(prefOn('con.wildlife')); Render.setDayNight(prefOn('con.daynight'));
  /* Zooming out past the closest whole-map view switches to the strategic (political) map, which can go much
     further: a globe may then show more than once across the screen, which is fine on a political map. */
  function detailZoom() { var S = E.S; return S && S.topo === 'band' ? Math.max(0.45, view.W / (S.w * 64 - 160)) : 0.45; }
  function minZoom() {
    var S = E.S; if (!S) return 0.45;
    view.stratZ = detailZoom() - 0.001;
    var fit = S.topo === 'band' ? Math.min(view.W / (S.w * 64 * 1.6), view.H / (S.h * 16 + 80)) : Math.min(view.W / ((S.w + S.h) * 32 + 200), view.H / ((S.w + S.h) * 16 + 120));
    return Math.max(0.05, Math.min(0.4, fit));
  }
  function centerOn(x, y, instant) {
    var w = Render.worldOf(x, y);
    if (instant) { view.cx = w[0]; view.cy = w[1]; camT = null; } else camT = [w[0], w[1]];
    dirty = miniDirty = true;
  }
  function onScreen(x, y) {
    var w = Render.worldOf(x, y), sx = (w[0] - view.cx) * view.z + view.W / 2, sy = (w[1] - view.cy) * view.z + view.H / 2;
    return sx > 80 && sx < view.W - 80 && sy > 140 && sy < view.H - 200;
  }
  function zoomAt(f, sx, sy) {
    var z0 = view.z, z1 = Math.max(minZoom(), Math.min(3, z0 * f));
    if (sx == null) { sx = view.W / 2; sy = view.H / 2; }
    var wx = (sx - view.W / 2) / z0 + view.cx, wy = (sy - view.H / 2) / z0 + view.cy;
    view.z = z1; view.cx = wx - (sx - view.W / 2) / z1; view.cy = wy - (sy - view.H / 2) / z1;
    camT = null; clampCam(); dirty = miniDirty = true;
    var thr = view.stratZ || Render.stratZ;
    if (z0 >= thr && z1 < thr && !Render.strat.on) { var seenS = false; try { seenS = !!localStorage.getItem('con.stratSeen'); localStorage.setItem('con.stratSeen', '1'); } catch (e) { } if (!seenS) toast('The strategic map: nations, borders, cities and armies at a glance. Zoom in for the full map, or press F3 to switch at any zoom.'); }
  }
  /* what a running city project is doing this turn, in words */
  function projectNote(c, y) {
    var pj = R.PROJECTS[c.build], n = y.p > 0 ? Math.max(1, Math.floor(y.p * pj.rate)) : 0;
    if (c.build === 'wealth') return 'Shields become gold: +' + n + ' gold a turn.';
    if (c.build === 'research') return 'Scholars are paid from the workshops: +' + n + ' science a turn.';
    if (c.build === 'festival') return 'Feasts and plays: +' + n + ' culture a turn, and ' + pj.content + ' unhappy citizen kept content.';
    if (c.build === 'drills') { var k = E.unitsAt(c.x, c.y).filter(function (u) { return u.civ === c.civ && E.isMil(u) && (u.xp || 0) < pj.cap; }).length;
      return k ? k + ' unit' + (k > 1 ? 's' : '') + ' here gain' + (k > 1 ? '' : 's') + ' ' + Math.max(1, n) + ' experience a turn (up to ' + pj.cap + ').' : 'No units here have anything left to learn from drills.'; }
    return '';
  }
  function turnsFor(c) {
    if (!c.build || R.PROJECTS[c.build]) return '';
    var p = E.cityYield(c).p, rem = E.itemCost(c.build, c.civ, c) - c.shields;
    if (rem <= 0) return 'next turn';
    return p > 0 ? Math.ceil(rem / p) + 't' : '—';
  }
  function airState() { if (nukeAim && E.unitById(nukeAim.id)) return { now: U[nukeAim.type].range || 12, max: 0, fuel: 0, bases: [], x: nukeAim.x, y: nukeAim.y }; if (!sel || sel.civ !== me || !E.isAir(sel)) return null; var a = E.airReach(sel); a.x = sel.x; a.y = sel.y; return a; }
  function foundState() {
    if (!sel || sel.civ !== me || U[sel.type].kind !== 'settler') return null;
    var t = hover && E.inb(hover[0], hover[1]) && myCiv().explored[idx(hover[0], hover[1])] ? hover : [sel.x, sel.y];
    if (E.canFound({ type: sel.type, civ: me, x: t[0], y: t[1] })) return null;
    return E.foundPreview(me, t[0], t[1]);
  }
  function drawState() {
    if (sel) Render.waitSince = waitPulse;
    return { me: started ? me : -1, explored: started ? myCiv().explored : null, vis: started ? vis : null, sel: sel, hover: hover,
             path: pathPrev, pathT: pathPrev && sel && pathPrev.length > 1 ? pathTurnList(pathPrev) : null, pathFrom: sel ? [sel.x, sel.y] : null, pathAttack: pathAttack, battle: battleAt && sel ? { x: battleAt.x, y: battleAt.y, p: battleAt.pv.ranged ? battleAt.pv.kill : battleAt.pv.win, ranged: !!battleAt.pv.ranged, dmg: battleAt.pv.dmg } : null, showBuild: started, turnsFor: turnsFor, unrest: started ? unrest : null, sites: distPick, overlay: started ? overlayData() : null, multi: multi,
             reach: started && reachFor && E.unitById(reachFor.id) ? reachFor.data : null, air: started ? airState() : null, found: started ? foundState() : null, pins: started ? E.pins(me) : null };
  }
  var drawCost = 16;     // how long a frame takes here; slow machines get fewer ambient frames
  function frame(now) {
    if (camT) {
      view.cx += (camT[0] - view.cx) * 0.2; view.cy += (camT[1] - view.cy) * 0.2;
      if (Math.abs(camT[0] - view.cx) < 0.6 && Math.abs(camT[1] - view.cy) < 0.6) { view.cx = camT[0]; view.cy = camT[1]; camT = null; }
      dirty = miniDirty = true;
    }
    if (!started && E.S) { view.cx += 0.12; view.cy += 0.04; dirty = true; if (view.cx > E.S.w * 32 * 0.8) view.cx = -E.S.h * 16; }
    var want = dirty || Render.busy() || (sel && now - lastDraw > Math.max(40, drawCost * 2.5)) || (started && Render.ambient() && now - lastDraw > Math.max(Render.weatherLive() ? 45 : 110, drawCost * (Render.weatherLive() ? 3 : 6)));
    if (skipDraw) want = dirty;
    if (E.S && want) { Render.draw(ctx, view, drawState()); dirty = false; drawCost = drawCost * 0.8 + (performance.now() - now) * 0.2; lastDraw = now;
      if (mapQuality() === 'auto' && (window.devicePixelRatio || 1) > 1.2 && now - qSwitch > 4000) {
        if (!lowRes && drawCost > 30) { lowRes = true; qSwitch = now; resize(); }
        else if (lowRes && drawCost < 6) { lowRes = false; qSwitch = now; resize(); }
      }
    }
    if (E.S && started && miniDirty) { Render.drawMini(mini, view, { explored: myCiv().explored, vis: vis }); miniDirty = false; }
    if (E.S && started && now - ambAt > 1000) { ambAt = now; ambientTick(); }
    requestAnimationFrame(frame);
  }
  /* what is on screen sets the sounds of the world: sea, wind over hills and open land, forests, cities, night */
  var ambAt = 0;
  function ambientTick() {
    if (!window.Sound || !Sound.ready() || !Sound.ambient || Sound.prefs.amb === false) return;
    var S = E.S, ex = myCiv().explored, n = 0, sea = 0, wind = 0, forest = 0, land = 0, city = 0, rain = 0, storm = 0, w = innerWidth, h = innerHeight;
    var fronts = prefOn('con.weather') && E.weatherFronts ? E.weatherFronts(S.turn).filter(function (f) { return f.kind === 'rain' || f.kind === 'storm'; }) : [];
    for (var gy = 1; gy <= 5; gy++) for (var gx = 1; gx <= 7; gx++) {
      var t = Render.pick(view, w * gx / 8, h * gy / 6); if (!t || !E.inb(t[0], t[1])) continue;
      var i = idx(t[0], t[1]); if (ex && !ex[i]) continue;
      var tl = S.tiles[i]; n++;
      for (var fi = 0; fi < fronts.length; fi++) if (E.inFront(fronts[fi], t[0], t[1])) { rain++; if (fronts[fi].kind === 'storm') storm++; break; }
      if (R.TERRAIN[tl.t].water) { sea += tl.deep ? 0.7 : 1; continue; }
      land++;
      if (/^(mountains|hills|glacier|tundra|desert)$/.test(tl.t)) wind++;
      if (tl.t === 'forest' || tl.t === 'jungle') forest++;
      if (tl.own >= 0) { var c = E.cityById(tl.own); if (c && E.dist(c.x, c.y, t[0], t[1]) <= 1) city += Math.min(1.5, 0.4 + c.size / 14); }
    }
    if (!n) { Sound.ambient({ sea: 0, wind: 0.2, forest: 0, city: 0, land: 0, night: false }); return; }
    var far = view.z < 0.6 ? 0.5 : 1, dn = S.turn % 8, night = dn === 5 || dn === 6;
    Sound.ambient({ sea: Math.min(1, sea / n * 1.3), wind: Math.min(1, (wind / n) * 1.4 + (far < 1 ? 0.3 : 0.05)), forest: Math.min(1, forest / n * 2) * far, city: Math.min(1, city / n * 3) * far * (night ? 0.6 : 1), land: land / n, night: night, rain: Math.min(1, rain / n * 2.2), storm: Math.min(1, storm / n * 2.5) });
  }

  /* ---------- events from the engine ---------- */
  E.on(function (e) { evCount++; if (started) { queue.push(e); hotPush(e); } });
  function relevant(e) {
    var cvm = myCiv();
    if (e.civ === me || e.other === me) return true;
    if (e.type === 'wonder' || e.type === 'elim' || e.type === 'warming' || e.type === 'nuke' || e.type === 'culturewin') return true;
    if (e.type === 'flip' && (cvm.met[e.civ] || cvm.met[e.other])) return true;
    if (e.type === 'space' && !e.quiet) return true;
    if (e.type === 'coalition' && cvm.met[e.civ]) return true;
    if ((e.type === 'independence' || e.type === 'dmzbroken') && (cvm.met[e.civ] || cvm.met[e.other])) return true;
    if ((e.type === 'war' || e.type === 'peace' || e.type === 'captured' || e.type === 'razed') && (cvm.met[e.civ] || cvm.met[e.other])) return true;
    return false;
  }
  /* the sound an event makes for the player, if any */
  var SOUND_OF = { city: 'city', tech: 'tech', great: 'great', age: 'age', built: 'build', golden: 'great', disaster: 'disaster', flood: 'disaster', storm: 'disaster',
                   loyalty: 'alert', revolt: 'alert', plunder: 'alert', emergency: 'alert', famine: 'alert', pollution: 'alert', dominance: 'great', religion: 'great', pantheonfound: 'peace', csally: 'peace', route: 'coin' };
  function eventSound(e) {
    if (!window.Sound) return;
    var t = e.type, mine = e.civ === me || e.other === me;
    if (t === 'climate' || t === 'warming') return Sound.play('disaster');
    if (t === 'war') { if (mine) Sound.play('war'); return; }
    if (t === 'peace') { if (mine) Sound.play('peace'); return; }
    if (t === 'captured') { if (e.civ === me) Sound.play('win'); else if (e.other === me) Sound.play('alert'); return; }
    if (t === 'competition') { if (e.done && e.civ === me) Sound.play('win'); return; }
    if (e.civ !== me || (e.quiet && t !== 'tech' && t !== 'built')) return;
    if (SOUND_OF[t]) Sound.play(SOUND_OF[t]);
  }
  function flushEvents() {
    var q = queue; queue = [];
    q.forEach(function (e) {
      crierNews(e);
      if (e.type === 'wevent' && !e.done && !watching()) { wevAnnounce(e); toast(e.text, 'good', e); return; }
      if (sceneFromEvent(e)) { toast(e.text, e.other === me ? 'alert' : 'good', e); return; }
      if (watching()) {
        if (e.type === 'combat' && e.x != null) Render.clash(e.fx != null ? e.fx : e.x, e.fy != null ? e.fy : e.y, e.x, e.y, { win: e.win, aLoss: e.aLoss, dLoss: e.dLoss });
        watchNews(e); return;
      }
      eventSound(e);
      var mine = e.civ === me || e.other === me, seen = vis && e.x != null && vis[idx(e.x, e.y)];
      if (e.type === 'combat') {
        if (seen) { Render.clash(e.fx != null ? e.fx : e.x, e.fy != null ? e.fy : e.y, e.x, e.y, { win: e.win, aLoss: e.aLoss, dLoss: e.dLoss, aId: e.aId, aLives: e.win }); setTimeout(function () { Render.boom(e.x, e.y); }, 260); }
        if (mine && e.civ !== me) toast(e.text, e.win ? 'alert' : 'good', e);
        return;
      }
      if (e.type === 'over') return;
      if (wonderEvent(e, q)) return;
      if (csEvent(e)) return;
      if (e.type === 'letter' && e.civ === me) {
        turnNews.push('A letter from ' + esc(E.civ(e.other).leader) + ' of the ' + esc(E.civ(e.other).name) + '. <a href="#" onclick="return false" data-letter="' + ((E.S.letters || []).indexOf(e.letter)) + '">Read it</a>');
        if (prefOn('con.letters')) modalQueue.push(function () { showLetter(e.letter); }); else toast(e.text + ' Read it in the Nations screen.', 'good', e);
        return;
      }
      if (e.type === 'nickname' && e.civ === me) { toast(e.you || e.text, 'good', e); turnNews.push(esc(e.you || e.text)); return; }
      if (e.type === 'era' && e.civ === me) modalQueue.push(function () { eraReport(); });
      if (e.quiet && !(e.type === 'tech' && e.civ === me)) return;
      if (e.type === 'tech' && e.civ === me && e.tech) techCard(e.tech);
      if (e.type === 'built' && e.civ === me) { toast(e.text, '', e); return; }
      if (e.type === 'city' && e.civ !== me) return;
      if (e.type === 'city' && !myCiv().research && E.citiesOf(me).length === 1) modalQueue.push(function () { openResearch(true); });
      if (e.type === 'unrest' && e.civ === me && !myCiv().seenRiot) {
        myCiv().seenRiot = 1; var rc = E.cityById(e.city);
        modalQueue.push(function () { showModal('Civil disorder', '<p style="font-size:17px;margin-top:0">The people of ' + esc(rc ? rc.name : 'a city') + ' are rioting. While a city is in disorder it produces no shields, science or gold, and it stops growing.</p><p style="font-size:15.5px">A city riots when its unhappy citizens outnumber its happy ones. Larger cities and larger empires have more unhappy citizens. To restore order:</p><ul style="font-size:15.5px;line-height:1.6"><li>Build a <b>Temple</b> (Ceremonial Burial), later an <b>Amphitheatre</b> or <b>Cathedral</b>.</li><li>Station up to two military units in the city: each calms one citizen.</li><li>Raise the <b>Luxury</b> rate in the top bar.</li><li>Turn workers into <b>entertainers</b> in the city screen, or tick <b>Keep order automatically</b> there.</li></ul><div class="go"><button class="btn primary" id="rOpen">Open ' + esc(rc ? rc.name : 'city') + '</button><button class="btn" data-close>Close</button></div>');
          if ($('rOpen')) $('rOpen').onclick = function () { closeModal(); if (rc && E.cityById(rc.id)) openCity(rc); }; });
      }
      if (e.type === 'contact' && (e.civ === me || e.other === me)) {
        var nb = E.civ(e.civ === me ? e.other : e.civ);
        modalQueue.push(function () { firstContact(nb); });
        turnNews.push('You made contact with ' + esc(E.nm(nb)) + '.');
        return;
      }
      if (e.type === 'war' && e.other === me) turnNews.push('<b style="color:#ff8a70">The ' + esc(E.civ(e.civ).name) + ' declared war on you.</b>');
      if ((e.type === 'captured' || e.type === 'razed' || e.type === 'sacked') && e.other === me) turnNews.push('<b style="color:#ff8a70">' + esc(e.text) + '</b>');
      if (e.type === 'peace' && (e.civ === me || e.other === me)) turnNews.push(esc(e.text));
      if (e.type === 'hut' && e.civ === me) { toast(e.text, 'good', e); return; }
      if (e.type === 'culturewin') { turnNews.push('<b style="color:' + (e.civ === me ? 'var(--gold)' : '#ffb070') + '">' + esc(e.text) + '</b>'); toast(e.text, e.civ === me ? 'good' : 'alert', e); return; }
      if (e.type === 'nuke') { turnNews.push('<b style="color:#ff8a70">\u2622 ' + esc(e.text) + '</b>'); toast('\u2622 ' + e.text, 'alert', e); Sound.play('disaster'); if (e.x != null) { centerOn(e.x, e.y); if (e.civ !== me) Render.nukeFx(e.x, e.y); } return; }
      if (e.type === 'muster' && e.civ === me) { turnNews.push('<b style="color:#ffb070">' + esc(e.text) + '</b>'); toast(e.text, 'alert', e); return; }
      if (e.type === 'vicwarn' && e.civ === me) { turnNews.push('<b style="color:#ffb070">' + esc(e.text) + '</b> <a href="#" onclick="return false" data-vic="1">See the race to victory</a>'); toast(e.text + ' (Shift W: the race to victory)', 'alert', e); return; }
      if (legacyEvent(e)) return;
      if (e.type === 'gov' && e.civ === me) { toast(e.text + (myCiv().polFree ? ' Choose your policies in the Government screen.' : ''), 'good', e); return; }
      if ((e.type === 'landing' || e.type === 'fleet') && e.other === me) { toast(e.text, 'alert', e); centerOn(e.x, e.y); return; }
      if (e.type === 'historic') {
        if (e.civ === me) { modalQueue.push(function () { showModal(e.name, '<p style="font-size:17px;margin-top:0">' + esc(e.flavour) + '</p><p style="font-size:15px">Your nation has reached its historic moment. A golden age begins: +1 shield and +1 trade on every productive tile for ' + (myCiv().golden || 0) + ' turns.</p><div class="go"><button class="btn primary" data-close>Glory to the ' + esc(myCiv().name) + '</button></div>'); if (window.Sound) Sound.play('fanfare'); }); return; }
        if (myCiv().met[e.civ]) toast(e.text, 'info', e);
        return;
      }
      if (e.type === 'elim' && e.obit != null && E.S.obits && E.S.obits[e.obit] && myCiv().met[e.civ]) { var ob = E.S.obits[e.obit]; modalQueue.push(function () { showObit(ob); }); turnNews.push('<b>' + esc(e.text) + '</b> <a href="#" onclick="return false" data-obit="' + e.obit + '">Read the obituary</a>'); return; }
      if (e.type === 'voyage') { toast(e.civ === me ? e.you : e.text, e.civ === me ? 'good' : '', e); turnNews.push(esc(e.civ === me ? e.you : e.text)); if (e.civ === me && e.first && window.Sound && Sound.anthem) Sound.anthem(myCiv().name, styleOf(myCiv()), false); return; }
      if (e.type === 'memorial' && e.civ === me) { toast(e.text, 'good', e); return; }
      if (e.type === 'census' && e.civ === me) { modalQueue.push(showCensus); return; }
      if (e.type === 'pathask' && e.civ === me) { var pc0 = E.cityById(e.city); modalQueue.push(function () { showPathChooser(pc0); }); return; }
      if (e.type === 'path' && e.civ === me) { toast(e.text, 'good', e); return; }
      if (e.civ === me && window.Sound && Sound.anthem && ((e.type === 'golden' && /begins/.test(e.text || '')) )) setTimeout(function () { Sound.anthem(myCiv().name, styleOf(myCiv()), false); }, 400);
      if (e.type === 'war' && e.other === me) {
        var foe = E.civ(e.civ);
        var cry = e.cry, why0 = E.whyFor(me, 6).filter(function (w) { return w.a === e.civ && w.b === me && w.act === 'war' && w.t === e.turn; })[0];
        modalQueue.push(function () { showModal('War!', '<div class="talkhead"><canvas id="warPortrait" width="288" height="288" style="width:144px;height:144px"></canvas><div><p style="font-size:17px;margin:0">' + esc(foe.leader) + ' of the ' + esc(foe.name) + ' has declared war on you. Guard your cities.</p>' + (cry ? '<p class="greet">\u201c' + esc(cry) + '\u201d</p>' : '') + (why0 ? '<p style="font-size:14px;color:var(--mute);margin:8px 0 0">Why: ' + esc(why0.r.join('; ')) + '.</p>' : '') + '</div></div><div class="go"><button class="btn primary" data-close>To arms</button>' + (e.letter ? '<button class="btn" data-letter="' + (E.S.letters || []).indexOf(e.letter) + '">Read their declaration</button>' : '') + '</div>'); var wp = $('warPortrait'); if (wp) Render.liveLeader(wp, foe.name, foe.color, E.eraOf(foe), 'war', { talk: cry ? 2600 : 1200 }); });
      }
      if (!relevant(e)) return;
      var kind = '';
      if (e.type === 'tech' || e.type === 'wonder' && e.civ === me) kind = 'good';
      if ((e.type === 'captured' || e.type === 'razed') && e.other === me) kind = 'alert';
      if ((e.type === 'captured') && e.civ === me) kind = 'good';
      if (e.type === 'war' || e.type === 'famine' || e.type === 'elim' || e.type === 'unrest') kind = 'alert';
      if (e.type === 'order' || e.type === 'hut' || e.type === 'route' || e.type === 'gov') kind = 'good';
      if (e.type === 'barbs' || e.type === 'sacked') kind = 'alert';
      toast(e.text, kind, e);
    });
  }
  /* vassals, monopolies, migration and artifacts: toasts for what touches you, the turn report for the rest */
  function worldEvent(e) {
    if (e.type === 'aliens') { alienEvent(e); return true; }
    if (e.type === 'twist') { twistEvent(e); return true; }
    if (e.type === 'first') { firstEvent(e); return true; }
    if (e.type === 'capsule') { capsuleEvent(e); return true; }
    if (e.type === 'siege') { toast('\u{1F3F0} ' + e.text, e.civ === me ? 'alert' : 'good', e); turnNews.push(esc(e.text)); return true; }
    if (e.type === 'siegeheld' || e.type === 'salvage') { if (e.civ === me) toast(e.text, 'good', e); turnNews.push('<b>' + esc(e.text) + '</b>'); return true; }
    if (e.type === 'notable') { if (e.civ === me) toast('\u2728 ' + e.text, 'good', e); turnNews.push(esc(e.text)); return true; }
    if (e.type === 'spycaught') { spyCaughtEvent(e); return true; }
    if (e.type === 'epithet') { if (e.civ === me) toast('\u{1F451} ' + e.text, 'good'); turnNews.push(esc(e.text)); return true; }
    if (e.type === 'breach') { toast(e.text, e.civ === me ? 'alert' : '', e); turnNews.push('<b>' + esc(e.text) + '</b>'); return true; }
    if (e.type === 'captured' && e.civ === me && e.city != null) captureChoice(e);
    if (e.type === 'fair' && e.civ === me) { toast(e.text, 'good', e); return true; }
    if (e.type === 'triumph' && e.civ === me) { toast('\u{1F3C6} ' + e.text, 'good', e); turnNews.push('<b>' + esc(e.text) + '</b>'); return true; }
    if (e.type === 'spy') {
      if (e.civ === me) { toast(e.text, e.ok ? 'good' : 'alert', e); turnNews.push(esc(e.text)); }
      else if (e.other === me) { var m0 = e.victim ? e.text : e.caught ? 'Our counter-agents caught a spy of the ' + E.civ(e.civ).name + ' in ' + (E.cityById(e.city) || {}).name + '.' : null; if (m0) { toast(m0, e.caught ? 'good' : 'alert', e); turnNews.push('<b>' + esc(m0) + '</b>'); } }
      return true;
    }
    if (e.type === 'cwarn') { if (e.civ === me) { toast('\u26a0 ' + e.text, 'alert', e); turnNews.push('<b style="color:#f0b050">\u26a0 ' + esc(e.text) + '</b>'); if (window.Sound) Sound.play('alert'); } return true; }
    if (e.type === 'disaster' && e.k) { if (e.civ === me) { toast(e.text, 'alert', e); turnNews.push('<b style="color:#ff8a70">' + esc(e.text) + '</b>'); } else if (myCiv().met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (e.type === 'civilwar') {
      if (e.civ === me) modalQueue.push(function () { showModal('Civil war!', '<p style="font-size:17px;margin-top:0">' + esc(e.text) + '</p><p style="color:var(--mute)">They are at war with you. Retake the cities, or make peace from the Nations screen.</p><div class="go"><button class="btn primary" data-close>To arms</button></div>'); });
      else if (myCiv().met[e.civ]) { toast(e.text, 'alert', e); turnNews.push('<b>' + esc(e.text) + '</b>'); }
      return true;
    }
    if (e.type === 'succession') { if (e.civ !== me && myCiv().met[e.civ]) { toast(e.text, '', e); turnNews.push(esc(e.text)); } return true; }
    if (e.type === 'corp' || e.type === 'corpbranch') {
      if (e.civ === me || e.other === me) { if (e.type === 'corp' || e.other === me && e.civ !== me) toast(e.text, 'good', e); turnNews.push(esc(e.text)); }
      else if (e.type === 'corp' && myCiv().met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (e.type === 'deal') { if (e.civ === me || e.other === me) { toast(e.text, 'alert', e); turnNews.push(esc(e.text)); } return true; }
    if (e.type === 'news') { modalQueue.push(function () { openNews(E.S.news.length - 1, true); }); return true; }
    return false;
  }
  function legacyEvent(e) {
    if (worldEvent(e)) return true;
    if (e.type === 'vassal') {
      var mineV = e.civ === me || e.other === me;
      if (mineV) { toast(e.text, e.civ === me && !e.free ? 'alert' : 'good', e); if (e.other === me && !e.free) modalQueue.push(function () { vassalModal(E.civ(e.civ)); }); }
      if (mineV || myCiv().met[e.civ] || myCiv().met[e.other]) turnNews.push((mineV ? '<b style="color:var(--gold)">' : '') + esc(e.text) + (mineV ? '</b>' : ''));
      return true;
    }
    if (e.type === 'monopoly') {
      if (e.civ === me) { toast(e.you || e.text, e.lost ? 'alert' : 'good', e); turnNews.push('<b>' + esc(e.you || e.text) + '</b>'); }
      else if (myCiv().met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (e.type === 'migration') {
      if (e.civ === me && e.other === me) turnNews.push(esc(e.text));
      else if (e.civ === me) { toast(e.text + ' Make your cities happier to keep your people.', 'alert', e); turnNews.push('<b style="color:#f0b050">' + esc(e.text) + '</b>'); }
      else if (e.other === me) { toast('Newcomers arrived: ' + e.text, 'good', e); turnNews.push(esc('Newcomers arrived: ' + e.text)); }
      return true;
    }
    if (e.type === 'artifact') {
      if (e.civ === me) { toast(e.you || e.text, 'good', e); if (window.Sound) Sound.play('tech'); }
      else if (myCiv().met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    return false;
  }
  function vassalModal(o) {
    showModal('A nation surrenders', '<div class="talkhead"><canvas id="vPortrait" width="288" height="288"></canvas><div><p style="font-size:17px;margin:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' lays down arms and swears to serve you.</p>' +
      '<p style="font-size:14.5px;color:var(--mute);margin:8px 0 0">As your vassal they pay you ' + E.tributeOf(o.id) + ' gold a turn (more as they grow), fight at your side in every war, and start no wars of their own. If their army grows close to yours they may break free. You can release them from the Nations screen.</p></div></div>' +
      '<div class="go"><button class="btn primary" data-close>Very well</button></div>');
    var pc = $('vPortrait'); if (pc) Render.liveLeader(pc, o.name, o.color, E.eraOf(o), 'sad', { talk: 1600 });
  }
  /* ---------- espionage ---------- */
  function openEspionage() {
    function render() {
      var ag = E.agentsOf(me), M = R.SPY.MISSIONS, RANK = ['Recruit', 'Agent', 'Special Agent', 'Master Spy'];
      var h = '<p style="margin:0 0 8px;color:var(--mute);font-size:14px">Agents are Diplomats or Spies stationed in a city: move one next to a foreign city and choose <b>Station as an agent</b>, or station one in your own city as a counter-agent to catch enemy spies within ' + R.SPY.counterRange + ' tiles. Missions in a nation at peace with you risk a diplomatic incident if the agent is caught.</p>';
      if (!ag.length) h += '<p>You have no agents yet.</p>';
      ag.forEach(function (a) {
        var c = E.cityById(a.city); if (!c) return;
        var mine = c.civ === me, rep = E.agentReport(me, a), cur = M[a.m];
        h += '<div class="agent"><div class="row"><b>' + esc(a.name) + '</b> <span style="color:var(--mute)">' + RANK[a.rank] + '</span><span>' + (mine ? 'Counter-agent in ' + esc(c.name) : 'In ' + esc(c.name) + ' (' + esc(E.civ(c.civ).name) + ')') + '</span><button class="btn" data-recall="' + a.id + '" style="min-height:30px">Recall</button></div>';
        if (!mine) {
          h += '<div style="font-size:13px;color:var(--mute);margin:2px 0 6px">Size ' + rep.size + ' · building ' + esc(rep.build) + ' (' + rep.shields + ' shields, +' + rep.prod + '/turn) · ' + rep.units + ' units inside · their research: ' + esc(rep.research) + ' · their gold: ' + rep.gold + '</div>';
          h += '<div class="seg missions">' + Object.keys(M).filter(function (k) { return !E.missionBar(k, c) || a.m === k; }).map(function (k) { return '<button data-mis="' + a.id + ':' + k + '"' + (a.m === k ? ' class="on"' : '') + ' title="' + esc(M[k].desc) + '">' + esc(M[k].name) + '</button>'; }).join('') + '</div>';
          if (a.m === 'assassin') { var gpn = E.greatNear(c); h += '<div style="font-size:13px;color:var(--mute)">' + (gpn ? 'Target in sight: ' + esc((gpn.nick ? gpn.nick + ', ' : '') + 'a ' + U[gpn.type].name) + '.' : 'No great person of theirs is near the city right now.') + '</div>'; }
          h += '<div style="font-size:13px;margin-top:4px">' + esc(cur.desc) + (cur.turns ? ' · progress ' + a.p + '/' + cur.turns + ' turns · success chance ' + Math.round(E.missionChance(me, a, c) * 100) + '%' : '') + '</div>';
        } else h += '<div style="font-size:13px;color:var(--mute)">Catches enemy agents in your cities within ' + R.SPY.counterRange + ' tiles of ' + esc(c.name) + '.</div>';
        h += '</div>';
      });
      h += '<div class="go"><button class="btn primary" data-close>Close</button></div>';
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-mis]').forEach(function (b) { b.onclick = function () { var q = b.dataset.mis.split(':'); E.setMission(me, +q[0], q[1]); render(); }; });
      $('mbody').querySelectorAll('[data-recall]').forEach(function (b) { b.onclick = function () { var u = E.recallAgent(me, +b.dataset.recall); toast(u ? 'Your agent is back home.' : 'Your agent could not get home.', ''); render(); dirty = true; }; });
    }
    showModal('Espionage', ''); render();
  }
  /* a new leader for the player: pick the heir's strength */
  function heirModal(p) {
    var H = R.SUCCESSION.HEIRS, c = myCiv();
    showModal('The ' + c.name + ' mourn', '<div class="talkhead"><canvas id="hPortrait" width="288" height="288"></canvas><div><p style="font-size:17px;margin:0">' + esc(p.old) + ' has died after a long reign. <b>' + esc(c.leader) + '</b> takes the throne.</p><p style="color:var(--mute);margin:6px 0 0">The new ruler was raised for a purpose. Choose their strength: it helps for ' + R.SUCCESSION.heirTurns + ' turns.</p></div></div>' +
      '<div class="opts">' + Object.keys(H).map(function (k) { return '<button class="opt" data-heir="' + k + '"><span>' + esc(H[k].name) + '<small>' + esc(H[k].desc) + '</small></span></button>'; }).join('') + '</div>');
    var pc = $('hPortrait'); if (pc) Render.liveLeader(pc, c.name, c.color, E.eraOf(c), 'neutral', { talk: 1500 });
    $('mbody').querySelectorAll('[data-heir]').forEach(function (b) { b.onclick = function () { E.chooseHeir(me, b.dataset.heir); closeModal(); toast(c.leader + ', ' + H[b.dataset.heir].name + ', rules the ' + c.name + '.', 'good'); }; });
  }
  /* ---------- the world news: a newspaper in the style of its era ---------- */
  var PAPER = [
    { name: 'The Proclamation', motto: 'Carved and cried in every marketplace', cls: 'p0' },
    { name: 'The Herald of the Known World', motto: 'Copied by hand for the courts of kings', cls: 'p1' },
    { name: 'The Town Crier', motto: 'News from every realm under heaven', cls: 'p2' },
    { name: 'The Gazette of Nations', motto: 'Printed by royal licence', cls: 'p3' },
    { name: 'The Daily Courier', motto: 'All the news of the world, by telegraph', cls: 'p4' },
    { name: 'World News Network', motto: 'Live from every capital', cls: 'p5' }
  ];
  function headline(it) {
    var t = it.text || '';
    var H = { wonder: 'WONDER COMPLETED', war: 'WAR!', elim: 'A NATION FALLS', captured: 'CITY TAKEN', religion: 'NEW FAITH', vassal: 'SURRENDER', civilwar: 'CIVIL WAR', succession: 'A NEW RULER', peace: 'PEACE', alliance: 'ALLIANCE', congress: 'CONGRESS', unvote: 'WORLD LEADER', space: 'TO THE STARS', disaster: 'DISASTER', corp: 'BUSINESS', monopoly: 'TRADE', age: 'A NEW AGE', nwfound: 'DISCOVERY', flip: 'REVOLT', liberated: 'LIBERATION', golden: 'CELEBRATIONS' }[it.type] || 'NEWS';
    return { kick: H, text: t };
  }
  function openNews(i, fresh) {
    var S = E.S, list = S.news || [];
    if (!list.length) { showModal('World news', '<p>No edition has been printed yet. The first appears once the world has a little history.</p>'); return; }
    i = i == null ? list.length - 1 : Math.max(0, Math.min(list.length - 1, i));
    var ed = list[i], P = PAPER[Math.min(5, ed.era)], c = myCiv();
    var known = ed.items.filter(function (it) { return it.civ == null || it.civ < 0 || it.civ === me || c.met[it.civ] || it.type === 'wonder' || it.type === 'unvote' || it.type === 'space'; });
    var lead = known[0], rest = known.slice(1, 9);
    var nations = S.civs.filter(function (k) { return E.isNation(k) && k.alive && (k.id === me || c.met[k.id]); });
    var big = nations.slice().sort(function (a, b) { return E.citiesOf(b.id).length - E.citiesOf(a.id).length; })[0];
    var sci = nations.slice().sort(function (a, b) { return Object.keys(b.techs).length - Object.keys(a.techs).length; })[0];
    var rich = nations.slice().sort(function (a, b) { return b.gold - a.gold; })[0];
    var h = '<div class="paper ' + P.cls + '"><div class="mast"><small>' + esc(P.motto) + '</small><h1>' + esc(P.name) + '</h1><div class="dateline"><span>' + esc(E.yearOf(ed.t)) + '</span><span>' + esc(R.ERAS[Math.min(5, ed.era)]) + ' era</span><span>Edition ' + (i + 1) + '</span></div></div>';
    if (lead) { var hl = headline(lead); h += '<div class="lead"><small>' + hl.kick + '</small><h2>' + esc(hl.text) + '</h2></div>'; }
    else h += '<div class="lead"><h2>A quiet age: the known world holds its breath.</h2></div>';
    h += '<div class="cols"><div>' + (rest.length ? rest.map(function (it) { var q = headline(it); return '<div class="item"><small>' + q.kick + ' · ' + esc(E.yearOf(it.t)) + '</small>' + esc(q.text) + '</div>'; }).join('') : '<div class="item">Little else of note reached our correspondents.</div>') + '</div>' +
      '<div class="side"><div class="box"><small>THE GREAT POWERS</small>' + (big ? '<div>Largest realm: <b>' + esc(big.name) + '</b> (' + E.citiesOf(big.id).length + ' cities)</div>' : '') + (sci ? '<div>Most learned: <b>' + esc(sci.name) + '</b></div>' : '') + (rich ? '<div>Richest treasury: <b>' + esc(rich.name) + '</b></div>' : '') + '</div>' +
      '<div class="box"><small>FROM OUR OWN LAND</small><div>The ' + esc(c.name) + ' under ' + esc(c.leader) + ' hold ' + E.citiesOf(me).length + ' cities and know ' + Object.keys(c.techs).length + ' technologies.</div></div></div></div></div>';
    h += '<div class="go">' + (i > 0 ? '<button class="btn" id="npPrev">← Earlier edition</button>' : '') + (i < list.length - 1 ? '<button class="btn" id="npNext">Later edition →</button>' : '') + '<button class="btn primary" data-close>' + (fresh ? 'Back to the world' : 'Close') + '</button></div>';
    showModal('World news', h);
    if ($('npPrev')) $('npPrev').onclick = function () { openNews(i - 1); };
    if ($('npNext')) $('npNext').onclick = function () { openNews(i + 1); };
  }
  /* ---------- wonders: the big announcement, the camera visit, lost races and early warnings ---------- */
  var WFX_KEY = 'con.wfx';
  function seasonsOn() { try { return localStorage.getItem('con.seasons') !== 'off'; } catch (e) { return true; } }
  Render.setSeasons(seasonsOn());
  function wfxMode() { try { return localStorage.getItem(WFX_KEY) || 'all'; } catch (e) { return 'all'; } }   // all | mine | off
  function wonderEvent(e, q) {
    var cvm = myCiv();
    if (e.type === 'wonderrace') {
      if (e.civ !== me) return true;
      toast(e.text, 'alert', e); turnNews.push('<b style="color:#f0c36a">' + esc(e.text) + '</b>');
      if (window.Sound) Sound.play('alert');
      return true;
    }
    if (e.type === 'wonderlost') {
      if (e.civ !== me) return true;
      var hasCard = q.some(function (z) { return z.type === 'wonder' && z.w === e.w; }) && wfxMode() !== 'off';
      if (!hasCard) { toast(e.text + (e.shields ? ' Its ' + e.shields + ' shields carry over to its next build.' : ''), 'alert', e); turnNews.push(esc(e.text)); }
      return true;
    }
    if (e.type !== 'wonder') return false;
    var mine = e.civ === me, met = mine || !!cvm.met[e.civ];
    var lost = q.filter(function (z) { return z.type === 'wonderlost' && z.civ === me && z.w === e.w; })[0] || null;
    turnNews.push(mine ? '<b style="color:#f0d68a">You completed the ' + esc(R.BUILDINGS[e.w].name) + '!</b>' : esc(wonderHeadline(e.w, e.civ, met)));
    var mode = wfxMode();
    if (mode === 'off' || (mode === 'mine' && !mine && !lost)) { toast(mine ? 'You completed the ' + R.BUILDINGS[e.w].name + '!' : wonderHeadline(e.w, e.civ, met), mine ? 'good' : lost ? 'alert' : '', e); if (window.Sound && mine) Sound.play('wonder'); return true; }
    modalQueue.unshift(function () { wonderMoment(e, lost); });
    return true;
  }
  function wonderHeadline(w, cid, met) { return (met ? 'The ' + E.civ(cid).name : 'An unknown civilization') + ' ha' + (met ? 've' : 's') + ' completed the ' + R.BUILDINGS[w].name + '.'; }
  /* who built wonder w, where and when (from the record kept since this version, else from the chronicle) */
  function wonderInfo(w) {
    var S = E.S, rec = (S.wonderT || {})[w], ct = S.wonders[w] != null ? E.cityById(S.wonders[w]) : null, info = { built: S.wonders[w] != null, city: ct };
    if (rec) { info.t = rec.t; info.civ = rec.civ; info.cityName = rec.city; }
    else {
      var nm = R.BUILDINGS[w].name, ch = (S.chron || []).filter(function (z) { return z.type === 'wonder' && z.text.indexOf(' the ' + nm + ' in ') >= 0; })[0];
      if (ch) { info.t = ch.t; info.civ = ch.civ; info.cityName = (ch.text.split(' in ')[1] || '').replace(/\.$/, ''); }
      else if (ct) { info.civ = ct.civ; info.cityName = ct.name; }
    }
    return info;
  }
  function wonderCardHtml(w, info, lost, replay) {
    var B0 = R.BUILDINGS[w], lore = WonderArt.LORE[w] || {}, cvm = myCiv(), mine = info.civ === me, met = mine || (info.civ != null && cvm.met[info.civ]);
    var by = mine ? 'You completed it in ' + esc(info.cityName || 'your city') : met ? 'Completed by the ' + esc(E.civ(info.civ).name) + ' in ' + esc(info.cityName || 'a distant city') : 'Completed by an unknown civilization in a land you have not found';
    var kick = lost ? 'The race is lost' : mine ? 'A wonder of the world is yours' : 'A wonder of the world';
    var h = '<div class="wcard' + (mine ? ' mine' : lost ? ' lost' : '') + '"><div class="wkick">' + kick + '</div>' +
      '<canvas id="wPic" width="960" height="540"></canvas>' +
      '<h2>' + (mine || replay ? 'The ' : met ? 'The ' + esc(E.civ(info.civ).name) + ' have completed the ' : 'An unknown civilization has completed the ') + esc(B0.name) + '</h2>' +
      '<div class="wby">' + by + (info.t ? ', ' + esc(E.yearOf(info.t)) : '') + '.</div>';
    if (lore.q) h += '<blockquote class="wq">“' + esc(lore.q) + '”<cite>— ' + esc(lore.by) + '</cite><span class="wtag">' + (lore.real ? 'Historical quotation' : 'From the chronicle of this game') + '</span></blockquote>';
    h += '<p class="weff"><b>' + (mine ? 'Its gift to you' : 'What it gives its owner') + ':</b> ' + esc(B0.desc) + '</p>';
    if (lost) {
      var lc = E.cityById(lost.city);
      h += '<p class="wlost">' + esc(lc ? lc.name : 'Your city') + ' had <b>' + lost.shields + ' shields</b> toward it. They carry over to whatever it builds next' + (lost.shields > 0 ? ', or you can melt them down for gold now.' : '.') + '</p>';
    }
    h += '<div class="go">' + (lost && lost.shields > 0 ? '<button class="btn" id="wGold">Take ' + lost.shields + ' gold</button>' : '') + '<button class="btn primary" id="wOk">Continue</button></div></div>';
    return h;
  }
  /* the full announcement: if the player can see the city, the camera flies there first and the city lights up */
  function wonderMoment(e, lost) {
    var cvm = myCiv(), mine = e.civ === me, met = mine || !!cvm.met[e.civ];
    var seen = met && cvm.explored && cvm.explored[idx(e.x, e.y)];
    modalOpen = true;
    if (seen) { centerOn(e.x, e.y); Render.glory(e.x, e.y); setTimeout(show, 1600); } else show();
    function show() {
      var info = wonderInfo(e.w); if (info.civ == null) info.civ = e.civ;
      var ov = document.createElement('div'); ov.id = 'wfx'; ov.innerHTML = wonderCardHtml(e.w, info, lost);
      document.body.appendChild(ov);
      WonderArt.draw($('wPic'), e.w, mine ? 'gold' : lost ? 'dark' : '');
      if (window.Sound) Sound.play(mine ? 'fanfare' : lost ? 'wonderlost' : 'wonder');
      requestAnimationFrame(function () { ov.classList.add('on'); });
      function done() { window.removeEventListener('keydown', key, true); ov.remove(); modalOpen = false; renderTop(); renderPanel(); dirty = miniDirty = true; setTimeout(runModalQueue, 50); }
      function key(ev) { if (ev.key === 'Enter' || ev.key === 'Escape' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); done(); } }
      window.addEventListener('keydown', key, true);
      $('wOk').onclick = done;
      if ($('wGold')) $('wGold').onclick = function () { var g = E.lostWonderGold(lost.city); if (g && window.Sound) Sound.play('coin'); this.disabled = true; this.textContent = g ? '+' + g + ' gold' : 'Too late'; renderTop(); };
      $('wOk').focus();
    }
  }
  /* city-state and camp news: what you did gets a toast, what rivals did goes into the turn report */
  /* ---------- religion ---------- */
  function relBadge(r, px) { return '<canvas class="relg" data-rg="' + r.id + '" width="' + px * 2 + '" height="' + px * 2 + '" style="width:' + px + 'px;height:' + px + 'px;vertical-align:middle;margin-right:6px"></canvas>'; }
  function paintBadges() { document.querySelectorAll('canvas.relg').forEach(function (cv0) { var r = E.S.rels[+cv0.dataset.rg]; if (r) cv0.getContext('2d').drawImage(Render.relGlyph(r.glyph, r.color, 64), 0, 0, cv0.width, cv0.height); }); }
  function beliefLine(r) {
    var RL = R.RELIGION;
    return '<b>' + esc(RL.FOUNDER[r.fb].name) + '</b> <span style="color:var(--mute)">(founder: ' + esc(RL.FOUNDER[r.fb].desc) + ')</span>' +
      r.fl.map(function (b) { return '<br><b>' + esc(RL.FOLLOWER[b].name) + '</b> <span style="color:var(--mute)">(' + esc(RL.FOLLOWER[b].desc) + ')</span>'; }).join('');
  }
  function openReligion(msg) {
    var c = myCiv(), RL = R.RELIGION, S = E.S, fy = 0; E.citiesOf(me).forEach(function (k) { fy += E.faithYield(k); });
    var h = '<div class="row" style="font-size:16px"><span>Faith <b style="color:#f0d68a">' + Math.floor(c.faith || 0) + '</b> <span style="color:var(--mute)">(+' + fy + ' a turn from temples, cathedrals, religious wonders, holy cities and natural wonders in your borders)</span></span></div>';
    if (msg) h += '<p style="font-size:15px;margin:8px 0 0;padding:6px 10px;border-radius:9px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
    // pantheon
    h += '<div class="lbl">Pantheon</div>';
    if (c.pantheon) h += '<p style="margin:0;font-size:15px"><b>' + esc(RL.PANTHEONS[c.pantheon].name) + '</b>: ' + esc(RL.PANTHEONS[c.pantheon].desc) + '</p>';
    else {
      var can = (c.faith || 0) >= RL.pantheon;
      h += '<p style="margin:0 0 6px;font-size:14.5px">' + (can ? 'Choose the gods your people worship (' + RL.pantheon + ' faith). Each belongs to one nation only.' : 'At ' + RL.pantheon + ' faith your people can adopt one of these. Each belongs to one nation only.') + '</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">';
      Object.keys(RL.PANTHEONS).forEach(function (k) {
        var P = RL.PANTHEONS[k], own = S.panTaken[k], ok = can && own == null;
        h += '<div class="opt"' + (ok ? ' data-pan="' + k + '" style="cursor:pointer"' : ' style="opacity:.5"') + '><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (own != null ? '<small>Taken by ' + (c.met[own] ? 'the ' + esc(E.civ(own).name) : 'another nation') + '</small>' : '') + '</span></div>';
      });
      h += '</div>';
    }
    // religions
    var max = E.relMax(), mine = c.rel != null ? S.rels[c.rel] : null;
    h += '<div class="lbl">Religions \u00b7 ' + S.rels.length + ' of ' + max + ' founded</div>';
    if (mine && mine.founder === me) h += '<p style="margin:0 0 8px;font-size:15px">' + relBadge(mine, 26) + 'You founded <b>' + esc(mine.name) + '</b>, followed by ' + mine.n + ' cit' + (mine.n === 1 ? 'y' : 'ies') + ' (' + mine.nf + ' abroad).<br>' + beliefLine(mine) + '</p><p style="margin:0 0 8px;font-size:14px;color:var(--mute)">Next Great Prophet at ' + E.prophetCost(c) + ' faith' + (mine.fl.length < 2 ? ': it can enhance ' + esc(mine.name) + ' with a second follower belief.' : ': it can preach powerfully or start a celebration.') + '</p>';
    else if (S.rels.length < max) h += '<p style="margin:0 0 8px;font-size:15px">A Great Prophet will appear when you reach <b>' + E.prophetCost(c) + ' faith</b>. Bring them into one of your cities to found a religion. Only ' + max + ' religions can be founded in this world.</p>';
    else h += '<p style="margin:0 0 8px;font-size:15px">Every religion this world will have has been founded. Your faith can still buy missionaries for whatever religion your cities follow, temples and cathedrals, and festivals.</p>';
    if (S.rels.length) {
      h += '<table><thead><tr><th>Religion</th><th>Founder</th><th>Holy city</th><th>Cities</th><th>Beliefs</th></tr></thead><tbody>';
      S.rels.forEach(function (r) {
        var holy = E.cityById(r.holy);
        h += '<tr><td style="white-space:nowrap">' + relBadge(r, 22) + '<b>' + esc(r.name) + '</b></td><td>' + (r.founder === me ? 'You' : c.met[r.founder] ? esc(E.civ(r.founder).name) : 'Unknown') + '</td><td>' + (holy ? esc(holy.name) : '<span style="color:var(--mute)">lost</span>') + '</td><td class="num">' + r.n + '</td><td style="font-size:13px">' + esc(RL.FOUNDER[r.fb].name) + ', ' + r.fl.map(function (b) { return esc(RL.FOLLOWER[b].name); }).join(', ') + '</td></tr>';
      });
      h += '</tbody></table>';
    }
    // your cities
    var cs = E.citiesOf(me), counts = {};
    cs.forEach(function (k) { var key = k.rel == null ? 'none' : k.rel; counts[key] = (counts[key] || 0) + 1; });
    h += '<div class="lbl">Your cities</div><p style="margin:0;font-size:14.5px">' + Object.keys(counts).map(function (k) { return (k === 'none' ? 'no religion' : esc(S.rels[k].name)) + ': ' + counts[k]; }).join(' \u00b7 ') + '. Follower beliefs help every city that follows a religion, whoever founded it.</p>';
    var sources = cs.filter(function (k) { return k.rel != null; }).sort(function (a, b) { return b.size - a.size; }).slice(0, 6), mc = E.missionaryCost(c);
    if (sources.length) h += '<div class="go" style="margin-top:6px">' + sources.map(function (k) { return '<button class="btn" data-miss="' + k.id + '"' + ((c.faith || 0) < mc ? ' disabled' : '') + '>Missionary from ' + esc(k.name) + ' <small style="color:var(--mute)">' + esc(S.rels[k.rel].name) + ', ' + mc + '</small></button>'; }).join('') + '</div>';
    var fw = E.canFestival(me);
    h += '<div class="lbl">Religious festival</div><p style="margin:0;font-size:14.5px">Spend ' + E.festivalCost(c) + ' faith on a great festival: a ' + RL.festivalTurns + '-turn celebration (+1 shield and +1 trade on productive tiles, +50% culture), once every ' + RL.festivalEvery + ' turns.</p><div class="go" style="margin-top:6px"><button class="btn" id="relFest"' + (fw ? ' disabled title="' + esc(fw) + '"' : '') + '>Hold a festival</button>' + (fw ? '<span style="color:var(--mute);font-size:13.5px;align-self:center">' + esc(fw) + '</span>' : '') + '</div>';
    showModal('Religion', h); paintBadges();
    $('mbody').querySelectorAll('[data-pan]').forEach(function (b) { b.onclick = function () { var r = E.choosePantheon(me, b.dataset.pan); flushEvents(); renderTop(); openReligion(r.err ? esc(r.err) : null); }; });
    $('mbody').querySelectorAll('[data-miss]').forEach(function (b) { b.onclick = function () { var r = E.buyMissionary(E.cityById(+b.dataset.miss)); renderTop(); dirty = true; openReligion(r.err ? esc(r.err) : 'A missionary sets out from ' + esc(E.cityById(+b.dataset.miss).name) + '.'); }; });
    $('relFest').onclick = function () { var r = E.holyFestival(me); flushEvents(); renderTop(); openReligion(r.err ? esc(r.err) : 'The festival begins: a celebration!'); };
  }
  function foundModal(u) {
    var RL = R.RELIGION, names = E.freeNames(), pick = { name: names[0] ? names[0].name : '', fb: null, fl: null, custom: '' };
    function render(msg) {
      var h = '<p style="font-size:16px;margin-top:0">Your Great Prophet will found a religion in <b>' + esc(E.cityAt(u.x, u.y).name) + '</b>, which becomes its holy city.</p>';
      if (msg) h += '<p style="color:#ff8a70">' + esc(msg) + '</p>';
      h += '<div class="lbl">Name</div><div class="go" style="margin-top:0">' + names.map(function (n) { return '<button class="btn' + (pick.name === n.name && !pick.custom ? ' primary' : '') + '" data-rn="' + esc(n.name) + '">' + esc(n.name) + '</button>'; }).join('') + '</div>' +
        '<div style="margin-top:6px;font-size:14px">or your own name: <input id="relCustom" maxlength="28" value="' + esc(pick.custom) + '" style="background:#171c1a;border:1px solid var(--line);color:inherit;border-radius:8px;padding:6px 8px;font:inherit"></div>';
      ['fb', 'fl'].forEach(function (kind) {
        var all = RL[kind === 'fb' ? 'FOUNDER' : 'FOLLOWER'], free = E.freeBeliefs(kind);
        h += '<div class="lbl">' + (kind === 'fb' ? 'Founder belief (helps you, by how far it spreads)' : 'Follower belief (helps every city that follows it)') + '</div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">';
        Object.keys(all).forEach(function (k) { var ok = free.indexOf(k) >= 0; h += '<div class="opt' + (pick[kind] === k ? ' on' : '') + '"' + (ok ? ' data-' + kind + '="' + k + '" style="cursor:pointer"' : ' style="opacity:.45"') + '><span><b>' + esc(all[k].name) + '</b><small>' + esc(all[k].desc) + (ok ? '' : ' (taken)') + '</small></span></div>'; });
        h += '</div>';
      });
      h += '<div class="go"><button class="btn primary" id="relFound"' + (pick.fb && pick.fl ? '' : ' disabled') + '>Found the religion</button><button class="btn" data-close>Not yet</button></div>';
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-rn]').forEach(function (b) { b.onclick = function () { pick.name = b.dataset.rn; pick.custom = ''; render(); }; });
      $('relCustom').oninput = function () { pick.custom = this.value; };
      $('relCustom').onchange = function () { render(); };
      ['fb', 'fl'].forEach(function (kind) { $('mbody').querySelectorAll('[data-' + kind + ']').forEach(function (b) { b.onclick = function () { pick[kind] = b.dataset[kind]; render(); }; }); });
      $('relFound').onclick = function () {
        var r = E.foundReligion(u, { name: pick.name, custom: pick.custom, look: names.length ? RL.NAMES.indexOf(names[0]) : 0, fb: pick.fb, fl: pick.fl });
        if (r.err) { render(r.err); return; }
        closeModal(); sel = null; flushEvents(); renderTop(); afterAction();
      };
    }
    showModal('Found a religion', ''); render();
  }
  function enhanceModal(u) {
    var RL = R.RELIGION, free = E.freeBeliefs('fl'), r = E.S.rels[myCiv().rel];
    showModal('Enhance ' + r.name, '<p style="font-size:16px;margin-top:0">Choose a second follower belief for ' + esc(r.name) + '.</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">' +
      free.map(function (k) { return '<div class="opt" data-enh="' + k + '" style="cursor:pointer"><span><b>' + esc(RL.FOLLOWER[k].name) + '</b><small>' + esc(RL.FOLLOWER[k].desc) + '</small></span></div>'; }).join('') + '</div>');
    $('mbody').querySelectorAll('[data-enh]').forEach(function (b) { b.onclick = function () { var er = E.enhanceReligion(u, b.dataset.enh); closeModal(); if (er.err) toast(er.err, 'alert'); else toast(r.name + ' now teaches ' + RL.FOLLOWER[b.dataset.enh].name + '.', 'good'); sel = null; afterAction(); }; });
  }
  /* a random event that needs the player's decision */
  function eventModal() {
    var pe = myCiv().pendingEv; if (!pe) return runModalQueue();
    var c = E.cityById(pe.city);
    showModal('News from ' + (c ? c.name : 'your lands'), '<p style="font-size:17px">' + esc(pe.text) + '</p><div class="go">' +
      pe.opts.map(function (o, i) { return '<button class="btn' + (i ? '' : ' primary') + '" data-evo="' + i + '">' + esc(o) + '</button>'; }).join('') + (c ? '<button class="btn" id="evShow">Show ' + esc(c.name) + '</button>' : '') + '</div>');
    $('mbody').querySelectorAll('[data-evo]').forEach(function (b) { b.onclick = function () { E.resolveEvent(me, +b.dataset.evo); closeModal(); afterAction(); }; });
    if ($('evShow')) $('evShow').onclick = function () { centerOn(c.x, c.y); };
  }
  function nwModal(k, text, at) {
    var N = R.NATURAL[k];
    showModal(N.name, '<div class="talkhead"><canvas id="nwPic" width="128" height="112" style="width:128px;height:112px;box-shadow:none"></canvas><div><p style="font-size:17px;margin:0">' + esc(text) + '</p>' +
      '<p style="font-size:15px;color:var(--mute);margin:8px 0 0">' + esc(N.desc) + '</p>' +
      '<p style="font-size:14.5px;margin:8px 0 0">' + nwYieldText(N) + '</p></div></div>' +
      '<div class="go"><button class="btn primary" id="nwGo">Show me</button><button class="btn" data-close>Close</button></div>');
    $('nwPic').getContext('2d').drawImage(Render.nwSprite(k), 0, 0, 128, 112);
    $('nwGo').onclick = function () { closeModal(); centerOn(at.x, at.y); };
  }
  function nwYieldText(N) {
    var y = []; if (N.f) y.push('+' + N.f + ' food'); if (N.p) y.push('+' + N.p + ' shields'); if (N.t) y.push('+' + N.t + ' trade');
    return 'Worked by a city: ' + y.join(', ') + '. Inside your borders: +' + N.cult + ' culture a turn' + (N.power ? '. ' + N.power : '.') + ' Nothing can be built on it.';
  }
  function csEvent(e) {
    var met = myCiv().met, t = e.type;
    if (t === 'war' && e.join != null) {       // a city-state joined its ally's war
      if (e.join === me) { toast(e.civ != null ? E.civ(e.civ).name + ' joins your war against the ' + E.civ(e.other).name + '.' : e.text, 'good', e); turnNews.push(esc(e.text)); }
      else if (e.other === me) { toast(e.text.replace('against the ' + E.civ(me).name, 'against you'), 'alert', e); turnNews.push('<b style="color:#ff8a70">' + esc(e.text) + '</b>'); }
      else if (met[e.civ] && met[e.join]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'religion') {
      if (e.civ === me) { toast(e.you, 'good', e); turnNews.push(esc(e.you)); }
      else if (met[e.civ]) { toast(e.text, '', e); turnNews.push(esc(e.text)); }
      return true;
    }
    if (t === 'pantheon') { if (e.civ === me) modalQueue.push(function () { showModal('A pantheon', '<p style="font-size:17px">Your people have gathered ' + R.RELIGION.pantheon + ' faith and are ready to worship gods of their own. Each pantheon can belong to only one nation, so choose before your rivals do.</p><div class="go"><button class="btn primary" id="panGo">Choose a pantheon</button><button class="btn" data-close>Later</button></div>'); $('panGo').onclick = function () { closeModal(); openReligion(); }; }); return true; }
    if (t === 'pantheonfound') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'convert') {
      if (e.civ === me) { turnNews.push(esc(e.text)); if (E.S.rels[e.rel].founder !== me || myCiv().rel == null) toast(e.text, '', e); }
      else if (e.other === me) turnNews.push('Your faith, ' + esc(E.S.rels[e.rel].name) + ', has spread to ' + esc((E.cityById(e.city) || {}).name || 'a foreign city') + '.');
      return true;
    }
    if (t === 'eventchoice') { if (e.civ === me) modalQueue.push(eventModal); return true; }
    if (t === 'age') {
      if (e.civ === me) { turnNews.push('<b>' + esc(e.you) + '</b>'); modalQueue.push(function () { openAges(esc(e.you) + ' Choose your dedication' + (E.dedSlots(myCiv()) > 1 ? 's' : '') + (e.kind === 'dark' ? ' and a Dark Age policy' : '') + ' below.'); }); }
      else if (met[e.civ] && e.kind !== 'normal') turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'agestart') { turnNews.push(esc(e.text)); return true; }
    if (t === 'emergency') { if (e.civ === me || met[e.civ] || e.other === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, e.civ === me ? 'alert' : '', e); } return true; }
    if (t === 'competition') { turnNews.push(esc(e.text)); if (!e.done || e.civ === me) toast(e.text, e.civ === me ? 'good' : ''); return true; }
    if (t === 'plunder') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert', e); } return true; }
    if (t === 'climate') { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert'); return true; }
    if (t === 'flood') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert'); } return true; }
    if (t === 'dominance') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'good'); } else if (e.other === me) { turnNews.push('<b>' + esc(e.text) + '</b> Your people are drawn to foreign culture.'); toast(e.text, 'alert'); } return true; }
    if (t === 'govtitle') { if (e.civ === me) { turnNews.push('<b>You can appoint or promote a governor.</b> Open Cities \u2192 Governors.'); toast('A governor title is ready: open Cities \u2192 Governors.', 'good'); } return true; }
    if (t === 'loyalty') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b> Garrison it, appoint a governor or keep its people happy.'); toast(e.text, 'alert', e); } return true; }
    if (t === 'revolt') { if (e.civ === me || met[e.civ]) turnNews.push(esc(e.text)); if (e.civ === me) toast(e.text, 'alert', e); return true; }
    if (t === 'congress') { if (!e.quiet) { turnNews.push(esc(e.text)); if (!e.res) toast(e.text, '', e); } return true; }
    if (t === 'event' || t === 'disaster') {
      if (e.civ === me || (e.kind === 'comet' && e.you)) { toast(e.you, e.good ? 'good' : 'alert', e); turnNews.push((e.good ? '' : '<b style="color:#f0b050">') + esc(e.you) + (e.good ? '' : '</b>')); }
      else if (t === 'disaster' && myCiv().met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'nwfound' || t === 'nwseen') {
      if (e.civ === me) {
        if (e.first) modalQueue.push(function () { nwModal(e.nw, e.you, { x: e.x, y: e.y }); });
        else toast(e.you, 'good', e);
        turnNews.push(esc(e.you));
      } else if (e.first && myCiv().nwSeen && myCiv().nwSeen[e.nw]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'csbully') { if (e.civ === me) toast(e.you, '', e); else if (met[e.other] && met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'csally') {
      if (e.civ === me) { toast(e.you, 'good', e); turnNews.push(esc(e.you)); }
      else if (e.prev === me && e.lost) { toast(e.lost, 'alert', e); turnNews.push('<b style="color:#f0b050">' + esc(e.lost) + '</b>'); }
      else if (met[e.other] && e.civ >= 0 && met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'csfriend') { if (e.civ === me) { toast(e.you, e.up ? 'good' : 'alert', e); turnNews.push(esc(e.you)); } return true; }
    if (t === 'csquest') { if (met[e.civ]) { toast(e.text, '', e); turnNews.push(esc(e.text)); } return true; }
    if (t === 'csdone') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.other] && met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'cshelp') { if (met[e.civ] && e.other !== me) { toast(e.text, 'alert', e); turnNews.push(esc(e.text)); } return true; }
    if (t === 'csgift' || t === 'csinf' || t === 'camp') { if (e.civ === me && e.you) toast(e.you, 'good', e); return true; }
    if (t === 'csangry') { if (e.civ === me) toast(e.you, 'alert', e); else if (met[e.other] || met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'liberated') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.other] || met[e.civ]) toast(e.text, '', e); return true; }
    return false;
  }
  /* ---------- notifications ----------
     Each message from the world belongs to a kind (war, cities, science...). For each kind the player chooses:
     pop up (default), keep until clicked, or log only (counted on the Log button). Messages from the interface
     itself (no event) always pop up. */
  var NOTE_KINDS = {
    war: ['War and battles', '\u2694', /^(war|peace|captured|razed|combat|landing|fleet|barbs|sacked|nuke|battle|coalition|dmzbroken|civilwar|retire|corps)$/],
    cities: ['Your cities', '\u2302', /^(city|growth|famine|unrest|order|built|starve|pollution|flood|depleted|plague|refugees|disorder|harvest|focus|district|governor|route|hut|loyalty|free)$/],
    science: ['Science and eras', '\u2697', /^(tech|era|age|agestart|research)$/],
    wonders: ['Wonders', '\u2605', /^(wonder|wonderrace|nwfound|artifact)$/],
    diplomacy: ['Diplomacy and the Congress', '\u2696', /^(alliance|pact|deal|congress|vassal|independence|cs|liberated|elim|contact|monopoly|corp|unvote|emergency)$/],
    religion: ['Religion', '\u271a', /^(religion|pantheon|convert|prophet|belief)$/],
    great: ['Great people and golden ages', '\u2726', /^(great|golden|historic|gw)$/],
    other: ['Everything else', '\u2022', null]
  };
  var NOTE_MODES = { show: 'Pop up', pin: 'Keep until clicked', log: 'Log only' };
  function notePrefs() { try { return JSON.parse(localStorage.getItem('con.notify') || '{}') || {}; } catch (x) { return {}; } }
  function noteKind(e) {
    if (!e || !e.type) return null;
    for (var k in NOTE_KINDS) if (NOTE_KINDS[k][2] && NOTE_KINDS[k][2].test(e.type)) return k;
    return 'other';
  }
  var unreadNotes = 0;
  function markUnread(n) {
    unreadNotes = n == null ? unreadNotes + 1 : n;
    var b = $('bLog'); if (!b) return;
    var bd = b.querySelector('.nbadge');
    if (!unreadNotes) { if (bd) bd.remove(); return; }
    if (!bd) { bd = document.createElement('span'); bd.className = 'nbadge'; b.appendChild(bd); }
    bd.textContent = unreadNotes > 99 ? '99+' : unreadNotes;
  }
  function toast(text, kind, e) {
    var nk = noteKind(e), mode = nk ? (notePrefs()[nk] || 'show') : 'show';
    if (mode === 'log') { markUnread(); return; }
    var box = $('toasts'), d = document.createElement('div');
    d.className = 'toast ' + (kind || '') + (mode === 'pin' ? ' pin' : '');
    var ic = document.createElement('b'); ic.className = 'tic'; ic.textContent = nk ? NOTE_KINDS[nk][1] : kind === 'alert' ? '!' : kind === 'good' ? '\u2713' : 'i';
    var tx = document.createElement('span'); tx.className = 'ttx'; tx.textContent = text;
    var x0 = document.createElement('i'); x0.className = 'tx'; x0.textContent = '\u00d7'; x0.title = 'Dismiss';
    d.appendChild(ic); d.appendChild(tx); d.appendChild(x0);
    var life = mode === 'pin' ? 0 : kind === 'alert' ? 12000 : 8000;
    if (life) { var bar = document.createElement('u'); bar.className = 'tbar'; bar.style.animationDuration = life + 'ms'; d.appendChild(bar); }
    x0.onclick = function (ev) { ev.stopPropagation(); gone(); };
    d.onclick = function () {
      if (e && e.city && E.cityById(e.city) && E.cityById(e.city).civ === me) openCity(E.cityById(e.city));
      else if (e && e.x != null) centerOn(e.x, e.y);
      gone();
    };
    var left = life, t0 = performance.now(), timer = null;
    function gone() { clearTimeout(timer); d.style.opacity = '0'; d.style.transform = 'translateX(-14px)'; setTimeout(function () { d.remove(); }, 400); }
    function arm() { if (!life) return; t0 = performance.now(); timer = setTimeout(gone, left); }
    d.onmouseenter = function () { if (!life) return; clearTimeout(timer); left -= performance.now() - t0; d.classList.add('held'); };
    d.onmouseleave = function () { if (!life) return; d.classList.remove('held'); arm(); };
    box.prepend(d);
    var pinned = box.querySelectorAll('.toast.pin').length;
    while (box.children.length > 6 + Math.min(4, pinned)) box.lastChild.remove();
    arm();
  }
  function openNotifySettings() {
    var p = notePrefs();
    var h = '<p style="margin-top:0;font-size:15px">Choose how each kind of message reaches you. \u201cLog only\u201d messages are counted on the Log button.</p><table><thead><tr><th>Kind</th>' + Object.keys(NOTE_MODES).map(function (m) { return '<th style="text-align:center">' + NOTE_MODES[m] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      Object.keys(NOTE_KINDS).map(function (k) {
        return '<tr><td><b style="display:inline-block;width:22px;text-align:center">' + NOTE_KINDS[k][1] + '</b>' + NOTE_KINDS[k][0] + '</td>' + Object.keys(NOTE_MODES).map(function (m) {
          return '<td style="text-align:center"><input type="radio" name="nk_' + k + '" value="' + m + '"' + ((p[k] || 'show') === m ? ' checked' : '') + '></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table><div class="go"><button class="btn" id="ntTest">Show an example</button><button class="btn primary" data-close>Done</button></div>';
    showModal('Notifications', h);
    $('mbody').querySelectorAll('input[type=radio]').forEach(function (r) { r.onchange = function () { var q = notePrefs(); q[r.name.slice(3)] = r.value; try { localStorage.setItem('con.notify', JSON.stringify(q)); } catch (x) { } }; });
    $('ntTest').onclick = function () { toast('The Greeks declared war on the Persians!', 'alert', { type: 'war' }); toast('Your scholars discovered Writing.', 'good', { type: 'tech' }); };
  }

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

  /* ---------- pointer input ---------- */
  var pointers = {}, drag = null, pinch = null;
  function pdist() { var p = Object.keys(pointers).map(function (k) { return pointers[k]; }); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
  cv.addEventListener('pointerdown', function (e) {
    if (!started) return;
    cv.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var n = Object.keys(pointers).length;
    if (n === 1 && editing() && e.button === 0 && e.pointerType === 'mouse') { edStrokeStart(Render.pick(view, e.clientX, e.clientY)); return; }
    if (n === 1) drag = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false, touch: e.pointerType !== 'mouse', button: e.button };
    else if (n === 2) { pinch = { d: pdist(), z: view.z }; if (drag) drag.moved = true; }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!started) return;
    if (pointers[e.pointerId]) pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (ED.stroke) { edPaint(Render.pick(view, e.clientX, e.clientY)); return; }
    if (pinch && Object.keys(pointers).length === 2) { var f = pdist() / pinch.d; zoomAt(pinch.z * f / view.z); return; }
    if (drag) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
      if (drag.moved) { view.cx = drag.cx - dx / view.z; view.cy = drag.cy - dy / view.z; camT = null; clampCam(); dirty = miniDirty = true; hideTip(); }
      return;
    }
    if (e.pointerType === 'mouse' && !modalOpen && editing()) {          // the editor: show what is under the brush
      var te = Render.pick(view, e.clientX, e.clientY);
      if (!hover || hover[0] !== te[0] || hover[1] !== te[1]) { hover = te; dirty = true; if (E.inb(te[0], te[1])) { var tt0 = E.tile(te[0], te[1]); showTip(R.TERRAIN[tt0.t].name + (tt0.river ? ', river' : '') + (tt0.sp ? ', ' + R.SPECIALS[tt0.sp].name : '') + ' (' + te[0] + ', ' + te[1] + ')', e.clientX, e.clientY); } else hideTip(); }
      return;
    }
    if (e.pointerType === 'mouse' && !modalOpen) {
      var t = Render.pick(view, e.clientX, e.clientY);
      if (!hover || hover[0] !== t[0] || hover[1] !== t[1]) {
        hover = t; dirty = true; updateReach(t);
        var tip = sel ? preview(t[0], t[1]) : null, who = whoTip(t[0], t[1]);
        var wb = E.inb(t[0], t[1]) && myCiv().explored[idx(t[0], t[1])] ? E.workedBy(t[0], t[1]) : null;
        if (wb && (wb.civ === me || (vis && vis[idx(t[0], t[1])])) && !(wb.x === t[0] && wb.y === t[1])) who = (who ? who + ' \u00b7 ' : '') + 'Worked by ' + wb.name;
        else if (!wb && !reachFor && E.inb(t[0], t[1]) && E.tile(t[0], t[1]).own >= 0 && E.tileOwner(t[0], t[1]) === me) who = (who ? who + ' \u00b7 ' : '') + 'Not worked';
        if (reachFor) who = (who ? who + ' \u00b7 ' : '') + 'Shaded: where it could move next turn; red edge: what it could attack';
        var od = overlayData(), site = od && od.sites && od.sites.filter(function (q) { return q.x === t[0] && q.y === t[1]; })[0];
        if (site) tip = 'City site, rated ' + site.rank + '/10' + (site.why.length ? ': ' + site.why.join(', ') : '') + (tip ? ' \u00b7 ' + tip : '');
        var rk = od && od.risk && od.risk.units.filter(function (q) { return q.x === t[0] && q.y === t[1]; })[0];
        if (rk) tip = 'At risk: an enemy in reach would win ' + Math.round(rk.p * 100) + '% of the time' + (tip ? ' \u00b7 ' + tip : '');
        var fbt = E.inb(t[0], t[1]) && E.famousAt(t[0], t[1]); if (fbt && myCiv().explored && myCiv().explored[idx(t[0], t[1])]) who = (who ? who + ' \u00b7 ' : '') + '\u2694 ' + fbt.name + ', ' + E.yearOf(fbt.t0) + ' (click to read)';
        tip = tip && who ? who + ' \u00b7 ' + tip : tip || who;
        if (battleAt) { $('tip').hidden = true; showBattle(e.clientX, e.clientY); } else { hideBattle(); if (tip) showTip(tip, e.clientX, e.clientY); else hideTip(); }
        renderTileInfo(t);
      } else if (battleAt && $('battle') && !$('battle').hidden) showBattle(e.clientX, e.clientY);
      else if (!$('tip').hidden) showTip($('tip').textContent, e.clientX, e.clientY);
    }
  });
  function endPointer(e) {
    if (!started) return;
    if (ED.stroke) { delete pointers[e.pointerId]; edStrokeEnd(); return; }
    var wasDrag = drag && drag.moved, d = drag;
    delete pointers[e.pointerId];
    var n = Object.keys(pointers).length;
    if (pinch && n < 2) pinch = null;
    if (n === 0) {
      drag = null;
      if (d && !wasDrag && e.type === 'pointerup' && !modalOpen) {
        var t = Render.pick(view, e.clientX, e.clientY);
        if (d.button === 2) { if (sel) moveSel(t[0], t[1]); return; }
        click(t, d.touch, e);
      }
    }
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('pointerleave', function () { if (!drag) { hover = null; hideTip(); dirty = true; } });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  cv.addEventListener('wheel', function (e) { if (!started) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });

  function click(t, touch, ev) {
    var x = t[0], y = t[1];
    if (!E.inb(x, y)) return;
    if (document.body.classList.contains('turning')) return;          // rivals are moving: look, but do not touch
    if (nukeAim) { aimNuke(x, y); return; }
    if (distPick) {
      var dc0 = E.cityById(distPick.c), dk0 = distPick.k; distPick = null; hideTip(); dirty = true;
      if (dc0 && E.districtSiteOK(dc0, dk0, x, y)) { dc0.dplan = [x, y]; toast('The ' + R.DISTRICTS[dk0].name + ' of ' + dc0.name + ' will stand here.', 'good', { x: x, y: y }); openCity(dc0); }
      else { toast('Not a site for the ' + R.DISTRICTS[dk0].name + '. Choose one of the marked tiles.', 'alert'); if (dc0) openCity(dc0); }
      return;
    }
    if (rallyFor) {
      var rc = E.cityById(rallyFor); rallyFor = null; hideTip();
      if (rc && !E.isWater(x, y)) { rc.rally = [x, y]; toast('New units from ' + rc.name + ' will march to the rally point.', 'good', { x: x, y: y }); }
      else toast('Rally points must be on land.', 'alert');
      dirty = true; return;
    }
    var c = E.cityAt(x, y), mine = E.unitsAt(x, y).filter(function (u) { return u.civ === me; });
    info = [x, y];
    if (ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey) && mine.length) {
      var add = mine.filter(function (v) { return !v.on && !E.isAir(v); });
      if (sel && multi.indexOf(sel.id) < 0 && sel.civ === me) multi.push(sel.id);
      add.forEach(function (v) { var k = multi.indexOf(v.id); if (k < 0) multi.push(v.id); else if (add.length === 1) multi.splice(k, 1); });
      if (!sel || !E.unitById(sel.id) || multi.indexOf(sel.id) < 0) sel = multi.length ? E.unitById(multi[0]) : null;
      renderPanel(); dirty = true; return;
    }
    if (multi.length > 1 && !mine.length) { moveSel(x, y); return; }
    if (multi.length && !(ev && ev.shiftKey)) multi = [];
    if (sel && (sel.x !== x || sel.y !== y)) {
      var far = E.dist(sel.x, sel.y, x, y) > 1;
      var cantEnter = E.isShip(sel) ? (!E.isWater(x, y) && !(c && c.civ === me)) : (E.isWater(x, y) && !E.shipWithRoom(me, x, y));
      if ((far || cantEnter) && !gotoMode && (mine.length || (c && c.civ === me))) {
        if (c && c.civ === me && !mine.some(needsOrders)) { openCity(c); return; }
        select(mine.filter(needsOrders)[0] || mine[0]); return;
      }
      gotoMode = false; hideTip(); pathPrev = null;
      moveSel(x, y); return;
    }
    if (sel && sel.x === x && sel.y === y) {
      if (c && c.civ === me) { openCity(c); return; }
      if (mine.length > 1) { var k = mine.indexOf(sel); select(mine[(k + 1) % mine.length]); }
      return;
    }
    if (c && c.civ === me) { openCity(c); return; }
    if (mine.length) { select(mine.filter(needsOrders)[0] || mine.filter(function (v) { return !v.on; })[0] || mine[0]); return; }
    if (c && E.civ(c.civ).cs && myCiv().met[c.civ]) { openCS(E.civ(c.civ)); return; }
    var fb = !c && E.famousAt(x, y); if (fb && (!myCiv().explored || myCiv().explored[idx(x, y)])) { openBattle(fb); return; }
    renderPanel(); renderTileInfo([x, y]);
  }

  /* ---------- keyboard ---------- */
  var DIRK = { w: [-1, -1], e: [0, -1], d: [1, -1], c: [1, 0], x: [1, 1], z: [0, 1], a: [-1, 1], q: [-1, 0],
    Numpad8: [-1, -1], Numpad9: [0, -1], Numpad6: [1, -1], Numpad3: [1, 0], Numpad2: [1, 1], Numpad1: [0, 1], Numpad4: [-1, 1], Numpad7: [-1, 0] };
  // the keys are read through keyRemap(): a key the player rebinds arrives here as the key it replaces
  document.addEventListener('keydown', function (e) { if (document.body.classList.contains('passing')) return; var ev = remapKey(e); if (ev) keyHandler(ev); });
  function keyHandler(e) {
    if (!started) return;
    if (document.body.classList.contains('turning') && !modalOpen && !(e.shiftKey && (e.key === 'R' || e.key === 'L')) && e.key !== 'Escape') return;   // rivals moving
    if (e.key === 'F1') { e.preventDefault(); if (!modalOpen) openPedia(); return; }
    if (modalOpen) {
      var tag0 = (document.activeElement || {}).tagName || '';
      if (e.key === 'Enter' && !/INPUT|TEXTAREA|BUTTON|SELECT|A/.test(tag0)) { var pb = $('mbody').querySelector('.btn.primary:not([disabled])'); if (pb) { e.preventDefault(); pb.click(); return; } }
      if (e.key === 'Escape') closeModal();
      else if (cityNav && (e.key === ',' || e.key === '.') && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); cityNav(e.key === ',' ? -1 : 1); }
      return;
    }
    if (e.target.tagName === 'INPUT') return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (editing()) {        // the map editor: undo and moving the map only
      if ((k === 'z' || k === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); edUndo(); return; }
      var ep = 90 / view.z;
      if (k === 'ArrowUp') view.cy -= ep; else if (k === 'ArrowDown') view.cy += ep; else if (k === 'ArrowLeft') view.cx -= ep; else if (k === 'ArrowRight') view.cx += ep; else return;
      dirty = miniDirty = true; return;
    }
    if (cgKey(e)) return;
    var dir = DIRK[e.code] || (e.code.indexOf('Numpad') < 0 && DIRK[k]);
    if (dir && sel && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); moveSel(sel.x + dir[0], sel.y + dir[1]); return; }
    if (kbCursor && kbCursorKey(e, k)) return;
    if (k === 'F2') { e.preventDefault(); toggleCursor(); return; }
    if (k === 'F3') { e.preventDefault(); Render.strat.on = !Render.strat.on; dirty = true; toast(Render.strat.on ? 'Strategic map: nations, borders, cities and armies. F3 again, or zoom in, for the full map.' : 'Full map.'); return; }
    var pan = 90 / view.z;
    if (k === 'ArrowUp') { view.cy -= pan; } else if (k === 'ArrowDown') { view.cy += pan; }
    else if (k === 'ArrowLeft') { view.cx -= pan; } else if (k === 'ArrowRight') { view.cx += pan; }
    else if ((k === 'z' || k === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undoMove(); }
    else if ((k === 'f' || k === 'F') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openFind(); }
    else if (e.shiftKey && k === 'a') openUnits();
    else if (e.shiftKey && k === 'p') { var pt = hover || (sel ? [sel.x, sel.y] : null); if (pt) pinAt(pt[0], pt[1]); }
    else if (e.shiftKey && k === 'm') openPins();
    else if (e.shiftKey && k === 'g') { Render.setGrid(!Render.isGrid()); prefSet('grid', Render.isGrid() ? 'on' : 'off'); dirty = true; }
    else if (e.shiftKey && k === 'v') { Render.setFlat(!Render.isFlat()); prefSet('flat', Render.isFlat() ? 'on' : 'off'); toast(Render.isFlat() ? 'Flat map view: plain colours, no scenery (Shift V to go back).' : 'Normal map view.'); dirty = miniDirty = true; }
    else if (/^[6-9]$/.test(k) && !e.ctrlKey && !e.metaKey) setOverlay(['pollution', 'religion', 'loyalty', 'mood'][+k - 6]);
    else if (k === 't' && e.shiftKey) setOverlay('routes');
    else if (k === '?' || (k === '/' && e.shiftKey)) { e.preventDefault(); openKeys(); }
    else if (e.shiftKey && k === 'o') { if (lastReport) reportModal(lastReport); else toast('No report yet: it comes at the start of your next turn.', 'info'); }
    else if (e.shiftKey && k === 'f') act('heal');
    else if (e.shiftKey && k === 's') act('guard');
    else if (e.shiftKey && k === 'e') act('explore');
    else if (e.shiftKey && k === 'c') openCities();
    else if (e.shiftKey && k === 'd') openNations();
    else if (e.shiftKey && k === 'r') openReports('demo');
    else if (e.shiftKey && k === 'w') openReports('victory');
    else if (e.shiftKey && k === 'l') openLog();
    else if (e.shiftKey && k === 'n') { var ic = idleCities()[0]; if (ic) { centerOn(ic.x, ic.y); openCity(ic); } else toast('Every city has something to build.'); }
    else if (/^[0-5]$/.test(k) && !e.ctrlKey && !e.metaKey) setOverlay(k === '0' ? null : ['yields', 'res', 'borders', 'risk', 'sites'][+k - 1]);
    else if (k === 'b') act('found'); else if (k === 'f') act(sel && sel.fort ? 'wake' : 'fort');
    else if (k === 'r' && sel && U[sel.type].kind === 'worker') act(E.tile(sel.x, sel.y).road && !E.canImprove(sel, 'rail') ? 'rail' : 'road');
    else if (k === 'i') act('farm'); else if (k === 'm') act('mine'); else if (k === 'u' && !e.shiftKey) act('auto');
    else if (k === 'u' && e.shiftKey) act('upgrade');
    else if (k === 'o') act('clear'); else if (k === 'j') act('transform'); else if (k === 'y') act('fortress'); else if (k === 'p') act('clean');
    else if (k === 'l') act(sel && sel.on ? 'unload' : 'board');
    else if (k === 's') act(sel && sel.sentry ? 'wake' : 'sentry');
    else if (k === 'k') act('group');
    else if (k === 'v') openGov();
    else if (k === ' ') { e.preventDefault(); act('skip'); }
    else if (k === 'n' || k === 'Tab') { e.preventDefault(); skipped = sel ? (skipped[sel.id] = 1, skipped) : skipped; nextUnit(); }
    else if (k === 'Enter') endTurn();
    else if (k === 'Escape' && nukeAim) { nukeAim = null; hideTip(); dirty = true; toast('Launch called off.'); }
    else if (k === 'Escape') { if (multi.length) { multi = []; renderPanel(); } else if (overlay) setOverlay(null); else select(null); }
    else if (k === 'g') act('goto');
    else if (k === 't' || k === 'r') openResearch();
    else if (k === 'h' && sel) centerOn(sel.x, sel.y);
    else if (k === '+' || k === '=') zoomAt(1.2); else if (k === '-') zoomAt(1 / 1.2);
    else return;
    clampCam(); dirty = miniDirty = true;
  }

  /* ---------- minimap ---------- */
  var miniDrag = false;
  function miniGo(e) {
    var r = mini.getBoundingClientRect(), k = mini.width / r.width;
    var w = Render.miniToWorld(mini, (e.clientX - r.left) * k, (e.clientY - r.top) * k);
    view.cx = w[0]; view.cy = w[1]; camT = null; clampCam(); dirty = miniDirty = true;
  }
  mini.addEventListener('pointerdown', function (e) { miniDrag = true; mini.setPointerCapture(e.pointerId); miniGo(e); });
  mini.addEventListener('pointermove', function (e) { if (miniDrag) miniGo(e); });
  mini.addEventListener('pointerup', function () { miniDrag = false; });

  /* ---------- top bar ---------- */
  function econ() {
    var c = myCiv(), sci = 0, gold = 0, cs = E.citiesOf(me);
    cs.forEach(function (k) { var y = E.cityYield(k); if (unrest(k)) { gold -= y.upkeep; return; } sci += y.sci; gold += y.gold - y.upkeep; if (k.build === 'wealth') gold += y.p; else if (k.build === 'research') sci += Math.floor(y.p * R.PROJECTS.research.rate); });
    gold -= Math.max(0, E.unitsOf(me).length - (cs.length * 2 + 2));
    gold += E.csBonus(me).gold + E.marketIncome(me);
    return { sci: sci, gold: gold };
  }
  function unrest(c) { if (c.autoOrder) return false; return E.happiness(c).disorder; }
  function renderTop() {
    var c = myCiv(), S = E.S, ec = econ();
    if (window.Sound) { Sound.setCulture((R.CIVS[c.ci] || {}).style); Sound.setEra(E.eraOf(c)); }
    var eraNow = E.eraOf(c), look = eraNow < 2 ? 'ancient' : eraNow < 4 ? 'medieval' : eraNow < 5 ? 'industrial' : 'modern';    // the screens take on the look of the age
    if (document.body.dataset.era !== look) document.body.dataset.era = look;
    if (!document.body.style.getPropertyValue('--parch') && Render.parchmentURL) document.body.style.setProperty('--parch', 'url(' + Render.parchmentURL() + ')');
    $('crest').style.background = c.color; $('crest').style.color = Render.lum(c.color) > 0.62 ? '#1d1a16' : '#fff';
    $('crest').textContent = c.name[0];
    $('civname').textContent = c.name; $('leader').textContent = c.leader;
    var ak = E.ageKind(c), AK = R.AGES.KINDS[ak];
    $('date').innerHTML = esc(E.yearOf(S.turn)) + (seasonsOn() ? ' <span class="season" title="The season (north of the equator)">' + ['\u273f Spring', '\u2600 Summer', '\u2766 Autumn', '\u2744 Winter'][Render.seasonOf(S.turn)] + '</span>' : '') + '<small title="Turn ' + S.turn + ' of ' + E.maxTurns() + '"><span class="tn">Turn ' + S.turn + ' \u00b7 </span><span id="ageTag" role="button" tabindex="0" title="' + esc(E.ageName()) + ': ' + AK.name + '. Era score ' + (c.es || 0) + ' (dark below ' + E.ageThresh(c).dark + ', golden at ' + E.ageThresh(c).golden + '). Click for ages and era score." style="color:' + AK.color + ';cursor:pointer;' + (c.agePick ? 'text-decoration:underline' : '') + '">' + AK.name.replace(' Age', '') + ' ' + (c.es || 0) + '</span>' + ageMeter(c) + '</small>';
    $('ageTag').onclick = function (ev) { ev.stopPropagation(); openAges(); };
    $('gold').textContent = c.gold;
    var eb = $('bEvent');
    if (eb) { var ws0 = E.wevStatus ? E.wevStatus(me) : null; eb.hidden = !ws0; if (ws0) { eb.textContent = ws0.name.replace(/^The /, '') + (ws0.entered ? ' \u2713' : '') + ' \u00b7 ' + (ws0.open ? 'opens ' + (ws0.start - S.turn) + 't' : (ws0.end - S.turn) + 't'); eb.onclick = openWorldEvent; } }
    var gb = $('bGoals');
    if (gb) { var sc0 = S.scen ? E.scenarioStatus(me) : null; gb.hidden = !(sc0 || S.daily); if (sc0) { gb.textContent = 'Goals ' + sc0.goals.filter(function (g) { return g.done; }).length + '/' + sc0.goals.length + ' \u00b7 ' + sc0.left + 't'; } else if (S.daily) gb.textContent = 'Daily \u00b7 ' + Math.max(0, S.daily.until - S.turn) + 't'; gb.onclick = openGoals; }
    var fy = 0; E.citiesOf(me).forEach(function (k) { fy += E.faithYield(k); });
    $('faith').textContent = Math.floor(c.faith || 0); $('fnet').textContent = '+' + fy;
    var panReady = !c.pantheon && (c.faith || 0) >= R.RELIGION.pantheon && E.freePantheons().length;
    $('bReligion').classList.toggle('attn', !!panReady);
    $('bReligion').title = panReady ? 'You can adopt a pantheon' : 'Faith, pantheons and religions';
    $('net').innerHTML = '<span style="color:' + (ec.gold >= 0 ? 'var(--food)' : '#ff8a70') + '">' + (ec.gold >= 0 ? '+' : '') + ec.gold + '</span>';
    $('treasury').innerHTML = '· ' + E.citiesOf(me).length + ' cit' + (E.citiesOf(me).length === 1 ? 'y' : 'ies');
    $('goldenTag').innerHTML = c.golden > 0 ? '· <b style="color:var(--gold)" title="Celebration: +1 shield and +1 trade on productive tiles, +50% culture">celebrating ' + c.golden + 't</b>' : '';
    var cost = E.techNeed(c);
    if (c.research) {
      var tl = Math.max(1, Math.ceil((cost - c.beakers) / Math.max(1, ec.sci)));
      $('resname').innerHTML = '<span class="y-s">' + esc(E.TECH[c.research].name) + '</span> · ' + (ec.sci > 0 ? tl + ' turns' : 'stalled');
    } else $('resname').innerHTML = E.researchOptions(c).length ? '<b style="color:var(--gold)">Choose research</b>' : 'All known';
    $('resbar').style.width = Math.min(100, c.beakers / cost * 100) + '%';
    var gvn = E.govOf(c);
    $('bGov').textContent = c.gov === 'anarchy' ? 'Anarchy (' + c.anarchy + ')' : gvn.name;
    var polIdle = c.gov !== 'anarchy' && E.polCanChange(c) && Object.keys(R.POLICY_KINDS).some(function (k) { return ((c.pol || {})[k] || []).length < E.polSlots(c)[k] && E.polAvailable(c).some(function (id) { return R.POLICIES[id].slot === k && ((c.pol || {})[k] || []).indexOf(id) < 0; }); });
    $('bGov').classList.toggle('attn', c.gov === 'anarchy' || polIdle);
    $('bGov').title = polIdle ? 'You have empty policy slots' : '';
    $('rate').title = 'Under ' + gvn.name + ' neither science nor luxury can go above ' + gvn.rate + '%.';
    $('ratev').textContent = Math.min(c.sci, gvn.rate) + '%'; $('luxv').textContent = (c.lux || 0) + '%'; $('taxv').textContent = (c.gov === 'anarchy' ? 0 : Math.max(0, 100 - Math.min(c.sci, gvn.rate) - Math.min(c.lux || 0, gvn.rate))) + '%';
    $('bCities').classList.toggle('attn', (c.gtitles || 0) > 0);
    renderAdvisor();
    $('bResearch').classList.toggle('attn', !c.research && E.researchOptions(c).length > 0);
    $('toasts').style.top = ($('top').offsetHeight + 10) + 'px';
  }
  $('rdown').onclick = function () { myCiv().sci = Math.max(0, myCiv().sci - 10); renderTop(); dirty = true; };
  function maxRate() { return E.govOf(myCiv()).rate || 0; }
  $('rup').onclick = function () { var c = myCiv(); c.sci = Math.min(maxRate(), 100 - (c.lux || 0), c.sci + 10); renderTop(); dirty = true; };
  $('ldown').onclick = function () { var c = myCiv(); c.lux = Math.max(0, (c.lux || 0) - 10); renderTop(); dirty = true; };
  $('lup').onclick = function () { var c = myCiv(); c.lux = Math.min(maxRate(), 100 - c.sci, (c.lux || 0) + 10); renderTop(); dirty = true; };
  $('bGov').onclick = function () { openGov(); };
  $('resbox').onclick = function () { openResearch(); };
  $('bResearch').onclick = function () { openResearch(); };
  $('bReligion').onclick = function () { openReligion(); }; $('faithbox').onclick = function () { openReligion(); };
  $('bUnits').onclick = function () { openUnits(); }; $('bCities').onclick = openCities; $('bNations').onclick = openNations; $('bLog').onclick = openLog; $('bMenu').onclick = openMenu; $('bReports').onclick = function () { openReports('demo'); };
  $('endturn').onclick = endTurn;
  if ($('lenses')) $('lenses').onclick = function (e) { var b = e.target.closest('[data-lens]'); if (!b) return; if (b.dataset.lens === 'keys') openKeys(); else setOverlay(b.dataset.lens); };

  /* ---------- districts ---------- */
  var DYN = { sci: ['science', 'y-s'], gold: ['gold', 'y-t'], prod: ['shields', 'y-p'], faith: ['faith', ''], cul: ['culture', ''] };
  function districtRows(c) {
    var D = R.DISTRICTS, have = Object.keys(c.d || {}), h = '<div class="lbl">Districts \u00b7 ' + have.length + ' of ' + E.districtSlots(c) + '</div>';
    if (have.length) h += '<div style="font-size:14px;line-height:1.6">' + have.map(function (k) {
      var i = c.d[k], x = E.xOf(i), y = E.yOf(i), v = E.districtValue(c, k, x, y), a = E.districtAdj(c, k, x, y);
      return '<div>' + dIconHtml(k) + ' <b>' + esc(D[k].name) + '</b> ' + (D[k].y ? '<span class="' + DYN[D[k].y][1] + '">+' + v + ' ' + DYN[D[k].y][0] + '</span>' : '<span style="color:var(--mute)">' + esc(D[k].desc) + '</span>') +
        (a.parts.length ? ' <span style="color:var(--mute);font-size:12.5px">(' + a.parts.map(function (p) { return esc(p[0]) + ' +' + p[1]; }).join(', ') + ')</span>' : '') + '</div>';
    }).join('') + '</div>';
    else h += '<div style="font-size:13.5px;color:var(--mute)">None yet. Districts appear in the build list; each stands on one of the city\u2019s tiles and earns more from what is next to it. A new slot opens every ' + R.DISTRICT_RULES.per + ' citizens.</div>';
    var bk = B[c.build] && B[c.build].district;
    if (bk) {
      var plan = c.dplan && E.districtSiteOK(c, bk, c.dplan[0], c.dplan[1]) ? c.dplan : E.bestDistrictSite(c, bk);
      var pv = plan ? E.districtValue(c, bk, plan[0], plan[1]) : 0;
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Site for the ' + esc(D[bk].name) + ': ' + (plan ? (c.dplan ? 'chosen' : 'best found') + (D[bk].y ? ', <b class="' + DYN[D[bk].y][1] + '">+' + pv + ' ' + DYN[D[bk].y][0] + '</b>' : '') : 'none') + '</span><button class="btn" id="cSite" style="min-height:32px">Choose site</button></div>';
    }
    return h;
  }
  function worksRow(c) {
    var ws = E.worksIn(c), tot = E.totalSlots(c), tp = E.cityTourism(c);
    if (!tot && !ws.length && !tp) return '';
    var sl = E.slotsOf(c), kinds = ['writing', 'art', 'music', 'artifact', 'any'].filter(function (k) { return sl[k]; }).map(function (k) { return sl[k] + ' ' + (k === 'any' ? 'any kind' : k === 'artifact' ? 'artifacts' : k); }).join(', ');
    return '<div class="lbl">Great Works \u00b7 ' + ws.length + ' of ' + tot + ' slots' + (kinds ? ' (' + kinds + ')' : '') + ' \u00b7 tourism ' + tp + '</div>' +
      (ws.length ? '<div style="font-size:13.5px;line-height:1.55">' + ws.map(function (w) { return '<div>\u201c' + esc(w.title) + '\u201d <span style="color:var(--mute)">' + esc(R.WORKS[w.k].name) + ' by ' + esc(E.workBy(w)) + ', +' + R.WORKS[w.k].cul + ' culture, +' + R.WORKS[w.k].tour + ' tourism' + (w.era != null ? ', ' + esc(R.ERAS[w.era]) : '') + '</span></div>'; }).join('') + '</div>' : '<div style="font-size:13px;color:var(--mute)">Empty. Bring a Great Writer, Artist or Musician here.</div>') +
      themeLine(c, ws);
  }
  /* museum themes: what this city has, or how close it is to one */
  function themeLine(c, ws) {
    var th = E.themesIn(c), n = R.THEME.n;
    if (th.length) return '<div style="font-size:13.5px;margin-top:4px;color:var(--gold)">\u2726 ' + th.map(function (t) { return esc(E.themeName(t)); }).join('; ') + ': a themed collection, +' + th.length * R.THEME.cul + ' culture and +' + th.length * R.THEME.tour + ' tourism.</div>';
    if (ws.length < 2) return '';
    var best = 0; var byE = {}, byN = {}; ws.forEach(function (w) { if (w.era != null) best = Math.max(best, byE[w.era] = (byE[w.era] || 0) + 1); best = Math.max(best, byN[w.civ] = (byN[w.civ] || 0) + 1); });
    return '<div style="font-size:13px;margin-top:4px;color:var(--mute)">Themes: ' + n + ' works from the same era, or by the same nation, make a themed collection (+' + R.THEME.cul + ' culture, +' + R.THEME.tour + ' tourism)' + (best >= 2 ? '. You have ' + best + ' that match.' : '.') + '</div>';
  }
  function startDistrictPick(c, k) {
    var list = E.districtSites(c, k).map(function (p) { return [p[0], p[1], E.districtValue(c, k, p[0], p[1])]; });
    if (!list.length) { toast('No free site for this district.', 'alert'); return; }
    distPick = { c: c.id, k: k, list: list, best: E.bestDistrictSite(c, k) || list[0] };
    closeModal(); centerOn(c.x, c.y); dirty = true;
    toast('Choose a site for the ' + R.DISTRICTS[k].name + ' of ' + c.name + '. The numbers show what each site would yield; the gold one is the best.', 'good');
  }

  /* ---------- advisors and the tutorial ---------- */
  var advIdx = 0, advHidden = false;
  function advOn() { try { return localStorage.getItem('con.adv') !== '0'; } catch (e) { return true; } }
  function tutF() { var S = E.S; S.tutF = S.tutF || { startTurn: S.turn }; return S.tutF; }
  function tutFlag(k) { if (E.S && E.S.tutOn) { tutF()[k] = 1; } }
  function advGo(go) {
    if (!go) return;
    if (go.city != null) { var c = E.cityById(go.city); if (c) { centerOn(c.x, c.y); openCity(c); } }
    else if (go.unit != null) { var u = E.unitById(go.unit); if (u) { select(u); centerOn(u.x, u.y); } }
    else if (go.tile) centerOn(go.tile[0], go.tile[1]);
    else if (go.screen === 'research') openResearch();
    else if (go.screen === 'nations') openNations();
    else if (go.screen === 'governors') openGovernors();
    else if (go.screen === 'religion') openReligion();
    else if (go.screen === 'ages') openAges();
    else if (go.screen === 'gov') openGov();
    else if (go.screen === 'cities') openCities();
    dirty = true;
  }
  function advList() { return Advisor.advice(me, { netGold: econ().gold }); }
  function renderAdvisor() {
    var box = $('advisor'); if (!box || !started || !E.S) return;
    var S = E.S, step = S.tutOn ? Advisor.tutorial(me, tutF()) : null;
    if (S.tutOn && !step) S.tutOn = false;
    if (!step && renderHint(box)) return;
    if (!step && !advOn()) { box.hidden = true; return; }
    box.hidden = false;
    if (advHidden && !step) { var n0 = advList().length; box.innerHTML = '<button class="btn advmin" id="advShow">Advisors' + (n0 ? ' (' + n0 + ')' : '') + '</button>'; $('advShow').onclick = function () { advHidden = false; renderAdvisor(); }; return; }
    var h;
    if (step) {
      var ack = step.id === 'happy' || step.id === 'advisors' || step.id === 'explore';
      h = '<div class="advhead"><span class="advic" style="background:#3a3222;color:var(--gold)">?</span><b>Tutorial ' + step.n + '/' + step.of + '</b><button class="advx" id="advSkip" title="Stop the tutorial">×</button></div>' +
        '<div class="advt"><b>' + esc(step.title) + '.</b> ' + esc(step.text) + '</div><div class="advb">' +
        (step.go ? '<button class="btn" id="advGo">Show me</button>' : '') + (ack ? '<button class="btn primary" id="advAck">Got it</button>' : '') + '</div>';
      box.innerHTML = h;
      if ($('advGo')) $('advGo').onclick = function () { advGo(step.go); };
      if ($('advAck')) $('advAck').onclick = function () { var f = tutF(); if (step.id === 'happy') f.seenHappy = 1; if (step.id === 'explore') f.moved = 1; if (step.id === 'advisors') { f.tutDoneSeen = 1; E.S.tutOn = false; } renderAdvisor(); };
      $('advSkip').onclick = function () { E.S.tutOn = false; renderAdvisor(); };
      return;
    }
    var list = advList();
    if (!list.length) { box.innerHTML = '<div class="advhead"><span class="advic" style="background:#22302a;color:var(--food)">✓</span><b>Advisors</b><button class="advx" id="advHide" title="Hide">–</button></div><div class="advt" style="color:var(--mute)">Nothing urgent. All is well in the realm.</div><div class="advb"><button class="btn" id="advAll">All advisors</button></div>'; }
    else {
      var it = list[advIdx % list.length], A = Advisor.ADVISORS[it.who];
      box.innerHTML = '<div class="advhead"><span class="advic" style="color:' + A.color + '">' + A.icon + '</span><b>' + esc(A.name) + '</b><span class="advn">' + (advIdx % list.length + 1) + '/' + list.length + '</span><button class="advx" id="advHide" title="Hide">–</button></div>' +
        '<div class="advt"' + (it.pri >= 80 ? ' style="color:#ffb59e"' : '') + '>' + esc(it.text) + '</div><div class="advb">' +
        (it.go ? '<button class="btn" id="advGo">Show me</button>' : '') + (list.length > 1 ? '<button class="btn" id="advNext">Next</button>' : '') + '<button class="btn" id="advAll">All</button></div>';
      if ($('advGo')) $('advGo').onclick = function () { advGo(it.go); };
      if ($('advNext')) $('advNext').onclick = function () { advIdx++; renderAdvisor(); };
    }
    if ($('advAll')) $('advAll').onclick = openAdvisors;
    if ($('advHide')) $('advHide').onclick = function () { advHidden = true; renderAdvisor(); };
  }
  function openAdvisors() {
    var list = advList(), h = '<p style="margin:0 0 10px;font-size:14.5px;color:var(--mute)">Your advisors look over the realm every turn. The most urgent matters come first.</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">';
    Object.keys(Advisor.ADVISORS).forEach(function (k) {
      var A = Advisor.ADVISORS[k], mine = list.filter(function (x) { return x.who === k; });
      h += '<div class="opt" style="flex-direction:column;align-items:stretch;gap:6px;cursor:default"><b style="font-size:16px"><span style="color:' + A.color + '">' + A.icon + '</span> ' + esc(A.name) + '</b>' +
        (mine.length ? mine.map(function (x) { var i = list.indexOf(x); return '<div style="font-size:14px;line-height:1.45' + (x.pri >= 80 ? ';color:#ffb59e' : '') + '">' + esc(x.text) + (x.go ? ' <button class="btn" style="min-height:26px;padding:0 8px;font-size:12.5px" data-ag="' + i + '">Show</button>' : '') + '</div>'; }).join('')
          : '<div style="font-size:14px;color:var(--mute)">Nothing to report.</div>') + '</div>';
    });
    h += '</div><div class="row" style="margin-top:12px;font-size:14px;gap:14px;justify-content:flex-start;flex-wrap:wrap"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="advTog"' + (advOn() ? ' checked' : '') + '> Show advisor tips beside the minimap</label>' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="tutTog"' + (E.S.tutOn ? ' checked' : '') + '> Tutorial</label>' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="hintTog"' + (prefGet('hints', 'on') === 'on' ? ' checked' : '') + '> Hints when new systems appear</label><button class="btn" id="hintReset" title="Show every hint again, in this and later games">Show all hints again</button></div>';
    showModal('Advisors', '<div class="scroll">' + h + '</div>');
    $('mbody').querySelectorAll('[data-ag]').forEach(function (b) { b.onclick = function () { closeModal(); advGo(list[+b.dataset.ag].go); }; });
    $('advTog').onchange = function () { try { localStorage.setItem('con.adv', this.checked ? '1' : '0'); } catch (e) { } advHidden = false; renderAdvisor(); };
    $('hintTog').onchange = function () { prefSet('hints', this.checked ? 'on' : 'off'); renderAdvisor(); };
    $('hintReset').onclick = function () { resetHints(); prefSet('hints', 'on'); $('hintTog').checked = true; toast('Hints will show again as each system comes up.'); renderAdvisor(); };
    $('tutTog').onchange = function () { E.S.tutOn = this.checked; if (this.checked) { var f = tutF(); f.tutDoneSeen = 0; } renderAdvisor(); };
  }

  /* ---------- loyalty and governors ---------- */
  var GVR = R.GOVERNORS;
  function focusRow(c) {
    var F = R.FOCUS, cur = c.focus || 'none', wait = c.focusAt != null && cur !== 'none' ? Math.max(0, F.wait - (E.S.turn - c.focusAt)) : 0;
    return '<div class="row" style="margin-top:6px;font-size:14px;align-items:flex-start"><span>Focus</span><span class="seg focusseg">' + Object.keys(F).filter(function (k) { return F[k] && F[k].name; }).map(function (k) {
      return '<button data-focus="' + k + '"' + (k === cur ? ' class="on"' : '') + ' title="' + esc(F[k].desc) + '">' + esc(F[k].name) + '</button>'; }).join('') + '</span></div>' +
      '<div style="font-size:12.5px;color:var(--mute);text-align:right">' + esc(F[cur].desc) + (wait ? ' Can change in ' + wait + ' turns.' : '') + '</div>';
  }
  function corpRow(c) {
    var here = E.corpsIn(c), can = E.corpFoundable(me), h = '';
    if (!here.length && !can.length) return '';
    h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Corporations</span><span class="num">' + (here.length ? here.map(function (k) { return esc(k.name) + (k.hq === c.id ? ' (headquarters, ' + k.br.length + ' branches, +' + (k.lastGold || 0) + ' gold)' : ' (branch, +' + R.CORP.host + ' trade)'); }).join('; ') : '<span style="color:var(--mute)">none</span>') + '</span></div>';
    if (can.length && here.length < R.CORP.perCity) h += '<div class="row" style="font-size:13.5px"><span style="color:var(--mute)">Found a corporation here on a resource you hold</span><span style="display:flex;gap:6px"><select id="cCorpR">' + can.map(function (r) { return '<option value="' + r + '">' + esc(R.SPECIALS[r].name) + '</option>'; }).join('') + '</select><button class="btn" id="cCorp" style="min-height:32px"' + (myCiv().gold < R.CORP.cost ? ' disabled' : '') + '>Found (' + R.CORP.cost + ' gold)</button></span></div>';
    return h;
  }
  function loyRow(c) {
    var L = E.loyalty(c), v = Math.round(c.loy == null ? 100 : c.loy), col = v < 30 ? '#ff8a70' : v < 60 ? '#f0b040' : 'var(--food)';
    var tip = L.parts.map(function (q) { return (q.v > 0 ? '+' : '') + q.v + ' ' + q.x; }).join('\n');
    return '<div class="row" style="margin-top:6px;font-size:14px" title="' + esc(tip) + '"><span>Loyalty</span><span class="num" style="color:' + col + ';cursor:help">' + v + ' / 100 (' + (L.v >= 0 ? '+' : '') + L.v + ' a turn)</span></div>' +
      '<div style="font-size:12.5px;color:var(--mute);margin-top:2px;display:flex;flex-wrap:wrap;column-gap:10px;white-space:normal">' + L.parts.map(function (q) { return '<span style="white-space:nowrap"><b style="color:' + (q.v > 0 ? 'var(--food)' : q.v < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (q.v > 0 ? '+' : '') + q.v + '</b> ' + esc(q.x) + '</span>'; }).join('') + (v < 100 ? '<span>At 0 the city rebels.</span>' : '') + '</div>';
  }
  function govRow(c) {
    var k = E.gvrAt(c), cv = myCiv(), g = k ? cv.gvr[k] : null;
    var txt = k ? '<b style="color:' + GVR[k].color + '">' + GVR[k].icon + ' ' + esc(GVR[k].name) + '</b>' + (g.at > E.S.turn ? ' <span style="color:var(--mute)">(settling in: ' + (g.at - E.S.turn) + ' turns)</span>' : '') : '<span style="color:var(--mute)">none</span>';
    return '<div class="row" style="margin-top:6px;font-size:14px"><span>Governor</span><span style="display:flex;gap:6px;align-items:center">' + txt + '<button class="btn" id="cGov" style="min-height:32px">Governors' + ((cv.gtitles || 0) > 0 ? ' (' + cv.gtitles + ' title' + (cv.gtitles > 1 ? 's' : '') + ')' : '') + '</button></span></div>';
  }
  function openGovernors(city, msg) {
    var cv = myCiv();
    function render() {
      var cs = E.citiesOf(me), t = cv.gtitles || 0;
      var h = msg ? '<p style="font-size:15px;margin:0 0 10px;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>' : '';
      h += '<p style="margin:0 0 10px;font-size:14.5px">Governor titles to spend: <b style="color:var(--gold)">' + t + '</b>. Spend one to appoint a governor or to give one a promotion. You earn titles from ' + R.GOV_TITLE_TECHS.length + ' technologies (' + esc(R.GOV_TITLE_TECHS.map(function (k) { return E.TECH[k].name; }).join(', ')) + ') and from every golden or heroic age. A governor needs ' + R.GOV_ESTABLISH + ' turns to settle into a new city; once there it adds +' + R.LOYALTY.governor + ' loyalty a turn.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">';
      Object.keys(GVR).forEach(function (k) {
        var G = GVR[k], g = (cv.gvr || {})[k], c = g && g.c >= 0 ? E.cityById(g.c) : null;
        h += '<div class="opt' + (g ? ' on' : '') + '" style="flex-direction:column;align-items:stretch;gap:6px"><span><b style="font-size:16px"><span style="color:' + G.color + '">' + G.icon + '</span> ' + esc(G.name) + '</b> <span style="color:var(--mute);font-size:13px">' + esc(G.role) + '</span><small>' + esc(G.base) + '</small></span>';
        h += '<div style="font-size:13.5px">' + (g ? (c ? 'Serves in <b>' + esc(c.name) + '</b>' + (g.at > E.S.turn ? ' (settling in, ' + (g.at - E.S.turn) + ' turns)' : '') : '<span style="color:#f0b050">Not assigned to a city</span>') : '<span style="color:var(--mute)">Not appointed</span>') + '</div>';
        h += '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select data-gc="' + k + '" style="max-width:150px">' + cs.map(function (x) { return '<option value="' + x.id + '"' + ((city ? x.id === city.id : c ? x.id === c.id : x.b.palace) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
          '<button class="btn' + (g ? '' : ' primary') + '" data-ga="' + k + '"' + (!g && t < 1 ? ' disabled title="Needs a governor title"' : '') + '>' + (g ? (c ? 'Move' : 'Assign') : 'Appoint (1 title)') + '</button></div>';
        h += '<div style="display:flex;flex-direction:column;gap:4px">' + Object.keys(G.titles).map(function (tk) {
          var T0 = G.titles[tk], has = g && g.t.indexOf(tk) >= 0;
          return '<div style="display:flex;gap:8px;align-items:center;font-size:13px">' + (has ? '<b style="color:var(--gold);min-width:16px">✓</b>' : '<button class="btn" style="min-height:26px;padding:0 8px;font-size:12.5px" data-gp="' + k + ':' + tk + '"' + (!g || t < 1 ? ' disabled' : '') + '>+</button>') + '<span><b>' + esc(T0.name) + '</b> <span style="color:var(--mute)">' + esc(T0.desc) + '</span></span></div>';
        }).join('') + '</div></div>';
      });
      h += '</div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-ga]').forEach(function (b) { b.onclick = function () {
        var k = b.dataset.ga, sel0 = $('mbody').querySelector('[data-gc="' + k + '"]'), r = E.appointGov(me, k, +sel0.value);
        msg = r.err ? esc(r.err) : esc(GVR[k].name) + ' sets out for ' + esc(E.cityById(+sel0.value).name) + ', and will be settled in ' + R.GOV_ESTABLISH + ' turns.';
        renderTop(); dirty = true; render();
      }; });
      $('mbody').querySelectorAll('[data-gp]').forEach(function (b) { b.onclick = function () {
        var p = b.dataset.gp.split(':'), r = E.promoteGov(me, p[0], p[1]);
        msg = r.err ? esc(r.err) : esc(GVR[p[0]].name) + ' learns ' + esc(GVR[p[0]].titles[p[1]].name) + '.';
        renderTop(); render();
      }; });
    }
    showModal('Governors', ''); render();
  }

  /* ---------- experience and promotions ---------- */
  function xpLine(u) {
    if (U[u.type].type === 'ggeneral' || u.type === 'ggeneral') return '<p style="color:var(--gold)">Land units within ' + R.GG.auraR + ' tiles: +' + Math.round(R.GG.aura * 100) + '% attack and defence, +' + R.XP.gg + ' XP per fight.</p>';
    if (!E.unitDom(u) || !E.isMil(u)) return '';
    var nx = E.nextXp(u), lv = E.unitLevel(u), pr = (u.pr || []).map(function (p) { return R.PROMOS[p].name; });
    var h = '<p style="font-size:13.5px">Level ' + lv + ' \u00b7 XP ' + (u.xp || 0) + (nx ? '/' + nx : '') + (pr.length ? ' \u00b7 <span style="color:var(--gold)">' + esc(pr.join(', ')) + '</span>' : '') + '</p>';
    if (E.ggNear(u)) h += '<p style="font-size:13px;color:var(--gold)">Led by a Great General: +' + Math.round(R.GG.aura * 100) + '%</p>';
    return h;
  }
  function promoModal(u) {
    function render() {
      var ch = E.promoChoices(u), n = E.promoPending(u);
      var h = '<p style="font-size:15.5px;margin-top:0">' + esc(U[u.type].name) + ' has reached level ' + E.unitLevel(u) + '. Choose ' + (n > 1 ? n + ' promotions' : 'a promotion') + '; it also heals the unit a little. Promotions stay with the unit when it is upgraded.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">' + ch.map(function (p) {
        var P = R.PROMOS[p];
        return '<div class="opt" data-pr="' + p + '" style="cursor:pointer"><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (P.req ? '<small style="color:var(--mute)">After ' + esc(P.req.map(function (r) { return R.PROMOS[r].name; }).join(' or ')) + '</small>' : '') + '</span></div>';
      }).join('') + '</div>';
      if ((u.pr || []).length) h += '<p style="font-size:13.5px;color:var(--mute)">Already has: ' + esc(u.pr.map(function (p) { return R.PROMOS[p].name; }).join(', ')) + '.</p>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () {
        var r = E.promote(u, b.dataset.pr); if (r.err) { toast(r.err, 'alert'); return; }
        if (window.Sound) Sound.play('promote');
        if (E.promoPending(u)) render(); else { closeModal(); renderPanel(); dirty = true; }
      }; });
    }
    showModal('Promotion', ''); render();
  }

  /* ---------- unit panel ---------- */
  function renderPanel() {
    renderGroups();
    var p = $('panel'), u = sel && E.unitById(sel.id) ? sel : null;
    if (!started) return;
    var h = '';
    if (u) {
      var ut = U[u.type], here = E.unitsAt(u.x, u.y).filter(function (v) { return v.civ === me; });
      var status = u.heal ? 'Healing until full strength' : u.guard ? 'On guard (wakes if enemies come)' : u.explore ? 'Exploring automatically' : u.sentry ? 'On sentry duty' : u.auto ? 'Working automatically' : u.job ? 'Building ' + R.IMPROVE[u.job].name.toLowerCase() + ' \u00b7 ' + E.jobLeft(u) + ' turn' + (E.jobLeft(u) > 1 ? 's' : '') + ' left' :
        u.on ? 'Aboard ship' : u.fort ? 'Fortified' : u.path ? 'On the march' : u.mv > 0 ? fmtMv(u.mv) + ' of ' + ut.m + ' moves left' : 'No moves left';
      if (E.isShip(u) && ut.cap) status += ' \u00b7 cargo ' + E.cargoOf(u).filter(function (v) { return !E.isAir(v); }).length + '/' + ut.cap;
      if (ut.aircap) status += ' \u00b7 aircraft ' + E.cargoOf(u).filter(E.isAir).length + '/' + ut.aircap;
      if (ut.fuel) status += ' \u00b7 ' + (E.canRefuel(u) ? 'refuelled' : '<b style="color:' + (u.fl <= 1 ? '#ff8a70' : 'var(--gold)') + '">must land ' + (u.fl <= 1 ? 'this turn' : 'within ' + u.fl + ' turns') + '</b>');
      var ucl = E.unitClass(u.type), rng = E.rangeOf(u);
      if (multi.length > 1) h += '<div style="font-size:14px;margin-bottom:8px;padding:6px 9px;border-radius:9px;background:#28322d;border:1px solid var(--gold)"><b>' + multi.length + ' units selected.</b> Click or right-click a destination to send them all. Shift-click units to add or remove; Esc clears.</div>';
      h += '<div class="ucard"><canvas id="ucv" width="128" height="128"></canvas><div><h3>' + (u.nick ? '\u201c' + esc(u.nick) + '\u201d ' : '') + esc(E.corpsName(u)) + (u.vet ? ' <span style="color:#ffd34d">★</span>' : '') + (ucl !== 'civilian' ? ' <span style="font:600 12px var(--sans,sans-serif);color:var(--mute);text-transform:capitalize">' + ucl + (rng ? ', range ' + rng : '') + '</span>' : '') + '</h3>' +
        '<p>Attack ' + +(ut.a * E.corpsMul(u)).toFixed(1) + ' · Defence ' + +(ut.d * E.corpsMul(u)).toFixed(1) + ' · Moves ' + ut.m + (ut.civ ? ' · <span style="color:var(--gold)">unique</span>' : '') + '</p><p>Health ' + u.hp + '/10 · ' + status + '</p>' + (u.trait && R.GGT[u.trait] ? '<p style="color:var(--gold)">' + esc(R.GGT[u.trait].desc) + ' \u00b7 age ' + E.generalAge(u) + ' \u00b7 ' + (u.wins || 0) + ' battle' + (u.wins === 1 ? '' : 's') + (u.retire ? ' \u00b7 retires in about ' + Math.max(1, u.retire - E.S.turn) + ' turns' : '') + '</p>' : '') + (u.nosup ? '<p style="color:#f07a5a">Out of supply: loses 1 health a turn and cannot heal. Bring it within ' + E.SUPPLY + ' tiles of your cities, or near a Great General.</p>' : '') + xpLine(u) + '</div></div>';
      if (E.isShip(u) && u.voy) { var vg = E.voyageOf(u); if (vg.n >= 2) h += '<p class="voy" title="A ship that sails through every slice of the world\u2019s longitude and comes home to one of your cities has ' + (vg.round ? 'sailed round the world' : 'crossed the world and come back') + '.">Voyage: ' + vg.n + ' of ' + vg.of + ' slices of the world' + (vg.n >= vg.of ? ' \u00b7 <b style="color:var(--gold)">now sail home to one of your cities</b>' : '') + '</p>'; }
      h += '<div class="acts">';
      if (E.promoPending(u)) h += '<button class="btn primary" data-act="promote" title="This unit has earned a promotion">Promote \u2191</button>';
      if (ut.kind === 'diplomat' && E.opt('spy')) { var oc = E.cityAt(u.x, u.y); if (oc && oc.civ === me && !E.agentsOf(me).some(function (a) { return a.city === oc.id; })) h += '<button class="btn" data-act="counter" title="Stay in ' + esc(oc.name) + ' to catch enemy agents in nearby cities">Station as counter-agent</button>'; }
      var plk = E.pillageTarget(u); if (plk) h += '<button class="btn" data-act="pillage" title="Wreck the ' + esc(E.pillageName(plk)) + ' here: gold for you, 3 health back, and a grievance from the owner.">Pillage ' + esc(E.pillageName(plk)) + '</button>';
      if (ut.boat) { var bw = E.canBuildBoats(u); h += !bw ? '<button class="btn primary" data-act="boats" title="Build fishing boats here: ' + esc(boatText(E.tile(u.x, u.y).sp)) + '. The Work Boat is used up.">Build fishing boats</button>' : '<span style="font-size:13px;color:var(--mute)">Sail to a sea resource inside your borders to build fishing boats.</span>'; }
      if (E.isShip(u)) {
        if (E.wreckAt(u.x, u.y)) { var sb = E.salvageBlock(u); h += '<button class="btn primary" data-act="salvage"' + (sb ? ' disabled title="' + esc(sb) + '"' : ' title="Send divers down: gold, and perhaps a treasure for a museum"') + '>Salvage the wreck</button>'; }
        if (ut.a && E.unitLevel(u) >= R.MSHIP.lvl) { var mb = E.museumBlock(u); h += '<button class="btn" data-act="mship"' + (mb ? ' disabled title="' + esc(mb) + '"' : ' title="Lay this famous ship up in the harbour as a museum: +' + R.MSHIP.cul + ' culture and +' + R.MSHIP.tour + ' tourism for ever"') + '>Make a museum ship</button>'; }
      }
      if (ut.kind === 'archaeologist') { var dg = E.digAt(u.x, u.y); h += dg ? '<button class="btn primary" data-act="excavate" title="Dig up an Artifact for one of your cities with room">Excavate</button>' : '<span style="font-size:13px;color:var(--mute);align-self:center">Move onto a dig site (\u26cf on the map) to excavate \u00b7 ' + (u.digs == null ? ut.digs : u.digs) + ' digs left</span>'; }
      if (ut.kind === 'settler') { var why = E.canFound(u); h += '<button class="btn primary" data-act="found"' + (why ? ' disabled title="' + esc(why) + '"' : '') + '>Found city<kbd>B</kbd></button>'; }
      if (ut.kind === 'worker') {
        if (u.auto) h += '<button class="btn primary" data-act="stopauto">Stop automating' + (u.gentle ? ' (gentle)' : '') + '</button>';
        else if (u.roadTo) h += '<button class="btn primary" data-act="stoproad">Stop the road to ' + esc((E.cityById(u.roadTo) || {}).name || '?') + '</button>';
        else {
          var tl0 = E.tile(u.x, u.y), jobs = [tl0.road && E.knows(myCiv(), 'railroad') ? 'rail' : 'road', 'farm', 'mine'];
          ['clean', 'clear', 'transform', 'polder', 'plant', 'park', 'tunnel', 'resort', 'fortress', 'airbase'].forEach(function (k) { if (!E.canImprove(u, k)) jobs.push(k); });
          jobs.forEach(function (k) { var I = R.IMPROVE[k], why = E.canImprove(u, k); h += '<button class="btn' + (u.job === k ? ' primary' : '') + '" data-act="' + k + '"' + (why ? ' disabled title="' + esc(why) + '"' : ' title="' + esc(E.tile(u.x, u.y).ruin === k ? 'Repair the pillaged ' + I.name.toLowerCase() + ': a third of the usual time.' : I.desc) + '"') + '>' + (E.tile(u.x, u.y).ruin === k ? 'Repair ' + I.name.toLowerCase() : I.name) + (I.key ? '<kbd>' + I.key + '</kbd>' : '') + '</button>'; });
          h += '<button class="btn" data-act="auto" title="Let the worker improve your land on its own">Auto<kbd>U</kbd></button>';
          h += '<button class="btn" data-act="autogentle" title="Work on its own, but never fell forests or change land you improved yourself">Auto (leave my work)</button>';
          h += '<button class="btn" data-act="autoprefs" title="How automated workers and explorers behave">Automation settings\u2026</button>';
          h += '<button class="btn" data-act="roadto" title="Lay a road all the way to one of your cities">Road to\u2026</button>';
          if (u.job) h += '<button class="btn" data-act="stopjob">Stop work</button>';
        }
      }
      if (!E.isShip(u) && !E.isAir(u) && !u.on && E.shipWithRoom(me, u.x, u.y)) h += '<button class="btn" data-act="board">Board ship<kbd>L</kbd></button>';
      var upTo = E.upgradeOf(u), upC = E.cityAt(u.x, u.y);
      var alC = E.cityAt(u.x, u.y);
      if (alC && alC.civ === me && alC.b.airport && !E.isShip(u) && !E.isAir(u) && E.airliftTargets) { var whyA = E.canAirlift(u), tg = whyA ? [] : E.airliftTargets(u); h += '<button class="btn" data-act="airlift"' + (whyA || !tg.length ? ' disabled title="' + esc(whyA || 'You need a second city with an Airport.') + '"' : ' title="Fly this unit to another of your cities with an Airport"') + '>Airlift\u2026</button>'; }
      if (upTo && upC && upC.civ === me) { var whyU = E.canUpgrade(u); h += '<button class="btn" data-act="upgrade"' + (whyU ? ' disabled title="' + esc(whyU) + '"' : ' title="Become ' + esc(U[upTo].name) + '"') + '>Upgrade to ' + esc(U[upTo].name) + ' (' + E.upgradeCost(u) + 'g)</button>'; var upl = E.upgradePlan(me, u.type); if (upl.units.length > 1) h += '<button class="btn" data-act="upgradeall" title="Upgrade every ' + esc(U[u.type].name) + ' standing in your cities (' + upl.units.length + ' units) for ' + upl.cost + ' gold in all' + (myCiv().gold < upl.cost ? '; you can afford some of them' : '') + '">Upgrade all ' + upl.units.length + ' (' + upl.cost + 'g)</button>'; }
      if (u.on && !E.isWater(u.x, u.y)) h += '<button class="btn" data-act="unload">Disembark<kbd>L</kbd></button>';
      if (ut.kind === 'great' || ut.admiral) {
        E.greatActs(u).forEach(function (k) { var ga = E.GREAT_ACT[k]; h += '<button class="btn' + (k !== 'golden' ? ' primary' : '') + '" data-act="gp:' + k + '" title="' + esc(ga[1]) + '">' + esc(ga[0]) + '</button>'; });
      }
      if (ut.kind === 'caravan') {
        h += '<button class="btn" data-act="routes" title="Every trade route this caravan could open, best first">Find a route</button>';
        var hc = E.cityAt(u.x, u.y);
        if (hc && hc.civ === me) {
          var why2 = E.canRoute(u, hc);
          h += '<button class="btn primary" data-act="route"' + (why2 ? ' disabled title="' + esc(why2) + '"' : '') + '>Trade route</button>';
          if (B[hc.build] && B[hc.build].wonder) h += '<button class="btn" data-act="wonder">Help build ' + esc(B[hc.build].name) + '</button>';
        }
      }
      if (ut.kind === 'missionary' && u.rel != null && E.S.rels[u.rel]) {
        h += '<div style="font-size:13.5px;margin:2px 0 6px;color:var(--mute)">Preaches ' + esc(E.S.rels[u.rel].name) + ' \u00b7 ' + (u.ch || 2) + ' sermon' + ((u.ch || 2) === 1 ? '' : 's') + ' left. Stand next to a city (or in your own) to preach.</div>';
        E.spreadTargets(u).forEach(function (tc) { h += '<button class="btn primary" data-act="preach:' + tc.id + '">Preach in ' + esc(tc.name) + '</button>'; });
      }
      var giftTo = E.giftUnitTo(u);
      if (giftTo != null) h += '<button class="btn" data-act="giftunit" title="Hand these ' + esc(ut.name) + ' over to ' + esc(E.civ(giftTo).name) + ' for +' + E.unitGiftValue(u) + ' influence">Give to ' + esc(E.civ(giftTo).name) + '</button>';
      var sameTile = E.unitsAt(u.x, u.y).filter(function (v) { return v.civ === me && !v.on && E.isShip(v) === E.isShip(u); });
      if (sameTile.length > 1) h += '<button class="btn' + (group ? ' primary' : '') + '" data-act="group" title="Move every unit on this tile together">' + (group ? 'Moving as group' : 'Group move') + '<kbd>K</kbd></button>';
      h += u.sentry ? '<button class="btn" data-act="wake">Wake</button>' : '<button class="btn" data-act="sentry" title="Wait until an enemy comes near">Sentry<kbd>S</kbd></button>';
      if (u.hp < 10 && !u.heal) h += '<button class="btn" data-act="heal" title="Rest (fortified if it can) until fully healed, then wait for orders">Heal<kbd>\u21e7F</kbd></button>';
      if (ut.a > 0 && ut.kind !== 'air' && !u.guard) h += '<button class="btn" data-act="guard" title="Fortify, and wake up when enemies come near">Guard<kbd>\u21e7S</kbd></button>';
      if ((ut.kind === 'explorer' || (ut.a > 0 && ut.kind !== 'air' && ut.kind !== 'siege')) && !u.explore) h += '<button class="btn" data-act="explore" title="Explore unseen land (or sea) on its own, turn after turn">Explore<kbd>\u21e7E</kbd></button>';
      if (ut.kind === 'explorer') h += '<button class="btn" data-act="autoprefs" title="How automated workers and explorers behave">Automation settings\u2026</button>';
      if (u.explore || u.heal || u.guard) h += '<button class="btn primary" data-act="wake">Wake</button>';
      if (canUndo()) h += '<button class="btn" data-act="undo" title="Take back your moves this turn, newest first (each only if it revealed nothing and nothing happened)">Undo move' + (undoStack.length > 1 ? ' (' + undoStack.length + ')' : '') + '<kbd>Ctrl Z</kbd></button>';
      if (ut.a > 0 && ut.kind !== 'air') h += u.fort ? '<button class="btn" data-act="wake">Wake<kbd>F</kbd></button>' : '<button class="btn" data-act="fort">Fortify<kbd>F</kbd></button>';
      if (ut.kind === 'missile') h += '<button class="btn primary" data-act="launch"' + (E.nukeBanned() ? ' disabled title="The World Congress has banned nuclear weapons"' : ' title="Choose a target within ' + (ut.range || 12) + ' tiles"') + '>\u2622 Launch</button>';
      h += '<button class="btn" data-act="skip">Skip<kbd>Space</kbd></button><button class="btn" data-act="goto">Go to<kbd>G</kbd></button>' + (E.isMil(u) && !E.isShip(u) && !E.isAir(u) && (u.corps | 0) < 2 && myCiv().techs.feudalism ? (function () { var cm = E.corpsMate(u), nm = (u.corps | 0) ? 'army' : 'corps'; return '<button class="btn" data-act="corps"' + (cm.err ? ' disabled' : '') + ' title="' + esc(cm.err || 'Join the other ' + ut.name + ' here into one ' + nm + ': ' + ((u.corps | 0) ? '+55%' : '+30%') + ' strength, one unit on the map') + '">Form ' + nm + '</button>'; })() : '') + '<button class="btn" data-act="name" title="Give this unit a name of its own">Name</button><button class="btn" data-act="disband">Disband</button></div>';
      if (ut.kind === 'settler' && E.canFound(u)) h += '<div id="tileinfo" style="margin-top:6px">' + esc(E.canFound(u)) + '</div>';
      if (u.on && E.isWater(u.x, u.y)) h += '<div id="tileinfo" style="margin-top:6px">Aboard ship. Move onto a neighbouring land tile to go ashore.</div>';
      if (here.length > 1) {
        h += '<div class="stack">' + here.map(function (v) { return '<button class="chip' + (v === u ? ' on' : '') + '" data-unit="' + v.id + '">' + esc(U[v.type].name) + (v.on ? ' \u00b7 aboard' : v.job ? ' \u00b7 working' : v.fort ? ' \u00b7 F' : '') + '</button>'; }).join('') + '</div>';
      }
    } else {
      h += '<div style="font-size:14px;color:var(--mute)">' + (E.unitsOf(me).some(needsOrders) ? 'Click a unit or city. <b style="color:var(--ink)">N</b> selects the next unit.' : 'All units have orders. Press <b style="color:var(--ink)">End turn</b> when ready.') + '</div>';
    }
    h += '<div id="tileinfo"></div>';
    p.innerHTML = h;
    if (u) Render.paintUnit($('ucv'), u.type, myCiv().color);
    renderTileInfo(hover || info || (u ? [u.x, u.y] : null));
  }
  var DIG_KIND = { battle: 'a battlefield', ruins: 'the ruins of a city', camp: 'an old barbarian camp', village: 'an abandoned village', ancient: 'remains from before history' };
  function renderTileInfo(t) {
    var el = $('tileinfo'); if (!el) return;
    if (!t || !E.inb(t[0], t[1]) || !myCiv().explored[idx(t[0], t[1])]) { el.innerHTML = ''; return; }
    var tl = E.tile(t[0], t[1]), tt = R.TERRAIN[tl.t], y = E.tileYield(t[0], t[1], null, me), ow = E.tileOwner(t[0], t[1]);
    var spv = E.spSeen(tl, me), spk = spv && R.SPECIALS[spv].kind, spTxt = '';
    if (spv) {
      spTxt = ' with <b>' + R.SPECIALS[spv].name + '</b>';
      if (R.BOATS[spv] && E.isWater(t[0], t[1])) spTxt += tl.boats ? ' and fishing boats' : (ow === me ? ' <span style="color:var(--mute)">(a Work Boat could add ' + esc(boatText(spv)) + ')</span>' : '');
      if (spk !== 'food') {
        var hookd = tl.road || tl.mine || tl.farm || E.cityAt(t[0], t[1]) || E.isWater(t[0], t[1]);
        spTxt += ' <span style="color:' + (spk === 'luxury' ? '#e0a0d8' : '#9ec7ff') + '">(' + spk + (ow === me ? (hookd ? ', connected' : ', not connected: build a road or mine') : '') + ')</span>';
      }
    }
    var s = '<b>' + tt.name + '</b>' + spTxt +
      ' · <span class="y-f">' + y.f + ' food</span> <span class="y-p">' + y.p + ' shields</span> <span class="y-t">' + y.t + ' trade</span>';
    if (tt.water && tl.deep) s += ' · deep ocean';
    if (!tt.water) s += ' · move ' + tt.move + (tt.def > 1 ? ', defence +' + Math.round((tt.def - 1) * 100) + '%' : '');
    var imp = ['rail', 'farm', 'mine', 'tunnel', 'resort', 'fortress', 'airbase'].filter(function (k) { return tl[k]; }).map(function (k) { return R.IMPROVE[k].name; });
    if (tl.road && !tl.rail) imp.unshift('Road');
    if (tl.wk) imp.push('A shipwreck lies here' + (E.knows(myCiv(), R.WRECK.tech) ? ' (a ship can salvage it)' : ' (salvage needs ' + E.TECH[R.WRECK.tech].name + ')'));
    if (tl.ruin && R.IMPROVE[tl.ruin]) imp.push('Pillaged ' + R.IMPROVE[tl.ruin].name.toLowerCase() + ' (a worker can repair it quickly)');
    if (tl.river) imp.unshift('River (+1 trade, +25% defence)');
    if (imp.length) s += ' \u00b7 <b>' + imp.join(', ') + '</b>';
    var dg = E.canSeeDigs(me) && E.digAt(t[0], t[1]);
    if (dg) s += ' \u00b7 <b style="color:#e0c08a">\u26cf Dig site: ' + esc(DIG_KIND[dg.k] || 'old remains') + (dg.k !== 'ancient' ? ' (' + esc(E.yearOf(dg.t)) + ')' : '') + '</b>';
    if (tl.pol) s += ' \u00b7 <b style="color:#d9a45a">Polluted (half output)</b>';
    if (tl.camp) s += ' \u00b7 <b style="color:#ff8a70">Barbarian camp</b> (raiders come from here; clear it for gold)';
    if (tl.nw) s = '<b style="color:#ffd34d">' + esc(R.NATURAL[tl.nw].name) + '</b> \u00b7 natural wonder: ' + nwYieldText(R.NATURAL[tl.nw]) + '<br>' + s;
    if (tl.jp) s += ' \u00b7 ' + R.IMPROVE[tl.jp.k].name.toLowerCase() + ' under way';
    var rts = E.routeTiles()[E.idx(t[0], t[1])];
    if (rts) s += ' \u00b7 <span style="color:var(--gold)">Trade route ' + rts.map(function (r) { return esc(r.a.name) + '\u2013' + esc(r.b.name); }).join(', ') + '</span>';
    if (tl.dk) s += ' \u00b7 <b style="color:' + R.DISTRICTS[tl.dk].color + '">' + esc(R.DISTRICTS[tl.dk].name) + '</b>' + (E.cityById(tl.dc) ? ' of ' + esc(E.cityById(tl.dc).name) : '');
    if (tl.low && E.climateStage() >= 1) s += ' \u00b7 <span style="color:#7fc4e8">Coastal lowland: the sea reaches it at climate stage ' + E.floodStage(tl.low) + '</span>';
    if (ow >= 0) s += ' \u00b7 ' + esc(E.civ(ow).name) + ' land';
    var wt = whoTip(t[0], t[1]); if (wt && wt.indexOf('city') < 0) s += ' \u00b7 <b>' + esc(wt) + '</b>';
    el.innerHTML = s;
  }
  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (b) { act(b.dataset.act); return; }
    var c = e.target.closest('[data-unit]'); if (c) select(E.unitById(+c.dataset.unit));
  });
  function act(a) {
    var u = sel; if (!u || inputLock || !E.unitById(u.id)) return;
    if (a === 'found') {
      var r = E.foundCity(u); if (r.err) { toast(r.err, 'alert'); return; }
      sel = null; afterAction();
      var nc = E.cityAt(u.x, u.y);
      if (nc) {
        var tp = startFromTemplate(nc);
        nc.pick = 0; nc.justFounded = 1; nc.tplStart = tp ? tp.name : null;
        if (tp) toast(nc.name + ' starts with your \u201c' + tp.name + '\u201d template: ' + E.itemName(nc.build) + (nc.queue.length ? ', then ' + nc.queue.length + ' more' : '') + '.', 'good', { x: nc.x, y: nc.y, city: nc.id });
        openCity(nc);
      }
      return;
    }
    if (a === 'fort') { u.fort = 1; u.path = null; afterAction(); return; }
    if (a === 'wake') { u.fort = 0; u.sentry = 0; u.heal = 0; u.guard = 0; u.explore = 0; renderPanel(); return; }
    if (a === 'heal') { if (u.hp >= 10) { toast('This unit is already at full strength.'); return; } u.heal = 1; u.fort = 1; u.sentry = 0; u.path = null; u.explore = 0; afterAction(); return; }
    if (a === 'guard') { if (!U[u.type].a) return; u.guard = 1; u.fort = 1; u.sentry = 0; u.path = null; u.explore = 0; afterAction(); return; }
    if (a === 'explore') { u.explore = 1; u.fort = 0; u.sentry = 0; u.heal = 0; u.guard = 0; E.exploreStep(u); updateVis(); if (!u.explore) toast('Nothing left to explore that this unit can reach.'); afterAction(); return; }
    if (a === 'undo') { undoMove(); return; }
    if (a === 'skip') { skipped[u.id] = 1; nextUnit(); return; }
    if (R.IMPROVE[a]) { var j = E.startJob(u, a); if (j.err) { toast(j.err, 'alert'); return; } afterAction(); return; }
    if (a.indexOf('preach:') === 0) {
      var pc = E.cityById(+a.slice(7)), pr = pc ? E.spreadReligion(u, pc) : { err: 'No city.' };
      if (pr.err) toast(pr.err, 'alert'); else toast(pr.converted ? pc.name + ' now follows ' + pr.name + '!' : 'Your preaching moves the people of ' + pc.name + ' toward ' + pr.name + '.', 'good');
      if (!E.unitById(u.id)) sel = null; flushEvents(); renderTop(); afterAction(); return;
    }
    if (a === 'promote') { promoModal(u); return; }
    if (a === 'gp:found') { foundModal(u); return; }
    if (a === 'gp:enhance') { enhanceModal(u); return; }
    if (a === 'gp:spread') {
      var tg = E.spreadTargets(u);
      if (tg.length === 1) { var sr = E.spreadReligion(u, tg[0]); toast(sr.err || (sr.converted ? tg[0].name + ' now follows ' + sr.name + '!' : 'The prophet preaches in ' + tg[0].name + '.'), sr.err ? 'alert' : 'good'); sel = null; afterAction(); return; }
      showModal('Where should the prophet preach?', '<div class="go">' + tg.map(function (k) { return '<button class="btn" data-sp="' + k.id + '">' + esc(k.name) + '</button>'; }).join('') + '</div>');
      $('mbody').querySelectorAll('[data-sp]').forEach(function (b) { b.onclick = function () { var k = E.cityById(+b.dataset.sp), sr2 = E.spreadReligion(u, k); closeModal(); toast(sr2.err || k.name + (sr2.converted ? ' now follows ' + sr2.name + '!' : ' hears the prophet.'), sr2.err ? 'alert' : 'good'); sel = null; afterAction(); }; });
      return;
    }
    if (a.indexOf('gp:') === 0) { var gr = E.greatAct(u, a.slice(3)); if (gr.err) { toast(gr.err, 'alert'); return; } toast(gr.text, 'good'); sel = null; flushEvents(); renderTop(); afterAction(); return; }
    if (a === 'airlift') {
      var tg2 = E.airliftTargets(u);
      showModal('Airlift ' + unitName(u), '<p style="margin-top:0">Fly to one of your cities with an Airport. The unit cannot move again this turn.</p>' + tg2.map(function (c) { return '<button class="btn" style="margin:3px" data-alto="' + c.id + '">' + esc(c.name) + ' <span style="color:var(--mute)">(' + E.dist(c.x, c.y, u.x, u.y) + ' tiles)</span></button>'; }).join(''));
      $('mbody').querySelectorAll('[data-alto]').forEach(function (b) { b.onclick = function () { var r0 = E.airlift(u, +b.dataset.alto); closeModal(); if (r0.err) { toast(r0.err, 'alert'); return; } Sound.play('move'); toast(unitName(u) + ' flew from ' + r0.from + ' to ' + r0.to + '.', 'good'); centerOn(u.x, u.y); updateVis(); renderPanel(); dirty = true; }; });
      return;
    }
    if (a === 'upgradeall') { var ua = E.upgradeAll(me, u.type); if (ua.err) { toast(ua.err, 'alert'); return; } toast('Upgraded ' + ua.n + (ua.n < ua.of ? ' of ' + ua.of : '') + ' units to ' + U[ua.to].name + ' for ' + ua.cost + ' gold' + (ua.n < ua.of ? ' (the gold ran out)' : '') + '.', 'good'); renderTop(); afterAction(); return; }
    if (a === 'upgrade') { var ug = E.upgrade(u); if (ug.err) { toast(ug.err, 'alert'); return; } toast('Upgraded to ' + U[ug.to].name + ' for ' + ug.cost + ' gold.', 'good'); renderTop(); afterAction(); return; }
    if (a === 'auto') { if (U[u.type].kind !== 'worker') return; u.auto = 1; u.gentle = 0; u.job = null; u.roadTo = null; AI.workerTurn(u); afterAction(); return; }
    if (a === 'autoprefs') { openAutoPrefs(); return; }
    if (a === 'stopauto') { u.auto = 0; u.gentle = 0; u.wt = null; renderPanel(); return; }
    if (a === 'stopjob') { u.job = null; renderPanel(); return; }
    if (a === 'sentry') { u.sentry = 1; u.fort = 0; u.heal = 0; u.guard = 0; u.explore = 0; u.path = null; afterAction(); return; }
    if (a === 'group') { group = !group; renderPanel(); return; }
    if (a === 'route') { var rr = E.establishRoute(u, E.cityAt(u.x, u.y)); if (rr.err) { toast(rr.err, 'alert'); return; } sel = null; afterAction(); return; }
    if (a === 'wonder') { var hw = E.helpWonder(u, E.cityAt(u.x, u.y)); if (hw.err) { toast(hw.err, 'alert'); return; } sel = null; afterAction(); return; }
    if (a === 'board') { var bd = E.board(u); if (bd.err) { toast(bd.err, 'alert'); return; } toast(U[u.type].name + ' boarded the ' + U[bd.ship.type].name + '.'); afterAction(); return; }
    if (a === 'unload') { var ud = E.unload(u); if (ud.err) { toast(ud.err, 'alert'); return; } renderPanel(); dirty = true; return; }
    if (a === 'goto') { gotoMode = true; toast('Choose a destination on the map.'); return; }
    if (a === 'counter') {
      var occ = E.cityAt(u.x, u.y), sr = occ && E.stationAgent(u, occ); if (!sr || sr.err) { toast(sr ? sr.err : 'Go to one of your cities.', 'alert'); return; }
      toast(sr.text, 'good'); sel = null; afterAction(); return;
    }
    if (a === 'salvage') { var sv = E.salvage(u); if (sv.err) { toast(sv.err, 'alert'); return; } flushEvents(); renderTop(); dirty = miniDirty = true; renderPanel(); return; }
    if (a === 'mship') { var mr = E.museumShip(u); if (mr.err) { toast(mr.err, 'alert'); return; } sel = null; flushEvents(); renderTop(); dirty = true; afterAction(); return; }
    if (a === 'pillage') {
      var pr = E.pillage(u); if (pr.err) { toast(pr.err, 'alert'); return; }
      if (window.Sound) Sound.play('combat');
      toast('Pillaged the ' + E.pillageName(pr.k) + ': +' + pr.gold + ' gold.', 'good'); flushEvents(); renderTop(); dirty = miniDirty = true; renderPanel(); return;
    }
    if (a === 'boats') {
      var br = E.buildBoats(u); if (br.err) { toast(br.err, 'alert'); return; }
      flushEvents(); sel = null; dirty = miniDirty = true; afterAction(); return;
    }
    if (a === 'excavate') {
      var xr = E.excavate(u); if (xr.err) { toast(xr.err, 'alert'); return; }
      flushEvents(); if (!E.unitById(u.id)) sel = null; afterAction(); return;
    }
    if (a === 'giftunit') {
      var gto = E.giftUnitTo(u); if (gto == null) return;
      var gcs = E.civ(gto);
      showModal('Give to ' + gcs.name + '?', '<p style="font-size:17px">Hand these ' + esc(U[u.type].name) + ' over to ' + esc(gcs.name) + '? They will defend the city-state, and you gain <b>+' + E.unitGiftValue(u) + ' influence</b>.</p><div class="go"><button class="btn primary" id="gok">Give them</button><button class="btn" data-close>Keep them</button></div>');
      $('gok').onclick = function () { var gr = E.giftUnit(u); closeModal(); if (gr.err) { toast(gr.err, 'alert'); return; } toast(gcs.name + ' accepts your gift (+' + gr.inf + ' influence).', 'good'); sel = null; afterAction(); };
      return;
    }
    if (a === 'autogentle') { if (U[u.type].kind !== 'worker') return; u.auto = 1; u.gentle = 1; u.job = null; u.roadTo = null; AI.workerTurn(u); afterAction(); return; }
    if (a === 'roadto') { pickRoadTo(u); return; }
    if (a === 'stoproad') { u.roadTo = null; renderPanel(); return; }
    if (a === 'routes') { openRoutes(u); return; }
    if (a === 'name') { renameThing('unit', u); return; }
    if (a === 'launch') { nukeAim = u; dirty = true; toast('Choose the target: any tile within ' + (U[u.type].range || 12) + ' tiles (inside the ring). Esc calls it off.', 'alert'); return; }
    if (a === 'corps') { var rc = E.formCorps(u); if (rc.err) toast(rc.err, 'bad'); else { Sound.play('promote'); toast(E.corpsName(u) + ' formed: ' + (u.corps === 2 ? '+55%' : '+30%') + ' strength.', 'good'); } flushEvents(); dirty = true; renderPanel(); return; }
    if (a === 'disband') {
      var dw = [];
      if ((u.pr || []).length) dw.push('its promotions (' + u.pr.map(function (p) { return R.PROMOS[p].name; }).join(', ') + ')');
      if (u.xp) dw.push(u.xp + ' experience');
      if (E.upgradeOf(u)) dw.push('the chance to upgrade it to ' + U[E.upgradeOf(u)].name + ' for ' + E.upgradeCost(u) + ' gold');
      if (U[u.type].cost) dw.push('the ' + U[u.type].cost + ' shields it cost');
      showModal('Disband unit?', '<p style="font-size:17px">Disband ' + (u.nick ? '\u201c' + esc(u.nick) + '\u201d, ' : '') + 'these ' + esc(U[u.type].name) + '? This cannot be undone.' + (dw.length ? '</p><p style="font-size:15px;color:#f0b050">You would lose ' + esc(dw.join(', ')) + '.' : '') + '</p><div class="go"><button class="btn primary" id="dok">Disband</button><button class="btn" data-close>Keep</button></div>');
      $('dok').onclick = function () { E.removeUnit(u); sel = null; closeModal(); afterAction(); };
    }
  }

  function unitBlurb(id) {
    var u = U[id];
    if (u.kind === 'settler') return 'Founds a new city (−1 pop)';
    var t = u.civ ? 'Unique to the ' + u.civ + '. ' : '';
    if (u.kind === 'worker') return t + 'Builds roads, farms and mines' + (u.work ? ' twice as fast, and transforms terrain' : '');
    if (u.kind === 'caravan') return t + 'Opens trade routes and helps build wonders · Moves ' + u.m;
    if (u.kind === 'explorer') return t + 'Moves 3 through any terrain to scout';
    if (u.boat) return 'Builds fishing boats on a sea resource in your borders (used up) · Moves ' + u.m;
    if (u.kind === 'archaeologist') return 'Excavates dig sites for Artifacts (' + u.digs + ' digs) · Moves ' + u.m;
    if (u.kind === 'diplomat') return t + (u.spy ? 'Spy: ' : '') + 'Embassies, stealing technology, sabotage, revolts · Moves ' + u.m;
    t += 'Attack ' + u.a + ' · Defence ' + u.d + ' · Moves ' + u.m;
    if (u.cap) t += ' · carries ' + u.cap;
    if (u.aircap) t += ' · carries ' + u.aircap + ' aircraft';
    if (u.fuel) t += ' · must land every ' + (u.fuel > 1 ? u.fuel + ' turns' : 'turn');
    if (u.amphibious) t += ' · attacks from ships';
    if (u.anti) t += ' · ×2 vs horse';
    if (u.a2a) t += ' · shoots down aircraft';
    if (u.antiAir) t += ' · ×' + u.antiAir + ' vs aircraft';
    if (u.allTerrain) t += ' · any terrain costs 1';
    if (u.ignoreWalls) t += ' · ignores walls';
    return t;
  }
  function openDiplomat(u, c) {
    var o = E.civ(c.civ), opts = E.diploOptions(u, c), spy = U[u.type].spy, war = E.atWar(me, c.civ);
    var lbl = { embassy: ['Establish embassy', 'See their treasury, technologies and spaceship. ' + (spy ? 'Your spy stays.' : 'Uses up the diplomat.')],
      steal: ['Steal technology', 'Take one technology they know and you lack. Once per city.'],
      sabotage: ['Sabotage', 'Destroy a building or the city\u2019s production.'],
      incite: ['Incite a revolt', 'The city and its garrison join you for ' + E.inciteCost(c, me) + ' gold (you have ' + myCiv().gold + ').'],
      station: ['Station as an agent', 'Stay undercover in ' + c.name + ' and run longer missions from the Espionage screen: steal technology, sabotage, stir unrest, rig Congress votes.'] };
    var h = '<p style="font-size:16px;margin-top:0">Your ' + esc(U[u.type].name) + ' has reached ' + esc(c.name) + ' of the ' + esc(o.name) + '.' + (war ? '' : ' <span style="color:#f0b050">You are at peace: anything but an embassy will anger them and may start a war.</span>') + '</p><div class="opts">';
    opts.forEach(function (k) { h += '<button class="opt" data-dip="' + k + '"' + (k === 'incite' && myCiv().gold < E.inciteCost(c, me) ? ' disabled' : '') + '><span>' + lbl[k][0] + '<small>' + esc(lbl[k][1]) + '</small></span></button>'; });
    h += '</div><div class="go"><button class="btn" data-close>Cancel</button></div>';
    showModal('Diplomat at ' + c.name, h);
    $('mbody').querySelectorAll('[data-dip]').forEach(function (b) {
      b.onclick = function () {
        var r = E.diploAction(u, c, b.dataset.dip);
        closeModal();
        if (r.err) toast(r.err, 'alert'); else toast(r.text, r.ok ? 'good' : 'alert');
        if (!E.unitById(u.id)) sel = null;
        flushEvents(); afterAction();
      };
    });
  }
  function shipLine(o) {
    var sp = o.ship; if (!sp) return '';
    if (sp.lost) return 'Spaceship lost';
    if (sp.launched) return 'Spaceship in flight, arrives ' + E.yearOf(sp.arrive);
    return 'Building a spaceship: ' + sp.s + ' structurals, ' + sp.c + ' components, ' + sp.m + ' modules';
  }

  /* ---------- reports: demographics, score graph, wonders, top cities, chronicle, replay ---------- */
  function openReports(tab) {
    var S = E.S, c = myCiv();
    var alive = S.civs.filter(function (k) { return k.alive && E.isNation(k); });
    var TABS = [['victory', 'Victory'], ['demo', 'Demographics'], ['census', 'Census'], ['firsts', 'Great firsts'], ['games', 'World Games'], ['graph', 'History'], ['culture', 'Culture and tourism'], ['climate', 'Climate'], ['wonders', 'Wonders'], ['res', 'Resources'], ['market', 'World market'], ['watch', 'Rival watch'], ['cities', 'Top cities'], ['chron', 'Chronicle'], ['replay', 'World replay']];
    function stat(k) {
      var cs = E.citiesOf(k.id), pop = 0, land = 0, prod = 0, gnp = 0, hap = 0, cits = 0;
      cs.forEach(function (ct) { var y = E.cityYield(ct), h = E.happiness(ct, y); pop += ct.size; prod += y.p; gnp += y.t; hap += h.happy + h.content; cits += ct.size; });
      for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].own >= 0 && E.cityById(S.tiles[i].own) && E.cityById(S.tiles[i].own).civ === k.id && !R.TERRAIN[S.tiles[i].t].water) land++;
      return { pop: pop, land: land, prod: prod, gnp: gnp, mil: E.militaryPower(k.id), tech: Object.keys(k.techs).length, cul: k.culture || 0, happy: cits ? hap / cits : 0 };
    }
    function body(t) {
      var h = '';
      if (t === 'census') h += censusTab();
      if (t === 'firsts') h += firstsTab();
      else if (t === 'games') h += gamesTab();
      else if (t === 'demo') {
        var st = {}; alive.forEach(function (k) { st[k.id] = stat(k); });
        var rows = [['Population', 'pop', function (v) { return (v * 50000).toLocaleString() + ' people'; }], ['Land area', 'land', function (v) { return (v * 10000).toLocaleString() + ' sq mi'; }],
          ['Production', 'prod', function (v) { return v + ' shields'; }], ['Trade', 'gnp', function (v) { return v + ' a turn'; }], ['Military', 'mil', function (v) { return Math.round(v) + ' strength'; }],
          ['Technologies', 'tech', function (v) { return v + ' known'; }], ['Culture', 'cul', function (v) { return v.toLocaleString(); }], ['Approval', 'happy', function (v) { return Math.round(v * 100) + '% content'; }]];
        h += '<table><thead><tr><th>Measure</th><th class="r">You</th><th class="r">Rank</th><th class="r">World best</th><th class="r">World average</th></tr></thead><tbody>';
        rows.forEach(function (r) {
          var vals = alive.map(function (k) { return st[k.id][r[1]]; }), mine = st[me] ? st[me][r[1]] : 0;
          var rank = 1 + vals.filter(function (v) { return v > mine; }).length, best = Math.max.apply(null, vals), avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
          h += '<tr><td>' + r[0] + '</td><td class="r num">' + r[2](mine) + '</td><td class="r num">' + rank + ' of ' + alive.length + '</td><td class="r num">' + r[2](best) + '</td><td class="r num">' + r[2](Math.round(avg * 100) / 100) + '</td></tr>';
        });
        h += '</tbody></table><p style="color:var(--mute);font-size:13px">The world best and average include nations you have not met.</p>';
      } else if (t === 'victory') {
        h += victoryHtml() + newVictoryHtml();
      } else if (t === 'graph') {
        h += metricBar('rMetric') + '<canvas id="rGraph" width="1640" height="760" style="width:820px;height:380px;max-width:100%;background:#151b19;border-radius:10px"></canvas><div id="rLegend" style="font-size:13.5px;margin-top:8px"></div>';
      } else if (t === 'culture') {
        var tp = E.tourismOf(me), others = alive.filter(function (k) { return k.id !== me; });
        h += '<p style="margin:0 0 10px;font-size:15px">Your tourism: <b class="num">' + tp + '</b> a turn. Your visitors in another nation must outnumber its domestic tourists (a quarter of its lifetime culture, and at least ' + R.TOURISM.floor + ' per turn played) for your culture to dominate it; dominate every other nation, once you have reached the ' + R.ERAS[R.TOURISM.winEra] + ' era, for a <b>culture victory</b>.</p>';
        h += '<table><thead><tr><th>Nation</th><th>Your visitors there</th><th class="r">Their pull on you</th></tr></thead><tbody>';
        others.forEach(function (k) {
          if (!c.met[k.id]) { h += '<tr><td><span class="sw" style="background:#777"></span>Unknown nation</td><td style="color:var(--mute)">You have not met them.</td><td></td></tr>'; return; }
          var vi = E.visitors(me, k.id), dm = E.domestic(k.id), pct = Math.min(100, dm ? vi / dm * 100 : 100), md = E.tourMods(me, k.id);
          var theirs = E.visitors(k.id, me), mine = E.domestic(me);
          h += '<tr><td><span class="sw" style="background:' + k.color + '"></span><b>' + esc(k.name) + '</b>' + (E.dominant(me, k.id) ? ' <b style="color:var(--gold)">dominated</b>' : '') + '</td>' +
            '<td style="min-width:260px"><div class="bar" style="margin:3px 0"><i style="width:' + pct + '%;background:var(--gold)"></i></div><span style="font-size:13px;color:var(--mute)">' + vi.toLocaleString() + ' of ' + dm.toLocaleString() + ' domestic tourists' + (md.parts.length ? ' \u00b7 +' + Math.round((md.m - 1) * 100) + '% from ' + esc(md.parts.join(', ')) : '') + (E.atWar(me, k.id) ? ' \u00b7 no visitors in war' : '') + '</span></td>' +
            '<td class="r num" style="color:' + (theirs > mine ? '#ff8a70' : 'inherit') + '">' + (mine ? Math.round(theirs / mine * 100) : 0) + '%' + (theirs > mine ? '<br><span style="font-size:12px">they dominate you</span>' : '') + '</td></tr>';
        });
        h += '</tbody></table>';
        var mw = (S.works || []).filter(function (w) { var ct = E.cityById(w.c); return ct && ct.civ === me; });
        h += '<div class="lbl">Your Great Works (' + mw.length + ')</div>';
        h += mw.length ? '<div style="font-size:14px;line-height:1.6">' + mw.map(function (w) { var ct = E.cityById(w.c); return '<div><b>\u201c' + esc(w.title) + '\u201d</b> <span style="color:var(--mute)">' + esc(R.WORKS[w.k].name) + ' by ' + esc(E.workBy(w)) + ', ' + esc(E.yearOf(w.t)) + ', in ' + esc(ct.name) + '</span></div>'; }).join('') + '</div>'
          : '<p style="margin:0;color:var(--mute);font-size:14px">None yet. Great Writers, Artists and Musicians create them in cities with free slots: the Palace, Libraries, Universities, Cathedrals, Amphitheatres, a Theater Square and some wonders.</p>';
      } else if (t === 'climate') {
        var CL = R.CLIMATE, st = E.climateStage(), co = Math.round(S.co2 || 0), nxt = CL.stages[st + 1], eta = E.climateEta();
        h += '<p style="margin:0 0 6px;font-size:16px">Climate stage <b>' + st + '</b> of 7: <b>' + esc(CL.names[st]) + '</b>. Carbon in the air: <b class="num">' + co.toLocaleString() + '</b>' + (nxt ? ', next stage at ' + nxt.toLocaleString() + (eta ? ' (about ' + eta + ' turns at today\u2019s ' + Math.round(S.cpt || 0) + ' a turn)' : '') : '') + '.</p>';
        h += '<div style="display:flex;gap:3px;margin:6px 0 12px">' + CL.names.map(function (n, i) { var fl = CL.flood[i], dr = CL.drought.indexOf(i) >= 0; return '<div title="' + esc(n) + (fl ? ': the sea rises over level-' + fl + ' lowlands' : dr ? ': droughts' : '') + '" style="flex:1;height:26px;border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:' + (i <= st ? 'hsl(' + (50 - i * 7) + ',75%,' + (52 - i * 2) + '%)' : 'rgba(255,255,255,.07)') + ';color:' + (i <= st ? '#1b1410' : 'var(--mute)') + '">' + i + (fl ? ' \u2248' : dr ? ' \u2600' : '') + '</div>'; }).join('') + '</div>';
        h += '<p style="margin:0 0 10px;font-size:13.5px;color:var(--mute)">\u2248 the sea rises over coastal lowlands \u00b7 \u2600 droughts dry out farmland and forest \u00b7 every stage makes floods, droughts, wildfires and storms more likely. Emissions come from industry: pollution, Factories and Power Plants. Mass Transit, cleaner power and the World Congress\u2019s Climate Accord cut them; a Flood Barrier protects a city\u2019s land.</p>';
        var em = alive.slice().sort(function (a, b) { return (b.co2 || 0) - (a.co2 || 0); }), totE = 0; alive.forEach(function (k) { totE += k.co2 || 0; });
        h += '<table><thead><tr><th>Nation</th><th class="r">Emissions a turn</th><th class="r">Share of all emissions</th></tr></thead><tbody>' + em.map(function (k) {
          var known = k.id === me || c.met[k.id];
          return '<tr><td><span class="sw" style="background:' + (known ? k.color : '#777') + '"></span>' + (known ? esc(k.name) : 'Unknown nation') + '</td><td class="r num">' + (k.ept || 0).toFixed(1) + '</td><td class="r num">' + (totE ? Math.round((k.co2 || 0) / totE * 100) : 0) + '%</td></tr>';
        }).join('') + '</tbody></table>';
        var risk = E.citiesOf(me).map(function (ct) { var fr = E.cityFloodRisk(ct); return { c: ct, n: fr[1] + fr[2] + fr[3], center: fr.center, fr: fr }; }).filter(function (q) { return (q.n || q.center) && !q.c.b.floodbarrier; });
        h += '<div class="lbl">Your cities at risk from rising seas</div>' + (risk.length ? '<div style="font-size:14px;line-height:1.6">' + risk.map(function (q) {
          return '<div><b>' + esc(q.c.name) + '</b>: ' + q.n + ' lowland tile' + (q.n === 1 ? '' : 's') + ' (stage 3: ' + q.fr[1] + ', stage 5: ' + q.fr[2] + ', stage 7: ' + q.fr[3] + ')' + (q.center ? ', and its people flee when the sea reaches stage ' + E.floodStage(q.center) : '') + '</div>';
        }).join('') + '</div>' : '<p style="margin:0;font-size:14px;color:var(--mute)">None' + (E.citiesOf(me).some(function (ct) { return ct.b.floodbarrier; }) ? ' (Flood Barriers protect the rest)' : '') + '.</p>');
      } else if (t === 'wonders') {
        h += '<div class="lbl">Being built now</div>' + wondersUnderway() + '<div class="lbl" style="margin-top:12px">All wonders</div>';
        h += '<div id="wDetail"></div><div class="wgal">' + Object.keys(R.BUILDINGS).filter(function (k) { return R.BUILDINGS[k].wonder; }).map(function (w) {
          var inf = wonderInfo(w), kn = inf.built && (inf.civ === me || c.met[inf.civ]);
          return '<button class="wtile' + (inf.built ? '' : ' unbuilt') + (inf.civ === me ? ' mine' : '') + '" data-wg="' + w + '"' + (inf.built ? '' : ' disabled') + '><canvas data-wpic="' + w + '" width="240" height="135"></canvas><b>' + esc(R.BUILDINGS[w].name) + '</b><small>' +
            (!inf.built ? 'Not yet built' : (kn ? (inf.civ === me ? 'You' : esc(E.civ(inf.civ).name)) : 'Unknown civilization') + (inf.t ? ', ' + esc(E.yearOf(inf.t)) : '')) + '</small></button>';
        }).join('') + '</div><p style="color:var(--mute);font-size:13px">Pick a finished wonder to see it again. Unfinished ones are shown in shadow.</p>';
        h += '<details style="margin-top:6px"><summary style="cursor:pointer;color:var(--mute)">Table view</summary><table><thead><tr><th>Wonder</th><th>Where</th><th>Nation</th></tr></thead><tbody>';
        Object.keys(R.BUILDINGS).filter(function (k) { return R.BUILDINGS[k].wonder; }).forEach(function (w) {
          var ct = S.wonders[w] != null ? E.cityById(S.wonders[w]) : null, known = ct && (ct.civ === me || c.met[ct.civ]);
          h += '<tr><td><b>' + esc(R.BUILDINGS[w].name) + '</b><br><span style="color:var(--mute);font-size:12.5px">' + esc(R.BUILDINGS[w].desc) + '</span></td><td>' + (S.wonders[w] == null ? '<span style="color:var(--mute)">Not yet built</span>' : ct ? (known ? esc(ct.name) : 'A distant land') : '<span style="color:var(--mute)">Destroyed</span>') + '</td><td>' + (ct && known ? '<span class="sw" style="background:' + E.civ(ct.civ).color + '"></span>' + esc(E.civ(ct.civ).name) : '') + '</td></tr>';
        });
        h += '</tbody></table></details>';
      } else if (t === 'res') {
        var si = E.stratInfo(me);
        h += goodsHtml();
        h += '<div class="lbl">Your strategic resources</div>' + (si.length ? '<table><thead><tr><th>Resource</th><th>Units it supports</th><th>Units using it</th></tr></thead><tbody>' + si.map(function (q) {
          return '<tr><td><span class="restag strategic">' + esc(R.SPECIALS[q.r].name) + '</span></td><td class="num">' + q.have + '</td><td class="num"' + (q.used >= q.have ? ' style="color:#f0b050"' : '') + '>' + q.used + (q.used >= q.have ? ' (full)' : '') + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p style="color:var(--mute)">You have no strategic resources connected yet.</p>') +
          '<p style="font-size:13px;color:var(--mute)">Each connected source supports ' + R.STRATEGIC.perSource + ' units that need it, and each import or city-state share ' + R.STRATEGIC.perImport + '. Units already in the field are never lost, but you cannot build more once a resource is full.</p>';
        h += '<div class="lbl">Luxury monopolies</div><table><thead><tr><th>Luxury</th><th>Sources on the map</th><th>Yours</th><th>Monopoly</th><th>Bonus</th></tr></thead><tbody>' + Object.keys(R.SPECIALS).filter(function (r) { return R.SPECIALS[r].kind === 'luxury'; }).map(function (r) {
          var tot = (S.monoTot || {})[r] || 0, mine = ((S.monoBy || {})[r] || {})[me] || 0, hold = (S.mono || {})[r];
          var who = hold == null ? '<span style="color:var(--mute)">None</span>' : hold === me ? '<b style="color:var(--gold)">You</b>' : c.met[hold] ? esc(E.civ(hold).name) : 'An unknown nation';
          return '<tr><td><span class="restag luxury">' + esc(R.SPECIALS[r].name) + '</span></td><td class="num">' + tot + '</td><td class="num">' + mine + '</td><td>' + who + '</td><td style="font-size:13px">' + esc(R.MONOPOLY[r].desc) + '</td></tr>';
        }).join('') + '</tbody></table><p style="font-size:13px;color:var(--mute)">Hold at least half of every source of a luxury on the map (at least ' + R.MONOPOLY.min + ', and more than anyone else) to win its monopoly. Counts update each turn.</p>';
      } else if (t === 'watch') {
        h += rivalWatchHtml();
      } else if (t === 'market') {
        var md = E.marketData(), mine0 = md.copies[me] || {}, inc = E.marketIncome(me);
        h += '<p style="margin-top:0">Every luxury you hold more than one of is sold on the world market each turn. Prices rise the fewer nations hold a luxury. Your market income: <b class="num" style="color:var(--gold)">' + inc + ' gold a turn</b>' + (inc >= R.MARKET.cap ? ' (the most the market will take)' : '') + '.</p>' +
          '<table><thead><tr><th>Luxury</th><th class="r">Price</th><th class="r">Nations holding it</th><th class="r">Your sources</th><th class="r">You earn</th></tr></thead><tbody>' +
          Object.keys(md.price).sort(function (a, b) { return md.price[b] - md.price[a]; }).map(function (r) {
            var n = mine0[r] || 0, earn = n > 1 ? (n - 1) * md.price[r] : 0;
            return '<tr><td><span class="restag luxury">' + esc(R.SPECIALS[r].name) + '</span></td><td class="r num">' + md.price[r] + '</td><td class="r num">' + (md.holders[r] || 0) + '</td><td class="r num">' + n + '</td><td class="r num"' + (earn ? ' style="color:var(--gold)"' : '') + '>' + (earn ? '+' + earn : '\u2014') + '</td></tr>';
          }).join('') + '</tbody></table><p style="font-size:13px;color:var(--mute)">A source counts once it is improved (or is the city tile, or at sea). Prices are in gold a turn for each extra source.</p>';
      } else if (t === 'cities') {
        var all = S.cities.filter(function (ct) { return ct.civ === me || c.met[ct.civ]; });
        function top(title, f, fmt) {
          var l = all.slice().sort(function (a, b) { return f(b) - f(a); }).slice(0, 5);
          return '<div style="flex:1;min-width:250px"><div class="lbl">' + title + '</div>' + l.map(function (ct, i) { return '<div class="row" style="font-size:14px"><span>' + (i + 1) + '. <span class="sw" style="background:' + E.civ(ct.civ).color + '"></span>' + esc(ct.name) + '</span><span class="num">' + fmt(f(ct)) + '</span></div>'; }).join('') + '</div>';
        }
        h += '<div style="display:flex;gap:22px;flex-wrap:wrap">' + top('Largest', function (ct) { return ct.size; }, function (v) { return 'size ' + v; }) + top('Most cultured', function (ct) { return ct.cul || 0; }, function (v) { return v.toLocaleString(); }) +
          top('Most productive', function (ct) { return E.cityYield(ct).p; }, function (v) { return v + ' shields'; }) + top('Most wonders', function (ct) { return Object.keys(ct.b).filter(function (k) { return R.BUILDINGS[k] && R.BUILDINGS[k].wonder; }).length; }, function (v) { return v + ' wonders'; }) + '</div>';
        h += '<p style="color:var(--mute);font-size:13px">Only cities of nations you have met.</p>';
      } else if (t === 'chron') {
        var ch = (S.chron || []).filter(function (e) { return e.civ === me || e.civ === -1 || e.civ == null || c.met[e.civ] || e.type === 'wonder' || e.type === 'space' || e.type === 'unvote'; });
        h += '<div class="scroll" style="max-height:470px">' + (ch.length ? ch.slice().reverse().map(function (e) { return '<div class="row" style="font-size:14px;justify-content:flex-start;gap:12px"><span class="num" style="color:var(--mute);min-width:76px">' + esc(E.yearOf(e.t)) + '</span><span>' + esc(e.text) + '</span></div>'; }).join('') : '<p style="color:var(--mute)">History has yet to be written.</p>') + '</div>';
      } else if (t === 'replay') {
        h += '<div style="display:flex;gap:12px;align-items:center;margin-bottom:8px"><button class="btn primary" id="rpPlay">Play</button><span class="seg" id="rpSpeed" style="margin:0"><button data-sp="280">Slow</button><button data-sp="140" class="on">Normal</button><button data-sp="50">Fast</button></span><input type="range" id="rpSlide" min="0" max="0" value="0" style="flex:1"><b id="rpYear" class="num" style="min-width:90px;text-align:right"></b><button class="btn" id="rpVideo" title="Save this history as a video file to keep or share">Save as video</button></div>' +
          '<canvas id="rpMap" style="max-width:100%;border-radius:10px;background:#0d1a26;image-rendering:pixelated"></canvas><div id="rpNews" style="font-size:14px;min-height:42px;margin-top:6px;color:#e9e1cc"></div>' +
          '<p style="color:var(--mute);font-size:12.5px;margin:4px 0 0">The world as historians will remember it: every nation’s land, ' + (S.over ? 'from the first cities to the end of the age.' : 'up to today. Only lands you have explored are shown; the whole world is revealed when the game ends.') + '</p>';
      }
      return h;
    }
    function render(t) {
      tab = t;
      var h = explainHtml('Reports') + '<div class="tabs">' + TABS.map(function (q) { return '<button class="tab' + (q[0] === t ? ' on' : '') + '" data-rtab="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' + body(t);
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-rtab]').forEach(function (b) { b.onclick = function () { stopReplay(); render(b.dataset.rtab); }; });
      $('mbody').querySelectorAll('[data-fgo]').forEach(function (b) { b.onclick = function () { var q = b.dataset.fgo.split(','); closeModal(); centerOn(+q[0], +q[1]); }; });
      if (t === 'graph') { var rd = function () { drawHistory($('rGraph'), $('rLegend'), histMetric); }; bindMetricBar('rMetric', rd); rd(); }
      if (t === 'replay') setupReplay();
      if (t === 'wonders') {
        document.querySelectorAll('[data-wpic]').forEach(function (cv0) { var w = cv0.dataset.wpic; WonderArt.draw(cv0, w, S.wonders[w] == null ? 'dark' : ''); });
        document.querySelectorAll('[data-wg]').forEach(function (b) { b.onclick = function () {
          var w = b.dataset.wg, inf = wonderInfo(w);
          $('wDetail').innerHTML = '<div class="wfxin">' + wonderCardHtml(w, inf, null, true) + '</div>';
          WonderArt.draw($('wPic'), w, inf.civ === me ? 'gold' : '');
          $('wOk').textContent = 'Close'; $('wOk').onclick = function () { $('wDetail').innerHTML = ''; };
          $('wDetail').scrollIntoView({ block: 'start', behavior: 'smooth' });
        }; });
      }
    }
    function drawGraph() {
      var cv0 = $('rGraph'), x = cv0.getContext('2d'), hist = S.hist || [], W = 1640, H = 760, pad = [70, 30, 30, 50];
      x.clearRect(0, 0, W, H); x.font = '22px Alegreya Sans, sans-serif'; x.fillStyle = '#9aa59c';
      if (hist.length < 2) { x.fillText('Come back in a few turns: the graph fills in as history unfolds.', 60, H / 2); return; }
      var show = S.civs.filter(function (k) { return E.isNation(k) && (k.id === me || c.met[k.id] || S.over); });
      var maxS = 10; hist.forEach(function (hh) { show.forEach(function (k) { maxS = Math.max(maxS, hh.s[k.id] || 0); }); });
      var t0 = hist[0].t, t1 = hist[hist.length - 1].t;
      function px(t) { return pad[0] + (t - t0) / Math.max(1, t1 - t0) * (W - pad[0] - pad[1]); }
      function py(v) { return H - pad[3] - v / maxS * (H - pad[2] - pad[3]); }
      x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
      for (var g = 0; g <= 4; g++) { var gy = py(maxS * g / 4); x.beginPath(); x.moveTo(pad[0], gy); x.lineTo(W - pad[1], gy); x.stroke(); x.fillText(Math.round(maxS * g / 4), 8, gy + 7); }
      [t0, Math.round((t0 + t1) / 2), t1].forEach(function (tt) { x.fillText(E.yearOf(tt), px(tt) - 40, H - 12); });
      show.forEach(function (k) {
        x.strokeStyle = k.color; x.lineWidth = k.id === me ? 5 : 3; x.beginPath();
        hist.forEach(function (hh, i) { var v = hh.s[k.id] || 0; if (i) x.lineTo(px(hh.t), py(v)); else x.moveTo(px(hh.t), py(v)); });
        x.stroke();
      });
      $('rLegend').innerHTML = show.map(function (k) { return '<span style="margin-right:14px"><span class="sw" style="background:' + k.color + '"></span>' + esc(k.name) + (k.id === me ? ' (you)' : '') + '</span>'; }).join('');
    }
    var rpTimer = null;
    var rpSpeed = 140;
    function stopReplay() { if (rpTimer) { clearInterval(rpTimer); rpTimer = null; } }
    function setupReplay() {
      var snaps = (S.snaps || []).slice(), cvs = $('rpMap');
      snaps.push({ t: S.turn, m: E.snapOwners() });
      var band = S.topo === 'band', cell = band ? Math.max(4, Math.min(24, Math.floor(860 / (S.w + 0.5)), Math.floor(470 * 4 / S.h))) : Math.max(2, Math.min(8, Math.floor(860 / S.w), Math.floor(470 / S.h)));
      var chh = band ? cell / 4 : cell;
      cvs.width = Math.ceil(band ? (S.w + 0.5) * cell : S.w * cell); cvs.height = Math.ceil(S.h * chh);
      var x = cvs.getContext('2d'), sl = $('rpSlide'); sl.max = snaps.length - 1; sl.value = 0;
      var cols = S.civs.map(function (k) { return k.color; });
      // during the game the replay keeps the fog: unexplored land stays dark and unmet nations' news is left out
      var fog = !S.over && c && c.explored ? c.explored : null;
      function frame(i) {
        var sn = snaps[i], m = E.unRLE(sn.m);
        for (var k = 0; k < m.length; k++) {
          var ch = m[k], rk = (k / S.w) | 0, X = band ? ((k % S.w) + (rk & 1) * 0.5) * cell : (k % S.w) * cell, Y = rk * chh;
          if (fog && !fog[k]) x.fillStyle = '#070a0e';
          else if (ch === '.') x.fillStyle = '#123247'; else if (ch === '-') x.fillStyle = '#4c5b45';
          else x.fillStyle = cols[E.snapId(ch)] || '#888';
          x.fillRect(X, Y, cell, band ? chh + 0.5 : cell);
          if ((!fog || fog[k]) && ch !== '.' && ch !== '-' && E.snapCity(ch)) { x.fillStyle = '#fff'; x.fillRect(X + cell * 0.2 - 1, Y + cell * 0.2 - 1, cell * 0.6 + 2, cell * 0.6 + 2); x.fillStyle = '#111'; x.fillRect(X + cell * 0.3, Y + cell * 0.3, cell * 0.4, cell * 0.4); }
        }
        $('rpYear').textContent = E.yearOf(sn.t);
        var prev = i ? snaps[i - 1].t : 0;
        var news = (S.chron || []).filter(function (e) { return e.t > prev && e.t <= sn.t && (e.type === 'wonder' || e.type === 'captured' || e.type === 'elim' || e.type === 'war' || e.type === 'flip' || e.type === 'space' || e.type === 'unvote') && (!fog || e.type === 'wonder' || e.civ === me || e.civ == null || e.civ < 0 || c.met[e.civ]); }).slice(-2);
        if (news.length) $('rpNews').textContent = news.map(function (e) { return e.text; }).join('  ·  ');
      }
      frame(0);
      $('rpVideo').onclick = function () { stopReplay(); historyVideoNow(); };
      sl.oninput = function () { stopReplay(); $('rpPlay').textContent = 'Play'; frame(+sl.value); };
      $('rpPlay').onclick = function () {
        if (rpTimer) { stopReplay(); this.textContent = 'Play'; return; }
        this.textContent = 'Pause'; if (+sl.value >= snaps.length - 1) sl.value = 0;
        var btn = this;
        rpTimer = setInterval(function () { var v = +sl.value + 1; if (v >= snaps.length) { stopReplay(); btn.textContent = 'Play'; return; } sl.value = v; frame(v); }, rpSpeed);
      };
      $('rpSpeed').onclick = function (e) {
        var b = e.target.closest('[data-sp]'); if (!b) return; rpSpeed = +b.dataset.sp;
        $('rpSpeed').querySelectorAll('button').forEach(function (q) { q.classList.toggle('on', q === b); });
        if (rpTimer) { stopReplay(); $('rpPlay').textContent = 'Play'; $('rpPlay').click(); }
      };
    }
    showModal('Reports', '', stopReplay);
    render(tab || 'demo');
  }

  /* ---------- Civilopedia ---------- */
  function openPedia(cat, key) {
    var TT = R.TERRAIN, SP = R.SPECIALS;
    var CATS = [['concepts', 'Concepts'], ['units', 'Units'], ['buildings', 'Buildings'], ['wonders', 'Wonders'], ['techs', 'Technologies'], ['terrain', 'Terrain'], ['resources', 'Resources'], ['govs', 'Governments'], ['nations', 'Nations'], ['cstates', 'City-states'], ['natural', 'Natural wonders']];
    var CONCEPTS = {
      cities: ['Cities', 'Found cities with Settlers. A city works the land in a wide cross around it (21 tiles) for food, shields and trade. Food grows the city, shields build things, trade becomes science, gold and luxuries in the proportions you set in the top bar. Cities need an Aqueduct to pass size 8 and a Sewer System to pass 16.'],
      happiness: ['Happiness', 'A few citizens in each city are content; the rest are unhappy, and a big empire makes more of them unhappy. If unhappy citizens outnumber happy ones the city riots and produces nothing. Temples, Amphitheatres, Cathedrals and more calm citizens; luxuries make them happy; each different luxury resource you own makes one citizen content everywhere (the first ' + R.LUX_CONTENT.full + ' fully, then one more for every ' + R.LUX_CONTENT.per + ' more); troops keep order under Despotism and Monarchy.'],
      combat: ['Combat', 'Battles are fought in rounds until one unit is destroyed. Attack meets defence, which grows on hills (+50%), forest and jungle (+25%), mountains (+100%), rivers (+25%), when fortified or in a city (+50%), in a Fortress (×2) and behind walls (×2 or more). Veterans fight 50% harder. Hover over a target to see your odds.'],
      resources: ['Resources', 'Food resources simply make a tile richer. Strategic resources (Horses, Iron, Saltpeter, Coal, Oil, Rubber, Aluminium, Uranium) are needed to build certain units and buildings, and most only appear once you know the right technology. There are 21 luxuries, from Gold, Silk and Spices to Tea, Coffee, Marble and Amber. The first ' + R.LUX_CONTENT.full + ' different luxuries you own each make one citizen content in every city; after that it takes ' + R.LUX_CONTENT.per + ' more luxuries for each extra content citizen. Holding most of the world\u2019s supply of a luxury gives its monopoly bonus. Sea resources can be improved with fishing boats built by a Work Boat. A resource is yours once it lies inside your borders with a road, mine or farm on it, or under a city. Nations can share resources for ' + R.RES_TRADE_TURNS + ' turns at a time.'],
      culture: ['Culture and borders', 'Buildings and wonders give culture every turn. Each culture level (' + R.CULTURE.names.join(', ') + ') pushes the city’s borders further out. Culture also earns Great People.'],
      climate: ['Climate', 'Industry warms the world. Every city emits carbon from its pollution, Factories and Power Plants; the world total sets the climate stage, from 0 (stable) to 7 (runaway warming), at ' + R.CLIMATE.stages.slice(1).join(', ') + ' carbon. At stages ' + R.CLIMATE.drought.join(', ') + ' droughts turn farmland and forest drier. At stages 3, 5 and 7 the sea rises over coastal lowlands (levels 1, 2 and 3): tiles become sea, improvements and districts are lost, and a city whose own tile is lowland loses a quarter of its people. A Flood Barrier (Sanitation) protects a city and its land. Each stage makes floods, droughts, wildfires and storms more likely. Mass Transit and the World Congress\u2019s Climate Accord reduce emissions. See Reports \u2192 Climate.'],
      routes: ['Trade routes', 'A Caravan (later Freight) taken to a city at least ' + R.TRADE.minDist + ' tiles from its home opens a trade route: trade every turn for both cities (more between nations and across the sea) and a one-time bonus of gold and science. Each city can hold ' + R.TRADE.maxRoutes + ' routes. The route follows a path on the map, shown as a line of dots: gold for yours. Caravans pave a tile of road along it every ' + R.TRADE.roadEvery + ' turns. A route with another nation carries ideas: if they know the technology you are researching, it adds half the route\u2019s value in science each turn. Faith travels along routes too. An enemy or barbarian unit standing on the route raids it: the route earns nothing while it is held, and the raider carries off ' + R.TRADE.loot + ' times its value in gold. Guard your roads.'],
      tourism: ['Great Works and tourism', 'Great Writers, Artists and Musicians can create a Great Work in one of your cities with a free slot: ' + Object.keys(R.WORKS).map(function (k) { return R.WORKS[k].name + ' (+' + R.WORKS[k].cul + ' culture, +' + R.WORKS[k].tour + ' tourism)'; }).join(', ') + '. Slots: the Palace (1, any), Library and University (1 writing each), Cathedral (1 art), Amphitheatre (1 music), Theater Square (2, any), and several wonders. A city\u2019s tourism is its Great Works, +' + R.TOURISM.wonder + ' per wonder and +' + R.TOURISM.nw + ' per natural wonder in its borders; Electricity, Radio, Computers and the Internet raise it, and it grows with each era. Tourism draws visitors to every nation you have met and are at peace with, more with a trade route, a shared faith or an alliance. Once your visitors in a nation outnumber its domestic tourists (a quarter of its lifetime culture, and at least ' + R.TOURISM.floor + ' per turn played), your culture dominates it. Dominate every other nation, from the ' + R.ERAS[R.TOURISM.winEra] + ' era on, to win a culture victory. Great Works stay with their city if it is captured.'],
      districts: ['Districts', 'A city builds districts from its build list and places each on one of its own tiles within 2 of the centre (not on mountains; the Port goes on the coast). The tile is no longer farmed; instead the district yields ' + R.DISTRICT_RULES.base + ' plus its adjacency bonus, rounded down. ' + Object.keys(R.DISTRICTS).map(function (k) { var D = R.DISTRICTS[k]; return D.name + ' (' + E.TECH[D.tech].name + '): ' + D.desc; }).join(' ') + ' A city has room for one district, and one more for every ' + R.DISTRICT_RULES.per + ' citizens beyond the first. Choose the site in the city screen, or leave it to the city to pick the best.'],
      loyalty: ['Loyalty', 'Every city has a loyalty of 0 to 100. Each turn the citizens of every city within ' + R.LOYALTY.range + ' tiles pull it towards their nation, more strongly the closer and bigger they are (a city\u2019s own citizens count double). A golden age makes your pull half as strong again; a dark age halves it. Loyalty also rises with the capital (+' + R.LOYALTY.capital + '), a governor (+' + R.LOYALTY.governor + '), a garrison (+' + R.LOYALTY.garrison + '), happy citizens and your own faith, and falls with civil disorder (' + R.LOYALTY.disorder + '). A captured city starts at ' + R.LOYALTY.captured + '. At 0 the city rebels and joins the nation pulling hardest on it; if no nation is near, rebels rise against you. Capitals never rebel. Hover over the loyalty in a city to see why it is moving.'],
      governors: ['Governors', 'Seven governors can be appointed to your cities: the Steward (growth), Treasurer (wealth), Marshal (defence), Scholar (learning), Cleric (faith), Architect (production) and Envoy (loyalty). You earn titles from ' + R.GOV_TITLE_TECHS.length + ' technologies and every golden age; each title appoints a governor or buys one of its three promotions. A governor takes ' + R.GOV_ESTABLISH + ' turns to settle into a city, then gives its bonuses and +' + R.LOYALTY.governor + ' loyalty a turn there. Moving it starts the settling over. Open Cities \u2192 Governors.'],
      great: ['Great People', 'Culture and wonders earn Great People points. When enough are gathered a Great Person is born in your most cultured city: a Scientist, Artist, Merchant, Engineer or General, depending on what that city is good at. Each can use a special power once, or start a celebration.'],
      golden: ['Celebrations', 'For ' + R.GOLDEN_TURNS + ' turns every tile that already makes shields or trade makes one more of each, and culture grows 50% faster. Any Great Person can start one.'],
      nuclear: ['The nuclear age', 'Once any nation builds the Manhattan Project, every nation that knows Rocketry and has Uranium can build Nuclear Missiles. A missile stays in the city where it was built and can be launched once at any tile within ' + U.nuke.range + ' tiles: every unit on and around the target is destroyed, a city there loses half its people and its walls, fallout pollutes the land, and carbon pours into the air. The victims go to war with you and never forget it, and every other nation thinks far less of you. Missiles also deter: a nation that has them is much less likely to be attacked by one that does not, and counts for more when it makes demands. The World Congress can pass Nuclear Non-Proliferation, which forbids building or launching them. Later, Carbon Capture plants (Recycling) draw carbon back out of the air; with enough of them the climate can ease back a stage, though land already lost to the sea stays lost. A Broadcast Tower (Radio) adds culture and makes its city\u2019s tourism count half as much again.'],
      warpeace: ['War weariness and peace terms', 'Every war tires the nations fighting it: weariness grows each turn at war and with every unit and city lost, and fades again in peace. A tired leader looks for peace. The side that is clearly winning (stronger, and less weary) can set terms: the loser gives up a city near the winner\u2019s border, or pays gold every turn for 20 turns. In Talks during a war you see both sides\u2019 weariness, and if you are winning you can demand peace on your terms; if they are winning, they will only make peace on theirs. Rivals start at most one new war every 30 turns, and they come with a goal: once they take the city they wanted, they are ready to talk.'],
      pacts: ['Defensive pacts and coalitions', 'A defensive pact (proposed from a leader\u2019s page in Nations) lasts ' + R.PACT.turns + ' turns: if either side is attacked, the other joins the war on the attacker. A computer leader always honours a pact; you are asked, and breaking your word angers your partner and is remembered as a grievance. Attacking your own pact partner ends the pact. Leaders sign pacts when they share a stronger neighbour they distrust. When one nation pulls far ahead \u2014 close to any victory, or far ahead on score after turn ' + R.COALITION.from + ' \u2014 the leaders who do not love it may form a coalition against it. Coalition members refuse it trade, come to each other\u2019s defence against it and are readier to go to war with it. You may be invited to join. The coalition breaks up once the leader is caught, or after ' + R.COALITION.lasts + ' turns.'],
      harvests: ['Harvests and famine', 'Every ' + R.HARVEST.every + ' turns or so (longer in longer games) each landmass has a good, normal or poor year. A bountiful harvest gives every city on that land +' + R.HARVEST.food + ' food for a while; a failed one takes ' + R.HARVEST.food + ' away. A Granary keeps its city fed through a bad year, and famine relief (in the city screen, ' + R.HARVEST.relief + ' gold per citizen) feeds a city until the harvest recovers.'],
      market: ['The world market', 'Every luxury your cities can use is also a trade good. Each luxury has a price, from ' + R.MARKET.min + ' to ' + R.MARKET.max + ' gold, that rises the fewer nations hold it. Every source of a luxury you hold beyond the first is sold on the world market each turn for its price (at most ' + R.MARKET.cap + ' gold a turn in all). A source counts once it is improved, worked by the city itself or at sea. See Reports \u2192 World market.'],
      freecities: ['Free cities', 'A city left in civil disorder for ' + R.INDEPENDENCE.riot + ' turns in a row throws off its rulers and declares itself a free city: a city-state with its own name and a grudge against its old masters. You are warned after ' + R.INDEPENDENCE.warn + ' turns. Larger empires in long unrest can also split in civil war.'],
      generalsLife: ['Great Generals as people', 'Each Great General has a name, an age and a trait: the Bold (+10% attack nearby), the Unyielding (+10% defence), the Besieger (+20% attacking cities) or the Teacher (+1 more experience per battle). Generals serve for about ' + R.GG_LIFE + ' turns (longer in longer games) and then retire. The unit panel shows their age, battles and when they will retire.'],
      dmz: ['Demilitarized borders', 'When a beaten nation\u2019s cities lie close to the winner\u2019s, peace terms include a demilitarized border: for ' + R.DMZ.turns + ' turns the loser must keep its armies (' + R.DMZ.units + ' or more military units) at least ' + R.DMZ.range + ' tiles from the winner\u2019s cities, after ' + R.DMZ.grace + ' turns to withdraw. Troops left inside the zone for two turns, or a declaration of war, break the treaty: the winner gains a grievance and every reason to go back to war. Talks shows any treaty in force.'],
      strategic: ['The strategic map', 'Zoom out past the whole map, or press F3 at any zoom, for the strategic map: every nation\u2019s land in its colour with bold borders, cities sized by population with their names (capitals ringed in gold), armies as markers showing how many units stand together, and your map pins. Zoom in, or press F3 again, for the full map.'],
      projects: ['City projects', 'When a city has nothing better to build it can run a project instead. Projects never finish: each turn the city\u2019s shields are turned into something else. Coinage turns shields into gold. Research grants (Writing) turn half the shields into science. A festival (Mysticism) turns half into culture and keeps one unhappy citizen content. Military drills (Bronze Working) give experience to the military units standing in the city, up to ' + R.PROJECTS.drills.cap + ' XP. Switching from a project to a normal build loses nothing.'],
      armies: ['Corps, armies and supply', 'With Feudalism, two land units of the same type standing on one tile can join into a corps, which fights at +30% strength; with Leadership a corps can take in a third to become an army at +55%. Each counts as one unit on the map, keeps the best experience of those that joined, and costs more to upgrade. Supply lines: troops in the land of a nation you are at war with, more than ' + E.SUPPLY + ' tiles from any of your cities, cannot heal and lose 1 health a turn (never below 2) unless a Great General or a unit with the medic promotion is within 2 tiles. Supply lines can be turned off before the game. Rival leaders now plan their wars too: they gather an army in a city near your border before they declare, and your scouts may warn you when they see it.'],
      victory: ['Victory', 'There are seven ways to win: conquer every rival; land a spaceship on Alpha Centauri; dominate every other nation with your culture (tourism; see Reports \u2192 Culture and tourism); be elected World Leader by the United Nations (two thirds of the world’s people); spread your religion to most of the cities of every other nation; from the Industrial era, earn half of all the world\u2019s gold for 20 turns in a row; or have the highest score when the age ends in 2000 AD (turn ' + R.MAX_TURNS + ').'],
      diplomacy: ['Diplomacy', 'In Nations you can talk to any leader you have met: exchange technologies, resources and gold, make or break alliances, demand tribute, declare war or ask for peace. Diplomats and Spies can open embassies, steal technology, sabotage and incite revolts.'],
      pollution: ['Pollution', 'Factories, power plants and large industrial cities pollute nearby land, halving its output until Workers clean it. Too much pollution across the world brings global warming, which dries out farmland and forest. Mass Transit, Recycling Centers and Nuclear Plants help.'],
      citystates: ['City-states', 'Small independent nations of one city each. They never expand, defend themselves, and ask for help when attacked. Every nation has influence with each city-state: gifts of gold or military units, completed quests, trade routes and defeating barbarians or their enemies near the city raise it; it slips back toward zero by a point every other turn. At ' + R.CS.friend + ' you are a friend; at ' + R.CS.ally + ', with more influence than anyone else, you are its one ally. Maritime friends add food to your capital, mercantile ones gold and a luxury, cultured ones culture, militaristic ones a free unit now and then; allies get more, plus the city-state\u2019s resources and its vote in the United Nations. Declaring war drops your influence to ' + R.CS.war + ', and conquering one angers all the others (' + R.CS.capture + '). Take a conquered city-state back from its conqueror and you may set it free, which makes you its ally. Each city-state also has a unique bonus that only its ally gets, and it joins its ally\u2019s wars (making peace when the ally does). Quests include clearing camps, trade routes, wonders, resources, natural wonders, technologies, sending a Great Person and settling an old feud with another city-state. With enough troops near its city you can demand tribute of gold or workers, at a cost in influence with it and every other city-state you know.'],
      religion: ['Religion', 'Faith comes from temples, cathedrals, religious wonders, holy cities and natural wonders inside your borders. At ' + R.RELIGION.pantheon + ' faith you can adopt a pantheon, a small bonus that only one nation can have. More faith brings a Great Prophet, who can found one of a limited number of religions in one of your cities (its holy city), choosing a founder belief, which rewards you by how far your religion spreads, and a follower belief, which helps every city that follows it, whoever owns it. Later prophets can enhance it with a second follower belief, or preach. Religions spread by themselves from city to city (within ' + R.RELIGION.range + ' tiles, faster from holy cities and along trade routes), and you can speed this up with Missionaries bought with faith. Faith also buys temples and cathedrals, and festivals that start a short celebration. City-states convert too. Open the Religion screen from the top bar.'],
      ages: ['Ages and era score', 'The game moves through ages. A new age begins when the world as a whole reaches a new era (or after ' + R.AGES.maxLen + ' turns at most, scaled to the game length). During an age every nation earns era score from historic moments: founding its first few cities each age, a first colony across the sea, wonders (+' + R.AGES.MOMENTS.wonder + '), natural wonders (+' + R.AGES.MOMENTS.nw + ', +' + (R.AGES.MOMENTS.nw + R.AGES.MOMENTS.nwFirst) + ' if first), meeting nations, destroying barbarian camps, Great People, pantheons and religions, entering a new era (+' + R.AGES.MOMENTS.eraFirst + ' if first in the world), new governments, conquests, city-state alliances, big cities and more. When the age ends, a score below the dark threshold brings a Dark Age; reaching the golden threshold brings a Golden Age, and climbing straight from a dark age to golden brings a Heroic Age. The thresholds rise every age, and further after each golden age. A Golden Age gives +1 content citizen in every city, +10% culture and protection from culture flips, plus the golden bonus of your dedication; a Heroic Age the same with three dedications. A Dark Age costs one content citizen in every city but the capital and makes defections likelier, but lets you pick a powerful Dark Age policy. Click the age next to the turn counter to see your score and choose dedications.'],
      sieges: ['Sieges', 'A city with enemy troops or warships on ' + R.SIEGE.need + ' of the eight tiles around it is under siege (a red ring on the map): its trade routes carry nothing, it loses ' + R.SIEGE.food + ' food a turn, and its people grow more restless the longer it lasts. Drive the enemy off to lift it. A city that holds out for ' + R.SIEGE.fame + ' turns or more earns culture, and the chronicle remembers it.'],
      rationing: ['Rationing', 'At war, bring in rationing from the Government screen: +' + Math.round(R.RATION.prod * 100) + '% production in every city, but \u2212' + R.RATION.food + ' food and \u2212' + Math.round(R.RATION.lux * 100) + '% luxury, and one more unhappy citizen in every city for each ' + R.RATION.every + ' turns it lasts (at most ' + R.RATION.max + '). It ends when you choose, or with the last war.'],
      mships: ['Museum ships', 'A veteran warship (with ' + R.MSHIP.lvl + ' promotions or more) in one of your harbours can be laid up as a museum ship: +' + R.MSHIP.cul + ' culture and +' + R.MSHIP.tour + ' tourism for ever. At most ' + R.MSHIP.max + ' per city.'],
      wrecks: ['Shipwrecks and salvage', 'Ships sunk in battle leave wrecks on the sea floor, and a few ancient wrecks lie there from the start. Once you know ' + E.TECH[R.WRECK.tech].name + ', any of your ships on a wreck can salvage it for gold. An old wreck may also give up a treasure, which becomes an Artifact in one of your museums.'],
      notables: ['Notable citizens', 'Now and then a city of size ' + R.NOTABLE.size + ' or more brings forth a notable citizen \u2014 a scholar, poet, athlete, merchant, inventor or preacher, according to what it has built \u2014 who gives a small gift of science, culture, celebrations, gold, production or faith. The city screen remembers them.'],
      doubles: ['Double agents', 'When a foreign spy is caught in one of your cities, you may turn them. For ' + R.DOUBLE.turns + ' turns their masters\u2019 spies against you fail more often, you are warned of their missions, and in Talks you can see what they research and how much gold they hold. Each turn there is a small chance the double agent is found out, and their masters think worse of you.'],
      flags: ['Flags and mottos', 'Every nation has a flag and a motto. Design your own from the Government screen: pattern, emblem, two colours and a motto. Your capital flies the flag on the map, and it is planted at the great firsts you claim.'],
      epithets: ['Leader epithets', 'A ruler is remembered for what they did on the throne: one who wins many battles becomes \u201cthe Bold\u201d, one who takes city after city \u201cthe Great\u201d, one who burns cities \u201cthe Cruel\u201d, one who raises wonders \u201cthe Builder\u201d, one who brings many discoveries \u201cthe Wise\u201d, and one who reigns long without war \u201cthe Peaceful\u201d. The title passes into the list of rulers when they die, and their heir starts afresh.'],
      realms: ['Names of nations', 'Zoomed out, each nation\u2019s name is written across its land, and it changes with its government: the Kingdom of France, the Republic of France, the People\u2019s Republic of France. A great monarchy becomes an Empire. Turn it off in the Menu.'],
      newpalace: ['Moving the capital', 'Build a New Palace in another city to move your capital there: the palace and everything that comes with it leaves the old capital. It costs more the more cities you have.'],
      loans: ['Lending great works', 'In Talks, lend one of your great works to another nation\u2019s museums for ' + R.LOAN.turns + ' turns. They pay a fee and gain its culture and tourism while it is away, and both of you think better of each other. It comes home early if war breaks out or its city changes hands.'],
      twins: ['Sister cities', 'Twin one of your cities with a foreign city (from the city screen): each gains +' + R.TWIN.cul + ' culture and +' + R.TWIN.trade + ' gold, and the two nations think better of each other. War ends the twinning. Each city can have one sister city.'],
      capsules: ['Time capsules', 'A city can bury one time capsule, to be opened ' + R.CAPSULE.turns + ' turns later by whoever then holds it: culture, and a look back at the world as it was.'],
      moonbase: ['Moon Base', 'After your own Moon Landing, build a base on the Moon: more science and faster space production. The first nation to do so gains culture.'],
      nap: ['Non-aggression pacts', 'A promise between two nations, for ' + R.NAP.turns + ' turns, that neither will attack the other (propose one in Talks). While it holds they think better of each other. Declaring war breaks it: every nation that knows the breaker thinks less of it, the victim far less, and the victim holds a grievance.'],
      breach: ['Breaking the Non-Proliferation treaty', 'While the World Congress bans nuclear weapons, a nation can still build missiles in secret, in breach of the treaty (they still cannot be launched). Each turn a nation holding such missiles may be found out: a small chance for every missile, more for every foreign spy in its cities. A nation found out is condemned by the world.'],
      resorts: ['Resorts', 'A worker improvement (from Railroad) on land by the sea or on a snowy mountain: +1 trade (+1 more with Flight), and ' + R.RESORT.tour + ' tourism for the city that works it, ' + R.RESORT.tour + ' more with Flight and ' + R.RESORT.tour + ' more with Mass Media.'],
      citynames: ['Historic city names', 'Some cities take a new name as their nation reaches a later era: Byzantium becomes Constantinople and then Istanbul; Edo becomes Tokyo; St Petersburg becomes Leningrad and later St Petersburg again. A city you have renamed yourself keeps its name.'],
      photo: ['Photo mode', 'Menu \u2192 Photo mode hides the interface. Choose the light (day, dusk, night or dawn) and the season, show or hide names, and save a picture of the map. Press Esc to return.'],
      firsts: ['Great firsts', 'Five feats only one nation can be first to: sailing around the world (one ship through every part of the map from west to east), reaching the North Pole and the South Pole (any land unit on the polar ice), climbing the highest peak (marked with snow on the map; workers can climb it even when mountains are impassable), and the first flight. The first nation gains culture, fame in its age and the admiration of every nation that knows it, and plants its flag. In a game that starts in a later era, the feats of earlier ages count as already done. See Reports \u2192 Great firsts.'],
      warscore: ['War score and peace terms', 'Every war keeps a tally of battles won and cities taken. Your war score (from \u2212100 to 100, shown in Talks) adds those up with the balance of your armies and how tired each side is of the war. With ' + R.TERMS.min + ' points or more you can set terms of peace, spending points on what you ask: a city near your border, reparations in gold, gold every turn, a border zone with no armies, or an end to their alliances. Terms within your score are usually accepted; asking for more needs an exhausted enemy.'],
      occupation: ['Occupation and puppets', 'A city you conquer is occupied for ' + R.OCCUPY.turns + ' turns: it makes up to ' + Math.round(R.OCCUPY.cut * 100) + '% less production, gold and science, and one citizen is unhappy, until it settles. A garrison and a Courthouse each settle it a turn faster. Instead you can make it a puppet: no occupation and no strain on your empire\u2019s size, but it chooses its own builds and makes ' + Math.round(R.OCCUPY.puppetCut * 100) + '% less science and culture. Annex a puppet whenever you like (it is then occupied for half the time).'],
      fairs: ['Trade fairs', 'Once every ' + R.FAIR.every + ' turns you may hold a trade fair in a city with a Marketplace (' + R.FAIR.cost + ' gold). Every trade route between you and another nation brings ' + R.FAIR.perRoute + ' gold, the city gains culture, and the nations that came think better of you.'],
      triumphs: ['Victory parades', 'Winning a famous battle, or taking an enemy capital, brings a triumph in your capital: two more content citizens for ' + R.TRIUMPH.turns + ' turns, culture, and a monument beside the city: a Triumphal Arch, or from the Industrial era a Victory Column.'],
      strange: ['Strange worlds', 'Scenarios with a twist (Scenarios on the start screen): The Falling Star (an asteroid the world must turn aside), The Dead Walk (the dead rise from barrows, and whoever falls rises with them), The Age of Myth (patron gods answer prayers paid in faith; monsters roam), The Last Invention (an artificial mind that may break free), The Long Winter (an ice age comes and goes), Empires of Glass (empires shatter when their capital falls), The Sleeping Giant (a supervolcano erupts and raises an island), The War of the Worlds (an alien invasion) and The Red Planet (colonise and terraform Mars).'],
      visitors: ['First contact', '(An optional rule, off unless ticked before the game.) Late in the game (from the Modern era, the Apollo Program, or the last quarter of the game) lights are seen in the sky, and next turn a ship from another world lands on open land well away from any city. Its crew come in one of three moods. Traders offer every nation a technology it lacks, for gold, every ' + R.ALIENS.every + ' turns, ' + R.ALIENS.rounds + ' times, then leave. Tribute-takers demand a quarter of each nation\u2019s gold (at least ' + R.ALIENS.tributeMin + '); a nation that refuses has ' + R.ALIENS.raiders + ' saucers dropped near its largest city. While they come in peace their ship is shielded. Invaders send out saucers every ' + R.ALIENS.spawnEvery + ' turns against the nearest cities, and every war between nations ends; none can begin until the ship falls. Saucers fly over mountains. The nation that brings the ship down learns ' + R.ALIENS.reward.techs + ' technologies from the wreck, gains ' + R.ALIENS.reward.gold + ' gold and ' + R.ALIENS.reward.culture + ' culture, and is admired by every nation.'],
      skylines: ['Skylines', 'Cities grow up as well as out. From the Industrial era their buildings get taller the bigger they are; a city of 12 or more raises the landmark of its age (a ziggurat, a temple, a cathedral, a great dome, a clock tower among the mills, a skyscraper, a needle tower), a city of 22 is a metropolis with a second landmark or a cluster of towers, and Information-age cities build in glass with roof gardens and arcology domes. At night their windows light up.'],
      mountains: ['Mountains and tunnels', 'Mountains cannot be crossed by armies, settlers or traders, and no road may climb them: only workers go up, to dig a mine. Every range that splits a landmass keeps at least one pass of hills, so no land is ever sealed off. From Explosives (the Industrial era), workers can bore a tunnel through a mountain: any unit can then cross that tile, and a road runs through it. This is a game option (Impassable mountains), on by default.'],
      battlecard: ['The battle card', 'Select a unit and point at an enemy it could attack this turn: a card shows the chance to win (green for a likely win, amber for risky, red for a likely loss), both sides\u2019 strength, the health each would have afterwards, and every bonus and penalty in play. The odds also show above the target on the map. A ranged attack shows the damage it would do and its chance to destroy the target.'],
      census: ['The census', 'As your nation enters each new era a census is taken: how many people you have and how that changed since the last census, your largest cities, how your people live (farming, mining and making things, trade, fishing, or as specialists), the faiths of your cities, and where you stand among the nations you know. Reports \u2192 Census keeps every one.'],
      themes: ['Museum themes', 'Three great works or artifacts in one city from the same era, or by the same nation, make a themed collection: +' + R.THEME.cul + ' culture and +' + R.THEME.tour + ' tourism for each theme. The city screen shows your themes, or how close you are to one.'],
      worldgames: ['The World Games', 'From ' + E.yearOf(R.GAMES.from) + ', every ' + R.GAMES.every + ' turns a nation hosts the World Games (a game option, on by default). The host pays gold and gains culture and tourism; if you are the best-placed host you are asked first. Medals bring culture, and the winner is admired abroad. Athletes do well with many people, seasoned soldiers, great people and contented cities. Reports \u2192 World Games has the medal table.'],
      boosts: ['Tech boosts', 'Doing something related to a technology inspires your scholars: own a mine and Bronze Working costs 40% less; meet a city-state and Writing does; build a world wonder and Architecture does. There are over fifty boosts. Each is earned once, and the tech tree shows them: a grey \u26a1 is a boost you can still earn (hover it to see how), a gold \u26a1 one you have. Research costs a little more overall to make up for them.'],
      pillage: ['Pillaging', 'In wartime a military unit standing on enemy land can pillage it: it wrecks one improvement (a mine or farm first, a road last) for gold, and heals 3 health. Ships can wreck fishing boats. The owner is aggrieved. A worker repairs a pillaged improvement in a third of the usual time.'],
      maptrade: ['Trading maps', 'In Talks you can give your world map, ask for theirs, or both, alongside technologies, resources and gold. Each side sees how many tiles would be new to it. Leaders who distrust you will not hand over their map, and warlike leaders guard theirs more closely. Good friends among the other nations swap maps too.'],
      citydefence: ['City defences', 'City Walls double a city\u2019s defence against land attacks, and a walled city fires once a turn at the weakest enemy next to it. The defences grow with the ages: a Castle (Feudalism) fires harder; a Star Fort (Metallurgy) reaches two tiles and stops siege weapons from slipping past the walls; a Defence Grid (Rocketry) fires hardest and also guards against aircraft. Each needs the one before it. The city screen shows what the city can do.'],
      workboats: ['Work Boats and fishing boats', 'A Work Boat (Map Making) sails to a sea resource inside your borders and builds fishing boats there, and is used up doing it. Fish, crabs, turtles and salmon then give +1 food; whales and kelp +1 shield; pearls, coral and amber +2 trade. Sea resources count for your nation as soon as they are inside your borders, with or without boats.'],
      realworks: ['Real great works', 'A named Great Writer, Artist or Musician creates one of their real works: Homer The Iliad, Leonardo the Mona Lisa, Bach the Mass in B minor. Each work is made only once in a game; someone whose works are all made, or whose works are not known, creates a work with an invented title.'],
      summits: ['Summits', 'Every so often two friendly leaders meet at a summit and agree on one joint act: a research pact (+10% science each for 20 turns), a joint war on a nation both dislike, or protection for a city-state (both win its favour). A friendly leader may invite you; choose what to agree, or decline (which hurts them a little).'],
      partisans: ['Partisans', 'A game option. When an enemy takes one of your cities in war, up to three bands of veteran fighters rise in the land around it to fight for you.'],
      settling: ['Barbarians who settle', 'A game option. A barbarian camp that has stood for 60 turns far from any city may found a city of its own and become a new city-state.'],
      traits: ['Leader traits', 'Every leader has a small personal trait of their own as well as their nation\u2019s ability: Augustus is a little better at gold, Qin Shi Huang at wonders, and so on. A nation led by its alternative leader uses that leader\u2019s trait instead. See a leader\u2019s trait in the Nations screen and the Civilopedia.'],
      greatnames: ['Named great people', 'Great people are born with names from their nation\u2019s tradition: a Greek great scientist may be Archimedes, a Chinese great writer Sima Qian. Each name is used once per game.'],
      lands: ['Names of lands and seas', 'Seas, lakes, ranges and deserts get names when the world is made. The first nation to settle a continent names it in its own tradition, and the first to settle a sea\u2019s shore often renames that sea after itself. The names show faintly on the map when you zoom out.'],
      practice: ['Practice battles', 'Short battles (about 20 turns) to learn how fighting works, found in the Challenges window: take a walled city, hold a river line against knights, or storm a fortified beach.'],
      agendas: ['Agendas and grievances', 'Every leader has a temperament (warlike, devout, scholarly and so on) that shapes what they build, research and fight for, and two agendas: a historical one everyone knows, and a hidden one revealed by an embassy or after ' + R.AGENDA_REVEAL + ' turns of contact. Agendas make a leader like or dislike you for what you do: a big army, many wonders, a different religion, cities settled close to theirs. Grievances are wrongs a nation remembers: declaring war (' + R.GRIEVANCE.war + '), capturing a city (' + R.GRIEVANCE.capture + ', a capital ' + R.GRIEVANCE.captureCapital + '), destroying one (' + R.GRIEVANCE.raze + '), breaking an alliance, spying, bullying their city-state ally, demanding tribute or preaching in their cities. Each grievance lowers their opinion of you by half its value, other nations who see it think less of you too, and grievances fade over time, faster in peace. If a nation holds ' + R.GRIEVANCE.justify + ' or more grievances against someone, its war on them is justified and costs it nothing in the eyes of the world. Talk to a leader to see exactly why they feel as they do.'],
      emergencies: ['Emergencies and competitions', 'When a nation takes another\u2019s capital or holy city, or grows far ahead of the world (a score half again the next nation\u2019s and almost a third of the world\u2019s), the World Congress calls an emergency against it. Every nation that knows the target chooses whether to join. Members fight the target with +' + Math.round(R.EMERGENCIES.bonus * 100) + '% strength and their wars on it are justified. If they retake the city (or, against a hegemon, take any city) within ' + R.EMERGENCIES.turns + ' turns, each member wins ' + R.EMERGENCIES.reward.es + ' era score and gold; if not, the target is rewarded. Every ' + R.COMPETITIONS.every + ' turns the Congress also holds a competition: the World Games (culture), a Scientific Exposition (science), a World\u2019s Fair (production) or a Grand Tour (tourism). Over ' + R.COMPETITIONS.turns + ' turns the nation that makes the most wins era score and gold; the runner-up wins era score.'],
      congress: ['World Congress', 'Founded when the first nation reaches the ' + R.ERAS[R.CONGRESS.era] + ' era, the World Congress meets every ' + R.CONGRESS.every + ' turns (scaled to the game length) to vote on two resolutions, such as a luxury ban, a trade embargo or condemnation of a nation, a world religion, arms control, patronage of the arts or a climate accord. Every nation has one delegate, plus one for each city-state it is the ally of and one in a golden or heroic age. A resolution passes with more votes for than against and stays in force until the next session. Leaders vote by their interests and their temperament, and favour proposals from nations they like.'],
      promotions: ['Experience and promotions', 'Military units earn experience in battle: ' + R.XP.win + ' XP for winning an attack (' + (R.XP.win + R.XP.upset) + ' when the odds were against them) and ' + R.XP.defend + ' for surviving one. Barbarians teach nothing past ' + R.XP.barbCap + ' XP. At ' + R.PROMO_XP.slice(0, 5).join(', ') + '\u2026 XP a unit reaches a new level and can take a promotion (a green arrow over the unit). Promotions: ' + Object.keys(R.PROMOS).map(function (k) { var P = R.PROMOS[k]; return P.name + ' (' + P.desc.replace(/\.$/, '') + ')'; }).join('; ') + '. Units trained as veterans can take the others straight away.'],
      generals: ['Great Generals', 'Every point of experience your units earn also counts towards a Great General; the first needs ' + R.GG.base + ' points and each later one ' + R.GG.growth + ' times more (Sun Tzu\u2019s Art of War adds half again). A Great General gives your land units within ' + R.GG.auraR + ' tiles +' + Math.round(R.GG.aura * 100) + '% attack and defence, and they earn +' + R.XP.gg + ' XP per fight. Keep it with your army but out of harm\u2019s way: it cannot fight. It can instead be spent to inspire the troops, found a Military Academy, or build a citadel on or beside your border: a fortress that claims the tiles around it and wounds adjacent enemies by ' + R.GG.citadelDmg + ' a turn.'],
      policies: ['Policy cards', 'Each government has slots for military, economic and civic policy cards: Despotism 1 military and 1 economic; Monarchy 2, 1 and 1; Republic 1, 2 and 1; Democracy 1, 2 and 2. Technologies unlock new cards, such as Drill Grounds (Bronze Working), Caravan Trade (Trade), Patronage (Writing) or the Five-Year Plan (Industrialization). Open the Government screen to slot them. Once adopted, cards can be rearranged only every ' + R.POLICY_EVERY + ' turns, except right after a change of government, when your new government chooses freely. Anarchy suspends all policies.'],
      events: ['Random events', 'Now and then something happens in one of your cities. Disasters: earthquakes (near hills and mountains) can bring down a building; rivers flood, losing stored food but leaving rich silt (+2 food for 15 turns); plague strikes big cities without an Aqueduct and Medicine; droughts, wildfires and great fires. Good fortune: gold rushes, bumper harvests, migrants, a scholar\u2019s breakthrough, festivals and comets. Sometimes you must choose: pay rebels or fight them, buy a merchant\u2019s luxury, take in refugees. The frequency is set in Advanced settings.'],
      natural: ['Natural wonders', 'Rare landmarks such as Mount Kilimanjaro, the Great Barrier Reef and Uluru (in their real places on the Earth map). A city working one gets extra food, shields or trade, and a city whose borders hold one gains culture every turn. Nothing can be built on them. The first nation to find each one earns gold; city-states sometimes ask you to find one.'],
      camps: ['Barbarian camps', 'Barbarian raiders on land come from camps in unclaimed land. Each camp keeps a guard and every so often sends raiders at the nearest city. Defeat the guard and move a military unit into the camp to destroy it and take its gold (more in later eras). New camps appear in wild land no one is watching; once borders cover the land they stop appearing. Raiders can still arrive by sea. Barbarians arm themselves from the nations around them and lag behind: a camp near you is guarded by units of your era or older (one era behind from the Medieval era on), and they re-arm only slowly. On easier difficulty levels they are weaker too.'],
      difficulty: ['Difficulty levels', 'Seven levels, from Settler to Deity. Prince is even: everyone plays by the same rules. Below Prince your rivals produce, research and grow more slowly, aim for fewer cities, start fewer wars, fight a little weaker, and your units defend more strongly; you get more content citizens per city, and on Settler and Chieftain an extra settler at the start. Above Prince the advantages go to your rivals instead: faster production and research, more cities, extra starting units and more aggression. Barbarians scale with the level too.'],
      maps: ['World types', 'Continents: two to four large continents and islands. One landmass: a single lobed supercontinent. Small continents: five to nine mid-sized lands. Archipelago: many islands; nations start on their own. Old & New World: all nations start in the Old World, with an empty New World across the deep ocean. Inland sea: a ring of land around a central sea. Highlands: one rugged landmass with mountain chains and many lakes. Lakeland: a broad land riddled with lakes and rivers. Serpent: one long winding continent, so most nations have only two neighbours. Shattered lands: one great land broken into pieces by narrow straits. Mirrored: the east is an exact mirror of the west, land, rivers and starting resources included, and nations start in matching pairs (fairest with an even number of nations). Hemispheres: two great continents with an ocean of islands between. Ice age: a cold world with low seas, wide lands joined by land bridges, and broad ice and tundra. Islands and a continent: one great continent amid many islands. Fractal: shapes straight from the noise. Earth: the real world. Random: any generated kind. Every generated world varies its shapes, coastlines, mountain chains, lakes and rivers; the advanced settings add sea level, climate, rainfall and world age (young worlds are rugged, old ones flat). World sizes run from Small (about 1,300 tiles) to Titanic (about 25,600 tiles, room for every nation in the game), or Custom: any width from 30 to 240 and height from 20 to 160. In the advanced settings, Start distance moves you nearer to or further from the rest, and Distance between all nations sets how many tiles apart every nation starts (never nearer; the Menu shows the distance you got).'],
      wonderrace: ['Wonder races', 'Only one nation can build each wonder. When a wonder is finished the world hears of it: a full announcement with a picture, a quotation and a fanfare (Menu → Wonder announcements sets how often). If you can see the city, the camera flies there first. A nation you have not met is named only as an unknown civilization. If a rival finishes a wonder you were building, the shields carry over to that city’s next build, or you can melt them down for the same amount of gold that turn or the next. Your advisors warn you once when a nation you have met is about five turns or less from finishing a wonder you are also building. Reports → Wonders shows a gallery of every finished wonder. Quotations marked historical come from public-domain sources; the others are written for this game.'],
      vassals: ['Vassals', 'A nation losing a war badly can surrender and become a vassal instead of fighting to the end. You can demand surrender from the Talks screen once a war has gone on for a few turns, their army is under ' + Math.round(R.VASSAL.surrender * 100) + '% of yours, and they hold few cities; rivals can demand the same of you. A vassal pays its master ' + R.VASSAL.base + ' gold a turn plus ' + R.VASSAL.perCity + ' per city (never more than a quarter of its treasury), joins every war its master fights, makes peace when its master does, and starts no wars of its own. A master defends its vassals. A vassal breaks free when its army reaches ' + Math.round(R.VASSAL.free * 100) + '% of its master\u2019s, when its master falls, or (if it is you) whenever you declare independence; a master can also release it. A conquest victory counts vassals as conquered.'],
      resources2: ['Strategic amounts and monopolies', 'Each connected source of a strategic resource supports ' + R.STRATEGIC.perSource + ' units that need it (an import or city-state share ' + R.STRATEGIC.perImport + '). When every one is in use you cannot build more of those units, though the ones you have stay. A nation that holds at least half of all the sources of a luxury on the map (at least ' + R.MONOPOLY.min + ', and more than anyone else) has a monopoly: ' + Object.keys(R.SPECIALS).filter(function (k) { return R.SPECIALS[k].kind === 'luxury'; }).map(function (k) { return R.SPECIALS[k].name + ' ' + R.MONOPOLY[k].desc.replace(/\.$/, '').toLowerCase(); }).join('; ') + '. Reports \u2192 Resources shows both.'],
      migration: ['Migration', 'Every ' + R.MIGRATION.every + ' turns, people may leave a city of size ' + R.MIGRATION.minSize + ' or more that is in disorder or starving, for a happier, well-fed city within ' + R.MIGRATION.range + ' tiles: one of your own if they can, otherwise one of a nation at peace with you. Good rulers gain people; bad ones lose them. Newcomers from abroad take a few turns to settle in.'],
      archaeology: ['Archaeology', 'Battles, destroyed cities, cleared barbarian camps and old villages leave dig sites, and a few ancient ones lie hidden from the start. Once you know Archaeology you can see them (\u26cf on the map). Archaeologists dig up an Artifact from a site and send it to your nearest city with room: a Museum holds two, and a Palace or Theater Square holds any Great Work. Each Archaeologist digs ' + U.archaeologist.digs + ' times. Digging in another nation\u2019s land annoys them.'],
      techtree: ['The tech tree', 'Research \u2192 Open the tech tree shows every technology, with lines to what it needs. Pick one to see the road to it and how long it should take, then make it your research goal: when a discovery is made, your scholars go on to the next step toward the goal on their own.'],
      halloffame: ['Hall of Fame and achievements', 'Every game you finish is recorded in the Hall of Fame (start screen or Menu), with its result, difficulty, world and score. ' + Legacy.LIST.length + ' achievements can be earned along the way. At the end of a game you can also read your nation\u2019s story: a timeline of its cities, wars, wonders, ages and eras. They are kept in this browser.'],
      espionage: ['Espionage', '(An optional rule, set before the game.) Move a Diplomat or Spy next to a foreign city and choose Station as an agent. From Nations \u2192 Espionage, give each agent a mission: ' + Object.keys(R.SPY.MISSIONS).map(function (k) { var M = R.SPY.MISSIONS[k]; return M.name + (M.turns ? ' (' + M.turns + ' turns)' : '') + ': ' + M.desc; }).join(' ') + ' Agents rank up with each success. A Diplomat or Spy stationed in your own city is a counter-agent: it makes enemy missions in your cities within ' + R.SPY.counterRange + ' tiles less likely to succeed. Caught agents cause a diplomatic incident.'],
      globe: ['A round world', 'New worlds are globes: go far enough east or west and you come back round to where you started, by land or by sea. The top and bottom rows are polar ice that no unit can cross or build on. A flat world (with edges on every side) can still be chosen under Advanced settings, and games saved before globes keep their flat map. The minimap shows the whole globe; the box on it is your view.'],
      borders: ['Open borders', 'With the optional rule on, units of a nation at peace with you may not enter your land, nor yours theirs, without an open-borders agreement. Propose one in Talks; it lasts ' + R.OB.turns + ' turns and rivals may offer one too. Allies and vassals are always open. Diplomats, Spies, Explorers, Caravans, Missionaries, Archaeologists and Great People may always pass, and ships may sail any coast. When an agreement ends, units still inside are walked home. Water tiles are never closed.'],
      ranged: ['Ranged combat and unit classes', 'Units are melee, ranged, siege, mounted, armour, naval, naval ranged or air (shown on the unit card). Ranged units (' + Object.keys(R.RANGED.units).filter(function (k) { return U[k]; }).map(function (k) { return U[k].name + (R.RANGED.units[k] > 1 ? ' (range 2)' : ''); }).join(', ') + ') shoot instead of charging: the target takes damage but the shooter takes none, and it stays where it is. A volley is ' + R.RANGED.rounds + ' rounds at ' + Math.round(R.RANGED.mul * 100) + '% of attack strength; each round won costs the target 1 health. Hover over an enemy to see the odds, the expected damage and every modifier before you attack.'],
      cborders: ['How borders grow', 'A new city claims the tiles it can work. After that its borders grow one tile at a time as it gathers culture: each new tile costs ' + R.CULTURE.tileBase + ' culture plus ' + R.CULTURE.tileGrow + ' for every tile already added, and the city picks the best tile next to its land (resources and natural wonders first). Each new culture level adds ' + R.CULTURE.levelTiles + ' tiles at once and lets the borders reach further (up to ' + R.CULTURE.radius.slice(-1)[0] + ' tiles at Legendary).'],
      conveniences: ['Orders and conveniences', 'Heal (Shift F) rests a unit until it is fully healed, then wakes it. Guard (Shift S) fortifies and wakes when enemies come near. Explore (Shift E) sends a unit (or ship) to unseen places on its own. Shift-click units to select several, then click a destination to send them all. Ctrl Z undoes a move that revealed nothing new and started nothing. In a city, Repeat keeps building the same unit. Keys 1 to 5 switch map overlays: yields, resources, borders, units at risk and city sites; a selected Settler always shows the best sites nearby. Press ? for every key. The game autosaves every turn and keeps the last five turns (Menu \u2192 Recent autosaves).'],
      villages: ['Tribal villages', 'Walk any unit into a village to see what its people offer: gold, a technology, a band of warriors, settlers or workers, new citizens for your nearest city, faith, culture or an ancient relic, training for a soldier, rest and healing, maps of the land, rumours that reveal a distant natural wonder, city-state or capital, goodwill with a city-state, a cursed treasure (gold, but your unit falls ill), or, far from home, a barbarian ambush. Rewards grow with the era; on easier levels ambushes are rarer.'],
      deals: ['Deals over time', 'In Talks you can trade gold every turn (for ' + R.DEALS.turns + ' turns) as part of an exchange, and sign a research agreement: each side pays gold now, and after ' + R.DEALS.research.turns + ' turns each learns a technology. Ending a deal early angers the other side; war ends all deals between two nations.'],
      corporations: ['Corporations', 'With The Corporation, found a corporation in a city on a luxury or strategic resource you hold (' + R.CORP.cost + ' gold; one per resource in the world, up to ' + R.CORP.max + ' per nation). Every ' + R.CORP.every + ' turns it opens a branch in another city within ' + R.CORP.range + ' tiles: yours first, then nations at peace with you. You earn ' + R.CORP.own + ' gold per branch at home and ' + R.CORP.abroad + ' per branch abroad; a city with a branch gets +' + R.CORP.host + ' trade. War closes branches.'],
      catastrophes: ['Great disasters', 'Volcanic eruptions, hurricanes and tsunamis are announced one turn ahead, so you can move units out of harm\u2019s way. ' + ['volcano', 'hurricane', 'tsunami'].map(function (k) { return R.CATASTROPHES[k].name + ': ' + R.CATASTROPHES[k].desc; }).join(' ') + ' How often they come follows the random-events setting.'],
      civilwar: ['Civil war', 'If a nation of ' + R.CIVILWAR.minCities + ' or more cities has a third of them rioting or disloyal for ' + R.CIVILWAR.turns + ' turns in a row, the unhappiest cities (up to ' + Math.round(R.CIVILWAR.maxShare * 100) + '%), furthest from the capital, break away as a new nation at war with it. You are warned a turn before.'],
      focus: ['City focus', 'Each city can specialise: ' + Object.keys(R.FOCUS).filter(function (k) { return R.FOCUS[k] && R.FOCUS[k].name; }).map(function (k) { return R.FOCUS[k].name + ' (' + R.FOCUS[k].desc.replace(/\.$/, '') + ')'; }).join('; ') + '. A focus can be changed every ' + R.FOCUS.wait + ' turns.'],
      succession: ['Leader succession', '(An optional rule, set before the game.) Leaders reign for a lifetime, then die. Their heir takes over, often with a different hidden agenda, and grudges and friendships fade by half. When your own leader dies you choose your heir\u2019s strength: ' + Object.keys(R.SUCCESSION.HEIRS).map(function (k) { return R.SUCCESSION.HEIRS[k].name + ' (' + R.SUCCESSION.HEIRS[k].desc.replace(/\.$/, '') + ')'; }).join('; ') + ', for ' + R.SUCCESSION.heirTurns + ' turns.'],
      national: ['National wonders', 'Buildings that each nation may have once: ' + Object.keys(R.BUILDINGS).filter(function (k) { return R.BUILDINGS[k].national; }).map(function (k) { return R.BUILDINGS[k].name; }).join(', ') + '. Each needs a certain building in the city and enough cities in your nation, and is lost if the city falls.'],
      mapwonders: ['Wonders that change the map', 'The Panama Canal digs a channel through the narrowest land near its city, so ships can sail from one sea to another. The Great Wall is drawn along your land borders and barbarians cannot cross it. Machu Picchu must be built beside a mountain, and every mountain your cities work gives extra food and trade.'],
      memory: ['Leaders remember', 'Rival leaders remember what you did: gifts of gold or technology, help in their wars, deals kept, pacts and promises broken, cities razed, nukes dropped and cities freed. Memories fade over about ' + R.MEMORY.half + ' turns (half as strong after that) and show in their opinion of you in Talks.'],
      regions: ['Named regions', 'Mountain ranges, deserts, forests, jungles, lakes and seas have names, which appear on the map once you have explored them. Battles, burned and razed cities leave marks on the land that fade over time.'],
      depletion: ['Resources that run out', 'Iron, saltpetre, coal, oil, aluminium and uranium run out after enough turns of work (about ' + R.DEPLETE.life.iron + ' turns for iron at standard pace). You are warned when a deposit is running low, and ' + R.DEPLETE.refind + ' turns after one runs out, prospectors find a new deposit somewhere else in the world.'],
      floods: ['Spring floods', 'In spring, rivers may flood the fields near a city: +1 food on each flooded river tile (+2 in the desert) for that spring. A flood can wash away farms, unless the city has a Flood Barrier or you have the Hoover Dam.'],
      historic: ['Historic moments', 'Each nation has a historic moment of its own, such as the Dutch Golden Age or the Viking Age, reached by meeting a goal that suits it. Reaching it begins a golden age. See every nation\u2019s goal and progress in Reports \u2192 Rival watch.'],
      whylog: ['Why rivals act', 'When a rival declares war, makes peace, signs a pact or breaks one, the reasons are recorded: a war plan, their strength, grievances, their agendas and what they remember. Read them in Reports \u2192 Rival watch, and in the declaration of any war on you. A reason from a hidden agenda stays hidden until you know that agenda.'],
      lobbying: ['Lobbying the World Congress', 'When the Congress meets, you see how each delegation is expected to vote. Once you have chosen your own vote, you can pay a delegation to vote with you; the price grows with its delegates, your era and how strongly it disagrees. Some refuse: those at war with you, those who dislike you, and those who feel too strongly.'],
      spectator: ['Watching a game', 'Watch a game (on the start screen) starts a game in which every nation is played by the computer. Turns run at the speed you choose, the camera follows the fighting, and you can show any nation in the top bar, take it over and play on, or stop. A watched game is never saved and does not count toward the Hall of Fame.'],
      admirals: ['Great Admirals', 'Experience won at sea earns Great Admiral points (not Great General points). An admiral gives ships within ' + R.GA.auraR + ' tiles +' + Math.round(R.GA.aura * 100) + '% strength and +' + R.GA.heal + ' health a turn. Spend one to raise a fleet (' + R.GA.fleet + ' veteran warships of the best kind you can build), to make a famous voyage (charts the seas around, brings gold and culture), or to start a celebration.'],
      battles: ['Famous battles', 'When ' + R.BATTLES.clashes + ' or more clashes are fought in one place without a long pause, the battle is remembered: it is named after the nearest city or region and marked on the map with crossed swords. Hover over it, or click it, to read who fought and who carried the day.'],
      notify: ['Notifications', 'Messages slide in at the top left. Hover over one to keep it, click it to go to the place it is about, or press \u00d7 to dismiss it. In Menu \u2192 Notifications, choose for each kind of message whether it pops up, stays until clicked, or goes only to the log (counted on the Log button).'],
      groups: ['Control groups', 'Select units (Shift+click adds more) and press Shift+1 to 9 to keep them as a numbered group. Alt+1 to 9, or a click on the group bar beside the unit panel, selects them again.'],
      weather: ['Weather that matters', '(An optional rule, on by default.) The storms drawn on the map are real: a storm at sea costs ships in open water ' + R.WEATHER.storm + ' health a turn (' + R.WEATHER.stormOld + ' for early galleys), never sinking them; ships in port are safe. A blizzard slows land units caught in it by one move. You are warned a turn ahead.'],
      pirates: ['Pirates', '(An optional rule, on by default.) Once someone can make maps, pirate coves appear on lonely coasts far from any city. Their ships sit on sea trade routes (which earn nothing while they do), raid farms and mines on the shore and attack weak ships. Take a cove with a land unit for ' + R.PIRATES.reward + ' times the reward of a barbarian camp.'],
      floods2: ['Great floods', 'Now and then a spring flood bursts into a city on a river: half its stored food is lost and it may lose a citizen, but the silt then gives +2 food for 15 turns. Warming makes them more common; a Flood Barrier or the Hoover Dam prevents them.'],
      wonderscale: ['Wonders grow dearer', 'Each world wonder a nation already holds beyond the first ' + R.WONDER_FREE + ' makes its next wonder ' + Math.round(R.WONDER_SCALE * 100) + '% dearer, so no one nation easily takes them all.'],
      scenarios: ['Scenarios', 'Set starts on the map of the real world (Scenarios on the start screen): ' + R.SCENARIOS.map(function (s) { return s.name; }).join(', ') + '. Each has goals and a time limit; press Goals at the top of the screen to see how you are doing.'],
      daily: ['The daily challenge', 'Every day a new world, the same for everyone: the date chooses the map, your nation and your rivals. The game runs ' + R.DAILY.turns + ' turns at the quick pace, and your score and rank are kept as your result for the day. The weekly challenge (Challenges on the start screen) is the same idea over a whole week, on a bigger world.'],
      wevents: ['World events', 'The Olympic Games, the Grand Tour, the great Expedition and the World\u2019s Fair come round about every ' + R.WORLD_EVENTS.every + ' turns from turn ' + R.WORLD_EVENTS.start + '. Each lasts ' + R.WORLD_EVENTS.lasts + ' turns: pay the entry fee (it rises with your era) and the entrant who does best at what the event measures (happiness, culture, science or production) wins a prize. Press Event at the top of the screen.'],
      polders: ['Polders and new forests', 'Workers can drain a marsh or shallow coastal water next to your land into a polder (rich farmland, Economics, ' + R.IMPROVE.polder.time._ + ' turns) and plant a forest on open grassland or plains (Natural History, ' + R.IMPROVE.plant.time._ + ' turns). The Dutch build polders twice as fast.'],
      airlift: ['Airlifts', 'A land unit that has not moved this turn, in a city with an Airport, can fly to any other of your cities with an Airport. Each airport sends one unit a turn.'],
      altleaders: ['Alternative leaders', 'Some nations can be led by a second historical leader: Julius Caesar for the Romans, Victoria for the English, Peter the Great for the Russians and others. Pick the leader under the nation on the start screen. They bring a small trait of their own, another historical agenda and personality, and a different portrait; rivals are sometimes led by theirs.'],
      citypaths: ['City paths', 'A game option (on unless you turn it off under Advanced rules). At size ' + R.CITYPATH.size + ' each city chooses what it will be known for, for good: ' + Object.keys(R.CITYPATH.kinds).map(function (k) { return R.CITYPATH.kinds[k].name + ' (' + R.CITYPATH.kinds[k].desc.replace(/\.$/, '') + ')'; }).join('; ') + '. Its skyline shows the choice.'],
      goods: ['Trade goods and fashions', 'Every trade route carries goods each way: a luxury from the city\u2019s own land if it has one, otherwise a good of its culture, such as porcelain, wool cloth or incense. A foreign good that your nation does not have itself comes into fashion, and each fashion counts as a luxury (up to ' + R.GOODS.max + '). See Reports \u2192 Resources and each city\u2019s trade routes.'],
      fords: ['Fords and bridges', 'A game option (off unless you turn it on under Advanced rules). A land unit that steps onto a river where there is no ford, road or bridge needs all its moves for it, so rivers become real lines of defence. Fords are marked on the map with stepping stones.'],
      conference: ['Peace conferences', 'When several wars are going on among three or more nations, a nation outside them may call a peace conference. If everyone signs, every one of those wars ends at once. Each side keeps the cities it took in these wars if it took more than it lost; otherwise they go back. If anyone refuses, the conference fails.'],
      voyage: ['Sailing round the world', 'A ship that sails through every one of the ' + R.VOYAGE.sectors + ' slices of the world\u2019s longitude and then comes home to one of your cities has sailed round the world (on a flat map: across it and back). The unit panel shows how far a ship has got. The first nation to do it wins ' + R.VOYAGE.gold + ' gold (more in later eras) and ' + R.VOYAGE.cul + ' culture in the home port; later nations win ' + R.VOYAGE.later + ' gold.'],
      memorials: ['Memorials', 'When a Great General, Great Admiral or other great person dies or is spent, their home city raises a memorial: a statue in the city view and +' + R.MEMORIAL.cul + ' culture (up to ' + R.MEMORIAL.max + ' memorials count in one city). Hover over the memorials in the city screen to read whom they honour.'],
      obituaries: ['Obituaries and declarations', 'When a nation you know falls, the World Chronicle prints its obituary: how long it lasted, how large it grew, its wonders, its faith and who took its last city. When a rival declares war on you, its declaration is written down with its reasons and kept with its letters.'],
      anthems: ['National anthems', 'Every nation has its own short anthem, made up from its name in the musical scale of its culture. You hear a nation\u2019s anthem when you meet it, your own at the start of a golden age, after a great deed and when you win, and a slow, sad version when a nation falls. In the Nations screen the \u266a button plays any nation\u2019s anthem. Turn them off in the Menu.'],
      histvideo: ['History as a video', 'Reports \u2192 World replay (and games in the Hall of Fame) can save the history of borders as a video file, with the years and the great news of each moment, to keep or share. It plays the history once while it records, so it takes about half a minute.'],
      yournation: ['Nations of your own', 'On the start screen, \u201cYour own\u2026\u201d makes a nation: its name, land, leader, colour and city names; an ability, a unique unit and a unique building borrowed from the nations of the game; the look of its cities and of its leader; and where it begins on the Earth map. It is kept in this browser and can be played like any other nation (also in hotseat). It never turns up as a rival unless you choose it. A saved game carries it with it.'],
      spaceage: ['The space age', 'Once the Apollo Program is built anywhere in the world, every nation with the right technology can launch its own projects, one of each per nation: Spy Satellites (you see the whole world as it is), Weather Satellites (storms, blizzards and droughts no longer hurt you), the Moon Landing (the first nation to land begins a golden age and gains ' + R.ORBIT.moonFirst + ' culture), Communication Satellites (+1 content and +1 culture in every city), the Orbital Telescope (+10% science everywhere) and the Space Station (spaceship parts built 25% faster).'],
      parks: ['National parks', 'Workers who know Natural History can make a national park on unspoiled wild land of your own (forest, jungle, hills, mountains, marsh, tundra, glacier or desert with nothing built on it). Nothing may be built there again. Each park gives its city +' + R.PARKS.cul + ' culture (+' + R.PARKS.nw + ' more beside a natural wonder); a city with ' + R.PARKS.content[0] + ' park gains a content citizen, with ' + R.PARKS.content[1] + ' a second.'],
      rivalwords: ['A rival\u2019s view of you', 'When you talk to a leader, they tell you in their own words what they think of you, and what would change their mind: peace, a gift, a trade route, standing with them against an enemy, or whatever their agendas care about.'],
      letters: ['Ambassadors\u2019 letters', 'Now and then a rival leader writes to you about something you did lately: a wonder, a battle, a city taken, a golden age, a new faith, a landing on the Moon. What they write depends on what they think of you and on their agendas. Old letters are kept in the Talk screen of each nation. Menu: letters can open as they arrive, or wait for you there.'],
      nicknames: ['City nicknames', 'Every ' + R.NICKS.every + ' turns, titles such as the City of Scholars, the Iron Port, the Golden City or the Eternal City go to the one city in the world that best earns each. A title moves on when another city overtakes it. Titles show on the map, in the city screen and in the chronicle.'],
      hotseat: ['Hotseat', 'Two to four people can play on one computer: choose the number of players and their nations on the start screen. Each takes their turn in order, with a screen hiding the map between them, and the rivals move after the last player. Requests from rivals, the World Congress and the United Nations wait for each player\u2019s own turn. The game goes on while any player lives.'],
      editor: ['The map editor', 'Map editor on the start screen: paint terrain, rivers and resources with a brush, place numbered start positions, then save the map in this browser, export it as a file to share, or play it. Left button paints, right button drags the map, Ctrl+Z undoes.'],
      worldnews: ['The world news', 'Each time the world enters a new era, and every 60 turns, a newspaper in the style of its time reports the great events you know of. Read past editions from Nations \u2192 World news.'],
      seasons: ['Seasons and weather', 'The map shows the seasons, two turns each: snow far north and south and on high ground in winter, autumn colours in the forests, and passing storms. They do not change the rules. Turn them off in the Menu.'],
      space: ['The space race', 'Once any nation builds the Apollo Program, nations with Space Flight can build spaceship Structurals (which need Aluminium), with Plastics Components and with Superconductors Modules. Launch from the Nations screen. More Components make the flight shorter; if your capital falls during the flight the ship is lost.']
    };
    function list(c0) {
      if (c0 === 'concepts') return Object.keys(CONCEPTS).map(function (k) { return [k, CONCEPTS[k][0]]; });
      if (c0 === 'units') return Object.keys(U).filter(function (k) { return U[k].tech !== 'nobuild' || U[k].gp; }).map(function (k) { return [k, U[k].name]; });
      if (c0 === 'buildings') return Object.keys(R.BUILDINGS).filter(function (k) { return !R.BUILDINGS[k].wonder; }).map(function (k) { return [k, R.BUILDINGS[k].name]; });
      if (c0 === 'wonders') return Object.keys(R.BUILDINGS).filter(function (k) { return R.BUILDINGS[k].wonder; }).map(function (k) { return [k, R.BUILDINGS[k].name]; });
      if (c0 === 'techs') return R.TECHS.map(function (t) { return [t.id, t.name]; });
      if (c0 === 'terrain') return Object.keys(TT).map(function (k) { return [k, TT[k].name]; });
      if (c0 === 'resources') return Object.keys(SP).map(function (k) { return [k, SP[k].name]; });
      if (c0 === 'govs') return Object.keys(R.GOVS).map(function (k) { return [k, R.GOVS[k].name]; });
      if (c0 === 'nations') return R.CIVS.map(function (cc, i) { return [String(i), cc.name]; });
      if (c0 === 'cstates') return R.CITY_STATES.map(function (cc, i) { return [String(i), cc.name]; });
      if (c0 === 'natural') return Object.keys(R.NATURAL).map(function (k) { return [k, R.NATURAL[k].name]; });
    }
    function techName(t) { return t && t !== 'nobuild' && E.TECH[t] ? E.TECH[t].name : t === 'nobuild' ? 'cannot be built' : 'none'; }
    function link(c0, k, label) { return '<a href="#" class="plink" data-pc="' + c0 + '" data-pk="' + k + '">' + esc(label) + '</a>'; }
    function article(c0, k) {
      var h = '';
      if (c0 === 'concepts') return '<h3>' + CONCEPTS[k][0] + '</h3><p>' + esc(CONCEPTS[k][1]) + '</p>';
      if (c0 === 'units') {
        var u = U[k];
        h = '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="128" height="128" style="width:96px;height:96px"></canvas><div><h3 style="margin:0">' + esc(u.name) + '</h3><div style="color:var(--mute)">' + esc(unitBlurb(k)) + '</div></div></div>';
        h += '<table style="margin-top:10px"><tbody><tr><td>Attack / Defence / Moves</td><td class="num">' + u.a + ' / ' + u.d + ' / ' + u.m + '</td></tr><tr><td>Cost</td><td class="num">' + (u.cost || '—') + ' shields</td></tr><tr><td>Requires</td><td>' + (u.tech && u.tech !== 'nobuild' ? link('techs', u.tech, techName(u.tech)) : techName(u.tech)) + (u.res ? ' and ' + link('resources', u.res, SP[u.res].name) : '') + '</td></tr>' +
          (u.up ? '<tr><td>Upgrades to</td><td>' + link('units', u.up, U[u.up].name) + '</td></tr>' : '') + (u.replaces ? '<tr><td>Replaces</td><td>' + link('units', u.replaces, U[u.replaces].name) + ' for the ' + esc(u.civ) + '</td></tr>' : '') + '</tbody></table>';
        return h;
      }
      if (c0 === 'buildings' || c0 === 'wonders') {
        var b = R.BUILDINGS[k];
        h = '<h3>' + esc(b.name) + '</h3><p>' + esc(b.desc) + '</p><table><tbody><tr><td>Cost</td><td class="num">' + (b.cost || '—') + ' shields</td></tr><tr><td>Requires</td><td>' + (b.tech && b.tech !== 'nobuild' ? link('techs', b.tech, techName(b.tech)) : techName(b.tech)) + (b.res ? ' and ' + link('resources', b.res, SP[b.res].name) : '') + (b.req ? ' and a ' + link('buildings', b.req, R.BUILDINGS[b.req].name) : '') + '</td></tr>' +
          (b.up ? '<tr><td>Upkeep</td><td class="num">' + b.up + ' gold</td></tr>' : '') + (b.cult ? '<tr><td>Culture</td><td class="num">+' + b.cult + ' a turn</td></tr>' : '') + (b.national ? '<tr><td>National wonder</td><td>One per nation' + (b.natNeed ? '; needs a ' + link('buildings', b.natNeed, R.BUILDINGS[b.natNeed].name) + ' in the city' : '') + (b.natCities ? ' and ' + b.natCities + ' cities' : '') + '</td></tr>' : '') + (b.replaces ? '<tr><td>Replaces</td><td>' + link('buildings', b.replaces, R.BUILDINGS[b.replaces].name) + ' for the ' + esc(b.civ) + '</td></tr>' : '') + '</tbody></table>';
        if (b.wonder && E.S && E.S.wonders && E.S.wonders[k] != null) { var wc = E.cityById(E.S.wonders[k]); h += '<p style="color:var(--mute)">' + (wc ? 'Built in ' + esc(wc.name) + '.' : 'Built, since destroyed.') + '</p>'; }
        return h;
      }
      if (c0 === 'techs') {
        var t = E.TECH[k], un = E.unlocks(k, E.S && started ? me : null), later = R.TECHS.filter(function (o) { return o.req.indexOf(k) >= 0; });
        h = '<h3>' + esc(t.name) + '</h3><p style="color:var(--mute)">' + R.ERAS[t.era] + ' era</p><table><tbody><tr><td>Requires</td><td>' + (t.req.length ? t.req.map(function (q) { return link('techs', q, E.TECH[q].name); }).join(', ') : 'nothing') + '</td></tr>' +
          '<tr><td>Leads to</td><td>' + (later.length ? later.map(function (o) { return link('techs', o.id, o.name); }).join(', ') : '—') + '</td></tr>';
        var rv = Object.keys(SP).filter(function (q) { return SP[q].reveal === k; });
        if (rv.length) h += '<tr><td>Reveals</td><td>' + rv.map(function (q) { return link('resources', q, SP[q].name); }).join(', ') + '</td></tr>';
        return h + '</tbody></table>' + techGivesHtml(k, E.S && started ? me : null, true);
      }
      if (c0 === 'terrain') {
        var tt = TT[k];
        h = '<h3>' + esc(tt.name) + '</h3><table><tbody><tr><td>Food / Shields / Trade</td><td class="num">' + tt.f + ' / ' + tt.p + ' / ' + tt.t + '</td></tr>' + (tt.water ? '' : '<tr><td>Movement cost</td><td class="num">' + tt.move + '</td></tr><tr><td>Defence</td><td class="num">' + (tt.def > 1 ? '+' + Math.round((tt.def - 1) * 100) + '%' : 'normal') + '</td></tr>') +
          '<tr><td>Resources found here</td><td>' + Object.keys(SP).filter(function (q) { return SP[q].on.indexOf(k) >= 0; }).map(function (q) { return link('resources', q, SP[q].name); }).join(', ') + '</td></tr>';
        var jobs = Object.keys(R.IMPROVE).filter(function (q) { return R.IMPROVE[q].on.indexOf(k) >= 0; }).map(function (q) { return R.IMPROVE[q].name; });
        if (jobs.length) h += '<tr><td>Workers can build</td><td>' + esc(jobs.join(', ')) + '</td></tr>';
        return h + '</tbody></table>' + (k === 'ocean' ? '<p>Ocean more than two tiles from land is deep: Triremes and Longships cannot sail there.</p>' : '');
      }
      if (c0 === 'resources') {
        var sp = SP[k];
        h = '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="48" height="48" style="width:48px;height:48px"></canvas><h3 style="margin:0">' + esc(sp.name) + '</h3></div><p style="color:var(--mute)">' + { food: 'Food resource: a richer tile.', strategic: 'Strategic resource: needed for some units and buildings.', luxury: 'Luxury: one content citizen in every city of the nation that owns it.' }[sp.kind] + '</p>';
        h += '<table><tbody><tr><td>Bonus</td><td class="num">+' + sp.f + ' food, +' + sp.p + ' shields, +' + sp.t + ' trade</td></tr><tr><td>Found on</td><td>' + sp.on.map(function (q) { return link('terrain', q, TT[q].name); }).join(', ') + '</td></tr>' + (sp.reveal ? '<tr><td>Visible after</td><td>' + link('techs', sp.reveal, E.TECH[sp.reveal].name) + '</td></tr>' : '');
        var needs = Object.keys(U).filter(function (q) { return U[q].res === k; }).map(function (q) { return link('units', q, U[q].name); }).concat(Object.keys(R.BUILDINGS).filter(function (q) { return R.BUILDINGS[q].res === k; }).map(function (q) { return link('buildings', q, R.BUILDINGS[q].name); }));
        if (needs.length) h += '<tr><td>Needed for</td><td>' + needs.join(', ') + '</td></tr>';
        if (R.MONOPOLY[k] && R.MONOPOLY[k].desc) h += '<tr><td>Monopoly</td><td>' + esc(R.MONOPOLY[k].desc) + '</td></tr>';
        if (sp.on.length === 1 && sp.on[0] === 'ocean') h += '<tr><td>Fishing boats</td><td>' + esc(boatText(k)) + '</td></tr>';
        return h + '</tbody></table>';
      }
      if (c0 === 'govs') { var g = R.GOVS[k]; return '<h3>' + esc(g.name) + '</h3><p>' + esc(g.desc) + '</p><table><tbody><tr><td>Requires</td><td>' + (g.tech ? link('techs', g.tech, techName(g.tech)) : 'nothing') + '</td></tr><tr><td>Highest science or luxury rate</td><td class="num">' + g.rate + '%</td></tr><tr><td>Units supported free per city</td><td class="num">' + g.free + '</td></tr><tr><td>Martial law</td><td class="num">' + (g.martial ? 'up to ' + g.martial + ' units' : 'none') + '</td></tr></tbody></table>'; }
      if (c0 === 'nations') {
        var nc = R.CIVS[+k];
        return '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="192" height="192" style="width:96px;height:96px;border-radius:12px"></canvas><div><h3 style="margin:0">The ' + esc(nc.name) + '</h3><div style="color:var(--mute)">' + esc(nc.land) + ' · led by ' + esc(nc.leader) + '</div></div></div>' +
          '<p><b>' + esc(nc.ability.name) + ':</b> ' + esc(nc.ability.desc) + '</p><p>Unique unit: ' + link('units', nc.uu, U[nc.uu].name) + ' (replaces ' + esc(U[U[nc.uu].replaces].name) + '). Unique building: ' + link('buildings', nc.ub, R.BUILDINGS[nc.ub].name) + ' (replaces ' + esc(R.BUILDINGS[R.BUILDINGS[nc.ub].replaces].name) + ').</p>' +
          (R.LEADER_TRAITS[nc.name] ? '<p><b>' + esc(nc.leader) + '\u2019s trait, ' + esc(R.LEADER_TRAITS[nc.name].name) + ':</b> ' + esc(R.LEADER_TRAITS[nc.name].desc) + '</p>' : '') +
          '<p><b>Temperament:</b> ' + (function () { var P = R.PERSONALITY[nc.name] || [], fl = R.FLAVORS.map(function (f, i) { return [f, P[i] || 5]; }).sort(function (a, b) { return b[1] - a[1]; }); var out = [R.FLAVOR_NAMES[fl[0][0]], R.FLAVOR_NAMES[fl[1][0]]]; if ((P[0] || 5) <= 3) out[1] = R.FLAVOR_NAMES.peace; return esc(out.join(', ')); })() + '. <b>Agenda:</b> ' + (R.AGENDA_OF[nc.name] ? esc(R.AGENDA_OF[nc.name][1]) + ' — ' + esc(R.AGENDAS[R.AGENDA_OF[nc.name][0]].desc) : 'none') + ' Every leader also has a hidden agenda, different each game.</p>' +
          '<p style="color:var(--mute)">Cities: ' + esc(nc.cities.join(', ')) + '.</p>';
      }
      if (c0 === 'natural') {
        var Nw = R.NATURAL[k], inW = E.S && started ? (E.S.nws || []).filter(function (w) { return w.k === k; })[0] : null, seen = inW && (myCiv().nwSeen || {})[k];
        var first = E.S && E.S.nwFirst && E.S.nwFirst[k] != null ? E.civ(E.S.nwFirst[k]) : null;
        return '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="256" height="224" style="width:128px;height:112px;border-radius:12px;background:#1a211d"></canvas><div><h3 style="margin:0">' + esc(Nw.name) + '</h3><div style="color:var(--mute)">Natural wonder \u00b7 ' + (Nw.kind === 'water' ? 'at sea' : esc(R.TERRAIN[Nw.set].name.toLowerCase())) + '</div></div></div>' +
          '<p>' + esc(Nw.desc) + '</p><p>' + nwYieldText(Nw) + ' The first nation to find it gains ' + R.NW_FIND.first + ' gold (+' + R.NW_FIND.perEra + ' per era); later finders ' + R.NW_FIND.later + '.</p>' +
          '<p style="color:var(--mute)">' + (inW ? (seen ? 'In this world, and you have found it' + (first ? ' (first found by ' + esc(first.id === me ? 'you' : 'the ' + first.name) + ')' : '') + '.' : 'Somewhere in this world, not yet found.') : 'Not in this world.') + ' On the Earth map it sits in its real place.</p>';
      }
      if (c0 === 'cstates') {
        var cst = R.CITY_STATES[+k], cty = R.CS.TYPES[cst.type], live = E.S && started ? E.S.civs.filter(function (o) { return o.cs && o.name === cst.name; })[0] : null;
        return '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="192" height="192" style="width:96px;height:96px;border-radius:12px"></canvas><div><h3 style="margin:0">' + esc(cst.name) + '</h3><div style="color:var(--mute)">' + cty.name + ' city-state \u00b7 ruled by ' + esc(cst.leader) + '</div></div></div>' +
          '<p>' + esc(cty.desc) + (cst.lux ? ' Its luxury is ' + link('resources', cst.lux, R.SPECIALS[cst.lux].name) + '.' : '') + '</p><p><b>Ally bonus:</b> ' + esc(cst.bonus) + '</p>' +
          '<p style="color:var(--mute)">' + (live ? (myCiv().met[live.id] ? (live.alive ? 'In this world. Your standing: ' + esc({ ally: 'ally', friend: 'friend', neutral: 'neutral', angry: 'angry', war: 'at war' }[E.csStatus(live, me)]) + ', influence ' + E.csInf(live, me) + '.' : 'In this world, but conquered.') : 'Somewhere in this world, not yet met.') : 'Not in this world.') + ' On the Earth map it sits in its historical place.</p>' +
          '<p>' + link('concepts', 'citystates', 'How city-states work') + '</p>';
      }
      return h;
    }
    var curC = cat || 'concepts', curK = key || list(curC)[0][0], query = '', textIdx = null;
    /* search every article: titles first, then words anywhere in the text */
    function searchHits(q) {
      q = q.toLowerCase().trim(); if (q.length < 2) return null;
      if (!textIdx) { textIdx = {}; CATS.forEach(function (c) { list(c[0]).forEach(function (it) { var t = ''; try { t = article(c[0], it[0]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase(); } catch (e) { } textIdx[c[0] + '|' + it[0]] = t; }); }); }
      var hits = [];
      CATS.forEach(function (c) {
        list(c[0]).forEach(function (it) {
          var nm = String(it[1]).toLowerCase(), sc = nm === q ? 4 : nm.indexOf(q) === 0 ? 3 : nm.indexOf(q) >= 0 ? 2 : (textIdx[c[0] + '|' + it[0]] || '').indexOf(q) >= 0 ? 1 : 0;
          if (sc) hits.push({ c: c[0], cn: c[1], k: it[0], n: it[1], s: sc });
        });
      });
      return hits.sort(function (a, b) { return b.s - a.s || (a.n < b.n ? -1 : 1); }).slice(0, 80);
    }
    function listHtml() {
      var hits = searchHits(query);
      if (!hits) return list(curC).map(function (q) { return '<button class="' + (q[0] === curK ? 'on' : '') + '" data-pk="' + q[0] + '" data-pc="' + curC + '">' + esc(q[1]) + '</button>'; }).join('');
      if (!hits.length) return '<p style="color:var(--mute);padding:6px">Nothing found for \u201c' + esc(query) + '\u201d.</p>';
      return hits.map(function (q) { return '<button class="' + (q.c === curC && String(q.k) === String(curK) ? 'on' : '') + '" data-pk="' + q.k + '" data-pc="' + q.c + '">' + esc(q.n) + ' <small style="color:var(--mute)">' + esc(q.cn) + (q.s === 1 ? ' \u00b7 in text' : '') + '</small></button>'; }).join('');
    }
    function bindList() { $('mbody').querySelectorAll('[data-pk]').forEach(function (b) { b.onclick = function (ev) { ev.preventDefault(); curC = b.dataset.pc; curK = b.dataset.pk; render(); }; }); }
    function render() {
      var h = '<input id="pSearch" type="search" placeholder="Search the Civilopedia\u2026" value="' + esc(query) + '" style="width:100%;margin-bottom:8px;background:rgba(0,0,0,.35);color:inherit;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:8px 12px;font:inherit;font-size:15px" autocomplete="off">' + '<div class="tabs">' + CATS.map(function (q) { return '<button class="tab' + (q[0] === curC ? ' on' : '') + '" data-pcat="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
        '<div class="pedia"><div class="plist">' + listHtml() + '</div><div class="part">' + article(curC, curK) + '</div></div>';
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-pcat]').forEach(function (b) { b.onclick = function () { curC = b.dataset.pcat; curK = list(curC)[0][0]; query = ''; render(); }; });
      bindList();
      $('pSearch').oninput = function () { query = this.value; $('mbody').querySelector('.plist').innerHTML = listHtml(); bindList(); };
      $('pSearch').onkeydown = function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { var f = $('mbody').querySelector('.plist [data-pk]'); if (f) f.click(); } if (ev.key === 'Escape') { if (query) { query = ''; this.value = ''; this.oninput(); } else closeModal(); } };
      var ic = $('pIcon');
      if (ic) {
        var g2 = ic.getContext('2d');
        if (curC === 'units') Render.paintUnit(ic, curK, started ? myCiv().color : '#c23a2b');
        else if (curC === 'resources') g2.drawImage(Render.specialSprite(curK), 0, 0, 48, 48);
        else if (curC === 'nations') { var nc2 = R.CIVS[+curK]; g2.drawImage(Render.portrait(nc2.name, nc2.color, 96), 0, 0, 192, 192); }
        else if (curC === 'natural') g2.drawImage(Render.nwSprite(curK), 0, 0, 256, 224);
        else if (curC === 'cstates') { var cs2 = R.CITY_STATES[+curK]; g2.drawImage(Render.csEmblem(cs2.type, cs2.color, 96), 0, 0, 192, 192); }
      }
      var sc = $('mbody').querySelector('.plist .on'); if (sc) sc.scrollIntoView({ block: 'nearest' });
    }
    showModal('Civilopedia', '');
    render();
    if (!key) setTimeout(function () { var ps = $('pSearch'); if (ps) ps.focus(); }, 30);
  }


  /* ---------- the race to victory: every nation's progress on each path, and what you still need ---------- */
  var VIC_INFO = {
    conquest: ['Conquest', 'Take or make vassals of every other nation.'],
    space: ['Space race', 'Build ' + R.SPACE.minS + ' structurals, ' + R.SPACE.minC + ' components and ' + R.SPACE.minM + ' module, launch, and keep your capital until it arrives.'],
    culture: ['Culture', 'In the Modern era or later, have more of each nation\u2019s people visit you (tourism) than they have culture at home.'],
    diplo: ['Diplomacy', 'Build the United Nations, then win ' + Math.round(R.UN.need * 100) + '% of the world\u2019s people in its vote for World Leader.'],
    score: ['Score', 'Have the highest score when the game ends.']
  };
  /* "Greeks, Aztecs and 2 nations you have not met" */
  function nameList(ids) {
    var known = ids.filter(function (id) { return myCiv().met[id]; }).map(function (id) { return 'the ' + E.civ(id).name; }), unk = ids.length - known.length;
    if (unk) known.push(unk + (known.length ? ' more' : '') + ' nation' + (unk === 1 ? '' : 's') + ' you have not met');
    return known.length > 1 ? known.slice(0, -1).join(', ') + ' and ' + known[known.length - 1] : known[0] || '';
  }
  function victoryHtml() {
    var S = E.S, st = E.victoryStatus(), mine = st.filter(function (r) { return r.id === me; })[0], h = '';
    h += '<p style="color:var(--mute);margin-top:0">How close each nation is to winning. Nations you have not met are shown without their names. Shift W opens this screen.</p>';
    Object.keys(VIC_INFO).forEach(function (k) {
      if (mine && !mine.v[k].on) return;
      var rows = st.slice().sort(function (a, b) { return b.v[k].p - a.v[k].p; });
      h += '<div style="margin:14px 0 6px"><b style="font-size:16px">' + VIC_INFO[k][0] + '</b> <span style="color:var(--mute);font-size:13px">' + esc(VIC_INFO[k][1]) + '</span></div>';
      rows.forEach(function (r) {
        var cv = E.civ(r.id), known = r.id === me || myCiv().met[r.id], v = r.v[k], pc = Math.round(v.p * 100);
        var col = r.id === me ? 'var(--gold)' : known ? cv.color : '#777';
        h += '<div style="display:grid;grid-template-columns:150px 1fr 46px;gap:8px;align-items:center;font-size:13.5px;margin:3px 0">' +
          '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis' + (r.id === me ? ';font-weight:700' : '') + '">' + (known ? esc(r.id === me ? 'You' : cv.name) : 'Unknown nation') + '</span>' +
          '<span title="' + esc(known ? v.note : '') + '" style="position:relative;height:14px;background:rgba(255,255,255,.07);border-radius:7px;overflow:hidden"><span style="position:absolute;left:0;top:0;bottom:0;width:' + Math.max(1, pc) + '%;background:' + col + ';opacity:.85"></span></span>' +
          '<span class="num" style="text-align:right">' + pc + '%</span></div>';
        if (r.id === me) h += '<div style="font-size:12.5px;color:var(--mute);margin:-1px 0 4px 158px">' + esc(v.note) + (k === 'conquest' && v.left && v.left.length ? ': ' + esc(nameList(v.left)) : '') + (k === 'culture' && v.left && v.left.length ? '; still to win over: ' + esc(nameList(v.left)) : '') + '</div>';
      });
    });
    return h;
  }
  /* ---------- first contact and the turn report ---------- */
  var turnNews = [];
  function firstContact(o) {
    if (!o.cs && window.Sound && Sound.anthem) Sound.anthem(o.name, styleOf(o), false);
    if (o.cs) {
      var ty = R.CS.TYPES[o.cs.type];
      showModal('A city-state', '<div class="talkhead"><canvas id="fcPortrait" width="192" height="192"></canvas><div>' +
        '<p style="font-size:17px;margin:0">You have found <b>' + esc(o.name) + '</b>, an independent ' + esc(ty.name.toLowerCase()) + ' city-state.</p>' +
        '<p class="greet">\u201c' + esc(csGreeting(o)) + '\u201d</p></div></div>' +
        '<p style="font-size:14.5px;margin:12px 0 0">' + esc(ty.desc) + ' <b style="color:var(--gold)">Ally bonus:</b> ' + esc(R.CITY_STATES[o.cs.t].bonus) + '</p>' +
        '<p style="font-size:14px;color:var(--mute)">City-states never expand. Win their favour with gifts of gold or units, by completing their quests and by protecting them. Reach ' + R.CS.friend + ' influence to become a friend, and ' + R.CS.ally + ' (more than any rival) to become their ally: the ally also gets their resources and their United Nations vote.</p>' +
        '<div class="go"><button class="btn primary" id="fcTalk">Visit ' + esc(o.name) + '</button><button class="btn" data-close>Close</button></div>');
      $('fcPortrait').getContext('2d').drawImage(Render.csEmblem(o.cs.type, o.color, 96), 0, 0, 192, 192);
      $('fcTalk').onclick = function () { closeModal(); openCS(o); };
      return;
    }
    var t = R.CIVS[o.ci] || {};
    var h = '<div class="talkhead"><canvas id="fcPortrait" width="288" height="288"></canvas><div>' +
      '<p style="font-size:17px;margin:0">You have met the <b>' + esc(o.name) + '</b> of ' + esc(o.land) + ', led by ' + esc(o.leader) + '.</p>' +
      '<p class="greet">\u201c' + esc(greeting(o)) + '\u201d</p></div></div>' +
      (t.ability ? '<p style="font-size:14.5px;margin:12px 0 0"><b>' + esc(t.ability.name) + ':</b> ' + esc(t.ability.desc) + ' Their unique unit is the ' + esc(U[t.uu].name) + ' and their unique building the ' + esc(R.BUILDINGS[t.ub].name) + '.</p>' : '') +
      '<p style="font-size:14px;color:var(--mute)">Their cities and units are shown in <span class="sw" style="background:' + o.color + '"></span>this colour. You can talk to them from the Nations screen.</p>' +
      '<div class="go"><button class="btn primary" id="fcTalk">Talk to the ' + esc(o.name) + '</button><button class="btn" data-close>Close</button></div>';
    showModal('First contact', h);
    Render.liveLeader($('fcPortrait'), o.name, o.color, E.eraOf(o), leaderMood(o), { talk: 2200 });
    $('fcTalk').onclick = function () { closeModal(); openTalk(o); };
  }
  /* the turn digest: shown as a panel at the side (the default), as a window, or not at all (Menu) */
  function digestMode() { try { return localStorage.getItem('con.digest') || 'panel'; } catch (e) { return 'panel'; } }
  var digestOpen = true;
  function hideDigest() { var d = $('digest'); if (d) d.hidden = true; }
  function showDigest(o) {
    var d = $('digest'); if (!d) return;
    var cities = [], places = [], h = '', n = 0;
    function sect(title, list, col, isCity) {
      if (!list.length) return;
      n += list.length;
      h += '<div class="dg-h" style="color:' + col + '">' + title + ' <span>' + list.length + '</span></div>';
      list.forEach(function (r) {
        if (isCity) { cities.push(r[0]); h += '<div class="dg-r" data-dgc="' + (cities.length - 1) + '"><b>' + esc(r[0].name) + '</b> ' + esc(r[1]) + '</div>'; }
        else if (r && r.t) { places.push(r); h += '<div class="dg-r dg-t" data-dgp="' + (places.length - 1) + '" style="cursor:pointer" title="Show on the map">' + esc(r.t) + ' \u2192</div>'; }
        else h += '<div class="dg-r dg-t">' + (typeof r === 'string' && r.indexOf('<') >= 0 ? r : esc(r)) + '</div>';
      });
    }
    sect('Under threat', o.danger, '#ff8a70', true);
    sect('Need attention', o.rows.map(function (r) { return [r[0], r[2]]; }), '#e0b050', true);
    sect('Finished', o.done, '#7ed36b', true);
    sect('Growth', o.grew, '#6fb0d8', true);
    sect('Research', o.sci, '#9ab8ff');
    sect('Rivals', o.rivals.slice(0, 12), '#ffb49e');
    sect('The world', o.world.slice(0, 10), '#e6c87a');
    sect('Also', o.news, 'var(--mute)');
    var sum = [o.danger.length ? o.danger.length + ' threat' + (o.danger.length > 1 ? 's' : '') : '', o.done.length ? o.done.length + ' finished' : '', o.grew.length ? o.grew.length + (o.grew.every(function (g) { return /grew/.test(g[1]); }) ? ' grew' : ' changed size') : '', o.sci.length ? o.sci.length + ' discovered' : '', o.rivals.length ? o.rivals.length + ' from rivals' : ''].filter(Boolean).join(' \u00b7 ');
    d.innerHTML = '<div class="dg-top"><button id="dgTog" title="Show or hide the digest">' + (digestOpen ? '\u25be' : '\u25b8') + ' <b>' + esc(E.yearOf(E.S.turn)) + '</b> <span>' + esc(sum || n + ' items') + '</span></button><button id="dgX" title="Close until next turn">\u00d7</button></div>' +
      '<div class="dg-body"' + (digestOpen ? '' : ' hidden') + '>' + h + '</div>';
    d.hidden = false; d.classList.toggle('alert', o.danger.length > 0);
    $('dgTog').onclick = function () { digestOpen = !digestOpen; d.querySelector('.dg-body').hidden = !digestOpen; this.innerHTML = this.innerHTML.replace(digestOpen ? '\u25b8' : '\u25be', digestOpen ? '\u25be' : '\u25b8'); };
    $('dgX').onclick = hideDigest;
    d.querySelectorAll('[data-dgp]').forEach(function (r) { r.onclick = function () { var q = places[+r.dataset.dgp]; if (q) centerOn(q.x, q.y); }; });
    d.querySelectorAll('[data-dgc]').forEach(function (r) { r.onclick = function () { var c = cities[+r.dataset.dgc]; if (c && E.cityById(c.id)) { centerOn(c.x, c.y); if (c.civ === me) openCity(c); } }; });
  }
  /* a summary at the start of each turn of anything that needs attention */
  function turnReport() {
    var cs = E.citiesOf(me), rows = [], done = [], grew = [], danger = [];
    cs.forEach(function (c) {
      var y = E.cityYield(c), h = E.happiness(c, y);
      if (c.riot) rows.push([c, '#c8432b', 'In disorder for ' + c.riot + (c.riot > 1 ? ' turns' : ' turn') + ': producing nothing. ' + h.unhappy + ' unhappy, ' + h.happy + ' happy.']);
      else if (h.disorder) rows.push([c, '#c98a1e', 'Will riot next turn: ' + h.unhappy + ' unhappy, ' + h.happy + ' happy.']);
      if (y.surplus < 0 && c.food + y.surplus * 3 < 0) rows.push([c, '#c98a1e', 'Starving: ' + y.surplus + ' food a turn' + (c.food + y.surplus < 0 ? ', will shrink next turn.' : '.')]);
      var pol = 0; E.RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (E.inb(X, Y) && E.tile(X, Y).pol) pol++; });
      if (pol >= 2) rows.push([c, '#a08a5a', pol + ' polluted tiles nearby: send Workers to clean them (P).']);
      if (sizesBefore && sizesBefore[c.id] != null && c.size > sizesBefore[c.id]) grew.push([c, 'grew to size ' + c.size]);
      else if (sizesBefore && sizesBefore[c.id] != null && c.size < sizesBefore[c.id]) grew.push([c, 'shrank to size ' + c.size]);
      var foes = E.S.units.filter(function (v) { return E.atWar(me, v.civ) && E.isMil(v) && !v.on && vis && vis[idx(v.x, v.y)] && E.dist(v.x, v.y, c.x, c.y) <= 3; });
      if (foes.length) danger.push([c, foes.length + ' enemy unit' + (foes.length > 1 ? 's' : '') + ' within 3 tiles' + (E.unitsAt(c.x, c.y).some(function (v) { return v.civ === me && E.isMil(v); }) ? '' : ' — no defender!')]);
    });
    var sci = [], rivals = [], world = [], seenE = {};
    E.S.log.forEach(function (e) {
      if (e.turn !== E.S.turn - 1 && e.turn !== E.S.turn) return;
      if ((e.type === 'built' || (e.type === 'wonder' && e.civ === me)) && e.civ === me && e.city && E.cityById(e.city)) done.push([E.cityById(e.city), e.text.replace(E.cityById(e.city).name + ' ', '')]);
      var tx = e.you || e.text; if (!tx || seenE[tx] || e.quiet) return; seenE[tx] = 1;
      var known = function (id) { return id == null || id === me || myCiv().met[id]; };
      var item = e.x != null && vis && myCiv().explored && myCiv().explored[idx(e.x, e.y)] ? { t: tx, x: e.x, y: e.y } : tx;     // news with a place you know can take you there
      if (e.type === 'tech' && e.civ === me) sci.push(tx);
      else if (/^(war|peace|alliance|pact|captured|razed|deal|denounce|vassal|coalition|congress|games)$/.test(e.type) && known(e.civ) && known(e.other) && (e.civ !== -1)) rivals.push(item);
      else if (/^(wonder|historic|wevent|battle|elim|religion|space|age|games)$/.test(e.type) && e.civ !== me && known(e.civ)) world.push(item);
    });
    sizesBefore = null;
    var news = turnNews; turnNews = [];
    var rep = lastReport = { turn: E.S.turn, danger: danger, rows: rows, done: done, grew: grew, sci: sci, rivals: rivals, world: world, news: news };
    var dmode = digestMode();
    if (dmode === 'off') return;
    if (!rows.length && !news.length && !done.length && !danger.length && !grew.length && !sci.length && !rivals.length && !world.length) { hideDigest(); return; }
    if (dmode === 'panel') { showDigest(rep); runModalQueue(); return; }
    reportModal(rep);
  }
  /* the report as a window: at the start of a turn, or any time with Shift O */
  var lastReport = null;
  function reportModal(o) {
    var danger = o.danger, rows = o.rows, done = o.done, grew = o.grew, sci = o.sci, rivals = o.rivals, world = o.world, news = o.news;
    var all = [], h = '', places = [];
    function newsRow(n) { if (typeof n === 'string') return '<div style="font-size:15px;margin:3px 0">' + esc(n) + '</div>'; places.push(n); return '<div class="trow" data-rp="' + (places.length - 1) + '" style="font-size:15px;margin:3px 0;cursor:pointer;padding:2px 4px;border-radius:6px" title="Show on the map">' + esc(n.t) + ' <span style="color:var(--mute)">\u2192</span></div>'; }
    function sect(title, list, col) {
      if (!list.length) return;
      h += '<div class="lbl">' + title + '</div>';
      list.forEach(function (r) { all.push(r[0]); h += '<div class="row trow" data-rc="' + (all.length - 1) + '" style="font-size:14.5px;align-items:center;cursor:pointer;padding:2px 4px;border-radius:7px"><span>' + (col ? '<span class="sw" style="background:' + (r[2] || col) + '"></span>' : '') + '<b>' + esc(r[0].name) + '</b> — ' + esc(r[1]) + '</span><span style="color:var(--mute);font-size:12.5px">open ›</span></div>'; });
    }
    sect('Under threat', danger, '#e0573a');
    sect('Cities that need attention', rows.map(function (r) { return [r[0], r[2], r[1]]; }), '#c98a1e');
    sect('Finished', done, '#7ed36b');
    sect('Growth', grew, '#6fb0d8');
    if (sci.length) h += '<div class="lbl">Research</div>' + sci.map(function (n) { return '<div style="font-size:15px;margin:3px 0">' + esc(n) + '</div>'; }).join('');
    if (rivals.length) h += '<div class="lbl">Rivals</div>' + rivals.slice(0, 12).map(newsRow).join('');
    if (world.length) h += '<div class="lbl">The world</div>' + world.slice(0, 10).map(newsRow).join('');
    if (news.length) h += '<div class="lbl">Since your last turn</div>' + news.map(function (n) { return '<div style="font-size:15px;margin:3px 0">' + n + '</div>'; }).join('');
    if (rows.length) h += '<p style="font-size:13px;color:var(--mute);margin-top:8px">Tips: raise the Luxury rate in the top bar, build Temples, station troops (under Despotism or Monarchy), or tick “Keep order automatically” in the city.</p>';
    h += '<div class="go"><button class="btn primary" data-close>Continue</button></div>';
    showModal('Report for ' + E.yearOf(o.turn), '<style>.trow:hover{background:#26302b}</style>' + h);
    $('mbody').querySelectorAll('[data-rp]').forEach(function (b) { b.onclick = function () { var q = places[+b.dataset.rp]; closeModal(); centerOn(q.x, q.y); }; });
    $('mbody').querySelectorAll('[data-rc]').forEach(function (b) { b.onclick = function () { var c = all[+b.dataset.rc]; closeModal(); if (E.cityById(c.id)) { centerOn(c.x, c.y); openCity(c); } }; });
  }

  /* ---------- keys sheet ---------- */
  function openKeys() {
    var K = [
      ['Units', [['Q W E A D Z X C / number pad', 'Move the selected unit'], ['Click / right-click', 'Move, attack or march to a tile'], ['Shift-click', 'Add units to a group; then click a destination'], ['K', 'Move every unit on the tile together'], ['G', 'Go to'], ['Space', 'Skip this turn'], ['N or Tab', 'Next unit'], ['H', 'Centre on the unit'], ['F', 'Fortify / wake'], ['Shift F', 'Heal until fully healed'], ['S', 'Sentry'], ['Shift S', 'Guard: fortify, wake when enemies come'], ['Shift E', 'Explore automatically'], ['B', 'Found a city'], ['L', 'Board / leave a ship'], ['Shift U', 'Upgrade'], ['Ctrl Z', 'Undo the last move']]],
      ['Workers', [['R', 'Road / railroad'], ['I', 'Farm'], ['M', 'Mine'], ['O', 'Clear forest'], ['J', 'Transform terrain'], ['Y', 'Fortress'], ['P', 'Clean pollution'], ['U', 'Work automatically']]],
      ['Map overlays', [['1', 'Tile yields'], ['2', 'Resources'], ['3', 'Borders (political map)'], ['4', 'Units at risk'], ['5', 'Good city sites'], ['6', 'Pollution and warming'], ['7', 'Religion'], ['8', 'Loyalty'], ['9', 'Happiness'], ['Shift T', 'Trade routes'], ['0 or Esc', 'Overlay off'], ['Shift G', 'Grid lines'], ['Shift V', 'Flat map view']]],
      ['Finding things', [['Shift W', 'The race to victory'], ['Ctrl F', 'Find a city'], ['Shift A', 'All your units'], ['Shift P', 'Put a pin on the tile under the mouse'], ['Shift M', 'Your pins and notes'], [', and .', 'Previous / next city on the city screen'], ['Hover an enemy', 'See how far it can move and strike']]],
      ['Screens', [['T', 'Research'], ['V', 'Government'], ['Shift C', 'Cities'], ['Shift D', 'Nations'], ['Shift R', 'Reports'], ['Shift L', 'Chronicle log'], ['Shift O', 'This turn\u2019s report again'], ['Shift N', 'Next city with nothing to build'], ['F1', 'Civilopedia'], ['?', 'This sheet'], ['Enter', 'End turn'], ['Arrows / + / −', 'Pan and zoom']]]
    ];
    K[0][1].push(['F2', 'Map cursor: arrows move it, Enter acts on the tile']);
    K[0][1].push(['F3', 'Strategic map (also: zoom far out)']);
    K[4][1].push(['Enter (in a window)', 'Press the main button'], ['Tab', 'Move between buttons']);
    KEY_ACTIONS = []; K.forEach(function (g) { g[1].forEach(function (r) { var c = labelCombo(r[0]); if (c) KEY_ACTIONS.push(c); }); });
    var kmap = keyRemap(), changed = Object.keys(kmap).length > 0;
    function keyCell(r) {
      var c = labelCombo(r[0]); if (!c) return '<kbd style="font:700 12px monospace;background:#20282';
      var b = boundTo(c);
      return '<button class="btn" data-rebind="' + c + '" title="Click, then press the new key (Esc to cancel)" style="min-height:24px;padding:0 8px;font:700 12px monospace' + (b !== c ? ';color:var(--gold)' : '') + '">' + (b ? esc(comboLabel(b)) : 'none') + '</button><kbd hidden style="font:700 12px monospace;background:#20282';
    }
    showModal('Keyboard shortcuts', '<p style="margin-top:0;font-size:14px;color:var(--mute)">Click a key to change it, then press the new key. ' + (changed ? '<button class="btn" id="keysReset" style="min-height:26px">Put every key back</button>' : '') + '</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 22px">' + K.map(function (g) {
      return '<div><div class="lbl">' + g[0] + '</div>' + g[1].map(function (r) { return '<div class="row" style="font-size:14px;padding:2px 0"><span>' + esc(r[1]) + '</span>' + keyCell(r) + '4;border:1px solid var(--line);border-radius:6px;padding:1px 6px;white-space:nowrap">' + esc(r[0]) + '</kbd></div>'; }).join('') + '</div>';
    }).join('') + '</div>');
    $('mbody').querySelectorAll('[data-rebind]').forEach(function (b) {
      b.onclick = function () {
        b.textContent = 'press a key\u2026';
        captureKey(b.dataset.rebind, function (ok, nk) { if (ok) toast(comboLabel(nk) + ' now does that.', 'good'); openKeys(); });
      };
    });
    if ($('keysReset')) $('keysReset').onclick = function () { try { localStorage.removeItem('con.keys'); } catch (e) { } openKeys(); };
  }

  /* ---------- map overlays ---------- */
  var OV_NAMES = { yields: 'Tile yields', res: 'Resources', borders: 'Borders', risk: 'Units at risk', sites: 'City sites', pollution: 'Pollution', religion: 'Religion', loyalty: 'Loyalty', mood: 'Happiness', routes: 'Trade routes' };
  function climateNote() {
    var st = E.climateStage(), eta = E.climateEta(), n = E.S.tiles.filter(function (t) { return t.pol; }).length;
    return n + ' polluted tile' + (n === 1 ? '' : 's') + ' in the world. Climate: stage ' + st + ' of ' + (R.CLIMATE ? R.CLIMATE.stages.length - 1 : 7) + (eta != null ? ', the next stage in about ' + eta + ' turns' : '') + '.';
  }
  function setOverlay(m) {
    overlay = overlay === m ? null : m; ovCache = null;
    var bar = $('lenses'); if (bar) bar.querySelectorAll('[data-lens]').forEach(function (b) { b.classList.toggle('on', b.dataset.lens === overlay); });
    if (overlay) toast(OV_NAMES[overlay] + ' overlay on' + (overlay === 'sites' ? ': the best places for new cities near your settlers and cities, with their scores.' : overlay === 'pollution' ? ': ' + climateNote() : '') + ' (0 or Esc to turn it off).');
    dirty = true;
  }
  function overlayData() {
    var autoSites = !overlay && sel && U[sel.type].kind === 'settler' && sel.civ === me;
    if (!overlay && !autoSites) return null;
    if (autoSites) {
      var key = 'auto:' + sel.id + ':' + sel.x + ',' + sel.y;
      if (!(ovCache && ovCache.sel === key && ovCache.t === E.S.turn && ovCache.ev === evCount)) ovCache = { m: null, t: E.S.turn, ev: evCount, sel: key, d: { mode: 'sites', sites: E.citySites(me, sel) } };
      return ovCache.d;
    }
    if (ovCache && ovCache.m === overlay && ovCache.t === E.S.turn && ovCache.ev === evCount && ovCache.sel === (sel && sel.id + ':' + sel.x + ',' + sel.y)) return ovCache.d;
    var d = { mode: overlay };
    if (overlay === 'sites') d.sites = E.citySites(me, sel && U[sel.type].kind === 'settler' ? sel : null);
    if (overlay === 'risk') d.risk = E.unitsAtRisk(me, vis);
    ovCache = { m: overlay, t: E.S.turn, ev: evCount, sel: sel && sel.id + ':' + sel.x + ',' + sel.y, d: d };
    return d;
  }

  /* ---------- build-queue templates, kept in this browser ---------- */
  var cityNav = null;
  function tplList() { try { return JSON.parse(localStorage.getItem('con.qtpl') || '[]'); } catch (e) { return []; } }
  function tplSave(l) { try { localStorage.setItem('con.qtpl', JSON.stringify(l)); } catch (e) { } }
  /* adds what this city can build from a template: the first becomes the build if the city has none */
  function applyTpl(c, t) {
    var n = 0;
    t.items.forEach(function (q) {
      if (!E.canBuild(c, q)) return;
      if (c.build === q || c.queue.indexOf(q) >= 0) { if (!U[q]) return; }
      if (!c.build || R.PROJECTS[c.build] || c.pick) { E.setBuild(c, q); c.pick = 0; } else c.queue.push(q);
      n++;
    });
    return n;
  }
  /* the template a newly founded city starts with: one kept for coastal cities, inland cities, or every city */
  var TPL_AUTO = { '': 'not for new cities', all: 'start every new city with it', coastal: 'start new coastal cities with it', inland: 'start new inland cities with it' };
  function autoTplFor(c) {
    var l = tplList(), coast = E.coastal(c);
    return l.filter(function (t) { return t.auto === (coast ? 'coastal' : 'inland'); })[0] || l.filter(function (t) { return t.auto === 'all'; })[0] || null;
  }
  function startFromTemplate(c) {
    var t = autoTplFor(c); if (!t) return null;
    c.queue = []; c.pick = 1; var n = applyTpl(c, t); if (!n) return null;
    return t;
  }
  /* ---------- modal plumbing ---------- */
  function showModal(title, html, onClose) {
    $('mtitle').textContent = title; $('mbody').innerHTML = explainHtml(title) + html; cityNav = null;
    $('modal').hidden = false; modalOpen = true; modalOnClose = onClose || null; hideTip();
    $('mbody').scrollTop = 0; $('modal').querySelector('.sheet').scrollTop = 0;
  }
  function closeModal() {
    $('modal').hidden = true; modalOpen = false; cityNav = null; if ($('ecoPop')) $('ecoPop').hidden = true;
    var f = modalOnClose; modalOnClose = null; if (f) f();
    renderTop(); renderPanel(); dirty = miniDirty = true;
    setTimeout(runModalQueue, 50);
  }
  function runModalQueue() {
    if (!modalOpen && modalQueue.length) { modalQueue.shift()(); return; }
    if (!modalOpen && sel && E.unitById(sel.id) && started) centerOn(sel.x, sel.y);   // back to the unit awaiting orders
    if (!modalOpen && autoEndArmed) { autoEndArmed = false; maybeAutoEnd(); }
  }
  $('mclose').onclick = closeModal;
  $('modal').addEventListener('click', function (e) { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

  /* ---------- city screen ---------- */
  function openCity(c) {
    tutFlag('cityOpened');
    var cs = E.citiesOf(me);
    var picking = !!(c.pick || c.justFounded);
    var note = c.justFounded ? 'Welcome to ' + c.name + '! ' + (c.tplStart ? 'It starts with your \u201c' + c.tplStart + '\u201d template; change it if you like.' : 'Choose what it should build first.') : c.pick ? (c.lastBuilt ? c.lastBuilt + ' is finished in ' + c.name + '. ' : '') + 'Choose what to build next.' : '';
    c.pick = 0; c.justFounded = 0; c.tplStart = null;
    function render() {
      if (!E.cityById(c.id) || c.civ !== me) { closeModal(); return; }
      E.assign(c);
      var y = E.cityYield(c), grow = E.growCost(c.size, c.civ), cost = c.build ? E.itemCost(c.build, c.civ, c) : 0, buy = E.buyCost(c);
      var foodTurns = y.surplus > 0 ? Math.ceil((grow - c.food) / y.surplus) : 0;
      var units = E.unitsAt(c.x, c.y).filter(function (u) { return u.civ === me; });
      var h = (note ? '<div class="picknote">' + esc(note) + ' <span>Pick from \u201cChange production\u201d; shift-click adds to the queue instead.</span></div>' : '') + '<canvas id="cSky" width="1792" height="400" style="width:100%;height:auto;aspect-ratio:896/200;border-radius:12px;display:block;margin:0 0 10px" title="' + esc(c.name) + ': its houses, buildings and wonders"></canvas><div class="grid2"><div><canvas id="cityview" width="896" height="560"></canvas>';
      h += '<div class="lbl">Buildings</div><div class="tags">' + (Object.keys(c.b).length ? Object.keys(c.b).map(function (k) { return k === 'palace' ? '<span class="tag w">Palace (capital)</span>' : '<span class="tag' + (B[k].wonder ? ' w' : '') + '">' + esc(B[k].name) + '</span>'; }).join('') : '<span style="color:var(--mute);font-size:14px">None yet</span>') + '</div>';
      h += '<div class="lbl">Defences</div><div style="font-size:13.5px;margin-bottom:4px">' + strikeLine(c) + '</div>';
      h += cityStatusHtml(c);
      h += '<div class="lbl">Units in the city</div><div class="tags">' + (units.length ? units.map(function (u) { return '<button class="chip" data-sel="' + u.id + '">' + esc(U[u.type].name) + (u.fort ? ' · fortified' : '') + '</button>'; }).join('') : '<span style="color:#ff8a70;font-size:14px">No defenders</span>') + '</div></div>';
      h += '<div>';
      h += '<div class="row"><span>Population</span><b class="num">' + c.size + ' <span style="color:var(--mute);font-weight:500">/ ' + E.sizeCap(c) + ' max</span></b></div>';
      h += '<div class="lbl">Food</div><div class="row"><span class="y-f">' + y.f + ' grown, ' + (c.size * 2) + ' eaten</span><b class="num ' + (y.surplus >= 0 ? 'y-f' : '') + '" style="' + (y.surplus < 0 ? 'color:#ff8a70' : '') + '">' + (y.surplus >= 0 ? '+' : '') + y.surplus + '</b></div>';
      h += '<div class="bar" style="margin:5px 0"><i style="width:' + Math.min(100, c.food / grow * 100) + '%;background:var(--food)"></i></div>';
      h += '<div style="font-size:13px;color:var(--mute)">' + (c.size >= E.sizeCap(c) ? (c.size >= 16 ? 'Needs a Sewer System to grow.' : 'Needs an Aqueduct to grow.') : y.surplus > 0 ? 'Grows in ' + foodTurns + ' turns' : y.surplus < 0 ? 'Starving' : 'Not growing') + ' · store ' + c.food + '/' + grow + '</div>';
      var hv = E.harvestOf(c);
      if (hv) {
        var hf = E.harvestFood(c), hl = hv.until - E.S.turn;
        h += '<div style="font-size:13px;margin-top:3px;color:' + (hv.k > 0 ? '#9fdc7a' : hf < 0 ? '#ff9f80' : 'var(--mute)') + '">' + (hv.k > 0 ? '\u{1F33E} A bountiful harvest: +' + hf + ' food for ' + hl + ' more turns.' :
          hf < 0 ? '\u{1F940} The harvest failed: ' + hf + ' food for ' + hl + ' more turns. <button class="btn" id="cRelief" style="min-height:28px;padding:2px 10px"' + (myCiv().gold < E.reliefCost(c) ? ' disabled' : '') + '>Famine relief: ' + E.reliefCost(c) + ' gold</button>' :
          'The harvest failed on this land, but ' + (E.hasB(c, 'granary') ? 'the Granary' : 'famine relief') + ' keeps ' + esc(c.name) + ' fed.') + '</div>';
      }
      h += '<div class="lbl">Production</div><div class="row"><span>' + esc(c.build ? E.itemName(c.build) : 'Nothing') + '</span><b class="num y-p">' + y.p + ' shields/turn</b></div>';
      if (!R.PROJECTS[c.build]) {
        h += '<div class="bar" style="margin:5px 0"><i style="width:' + Math.min(100, c.shields / cost * 100) + '%;background:var(--prod)"></i></div>';
        h += '<div class="row" style="font-size:13px;color:var(--mute)"><span>' + c.shields + '/' + cost + ' · ' + (turnsFor(c) || '') + '</span>' +
          (buy ? '<button class="btn" id="cbuy" style="min-height:34px"' + (myCiv().gold < buy || c.bought ? ' disabled' : '') + '>Buy for ' + buy + ' gold</button>' : '') + '</div>';
      } else h += '<div style="font-size:13px;color:var(--mute)">' + projectNote(c, y) + '</div>';
      h += '<div class="lbl">Trade</div><div class="row"><span class="y-t">' + y.t + ' trade</span><span class="num"><span class="y-s">' + y.sci + ' science</span> · <span class="y-t">' + y.gold + ' gold</span> · <span class="y-l">' + y.lux + ' luxury</span></span></div>';
      var hp = E.happiness(c, y);
      h += '<div class="lbl">Citizens</div><div class="faces">' + face('happy', hp.happy) + face('content', hp.content) + face('unhappy', hp.unhappy) + face('ent', hp.ent) + '</div>';
      h += '<div style="font-size:13px;color:var(--mute);margin-top:4px">' + hp.base + ' content by nature' + (hp.pen ? ' (empire size −' + hp.pen + ')' : '') +
        (hp.fromLux ? ' · luxuries cheered ' + hp.fromLux : '') + (hp.calm ? ' · buildings' + (hp.luxRes ? ' and luxury goods' : '') + ' calmed ' + hp.calm : '') + (hp.martial ? ' · troops calmed ' + hp.martial : '') + (hp.ent ? ' · ' + hp.ent + ' entertainer' + (hp.ent > 1 ? 's' : '') + ' (2 luxury each)' : '') + '</div>';
      h += '<div class="row" style="margin-top:6px;font-size:14.5px">' + (hp.disorder ? '<b style="color:#ff8a70">' + (c.riot ? 'In civil disorder: no shields, trade or growth' : 'Will riot at the end of this turn') + '</b>' : '<span style="color:var(--food)">In order</span>') +
        '<span class="num" style="display:flex;gap:6px;align-items:center">Entertainers <button class="btn" id="entDn" style="min-height:30px;padding:0 10px">−</button><b>' + hp.ent + '</b><button class="btn" id="entUp" style="min-height:30px;padding:0 10px">+</button></span></div>';
      h += '<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:6px;cursor:pointer"><input type="checkbox" id="autoOrd"' + (c.autoOrder ? ' checked' : '') + '> Keep order automatically (uses the fewest entertainers needed)</label>';
      if (y.upkeep) h += '<div class="row" style="font-size:13px;color:var(--mute)"><span>Building upkeep</span><span class="num">−' + y.upkeep + ' gold</span></div>';
      var pc = E.pollutionChance(c, y);
      if (pc > 0) h += '<div class="row" style="font-size:13px"><span style="color:#d9a45a">Pollution risk</span><span class="num" style="color:#d9a45a">' + pc + '% a turn</span></div>';
      c.queue = (c.queue || []).filter(function (q) { return E.canBuild(c, q) || U[q]; });
      h += '<div class="lbl">Queue</div><div class="tags">' + (c.queue.length ? c.queue.map(function (q, qi) { return '<button class="chip" draggable="true" data-unq="' + qi + '" title="Drag to reorder; click to remove">' + (qi + 1) + '. ' + esc(E.itemName(q)) + ' \u00d7</button>'; }).join('') : '<span style="color:var(--mute);font-size:13.5px">Empty. Use + on an item to queue it after the current build.</span>') + '</div>';
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center"><select id="cTpl" style="max-width:190px"><option value="">Queue templates\u2026</option>' + tplList().map(function (t, ti) { return '<option value="' + ti + '">' + esc(t.name) + ' (' + t.items.length + ')</option>'; }).join('') + '</select>' +
        '<button class="btn" id="cTplUse" title="Add the template\u2019s items this city can build to its queue">Use</button><button class="btn" id="cTplSave" title="Save the current build and queue as a template"' + (c.queue.length || c.build ? '' : ' disabled') + '>Save queue as template</button><button class="btn" id="cTplDel" title="Delete the chosen template">Delete</button>' +
          '<select id="cTplAuto" title="Have newly founded cities start with the chosen template" style="max-width:250px"><option value="">\u2014 choose a template first \u2014</option></select></div>' +
          (tplList().some(function (t) { return t.auto; }) ? '<div style="font-size:12.5px;color:var(--mute);margin-top:3px">New cities start with: ' + tplList().filter(function (t) { return t.auto; }).map(function (t) { return '\u201c' + esc(t.name) + '\u201d (' + ({ all: 'every city', coastal: 'coastal', inland: 'inland' })[t.auto] + ')'; }).join(', ') + '</div>' : '');
      if (U[c.build]) h += '<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:6px;cursor:pointer"><input type="checkbox" id="cRepeat"' + (c.repeat ? ' checked' : '') + '> Repeat: keep building ' + esc(U[c.build].name) + ' (and the queue) over and over</label>';
      h += '<div class="row" style="margin-top:8px;font-size:14px"><span>Rally point: ' + (c.rally ? '<b>set</b>' : 'none') + '</span><span style="display:flex;gap:6px"><button class="btn" id="cRally" style="min-height:32px">' + (c.rally ? 'Move' : 'Set') + ' rally point</button>' + (c.rally ? '<button class="btn" id="cRallyX" style="min-height:32px">Clear</button>' : '') + '</span></div>';
      h += districtRows(c) + worksRow(c);
      var routes = (c.routes || []).map(function (id) { var o = E.cityById(id); return o ? esc(o.name) + (E.plundered(c, o) ? ' <b style="color:#ff8a70">(raided)</b>' : ' (+' + E.routeValue(c, o) + ')') + ' <small style="color:var(--mute)" title="What the route carries each way">' + esc(E.goodOf(c).name) + ' \u21c4 ' + esc(E.goodOf(o).name) + '</small>' : null; }).filter(Boolean);
      var lvC = E.cultureLevel(c), nextC = R.CULTURE.levels[lvC + 1];
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Culture</span><span class="num" style="color:#e0a0d8">' + R.CULTURE.names[lvC] + ' \u00b7 ' + (c.cul || 0) + (nextC ? ' / ' + nextC : '') + ' (+' + E.cultureYield(c) + ' a turn) \u00b7 border ' + E.borderR(c) + ' tiles</span></div>';
      var crel = c.rel != null ? E.S.rels[c.rel] : null, mcost = E.missionaryCost(myCiv()), fbc = E.faithBuyCost(c);
      var press = Object.keys(c.fp || {}).filter(function (k) { return (c.fp[k] || 0) >= 1; }).sort(function (a, b) { return c.fp[b] - c.fp[a]; }).map(function (k) { return esc(E.S.rels[k].name) + ' ' + Math.round(c.fp[k]); });
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Religion</span><span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><span class="num">' + (crel ? '<b style="color:' + crel.color + '">' + esc(crel.name) + '</b>' + (E.S.rels.some(function (r) { return r.holy === c.id; }) ? ' (holy city)' : '') : '<span style="color:var(--mute)">none</span>') + (press.length ? ' <span style="color:var(--mute)" title="Religious pressure on this city">\u00b7 ' + press.join(', ') + '</span>' : '') + ' \u00b7 faith +' + E.faithYield(c) + '</span>' +
        (crel ? '<button class="btn" id="cMiss" style="min-height:32px"' + ((myCiv().faith || 0) < mcost ? ' disabled' : '') + '>Missionary (' + mcost + ' faith)</button>' : '') +
        (fbc ? '<button class="btn" id="cFbuy" style="min-height:32px"' + ((myCiv().faith || 0) < fbc ? ' disabled' : '') + '>Buy with faith (' + fbc + ')</button>' : '') + '</span></div>';
      h += loyRow(c) + govRow(c) + focusRow(c) + corpRow(c);
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Trade routes</span><span class="num y-t">' + (routes.length ? routes.join(', ') : '<span style="color:var(--mute)">none</span>') + '</span></div>';
      h += '<div class="lbl">Change production</div><div class="opts">';
      var opts = E.buildOptions(c);
      var blocked = [];
      for (var bu in U) {
        var ub = U[bu]; if (!ub.res || E.resFree(c.civ, ub.res) || !E.knows(myCiv(), ub.tech)) continue;
        if (ub.civ ? ub.civ !== myCiv().name : E.ownU(c.civ, bu) !== bu) continue;
        if (ub.up && E.knows(myCiv(), U[E.ownU(c.civ, ub.up)].tech) && E.resFree(c.civ, U[E.ownU(c.civ, ub.up)].res)) continue;
        if (ub.kind === 'ship' && !E.coastal(c)) continue;
        var full = E.haveRes(c.civ, ub.res);
        blocked.push(ub.name + ' (' + R.SPECIALS[ub.res].name + (full ? ': all ' + (E.stratSupply(c.civ)[ub.res] || 0) + ' in use' : '') + ')');
      }
      for (var bb in B) { var bd = B[bb]; if (bd.res && !E.haveRes(c.civ, bd.res) && E.knows(myCiv(), bd.tech) && !E.hasB(c, bb) && (!bd.space || E.S.wonders.apollo != null)) blocked.push(bd.name + ' (' + R.SPECIALS[bd.res].name + ')'); }
      var group = function (id) { return U[id] ? 0 : R.PROJECTS[id] ? 4 : B[id].space ? 3 : B[id].wonder ? 2 : 1; };
      opts.sort(function (a, b) { return group(a) - group(b); });
      opts.forEach(function (id) {
        var nm = E.itemName(id), sub, cst = E.itemCost(id, c.civ, c), turns = '';
        if (U[id]) sub = unitBlurb(id);
        else if (R.PROJECTS[id]) sub = R.PROJECTS[id].sub + ' (a city project: it never finishes)';
        else sub = (B[id].civ ? 'Unique to the ' + B[id].civ + ': ' : '') + B[id].desc + (B[id].up ? ' Upkeep ' + B[id].up + '.' : '');
        if (cst) turns = y.p > 0 ? Math.max(1, Math.ceil((cst - (c.build === id ? c.shields : Math.min(c.shields, cst))) / y.p)) + 't' : '—';
        h += '<div class="optw"><button class="opt' + (c.build === id ? ' on' : '') + (B[id] && B[id].wonder ? ' wonder' : '') + '" data-build="' + id + '"><span>' + (id.indexOf('d_') === 0 && R.DISTRICTS[id.slice(2)] ? dIconHtml(id.slice(2)) + ' ' : '') + esc(nm) + '<small>' + esc(sub) + '</small></span><span class="num">' + (cst ? cst + ' \u00b7 ' + turns : '') + '</span></button>' + (id !== 'wealth' ? '<button class="qadd" data-queue="' + id + '" title="Add to queue">+</button>' : '') + '</div>';
      });
      h += '</div>';
      if (typeof blocked !== 'undefined' && blocked.length) h += '<div style="font-size:13px;color:var(--mute);margin:-2px 0 6px">Needs resources you lack: ' + esc(blocked.join(', ')) + '. Connect them with roads or mines, or trade for them in Nations.</div>';
      h += '</div></div>';
      var i = cs.indexOf(c);
      var nks = E.nicksOf(c), mems = c.mems || [];
      var cpath = E.pathOf(c);
      $('mtitle').innerHTML = esc(c.name) + (c.b.palace ? ' ★' : '') + (cpath ? ' <span class="memo" title="' + esc(R.CITYPATH.kinds[cpath].desc) + '">' + esc(R.CITYPATH.kinds[cpath].name) + '</span>' : E.pathsOn() && c.size >= R.CITYPATH.size && c.civ === me ? ' <button class="btn" id="cPath" style="min-height:26px;padding:0 9px;font-size:13px">Choose its path\u2026</button>' : '') + (nks.length ? ' <i class="nick" title="' + esc(nks.map(function (n) { return n.name + ': ' + n.why; }).join('\n')) + '">' + esc(nks.map(function (n) { return n.name; }).join(', ')) + '</i>' : '') +
        (mems.length ? ' <span class="memo" title="' + esc('Memorials in ' + c.name + ' (+' + E.memorialCulture(c) + ' culture):\n' + mems.map(function (m) { return m.n + ', ' + E.yearOf(m.t) + (m.w ? ' (' + m.w + ')' : ''); }).join('\n')) + '">' + mems.length + ' memorial' + (mems.length > 1 ? 's' : '') + '</span>' : '') + ' <button class="btn" id="cRen" style="font:600 12.5px sans-serif;padding:2px 10px;min-height:26px;vertical-align:middle;margin-left:6px" title="Rename this city">Rename</button>';
      $('cRen').onclick = function () { renameThing('city', c, function () { openCity(c); }); };
      if ($('cPath')) $('cPath').onclick = function () { closeModal(); showPathChooser(c); };
      cityNav = cs.length > 1 ? function (d) { c = cs[(cs.indexOf(c) + d + cs.length) % cs.length]; render(); } : null;
      $('mbody').innerHTML = explainHtml('city') + (cs.length > 1 ? '<div style="display:flex;gap:6px;margin-bottom:12px"><button class="btn" id="cprev">← ' + esc(cs[(i - 1 + cs.length) % cs.length].name) + '</button><button class="btn" id="cnext">' + esc(cs[(i + 1) % cs.length].name) + ' →</button></div>' : '') + h;
      drawCityView(c);
      var sky = $('cSky'); if (sky) sky.getContext('2d').drawImage(Render.skyline(c, 448, 100), 0, 0, 1792, 400);
      bindWhatIf(c);
      $('mbody').querySelectorAll('[data-build]').forEach(function (b) { b.onclick = function (ev) { if (ev.shiftKey) { c.queue.push(b.dataset.build); } else { E.setBuild(c, b.dataset.build); if (picking) { toast(c.name + ' will build ' + E.itemName(b.dataset.build) + '.', 'good'); closeModal(); return; } } note = ''; render(); }; });
      $('mbody').querySelectorAll('[data-queue]').forEach(function (b) { b.onclick = function () { c.queue.push(b.dataset.queue); render(); }; });
      $('mbody').querySelectorAll('[data-unq]').forEach(function (b) {
        b.onclick = function () { c.queue.splice(+b.dataset.unq, 1); render(); };
        b.ondragstart = function (ev) { ev.dataTransfer.setData('text/plain', b.dataset.unq); ev.dataTransfer.effectAllowed = 'move'; b.style.opacity = '.4'; };
        b.ondragend = function () { b.style.opacity = ''; };
        b.ondragover = function (ev) { ev.preventDefault(); b.style.outline = '2px solid var(--gold)'; };
        b.ondragleave = function () { b.style.outline = ''; };
        b.ondrop = function (ev) { ev.preventDefault(); var from = +ev.dataTransfer.getData('text/plain'), to = +b.dataset.unq; if (isNaN(from) || from === to) return; var it = c.queue.splice(from, 1)[0]; c.queue.splice(to, 0, it); render(); };
      });
      if ($('cTplSave')) $('cTplSave').onclick = function () {
        var items = (c.build && !R.PROJECTS[c.build] ? [c.build] : []).concat(c.queue);
        showModal('Save queue template', '<p>Name this list of ' + items.length + ' items (' + esc(items.map(E.itemName).join(', ')) + '):</p><input id="tplName" style="width:100%" maxlength="30" value="Template ' + (tplList().length + 1) + '"><div class="go"><button class="btn" id="tplBack">Back</button><button class="btn primary" id="tplOk">Save</button></div>');
        $('tplName').focus(); $('tplName').select();
        $('tplBack').onclick = function () { openCity(c); };
        $('tplOk').onclick = function () { var l = tplList(); l.push({ name: $('tplName').value.trim() || 'Template', items: items }); tplSave(l); toast('Template saved. Use it from any city\u2019s screen, or set it for several cities at once in the Cities list.', 'good'); openCity(c); };
      };
      if ($('cTplUse')) $('cTplUse').onclick = function () { var t = tplList()[+$('cTpl').value]; if (!t) return; var n = applyTpl(c, t); note = n ? n + ' item' + (n === 1 ? '' : 's') + ' added from \u201c' + t.name + '\u201d.' : 'Nothing in that template can be built here now.'; render(); };
      if ($('cTpl')) {
        var fillAuto = function () {
          var t = tplList()[+$('cTpl').value], s0 = $('cTplAuto');
          s0.innerHTML = t ? Object.keys(TPL_AUTO).map(function (k) { return '<option value="' + k + '"' + ((t.auto || '') === k ? ' selected' : '') + '>' + TPL_AUTO[k] + '</option>'; }).join('') : '<option value="">\u2014 choose a template first \u2014</option>';
          s0.disabled = !t;
        };
        $('cTpl').addEventListener('change', fillAuto); fillAuto();
        $('cTplAuto').onchange = function () {
          var v = $('cTpl').value; if (v === '') return; var l = tplList(), k = this.value;
          l.forEach(function (t, i) { if (i === +v) t.auto = k || undefined; else if (k && (t.auto === k)) t.auto = undefined; });     // one template per kind of city
          tplSave(l); note = k ? 'New ' + (k === 'all' ? '' : k + ' ') + 'cities will start with \u201c' + l[+v].name + '\u201d.' : '\u201c' + l[+v].name + '\u201d is no longer used for new cities.'; render();
        };
      }
      if ($('cTplDel')) $('cTplDel').onclick = function () { var v = $('cTpl').value; if (v === '') return; var l = tplList(); l.splice(+v, 1); tplSave(l); render(); };
      $('cRally').onclick = function () { rallyFor = c.id; closeModal(); toast('Click a land tile to set the rally point for ' + c.name + '.'); };
      if ($('cRallyX')) $('cRallyX').onclick = function () { c.rally = null; render(); };
      if ($('cRepeat')) $('cRepeat').onchange = function () { c.repeat = this.checked ? 1 : 0; };
      $('mbody').querySelectorAll('[data-sel]').forEach(function (b) { b.onclick = function () { closeModal(); select(E.unitById(+b.dataset.sel)); }; });
      $('entUp').onclick = function () { c.autoOrder = 0; c.ent = Math.min(c.size, (c.ent || 0) + 1); E.assign(c); render(); };
      $('entDn').onclick = function () { c.autoOrder = 0; c.ent = Math.max(0, (c.ent || 0) - 1); E.assign(c); render(); };
      $('autoOrd').onchange = function () { c.autoOrder = this.checked ? 1 : 0; if (c.autoOrder) E.fixOrder(c); render(); };
      $('mbody').querySelectorAll('[data-focus]').forEach(function (b) { b.onclick = function () { var r = E.setFocus(c, b.dataset.focus); if (r.err) toast(r.err, 'alert'); render(); }; });
      if ($('cCorp')) $('cCorp').onclick = function () { var r = E.foundCorp(c, $('cCorpR').value); if (r.err) toast(r.err, 'alert'); else { toast('The ' + r.corp.name + ' is founded. It will open branches in nearby cities.', 'good'); flushEvents(); } renderTop(); render(); };
      if ($('cRelief')) $('cRelief').onclick = function () { var r = E.famineRelief(c); if (r.err) toast(r.err, 'alert'); else { if (window.Sound) Sound.play('coin'); toast('Grain is on its way to ' + c.name + '.', 'good'); renderTop(); } render(); };
      $('mbody').querySelectorAll('[data-twin]').forEach(function (b) { b.onclick = function () {
        var oc = E.cityById(+b.dataset.twin), oo = oc && E.civ(oc.civ);
        if (!oo.human && E.att(oo.id, me) < 0) { toast('The ' + oo.name + ' are not friendly enough to twin their cities with yours.', 'alert'); return; }
        var r = E.twinCities(c.id, oc.id); flushEvents(); if (r && r.err) toast(r.err, 'alert'); render();
      }; });
      if ($('cTwinPick')) $('cTwinPick').onclick = function () { $('cTwinList').hidden = !$('cTwinList').hidden; };
      if ($('cAnnex')) $('cAnnex').onclick = function () { E.annex(me, c.id); flushEvents(); renderTop(); render(); };
      if ($('cFair')) $('cFair').onclick = function () { var r = E.holdFair(me, c.id); flushEvents(); if (r.err) toast(r.err, 'alert'); renderTop(); render(); };
      if ($('cbuy')) $('cbuy').onclick = function () { if (E.buy(c)) { if (window.Sound) Sound.play('coin'); renderTop(); render(); } };
      if ($('cMiss')) $('cMiss').onclick = function () { var mr = E.buyMissionary(c); if (mr.err) toast(mr.err, 'alert'); else toast('A missionary sets out from ' + c.name + '.', 'good'); renderTop(); render(); dirty = true; };
      if ($('cGov')) $('cGov').onclick = function () { closeModal(); openGovernors(c); };
      if ($('cSite')) $('cSite').onclick = function () { startDistrictPick(c, B[c.build].district); };
      if ($('cFbuy')) $('cFbuy').onclick = function () { var fr = E.buyWithFaith(c); if (fr.err) toast(fr.err, 'alert'); renderTop(); render(); };
      if ($('cprev')) { $('cprev').onclick = function () { c = cs[(i - 1 + cs.length) % cs.length]; render(); }; $('cnext').onclick = function () { c = cs[(i + 1) % cs.length]; render(); }; }
    }
    showModal(c.name, '');
    render();
  }
  function drawCityView(c) {
    var cvs = $('cityview'); if (!cvs) return;
    var x = cvs.getContext('2d'), w = Render.worldOf(c.x, c.y);
    var v = { cx: w[0], cy: w[1] - 6, z: 1.45, W: 448, H: 280, dpr: 2 };
    Render.draw(x, v, { me: me, explored: myCiv().explored, vis: vis, sel: null, hover: null, path: null, showBuild: false });
    x.setTransform(v.dpr * v.z, 0, 0, v.dpr * v.z, v.dpr * (v.W / 2 - v.cx * v.z), v.dpr * (v.H / 2 - v.cy * v.z));
    E.RAD.forEach(function (d) {
      var X = c.x + d[0], Y = c.y + d[1]; if (!E.inb(X, Y)) return;
      var p = Render.worldOf(X, Y);
      x.strokeStyle = 'rgba(255,243,196,.28)'; x.lineWidth = 0.7; x.setLineDash([2, 2]);
      x.beginPath(); x.moveTo(p[0], p[1] - 16); x.lineTo(p[0] + 32, p[1]); x.lineTo(p[0], p[1] + 16); x.lineTo(p[0] - 32, p[1]); x.closePath(); x.stroke(); x.setLineDash([]);
    });
    [[c.x, c.y]].concat(c.worked.map(function (i) { return [E.xOf(i), E.yOf(i)]; })).forEach(function (t, n) {
      var yy = E.tileYield(t[0], t[1], c), p = Render.worldOf(t[0], t[1]);
      var parts = [[yy.f, '#9fd468'], [yy.p, '#e0a35a'], [yy.t, '#e6c35c']].filter(function (q) { return q[0] > 0; });
      var wdt = parts.length * 9 + 4, X0 = p[0] - wdt / 2, Y0 = n === 0 ? p[1] - 30 : p[1] - 6;
      x.fillStyle = 'rgba(12,16,20,.82)'; x.beginPath(); x.roundRect ? x.roundRect(X0, Y0, wdt, 11, 5) : x.rect(X0, Y0, wdt, 11); x.fill();
      x.font = '800 8.5px "Alegreya Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      parts.forEach(function (q, k) { x.fillStyle = q[1]; x.fillText(q[0], X0 + 6.5 + k * 9, Y0 + 6); });
    });
  }

  /* ---------- research ---------- */
  /* what a technology gives, as readable HTML (tech tree, Civilopedia); compact = fewer details */
  function techGivesHtml(id, cid, compact) {
    var o = E.techInfo(id, cid), h = '', rows = [];
    function li(name, txt) { return '<li><b>' + esc(name) + '</b>' + (txt ? ' \u2014 ' + esc(txt) : '') + '</li>'; }
    if (o.desc && !compact) h += '<p class="tdesc">' + esc(o.desc) + '</p>';
    if (o.bonus) h += '<div class="tbonus">\u2605 <b>Lasting bonus:</b> ' + esc(o.bonus) + '</div>';
    if (o.units.length) rows.push(['Units', o.units.map(function (u) { return li(u.name + (u.uniq ? ' (unique)' : ''), u.kind === 'settler' || u.kind === 'worker' || !(u.a || u.d) ? unitBlurb(u.id) : 'attack ' + u.a + ', defence ' + u.d + ', moves ' + u.m + (u.res ? ', needs ' + R.SPECIALS[u.res].name : '')); }).join('')]);
    if (o.buildings.length) rows.push(['Buildings', o.buildings.map(function (b) { return li(b.name + (b.uniq ? ' (unique)' : ''), b.desc + (b.res ? ' Needs ' + R.SPECIALS[b.res].name + '.' : '')); }).join('')]);
    if (o.districts.length) rows.push(['Districts', o.districts.map(function (b) { return li(b.name, b.desc.replace(/ District\.$/, '')); }).join('')]);
    if (o.wonders.length) rows.push(['Wonders', o.wonders.map(function (b) { return li(b.name, b.desc); }).join('')]);
    if (o.govs.length) rows.push(['Government', o.govs.map(function (g) { return li(g.name, g.desc); }).join('')]);
    if (o.policies.length) rows.push(['Policy cards', o.policies.map(function (p) { return li(p.name + ' (' + p.slot + ')', p.desc); }).join('')]);
    if (o.improve.length) rows.push(['Workers can build', o.improve.map(function (p) { return li(p.name, p.desc); }).join('')]);
    if (o.reveals.length) rows.push(['Reveals', '<li>' + esc(o.reveals.join(', ')) + ' on the map</li>']);
    if (o.notes) rows.push(['Also', '<li>' + esc(o.notes) + '</li>']);
    if (o.obsoletes.length) rows.push(['Replaces', '<li>' + esc(o.obsoletes.join(', ')) + '</li>']);
    if (!compact && o.leadsTo.length) rows.push(['Leads to', '<li>' + esc(o.leadsTo.join(', ')) + '</li>']);
    if (!rows.length && !o.bonus) h += '<p style="color:var(--mute);margin:4px 0">Nothing of its own, but it leads to ' + esc(o.leadsTo.join(', ') || 'the future') + '.</p>';
    h += rows.map(function (r) { return '<div class="tgrp"><small>' + r[0] + '</small><ul>' + r[1] + '</ul></div>'; }).join('');
    return '<div class="tgives">' + h + '</div>';
  }
  /* ---------- the tech tree: every technology in columns by depth, lines to its prerequisites, click to set a goal ---------- */
  var treeZoom = 1;
  function openTechTree(focus) {
    var c = myCiv(), T = R.TECHS, depth = {}, ERA_COL = ['#8a6a3a', '#7a8a4a', '#4a7a8a', '#6a5a9a', '#9a5a4a', '#4a6a9a'];
    function dp(id) { if (depth[id] != null) return depth[id]; var t = E.TECH[id]; return (depth[id] = t.req.length ? 1 + Math.max.apply(null, t.req.map(dp)) : 0); }
    T.forEach(function (t) { dp(t.id); });
    var cols = [], NW = 168, NH = 50, GX = 58, GY = 12, pos = {};
    T.forEach(function (t) { (cols[depth[t.id]] = cols[depth[t.id]] || []).push(t); });
    var maxRows = 0;
    cols.forEach(function (col, ci) {
      // order each column by the average height of its prerequisites, so lines cross less
      col.sort(function (a, b) {
        function avg(t) { if (!t.req.length) return 0; return t.req.reduce(function (s0, r) { return s0 + (pos[r] ? pos[r][1] : 0); }, 0) / t.req.length; }
        return avg(a) - avg(b) || a.era - b.era;
      });
      col.forEach(function (t, ri) { pos[t.id] = [16 + ci * (NW + GX), 16 + ri * (NH + GY)]; });
      maxRows = Math.max(maxRows, col.length);
    });
    var W = 32 + cols.length * (NW + GX) - GX, H = 32 + maxRows * (NH + GY) - GY;
    var sel = focus || c.goal || c.research || null;
    function render() {
      var path = sel ? E.techPath(c, sel) : [], onPath = {}; path.forEach(function (id) { onPath[id] = 1; });
      var svg = '<svg width="' + W + '" height="' + H + '" style="position:absolute;left:0;top:0">';
      T.forEach(function (t) { t.req.forEach(function (r) {
        var a = pos[r], b = pos[t.id], x1 = a[0] + NW, y1 = a[1] + NH / 2, x2 = b[0], y2 = b[1] + NH / 2, mx = (x1 + x2) / 2;
        var hot = onPath[t.id] && (onPath[r] || c.techs[r]), known = c.techs[t.id] && c.techs[r];
        svg += '<path d="M' + x1 + ' ' + y1 + ' C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="' + (hot ? '#e8c060' : known ? '#4a8a5a' : '#3a4440') + '" stroke-width="' + (hot ? 2.6 : 1.4) + '"/>';
      }); });
      svg += '</svg>';
      var nodes = T.map(function (t) {
        var p = pos[t.id], st = c.techs[t.id] ? 'k' : c.research === t.id ? 'c' : E.canResearch(c, t.id) ? 'a' : 'l';
        var un = E.unlocks(t.id, me);
        return '<button class="tn ' + st + (onPath[t.id] ? ' path' : '') + (sel === t.id ? ' sel' : '') + '" data-tn="' + t.id + '" style="left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + NW + 'px;height:' + NH + 'px;border-left-color:' + ERA_COL[t.era] + '" title="' + esc(un.join(', ')) + '">' +
          '<b>' + (R.TECH_BONUS[t.id] ? '<span style="color:#f0c860">\u2605</span> ' : '') + (!c.techs[t.id] && R.BOOSTS[t.id] ? '<span class="bst' + (E.boosted(c, t.id) ? ' on' : '') + '" title="' + (E.boosted(c, t.id) ? 'Boosted: ' + Math.round(R.BOOST.cut * 100) + '% cheaper' : 'Boost: ' + esc(R.BOOSTS[t.id])) + '">\u26a1</span> ' : '') + esc(t.name) + '</b><small>' + esc(un.length ? un.slice(0, 2).join(', ') + (un.length > 2 ? ' +' + (un.length - 2) : '') : R.TECH_BONUS[t.id] ? R.TECH_BONUS[t.id].desc : (R.TECH_DESC[t.id] || '')) + '</small></button>';
      }).join('');
      var cost = E.techCost(c), sci = econ().sci, info = '';
      if (sel) {
        var t0 = E.TECH[sel], need = path.length, left = 0; path.forEach(function (id, i) { left += cost * (1 + i * 0.08); });
        info = '<b style="font-size:16px">' + esc(t0.name) + '</b> <span style="color:var(--mute)">' + esc(R.ERAS[t0.era]) + '</span>' +
          (c.techs[sel] ? ' · <span style="color:var(--food)">known</span>' : ' · ' + need + ' discover' + (need === 1 ? 'y' : 'ies') + ' away' + (sci > 0 ? ', about ' + Math.ceil(left / sci) + ' turns' : '')) +
          (t0.req.length ? ' · <span style="color:var(--mute)">needs ' + esc(t0.req.map(function (r) { return E.TECH[r].name; }).join(' + ')) + '</span>' : '') +
          (!c.techs[sel] && R.BOOSTS[sel] ? '<div style="margin-top:4px;font-size:14px"><span class="bst' + (E.boosted(c, sel) ? ' on' : '') + '">\u26a1</span> ' + (E.boosted(c, sel) ? '<b>Boosted:</b> it will cost ' + Math.round(R.BOOST.cut * 100) + '% less (' + esc(R.BOOSTS[sel].replace(/\.$/, '').toLowerCase()) + ' \u2014 done).' : '<b>Boost:</b> ' + esc(R.BOOSTS[sel]) + ' Then it costs ' + Math.round(R.BOOST.cut * 100) + '% less.') + '</div>' : '') +
          techGivesHtml(sel, me) +
          (!c.techs[sel] ? '<div class="go" style="margin:6px 0 0"><button class="btn primary" id="tgGo">' + (c.goal === sel ? 'This is your goal' : 'Make this my research goal') + '</button>' + (c.goal ? '<button class="btn" id="tgClear">Clear goal</button>' : '') + '</div>' : '');
      } else info = '<span style="color:var(--mute)">Pick a technology to see the road to it. Setting a goal makes your scholars research toward it, one step after another.</span>';
      $('mbody').innerHTML = explainHtml('Tech tree') + '<div class="tinfo">' + info + '</div>' +
        '<div class="go" style="margin:6px 0"><button class="btn" id="tzOut">−</button><button class="btn" id="tzIn">+</button><span style="align-self:center;font-size:13px;color:var(--mute)">Green: known · blue: available now · gold: in progress · gold outline: the road to your pick. The coloured edge shows the era.</span></div>' +
        '<div id="tview" class="tview"><div id="tcan" style="position:relative;width:' + W + 'px;height:' + H + 'px;zoom:' + treeZoom + '">' + svg + nodes + '</div></div>';
      var tv = $('tview'); tv.style.height = Math.min(H * treeZoom + 20, window.innerHeight - 260) + 'px';
      $('tview').querySelectorAll('[data-tn]').forEach(function (b) { b.onclick = function () { sel = b.dataset.tn; var sx = tv.scrollLeft, sy = tv.scrollTop; render(); $('tview').scrollLeft = sx; $('tview').scrollTop = sy; }; });
      if ($('tgGo')) $('tgGo').onclick = function () { E.setGoal(c, sel); renderTop(); render(); };
      if ($('tgClear')) $('tgClear').onclick = function () { c.goal = null; render(); };
      $('tzIn').onclick = function () { treeZoom = Math.min(1.4, treeZoom + 0.15); render(); };
      $('tzOut').onclick = function () { treeZoom = Math.max(0.45, treeZoom - 0.15); render(); };
      if (scrollTo0) { scrollTo0 = false; var f0 = pos[sel || (E.researchOptions(c)[0])]; if (f0) { tv.scrollLeft = Math.max(0, f0[0] * treeZoom - tv.clientWidth / 2 + NW / 2); tv.scrollTop = Math.max(0, f0[1] * treeZoom - tv.clientHeight / 2); } }
    }
    var scrollTo0 = true;
    showModal('Tech tree', '', function () { $('modal').classList.remove('wide'); });
    $('modal').classList.add('wide');
    render();
  }
  function openResearch(prompt) {
    var c = myCiv();
    function render() {
      var cost = E.techNeed(c), base = E.techCost(c), ec = econ(), opts = E.researchOptions(c);
      var h = '';
      if (c.research) h += '<div class="row"><span>Researching <b class="y-s">' + esc(E.TECH[c.research].name) + '</b></span><span class="num">' + c.beakers + '/' + cost + '</span></div><div class="bar" style="margin:6px 0 4px"><i style="width:' + Math.min(100, c.beakers / cost * 100) + '%;background:var(--sci)"></i></div>';
      else h += '<p style="margin:0 0 4px;font-size:16px">' + (opts.length ? 'Your scholars await direction. Pick the next discovery.' : 'Your scholars have learned everything there is to know.') + '</p>';
      h += '<div style="font-size:13px;color:var(--mute)">' + ec.sci + ' science per turn · science rate ' + c.sci + '% (change it in the top bar)</div>';
      if (opts.length) {
        h += '<div class="lbl">Available now</div><div class="opts">';
        opts.forEach(function (id) {
          var t = E.TECH[id], un = E.unlocks(id, me), need = E.boosted(c, id) ? Math.round(base * (1 - R.BOOST.cut)) : base, tl = ec.sci > 0 ? Math.max(1, Math.ceil((need - c.beakers) / ec.sci)) + 't' : '';
          h += '<button class="opt' + (c.research === id ? ' on' : '') + '" data-tech="' + id + '"><span>' + esc(t.name) + '<small>' + esc(R.ERAS[t.era]) + (un.length ? ' · ' + esc(un.join(', ')) : '') + (R.TECH_BONUS[id] ? ' · \u2605 ' + esc(R.TECH_BONUS[id].desc) : '') + (R.BOOSTS[id] ? (E.boosted(c, id) ? ' · <b class="bst on">\u26a1 boosted</b>' : ' · \u26a1 boost: ' + esc(R.BOOSTS[id].replace(/\.$/, '').toLowerCase())) : '') + (!un.length && !R.TECH_BONUS[id] && R.TECH_NOTES[id] ? ' · ' + esc(R.TECH_NOTES[id]) : '') + '</small></span><span class="num">' + tl + '</span></button>';
        });
        h += '</div>';
      }
      h += '<div class="go" style="margin:10px 0 0"><button class="btn primary" id="rTree">Open the tech tree</button>' + (c.goal ? '<span style="align-self:center;font-size:14px">Goal: <b class="y-s">' + esc(E.TECH[c.goal].name) + '</b> (' + E.techPath(c, c.goal).length + ' to go) <button class="btn" id="rGoalX" style="padding:2px 8px">Clear</button></span>' : '') + '</div>';
      h += '<div class="lbl">The road through history</div>';
      R.ERAS.forEach(function (era, ei) {
        var ts = R.TECHS.filter(function (t) { return t.era === ei; });
        if (!ts.length) return;
        h += '<div class="era"><h3>' + esc(era) + '</h3>' + ts.map(function (t) {
          var cls = c.techs[t.id] ? 'k' : c.research === t.id ? 'c' : E.canResearch(c, t.id) ? 'a' : 'l';
          var need = cls === 'l' ? ' (needs ' + t.req.map(function (r) { return E.TECH[r].name; }).join(' + ') + ')' : '';
          return '<span class="tt ' + cls + '" title="' + esc(E.unlocks(t.id, me).join(', ')) + '">' + esc(t.name) + '<span style="opacity:.7;font-size:12px">' + esc(need) + '</span></span>';
        }).join('') + '</div>';
      });
      h += '<div style="font-size:12.5px;color:var(--mute)">Green: known · blue: available · gold: in progress. Space Flight lets you join the space race once anyone builds the Apollo Program; the first spaceship to reach Alpha Centauri wins.</div>';
      $('mbody').innerHTML = explainHtml('Research') + h;
      $('mbody').querySelectorAll('[data-tech]').forEach(function (b) { b.onclick = function () { E.setResearch(c, b.dataset.tech); if (c.goal && E.techPath(c, c.goal).indexOf(b.dataset.tech) < 0) c.goal = null; renderTop(); if (prompt) closeModal(); else render(); }; });
      $('rTree').onclick = function () { openTechTree(); };
      if ($('rGoalX')) $('rGoalX').onclick = function () { c.goal = null; render(); };
    }
    showModal('Research', ''); render();
  }

  /* ---------- cities list ---------- */
  function openCities() {
    var cs = E.citiesOf(me);
    if (!cs.length) { showModal('Cities', '<p>You have no cities yet. Move your Settlers to good land (grassland, plains, rivers of food nearby) and press <b>Found city</b>.</p>'); return; }
    var t0 = myCiv().gtitles || 0;
    var h = '<div class="row" style="margin-bottom:8px"><span style="font-size:14px;color:var(--mute)">Click a city to open it.</span><button class="btn" id="cPlan" title="Every city\u2019s queue on one screen">Queue planner</button><button class="btn' + (t0 ? ' primary' : '') + '" id="cGovs">Governors' + (t0 ? ' (' + t0 + ' title' + (t0 > 1 ? 's' : '') + ' to spend)' : '') + '</button></div>';
    h += '<div class="scroll"><table><thead><tr><th style="width:24px"><input type="checkbox" id="cAll" title="Tick every city"></th><th>City</th><th class="r">Size</th><th class="r">Food</th><th class="r">Shields</th><th class="r">Trade</th><th class="r">Science</th><th class="r">Gold</th><th>Mood</th><th class="r">Loyalty</th><th>Building</th></tr></thead><tbody>';
    var tot = { sci: 0, gold: 0 };
    cs.forEach(function (c) {
      var y = E.cityYield(c);
      h += '<tr data-city="' + c.id + '" style="cursor:pointer"><td><input type="checkbox" data-tick="' + c.id + '"></td><td><b>' + esc(c.name) + '</b>' + (c.b.palace ? ' ★' : '') + '</td><td class="r num">' + c.size + '</td><td class="r num y-f">' + (y.surplus >= 0 ? '+' : '') + y.surplus + '</td><td class="r num y-p">' + y.p + '</td><td class="r num y-t">' + y.t + '</td><td class="r num y-s">' + y.sci + '</td><td class="r num" style="color:var(--gold)">' + y.gold + '</td><td>' + mood(c) + '</td><td class="r num" style="color:' + ((c.loy || 100) < 30 ? '#ff8a70' : (c.loy || 100) < 60 ? '#f0b040' : 'inherit') + '">' + Math.round(c.loy == null ? 100 : c.loy) + ((c.ld || 0) < 0 ? ' \u2193' : '') + (E.gvrAt(c) ? ' <span style="color:' + R.GOVERNORS[E.gvrAt(c)].color + '" title="' + esc(R.GOVERNORS[E.gvrAt(c)].name) + '">' + R.GOVERNORS[E.gvrAt(c)].icon + '</span>' : '') + '</td><td>' + esc(c.build ? E.itemName(c.build) : '') + ' <span style="color:var(--mute)">' + turnsFor(c) + '</span></td></tr>';
    });
    cs.forEach(function (c) { var y = E.cityYield(c); tot.sci += y.sci; tot.gold += y.gold; });
    h += '</tbody><tfoot><tr><td></td><td><b>All cities</b></td><td></td><td></td><td></td><td></td><td class="r num y-s"><b>' + tot.sci + '</b></td><td class="r num" style="color:var(--gold)"><b>' + tot.gold + '</b></td><td colspan="3" style="font-size:12.5px;color:var(--mute)">science and gold per turn, before upkeep</td></tr></tfoot></table></div>';
    var items = {}; cs.forEach(function (c) { E.buildOptions ? E.buildOptions(c).forEach(function (k) { items[k] = 1; }) : null; });
    h += '<div class="row" id="cMultiBar" style="flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center;justify-content:flex-start"><span style="font-size:13.5px;color:var(--mute)">Ticked cities:</span><select id="cMultiItem"><option value="">Choose something to build\u2026</option>' +
      Object.keys(items).sort(function (a, b) { return E.itemName(a) < E.itemName(b) ? -1 : 1; }).map(function (k) { return '<option value="' + k + '">' + esc(E.itemName(k)) + '</option>'; }).join('') + '</select><button class="btn" id="cMultiNow">Build now</button><button class="btn" id="cMultiQ">Add to queue</button>' +
      (tplList().length ? '<select id="cMultiTpl"><option value="">Template\u2026</option>' + tplList().map(function (t, ti) { return '<option value="' + ti + '">' + esc(t.name) + '</option>'; }).join('') + '</select><button class="btn" id="cMultiTplGo">Apply template</button>' : '') + '<span id="cMultiNote" style="font-size:13px;color:var(--gold)"></span></div>';
    showModal('Cities', h);
    function ticked() { return Array.prototype.slice.call($('mbody').querySelectorAll('[data-tick]:checked')).map(function (b) { return E.cityById(+b.dataset.tick); }).filter(Boolean); }
    function multiNote(t) { $('cMultiNote').textContent = t; }
    $('mbody').querySelectorAll('[data-tick]').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); }; });
    $('cAll').onchange = function () { var on = this.checked; $('mbody').querySelectorAll('[data-tick]').forEach(function (b) { b.checked = on; }); };
    function multi(q) {
      var k = $('cMultiItem').value, l = ticked(); if (!k) { multiNote('Choose what to build first.'); return; } if (!l.length) { multiNote('Tick some cities first.'); return; }
      var n = 0, skip = 0; l.forEach(function (c) { if (!E.canBuild(c, k)) { skip++; return; } if (q && c.build && !R.PROJECTS[c.build]) c.queue.push(k); else { E.setBuild(c, k); c.pick = 0; } n++; });
      multiNote(E.itemName(k) + (q ? ' queued in ' : ' set in ') + n + ' cit' + (n === 1 ? 'y' : 'ies') + (skip ? '; ' + skip + ' cannot build it' : '') + '.');
    }
    $('cMultiNow').onclick = function () { multi(false); };
    $('cMultiQ').onclick = function () { multi(true); };
    if ($('cMultiTplGo')) $('cMultiTplGo').onclick = function () { var t = tplList()[+$('cMultiTpl').value], l = ticked(); if (!t || !l.length) { multiNote('Tick some cities and choose a template.'); return; } var n = 0; l.forEach(function (c) { n += applyTpl(c, t); }); multiNote(n + ' items added across ' + l.length + ' cities.'); };
    $('mbody').querySelectorAll('[data-city]').forEach(function (r) { r.onclick = function () { closeModal(); openCity(E.cityById(+r.dataset.city)); }; });
    $('cGovs').onclick = function () { closeModal(); openGovernors(); };
    $('cPlan').onclick = function () { closeModal(); openQueuePlanner(); };
  }

  /* the queue planner: every city's build and queue on one screen. Drag items to reorder a city's queue (or onto
     another city to add them there), \u00d7 removes one, and a city's whole queue can be copied to the ticked cities. */
  function openQueuePlanner() {
    var cs = E.citiesOf(me), drag = null;
    function chip(c, id, qi) {
      return '<span class="qchip" draggable="true" data-c="' + c.id + '" data-q="' + qi + '" title="Drag to reorder, or onto another city to add it there">' + esc(E.itemName(id)) + '<b data-rm="' + c.id + ':' + qi + '" title="Remove">\u00d7</b></span>';
    }
    function render() {
      var h = '<p style="margin-top:0;font-size:14.5px;color:var(--mute)">Each row is a city: what it is building now, then its queue. Drag an item to move it within the queue, or onto another city\u2019s row to add it there. Tick cities, then use a city\u2019s \u201cCopy to ticked\u201d to give them the same queue.</p><div class="scroll"><table class="qplan"><tbody>';
      cs.forEach(function (c) {
        c.queue = c.queue || [];
        h += '<tr data-row="' + c.id + '"><td style="width:22px"><input type="checkbox" data-qt="' + c.id + '"></td><td style="white-space:nowrap"><b>' + esc(c.name) + '</b><br><span style="font-size:12.5px;color:var(--mute)">size ' + c.size + ' \u00b7 ' + E.cityYield(c).p + ' shields</span></td>' +
          '<td><span class="qnow">' + (c.build ? esc(E.itemName(c.build)) + ' <span style="color:var(--mute)">' + turnsFor(c) + '</span>' : '<i>nothing</i>') + '</span>' + c.queue.map(function (id, qi) { return chip(c, id, qi); }).join('') + '<span class="qdrop" data-c="' + c.id + '" data-q="' + c.queue.length + '">drop here</span></td>' +
          '<td style="white-space:nowrap"><button class="btn" data-copy="' + c.id + '"' + (c.queue.length ? '' : ' disabled') + '>Copy to ticked</button> <button class="btn" data-open="' + c.id + '">Open</button></td></tr>';
      });
      h += '</tbody></table></div><p id="qNote" style="font-size:13.5px;color:var(--mute);min-height:1.2em"></p>';
      $('mbody').innerHTML = h;
      var mb = $('mbody');
      mb.querySelectorAll('.qchip').forEach(function (el) {
        el.ondragstart = function (e) { drag = { c: +el.dataset.c, q: +el.dataset.q }; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'q'); } catch (x) { } };
      });
      mb.querySelectorAll('.qchip, .qdrop').forEach(function (el) {
        el.ondragover = function (e) { e.preventDefault(); el.classList.add('over'); };
        el.ondragleave = function () { el.classList.remove('over'); };
        el.ondrop = function (e) {
          e.preventDefault(); if (!drag) return;
          var from = E.cityById(drag.c), to = E.cityById(+el.dataset.c), at = +el.dataset.q, id = from.queue[drag.q];
          if (from === to) { from.queue.splice(drag.q, 1); if (at > drag.q) at--; from.queue.splice(at, 0, id); }
          else if (E.canBuild(to, id) || R.UNITS[id]) to.queue.splice(at, 0, id);
          else { $('qNote').textContent = to.name + ' cannot build ' + E.itemName(id) + '.'; drag = null; return; }
          drag = null; render();
        };
      });
      mb.querySelectorAll('[data-rm]').forEach(function (el) { el.onclick = function (e) { e.stopPropagation(); var p = el.dataset.rm.split(':'), c = E.cityById(+p[0]); c.queue.splice(+p[1], 1); render(); }; });
      mb.querySelectorAll('[data-open]').forEach(function (el) { el.onclick = function () { closeModal(); openCity(E.cityById(+el.dataset.open)); }; });
      mb.querySelectorAll('[data-copy]').forEach(function (el) {
        el.onclick = function () {
          var src = E.cityById(+el.dataset.copy), n = 0, skipped = 0;
          mb.querySelectorAll('[data-qt]:checked').forEach(function (b) {
            var c = E.cityById(+b.dataset.qt); if (!c || c === src) return;
            c.queue = src.queue.filter(function (id) { var ok = E.canBuild(c, id) || (R.UNITS[id] && E.canBuild(c, id)); if (!ok) skipped++; return ok; }).slice();
            if (!c.build || R.PROJECTS[c.build]) { var nx = c.queue.shift(); if (nx) { E.setBuild(c, nx); c.pick = 0; } }
            n++;
          });
          render();
          $('qNote').textContent = n ? 'Copied ' + src.name + '\u2019s queue to ' + n + ' cit' + (n === 1 ? 'y' : 'ies') + (skipped ? ' (' + skipped + ' item' + (skipped > 1 ? 's' : '') + ' they cannot build were left out)' : '') + '.' : 'Tick the cities to copy it to first.';
        };
      });
    }
    showModal('Queue planner', '', function () { $('modal').classList.remove('wide'); }); $('modal').classList.add('wide'); render();
  }

  function mood(c) {
    var hp = E.happiness(c);
    if (c.riot) return '<b style="color:#ff8a70">Disorder</b>';
    if (hp.disorder && !c.autoOrder) return '<b style="color:#f0b050">Riots next turn</b>';
    return '<span style="color:var(--mute)">' + hp.happy + ' happy · ' + hp.unhappy + ' unhappy' + (hp.ent ? ' · ' + hp.ent + ' ent.' : '') + '</span>';
  }
  function face(kind, n) {
    var col = { happy: '#e6c35c', content: '#cfc6b3', unhappy: '#e0684c', ent: '#a98be0' }[kind], out = '';
    var mouth = kind === 'happy' ? 'M7 12.5q4 3.5 8 0' : kind === 'unhappy' ? 'M7 14.5q4-3.5 8 0' : kind === 'ent' ? 'M7 12.5q4 4 8 0z' : 'M7.5 13.5h7';
    for (var i = 0; i < n; i++) out += '<svg width="22" height="22" viewBox="0 0 22 22" aria-label="' + kind + '"><circle cx="11" cy="11" r="10" fill="' + col + '"/><circle cx="7.8" cy="8.6" r="1.3" fill="#1d1a16"/><circle cx="14.2" cy="8.6" r="1.3" fill="#1d1a16"/><path d="' + mouth + '" stroke="#1d1a16" stroke-width="1.6" fill="' + (kind === 'ent' ? '#1d1a16' : 'none') + '" stroke-linecap="round"/>' + (kind === 'ent' ? '<path d="M3 5l3 2M19 5l-3 2" stroke="#1d1a16" stroke-width="1.4"/>' : '') + '</svg>';
    return out;
  }

  /* ---------- nations ---------- */
  function openNations() {
    tutFlag('nationsOpened');
    function render() {
      var c = myCiv(), myP = E.militaryPower(me);
      var h = '<div class="go" style="margin:0 0 8px;justify-content:flex-start"><button class="btn" id="nWeb">The web of nations: who is at war, allied or trading</button></div><table><thead><tr><th>Nation</th><th>Relations</th><th>Attitude</th><th class="r">Cities</th><th>Army vs yours</th><th class="r">Score</th><th></th></tr></thead><tbody>';
      h += '<tr><td><span class="sw" style="background:' + c.color + '"></span><b>' + esc(c.name) + '</b> <span style="color:var(--mute)">(you)</span></td><td></td><td>' + esc(E.govOf(c).name) + '</td><td class="r num">' + E.citiesOf(me).length + '</td><td></td><td class="r num">' + E.score(me) + '</td><td class="r">' + '<button class="btn" data-ftree="' + me + '" title="Rulers and the leader\u2019s trait" style="min-width:38px">\u265b</button> ' + '</td></tr>';
      h += '<tr><td colspan="7" style="font-size:13px;color:var(--mute);padding-top:0">Culture ' + (c.culture || 0) + ' \u00b7 Great People ' + Math.floor(c.gpp || 0) + ' / ' + E.gpNeed(c) + ' points to the next' + (c.golden > 0 ? ' \u00b7 <b style="color:var(--gold)">celebrating, ' + c.golden + ' turns left</b>' : '') + '</td></tr>';
      E.S.civs.forEach(function (o) {
        if (o.id === me || o.barb || o.cs) return;
        if (!c.met[o.id]) { h += '<tr><td style="color:var(--mute)">Unknown nation</td><td colspan="6" style="color:var(--mute)">Not yet met</td></tr>'; return; }
        if (!o.alive) { h += '<tr><td><span class="sw" style="background:' + o.color + ';opacity:.4"></span><s>' + esc(o.name) + '</s></td><td colspan="6" style="color:var(--mute)">Destroyed</td></tr>'; return; }
        var war = E.atWar(me, o.id), ratio = E.militaryPower(o.id) / Math.max(1, myP);
        var arm = ratio > 1.4 ? 'Much stronger' : ratio > 1.1 ? 'Stronger' : ratio > 0.8 ? 'Similar' : ratio > 0.5 ? 'Weaker' : 'Much weaker';
        var emb = (c.emb || {})[o.id] || E.hasWonder(me, 'marcopolo');
        var extra = emb ? '<br><span style="color:var(--mute);font-size:12px">' + o.gold + ' gold · ' + Object.keys(o.techs).length + ' techs · culture ' + (o.culture || 0) + (o.ship ? ' · ' + esc(shipLine(o)) : '') + '</span>' : (o.ship && o.ship.launched ? '<br><span style="color:#ff8a70;font-size:12px">' + esc(shipLine(o)) + '</span>' : '');
        h += '<tr><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(o.name) + '</b>' + (emb ? ' <span title="Embassy" style="color:var(--gold)">\u2691</span>' : '') + '<br><span style="color:var(--mute);font-size:13px">' + esc(o.leader) + ' \u00b7 ' + esc(E.temperament(o).join(', ')) + '</span><br><span style="font-size:12px;color:var(--mute)">' + esc(E.agendaName(o, 'h')) + (E.agendaKnown(o.id, me) ? ' \u00b7 ' + esc(R.AGENDAS[o.agx].name) : ' \u00b7 ?') + ' \u00b7 ' + ageChip(E.ageKind(o)) + '</span>' + extra + '</td>' +
          '<td>' + (war ? '<span class="war">At war</span>' : o.master === me ? '<span class="peace" style="color:var(--gold)">Your vassal</span>' : myCiv().master === o.id ? '<span class="war" style="color:#f0b050">Your master</span>' : E.allied(me, o.id) ? '<span class="peace" style="color:var(--gold)">Allied</span>' : '<span class="peace">Peace</span>') + (E.masterOf(o.id) != null && o.master !== me ? '<br><span style="color:var(--mute);font-size:12.5px">vassal of the ' + esc(E.civ(o.master).name) + '</span>' : '') + '<br><span style="color:var(--mute);font-size:12.5px">' + esc(E.govOf(o).name) + '</span></td><td title="' + esc(opinionTip(o)) + '" style="cursor:help">' + mood2(E.att(o.id, me)) + (E.grievances(o.id, me) ? '<br><span style="font-size:12px;color:#f0b050">' + E.grievances(o.id, me) + ' grievances</span>' : '') + (E.grievances(me, o.id) >= R.GRIEVANCE.justify || E.condemned(o.id) ? '<br><span style="font-size:12px;color:var(--gold)">war justified</span>' : '') + '</td><td class="r num">' + E.citiesOf(o.id).length + '</td><td>' + arm + '</td><td class="r num">' + E.score(o.id) + '</td>' +
          '<td class="r" style="white-space:nowrap">' + '<button class="btn" data-ftree="' + o.id + '" title="Rulers and the leader\u2019s trait" style="min-width:38px">\u265b</button> ' + '<button class="btn" data-anthem="' + o.id + '" title="Hear the anthem of the ' + esc(o.name) + '" style="min-width:38px">\u266a</button> <button class="btn primary" data-talk="' + o.id + '">Talk</button> ' + (war ? '<button class="btn" data-peace="' + o.id + '">Propose peace</button>' : '<button class="btn" data-war="' + o.id + '">Declare war</button>') + '</td></tr>';
      });
      h += '</tbody></table>';
      if (E.opt('spy')) h += '<div class="go" style="margin:8px 0 0"><button class="btn" id="nEsp">Espionage (' + E.agentsOf(me).length + ' agent' + (E.agentsOf(me).length === 1 ? '' : 's') + ')</button><button class="btn" id="nNews">World news</button></div>';
      else h += '<div class="go" style="margin:8px 0 0"><button class="btn" id="nNews">World news</button></div>';
      h += congressHtml();
      h += csTable();
      var myRes = E.resOf(me), rkeys = Object.keys(myRes);
      h += '<div class="lbl">Your resources</div><div style="font-size:14.5px;line-height:1.7">' + (rkeys.length ? rkeys.sort().map(function (k) {
        var sp = R.SPECIALS[k], imp = myRes[k] === 'import';
        return '<span class="restag ' + sp.kind + '">' + esc(sp.name) + (imp ? ' <small>traded, ' + (c.imp[k].until - E.S.turn) + 't</small>' : myRes[k] === 'cs' ? ' <small>from a city-state</small>' : '') + '</span>';
      }).join(' ') : '<span style="color:var(--mute)">None connected yet. Strategic resources (horses, iron, coal, oil...) let you build certain units; each luxury (gold, silk, tea, marble and many more) makes citizens content in every city, with diminishing returns after the first ' + R.LUX_CONTENT.full + '. Build roads or mines on them inside your borders.</span>') + '</div>';
      if (E.S.wonders.apollo != null || c.ship) {
        var sp = c.ship || { s: 0, c: 0, m: 0 };
        h += '<div class="lbl">Your spaceship</div><div class="row" style="font-size:15px"><span>' + (sp.launched ? esc(shipLine(c)) : sp.s + ' / ' + R.SPACE.minS + '+ structurals \u00b7 ' + sp.c + ' / ' + R.SPACE.minC + '+ components \u00b7 ' + sp.m + ' / ' + R.SPACE.minM + '+ modules' + (E.spaceReady(c) ? ' \u00b7 flight time ' + E.spaceTravel(c) + ' turns' : '')) + '</span>' +
          (!sp.launched ? '<button class="btn primary" id="launch"' + (E.spaceReady(c) ? '' : ' disabled title="Build parts in your cities: Space Structurals (Space Flight), Components (Plastics), Modules (Superconductors)."') + '>Launch</button>' : '') + '</div>' +
          '<p style="color:var(--mute);font-size:13px;margin-top:4px">More components make the flight faster. If your capital falls while the ship is in flight, it is lost.</p>';
      }
      h += '<p style="color:var(--mute);font-size:13px">Nations you meet start at peace. Attacking a nation at peace declares war. Rivals may sue for peace when a war goes badly for them. Each leader judges you by their agendas and by the grievances they hold: declaring war, conquering, breaking alliances, spying and settling too close all leave grievances, and other nations see it too. Hover over a mood to see why; Talk shows it in full.</p>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      if ($('nWeb')) $('nWeb').onclick = function () { closeModal(); openDiploWeb(); };
      if ($('launch')) $('launch').onclick = function () { var r = E.launch(myCiv()); if (r.err) toast(r.err, 'alert'); flushEvents(); render(); };
      if ($('nEsp')) $('nEsp').onclick = function () { openEspionage(); };
      if ($('nNews')) $('nNews').onclick = function () { openNews(); };
      $('mbody').querySelectorAll('[data-war]').forEach(function (b) { b.onclick = function () { confirmWar(+b.dataset.war, function () { openNations(); }); return; E.declareWar(me, +b.dataset.war); flushEvents(); render(); }; });
      $('mbody').querySelectorAll('[data-talk]').forEach(function (b) { b.onclick = function () { openTalk(E.civ(+b.dataset.talk)); }; });
      $('mbody').querySelectorAll('[data-ftree]').forEach(function (b) { b.onclick = function () { var k = E.civ(+b.dataset.ftree); showModal('The ' + k.name, traitLine(k) + familyTreeHtml(k) + '<div class="go"><button class="btn" id="ftBack">Back to Nations</button></div>'); $('ftBack').onclick = openNations; }; });
      $('mbody').querySelectorAll('[data-anthem]').forEach(function (b) { b.onclick = function () { var k = E.civ(+b.dataset.anthem); if (window.Sound) { Sound.init(); if (Sound.prefs.anthem === false) toast('Anthems are turned off in the Menu.'); else if (!Sound.prefs.sfx) toast('Sound effects are turned off in the Menu.'); else Sound.anthem(k.name, styleOf(k), true); } }; });
      $('mbody').querySelectorAll('[data-emj]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.emj, e = E.S.wc.em[i]; E.joinEmergency(me, i, true); if (e) E.grieve(e.target, me, 10, 'joined an emergency against them', true); openNations(); }; });
      $('mbody').querySelectorAll('[data-cs]').forEach(function (b) { b.onclick = function () { openCS(E.civ(+b.dataset.cs)); }; });
      $('mbody').querySelectorAll('[data-peace]').forEach(function (b) {
        b.onclick = function () {
          var o = E.civ(+b.dataset.peace);
          if (AI.considerPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); }
          else { o.war[me] = o.war[me]; toast(o.leader + ' refuses. The ' + o.name + ' will fight on.', 'alert'); }
          render();
        };
      });
    }
    showModal('Nations', ''); render();
  }

  /* ---------- ages and era score ---------- */
  var AGR = R.AGES;
  function ageChip(k) { var K = AGR.KINDS[k || 'normal']; return '<b style="color:' + K.color + '">' + K.name + '</b>'; }
  function openAges(msg) {
    tutFlag('agesOpened');
    var c = myCiv(), sel = [], dark = null;
    function render() {
      var S = E.S, k = E.ageKind(c), th = E.ageThresh(c), es = c.es || 0, slots = E.dedSlots(c), picking = !!c.agePick, golden = E.isGoldenAge(c);
      var sc = E.maxTurns() / 400, minT = S.age.start + Math.round(AGR.minLen * sc), maxT = S.age.start + Math.round(AGR.maxLen * sc);
      var h = msg ? '<p style="font-size:15.5px;margin:0 0 10px;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>' : '';
      h += '<div class="row" style="font-size:17px"><span>The <b>' + esc(E.ageName()) + '</b> · ' + ageChip(k) + '</span><span style="color:var(--mute);font-size:14px">began on turn ' + S.age.start + '</span></div>';
      h += '<p style="margin:4px 0 0;font-size:14.5px">' + esc(AGR.KINDS[k].desc) + '</p>';
      var max = Math.max(th.golden + 8, es + 3), pct = function (v) { return Math.min(100, v / max * 100); };
      var col = es >= th.golden ? 'var(--gold)' : es >= th.dark ? 'var(--food)' : '#a99bd6';
      h += '<div class="lbl">Era score this age: <span class="num">' + es + '</span></div>' +
        '<div class="agebar" title="Dark below ' + th.dark + ', golden at ' + th.golden + '"><i style="width:' + pct(es) + '%;background:' + col + '"></i><u style="left:' + pct(th.dark) + '%"></u><u class="g" style="left:' + pct(th.golden) + '%"></u></div>' +
        '<div style="font-size:13.5px;color:var(--mute);margin-top:4px">Below <b>' + th.dark + '</b>: your next age is a Dark Age. <b>' + th.golden + '</b> or more: a ' + (k === 'dark' ? 'Heroic Age (a comeback from a dark one)' : 'Golden Age') + '. In between: a Normal Age. ' +
        'The next age begins when the world moves into a new era, at the earliest on turn ' + minT + ' and at the latest on turn ' + maxT + '. Historic moments earn era score: founding cities, building wonders, discoveries, firsts in the world, great people, religion, conquest and more.</div>';
      // dedications
      h += '<div class="lbl">' + (slots > 1 ? 'Dedications' : 'Dedication') + (picking ? ' · <span style="color:var(--gold)">choose ' + slots + '</span>' : '') + '</div>';
      if (!golden) h += '<p style="margin:0 0 6px;font-size:13.5px;color:var(--mute)">Outside a golden age a dedication only earns extra era score; in a golden or heroic age you also get its golden bonus.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">';
      Object.keys(AGR.DEDICATIONS).forEach(function (d) {
        var D = AGR.DEDICATIONS[d], on = picking ? sel.indexOf(d) >= 0 : (c.ded || []).indexOf(d) >= 0;
        if (!picking && !on) return;
        h += '<div class="opt' + (on ? ' on' : '') + '"' + (picking ? ' data-ded="' + d + '" style="cursor:pointer"' : '') + '><span><b>' + esc(D.name) + '</b><small>' + esc(D.scoreDesc) + '</small><small style="color:' + (golden ? 'var(--gold)' : 'var(--mute)') + '">Golden: ' + esc(D.golden) + '</small></span></div>';
      });
      if (!picking && !(c.ded || []).length) h += '<div style="color:var(--mute);font-size:14px">None.</div>';
      h += '</div>';
      if (k === 'dark') {
        h += '<div class="lbl">Dark Age policy' + (picking ? ' · <span style="color:var(--gold)">choose one</span>' : '') + '</div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">';
        Object.keys(AGR.DARK).forEach(function (d) {
          var D = AGR.DARK[d], on = picking ? dark === d : c.darkCard === d;
          if (!picking && !on) return;
          h += '<div class="opt' + (on ? ' on' : '') + '"' + (picking ? ' data-dark="' + d + '" style="cursor:pointer"' : '') + '><span><b>' + esc(D.name) + '</b><small>' + esc(D.desc) + '</small></span></div>';
        });
        h += '</div>';
      }
      if (picking) h += '<div class="go"><button class="btn primary" id="agePick"' + (sel.length === slots && (k !== 'dark' || dark) ? '' : ' disabled') + '>Confirm</button></div>';
      // moments
      var ms = (c.moms || []).filter(function (m) { return m.a === S.age.n; }).slice().reverse();
      h += '<div class="lbl">Historic moments this age</div>';
      h += ms.length ? '<div style="max-height:190px;overflow:auto;font-size:14px;line-height:1.65">' + ms.map(function (m) { return '<div><span style="color:var(--mute)">' + esc(E.yearOf(m.t)) + '</span> · ' + esc(m.x) + (m.n > 1 ? ' ×' + m.n : '') + ' <b style="color:var(--gold)">+' + m.p + '</b></div>'; }).join('') + '</div>'
        : '<p style="margin:0;color:var(--mute);font-size:14px">None yet.</p>';
      // past ages and the world
      var hist = c.ageHist || [];
      if (hist.length) {
        h += '<div class="lbl">Your past ages</div><div style="font-size:14px;line-height:1.65">' + hist.map(function (a) {
          return '<div>' + esc(E.ageName(a)) + ': ' + ageChip(a.k) + ' — ' + a.es + ' era score (dark below ' + a.dark + ', golden at ' + a.golden + ') led to a ' + ageChip(a.next) + '</div>';
        }).join('') + '</div>';
      }
      var others = S.civs.filter(function (o) { return o.id !== me && E.isNation(o) && o.alive && c.met[o.id]; });
      if (others.length) h += '<div class="lbl">The world</div><div style="font-size:14px;line-height:1.7">' + others.map(function (o) { return '<span style="white-space:nowrap;margin-right:14px"><span class="sw" style="background:' + o.color + '"></span>' + esc(o.name) + ': ' + ageChip(E.ageKind(o)) + '</span>'; }).join('') + '</div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-ded]').forEach(function (b) { b.onclick = function () {
        var d = b.dataset.ded, i = sel.indexOf(d);
        if (i >= 0) sel.splice(i, 1); else { sel.push(d); if (sel.length > slots) sel.shift(); }
        render();
      }; });
      $('mbody').querySelectorAll('[data-dark]').forEach(function (b) { b.onclick = function () { dark = b.dataset.dark; render(); }; });
      if ($('agePick')) $('agePick').onclick = function () {
        var r = E.setDedications(me, sel, dark);
        msg = r.err ? esc(r.err) : 'Dedicated. ' + (golden ? 'Your golden bonuses are in force.' : 'Each matching moment now earns extra era score.');
        renderTop(); render();
      };
    }
    showModal('Ages and era score', ''); render();
  }

  /* ---------- opinion: agendas and grievances ---------- */
  function agendaLines(o) {
    var known = E.agendaKnown(o.id, me), a = R.AGENDAS;
    return '<b>' + esc(E.agendaName(o, 'h')) + '</b> <span style="color:var(--mute)">(' + esc(a[o.agh].desc) + ')</span><br>' +
      (known ? '<b>' + esc(a[o.agx].name) + '</b> <span style="color:var(--mute)">(hidden agenda: ' + esc(a[o.agx].desc) + ')</span>'
             : '<span style="color:var(--mute)">Hidden agenda: unknown. An embassy, or ' + R.AGENDA_REVEAL + ' turns of contact, will reveal it.</span>');
  }
  function opinionRows(o) {
    var mods = E.opinionMods(o.id, me), known = E.agendaKnown(o.id, me), rows = [];
    var m = E.mem(o.id, me);
    rows.push([m, m ? 'Your history together: deals, gifts, wars and alliances' : 'Your history together']);
    mods.forEach(function (x) { rows.push([x.v, x.k === 'hidden' && !known ? 'Something about you (a hidden agenda)' : x.x]); });
    return rows;
  }
  function opinionTip(o) { return 'What ' + o.leader + ' thinks of you: ' + opinionRows(o).map(function (r) { return (r[0] > 0 ? '+' : '') + r[0] + ' ' + r[1]; }).join('; '); }
  function opinionHtml(o) {
    var rv = E.rivalView(o.id, me), ls = E.lettersFor(me, o.id).slice(-3).reverse();
    var h = rv ? '<div class="lbl">In ' + esc(o.leader) + '\u2019s own words</div><blockquote class="rview">\u201c' + esc(rv.says.join(' ')) + '\u201d</blockquote>' +
      (rv.would.length ? '<div class="rwould"><b>What would change their mind</b><ul>' + rv.would.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '') : '';
    if (ls.length) h += '<div class="lbl">Letters from the ' + esc(o.name) + '</div>' + ls.map(function (L) { return '<div class="lline"><span>' + esc(E.yearOf(L.t)) + '</span> ' + esc(L.body.length > 90 ? L.body.slice(0, 88) + '\u2026' : L.body) + ' <a href="#" onclick="return false" data-letter="' + E.S.letters.indexOf(L) + '">Read</a></div>'; }).join('');
    h += '<div class="lbl">What ' + esc(o.leader) + ' thinks of you</div><table class="optab"><tbody>';
    opinionRows(o).forEach(function (r) { h += '<tr><td class="r num" style="width:48px;color:' + (r[0] > 0 ? 'var(--food)' : r[0] < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (r[0] > 0 ? '+' : '') + r[0] + '</td><td>' + esc(r[1]) + '</td></tr>'; });
    h += '<tr><td class="r num" style="border-top:1px solid var(--line)"><b>' + E.att(o.id, me) + '</b></td><td style="border-top:1px solid var(--line)">' + mood2(E.att(o.id, me)) + '</td></tr></tbody></table>';
    var gl = (o.grLog || []).filter(function (g) { return g.by === me; }).slice(-4).reverse();
    if (E.grievances(o.id, me)) h += '<p style="margin:4px 0 0;font-size:13.5px;color:var(--mute)">They hold ' + E.grievances(o.id, me) + ' grievances against you' + (gl.length ? ': you ' + gl.map(function (g) { return esc(g.x) + ' (' + esc(E.yearOf(g.t)) + ')'; }).join(', ') : '') + '. Grievances fade with time, faster in peace.</p>';
    var mine = E.grievances(me, o.id);
    if (mine) h += '<p style="margin:4px 0 0;font-size:13.5px">You hold <b>' + mine + '</b> grievances against them' + (E.justified(me, o.id) ? ': <b style="color:var(--gold)">a war on them would be justified</b> and the world would not hold it against you.' : '.') + '</p>';
    else if (E.condemned(o.id)) h += '<p style="margin:4px 0 0;font-size:13.5px">The World Congress has condemned them: <b style="color:var(--gold)">a war on them would be justified</b>.</p>';
    h += '<p style="margin:6px 0 0;font-size:14px"><span style="color:var(--mute)">Temperament:</span> ' + esc(E.temperament(o).join(', ')) + '<br><span style="color:var(--mute)">Agendas:</span> ' + agendaLines(o) + '</p>' + traitLine(o) + familyTreeHtml(o);
    return h;
  }

  /* ---------- the World Congress ---------- */
  function congressHtml() {
    var S = E.S, c = myCiv();
    if (!S.wc) return '<div class="lbl">World Congress</div><p style="margin:0;font-size:14px;color:var(--mute)">The World Congress will be founded when the first nation reaches the ' + R.ERAS[R.CONGRESS.era] + ' era.</p>';
    var h = '<div class="lbl">World Congress</div><p style="margin:0 0 6px;font-size:14.5px">You have <b>' + E.delegates(me) + '</b> delegate' + (E.delegates(me) === 1 ? '' : 's') + ' (1, plus 1 for each city-state you are the ally of, plus 1 in a golden or heroic age). ' +
      (S.wc.sess ? 'A session is meeting now.' : 'Next session: turn ' + S.wc.next + ' (' + Math.max(0, S.wc.next - S.turn) + ' turns).') + '</p>';
    var act = S.wc.active || [];
    h += act.length ? '<div style="font-size:14.5px;line-height:1.6">In force until the next session: ' + act.map(function (r) { return '<div>• <b>' + esc(E.resTitle(r)) + '</b> — ' + esc(E.resText(r)) + '</div>'; }).join('') + '</div>'
      : '<p style="margin:0;font-size:14px;color:var(--mute)">No resolutions are in force.</p>';
    var EM = R.EMERGENCIES, ems = E.activeEmergencies();
    ems.forEach(function (e) {
      var i = S.wc.em.indexOf(e), T0 = E.civ(e.target), mine = e.members.indexOf(me) >= 0, vs = e.target === me;
      h += '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;border:1px solid ' + (vs ? '#ec5a3c' : 'var(--line)') + ';font-size:14.5px"><b style="color:#ff9f80">' + esc(EM.KINDS[e.k].name) + '</b> against the ' + (vs ? '<b>you</b>' : esc(T0.name)) + ' \u00b7 ' + Math.max(0, e.end - S.turn) + ' turns left. ' +
        (e.k === 'conquest' ? 'Goal: retake ' + esc((E.cityById(e.city) || { name: 'the city' }).name) + '.' : 'Goal: take any city from them.') + ' Members: ' + esc(e.members.map(function (m) { return m === me ? 'you' : E.civ(m).name; }).join(', ') || 'none') + '.' +
        (!vs && !mine && e.declined.indexOf(me) < 0 && myCiv().met[e.target] ? ' <button class="btn" data-emj="' + i + '" style="min-height:28px;padding:0 9px;font-size:12.5px">Join</button>' : '') + '</div>';
    });
    if (S.wc.comp) {
      var CK = R.COMPETITIONS.KINDS[S.wc.comp.k], stn = E.compStandings();
      h += '<div style="margin-top:8px;font-size:14.5px"><b style="color:var(--gold)">' + esc(CK.name) + '</b> \u00b7 ' + Math.max(0, S.wc.comp.end - S.turn) + ' turns left. ' + esc(CK.desc) + ' The winner gets ' + R.COMPETITIONS.es1 + ' era score and gold, the runner-up ' + R.COMPETITIONS.es2 + ' era score.<br><span style="color:var(--mute);font-size:13.5px">' +
        stn.slice(0, 5).map(function (q, n) { var k0 = E.civ(q[0]); return (n + 1) + '. ' + (q[0] === me ? '<b>you</b>' : myCiv().met[q[0]] ? esc(k0.name) : 'unknown') + ' ' + q[1].toLocaleString() + ' ' + CK.unit; }).join(' \u00b7 ') + (stn.findIndex(function (q) { return q[0] === me; }) >= 5 ? ' \u00b7 you: ' + (stn.findIndex(function (q) { return q[0] === me; }) + 1) + 'th' : '') + '</span></div>';
    } else if (S.wc.nextComp && S.wc.nextComp > S.turn) h += '<p style="margin:6px 0 0;font-size:13.5px;color:var(--mute)">Next competition in ' + (S.wc.nextComp - S.turn) + ' turns.' + (S.wc.lastComp ? ' Last: the ' + esc(R.COMPETITIONS.KINDS[S.wc.lastComp.k].name) + ', won by ' + (S.wc.lastComp.res[0] ? (S.wc.lastComp.res[0][0] === me ? 'you' : 'the ' + esc(E.civ(S.wc.lastComp.res[0][0]).name)) : 'no one') + '.' : '') + '</p>';
    var last = (S.wc.hist || [])[S.wc.hist.length - 1];
    if (last) h += '<p style="margin:6px 0 0;font-size:13.5px;color:var(--mute)">Last session (' + esc(E.yearOf(last.t)) + '): ' + last.r.map(function (r) { return esc(E.resTitle(r)) + ' ' + (r.pass ? 'passed' : 'failed') + ' ' + r.yes + '–' + r.no; }).join('; ') + '.</p>';
    return h;
  }
  function emergencyModal(i) {
    var e = E.S.wc && E.S.wc.em && E.S.wc.em[i]; if (!e || e.done) return runModalQueue();
    var T0 = E.civ(e.target), EM = R.EMERGENCIES, K = EM.KINDS[e.k];
    var goal = e.k === 'conquest' ? 'take ' + esc((E.cityById(e.city) || { name: 'the city' }).name) + ' back from them' : 'take any city from them';
    showModal(K.name, '<p style="font-size:16px;margin-top:0">The World Congress declares a <b>' + esc(K.name) + '</b> against the <b>' + esc(T0.name) + '</b>: ' + esc(e.why) + '</p>' +
      '<p style="font-size:15px">Members fight the ' + esc(T0.name) + ' with <b>+' + Math.round(EM.bonus * 100) + '%</b> strength, and their wars on them are justified. If the members ' + goal + ' by turn ' + e.end + ', each gets ' + EM.reward.es + ' era score and gold. If they fail, the ' + esc(T0.name) + ' are rewarded instead.</p>' +
      '<p style="font-size:14px;color:var(--mute)">Joined so far: ' + esc(e.members.map(function (m) { return E.civ(m).name; }).join(', ') || 'no one') + '. Joining does not declare war by itself, but the ' + esc(T0.name) + ' will remember it.</p>' +
      '<div class="go"><button class="btn primary" id="emJoin">Join the emergency</button><button class="btn" id="emNo">Stay out</button></div>');
    $('emJoin').onclick = function () { E.joinEmergency(me, i, true); E.grieve(e.target, me, 10, 'joined an emergency against them', true); closeModal(); renderTop(); };
    $('emNo').onclick = function () { E.joinEmergency(me, i, false); closeModal(); };
  }
  function congressModal() {
    var S = E.S, sess = S.wc && S.wc.sess;
    if (!sess) return runModalQueue();
    var votes = sess.res.map(function () { return null; });
    /* how each delegation is expected to vote, and what it would cost to win them over to your side */
    function forecastHtml(i) {
      var f = E.congressForecast(i), want = votes[i], yes = want === 'yes' ? E.delegates(me) : 0, no = want === 'no' ? E.delegates(me) : 0;
      f.forEach(function (q) { if (q.v === 'yes') yes += q.d; else if (q.v === 'no') no += q.d; });
      var h = '<div style="font-size:13.5px;border-top:1px solid var(--line);padding-top:6px"><span style="color:var(--mute)">Expected: <b style="color:' + (yes > no ? 'var(--food)' : '#ff8a70') + '">' + yes + ' for, ' + no + ' against</b>' + (want ? ' with your vote' : '') + '.</span>';
      h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:5px">' + f.map(function (q) {
        var o = E.civ(q.civ), lab = q.v === 'yes' ? 'for' : q.v === 'no' ? 'against' : 'undecided', col = q.v === 'yes' ? 'var(--food)' : q.v === 'no' ? '#ff8a70' : 'var(--mute)';
        var chip = '<span class="chip" style="display:inline-flex;gap:6px;align-items:center;padding:3px 8px;border:1px solid var(--line);border-radius:8px"><span class="sw" style="background:' + o.color + '"></span>' + esc(o.name) + ' (' + q.d + ') <b style="color:' + col + '">' + lab + '</b>' + (q.lobbied ? ' <span title="You lobbied them">\u2713</span>' : '');
        if (want && q.v !== want && !q.lobbied) {
          var lc = E.lobbyCost(i, q.civ, want, me);
          chip += lc.err ? ' <span style="color:var(--mute)" title="' + esc(lc.err) + '">\u2014</span>' : ' <button class="btn" style="min-height:24px;padding:1px 8px;font-size:12.5px" data-lob="' + i + ':' + q.civ + ':' + want + '"' + (myCiv().gold < lc.cost ? ' disabled title="Not enough gold"' : ' title="Pay their envoys to vote with you"') + '>Lobby ' + lc.cost + 'g</button>';
        }
        return chip + '</span>';
      }).join('') + '</div>' + (want ? '' : '<span style="color:var(--mute)">Choose your vote to lobby others to join you.</span>') + '</div>';
      return h;
    }
    function render() {
      var h = '<p style="font-size:16px;margin-top:0">The World Congress is in session. You have <b>' + E.delegates(me) + '</b> delegate' + (E.delegates(me) === 1 ? '' : 's') + '; every nation votes with all of its delegates. A resolution passes with more votes for than against and lasts until the next session, in ' + E.wcEvery() + ' turns.</p>';
      sess.res.forEach(function (r, i) {
        var by = E.civ(r.by);
        h += '<div class="opt" style="flex-direction:column;align-items:stretch;margin-bottom:8px;gap:6px"><span><b style="font-size:16px">' + esc(E.resTitle(r)) + '</b><small>' + esc(E.resText(r)) + '</small><small>Proposed by ' + (r.by === me ? 'you' : 'the ' + esc(by.name)) + '.</small></span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' + [['yes', 'Vote for'], ['no', 'Vote against'], ['', 'Abstain']].map(function (q) {
            var on = (votes[i] || '') === q[0];
            return '<button class="btn' + (on ? ' primary' : '') + '" data-v="' + i + ':' + q[0] + '">' + q[1] + '</button>';
          }).join('') + '</div>' + forecastHtml(i) + '</div>';
      });
      h += '<div class="go"><button class="btn primary" id="wcCast">Cast your votes</button></div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { var p = b.dataset.v.split(':'); votes[+p[0]] = p[1] || null; render(); }; });
      $('mbody').querySelectorAll('[data-lob]').forEach(function (b) { b.onclick = function () {
        var p = b.dataset.lob.split(':'), r0 = E.lobby(+p[0], +p[1], p[2], me);
        if (r0.err) toast(r0.err, 'bad'); else { if (window.Sound) Sound.play('coin'); toast('The ' + E.civ(+p[1]).name + ' will vote ' + (p[2] === 'yes' ? 'for' : 'against') + ' (' + r0.cost + ' gold).', 'good'); renderTop(); }
        render();
      }; });
      $('wcCast').onclick = function () {
        var out = E.congressVote(me, votes) || [];
        closeModal(); flushEvents(); renderTop();
        if (!out.length && E.S.wc && E.S.wc.sess) toast('Your votes are cast. The World Congress decides once every player has voted.', 'good');
        if (out.length) showModal('The World Congress decides', '<div style="font-size:15.5px;line-height:1.6">' + out.map(function (o) {
          var yes = [], no = [];
          for (var k in o.votes) { var nm0 = +k === me ? 'you' : E.civ(+k).name; if (o.votes[k] === 'yes') yes.push(nm0); else if (o.votes[k] === 'no') no.push(nm0); }
          return '<p style="margin:0 0 10px"><b>' + esc(E.resTitle(o.res)) + '</b> ' + (o.pass ? '<b style="color:var(--food)">passes</b>' : '<b style="color:#ff8a70">fails</b>') + ', ' + o.yes + ' to ' + o.no + '.<br><span style="color:var(--mute);font-size:13.5px">For: ' + esc(yes.join(', ') || 'no one') + '. Against: ' + esc(no.join(', ') || 'no one') + '.</span></p>';
        }).join('') + '</div><div class="go"><button class="btn primary" data-close>Close</button></div>');
      };
    }
    showModal('The World Congress', ''); render();
  }

  /* ---------- city-states ---------- */
  var CS_STATUS = { ally: ['Ally', 'var(--gold)'], friend: ['Friend', 'var(--food)'], neutral: ['Neutral', 'var(--mute)'], angry: ['Angry', '#f0b050'], war: ['At war', '#ff8a70'] };
  function csStatusTag(o) { var st = CS_STATUS[E.csStatus(o, me)]; return '<b style="color:' + st[1] + '">' + st[0] + '</b>'; }
  /* influence bar from -60 to 120, with marks at 0, Friend and Ally, and the current ally's standing */
  function infBar(o) {
    var lo = -60, hi = R.CS.max, v = E.csInf(o, me), pct = function (n) { return Math.max(0, Math.min(100, (n - lo) / (hi - lo) * 100)); };
    var col = v >= R.CS.ally ? 'var(--gold)' : v >= R.CS.friend ? 'var(--food)' : v >= 0 ? 'var(--acc2)' : '#e0684c';
    var h = '<div class="infbar" title="Your influence: ' + v + '. Friend at ' + R.CS.friend + ', ally at ' + R.CS.ally + ' (and more than anyone else).">';
    h += v >= 0 ? '<i style="left:' + pct(0) + '%;width:' + (pct(v) - pct(0)) + '%;background:' + col + '"></i>' : '<i style="left:' + pct(v) + '%;width:' + (pct(0) - pct(v)) + '%;background:' + col + '"></i>';
    h += '<u style="left:' + pct(0) + '%"></u><u style="left:' + pct(R.CS.friend) + '%"></u><u style="left:' + pct(R.CS.ally) + '%"></u>';
    if (o.csAlly >= 0 && o.csAlly !== me && myCiv().met[o.csAlly]) h += '<s style="left:' + pct(E.csInf(o, o.csAlly)) + '%;background:' + E.civ(o.csAlly).color + '" title="' + esc(E.civ(o.csAlly).name) + ': ' + E.csInf(o, o.csAlly) + '"></s>';
    return h + '</div>';
  }
  function csAllyLine(o) {
    if (o.csAlly === me) return 'Your ally';
    if (o.csAlly >= 0) return myCiv().met[o.csAlly] ? 'Allied with the ' + esc(E.civ(o.csAlly).name) + ' (' + E.csInf(o, o.csAlly) + ')' : 'Allied with a nation you have not met';
    return 'No ally';
  }
  function csQuestLine(o) {
    var out = [];
    if (o.q) {
      var mine = o.q.k !== 'res' || (o.q.who && o.q.who[me]);
      out.push((mine ? '' : '<span style="color:var(--mute)">') + 'Quest: ' + esc(E.questText(o.q, o)) + ' <span style="color:var(--mute)">(+' + R.CS.quest + ', ' + Math.max(0, o.q.until - E.S.turn) + ' turns left' + (mine ? '' : '; you already have it') + ')</span>' + (mine ? '' : '</span>'));
    }
    if (o.help && o.help.vs !== me) {
      var hv = E.civ(o.help.vs), n = (o.help.kills || {})[me] || 0;
      out.push('<span style="color:#ff8a70">Help: defeat ' + R.CS.helpKills + ' units of the ' + esc(hv.name) + '</span> <span style="color:var(--mute)">(' + ((o.help.done || {})[me] ? 'done' : n + ' / ' + R.CS.helpKills) + ', +' + R.CS.help + ')</span>');
    }
    return out.join('<br>');
  }
  function csTable() {
    var all = E.S.civs.filter(function (o) { return o.cs; }), met = all.filter(function (o) { return myCiv().met[o.id]; });
    if (!all.length) return '';
    var h = '<div class="lbl">City-states</div>';
    if (!met.length) return h + '<p style="color:var(--mute);font-size:14px;margin:0">There ' + (all.length === 1 ? 'is one city-state' : 'are ' + all.length + ' city-states') + ' in the world. Explore to find them.</p>';
    h += '<table><thead><tr><th>City-state</th><th>Standing</th><th>Influence</th><th>Quest</th><th></th></tr></thead><tbody>';
    met.forEach(function (o) {
      if (!o.alive) { h += '<tr><td><span class="sw" style="background:' + o.color + ';opacity:.4"></span><s>' + esc(o.name) + '</s></td><td colspan="4" style="color:var(--mute)">Conquered</td></tr>'; return; }
      var ty = R.CS.TYPES[o.cs.type];
      h += '<tr class="csrow"><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(o.name) + '</b><br><span class="cstag">' + ty.name + '</span><div style="font-size:12px;color:var(--mute);max-width:190px" title="Only their ally gets this">Ally: ' + esc(R.CITY_STATES[o.cs.t].bonus) + '</div></td>' +
        '<td>' + csStatusTag(o) + '<br><span style="color:var(--mute);font-size:12.5px">' + csAllyLine(o) + '</span></td>' +
        '<td style="min-width:150px"><span class="num">' + E.csInf(o, me) + '</span>' + infBar(o) + '</td>' +
        '<td style="font-size:13.5px">' + (csQuestLine(o) || '<span style="color:var(--mute)">None right now</span>') + '</td>' +
        '<td class="r"><button class="btn primary" data-cs="' + o.id + '">Visit</button></td></tr>';
    });
    h += '</tbody></table>';
    if (met.length < all.length) h += '<p style="color:var(--mute);font-size:13px;margin:4px 0 0">' + (all.length - met.length) + ' more city-state' + (all.length - met.length > 1 ? 's' : '') + ' not yet met.</p>';
    var b = E.csBonus(me), parts = [];
    if (b.food) parts.push('+' + b.food + ' food in your capital');
    if (b.foodAll) parts.push('+' + b.foodAll + ' food in other cities');
    if (b.gold) parts.push('+' + b.gold + ' gold a turn');
    if (b.cult) parts.push('+' + b.cult + ' culture a turn');
    if (b.units) parts.push('gift units from ' + b.units + ' militaristic friend' + (b.units > 1 ? 's' : ''));
    b.unique.forEach(function (id) { parts.push(E.civ(id).name + '\u2019s ally bonus (' + R.CITY_STATES[E.civ(id).cs.t].bonus.replace(/\.$/, '').toLowerCase() + ')'); });
    if (parts.length) h += '<p style="font-size:14px;margin:6px 0 0">Your city-state friends give you ' + parts.join(', ') + '.</p>';
    return h;
  }
  function csGreeting(o) {
    var st = E.csStatus(o, me), n = (o.id * 7 + E.S.turn) % 3;
    if (st === 'war') return ['Leave our walls, or be driven from them.', 'We will never bow to you.', 'Our people defend their freedom.'][n];
    if (st === 'ally') return ['Our dear ally! ' + o.name + ' stands with you.', 'Whatever you need, ' + o.name + ' is yours to call on.', 'Friend and protector, welcome.'][n];
    if (st === 'friend') return ['Welcome, friend of ' + o.name + '.', 'It is always good to see you.', 'Our gates are open to you.'][n];
    if (st === 'angry') return ['We remember what you did.', 'What do you want from us now?', 'You are not welcome here.'][n];
    return ['Welcome to ' + o.name + '. We are a small people, but a free one.', 'What brings an envoy of the ' + myCiv().name + ' to ' + o.name + '?', o.name + ' trades with all and bows to none.'][n];
  }
  function openCS(o) {
    var msg = '';
    function render() {
      var c = myCiv(), ty = R.CS.TYPES[o.cs.type], war = E.atWar(me, o.id), st = E.csStatus(o, me), city = E.csCity(o);
      var h = '<div class="talkhead"><canvas id="tPortrait" width="192" height="192"></canvas><div><div class="row" style="font-size:16px"><span>' + esc(o.leader.charAt(0).toUpperCase() + o.leader.slice(1)) + (o.leader.indexOf(' of ') >= 0 ? '' : ' of ' + esc(o.name)) + ' \u00b7 <span class="cstag">' + ty.name + ' city-state</span></span><span>' + csStatusTag(o) + '</span></div>' +
        '<p class="greet">\u201c' + esc(csGreeting(o)) + '\u201d</p></div></div>';
      if (msg) h += '<p style="font-size:15.5px;margin:10px 0 0;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
      h += '<div class="lbl">Influence</div><div class="row" style="font-size:15px;align-items:center;gap:14px"><span class="num" style="font-size:20px;min-width:44px">' + E.csInf(o, me) + '</span><div style="flex:1">' + infBar(o) + '</div></div>' +
        '<p style="font-size:13.5px;color:var(--mute);margin:6px 0 0">' + csAllyLine(o) + '. Friend at ' + R.CS.friend + ', ally at ' + R.CS.ally + ' if no one has more. Influence slips back toward zero by a point every other turn.</p>';
      var tpl = R.CITY_STATES[o.cs.t];
      h += '<div class="lbl">What they give</div><p style="font-size:14.5px;margin:0">' + esc(ty.desc) + (o.cs.lux ? ' Their luxury is <b>' + esc(R.SPECIALS[o.cs.lux].name) + '</b>.' : '') + '</p>' +
        '<p style="font-size:14.5px;margin:6px 0 0"><b style="color:var(--gold)">Ally bonus:</b> ' + esc(tpl.bonus) + ' Their ally also shares every resource they have, gets their vote in the United Nations, and has them fight at its side in its wars.</p>';
      var jw = Object.keys(o.joined || {}).filter(function (k) { return E.atWar(o.id, +k); });
      if (jw.length) h += '<p style="font-size:14px;margin:6px 0 0;color:#ff8a70">At war alongside ' + esc(E.nm(E.civ(o.joined[jw[0]]))) + ' against ' + jw.map(function (k) { return esc(E.nm(E.civ(+k))); }).join(', ') + '.</p>';
      var res = Object.keys(E.resOf(o.id)).filter(function (k) { return E.resOf(o.id)[k] === 'own'; });
      if (res.length) h += '<p style="font-size:13.5px;margin:6px 0 0;color:var(--mute)">Resources: ' + res.map(function (k) { return '<span class="restag ' + R.SPECIALS[k].kind + '">' + esc(R.SPECIALS[k].name) + '</span>'; }).join(' ') + '</p>';
      var ql = csQuestLine(o);
      h += '<div class="lbl">What they ask</div><p style="font-size:14.5px;margin:0">' + (ql || '<span style="color:var(--mute)">Nothing right now. City-states also reward you for defeating barbarians and their enemies near the city, for trade routes (+' + R.CS.route + ') and for gifts.</span>') + '</p>';
      if (!war) {
        var gifts = [50, 100, 250, 500].filter(function (g) { return g <= Math.max(50, c.gold); });
        h += '<div class="lbl">Gifts</div><div class="go" style="margin-top:0">' + gifts.map(function (g) { return '<button class="btn" data-gift="' + g + '"' + (c.gold < g ? ' disabled' : '') + '>' + g + ' gold <small style="color:var(--mute)">+' + E.giftValue(me, g) + '</small></button>'; }).join('') + '</div>' +
          '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">You have ' + c.gold + ' gold. You can also give a military unit (or a Great Person, +' + R.CS.greatGift + ' influence): move it into ' + esc(o.name) + '\u2019s land and choose <b>Give</b>.</p>';
        var bw = E.canBully(me, o.id), bp = E.bullyPower(me, o);
        h += '<div class="lbl">Demand tribute</div><div class="go" style="margin-top:0"><button class="btn" id="csBullyG"' + (bw ? ' disabled' : '') + '>' + E.bullyTribute(me) + ' gold <small style="color:var(--mute)">' + R.CS.bullyGold + '</small></button><button class="btn" id="csBullyW"' + (bw ? ' disabled' : '') + '>Workers <small style="color:var(--mute)">' + R.CS.bullyWorker + '</small></button></div>' +
          '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">' + (bw ? esc(bw) : 'They fear your army (' + bp.near + ' strength nearby against their ' + bp.theirs + '). Every other city-state you know will think less of you (' + R.CS.bullyOthers + ').') + '</p>';
        h += '<div class="go"><button class="btn" id="csWar">Declare war</button>' + (city ? '<button class="btn" id="csShow">Show on map</button>' : '') + '</div>';
      } else h += '<div class="go"><button class="btn primary" id="csPeace">Propose peace</button>' + (city ? '<button class="btn" id="csShow">Show on map</button>' : '') + '</div>';
      $('mtitle').textContent = o.name; $('mbody').innerHTML = h;
      $('tPortrait').getContext('2d').drawImage(Render.csEmblem(o.cs.type, o.color, 96), 0, 0, 192, 192);
      $('mbody').querySelectorAll('[data-gift]').forEach(function (b) { b.onclick = function () {
        var r = E.giftGold(me, o.id, +b.dataset.gift); if (r.err) msg = esc(r.err); else msg = esc(o.name) + ' gratefully accepts your gift (+' + r.inf + ' influence).';
        flushEvents(); renderTop(); render();
      }; });
      ['G', 'W'].forEach(function (k) { if ($('csBully' + k)) $('csBully' + k).onclick = function () {
        var r = E.bully(me, o.id, k === 'W' ? 'worker' : 'gold'); msg = esc(r.err || o.name + ' gives in and hands over ' + r.got + '.'); flushEvents(); renderTop(); render(); dirty = true;
      }; });
      if ($('csWar')) $('csWar').onclick = function () {
        showModal('War on ' + o.name + '?', '<p style="font-size:17px">Attacking ' + esc(o.name) + ' drops your influence there to ' + R.CS.war + ', and conquering it will anger every other city-state (' + R.CS.capture + ' influence with each).</p><div class="go"><button class="btn primary" id="dwy">Declare war</button><button class="btn" data-close>Stay at peace</button></div>');
        $('dwy').onclick = function () { closeModal(); confirmWar(o.id); };
      };
      if ($('csPeace')) $('csPeace').onclick = function () {
        if (AI.csPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); msg = esc(o.name) + ' accepts peace.'; }
        else msg = (o.joined || {})[me] != null ? esc(o.name) + ' fights at the side of ' + esc(E.nm(E.civ(o.joined[me]))) + ' and will make peace only when they do.' : esc(o.name) + ' will not make peace so soon. Try again in a few turns.';
        render();
      };
      if ($('csShow')) $('csShow').onclick = function () { closeModal(); centerOn(city.x, city.y); };
    }
    showModal(o.name, ''); render();
  }

  function mood2(a) {
    var w = a >= 40 ? ['Friendly', 'var(--food)'] : a >= 10 ? ['Cordial', 'var(--acc2)'] : a > -20 ? ['Neutral', 'var(--mute)'] : a > -50 ? ['Wary', '#f0b050'] : ['Hostile', '#ff8a70'];
    return '<span style="color:' + w[1] + ';font-weight:700">' + w[0] + '</span>';
  }
  function dealText(d) {
    var p = [];
    if (d.tech) p.push(E.TECH[d.tech].name); if (d.res) p.push(R.SPECIALS[d.res].name); if (d.gold) p.push(d.gold + ' gold'); if (d.gpt) p.push(d.gpt + ' gold a turn'); if (d.map) p.push('a world map');
    return p.length ? p.join(', ') : 'nothing';
  }
  /* ---------- talking to another leader ---------- */
  function openTalk(o) {
    if (o.cs) { openCS(o); return; }
    var msg = '', histOpen = false, preset = null, firstDraw = true;
    function techOpts(list) { return '<option value="">Nothing</option>' + list.map(function (t) { return '<option value="' + t + '">' + esc(E.TECH[t].name) + '</option>'; }).join(''); }
    function resOpts(list) { return '<option value="">No resource</option>' + list.map(function (r) { return '<option value="' + r + '">' + esc(R.SPECIALS[r].name) + ' (' + R.SPECIALS[r].kind + ')</option>'; }).join(''); }
    function gptOpts(lbl) { return '<option value="0">' + lbl + ': nothing</option>' + R.DEALS.gpt.map(function (g) { return '<option value="' + g + '">' + lbl + ' ' + g + '/turn</option>'; }).join(''); }
    function goldOpts(max) { return [0, 25, 50, 100, 200, 400].filter(function (g) { return g <= max; }).map(function (g) { return '<option value="' + g + '">' + g + ' gold</option>'; }).join(''); }
    function render() {
      var c = myCiv(), war = E.atWar(me, o.id), ally = E.allied(me, o.id);
      var mine = E.techsOnlyA(me, o.id), theirs = E.techsOnlyA(o.id, me);
      var rMine = E.resOnlyA(me, o.id), rTheirs = E.resOnlyA(o.id, me);
      var h = '<div class="talkhead"><canvas id="tPortrait" width="96" height="96"></canvas><div><div class="row" style="font-size:16px"><span>' + esc(E.leaderTitle(o)) + ' of the ' + esc(E.realmName(o.id)) + ' \u00b7 ' + esc(E.govOf(o).name) + '</span><span>' + mood2(E.att(o.id, me)) + '</span></div>' +
        '<p class="greet">\u201c' + esc(greeting(o)) + '\u201d</p>' + (o.motto ? '<div style="font-size:13px;color:var(--mute);display:flex;gap:6px;align-items:center"><canvas id="tFlag" width="44" height="28" style="width:22px;height:14px"></canvas><i>\u201c' + esc(o.motto) + '\u201d</i></div>' : '') + '</div></div>';
      var dbl = E.doubleOf(me, o.id);
      if (dbl) h += '<div class="picknote" style="font-size:14px">Our double agent ' + esc(dbl.name) + ' reports: they are researching <b>' + esc(o.research ? E.TECH[o.research].name : 'nothing') + '</b> and hold <b>' + Math.floor(o.gold) + '</b> gold. Their spies against us fail more often. (' + (dbl.until - E.S.turn) + ' more turns, unless found out.)</div>';
      var vas = o.master === me, mymaster = c.master === o.id;
      h += '<p style="color:var(--mute);margin:4px 0 0;font-size:14px">' + (war ? 'You are at war.' : vas ? 'They are your vassal: they pay you ' + E.tributeOf(o.id) + ' gold a turn and fight your wars.' : mymaster ? 'You are their vassal: you pay them ' + E.tributeOf(me) + ' gold a turn and fight their wars.' : ally ? 'You are allies: each will be asked to join the other\u2019s wars.' : 'You are at peace.') + (E.masterOf(o.id) != null && !vas ? ' They are vassals of the ' + esc(E.civ(o.master).name) + '.' : '') + ' They have ' + o.gold + ' gold and know ' + theirs.length + ' technolog' + (theirs.length === 1 ? 'y' : 'ies') + ' you lack.' + (E.nukesOf(o.id) || E.nukesOf(me) ? ' <b style="color:#ffb070">\u2622 Nuclear missiles: they have ' + E.nukesOf(o.id) + ', you have ' + E.nukesOf(me) + '.</b>' + (E.nukesOf(me) && !E.nukesOf(o.id) ? ' They are much less willing to cross you.' : '') : '') + '</p>';
      if (msg) h += '<p style="font-size:15.5px;margin:10px 0 0;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
      h += opinionHtml(o);
      if (E.embargoed(me, o.id)) h += '<p style="margin:8px 0 0;font-size:14px;color:#f0b050">A World Congress embargo is in force: no technologies or resources can change hands with them.</p>';
      if (!war) {
        h += '<div class="lbl">Exchange</div><div class="talk"><label>You give <select id="tGiveT">' + techOpts(mine) + '</select> <select id="tGiveR">' + resOpts(rMine) + '</select> <select id="tGiveG">' + goldOpts(c.gold) + '</select></label>' +
          '<label>You ask for <select id="tGetT">' + techOpts(theirs) + '</select> <select id="tGetR">' + resOpts(rTheirs) + '</select> <select id="tGetG">' + goldOpts(o.gold) + '</select></label>' +
          '<label>Gold every turn <select id="tGiveP">' + gptOpts('you pay') + '</select> <select id="tGetP">' + gptOpts('they pay') + '</select></label>' +
          '<label>World maps <span style="white-space:nowrap"><input type="checkbox" id="tGiveM"> give yours <small style="color:var(--mute)">(' + E.mapGain(me, o.id) + ' tiles new to them)</small></span> <span style="white-space:nowrap"><input type="checkbox" id="tGetM"> get theirs <small style="color:var(--mute)">(' + E.mapGain(o.id, me) + ' tiles new to you)</small></span></label>' +
          '<div style="font-size:12.5px;color:var(--mute)">Resources are shared for ' + R.RES_TRADE_TURNS + ' turns; the giver keeps theirs. Gold every turn runs for ' + R.DEALS.turns + ' turns.</div>' +
          '<div class="go" style="margin-top:6px"><button class="btn primary" id="tProp">Propose exchange</button><button class="btn" id="tGift" title="Give what is in the first line and ask nothing back">Give as a gift</button><button class="btn" id="tBal" title="Fill in a deal this leader would accept, changing as little as possible">What would they accept?</button></div></div>';
        h += '<div class="lbl">Relations</div><div class="go" style="margin-top:0">' +
          (vas ? '<button class="btn" id="tRelease" title="Set them free; they will remember it kindly">Release from vassalage</button>' : mymaster ? '<button class="btn" id="tIndep" title="Stop paying tribute. They may go to war to keep you.">Declare independence</button>' :
          (ally ? '<button class="btn" id="tUnally">End alliance</button>' : '<button class="btn" id="tAlly">Propose alliance</button>') +
          '<button class="btn" id="tTrib">Demand tribute</button><button class="btn" id="tWar">Declare war</button>') + '</div>';
        if (E.opt('borders') && !o.cs) {
          var obOpen = E.hasOB(me, o.id), obFree = !obOpen && E.bordersOpen(me, o.id);
          h += '<div class="lbl">Borders</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (obOpen ? 'Open borders: ' + E.obLeft(me, o.id) + ' turns left. Your units may cross each other\u2019s land.' : obFree ? 'Your units may cross each other\u2019s land (' + (ally ? 'allies' : 'vassal ties') + ').' : 'Closed: neither side\u2019s units may enter the other\u2019s land (except diplomats, explorers, caravans, missionaries and Great People).') + '</span>' +
            (obOpen ? '<button class="btn" id="tOBx" style="min-height:32px" title="Close the borders now. Their units leave your land, and they will not be pleased.">Close borders</button>' : obFree ? '' : '<button class="btn" id="tOB" style="min-height:32px">Propose open borders (' + R.OB.turns + ' turns)</button>') + '</div>';
        }
        if (!o.cs) {
          var pact = E.pactsOf(me).filter(function (p) { return p.a === o.id || p.b === o.id; })[0], ally0 = E.allied(me, o.id);
          h += '<div class="lbl">Defensive pact</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (pact ? 'Pact in force: ' + (pact.until - E.S.turn) + ' turns left. If either of you is attacked, the other comes to their defence.' : ally0 ? 'Your alliance already covers defence.' : 'A pact for ' + R.PACT.turns + ' turns: each side defends the other if attacked, and nothing more.') + '</span>' +
            (pact ? '<button class="btn" id="tPactX" style="min-height:32px" title="Ending it early will anger them">End the pact</button>' : ally0 ? '' : '<button class="btn" id="tPact" style="min-height:32px">Propose a defensive pact</button>') + '</div>';
          var nap = E.napWith(me, o.id);
          h += loanTalkHtml(o);
          if (!E.atWar(me, o.id)) h += '<div class="lbl">Non-aggression pact</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (nap ? 'In force for ' + (myCiv().nap[o.id] - E.S.turn) + ' more turns. Declaring war would break it, and every nation would think less of you.' : 'A promise for ' + R.NAP.turns + ' turns that neither of you will attack the other. Breaking it costs you the trust of the world.') + '</span>' + (nap || ally0 ? '' : '<button class="btn" id="tNap" style="min-height:32px">Propose a non-aggression pact</button>') + '</div>';
          var dzA = E.dmzOf(me, o.id), dzB = E.dmzOf(o.id, me);
          if (dzA) h += '<p style="font-size:14px;margin:6px 0 0">\u{1F6E1} Demilitarized border: the ' + esc(o.name) + ' must keep their armies ' + R.DMZ.range + '+ tiles from your cities for ' + (dzA.until - E.S.turn) + ' more turns' + (E.dmzIntruders(dzA).length >= R.DMZ.units ? ' \u2014 <b style="color:#ff9f80">their troops are inside the zone now</b>' : '') + '.</p>';
          if (dzB) h += '<p style="font-size:14px;margin:6px 0 0">\u{1F6E1} Demilitarized border: you must keep your armies ' + R.DMZ.range + '+ tiles from their cities for ' + (dzB.until - E.S.turn) + ' more turns' + (E.dmzIntruders(dzB).length >= R.DMZ.units ? ' \u2014 <b style="color:#ff9f80">your troops are inside the zone now</b>' : '') + '.</p>';
          var cov = E.coalitionVs();
          if (cov === o.id) h += '<p style="font-size:14px;color:#ffb070;margin:6px 0 0">A coalition of nations has formed against the ' + esc(o.name) + (E.inCoalition(me) ? ', and you are part of it.' : '.') + '</p>';
          else if (cov != null && E.inCoalition(o.id)) h += '<p style="font-size:14px;color:var(--mute);margin:6px 0 0">The ' + esc(o.name) + ' belong to the coalition against the ' + esc(cov === me ? 'you' : E.civ(cov).name) + '.</p>';
        }
        var rc = Math.max(E.researchCost(me), E.researchCost(o.id)), myDeals = E.dealsOf(me).filter(function (d) { return d.a === o.id || d.b === o.id; });
        h += '<div class="lbl">Agreements</div><div class="go" style="margin-top:0"><button class="btn" id="tRes"' + (c.gold < rc || myDeals.some(function (d) { return d.k === 'research'; }) ? ' disabled' : '') + ' title="Each side pays ' + rc + ' gold; in ' + R.DEALS.research.turns + ' turns each learns a technology">Research agreement (' + rc + ' gold each)</button></div>' +
          (myDeals.length ? '<div style="font-size:14px;margin-top:6px">' + myDeals.map(function (d) {
            var txt = d.k === 'research' ? 'Research agreement: both learn a technology in ' + (d.until - E.S.turn) + ' turns' : (d.a === me ? 'You pay them ' : 'They pay you ') + d.amt + ' gold a turn for ' + (d.until - E.S.turn) + ' more turns';
            return '<div class="row"><span>' + txt + '</span><button class="btn" data-cancel="' + d.id + '" style="min-height:30px" title="Ending a deal early angers them">Cancel</button></div>';
          }).join('') + '</div>' : '');
      } else {
        var sb = E.surrenderBlock(me, o.id);
        var myTerms = E.peaceTerms(me, o.id), wp = E.warPoints(me, o.id), tl = E.tallyOf(me, o.id);
        h += '<p style="font-size:14px;margin:6px 0 0"><b>War score: ' + (wp > 0 ? '+' : '') + wp + '</b> <span style="color:var(--mute)">(battles won ' + (tl.w[me] || 0) + '\u2013' + (tl.w[o.id] || 0) + ', cities taken ' + (tl.c[me] || 0) + '\u2013' + (tl.c[o.id] || 0) + '). With ' + RULES.TERMS.min + ' or more you can set terms.</span></p>';
        h += '<p style="font-size:13.5px;color:var(--mute);margin:6px 0 0">War weariness: yours ' + Math.round(E.weary(me, o.id)) + ', theirs ' + Math.round(E.weary(o.id, me)) + '. ' + (myTerms ? 'You are winning: you can demand ' + esc(E.termText(myTerms).replace(/^giving up /, '')) + '.' : E.peaceTerms(o.id, me) ? 'They are winning and will want terms.' : 'Neither side is clearly winning.') + '</p>';
        h += '<div class="go">' + (myTerms ? '<button class="btn primary" id="tTerms">Set your terms of peace</button>' : '') + '<button class="btn' + (myTerms ? '' : ' primary') + '" id="tPeace">Propose peace</button><button class="btn" id="tSurr"' + (sb ? ' disabled title="' + esc(sb) + '"' : ' title="They become your vassal: tribute every turn, and they fight your wars"') + '>Demand surrender</button></div>' +
          (sb ? '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">Surrender: ' + esc(sb) + '</p>' : '');
      }
      h += '<details style="margin-top:12px"' + (histOpen ? ' open' : '') + ' id="tHistD"><summary style="cursor:pointer;font-weight:700">History between you</summary>' + historyHtml(o) + '</details>';
      $('mtitle').textContent = 'Talks with the ' + o.name; $('mbody').innerHTML = explainHtml('Talks') + h;
      if ($('tHistD')) $('tHistD').ontoggle = function () { histOpen = this.open; };
      var fcv = $('tFlag'); if (fcv) { var fx0 = fcv.getContext('2d'); fx0.scale(2, 2); Render.drawFlag(fx0, 0, 0, 22, 14, o.fl, o.color); }
      var pc = $('tPortrait'); if (pc) { pc.width = 288; pc.height = 288; Render.liveLeader(pc, o.name, o.color, E.eraOf(o), E.atWar(me, o.id) ? 'war' : leaderMood(o), { talk: firstDraw ? 2000 : msg ? 1300 : 0 }); firstDraw = false; }
      function val(id) { var e = $(id); return e ? e.value : ''; }
      function chk(id) { var e = $(id); return e && e.checked ? 1 : 0; }
      if ($('tProp')) $('tProp').onclick = function () {
        var give = { tech: val('tGiveT'), res: val('tGiveR'), gold: +val('tGiveG') || 0, gpt: +val('tGiveP') || 0, map: chk('tGiveM') }, get = { tech: val('tGetT'), res: val('tGetR'), gold: +val('tGetG') || 0, gpt: +val('tGetP') || 0, map: chk('tGetM') };
        if (!give.tech && !give.gold && !give.res && !give.gpt && !give.map && !get.tech && !get.gold && !get.res && !get.gpt && !get.map) { msg = 'Choose something to give or ask for.'; render(); return; }
        if (E.embargoed(me, o.id) && (give.tech || give.res || get.tech || get.res)) { msg = 'The embargo forbids trading technologies or resources with them. Gold is still allowed.'; render(); return; }
        if (AI.considerTrade(o, me, give, get)) {
          if (give.tech) E.giveTech(me, o.id, give.tech); if (get.tech) E.giveTech(o.id, me, get.tech);
          if (give.res) E.giveRes(me, o.id, give.res); if (get.res) E.giveRes(o.id, me, get.res);
          E.giveGold(me, o.id, give.gold); E.giveGold(o.id, me, get.gold);
          var mapN = 0; if (give.map) E.shareMap(me, o.id); if (get.map) { mapN = E.shareMap(o.id, me); dirty = miniDirty = true; }
          if (give.gpt) E.addDeal({ a: me, b: o.id, k: 'gpt', amt: give.gpt, until: E.S.turn + R.DEALS.turns });
          if (get.gpt) E.addDeal({ a: o.id, b: me, k: 'gpt', amt: get.gpt, until: E.S.turn + R.DEALS.turns });
          E.histAdd(me, o.id, 'Trade: you gave ' + dealText(give) + ' for ' + dealText(get) + '.', 'deal');
          E.adjAtt(o.id, me, 5); msg = esc(o.leader) + ' agrees.' + (get.tech ? ' Your scholars learn ' + esc(E.TECH[get.tech].name) + '.' : '') + (get.map ? ' Their map shows you ' + mapN + ' new tiles.' : '');
          renderTop();
        } else {
          var co = AI.counterOffer(o, me, give, get);
          if (co) {
            preset = co;
            msg = esc(o.leader) + ' declines, but makes a counter-offer: you give <b>' + esc(dealText(co.give) || 'nothing') + '</b> for <b>' + esc(dealText(co.ask) || 'nothing') + '</b>.' +
              ' <button class="btn primary" id="tCoAcc" style="min-height:30px">Accept the counter-offer</button>';
          } else msg = esc(o.leader) + ' declines, and has no counter-offer. Ask for something smaller, or improve relations first.';
        }
        render();
        if ($('tCoAcc')) $('tCoAcc').onclick = function () { $('tProp').click(); };
      };
      if (preset) { if ($('tGiveM')) $('tGiveM').checked = !!preset.give.map; if ($('tGetM')) $('tGetM').checked = !!preset.ask.map; }
      if (preset) { [['tGiveT', preset.give.tech], ['tGiveR', preset.give.res], ['tGiveG', preset.give.gold], ['tGiveP', preset.give.gpt], ['tGetT', preset.ask.tech], ['tGetR', preset.ask.res], ['tGetG', preset.ask.gold], ['tGetP', preset.ask.gpt]].forEach(function (q) { var el = $(q[0]); if (el && q[1] != null && q[1] !== '' && q[1] !== 0) el.value = String(q[1]); }); preset = null; }
      if ($('tBal')) $('tBal').onclick = function () {
        var give = { tech: val('tGiveT'), res: val('tGiveR'), gold: +val('tGiveG') || 0, gpt: +val('tGiveP') || 0, map: chk('tGiveM') }, get = { tech: val('tGetT'), res: val('tGetR'), gold: +val('tGetG') || 0, gpt: +val('tGetP') || 0, map: chk('tGetM') };
        if (!give.tech && !give.res && !give.gold && !give.gpt && !give.map && !get.tech && !get.res && !get.gold && !get.gpt && !get.map) { msg = 'Choose something to offer or to ask for first, then press this to see what ' + esc(o.leader) + ' would want for it.'; render(); return; }
        var b = AI.balanceDeal(o, me, give, get);
        if (!b) { msg = esc(o.leader) + ' would not take any deal for that: ask for something smaller, or improve relations first.'; render(); return; }
        if (!b.ask.tech && !b.ask.gold && !b.ask.res && !b.ask.gpt && !b.ask.map && !(get.tech || get.gold || get.res || get.gpt || get.map)) { msg = esc(o.leader) + ' would gladly accept that as a gift, but has nothing to give back for it.'; preset = b; render(); return; }
        preset = b; msg = esc(o.leader) + ' would accept this. Press Propose exchange to make the deal.'; render();
      };
      if ($('tGift')) $('tGift').onclick = function () {
        var t = val('tGiveT'), g = +val('tGiveG') || 0, rg = val('tGiveR');
        if (!t && !g && !rg) { msg = 'Pick a technology, resource or gold to give in the first line.'; render(); return; }
        if ((t || rg) && E.embargoed(me, o.id)) { msg = 'The embargo forbids giving them technologies or resources.'; render(); return; }
        if (t) { E.giveTech(me, o.id, t); E.adjAtt(o.id, me, 15); }
        if (rg) { E.giveRes(me, o.id, rg); E.adjAtt(o.id, me, 10); }
        if (g) { E.giveGold(me, o.id, g); E.adjAtt(o.id, me, Math.min(25, Math.round(g / 5))); }
        E.histAdd(me, o.id, 'You gave them ' + dealText({ tech: t, res: rg, gold: g }) + ' as a gift.', 'deal');
        msg = esc(o.leader) + ' gratefully accepts your gift.'; renderTop(); render();
      };
      if ($('tPact')) $('tPact').onclick = function () {
        if (AI.considerPact(o, me)) { E.signPact(me, o.id); flushEvents(); msg = esc(o.leader) + ' agrees: for ' + R.PACT.turns + ' turns, an attack on one of you is an attack on both.'; }
        else msg = esc(o.leader) + ' sees no need for a pact' + (E.att(o.id, me) < 12 ? ' with you, yet.' : ': they fear no one enough to promise you their army.');
        render();
      };
      $('mbody').querySelectorAll('[data-lend]').forEach(function (b) { b.onclick = function () {
        var wid = +b.dataset.lend, w = (E.S.works || []).filter(function (x) { return x.id === wid; })[0];
        var ok = w && (o.human || E.att(o.id, me) >= -5) && o.gold >= E.loanFee(w) + 40;
        if (!ok) { msg = esc(o.leader) + ' declines: \u201cWe cannot spare the gold for it now.\u201d'; render(); return; }
        var r = E.lendWork(me, wid, o.id); flushEvents(); msg = r.err ? esc(r.err) : esc(o.leader) + ' gladly takes it, and pays ' + r.fee + ' gold.'; renderTop(); render();
      }; });
      if ($('tNap')) $('tNap').onclick = function () {
        if (AI.considerNap(o, me)) { E.signNap(me, o.id); flushEvents(); msg = esc(o.leader) + ' agrees: for ' + R.NAP.turns + ' turns, neither of you will attack the other.'; }
        else msg = esc(o.leader) + ' will make no such promise' + (E.att(o.id, me) < -5 ? ' to you.' : ', not now.');
        render();
      };
      if ($('tPactX')) $('tPactX').onclick = function () { E.endPact(me, o.id, false); E.adjAtt(o.id, me, -10); msg = 'The pact is over. ' + esc(o.leader) + ' is not pleased.'; render(); };
      if ($('tOB')) $('tOB').onclick = function () {
        if (!AI.considerOpenBorders(o, me)) { msg = esc(o.leader) + ' will not open the borders: \u201cWe do not trust your soldiers on our land.\u201d Better relations, or a gift, may change that.'; render(); return; }
        E.signOB(me, o.id); flushEvents(); E.adjAtt(o.id, me, 2); msg = 'Open borders are agreed for ' + R.OB.turns + ' turns.'; render();
      };
      if ($('tOBx')) $('tOBx').onclick = function () { E.endOB(me, o.id); E.adjAtt(o.id, me, -8); msg = 'You have closed your borders to the ' + esc(o.name) + '.'; render(); };
      if ($('tRes')) $('tRes').onclick = function () {
        if (!AI.considerResearchDeal(o, me)) { msg = esc(o.leader) + ' is not interested in a research agreement now.'; render(); return; }
        var r = E.startResearchDeal(me, o.id); msg = r.err ? esc(r.err) : 'A research agreement is signed: each side paid ' + r.cost + ' gold, and in ' + R.DEALS.research.turns + ' turns your scholars will share a discovery.'; renderTop(); render();
      };
      $('mbody').querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { E.cancelDeal(+b.dataset.cancel, me); flushEvents(); msg = 'The deal is cancelled. ' + esc(o.leader) + ' is not pleased.'; render(); }; });
      if ($('tAlly')) $('tAlly').onclick = function () {
        if (AI.considerAlliance(o, me)) { E.makeAlliance(me, o.id); flushEvents(); msg = 'An alliance is sealed.'; }
        else msg = esc(o.leader) + ' is not ready for an alliance. Shared enemies and gifts help.';
        render();
      };
      if ($('tUnally')) $('tUnally').onclick = function () { E.breakAlliance(me, o.id); flushEvents(); msg = 'The alliance is over.'; render(); };
      if ($('tTrib')) $('tTrib').onclick = function () {
        var amt = Math.max(20, Math.round(o.gold * 0.4));
        if (o.gold >= 20 && AI.considerTribute(o, me, amt)) { E.giveGold(o.id, me, amt); msg = esc(o.leader) + ' pays ' + amt + ' gold to avoid war.'; renderTop(); }
        else msg = esc(o.leader) + ' refuses' + (E.atWar(me, o.id) ? ' and declares war!' : '.');
        flushEvents(); render();
      };
      if ($('tWar')) $('tWar').onclick = function () { confirmWar(o.id, function () { openTalk(o); }); };
      if ($('tSurr')) $('tSurr').onclick = function () {
        if (AI.considerSurrender(o, me)) { E.makeVassal(o.id, me); flushEvents(); msg = esc(o.leader) + ' lays down arms. The ' + esc(o.name) + ' are now your vassals.'; renderTop(); }
        else msg = esc(o.leader) + ' refuses to surrender. Press them harder.';
        render();
      };
      if ($('tRelease')) $('tRelease').onclick = function () { E.freeVassal(o.id, 'released'); flushEvents(); msg = 'The ' + esc(o.name) + ' are free.'; render(); };
      if ($('tIndep')) $('tIndep').onclick = function () { E.freeVassal(me, 'revolt'); flushEvents(); msg = E.atWar(me, o.id) ? 'You are free, but the ' + esc(o.name) + ' march to bring you back!' : 'You are free of the ' + esc(o.name) + '.'; render(); renderTop(); };
      if ($('tTerms')) $('tTerms').onclick = function () { termPicker(o, function (t) {
        if (!t) return;
        if (AI.considerTerms(o, me, t)) { E.acceptTerms(me, o.id, t); flushEvents(); msg = esc(o.leader) + ' accepts your terms: ' + esc(E.termText(t)) + '. The war is over.'; }
        else { msg = esc(o.leader) + ' refuses: \u201cWe are not beaten yet.\u201d'; E.adjAtt(o.id, me, -2); }
        renderTop(); render();
      }); };
      if ($('tPeace')) $('tPeace').onclick = function () {
        var their = E.peaceTerms(o.id, me);
        if (their) { msg = esc(o.leader) + ' will make peace only on terms: you give ' + esc(E.termText(their).replace(/^giving up /, '')) + '. <button class="btn" id="tTakeTerms">Accept their terms</button>'; render(); $('tTakeTerms').onclick = function () { E.acceptTerms(o.id, me, their); flushEvents(); msg = 'Peace is made, on their terms.'; renderTop(); render(); }; return; }
        if (AI.considerPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); msg = 'Peace is agreed.'; }
        else msg = esc(o.leader) + ' refuses. The ' + esc(o.name) + ' will fight on.';
        render();
      };
    }
    showModal('Talks', ''); render();
  }
  /* how a leader looks at you: angry at war or when hostile, sad as your vassal, glad when friendly */
  function leaderMood(o) {
    var a = E.att(o.id, me);
    if (E.atWar(me, o.id) || a <= -30) return 'angry';
    if (o.master === me) return 'sad';
    if (a >= 30 || E.allied(me, o.id)) return 'happy';
    return 'neutral';
  }
  /* lines in keeping with a leader's strongest trait, for when nothing more pressing is on their mind */
  var TRAIT_LINES = {
    war: ['Our generals ask why your envoy is not a soldier.', 'Speak plainly. We respect strength, not flattery.', 'You come unarmed. Bold, or foolish?'],
    expand: ['Our settlers are already looking past your borders. Talk quickly.', 'There is so much land, and so few who know how to use it.', 'Every year our map grows. How is yours?'],
    wonder: ['Have you seen what our masons are raising? The world will remember it.', 'We build for eternity. What do the {you} build?', 'Our architects could teach yours a thing or two.'],
    science: ['Our scholars have been expecting you. They have questions.', 'Knowledge shared is knowledge doubled. What have you learned?', 'We measure the stars. What do the {you} measure?'],
    faith: ['The gods smiled on this meeting. Let us not disappoint them.', 'Peace be with you, envoy of the {you}.', 'Our priests have prayed for your arrival.'],
    trade: ['Every meeting is a market. What are you selling?', 'Gold opens every door in {land}.', 'Our merchants are eager to know your prices.'],
    navy: ['Our captains have seen your coasts. Fine harbours.', 'The sea joins us more than any road.', 'Our fleets carry news faster than your horses.'],
    loyal: ['A promise made in {land} is a promise kept.', 'We value old friends above new riches.', 'Speak honestly with us and you will find us honest in return.']
  };
  function greeting(o) {
    var a = E.att(o.id, me), war = E.atWar(me, o.id), ally = E.allied(me, o.id), you = myCiv().name;
    var n = (o.id * 7 + E.S.turn) % 3;
    if (o.master === me) return ['The ' + o.name + ' are at your service, as we swore.', 'Your tribute has been sent. What more do you ask?', 'We serve. For now.'][n];
    if (myCiv().master === o.id) return ['Our loyal vassals! Your tribute is welcome.', 'Remember who protects the ' + you + '.', 'You serve us well. See that it continues.'][n];
    var gl = (o.grLog || []).filter(function (g) { return g.by === me; }).slice(-1)[0];
    if (!war && gl && E.grievances(o.id, me) >= 20 && n === 0) return 'We have not forgotten that you ' + gl.x + '.';
    if (!war && a > -30 && a < 30 && !ally && n !== 2) {
      var P = E.persOf(o), top = R.FLAVORS.slice().sort(function (x, y) { return P[y] - P[x]; })[0];
      if (TRAIT_LINES[top] && P[top] >= 7) return TRAIT_LINES[top][n].replace('{you}', you).replace('{land}', o.land);
    }
    if (war) return ['The ' + o.name + ' will not forget what the ' + you + ' have done.', 'Have you come to beg for peace?', 'Speak quickly. Our armies are on the march.'][n];
    if (ally) return ['Welcome, ally. Together ' + o.land + ' and your people stand firm.', 'Our friendship is the envy of the world.', 'What does our ally need?'][n];
    if (a >= 30) return ['Greetings, friend of ' + o.land + '. What brings you to us?', 'The ' + o.name + ' are always glad to see the ' + you + '.', 'Welcome. Let us talk as friends.'][n];
    if (a <= -30) return ['What do the ' + you + ' want now?', 'We are watching you closely.', 'Our patience with the ' + you + ' wears thin.'][n];
    return ['Greetings from ' + o.land + '.', 'We receive the envoys of the ' + you + '.', 'Speak. The court of the ' + o.name + ' is listening.'][n];
  }
  /* proposals that rivals bring to you */
  function proposal(o, p) {
    var h, act0, mood0 = null;
    if (p.kind === 'congress') return congressModal();
    if (p.kind === 'emergency') return emergencyModal(p.em);
    if (p.kind === 'heir') { return heirModal(p); }
    if (p.kind === 'surrender') {
      if (!E.atWar(me, o.id) || E.surrenderBlock(o.id, me)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' demands your surrender: \u201cLay down your arms and serve us, and your cities will be spared.\u201d</p>' +
          '<p style="font-size:14.5px;color:var(--mute)">As their vassal the war ends, you pay them ' + (R.VASSAL.base + R.VASSAL.perCity * E.citiesOf(me).length) + ' gold a turn (at most a quarter of your treasury), and you join their wars. You can declare independence later, from the Nations screen.</p>' +
          '<div class="go"><button class="btn" id="pYes">Surrender</button><button class="btn primary" id="pNo">Fight on</button></div>';
      act0 = function (yes) { if (yes) E.makeVassal(me, o.id); else E.adjAtt(o.id, me, -5); };
    } else if (p.kind === 'peaceterms' || p.kind === 'peaceoffer') {
      // peace with terms: they are winning and set terms (peaceterms), or losing and offer them (peaceoffer)
      if (!E.atWar(me, o.id)) return runModalQueue();
      var t = p.terms, theyWin = p.kind === 'peaceterms', cc = t.cede ? E.cityById(t.cede) : null;
      if (t.cede && (!cc || cc.civ !== (theyWin ? me : o.id))) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">' + (theyWin ? '\u201cYou have lost this war. Accept our terms, and we will leave you in peace.\u201d' : '\u201cWe have bled enough. Let there be peace, and we will pay for it.\u201d') + '</p>' +
        '<p style="font-size:16px">' + (theyWin ? 'You would give them ' : 'They would give you ') + esc(E.termText(t).replace(/^giving up /, '')) + '.</p>' +
        '<p style="font-size:13.5px;color:var(--mute)">Your war weariness: ' + Math.round(E.weary(me, o.id)) + '; theirs: ' + Math.round(E.weary(o.id, me)) + '.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">' + (theyWin ? 'Accept their terms' : 'Accept') + '</button><button class="btn" id="pNo">' + (theyWin ? 'Fight on' : 'Refuse') + '</button></div>';
      act0 = function (yes) { if (yes) { if (theyWin) E.acceptTerms(o.id, me, t); else E.acceptTerms(me, o.id, t); } else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'settlecomplaint') {
      var sc0 = E.cityById(p.city); if (!sc0 || sc0.civ !== me || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cYou have built ' + esc(sc0.name) + ' in the shadow of our cities. This land was ours to settle.\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">If you promise to keep your distance, founding another city within 6 tiles of theirs in the next 40 turns will anger them far more.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">We will keep our distance</button><button class="btn" id="pNo">We settle where we please</button></div>';
      act0 = function (yes) { if (yes) { o.promise = o.promise || {}; o.promise.settle = { until: E.S.turn + 40 }; E.adjAtt(o.id, me, 6); E.histAdd(me, o.id, 'You promised the ' + o.name + ' to keep your new cities away from theirs.', 'deal'); } else { E.adjAtt(o.id, me, -10); E.grieve(o.id, me, 6, 'settled close to us and would not back down'); } };
      mood0 = 'angry';
    } else if (p.kind === 'troopscomplaint') {
      if (E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201c' + p.n + ' of your regiments stand at our border. Is this how a neighbour behaves?\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">If you promise to pull back, keep fewer than 3 military units within 3 tiles of their cities in 5 turns\u2019 time.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">We will pull back</button><button class="btn" id="pNo">Our troops go where we send them</button></div>';
      act0 = function (yes) { if (yes) { o.promise = o.promise || {}; o.promise.troops = { until: E.S.turn + 5 }; E.adjAtt(o.id, me, 5); } else { E.adjAtt(o.id, me, -12); E.grieve(o.id, me, 8, 'massed troops on our border'); } };
      mood0 = 'angry';
    } else if (p.kind === 'gift') {
      if (E.atWar(me, o.id) || o.gold < p.amount) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cFriends should not only meet in hard times. Accept this, with our good wishes.\u201d</p><p style="font-size:16px">' + p.amount + ' gold.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Accept with thanks</button><button class="btn" id="pNo">Politely decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(o.id, me, p.amount); E.adjAtt(o.id, me, 4); } };
      mood0 = 'happy';
    } else if (p.kind === 'joinwar') {
      var vs = E.civ(p.vs); if (!vs || !vs.alive || !E.atWar(o.id, p.vs) || E.atWar(me, p.vs) || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(vs.name) + ' threaten us both. Stand with us, and we will pay for your trouble.\u201d</p><p style="font-size:16px">They offer ' + Math.min(p.amount, o.gold) + ' gold if you declare war on the ' + esc(vs.name) + '.</p>' +
        '<div class="go"><button class="btn" id="pYes">Declare war on the ' + esc(vs.name) + '</button><button class="btn primary" id="pNo">Stay out of it</button></div>';
      act0 = function (yes) { if (yes) setTimeout(function () { confirmWar(p.vs, function () { E.giveGold(o.id, me, Math.min(p.amount, o.gold)); E.adjAtt(o.id, me, 15); renderTop(); }); }, 80); else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'helpplea') {
      var vs2 = E.civ(p.vs); if (!vs2 || !E.atWar(o.id, p.vs) || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(vs2.name) + ' are overrunning us. We beg you: help us pay for our defence.\u201d</p><p style="font-size:16px">They ask for ' + p.amount + ' gold. You have ' + myCiv().gold + '.</p>' +
        '<div class="go"><button class="btn primary" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Send ' + p.amount + ' gold</button><button class="btn" id="pNo">We cannot</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 14); E.histAdd(me, o.id, 'You sent the ' + o.name + ' ' + p.amount + ' gold in their war with the ' + vs2.name + '.', 'deal'); } else E.adjAtt(o.id, me, -2); };
      mood0 = 'sad';
    } else if (p.kind === 'warning') {
      if (E.atWar(me, o.id) || !o.wp) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cWe know what you have done to us. Our patience is at an end, and our soldiers are ready. Perhaps a gift could still change our minds.\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">' + p.amount + ' gold might buy peace for now; it might not. You have ' + myCiv().gold + ' gold.</p>' +
        '<div class="go"><button class="btn" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Send ' + p.amount + ' gold</button><button class="btn primary" id="pNo">We are not afraid</button></div>';
      act0 = function (yes) {
        if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 12); var off = Math.random() < 0.6 && AI.cancelPlan(o); setTimeout(function () { toast(off ? o.leader + ' accepts your gift, and their army stands down.' : o.leader + ' takes your gold, but their army stays where it is.', off ? 'good' : 'alert'); }, 100); }
        else E.adjAtt(o.id, me, -4);
      };
      mood0 = 'war';
    } else if (p.kind === 'pact') {
      if (E.atWar(me, o.id) || E.hasPact(me, o.id) || E.allied(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThere are those who would swallow us both. Let us promise each other this much: if one is attacked, the other will come.\u201d</p><p style="font-size:14.5px;color:var(--mute)">A defensive pact for ' + R.PACT.turns + ' turns. Nothing more is asked.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Sign the pact</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.signPact(me, o.id); else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'nap') {
      if (E.napBlock(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cWe have no quarrel with you. Let us promise not to raise our swords against each other.\u201d</p><p style="font-size:14.5px;color:var(--mute)">A non-aggression pact for ' + R.NAP.turns + ' turns. Declaring war on them while it holds would break it, and every nation would think less of you.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Sign the pact</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.signNap(me, o.id); else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'pactcall') {
      var ag = E.civ(p.vs); if (!ag || !ag.alive || E.atWar(me, p.vs) || !E.hasPact(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(ag.name) + ' have attacked us. You gave your word. Will you keep it?\u201d</p><p style="font-size:14.5px;color:var(--mute)">Honouring the pact means war with the ' + esc(ag.name) + '. Refusing breaks the pact, and the ' + esc(o.name) + ' will not forget.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Honour the pact</button><button class="btn" id="pNo">Break the pact</button></div>';
      act0 = function (yes) { if (yes) { E.declareWar(me, p.vs, o.id); E.adjAtt(o.id, me, 15); myCiv().honoured = (myCiv().honoured || 0) + 1; } else E.endPact(me, o.id, true); };
      mood0 = 'war';
    } else if (p.kind === 'coalition') {
      var Lc = E.civ(p.vs); if (!Lc || !Lc.alive || E.coalitionVs() !== p.vs || E.inCoalition(me)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(Lc.name) + ' grow too strong. If no one stands in their way, they will rule us all. Stand with us.\u201d</p><p style="font-size:14.5px;color:var(--mute)">Members of the coalition defend each other against the ' + esc(Lc.name) + ' and refuse them trade. Joining does not declare war.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Join the coalition</button><button class="btn" id="pNo">Stay apart</button></div>';
      act0 = function (yes) { if (yes) E.joinCoalition(me); };
    } else if (p.kind === 'tribute') {
      if (E.atWar(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' demands ' + p.amount + ' gold in tribute, \u201cor we will take it ourselves.\u201d You have ' + myCiv().gold + ' gold.</p>' +
          '<div class="go"><button class="btn primary" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Pay ' + p.amount + ' gold</button><button class="btn" id="pNo">Refuse</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 10); } else AI.tributeRefused(o, me); };
    } else if (p.kind === 'trade') {
      if (E.atWar(me, o.id) || !E.civ(o.id).techs[p.give] || E.civ(me).techs[p.give] || !myCiv().techs[p.get]) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' offers to teach you <b>' + esc(E.TECH[p.give].name) + '</b> in exchange for <b>' + esc(E.TECH[p.get].name) + '</b>.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Accept</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveTech(o.id, me, p.give); E.giveTech(me, o.id, p.get); E.adjAtt(o.id, me, 8); } else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'restrade') {
      if (E.atWar(me, o.id) || E.resOnlyA(o.id, me).indexOf(p.give) < 0 || E.resOnlyA(me, o.id).indexOf(p.get) < 0) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' offers to share <b>' + esc(R.SPECIALS[p.give].name) + '</b> with you for ' + R.RES_TRADE_TURNS + ' turns in exchange for your <b>' + esc(R.SPECIALS[p.get].name) + '</b>.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Accept</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveRes(o.id, me, p.give); E.giveRes(me, o.id, p.get); E.adjAtt(o.id, me, 6); } else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'borders') {
      if (E.atWar(me, o.id) || E.bordersOpen(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' proposes to open the borders between your peoples for ' + R.OB.turns + ' turns, so that the units of each may cross the other\u2019s land.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Open the borders</button><button class="btn" id="pNo">Keep them closed</button></div>';
      act0 = function (yes) { if (yes) { E.signOB(me, o.id); E.adjAtt(o.id, me, 4); } else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'alliance') {
      var foe = E.civ(p.vs);
      if (E.atWar(me, o.id) || E.allied(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' proposes an alliance against the ' + esc(foe ? foe.name : 'common enemy') + '. Allies come to each other\u2019s defence.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Form alliance</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.makeAlliance(me, o.id); else E.adjAtt(o.id, me, -5); };
    } else if (p.kind === 'unvote') {
      if (!E.S.unVote) return runModalQueue();
      var ca = E.civ(p.cands[0]), cb = E.civ(p.cands[1]);
      h = '<p style="font-size:17px;margin-top:0">The United Nations meets to elect a World Leader. The candidates are the <b>' + esc(ca.name) + '</b> (who built the UN) and the <b>' + esc(cb.name) + '</b> (the most populous rival). Every nation votes with the weight of its population, and each city-state votes as its ally does; whoever wins two thirds of the world\u2019s people wins the game.</p>' +
        '<div class="go"><button class="btn" id="vA">Vote for the ' + esc(ca.name) + '</button><button class="btn" id="vB">Vote for the ' + esc(cb.name) + '</button><button class="btn primary" id="vX">Abstain</button></div>';
      showModal('The United Nations', h);
      [['vA', p.cands[0]], ['vB', p.cands[1]], ['vX', -1]].forEach(function (q) { $(q[0]).onclick = function () { closeModal(); E.unVoteCast(me, q[1]); flushEvents(); renderTop(); if (E.S.over) setTimeout(showGameOver, 300); }; });
      return;
    } else return runModalQueue();
    // the leader appears, speaking their message
    showModal('An envoy from the ' + o.name, '<div class="talkhead"><canvas id="envPortrait" width="288" height="288"></canvas><div><b style="font-size:16px">' + esc(o.leader) + '</b> <span style="color:var(--mute)">of the ' + esc(o.name) + '</span>' + h + '</div></div>');
    Render.liveLeader($('envPortrait'), o.name, o.color, E.eraOf(o), mood0 || (E.atWar(me, o.id) ? 'war' : leaderMood(o)), { talk: 2200 });
    $('pYes').onclick = function () { act0(true); closeModal(); flushEvents(); renderTop(); };
    $('pNo').onclick = function () { act0(false); closeModal(); flushEvents(); };
  }
  /* ---------- government ---------- */
  function openGov() {
    polDraft = null;
    var c = myCiv();
    var h = '<p style="margin-top:0;font-size:15.5px">' + (c.gov === 'anarchy' ? 'Your people are in anarchy for ' + c.anarchy + ' more turn' + (c.anarchy > 1 ? 's' : '') + ', then ' + esc(R.GOVS[c.nextGov].name) + ' begins.' : 'You rule under <b>' + esc(E.govOf(c).name) + '</b>. Changing government brings ' + R.REVOLUTION_TURNS + ' turns of anarchy: no science, no taxes.') + '</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">';
    Object.keys(R.GOVS).filter(function (g) { return g !== 'anarchy'; }).forEach(function (g) {
      var G = R.GOVS[g], ok = E.canGov(c, g), cur = c.gov === g || (c.gov === 'anarchy' && c.nextGov === g);
      h += '<div class="opt' + (cur ? ' on' : '') + '" style="flex-direction:column;align-items:stretch;gap:6px"><span><b style="font-size:16px">' + G.name + '</b><small>' + esc(G.desc) + '</small><small>Max rate ' + G.rate + '% \u00b7 ' + G.free + ' free unit' + (G.free > 1 ? 's' : '') + ' per city' + (G.martial ? ' \u00b7 martial law ' + G.martial : '') + (G.weary ? ' \u00b7 war weariness' : '') + '</small></span>' +
        (cur ? '<span style="color:var(--gold);font-weight:700;font-size:13.5px">' + (c.gov === 'anarchy' ? 'Coming' : 'Current') + '</span>' : ok && c.gov !== 'anarchy' ? '<button class="btn" data-gov="' + g + '">Start revolution</button>' : '<span style="color:var(--mute);font-size:13px">' + (G.tech ? 'Needs ' + esc(E.TECH[G.tech].name) : '') + '</span>') + '</div>';
    });
    h += '</div><div id="polBox"></div>';
    var rb = E.rationBlock(c);
    h = '<div class="row" style="align-items:center;gap:12px;margin:0 0 10px"><span style="display:flex;gap:10px;align-items:center"><canvas id="gFlag" width="96" height="64" style="width:48px;height:32px;border-radius:2px"></canvas><span><b>' + esc(E.realmName(me)) + '</b><br><i style="color:var(--mute);font-size:14px">\u201c' + esc(c.motto || '') + '\u201d</i></span></span><button class="btn" id="gFlagEd">Flag and motto\u2026</button></div>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 12px;align-items:center"><span><b>Rationing</b>: ' + (c.ration ? 'in force for ' + (E.S.turn - c.ration) + ' turns. +' + Math.round(R.RATION.prod * 100) + '% production, \u2212' + R.RATION.food + ' food and \u2212' + Math.round(R.RATION.lux * 100) + '% luxury in every city; ' + (E.citiesOf(me)[0] ? E.rationUnrest(E.citiesOf(me)[0]) : 0) + ' unhappy per city, rising every ' + R.RATION.every + ' turns.' : 'a war economy: +' + Math.round(R.RATION.prod * 100) + '% production in every city, but less food and luxury, and the people\u2019s patience wears thin the longer it lasts. Only at war.') + '</span>' +
      '<button class="btn" id="gRation"' + (!c.ration && rb ? ' disabled title="' + esc(rb) + '"' : '') + '>' + (c.ration ? 'End rationing' : 'Bring in rationing') + '</button></div>' + h;
    showModal('Government and policies', h);
    var gfc = $('gFlag'); if (gfc) { var gx = gfc.getContext('2d'); gx.scale(2, 2); Render.drawFlag(gx, 0, 0, 48, 32, c.fl, c.color); }
    $('gFlagEd').onclick = function () { openFlagEditor(); };
    $('gRation').onclick = function () { var r = E.setRation(me, !c.ration); if (r.err) toast(r.err, 'alert'); flushEvents(); renderTop(); openGov(); };
    $('mbody').querySelectorAll('[data-gov]').forEach(function (b) { b.onclick = function () { E.revolution(c, b.dataset.gov); flushEvents(); closeModal(); renderTop(); }; });
    renderPolicies();
  }
  /* policy cards: click a card to put it in a free slot or take it out, then adopt the set */
  var polDraft = null;
  function renderPolicies(msg) {
    var c = myCiv(), sl = E.polSlots(c), can = E.polCanChange(c), avail = E.polAvailable(c);
    if (!polDraft) { polDraft = {}; Object.keys(R.POLICY_KINDS).forEach(function (k) { polDraft[k] = ((c.pol || {})[k] || []).slice(); }); }
    var changed = Object.keys(R.POLICY_KINDS).some(function (k) { return polDraft[k].join() !== ((c.pol || {})[k] || []).join(); });
    var h = '<div class="lbl">Policies</div><p style="font-size:14.5px;margin:0 0 8px">' + (c.gov === 'anarchy' ? 'No policies can be in force during anarchy.' :
      'Your government has ' + Object.keys(R.POLICY_KINDS).map(function (k) { return sl[k] + ' ' + R.POLICY_KINDS[k].toLowerCase(); }).join(', ') + ' slots. ' +
      (can ? (c.polFree ? '<b style="color:var(--gold)">Your new government may choose its policies now.</b>' : 'You can rearrange them now; after that, not for ' + R.POLICY_EVERY + ' turns.') : 'You can rearrange them again in ' + E.polWait(c) + ' turn' + (E.polWait(c) === 1 ? '' : 's') + '.')) + '</p>';
    if (msg) h += '<p style="font-size:14.5px;margin:0 0 8px;padding:6px 10px;border-radius:9px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
    Object.keys(R.POLICY_KINDS).forEach(function (k) {
      var cards = Object.keys(R.POLICIES).filter(function (id) { return R.POLICIES[id].slot === k; });
      h += '<div style="font-weight:700;margin:10px 0 4px">' + R.POLICY_KINDS[k] + ' <span style="color:var(--mute);font-weight:500">\u00b7 ' + polDraft[k].length + ' of ' + sl[k] + ' slot' + (sl[k] === 1 ? '' : 's') + ' used</span></div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">';
      cards.forEach(function (id) {
        var P = R.POLICIES[id], have = avail.indexOf(id) >= 0, on = polDraft[k].indexOf(id) >= 0;
        var clickable = have && can && c.gov !== 'anarchy' && (on || polDraft[k].length < sl[k]);
        h += '<div class="opt' + (on ? ' on' : '') + '" ' + (clickable ? 'data-pol="' + id + '" style="cursor:pointer"' : 'style="opacity:' + (have ? '.75' : '.4') + '"') + '><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (have ? '' : '<small>Needs ' + esc(E.TECH[P.tech].name) + '</small>') + '</span></div>';
      });
      h += '</div>';
    });
    if (can && c.gov !== 'anarchy') h += '<div class="go"><button class="btn primary" id="polAdopt"' + (changed ? '' : ' disabled') + '>Adopt these policies</button>' + (changed ? '<button class="btn" id="polReset">Undo changes</button>' : '') + '</div>';
    $('polBox').innerHTML = h;
    $('polBox').querySelectorAll('[data-pol]').forEach(function (b) { b.onclick = function () {
      var id = b.dataset.pol, k = R.POLICIES[id].slot, i = polDraft[k].indexOf(id);
      if (i >= 0) polDraft[k].splice(i, 1); else polDraft[k].push(id);
      renderPolicies();
    }; });
    if ($('polAdopt')) $('polAdopt').onclick = function () {
      var r = E.setPolicies(me, polDraft); polDraft = null;
      renderPolicies(r.err ? esc(r.err) : 'The new policies are in force.'); renderTop(); dirty = true;
    };
    if ($('polReset')) $('polReset').onclick = function () { polDraft = null; renderPolicies(); };
  }


  /* choose the terms of peace, spending war points; done(terms) or done(null) */
  function termPicker(o, done) {
    var pts = E.warPoints(me, o.id), opts = E.termOptions(me, o.id), pick = {};
    var box = document.createElement('div'); box.className = 'termpick';
    function cost() { var c = 0; opts.forEach(function (p, i) { if (pick[i]) c += p.cost; }); return c; }
    function draw() {
      var c = cost();
      box.innerHTML = '<div class="lbl" style="margin-top:10px">Your terms (' + c + ' of ' + pts + ' war points)</div>' + opts.map(function (p, i) {
        var dis = !pick[i] && (c + p.cost > pts || (p.k === 'cede' && opts.some(function (q, j) { return pick[j] && q.k === 'cede'; })));
        return '<label class="row" style="justify-content:flex-start;gap:8px;font-size:14px;opacity:' + (dis ? 0.5 : 1) + '"><input type="checkbox" data-tp="' + i + '"' + (pick[i] ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' + esc(p.text) + ' <span style="color:var(--mute)">(' + p.cost + ')</span></label>';
      }).join('') + '<p style="font-size:13px;color:var(--mute);margin:4px 0">Terms within your war score are likely to be accepted; asking for more needs an exhausted enemy.</p><div class="go"><button class="btn primary" id="tpGo"' + (c ? '' : ' disabled') + '>Offer peace on these terms</button><button class="btn" id="tpNo">Cancel</button></div>';
      box.querySelectorAll('[data-tp]').forEach(function (b) { b.onchange = function () { pick[+b.dataset.tp] = b.checked; draw(); }; });
      box.querySelector('#tpGo').onclick = function () { var sel = opts.filter(function (p, i) { return pick[i]; }); box.remove(); done(E.buildTerms(me, o.id, sel)); };
      box.querySelector('#tpNo').onclick = function () { box.remove(); done(null); };
    }
    draw();
    var go = $('mbody').querySelector('#tTerms'); (go && go.parentNode ? go.parentNode.parentNode : $('mbody')).insertBefore(box, go ? go.parentNode.nextSibling : null);
  }
  /* ---------- log, menu, game over ---------- */
  var logF = 'all', logN = '';
  var WAR_T = { war: 1, peace: 1, combat: 1, capture: 1, captured: 1, razed: 1, cityLost: 1, lost: 1, nuke: 1, ally: 1, alliance: 1, surrender: 1, vassal: 1, grievance: 1 };
  function logMatch(e) {
    if (logF === 'war') return !!WAR_T[e.type] || /\bwar\b|captur|razed|attack|siege|invad/i.test(e.text || '');
    if (logF === 'wonders') return /^wonder/.test(e.type) || /\bwonder\b/i.test(e.text || '');
    if (logF === 'mine') { if (e.city != null) { var c = E.cityById(e.city); if (c && c.civ === me) return true; } return e.x != null && E.inb(e.x, e.y) && E.tileOwner(e.x, e.y) === me && e.civ === me; }
    if (logF === 'nation') return logN !== '' && (e.civ === +logN || e.other === +logN);
    return true;
  }
  function openLog() {
    markUnread(0);
    var all = E.S.log.filter(function (e) { return relevant(e) && e.type !== 'over' && !(e.type === 'combat' && e.civ !== me && e.other !== me); });
    var items = all.filter(logMatch).slice(-120).reverse();
    var met = E.S.civs.filter(function (o) { return o.id !== me && (myCiv().met || {})[o.id]; });
    var seg = '<div class="seg" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px">' + [['all', 'Everything'], ['war', 'War'], ['wonders', 'Wonders'], ['mine', 'Your cities']].map(function (f) { return '<button class="btn' + (logF === f[0] ? ' primary' : '') + '" data-lf="' + f[0] + '">' + f[1] + '</button>'; }).join('') +
      '<select id="logN"><option value="">A nation\u2026</option>' + met.map(function (o) { return '<option value="' + o.id + '"' + (logF === 'nation' && +logN === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></div>';
    var h = seg + (items.length ? items.map(function (e, n) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);cursor:' + (e.x != null ? 'pointer' : 'default') + '" data-log="' + n + '"><span>' + esc(e.text) + '</span><span class="num" style="color:var(--mute);font-size:13px">' + esc(E.yearOf(e.turn)) + '</span></div>'; }).join('') : '<p style="color:var(--mute)">' + (logF === 'all' ? 'Nothing yet. History is waiting to be written.' : 'Nothing of that kind yet.') + '</p>');
    showModal('Chronicle', h);
    $('mbody').querySelectorAll('[data-lf]').forEach(function (b) { b.onclick = function () { logF = b.dataset.lf; openLog(); }; });
    $('logN').onchange = function () { logN = this.value; logF = logN === '' ? 'all' : 'nation'; openLog(); };
    $('mbody').querySelectorAll('[data-log]').forEach(function (r) { r.onclick = function () { var e = items[+r.dataset.log]; if (e.x != null) { closeModal(); centerOn(e.x, e.y); } }; });
  }
  function autoList() {
    var l = [];
    for (var k = 0; k < AUTO_N; k++) { var m = autoMeta(k); if (m) l.push([k, m]); }
    if (!l.length) return '';
    l.sort(function (a, b) { return b[1].at - a[1].at; });
    return '<div class="lbl">Recent autosaves</div>' + l.map(function (q) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line)"><span>' + esc(q[1].civ) + ', ' + esc(q[1].year) + ' (turn ' + q[1].turn + ')</span><button class="btn" data-aload="' + q[0] + '" style="min-height:30px">Load</button></div>'; }).join('');
  }
  function openMenu() {
    var slots = [1, 2, 3, 4, 5, 6].map(function (n) {
      var meta = null; try { meta = JSON.parse(localStorage.getItem(SAVE + '-meta-' + n) || 'null'); } catch (e) { }
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>Slot ' + n + ': ' + (meta ? esc(meta.civ) + ', ' + esc(meta.year) + ' (turn ' + meta.turn + ')' : '<span style="color:var(--mute)">empty</span>') + '</span><span style="display:flex;gap:6px"><button class="btn" data-save="' + n + '" style="min-height:32px">Save</button>' + (meta ? '<button class="btn" data-load="' + n + '" style="min-height:32px">Load</button><button class="btn" data-sdel="' + n + '" style="min-height:32px" title="Empty this slot">\u00d7</button>' : '') + '</span></div>';
    }).join('');
    var artOn = Render.art.on;
    var h = '<div class="row" style="margin-bottom:10px;font-size:15px"><span>Graphics: <b>' + (artOn ? 'Freeciv Amplio2 artwork' : 'Hand-drawn') + '</b></span><button class="btn" id="mArt">' + (artOn ? 'Use hand-drawn art' : 'Use Freeciv artwork') + '</button></div>' +
      '<div class="go" style="margin-top:0"><button class="btn" id="mPhoto" title="Hide the interface, choose the light and the season, and save a picture">Photo mode</button><button class="btn" id="mSaves">Saved games\u2026</button><button class="btn" id="mSave">Quick save</button><button class="btn" id="mLoad">Load autosave</button><button class="btn" id="mFileSave" title="Download this game as a file you can keep or move to another browser">Download save file</button><button class="btn" id="mFileLoad" title="Load a game from a .chron save file">Load save file</button><button class="btn" id="mExport">Export save</button><button class="btn" id="mImport">Import save</button><button class="btn primary" id="mNew">New game</button></div>' +
      '<div class="lbl">Save slots</div>' + slots + autoList() + '<div id="mIO"></div>' +
      '<div class="lbl">Sound</div><div class="audrow"><label><input type="checkbox" id="auM"' + (Sound.prefs.music ? ' checked' : '') + '> Music</label><input type="range" id="auMv" min="0" max="1" step="0.05" value="' + Sound.prefs.mv + '" aria-label="Music volume">' +
      '<label><input type="checkbox" id="auS"' + (Sound.prefs.sfx ? ' checked' : '') + '> Sound effects</label><input type="range" id="auSv" min="0" max="1" step="0.05" value="' + Sound.prefs.sv + '" aria-label="Effects volume">' +
        '<label><input type="checkbox" id="auA"' + (Sound.prefs.amb !== false ? ' checked' : '') + '> Sounds of the world</label><input type="range" id="auAv" min="0" max="1" step="0.05" value="' + (Sound.prefs.av == null ? 0.5 : Sound.prefs.av) + '" aria-label="Volume of the sounds of the world"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:4px 0 6px"><input type="checkbox" id="auAnthem"' + (Sound.prefs.anthem !== false ? ' checked' : '') + '> National anthems: when you meet a nation, at the start of your golden ages, for great deeds and when a nation falls</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:4px 0 10px"><input type="checkbox" id="auCrier"' + (crierOn() ? ' checked' : '') + (window.speechSynthesis ? '' : ' disabled') + '> Town crier: the great news read aloud' + (window.speechSynthesis ? '' : ' (this browser has no voice)') + '</label>' +
      '<div class="lbl">Notifications</div><div class="go" style="margin:0 0 10px;justify-content:flex-start"><button class="btn" id="mNotify">Choose which messages pop up\u2026</button></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mSeasons"' + (seasonsOn() ? ' checked' : '') + '> Seasons on the map (snow, blossom, autumn woods, sea ice)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWeather"' + (prefOn('con.weather') ? ' checked' : '') + '> Weather: rain, snow, storms at sea, sandstorms and morning fog</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mLetters"' + (prefOn('con.letters') ? ' checked' : '') + '> Ambassadors\u2019 letters open as they arrive (otherwise read them in the Nations screen)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWild"' + (prefOn('con.wildlife') ? ' checked' : '') + '> Wildlife, caravans and merchant ships on trade routes, region names, and smoke over battlefields and burning cities</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWater"' + (prefOn('con.water') ? ' checked' : '') + '> Moving water, surf and idle units (turn off if the map feels slow)</label>' +
      a11yHtml() + '<div class="lbl">Pace and view</div><div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Animation speed <select id="mSpeed">' + [['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant (no animation)']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('speed', 'normal') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Map sharpness <select id="mQuality">' + [['auto', 'Auto (sharp, softer when the map is slow)'], ['sharp', 'Always sharp'], ['fast', 'Fast (normal density)']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('quality', 'auto') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mQuick"' + (quickTurns() ? ' checked' : '') + '> Quick rival turns: redraw the map only now and then while rivals move (much faster on big maps)</label>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">At the start of each turn <select id="mDigest">' + [['panel', 'a digest panel at the side'], ['window', 'a report window'], ['off', 'nothing']].map(function (o) { return '<option value="' + o[0] + '"' + (digestMode() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mReplay"' + (prefGet('replay', 'on') === 'on' ? ' checked' : '') + '> Replay the moves of foreign units you can see at the start of each turn</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mAutoEnd"' + (prefGet('autoend', 'off') === 'on' ? ' checked' : '') + '> End the turn by itself when no unit or city needs orders</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mTechCard"' + (prefGet('techcard', 'on') === 'on' ? ' checked' : '') + '> Show a card of what each new technology unlocks</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mFlat"' + (Render.isFlat() ? ' checked' : '') + '> Flat map view: plain colours, no scenery (Shift V)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mGrid"' + (Render.isGrid() ? ' checked' : '') + '> Grid lines (Shift G)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:-6px 0 10px"><input type="checkbox" id="mRealm"' + (Render.isRealms() ? ' checked' : '') + '> Names of nations across their land (zoomed out)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mDay"' + (prefOn('con.daynight') ? ' checked' : '') + '> Day and night (a gentle dusk and night every few turns, with lamps in the cities)</label>' +
      '<div class="lbl">Wonder announcements</div><div class="seg" id="wfxSeg" style="margin-bottom:10px">' + [['all', 'Every wonder'], ['mine', 'Mine and lost races'], ['off', 'Short notes only']].map(function (o) { return '<button data-v="' + o[0] + '"' + (wfxMode() === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="go" style="margin:0 0 10px"><button class="btn" id="mAdv">Advisors and tutorial</button><button class="btn" id="mMods">Rules and mods</button>' + (installed() ? '' : '<button class="btn" id="mInstall">Install as an app</button>') + '<button class="btn" id="mPedia">Open the Civilopedia (F1)</button><button class="btn" id="mReports">Reports and world replay</button><button class="btn" id="mHall">Hall of Fame</button></div>' +
      '<div class="lbl">How to play</div><div style="font-size:14.5px;line-height:1.6">' +
      '<p style="margin:0 0 8px">Found cities with Settlers on grassland or plains near food. Cities grow, work the land around them (food, shields, trade), and build units, buildings and wonders. Trade becomes science and gold; set the split in the top bar.</p>' +
      '<p style="margin:0 0 8px"><b>Map:</b> drag to pan, scroll to zoom, click the minimap to jump. <b>Units:</b> click a unit, then click a neighbouring tile to move or attack, or a distant tile to march there. Right-click sends the selected unit. Hovering shows routes and battle odds.</p>' +
      '<p style="margin:0 0 8px"><b>Keys</b> (press <b>?</b> in game for the full list)<b>:</b> Q W E A D Z X C or the number pad move the selected unit; B found city; F fortify; Space skip; N next unit; G go to; T research; H centre; Enter end turn; arrow keys pan; + and \u2212 zoom. Workers: R road or railroad, I farm, M mine, O clear forest, J transform, Y fortress, P clean pollution, U automate. Shift+U upgrade. L boards or leaves a ship in port. S sentry; K group move (all units on the tile move together); V government. Shift-click a build option to queue it.</p>' +
      '<p style="margin:0 0 8px"><b>Governments</b> (V): Despotism cuts tiles producing more than 2; Monarchy removes that and keeps strong martial law; Republic and Democracy add +1 trade on tiles with trade but make citizens unhappy for every military unit outside your borders. Changing government costs ' + R.REVOLUTION_TURNS + ' turns of anarchy.</p>' +
      '<p style="margin:0 0 8px"><b>Diplomacy:</b> in Nations, Talk to a leader to trade technologies and gold, give gifts, form or end alliances and demand tribute. Attitude reflects how they feel about you. <b>Caravans</b> (Trade) open a lasting trade route between cities at least ' + R.TRADE.minDist + ' tiles apart (more for foreign or overseas cities) or add their shields to a wonder. <b>Tribal villages</b> may give gold, technology, units or maps, or hide barbarians. <b>Barbarians</b> raid from camps on land, and by sea, and sack cities they reach. March a military unit into a camp (after defeating its guard) to destroy it for gold.</p>' +
      '<p style="margin:0 0 8px"><b>Ages:</b> historic moments (wonders, discoveries, firsts, great people, conquests) earn era score. When the world enters a new era, a high score brings a <b>Golden Age</b> and a low one a <b>Dark Age</b>. Click the age beside the turn counter to see your score and pick a dedication.</p>' +
      '<p style="margin:0 0 8px"><b>Districts:</b> Campus, Holy Site, Commercial Hub, Port, Industrial Zone, Theater Square and Encampment are built like buildings but stand on a tile of the city. What lies next to them decides what they yield: mountains for a Campus, rivers for a Commercial Hub, mines for an Industrial Zone. Use Choose site in the city screen.</p>' +
      '<p style="margin:0 0 8px"><b>Culture and climate:</b> Great Writers, Artists and Musicians create Great Works for slots in your buildings; works, wonders and natural wonders bring tourism, and dominating every nation\u2019s culture wins the game (Reports \u2192 Culture and tourism). Industry warms the world: rising seas drown coastal lowlands unless a Flood Barrier protects them (Reports \u2192 Climate). Trade routes show on the map; keep raiders off them. <b>Sound:</b> music and effects can be set under Menu.</p>' +
      '<p style="margin:0 0 8px"><b>Advisors:</b> the card beside the minimap shows your advisors\u2019 most urgent advice; Show me takes you there, All lists everything. Turn it, or the tutorial, on and off under Menu \u2192 Advisors and tutorial.</p>' +
      '<p style="margin:0 0 8px"><b>Loyalty and governors:</b> big foreign cities nearby pull your border cities away; a city at 0 loyalty rebels. Garrisons, happiness and <b>governors</b> (Cities \u2192 Governors) keep them loyal. Units earn <b>experience</b> and promotions in battle (a green arrow over the unit), and battles bring <b>Great Generals</b>.</p>' +
      '<p style="margin:0 0 8px"><b>Leaders</b> have temperaments and agendas, and remember grievances: wars you start, cities you take, alliances you break. Talk to a leader to see why they feel as they do. From the Medieval era the <b>World Congress</b> votes on resolutions every so often; city-state allies give you more delegates.</p>' +
      '<p style="margin:0 0 8px"><b>Religion:</b> temples, cathedrals and holy places make <b>faith</b>. Adopt a pantheon at ' + R.RELIGION.pantheon + ' faith; later a <b>Great Prophet</b> appears who can found a religion in one of your cities. Religions spread from city to city by themselves; buy <b>Missionaries</b> with faith to spread yours faster. Open <b>Religion</b> in the top bar.</p>' +
      '<p style="margin:0 0 8px"><b>City-states</b> are small independent cities. Visit them from Nations (or click their city) to give gold; give them a military unit standing in their land; complete their quests; protect them from barbarians and attackers. Friends (' + R.CS.friend + ' influence) and the one ally (' + R.CS.ally + '+, more than anyone) get food, gold, culture or units depending on the city-state, and the ally gets its resources and UN vote. Each has a unique ally bonus, and allies fight at your side. With an army nearby you can demand tribute, but the others will think less of you. Conquering one angers all the others.</p>' +
      '<p style="margin:0 0 8px"><b>Workers</b> build roads (moving along a road costs a third of a move, and roads add trade on grassland, plains and desert), farms (+1 food, need water next to them) and mines (+2 shields on hills). <b>Ships</b> are built in coastal cities after Map Making. Move a land unit onto a ship next to it (or press L in port) to board, sail, then move it onto land to go ashore. A Harbour adds food on ocean tiles.</p>' +
      '<p style="margin:0">Defence improves on hills (+50%), forest (+25%), mountains (+100%) and rivers (+25%), when fortified or in a city (+50%), inside a Fortress (×2), and behind City Walls (×2; Coastal Fortresses against ships, SAM Batteries against aircraft). Pikemen are twice as strong against mounted units. Units that win battles may become veterans (+50%). Old units can be upgraded for gold inside your cities (Shift+U).</p>' +
      '<p style="margin:8px 0 0"><b>Later ages:</b> Railroads (R on a road, after Railroad) make movement free and add a shield. Engineers work twice as fast and can transform terrain (J); Workers can also clear forest (O), build Fortresses (Y) and Airbases, and clean pollution (P). Factories, power plants and big cities pollute; polluted tiles yield half, and too much pollution brings global warming. Mass Transit and Recycling Centers help. Aircraft fly over anything but must end their turn in a city, on an Airbase or aboard a Carrier within their fuel limit; only fighters can shoot down planes. Diplomats and Spies walk into a foreign city to open an embassy, steal a technology, sabotage, or buy the city with a revolt. Every nation has a unique ability, unit and building: see the start screen.</p>' +
      '<p style="margin:8px 0 0"><b>Resources:</b> strategic resources unlock units: Horses for mounted units, Iron for swordsmen and early warships, Saltpeter for cannon and artillery, Coal for ironclads and transports, Oil for tanks, modern ships and aircraft, Aluminium for stealth aircraft and spaceship frames, Uranium for nuclear plants. Most only appear once you know the right technology. Each different luxury (gold, silk, tea, marble and many more) makes citizens content in every city, with diminishing returns after the first ' + R.LUX_CONTENT.full + '. A resource counts once it is inside your borders with a road, mine or farm on it; you can also trade for one in Nations. <b>Terrain:</b> jungle and swamp are poor until cleared (O); glaciers are nearly worthless. Triremes and Longships must stay within two tiles of land.</p>' +
      '<p style="margin:8px 0 0"><b>Culture:</b> temples, libraries, cathedrals, wonders and more give each city culture every turn. As a city\u2019s culture grows (Fledgling, Developing, Refined, Influential, Legendary) its borders reach further, claiming land and resources. Nearby foreign cities pull on a city\u2019s loyalty. Culture and wonders also earn <b>Great People</b>: Scientists (discover a technology or found an Academy), Artists (a masterpiece of culture), Merchants (a fortune in gold), Engineers (finish a wonder) and Generals (inspire troops or found a Military Academy). Any of them can instead start a <b>celebration</b>: +1 shield and +1 trade on productive tiles and +50% culture for ' + R.GOLDEN_TURNS + ' turns.</p>' +
      '<p style="margin:8px 0 0"><b>Winning:</b> conquer every rival, or be first to land a spaceship on Alpha Centauri: once anyone builds the Apollo Program, nations with Space Flight build Structurals, Components and Modules and launch from the Nations screen. Otherwise the highest score in 2000 AD wins.</p>' +
      '<p style="margin:8px 0 0"><b>Happiness:</b> each city has a few content citizens (4 on Normal, fewer as your empire grows); the rest are unhappy. When unhappy citizens outnumber happy ones the city falls into civil disorder and produces nothing. Temples, Amphitheatres and Cathedrals calm citizens, up to two garrisoned units each calm one, luxuries (set in the top bar, 2 per citizen) make citizens happy, and entertainers trade a worked tile for 2 luxuries.</p></div>' +
      '<p style="color:var(--mute);font-size:13px;margin-top:14px">Artwork: the Amplio2 tileset and nation flags from <a href="https://www.freeciv.org/" style="color:var(--acc2)">Freeciv</a>, by Hogne H\u00e5skjold, Peter Arbor, CapTVK, Eleazar and many other artists (full list in art/CREDITS.txt); the Earth maps come from Freeciv\u2019s scenarios by Daniel Gudlat and Daniel Markstedt, used under the GNU General Public License v2. Chronicle of Nations is likewise free software under the GNU GPL, version 2 or later.</p>' +
      '<p style="color:var(--mute);font-size:13px;margin-top:6px">Saves live in this browser only. World ' + (E.S.topo === 'band' ? 'globe, ' + E.S.w + ' tiles round × ' + E.S.h + ' rows' : E.S.w + '×' + E.S.h) + ' · ' + esc(MAP_NAME[E.S.mapType] || E.S.mapType) + (E.S.size ? ' · ' + (E.S.size === 'custom' ? 'custom size' : esc(SIZE_NAME[E.S.size] || E.S.size)) : '') + (E.S.startGap && E.S.startGap < 999 ? ' · nations started ' + E.S.startGap + '+ tiles apart' + (E.S.gap && E.S.startGap < E.S.gap ? ' (you asked for ' + E.S.gap + '; the map had no more room)' : '') : '') + ' · difficulty ' + esc(E.diff().name) + '.</p>';
    showModal('Menu', h);
    $('mSave').onclick = function () { autosave(); toast('Game saved.'); closeModal(); };
    $('mSaves').onclick = function () { closeModal(); openSaves(); };
    $('mPhoto').onclick = function () { closeModal(); photoMode(); };
    $('mPedia').onclick = function () { closeModal(); setTimeout(openPedia, 80); };
    $('mAdv').onclick = function () { closeModal(); setTimeout(openAdvisors, 80); };
    $('mMods').onclick = function () { closeModal(); setTimeout(openMods, 80); };
    if ($('mInstall')) $('mInstall').onclick = function () { closeModal(); setTimeout(installApp, 80); };
    $('mHall').onclick = function () { closeModal(); setTimeout(function () { openHall(); }, 80); };
    $('auM').onchange = function () { Sound.init(); Sound.set('music', this.checked); };
    $('mSpeed').onchange = function () { prefSet('speed', this.value); applySpeed(); };
    bindA11y();
    $('mQuality').onchange = function () { prefSet('quality', this.value); lowRes = false; resize(); };
    $('mReplay').onchange = function () { prefSet('replay', this.checked ? 'on' : 'off'); };
    $('mAutoEnd').onchange = function () { prefSet('autoend', this.checked ? 'on' : 'off'); };
    $('mTechCard').onchange = function () { prefSet('techcard', this.checked ? 'on' : 'off'); };
    $('mFlat').onchange = function () { Render.setFlat(this.checked); prefSet('flat', this.checked ? 'on' : 'off'); dirty = miniDirty = true; };
    $('mRealm').onchange = function () { Render.setRealms(this.checked); prefSet('realms', this.checked ? 'on' : 'off'); dirty = true; };
    $('mGrid').onchange = function () { Render.setGrid(this.checked); prefSet('grid', this.checked ? 'on' : 'off'); dirty = true; };
    $('mDay').onchange = function () { try { localStorage.setItem('con.daynight', this.checked ? 'on' : 'off'); } catch (e) { } Render.setDayNight(this.checked); dirty = true; };
    $('mQuick').onchange = function () { try { localStorage.setItem('con.quick', this.checked ? 'on' : 'off'); } catch (e) { } };
    $('mDigest').onchange = function () { try { localStorage.setItem('con.digest', this.value); } catch (e) { } if (this.value !== 'panel') hideDigest(); };
    $('mLetters').onchange = function () { try { localStorage.setItem('con.letters', this.checked ? 'on' : 'off'); } catch (e) { } };
    $('mWild').onchange = function () { try { localStorage.setItem('con.wildlife', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWildlife(this.checked); dirty = true; };
    $('mWeather').onchange = function () { try { localStorage.setItem('con.weather', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWeather(this.checked); dirty = true; };
    $('mWater').onchange = function () { try { localStorage.setItem('con.water', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWaterAnim(this.checked); dirty = true; };
    $('mSeasons').onchange = function () { try { localStorage.setItem('con.seasons', this.checked ? 'on' : 'off'); } catch (e) { } Render.setSeasons(this.checked); dirty = true; renderTop(); };
    $('wfxSeg').onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; try { localStorage.setItem(WFX_KEY, b.dataset.v); } catch (e) { } this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); };
    $('auS').onchange = function () { Sound.init(); Sound.set('sfx', this.checked); Sound.play('click'); };
    $('auMv').oninput = function () { Sound.set('mv', +this.value); };
    $('auSv').oninput = function () { Sound.set('sv', +this.value); };
    $('auAnthem').onchange = function () { Sound.init(); Sound.set('anthem', this.checked); if (this.checked) Sound.anthem(myCiv().name, styleOf(myCiv()), false); };
    $('auA').onchange = function () { Sound.init(); Sound.set('amb', this.checked); };
    $('auAv').oninput = function () { Sound.set('av', +this.value); };
    $('auCrier').onchange = function () { try { localStorage.setItem('con.crier', this.checked ? 'on' : 'off'); } catch (e) { } if (this.checked) { cryQ = []; cryQ.push(crierLine({ text: 'The town crier is at your service.' })); crierNext(); } else if (window.speechSynthesis) window.speechSynthesis.cancel(); };
    $('mNotify').onclick = function () { closeModal(); openNotifySettings(); };
    $('auSv').onchange = function () { Sound.play('coin'); };
    $('mReports').onclick = function () { closeModal(); setTimeout(function () { openReports('demo'); }, 80); };
    $('mArt').onclick = function () {
      var on = !Render.art.on; Render.setArt(on);
      try { localStorage.setItem(ART, on ? 'freeciv' : 'drawn'); } catch (e) { }
      if (on && !Render.art.ready) toast('The artwork is still loading or could not be loaded.', 'alert');
      dirty = true; renderPanel(); closeModal();
    };
    $('mbody').querySelectorAll('[data-save]').forEach(function (b) { b.onclick = function () {
      var n = b.dataset.save;
      var meta = JSON.stringify(saveMeta());
      pack(E.save()).then(function (z) {
        if (storeSafe(SAVE + '-slot-' + n, z) && storeSafe(SAVE + '-meta-' + n, meta)) toast('Saved to slot ' + n + '.', 'good');
      });
      closeModal(); }; });
    $('mbody').querySelectorAll('[data-load]').forEach(function (b) { b.onclick = function () {
      var slot = b.dataset.load;
      unpack(localStorage.getItem(SAVE + '-slot-' + slot)).then(function (txt) {
        E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded slot ' + slot + '.', 'good');
      }).catch(function (e) { console.error(e); toast('Could not load that slot.', 'alert'); }); }; });
    $('mbody').querySelectorAll('[data-aload]').forEach(function (b) { b.onclick = function () {
      var raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE + '-auto-' + b.dataset.aload)); } catch (e) { }
      if (!raw) { toast('That autosave is gone.', 'alert'); return; }
      unpack(raw.data).then(function (txt) { E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded the autosave from turn ' + E.S.turn + '.', 'good'); })
        .catch(function (e) { console.error(e); toast('Could not load that autosave.', 'alert'); }); }; });
    $('mExport').onclick = function () { pack(E.save()).then(showExport); };
    $('mFileSave').onclick = function () { downloadSave(); };
    $('mFileLoad').onclick = function () { pickSaveFile(); };
    $('mbody').querySelectorAll('[data-sdel]').forEach(function (b) { b.onclick = function () { var n = b.dataset.sdel; try { localStorage.removeItem(SAVE + '-slot-' + n); localStorage.removeItem(SAVE + '-meta-' + n); } catch (e) { } toast('Slot ' + n + ' emptied.'); openMenu(); }; });
    function showExport(txt) {
      $('mIO').innerHTML = '<div class="lbl">Your save (' + Math.round(txt.length / 1024) + ' KB)</div><textarea id="ioText" readonly style="width:100%;height:120px;background:#0f1412;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:12px monospace"></textarea><div class="go" style="margin-top:6px"><button class="btn primary" id="ioCopy">Copy to clipboard</button></div>';
      $('ioText').value = txt;
      $('ioCopy').onclick = function () { try { navigator.clipboard.writeText(txt).then(function () { toast('Save copied. Paste it into a text file to keep it.', 'good'); }, function () { $('ioText').select(); toast('Select the text and copy it with Ctrl+C.'); }); } catch (e) { $('ioText').select(); } };
    }
    $('mImport').onclick = function () {
      $('mIO').innerHTML = '<div class="lbl">Paste a save</div><textarea id="ioText" style="width:100%;height:120px;background:#0f1412;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:12px monospace"></textarea><div class="go" style="margin-top:6px"><button class="btn primary" id="ioLoad">Load this save</button></div>';
      $('ioLoad').onclick = function () {
        unpack($('ioText').value.trim()).then(function (txt) {
          E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Save imported.', 'good');
        }).catch(function () { toast('That does not look like a Chronicle of Nations save.', 'alert'); });
      };
    };
    $('mLoad').onclick = function () { closeModal(); loadSaved(); };
    $('mNew').onclick = function () { closeModal(); backToStart(); };
  }
  function showGameOver() {
    if (overShown) return; overShown = true;
    var o = E.S.over;
    if (o.hot && o.win && o.leader != null) me = o.leader;     // hotseat: the winning player's view
    if (o.win && window.Sound && Sound.anthem) setTimeout(function () { Sound.anthem(myCiv().name, styleOf(myCiv()), true); }, 600);
    var c = myCiv();
    var title = o.win ? (o.hot ? 'Victory for the ' + c.name : 'Victory') : o.how === 'defeat' ? 'Defeat' : 'The age has ended';
    var dres = o.how === 'daily' ? recordDaily() : null;
    var wres = E.S.weekly ? recordWeekly() : null;
    if (o.how === 'scenario') title = o.win ? 'Scenario won' : 'Scenario lost';
    if (o.how === 'daily') title = 'Daily challenge, ' + E.S.daily.date;
    var why = o.how === 'scenario' ? (o.win ? 'You have met every goal of ' + E.S.scen.name + '.' : o.why === 'lostcap' ? 'Your capital has fallen, and with it your hopes in ' + E.S.scen.name + '.' : 'Time ran out before every goal of ' + E.S.scen.name + ' was met.') :
      o.how === 'daily' ? 'Your score is ' + E.score(me) + (dres ? ', ' + ordinal(dres.rank) + ' of ' + dres.of + ' nations. Your best today is ' + dres.score + '.' : '.') + ' Come back tomorrow for a new world.' :
      o.how === 'conquest' ? 'Every rival has fallen. The world is yours.' :
      o.how === 'defeat' ? 'Your last city has fallen and your people are scattered.' :
      o.how === 'culture' ? (o.win ? 'Your culture dominates every nation on Earth. The works and wonders of the ' + c.name + ' are the envy of every people.' : 'The culture of the ' + E.civ(o.leader).name + ' has become the world\u2019s own.') :
      o.how === 'diplomatic' ? (o.win ? 'The United Nations has elected you World Leader.' : 'The United Nations has elected the ' + E.civ(o.leader).name + ' World Leader.') :
      o.how === 'religious' ? (o.win ? 'Most cities of every nation now follow your faith. The ' + c.name + ' have won the world\u2019s heart.' : 'The faith of the ' + E.civ(o.leader).name + ' is now followed in most cities of every nation.') :
      o.how === 'economic' ? (o.win ? 'For twenty years your merchants have earned half of all the world\u2019s gold. The world runs on the ' + c.name + '\u2019s money.' : 'The ' + E.civ(o.leader).name + ' have taken the world\u2019s purse: their merchants earn half of all its gold.') :
      o.how === 'space' ? (o.win ? 'Your spaceship has reached Alpha Centauri. The ' + c.name + ' carry humanity to the stars.' : 'The ' + E.civ(o.leader).name + ' spaceship reached Alpha Centauri first.') :
      (o.win ? 'You hold the highest score as the millennium closes.' : 'The ' + E.civ(o.leader).name + ' lead the world as the millennium closes.');
    if (wres) why += ' Weekly challenge ' + E.S.weekly.week + ': your best result this week is a score of ' + wres.score + (wres.won ? ' with a victory' : '') + '.';
    var rows = E.S.civs.filter(function (k) { return E.isNation(k); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); }).map(function (k) {
      return '<tr><td><span class="sw" style="background:' + k.color + '"></span>' + esc(k.name) + (k.id === me ? ' (you)' : '') + (k.alive ? '' : ' — destroyed') + '</td><td class="r num">' + E.score(k.id) + '</td></tr>';
    }).join('');
    var fin = Legacy.finish(), fresh = fin.fresh;
    var tabs = [['sum', 'Result'], ['verdict', 'The historians\u2019 verdict'], ['stats', 'Statistics'], ['nums', 'The world in numbers'], ['story', 'Your story'], ['ach', 'Achievements' + (fresh.length ? ' (+' + fresh.length + ')' : '')], ['hof', 'Hall of Fame']];
    function body(t) {
      if (t === 'stats') return statsHtml();
      if (t === 'nums') return worldNumbersHtml();
      if (t === 'verdict') return verdictHtml();
      if (t === 'story') return '<p style="margin:0 0 8px;color:var(--mute)">The ' + esc(c.name) + ' from their first city to the end.</p>' + Legacy.storyHtml(E);
      if (t === 'ach') return (fresh.length ? '<p style="margin:0 0 8px"><b style="color:var(--gold)">New this game:</b> ' + fresh.map(function (a) { return esc(a.name); }).join(', ') + '</p>' : '') + Legacy.achHtml(fresh);
      if (t === 'hof') return Legacy.hofHtml(true);
      return '<p style="font-size:18px;margin-top:0">' + esc(why) + '</p><table><thead><tr><th>Nation</th><th class="r">Score</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    function render(t) {
      $('mbody').innerHTML = '<div class="tabs">' + tabs.map(function (q) { return '<button class="tab' + (q[0] === t ? ' on' : '') + '" data-gt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' + body(t) +
        '<div class="go"><button class="btn primary" id="goNew">New game</button><button class="btn" id="goReplay">Watch the world\u2019s history</button><button class="btn" data-close>Look at the map</button></div>';
      $('mbody').querySelectorAll('[data-gt]').forEach(function (b) { b.onclick = function () { render(b.dataset.gt); }; });
      if (t === 'stats') bindStats();
      $('goReplay').onclick = function () { openReports('replay'); };
      $('goNew').onclick = function () { closeModal(); backToStart(); };
    }
    showModal(title, ''); render('sum');
    if (fresh.length) toast('Achievement' + (fresh.length > 1 ? 's' : '') + ' earned: ' + fresh.map(function (a) { return a.name; }).join(', ') + '.', 'good');
    try { localStorage.removeItem(SAVE); } catch (e) { }
  }


  /* ---------- quality of life, second round: unit list, reach, replays, pins, finding cities, the cost of war,
     new technologies, history with each nation, speed, filters ---------- */
  function prefGet(k, def) { try { var v = localStorage.getItem('con.' + k); return v == null ? def : v; } catch (e) { return def; } }
  function prefSet(k, v) { try { localStorage.setItem('con.' + k, v); } catch (e) { } }
  var reachFor = null, replayBusy = false, autoEndArmed = false;

  /* units: one table of everything you command */
  function unitName(u) { return u.nick ? u.nick + ' (' + E.corpsName(u) + ')' : E.corpsName(u); }
  function unitStatus(u) {
    return u.heal ? 'Healing' : u.guard ? 'On guard' : u.explore ? 'Exploring' : u.roadTo ? 'Road to ' + ((E.cityById(u.roadTo) || {}).name || '?') : u.sentry ? 'Sentry' : u.auto ? 'Automated' : u.job ? R.IMPROVE[u.job].name + ' (' + E.jobLeft(u) + ')' :
      u.on ? 'Aboard' : u.fort ? 'Fortified' : u.path && u.path.length ? 'Marching' : needsOrders(u) ? 'Needs orders' : u.mv > 0 ? 'Ready' : 'Done';
  }
  function openUnits(filter) {
    filter = filter || 'all';
    var all = E.unitsOf(me).slice(), cities = E.citiesOf(me);
    function near(u) { var b = null, bd = 99; cities.forEach(function (c) { var d = E.dist(c.x, c.y, u.x, u.y); if (d < bd) { bd = d; b = c; } }); return b ? (bd === 0 ? 'in ' + b.name : bd + ' from ' + b.name) : '\u2014'; }
    var F = {
      all: ['All', function () { return true; }],
      idle: ['Need orders', function (u) { return needsOrders(u); }],
      fort: ['Fortified', function (u) { return u.fort || u.guard || u.sentry; }],
      hurt: ['Wounded', function (u) { return u.hp < 10; }],
      up: ['Can upgrade', function (u) { return !!E.upgradeOf(u); }],
      mil: ['Military', function (u) { return E.isMil(u); }],
      civ: ['Civilian', function (u) { return !E.isMil(u); }]
    };
    var list = all.filter(F[filter][1]).sort(function (a, b) { return E.unitClass(a.type).localeCompare(E.unitClass(b.type)) || U[a.type].name.localeCompare(U[b.type].name); });
    var h = '<div class="seg" id="uFilt" style="margin-bottom:10px">' + Object.keys(F).map(function (k) { return '<button data-f="' + k + '"' + (k === filter ? ' class="on"' : '') + '>' + F[k][0] + ' (' + all.filter(F[k][1]).length + ')</button>'; }).join('') + '</div>';
    var upTypes = {};
    all.forEach(function (u) { var to = E.upgradeOf(u); if (to && !E.canUpgrade(u)) { var k = u.type; upTypes[k] = upTypes[k] || { to: to, n: 0, cost: 0 }; upTypes[k].n++; upTypes[k].cost += E.upgradeCost(u); } });
    var mergeable = all.filter(function (u) { return E.isMil(u) && !E.corpsMate(u).err; }).length;
    var ups = Object.keys(upTypes);
    if (mergeable) h += '<div class="go" style="margin:0 0 10px"><button class="btn" id="uMerge" title="Every pair of the same unit type standing together joins into a corps, and a corps with a third into an army">Form corps and armies wherever possible (' + mergeable + ' units can join)</button></div>';
    if (ups.length) h += '<div class="go" style="margin:0 0 10px">' + ups.map(function (k) { var q = upTypes[k]; return '<button class="btn" data-upall="' + k + '" title="Every ' + esc(U[k].name) + ' standing in one of your cities"' + (q.cost > myCiv().gold ? ' disabled' : '') + '>Upgrade ' + q.n + ' ' + esc(U[k].name) + ' to ' + esc(U[q.to].name) + ' (' + q.cost + ' gold)</button>'; }).join('') + '</div>';
    h += '<div class="scroll"><table><thead><tr><th>Unit</th><th>Class</th><th>Where</th><th class="r">Health</th><th class="r">Moves</th><th>Promotions</th><th>Orders</th></tr></thead><tbody>' +
      (list.length ? list.map(function (u) {
        var pr = (u.pr || []).map(function (p) { return R.PROMOS[p].name; }).join(', ');
        return '<tr data-unit="' + u.id + '" style="cursor:pointer"><td><b>' + esc(unitName(u)) + '</b>' + (u.vet ? ' \u2605' : '') + '</td><td style="text-transform:capitalize;color:var(--mute)">' + E.unitClass(u.type) + '</td><td>' + esc(near(u)) + '</td>' +
          '<td class="r num" style="color:' + (u.hp < 4 ? '#ff8a70' : u.hp < 10 ? '#f0c060' : 'inherit') + '">' + u.hp + '/10</td><td class="r num">' + fmtMv(u.mv) + '/' + U[u.type].m + '</td><td style="font-size:13px;color:var(--gold)">' + esc(pr) + '</td><td>' + esc(unitStatus(u)) + '</td></tr>';
      }).join('') : '<tr><td colspan="7" style="color:var(--mute)">No units here.</td></tr>') + '</tbody></table></div>';
    showModal('Units (' + all.length + ')', h);
    $('mbody').querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { openUnits(b.dataset.f); }; });
    $('mbody').querySelectorAll('[data-unit]').forEach(function (r) { r.onclick = function () { var u = E.unitById(+r.dataset.unit); closeModal(); if (u) { select(u); centerOn(u.x, u.y); } }; });
    if ($('uMerge')) $('uMerge').onclick = function () {
      var n = 0, guard = 0;
      for (var again = true; again && guard < 200; guard++) {
        again = false;
        E.unitsOf(me).slice().sort(function (a, b) { return (b.corps | 0) - (a.corps | 0); }).forEach(function (u) { if (E.unitById(u.id) && E.isMil(u) && !E.corpsMate(u).err) { var r0 = E.formCorps(u); if (!r0.err) { n++; again = true; } } });
      }
      if (n) { Sound.play('promote'); toast(n + ' corps and armies formed.', 'good'); } dirty = true; openUnits(filter);
    };
    $('mbody').querySelectorAll('[data-upall]').forEach(function (b) { b.onclick = function () {
      var n = 0, spent = 0;
      E.unitsOf(me).filter(function (u) { return u.type === b.dataset.upall && !E.canUpgrade(u); }).forEach(function (u) { if (E.upgradeCost(u) > myCiv().gold) return; var r = E.upgrade(u); if (!r.err) { n++; spent += r.cost; } });
      toast(n + ' unit' + (n === 1 ? '' : 's') + ' upgraded for ' + spent + ' gold.', 'good'); renderTop(); openUnits(filter);
    }; });
  }

  /* hovering a foreign military unit shows where it could go and strike next turn */
  function updateReach(t) {
    var id = null;
    if (t && E.inb(t[0], t[1]) && vis && vis[idx(t[0], t[1])]) {
      var foe = E.unitsAt(t[0], t[1]).filter(function (v) { return v.civ !== me && !v.on && U[v.type].a > 0; })[0];
      if (foe) id = foe.id;
    }
    if ((reachFor && reachFor.id) === id) return;
    reachFor = id ? { id: id, data: E.enemyReach(E.unitById(id)) } : null;
  }

  /* the moves of foreign units you could see, played back at the start of your turn */
  function startRecording() { if (!E.S) return; E.S.recMoves = prefGet('replay', 'on') === 'on' && prefGet('speed', 'normal') !== 'instant'; E.S.units.forEach(function (u) { delete u.trail; }); }
  function playReplay() {
    var S = E.S; S.recMoves = false;
    var on = prefGet('replay', 'on') === 'on' && prefGet('speed', 'normal') !== 'instant';
    var seen = S.units.filter(function (u) { return u.trail && u.trail.length > 1 && u.trail.some(function (p) { return vis && vis[idx(p[0], p[1])]; }); });
    if (on) {
      var per = prefGet('speed', 'normal') === 'fast' ? 110 : 220;
      seen.slice(0, 40).forEach(function (u) { Render.animPath(u.id, u.trail, per * (u.trail.length - 1)); });
      if (seen.length) dirty = true;
    }
    S.units.forEach(function (u) { delete u.trail; });
  }

  /* map pins */
  function pinAt(x, y) {
    if (!E.inb(x, y)) return;
    var c = E.canon(x, y), old = E.pins(me).filter(function (p) { return p.x === c[0] && p.y === c[1]; })[0];
    showModal(old ? 'Edit map pin' : 'New map pin', '<p style="margin-top:0;font-size:14.5px;color:var(--mute)">A note for yourself on this tile. Only you can see it.</p><input id="pinTxt" maxlength="60" style="width:100%;font-size:16px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" value="' + esc(old ? old.text : '') + '" placeholder="e.g. Invade here, Good city site">' +
      '<div class="go"><button class="btn primary" id="pinOk">Save pin</button>' + (old ? '<button class="btn" id="pinDel">Remove</button>' : '') + '<button class="btn" data-close>Cancel</button></div>');
    var inp = $('pinTxt'); inp.focus(); inp.onkeydown = function (e) { if (e.key === 'Enter') $('pinOk').click(); e.stopPropagation(); };
    $('pinOk').onclick = function () { var v = inp.value.trim(); if (!v) { E.removePin(me, x, y); } else E.addPin(me, x, y, v); closeModal(); dirty = true; };
    if ($('pinDel')) $('pinDel').onclick = function () { E.removePin(me, x, y); closeModal(); dirty = true; };
  }
  function openPins() {
    var l = E.pins(me);
    showModal('Map pins', (l.length ? l.map(function (p, i) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>\u{1F4CD} <b>' + esc(p.text) + '</b> <span style="color:var(--mute);font-size:13px">(placed ' + esc(E.yearOf(p.t)) + ')</span></span><span><button class="btn" data-pgo="' + i + '" style="min-height:30px">Go</button> <button class="btn" data-pdel="' + i + '" style="min-height:30px">Remove</button></span></div>'; }).join('') :
      '<p style="color:var(--mute)">No pins yet. Point at a tile and press <b>Shift P</b> to pin a note there.</p>'));
    $('mbody').querySelectorAll('[data-pgo]').forEach(function (b) { b.onclick = function () { var p = l[+b.dataset.pgo]; closeModal(); centerOn(p.x, p.y); }; });
    $('mbody').querySelectorAll('[data-pdel]').forEach(function (b) { b.onclick = function () { var p = l[+b.dataset.pdel]; E.removePin(me, p.x, p.y); dirty = true; openPins(); }; });
  }

  /* find a city by name (Ctrl F) */
  /* Find anything (Ctrl+F): cities, your units, wonders, natural wonders, resources, regions and battles you know of */
  function findEntries() {
    var S = E.S, cv = myCiv(), ex = cv.explored, seen = function (x, y) { return !ex || ex[idx(x, y)]; }, out = [];
    S.cities.forEach(function (c) {
      if (c.civ !== me && !seen(c.x, c.y)) return;
      var o = E.civ(c.civ);
      out.push({ k: 'City', n: c.name, sub: c.civ === me ? 'your city, size ' + c.size : (o.cs ? 'city-state' : 'the ' + o.name) + ', size ' + c.size, x: c.x, y: c.y, c: c, rank: c.civ === me ? 0 : 1 });
    });
    E.unitsOf(me).forEach(function (u) {
      out.push({ k: 'Unit', n: unitName(u), sub: 'yours, ' + u.hp + '/10 health', x: u.x, y: u.y, u: u, rank: 2, alt: U[u.type].name });
    });
    Object.keys(S.wonders || {}).forEach(function (w) {
      var c = S.wonders[w] != null && S.wonders[w] >= 0 ? E.cityById(S.wonders[w]) : null; if (!c || (c.civ !== me && !seen(c.x, c.y))) return;
      out.push({ k: 'Wonder', n: B[w].name, sub: 'in ' + c.name, x: c.x, y: c.y, rank: 3 });
    });
    var res = {};
    for (var i = 0; i < S.tiles.length; i++) {
      var t = S.tiles[i], x = E.xOf(i), y = E.yOf(i);
      if (t.nw && seen(x, y)) out.push({ k: 'Natural wonder', n: (R.NATURAL[t.nw] ? R.NATURAL[t.nw].name : t.nw), sub: '', x: x, y: y, rank: 3 });
      if (t.sp && seen(x, y) && R.SPECIALS[t.sp] && (!R.SPECIALS[t.sp].reveal || cv.techs[R.SPECIALS[t.sp].reveal])) {
        var key = t.sp, own = E.tileOwner(x, y);
        (res[key] = res[key] || []).push({ x: x, y: y, own: own });
      }
    }
    Object.keys(res).forEach(function (k) {
      var l = res[k], mine = l.filter(function (q) { return q.own === me; });
      var free = l.filter(function (q) { return q.own < 0; });
      var pick = (mine[0] || free[0] || l[0]);
      out.push({ k: 'Resource', n: R.SPECIALS[k].name, sub: l.length + ' known' + (mine.length ? ', ' + mine.length + ' in your land' : '') + (free.length ? ', ' + free.length + ' unclaimed' : ''), x: pick.x, y: pick.y, rank: 4, list: l });
    });
    (S.regions || []).forEach(function (rg) { var x = E.xOf(rg.i), y = E.yOf(rg.i); if (seen(x, y)) out.push({ k: 'Region', n: rg.n, sub: rg.k, x: x, y: y, rank: 5 }); });
    (S.famous || []).forEach(function (f) { if (seen(f.x, f.y)) out.push({ k: 'Battle', n: f.name, sub: E.yearOf(f.t0), x: f.x, y: f.y, f: f, rank: 5 }); });
    return out;
  }
  var FIND_COL = { City: 'var(--gold)', Unit: 'var(--acc2)', Wonder: '#e6b85a', 'Natural wonder': '#8fd18a', Resource: '#c9a8ff', Region: '#9ab8c8', Battle: '#ff9f80' };
  function openFind() {
    var all = findEntries(), cycle = {};
    showModal('Find', '<input id="fcTxt" style="width:100%;font-size:17px;padding:9px 11px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" placeholder="A city, unit, wonder, resource, region or battle\u2026" autocomplete="off">' +
      '<div id="fcKinds" class="seg" style="margin:8px 0 6px"></div><div id="fcList" style="max-height:52vh;overflow:auto;margin-top:4px"></div>' +
      '<p style="font-size:12.5px;color:var(--mute);margin:8px 0 0">\u2191 \u2193 to choose, Enter to go. A resource found more than once: Enter again to go to the next.</p>');
    var inp = $('fcTxt'), pick = 0, cur = [], kind = '';
    var kinds = ['', 'City', 'Unit', 'Wonder', 'Resource', 'Region', 'Battle'];
    function draw() {
      var q = inp.value.trim().toLowerCase();
      $('fcKinds').innerHTML = kinds.map(function (k) { return '<button data-fk="' + k + '"' + (k === kind ? ' class="on"' : '') + '>' + (k || 'All') + '</button>'; }).join('');
      $('fcKinds').querySelectorAll('[data-fk]').forEach(function (b) { b.onclick = function () { kind = b.dataset.fk; pick = 0; draw(); inp.focus(); }; });
      cur = all.filter(function (r) { return (!kind || r.k === kind || (kind === 'Wonder' && r.k === 'Natural wonder')) && (!q || r.n.toLowerCase().indexOf(q) >= 0 || (r.alt && r.alt.toLowerCase().indexOf(q) >= 0)); })
        .sort(function (a, b) { var as = q && a.n.toLowerCase().indexOf(q) === 0 ? 0 : 1, bs = q && b.n.toLowerCase().indexOf(q) === 0 ? 0 : 1; return as - bs || a.rank - b.rank || a.n.localeCompare(b.n); }).slice(0, 80);
      pick = Math.min(pick, Math.max(0, cur.length - 1));
      $('fcList').innerHTML = cur.length ? cur.map(function (r, i) {
        return '<div class="row" data-fc="' + i + '" style="padding:6px 8px;border-radius:8px;cursor:pointer;gap:10px;' + (i === pick ? 'background:rgba(255,211,77,.14)' : '') + '"><span><b style="color:' + (FIND_COL[r.k] || 'inherit') + ';font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;display:inline-block;min-width:92px">' + r.k + '</b><b>' + esc(r.n) + '</b></span><span style="color:var(--mute);font-size:13px">' + esc(r.sub || '') + '</span></div>';
      }).join('') : '<p style="color:var(--mute)">Nothing you know of matches.</p>';
      $('fcList').querySelectorAll('[data-fc]').forEach(function (r) { r.onclick = function () { go(cur[+r.dataset.fc]); }; });
      var on = $('fcList').querySelector('[data-fc="' + pick + '"]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    }
    function go(r) {
      if (!r) return;
      var x = r.x, y = r.y;
      if (r.list && r.list.length > 1) { var n = cycle[r.n] = ((cycle[r.n] == null ? -1 : cycle[r.n]) + 1) % r.list.length; x = r.list[n].x; y = r.list[n].y; }
      closeModal(); centerOn(x, y); info = [x, y]; renderTileInfo([x, y]);
      if (r.u && E.unitById(r.u.id)) select(r.u);
      else if (r.c && r.c.civ === me) openCity(r.c);
      else if (r.f) openBattle(r.f);
    }
    inp.oninput = function () { pick = 0; draw(); };
    inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'ArrowDown') { pick = Math.min(cur.length - 1, pick + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { pick = Math.max(0, pick - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') { e.preventDefault(); go(cur[pick]); } else if (e.key === 'Escape') closeModal(); };
    draw(); inp.focus();
  }

  /* declaring war: say first what it will cost */
  function confirmWar(oid, then) {
    if (E.worldTruce() && E.isNation(E.civ(oid))) { showModal('The world stands together', '<p style="font-size:16px;margin-top:0">' + (E.alienTruce() ? 'While the Visitors\u2019 ship stands on Earth' : 'While the world faces this common enemy') + ', no nation can make war on another.</p><div class="go"><button class="btn primary" data-close>Understood</button></div>'); return; }
    var o = E.civ(oid), lines = E.warCost(me, oid);
    showModal('Declare war on the ' + o.name + '?', '<p style="font-size:16px;margin-top:0">Before you decide, this is what war will bring:</p><ul style="font-size:15px;line-height:1.55;margin:0 0 6px;padding-left:20px">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      '<div class="go"><button class="btn primary" id="cwYes" style="background:#8a2f22;border-color:#c0503c">Declare war</button><button class="btn" data-close>Not now</button></div>');
    $('cwYes').onclick = function () { closeModal(); E.declareWar(me, oid); E.histAdd(me, oid, 'You declared war on them.', 'war'); flushEvents(); renderTop(); if (then) then(); };
  }

  /* a short card for a new technology, with a way to build what it brings */
  function techCard(t) {
    if (prefGet('techcard', 'on') !== 'on') return;
    var o = E.techInfo(t, me), items = o.units.map(function (u) { return { id: u.id, name: u.name, kind: 'Unit' }; })
      .concat(o.buildings.map(function (b) { return { id: b.id, name: b.name, kind: 'Building' }; }), o.districts.map(function (b) { return { id: b.id, name: b.name, kind: 'District' }; }), o.wonders.map(function (b) { return { id: b.id, name: b.name, kind: 'Wonder' }; }));
    var extra = [];
    if (o.bonus) extra.push('\u2605 ' + o.bonus);
    o.govs.forEach(function (g) { extra.push('Government: ' + g.name); });
    o.improve.forEach(function (p) { extra.push('Workers can build: ' + p.name); });
    o.policies.forEach(function (p) { extra.push('Policy card: ' + p.name); });
    if (o.reveals.length) extra.push('Reveals ' + o.reveals.join(', ') + ' on the map');
    if (!items.length && !extra.length) return;
    modalQueue.push(function () {
      showModal(E.TECH[t].name, '<p style="font-size:16px;margin-top:0;color:var(--mute)">' + esc(o.desc || 'Your scholars have made a discovery.') + '</p>' +
        (items.length ? '<div class="lbl">Now you can build</div>' + items.map(function (it, i) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(it.name) + '</b> <span style="color:var(--mute);font-size:13px">' + it.kind + '</span></span><button class="btn" data-tb="' + i + '" style="min-height:30px">Build\u2026</button></div>'; }).join('') : '') +
        (extra.length ? '<div class="lbl">Also</div>' + extra.map(function (x) { return '<div style="font-size:14.5px;margin:3px 0">' + esc(x) + '</div>'; }).join('') : '') +
        '<label style="display:flex;gap:8px;align-items:center;font-size:13px;color:var(--mute);margin-top:10px"><input type="checkbox" id="tcOff"> Don\u2019t show these cards (Menu brings them back)</label><div class="go"><button class="btn primary" data-close>Continue</button></div>');
      $('tcOff').onchange = function () { prefSet('techcard', this.checked ? 'off' : 'on'); };
      $('mbody').querySelectorAll('[data-tb]').forEach(function (b) { b.onclick = function () { pickCityFor(items[+b.dataset.tb].id); }; });
    });
  }
  /* choose which city should build something */
  function pickCityFor(item) {
    var cs = E.citiesOf(me).filter(function (c) { return E.canBuild(c, item); });
    if (!cs.length) { toast('None of your cities can build ' + E.itemName(item) + ' yet.', 'alert'); return; }
    var rows = cs.map(function (c) { var y = E.cityYield(c), n = Math.max(1, Math.ceil(E.itemCost(item, me, c) / Math.max(1, y.p))); return { c: c, n: n }; }).sort(function (a, b) { return a.n - b.n; });
    showModal('Build ' + E.itemName(item) + ' where?', rows.map(function (r, i) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(r.c.name) + '</b> <span style="color:var(--mute)">about ' + r.n + ' turn' + (r.n === 1 ? '' : 's') + (r.c.build ? ' \u00b7 now building ' + esc(E.itemName(r.c.build)) : '') + '</span></span><span><button class="btn primary" data-pc="' + i + '" style="min-height:30px">Build now</button> <button class="btn" data-pq="' + i + '" style="min-height:30px">Add to queue</button></span></div>'; }).join(''));
    $('mbody').querySelectorAll('[data-pc]').forEach(function (b) { b.onclick = function () { var c = rows[+b.dataset.pc].c; E.setBuild(c, item); closeModal(); toast(c.name + ' is building ' + E.itemName(item) + '.', 'good'); }; });
    $('mbody').querySelectorAll('[data-pq]').forEach(function (b) { b.onclick = function () { var c = rows[+b.dataset.pq].c; c.queue = (c.queue || []).concat([item]); closeModal(); toast(E.itemName(item) + ' is queued in ' + c.name + '.', 'good'); }; });
  }

  /* the story between you and another nation */
  function historyHtml(o) {
    var l = E.histOf(me, o.id).slice(-40).reverse();
    if (!l.length) return '<p style="color:var(--mute);font-size:14px">Nothing has passed between you yet.</p>';
    var col = { war: '#ff8a70', grievance: '#f0b050', peace: '#9fd468', alliance: '#7fb8e8', deal: '#e6c35c' };
    return '<div class="scroll" style="max-height:260px">' + l.map(function (h) { return '<div style="display:flex;gap:10px;font-size:14px;padding:3px 0;border-bottom:1px solid var(--line)"><span style="flex:0 0 74px;color:var(--mute)">' + esc(E.yearOf(h.t)) + '</span><span style="color:' + (col[h.k] || 'inherit') + '">' + esc(h.x) + '</span></div>'; }).join('') + '</div>';
  }

  /* caravans: every route they could open, best first */
  function openRoutes(u) {
    var l = E.routeOptions(u), home = E.cityById(u.home);
    showModal('Trade routes from ' + (home ? home.name : 'home'), '<p style="margin-top:0;font-size:14px;color:var(--mute)">Trade each turn for both cities, and gold and science when the route opens. Foreign and overseas cities pay more.</p><div class="scroll"><table><thead><tr><th>City</th><th class="r">Trade a turn</th><th class="r">On arrival</th><th class="r">Distance</th><th></th></tr></thead><tbody>' +
      (l.length ? l.map(function (r, i) { var o = E.civ(r.city.civ); return '<tr><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(r.city.name) + '</b>' + (r.foreign ? ' <span style="color:var(--mute)">(' + esc(o.name) + ')</span>' : '') + (r.sea ? ' <span title="Across the sea">\u2693</span>' : '') + '</td><td class="r num">+' + r.value + '</td><td class="r num">' + r.bonus + '</td><td class="r num">' + r.dist + '</td><td>' + (r.why ? '<span style="font-size:12.5px;color:var(--mute)">' + esc(r.why) + '</span>' : '<button class="btn primary" data-rgo="' + i + '" style="min-height:30px">Go</button>') + '</td></tr>'; }).join('') : '<tr><td colspan="5" style="color:var(--mute)">No city you know of to trade with yet.</td></tr>') + '</tbody></table></div>');
    $('mbody').querySelectorAll('[data-rgo]').forEach(function (b) { b.onclick = function () { var c = l[+b.dataset.rgo].city; closeModal(); select(u); moveSel(c.x, c.y); }; });
  }
  /* workers: a road all the way to a city */
  function pickRoadTo(u) {
    var cs = E.citiesOf(me).filter(function (c) { return c.x !== u.x || c.y !== u.y; }).sort(function (a, b) { return E.dist(a.x, a.y, u.x, u.y) - E.dist(b.x, b.y, u.x, u.y); });
    if (!cs.length) { toast('You need another city to build a road to.', 'alert'); return; }
    showModal('Build a road to\u2026', cs.map(function (c, i) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(c.name) + '</b> <span style="color:var(--mute)">' + E.dist(c.x, c.y, u.x, u.y) + ' tiles</span></span><button class="btn primary" data-rt="' + i + '" style="min-height:30px">Choose</button></div>'; }).join(''));
    $('mbody').querySelectorAll('[data-rt]').forEach(function (b) { b.onclick = function () {
      var c = cs[+b.dataset.rt]; closeModal(); u.roadTo = c.id; u.auto = 0; u.path = null;
      var r = E.roadToStep(u); if (r === 'blocked') toast('No way for the worker to reach ' + c.name + '.', 'alert'); else toast('The worker will lay a road to ' + c.name + ', a tile at a time.', 'good');
      updateVis(); afterAction();
    }; });
  }
  function runRoadWorkers() { E.unitsOf(me).slice().forEach(function (u) { if (u.roadTo && E.unitById(u.id) && !u.job) { var dest = E.cityById(u.roadTo), r = E.roadToStep(u); if (r === 'done') toast('The road to ' + (dest ? dest.name : 'the city') + ' is finished.', 'good', { x: u.x, y: u.y }); if (r === 'blocked') toast('A worker could not reach the end of its road.', 'alert', { x: u.x, y: u.y }); } }); }

  /* rename a city or a unit */
  function renameThing(kind, obj, after) {
    var cur = kind === 'city' ? obj.name : (obj.nick || '');
    showModal(kind === 'city' ? 'Rename ' + obj.name : 'Name this ' + U[obj.type].name, '<input id="rnTxt" maxlength="28" style="width:100%;font-size:17px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" value="' + esc(cur) + '"' + (kind === 'unit' ? ' placeholder="e.g. The Iron Legion"' : '') + '><div class="go"><button class="btn primary" id="rnOk">Save</button><button class="btn" data-close>Cancel</button></div>');
    var inp = $('rnTxt'); inp.focus(); inp.select(); inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') $('rnOk').click(); };
    $('rnOk').onclick = function () { var v = inp.value.trim().slice(0, 28); if (kind === 'city') { if (v) obj.name = v; } else obj.nick = v || undefined; closeModal(); dirty = true; renderPanel(); if (after) after(); };
  }

  /* the golden / dark age meter in the top bar */
  function ageMeter(c) {
    var th = E.ageThresh(c), es = c.es || 0, max = Math.max(th.golden + 4, es + 1), w = 64;
    var col = es >= th.golden ? '#ffd34d' : es >= th.dark ? '#c9c4b5' : '#8a7ac8';
    return '<span class="agemeter" title="Era score ' + es + ': a Dark Age below ' + th.dark + ', a Golden Age at ' + th.golden + ' or more." style="display:inline-block;vertical-align:middle;width:' + w + 'px;height:6px;margin-left:6px;border-radius:3px;background:#2a2f2c;position:relative;overflow:hidden">' +
      '<span style="position:absolute;left:0;top:0;bottom:0;width:' + Math.min(100, es / max * 100) + '%;background:' + col + '"></span>' +
      '<span style="position:absolute;top:0;bottom:0;width:1px;left:' + th.dark / max * 100 + '%;background:#8a7ac8"></span><span style="position:absolute;top:0;bottom:0;width:1px;left:' + th.golden / max * 100 + '%;background:#ffd34d"></span></span>';
  }

  /* if nothing needs orders, end the turn on its own (when chosen in the Menu) */
  function maybeAutoEnd() {
    if (prefGet('autoend', 'off') !== 'on' || !started || modalOpen || inputLock || E.S.over || modalQueue.length) return;
    if (E.unitsOf(me).some(needsOrders) || idleCities().length) return;
    setTimeout(function () { if (!modalOpen && !inputLock && !E.unitsOf(me).some(needsOrders)) { toast('Nothing needs orders: ending the turn.'); endTurn(); } }, 700);
  }

  /* animation speed, flat map and grid, from the Menu (kept in this browser) */
  function applySpeed() { var sp = prefGet('speed', 'normal'); Render.setSpeed(sp === 'instant' ? 0 : sp === 'fast' ? 0.5 : 1); }
  applySpeed(); Render.setFlat(prefGet('flat', 'off') === 'on'); Render.setGrid(prefGet('grid', 'off') === 'on'); Render.setRealms(prefGet('realms', 'on') === 'on');

  /* ---------- watching a past game from the Hall of Fame ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-hofrp]'); if (!b) return;
    e.preventDefault(); openHofReplay(b.dataset.hofrp);
  });
  function openHofReplay(rid) {
    var d = Legacy.replayOf(rid); if (!d) { toast('That replay is no longer kept.', 'alert'); return; }
    var band = d.band, cell = band ? Math.max(4, Math.min(24, Math.floor(860 / (d.w + 0.5)), Math.floor(470 * 4 / d.h))) : Math.max(2, Math.min(8, Math.floor(860 / d.w), Math.floor(470 / d.h))), chh = band ? cell / 4 : cell;
    showModal('Replay', '<div class="row" style="margin-bottom:8px"><b id="hrYear" style="font-size:18px"></b><span><button class="btn" id="hrPlay">Play</button></span></div>' +
      '<canvas id="hrMap" style="max-width:100%;border-radius:8px;background:#070a0e"></canvas><input type="range" id="hrSlide" min="0" value="0" style="width:100%"><p id="hrNews" style="min-height:2.6em;font-size:14px;color:var(--mute)"></p>' +
      '<div class="go"><button class="btn" id="hrBack">Back to the Hall of Fame</button><button class="btn" id="hrVideo">Save as video</button></div>', function () { clearInterval(timer); });
    var cvs = $('hrMap'), x = cvs.getContext('2d'), sl = $('hrSlide'), timer = 0;
    cvs.width = Math.ceil(band ? (d.w + 0.5) * cell : d.w * cell); cvs.height = Math.ceil(d.h * chh); sl.max = d.snaps.length - 1;
    function frame(i) {
      var sn = d.snaps[i], m = E.unRLE(sn[1], d.w * d.h);
      for (var k = 0; k < m.length; k++) {
        var ch = m[k], rk = (k / d.w) | 0, X = band ? ((k % d.w) + (rk & 1) * 0.5) * cell : (k % d.w) * cell, Y = rk * chh;
        x.fillStyle = ch === '.' ? '#123247' : ch === '-' ? '#4c5b45' : d.cols[E.snapId(ch)] || '#888';
        x.fillRect(X, Y, cell, band ? chh + 0.5 : cell);
        if (ch !== '.' && ch !== '-' && E.snapCity(ch)) { x.fillStyle = '#fff'; x.fillRect(X + cell * 0.2 - 1, Y + (band ? 0 : cell * 0.2) - 1, cell * 0.6 + 2, (band ? chh : cell * 0.6) + 2); }
      }
      $('hrYear').textContent = sn[2] || ('Turn ' + sn[0]);
      var prev = i ? d.snaps[i - 1][0] : 0, news = d.news.filter(function (n) { return n[0] > prev && n[0] <= sn[0]; });
      if (news.length) $('hrNews').textContent = news.map(function (n) { return n[1]; }).join('  \u00b7  ');
    }
    frame(0);
    sl.oninput = function () { clearInterval(timer); timer = 0; $('hrPlay').textContent = 'Play'; frame(+sl.value); };
    $('hrPlay').onclick = function () {
      if (timer) { clearInterval(timer); timer = 0; this.textContent = 'Play'; return; }
      var btn = this; btn.textContent = 'Pause'; if (+sl.value >= d.snaps.length - 1) sl.value = 0;
      timer = setInterval(function () { var v = +sl.value + 1; if (v >= d.snaps.length) { clearInterval(timer); timer = 0; btn.textContent = 'Play'; return; } sl.value = v; frame(v); }, 160);
    };
    $('hrBack').onclick = function () { clearInterval(timer); openHall('hof'); };
    $('hrVideo').onclick = function () {
      clearInterval(timer); timer = 0;
      recordHistoryVideo({ title: d.title || 'A game of Chronicle of Nations', file: d.title || 'Chronicle of Nations history', w: d.w, h: d.h, band: band, cols: d.cols, news: d.news,
        snaps: d.snaps.map(function (sn) { return { t: sn[0], m: E.unRLE(sn[1], d.w * d.h), year: sn[2] || ('Turn ' + sn[0]) }; }) });
    };
  }

  /* ---------- hints for the later systems ----------
     Once the tutorial is over, a short hint appears in the advisor card the first time each bigger system
     matters in a game: religion, the World Congress, climate, loyalty, districts, trade routes, spies,
     corps and supply, city-states, the space race and the race to victory. Each is shown once per browser
     (Menu \u2192 Advisors and tutorial can bring them back). */
  var HINTS = [
    { id: 'religion', t: 'Religion', x: 'You are gathering faith. At ' + R.RELIGION.pantheon + ' faith you can adopt a pantheon, and later a Great Prophet can found a religion that spreads to other cities and pays you back.', when: function (cv) { return (cv.faith || 0) >= Math.max(5, R.RELIGION.pantheon * 0.6) || (E.S.rels || []).length; }, go: { screen: 'religion' }, pedia: 'religion' },
    { id: 'citystates', t: 'City-states', x: 'You have met a city-state. Send envoys, gifts and caravans to earn influence: as their friend or ally they give you bonuses and their vote in the World Congress.', when: function (cv) { return E.S.civs.some(function (o) { return o.cs && cv.met[o.id]; }); }, pedia: 'citystates' },
    { id: 'routes', t: 'Trade routes', x: 'You can build Caravans. Take one to a city at least ' + R.TRADE.minDist + ' tiles away to open a trade route: trade every turn for both cities, more with other nations. The caravan panel has a Find a route button.', when: function (cv) { return cv.techs.trade; }, pedia: 'routes' },
    { id: 'districts', t: 'Districts', x: 'Districts are specialised quarters on a city\u2019s tiles: a Campus for science, a Theater Square for culture and so on. Choose one from a city\u2019s build list and place it; neighbours like mountains or rivers make it yield more.', when: function (cv) { return cv.techs.writing && E.citiesOf(me).some(function (c) { return c.size >= 3; }); }, pedia: 'districts' },
    { id: 'armies', t: 'Corps and armies', x: 'Two units of the same type on one tile can now join into a corps (+30% strength), and with Leadership three make an army (+55%). Select one and press Form corps.', when: function (cv) { return cv.techs.feudalism; }, pedia: 'armies' },
    { id: 'loyalty', t: 'Loyalty', x: 'One of your cities is losing loyalty: big foreign cities nearby pull at it. Garrisons, governors, happiness and your own nearby cities hold it. At 0 it rebels. The Loyal overlay (8) shows every city.', when: function () { return E.citiesOf(me).some(function (c) { return c.loy != null && c.loy < 70; }); }, overlay: 'loyalty', pedia: 'loyalty' },
    { id: 'spies', t: 'Diplomats and spies', x: 'Diplomats and spies can open embassies, steal technology, sabotage production or stir unrest. Rival agents do the same to you, so a spy at home helps.', when: function () { return E.unitsOf(me).some(function (u) { return U[u.type].kind === 'diplomat'; }); }, pedia: 'espionage' },
    { id: 'congress', t: 'The World Congress', x: 'The nations of the world now meet every few turns to vote on resolutions. Your votes come from your people and your city-state allies. Vote with friends, or bargain for support.', when: function () { return !!E.S.wc; }, pedia: 'congress' },
    { id: 'climate', t: 'Climate', x: 'Industry is warming the world. Each climate stage brings droughts, storms and rising seas that flood coastal lowland. Clean up pollution with Workers and build Mass Transit and Solar Plants to slow it. The Smog overlay (6) shows how far it has gone.', when: function () { return (E.S.cstage || 0) >= 1 || E.S.tiles.some(function (t) { return t.pol && t.own >= 0 && E.cityById(t.own) && E.cityById(t.own).civ === me; }); }, overlay: 'pollution', pedia: 'climate' },
    { id: 'victory', t: 'The race to victory', x: 'Reports \u2192 Victory (Shift W) shows how close every nation is to each kind of win, and what you still need. You will be warned when a rival gets close.', when: function () { return E.S.turn >= 120; }, go: { reports: 'victory' }, pedia: 'victory' },
    { id: 'space', t: 'The space race', x: 'Space Flight lets you build spaceship parts in your best cities. Launch once you have ' + R.SPACE.minS + ' structurals, ' + R.SPACE.minC + ' components and ' + R.SPACE.minM + ' module, then keep your capital safe until it lands.', when: function (cv) { return cv.techs.spaceflight; }, pedia: 'space' }
  ];
  function hintsSeen() { try { return JSON.parse(localStorage.getItem('con.hints') || '{}'); } catch (e) { return {}; } }
  function hintSeen(id) { var s = hintsSeen(); s[id] = 1; try { localStorage.setItem('con.hints', JSON.stringify(s)); } catch (e) { } }
  function resetHints() { try { localStorage.removeItem('con.hints'); localStorage.removeItem('con.explained'); } catch (e) { } }
  /* the first hint that has become relevant and has not been seen */
  function nextHint() {
    if (!started || !E.S || E.S.tutOn || prefGet('hints', 'on') !== 'on') return null;
    var cv = myCiv(), seen = hintsSeen();
    for (var i = 0; i < HINTS.length; i++) { var h = HINTS[i]; if (seen[h.id]) continue; var ok = false; try { ok = h.when(cv); } catch (e) { } if (ok) return h; }
    return null;
  }
  /* draws the hint into the advisor card; returns true if it did */
  function renderHint(box) {
    var h = nextHint(); if (!h) return false;
    box.hidden = false;
    box.innerHTML = '<div class="advhead"><span class="advic" style="background:#2a2a3a;color:#c8b6ff">i</span><b>New: ' + esc(h.t) + '</b><button class="advx" id="hintX" title="Turn hints off (Menu)">\u00d7</button></div>' +
      '<div class="advt">' + esc(h.x) + '</div><div class="advb">' + (h.go || h.overlay ? '<button class="btn" id="hintGo">Show me</button>' : '') + '<button class="btn" id="hintMore">Read more</button><button class="btn primary" id="hintOk">Got it</button></div>';
    $('hintOk').onclick = function () { hintSeen(h.id); renderAdvisor(); };
    $('hintMore').onclick = function () { openPedia('concepts', h.pedia); };
    $('hintX').onclick = function () { prefSet('hints', 'off'); toast('Hints are off. Turn them back on in Menu \u2192 Advisors and tutorial.'); renderAdvisor(); };
    if ($('hintGo')) $('hintGo').onclick = function () { if (h.overlay) setOverlay(h.overlay); else if (h.go.reports) openReports(h.go.reports); else advGo(h.go); };
    return true;
  }

  /* ---------- when something goes wrong ----------
     Any uncaught error shows a small notice (once per kind of error) with a button that downloads the
     save and an error report together, and a button that tries to carry on if a turn got stuck. */
  var errLog = [], errShown = {};
  function noteError(msg, stack) {
    var e = { msg: String(msg || 'Unknown error').slice(0, 400), stack: String(stack || '').slice(0, 2000), at: new Date().toISOString(), turn: E.S ? E.S.turn : null };
    errLog.push(e); if (errLog.length > 20) errLog.shift();
    var key = e.msg.slice(0, 120); if (errShown[key]) return; errShown[key] = 1;
    showErrorBar(e);
  }
  window.addEventListener('error', function (ev) {
    if (!ev.error && /^Script error/.test(ev.message || '')) return;          // a browser extension, not the game
    if (ev.target && ev.target !== window && (ev.target.src || ev.target.href)) return;   // a missing file (fonts, artwork): not a crash
    noteError(ev.message, ev.error && ev.error.stack);
  }, true);
  window.addEventListener('unhandledrejection', function (ev) { var r = ev.reason; noteError(r && r.message || r, r && r.stack); });
  function showErrorBar(e) {
    var bar = $('errBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'errBar'; document.body.appendChild(bar); }
    bar.hidden = false;
    bar.innerHTML = '<b>Something went wrong.</b> <span>' + esc(e.msg) + '</span><div class="go" style="margin:8px 0 0">' +
      '<button class="btn primary" id="errDl" title="One file with your game and what went wrong, to send with a bug report">Download save and error report</button>' +
      (inputLock || !$('busy').hidden ? '<button class="btn" id="errGo" title="Unlock the controls if the turn got stuck">Try to carry on</button>' : '') +
      '<button class="btn" id="errX">Dismiss</button></div>';
    $('errDl').onclick = downloadReport;
    if ($('errGo')) $('errGo').onclick = function () { inputLock = false; $('busy').hidden = true; bar.hidden = true; if (E.S && started && !E.S.over) startHumanTurn(); };
    $('errX').onclick = function () { bar.hidden = true; };
  }
  function downloadFile(name, text, type) {
    var b = new Blob([text], { type: type || 'application/octet-stream' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function stamp() { var d = new Date(); return d.toISOString().slice(0, 16).replace(/[:T]/g, '-'); }
  function downloadReport() {
    var rep = { game: 'Chronicle of Nations', when: new Date().toISOString(), agent: navigator.userAgent, screen: innerWidth + 'x' + innerHeight + '@' + (window.devicePixelRatio || 1),
      errors: errLog, recent: E.S ? (E.S.log || []).slice(-40).map(function (e) { return [e.turn, e.type, e.text]; }) : [], save: null };
    var done = function (z) { rep.save = z; downloadFile('chronicle-error-report-' + stamp() + '.json', JSON.stringify(rep, null, 1), 'application/json'); toast('Report downloaded. Attach it to a bug report.', 'good'); };
    if (!E.S) { done(null); return; }
    var raw = null; try { raw = E.save(); } catch (err) { rep.saveError = String(err && err.message); }
    if (raw == null) done(null); else pack(raw).then(done, function () { done(raw); });
  }

  /* ---------- saves as files ----------
     A save can be downloaded as a .chron file and loaded again from a file, from the menu or the start
     screen, so games are not tied to one browser. */
  function saveName() { var c = E.S && myCiv(); return 'chronicle-' + (c ? c.name.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + E.yearOf(E.S.turn).replace(/\s+/g, '').toLowerCase() : 'save') + '.chron'; }
  function downloadSave() {
    if (!E.S) return;
    pack(E.save()).then(function (z) { downloadFile(saveName(), JSON.stringify({ chronicle: 1, me: me, data: z }), 'application/octet-stream'); toast('Save downloaded as ' + saveName() + '.', 'good'); });
  }
  /* accepts our file format, an exported save string, or a plain save */
  function loadSaveText(text, done) {
    var me0 = null, data = String(text || '').trim();
    try { var o = JSON.parse(data); if (o && o.chronicle && o.data) { me0 = o.me; data = o.data; } else if (o && o.game === 'Chronicle of Nations' && o.save) { data = o.save; } } catch (e) { }
    unpack(data).then(function (txt) {
      var r = E.load(txt); if (r && r.err) throw new Error(r.err);
      var h = E.S.civs.filter(function (c) { return c.human; })[0];
      me = me0 != null && E.S.civs[me0] ? me0 : h ? h.id : 0; sel = null;
      closeModal(); $('start').hidden = true; enterGame(); startHumanTurn();
      toast('Game loaded: ' + myCiv().name + ', ' + E.yearOf(E.S.turn) + '.', 'good'); if (done) done(true);
    }).catch(function (err) { console.error(err); toast('That file is not a Chronicle of Nations save, or it is damaged.', 'alert'); if (done) done(false); });
  }
  function pickSaveFile() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.chron,.json,.txt,application/json,text/plain';
    inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; if (window.Sound) Sound.init(); var rd = new FileReader(); rd.onload = function () { loadSaveText(rd.result); }; rd.readAsText(f); };
    inp.click();
  }

  /* ---------- accessibility ----------
     A colour-blind-friendly set of nation colours (Okabe-Ito and Paul Tol's palettes), a dash pattern
     for each nation's borders so they can be told apart without colour, and a size setting for the
     interface (the map keeps its own zoom). All kept in this browser. */
  var CB_PAL = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7', '#882255', '#44AA99', '#DDCC77', '#332288', '#BBBBBB', '#AA4499', '#117733', '#EE7733', '#88CCEE'];
  function applyPalette() {
    if (!E.S) return;
    var on = prefGet('cbsafe', 'off') === 'on', n = 0;
    E.S.civs.forEach(function (c) {
      if (c.barb) return;
      if (c.color0 == null) c.color0 = c.color;
      c.color = on ? CB_PAL[n++ % CB_PAL.length] : c.color0;
    });
    Render.setBorderPatterns(prefGet('bpattern', 'off') === 'on');
    Render.setCbSafe(on); document.body.classList.toggle('cbsafe', on);      // yields and overlay scales too
    dirty = miniDirty = true;
  }
  function applyUiSize() {
    var z = +prefGet('uisize', '1') || 1;
    document.documentElement.style.setProperty('--ui', z);
    document.body.classList.toggle('uiz', z !== 1);
  }
  applyUiSize();
  function a11yHtml() {
    return '<div class="lbl">Accessibility</div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mCalm"' + (calmOn() ? ' checked' : '') + '> Calmer effects: no lightning flashes, fireworks or flickering fire' + (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? ' (on, as your system asks for less motion)' : '') + '</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mCb"' + (prefGet('cbsafe', 'off') === 'on' ? ' checked' : '') + '> Colour-blind-friendly colours (nations, yields, and the loyalty and mood overlays)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mBp"' + (prefGet('bpattern', 'off') === 'on' ? ' checked' : '') + '> Patterned borders (each nation\u2019s border line has its own dashes)</label>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Text and interface size <select id="mUi">' + [['0.9', 'Small'], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('uisize', '1') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
  }
  function calmOn() { var v = prefGet('calm', ''); if (v) return v === 'on'; return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  Render.setCalm(calmOn());
  function bindA11y() {
    $('mCalm').onchange = function () { prefSet('calm', this.checked ? 'on' : 'off'); Render.setCalm(this.checked); dirty = true; };
    $('mCb').onchange = function () { prefSet('cbsafe', this.checked ? 'on' : 'off'); applyPalette(); renderTop(); };
    $('mBp').onchange = function () { prefSet('bpattern', this.checked ? 'on' : 'off'); applyPalette(); };
    $('mUi').onchange = function () { prefSet('uisize', this.value); applyUiSize(); };
  }

  /* ---------- launching a nuclear missile: aim, see what it would do, confirm ---------- */
  var nukeAim = null;
  function aimNuke(x, y) {
    var u = nukeAim; if (!u || !E.unitById(u.id)) { nukeAim = null; return; }
    var err = E.canLaunch(u, x, y); if (err) { toast(err, 'bad'); return; }
    var pv = E.nukePreview(u, x, y), names = pv.civs.map(function (id) { return E.civ(id).name; });
    var h = '<p style="font-size:16.5px">Launch the missile at this target?</p><ul style="font-size:15px;line-height:1.6">' +
      '<li>' + pv.units + ' unit' + (pv.units === 1 ? '' : 's') + ' destroyed' + (pv.own ? ', <b style="color:#ff8a70">' + pv.own + ' of them yours</b>' : '') + '</li>' +
      pv.cities.map(function (q) { return '<li>' + esc(q.city.name) + ' loses ' + q.loss + ' of its ' + q.city.size + ' people, and its walls</li>'; }).join('') +
      '<li>Fallout pollutes the land around it, and the climate worsens</li>' +
      (names.length ? '<li>War with the ' + esc(names.join(', ')) + ', and a grievance they will not forget</li>' : '') +
      '<li>Every nation in the world will think far less of you</li></ul>';
    showModal('\u2622 Nuclear launch', h + '<div class="go"><button class="btn" data-close>Call it off</button><button class="btn primary" id="nkGo">Launch</button></div>');
    $('nkGo').onclick = function () {
      nukeAim = null; closeModal();
      var r = E.launchNuke(u, x, y); if (r.err) { toast(r.err, 'bad'); return; }
      Render.nukeFx(x, y); select(null); updateVis(); flushEvents(); renderTop(); dirty = miniDirty = true;
    };
  }

  /* ---------- rules and mods ---------- */
  function rulesTemplate() {
    var t = { name: 'My mod', _help: 'Change any number or text, delete what you do not change, then load this file from Menu \u2192 Rules and mods. New units and buildings can be added too. See README.md, "Mods".', UNITS: {}, BUILDINGS: {}, TECHS: {}, TECH_COST: R.TECH_COST };
    Object.keys(U).forEach(function (k) { var u = U[k]; t.UNITS[k] = { name: u.name, tech: u.tech, cost: u.cost, a: u.a, d: u.d, m: u.m }; if (u.res) t.UNITS[k].res = u.res; });
    Object.keys(B).forEach(function (k) { var b = B[k], o = { name: b.name, tech: b.tech, cost: b.cost }; ['up', 'cult', 'faith', 'calm', 'pm', 'sm', 'gm'].forEach(function (f) { if (b[f] != null) o[f] = b[f]; }); if (b.desc) o.desc = b.desc; t.BUILDINGS[k] = o; });
    R.TECHS.forEach(function (q) { t.TECHS[q.id] = { name: q.name, era: q.era, req: q.req }; });
    ['HAPPY', 'CLIMATE', 'GOLDEN_TURNS', 'MAX_TURNS', 'NUKE'].forEach(function (k) { if (R[k] != null) t[k] = R[k]; });
    return t;
  }
  function openMods() {
    var mods = window.chronicleMods ? chronicleMods() : [], has = false; try { has = !!localStorage.getItem('con.mod'); } catch (e) { }
    var h = '<p style="margin-top:0">A mod changes the game\u2019s numbers and text \u2014 unit strength and cost, buildings, technologies, research speed, climate \u2014 without changing any code. Download the rules as a file, edit it in any text editor, and load it back here. A mod takes effect when the page next loads, and games played with one are marked in the Hall of Fame.</p>';
    h += '<div class="lbl">Active now</div>' + (mods.length ? mods.map(function (m) { return '<div style="margin:4px 0"><b>' + esc(m.name) + '</b>' + (m.notes.length ? '<div style="font-size:13px;color:var(--mute)">' + esc(m.notes.slice(0, 8).join(' ')) + '</div>' : '') + '</div>'; }).join('') : '<p style="color:var(--mute)">None: the standard rules.</p>');
    h += '<div class="go"><button class="btn" id="modTpl">Download the rules as a file</button><button class="btn primary" id="modLoad">Load a mod file</button>' + (has ? '<button class="btn" id="modOff">Remove the mod</button>' : '') + '</div><div id="modNote" style="font-size:14px;color:var(--gold)"></div>';
    showModal('Rules and mods', h);
    $('modTpl').onclick = function () { downloadFile('chronicle-rules.json', JSON.stringify(rulesTemplate(), null, 1), 'application/json'); };
    $('modLoad').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return; var rd = new FileReader();
        rd.onload = function () {
          var m; try { m = JSON.parse(rd.result); } catch (e) { $('modNote').textContent = 'That file is not valid JSON: ' + e.message; return; }
          if (!m || typeof m !== 'object' || Array.isArray(m)) { $('modNote').textContent = 'A mod file must hold one { ... } object.'; return; }
          if (!m.name) m.name = f.name.replace(/\.json$/i, '');
          try { localStorage.setItem('con.mod', JSON.stringify(m)); } catch (e) { $('modNote').textContent = 'Could not keep the mod in this browser.'; return; }
          $('modNote').innerHTML = '\u201c' + esc(m.name) + '\u201d is ready. <button class="btn" id="modReload">Reload now to use it</button> (save your game first)';
          $('modReload').onclick = function () { location.reload(); };
        };
        rd.readAsText(f);
      };
      inp.click();
    };
    if ($('modOff')) $('modOff').onclick = function () { try { localStorage.removeItem('con.mod'); } catch (e) { } $('modNote').innerHTML = 'Removed. <button class="btn" id="modReload">Reload now</button>'; $('modReload').onclick = function () { location.reload(); }; };
  }

  /* ---------- first visits: a short note the first time each screen opens ---------- */
  var EXPLAIN = {
    city: 'This is one of your cities. Food grows it, shields build what is in the queue, and trade becomes science, gold and luxuries. Citizens work the tiles around it: click a tile on the map picture to move a worker there. Shift-click items to line them up in the queue, and use , and . to move between cities.',
    Research: 'Choose what your scholars study next. The turns shown depend on your science, which comes from trade (set the science rate in the top bar). The Tech tree shows every discovery and what it leads to.',
    'Tech tree': 'Every technology and what it unlocks. Click one to research towards it: the steps on the way are chosen for you.',
    Nations: 'Every nation you have met: how they feel about you and why, your treaties, and their strength. Talk to a leader to trade, make alliances or ask for peace.',
    Talks: 'Offer and ask for technology, resources, gold and world maps. "What would they accept?" finds a deal they will take. Leaders remember how you treat them: the history at the bottom shows what happened between you.',
    'Government and policies': 'Your government sets how far you can push science, how happy your people are at war and how much each city can grow. Policy cards in the slots give extra bonuses; you can rearrange them every few turns.',
    Religion: 'Faith comes from temples and holy places. With enough you can adopt a pantheon, and a Great Prophet can found a religion that spreads from city to city and brings you faith and culture.',
    Reports: 'How you compare with the world. The Victory tab shows how close every nation is to winning and what you still need.',
    Cities: 'All your cities at a glance. Click one to open it, or tick several and set what they build together.',
    'The World Congress': 'The nations vote on resolutions that change the rules for everyone. Your votes come from your people and the city-states that are your allies.'
  };
  function explainHtml(key) {
    var seen = {}; try { seen = JSON.parse(localStorage.getItem('con.explained') || '{}'); } catch (e) { }
    if (!EXPLAIN[key] || seen[key] || prefGet('hints', 'on') !== 'on') return '';
    return '<div class="explain" style="display:flex;gap:12px;align-items:flex-start;background:rgba(120,140,220,.12);border:1px solid rgba(160,170,255,.35);border-radius:10px;padding:9px 12px;margin:0 0 12px;font-size:14.5px"><span style="color:#c8b6ff;font-weight:800">i</span><span style="flex:1">' + esc(EXPLAIN[key]) + '</span><button class="btn" data-explain-ok="' + esc(key) + '" style="min-height:28px;padding:0 10px">Got it</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-explain-ok]'); if (!b) return;
    var seen = {}; try { seen = JSON.parse(localStorage.getItem('con.explained') || '{}'); } catch (er) { }
    seen[b.dataset.explainOk] = 1; try { localStorage.setItem('con.explained', JSON.stringify(seen)); } catch (er) { }
    var box = b.closest('.explain'); if (box) box.remove();
  });

  /* ---------- history graphs and the end-of-game statistics ---------- */
  var METRICS = [['s', 'Score'], ['p', 'Population'], ['r', 'Technologies'], ['m', 'Military'], ['c', 'Culture'], ['n', 'Cities'], ['g', 'Gold']];
  var histMetric = 's';
  function metricBar(id) {
    return '<div class="seg" id="' + id + '" style="margin:0 0 8px">' + METRICS.map(function (m) { return '<button data-hm="' + m[0] + '"' + (m[0] === histMetric ? ' class="on"' : '') + '>' + m[1] + '</button>'; }).join('') + '</div>';
  }
  function bindMetricBar(id, redraw) {
    $(id).querySelectorAll('[data-hm]').forEach(function (b) { b.onclick = function () { histMetric = b.dataset.hm; $(id).querySelectorAll('[data-hm]').forEach(function (q) { q.classList.toggle('on', q === b); }); redraw(); }; });
  }
  /* draws one measure for every nation (those met, or all once the game is over) */
  function drawHistory(cv0, legend, key) {
    var S = E.S, c = myCiv(), x = cv0.getContext('2d'), hist = (S.hist || []).filter(function (h) { return h[key]; }), W = cv0.width, H = cv0.height, pad = [86, 30, 30, 50];
    x.clearRect(0, 0, W, H); x.font = '22px Alegreya Sans, sans-serif'; x.fillStyle = '#9aa59c';
    if (hist.length < 2) { x.fillText(key === 's' || key === 'p' ? 'Come back in a few turns: the graph fills in as history unfolds.' : 'This measure is recorded from this version on: come back in a few turns.', 60, H / 2); legend.innerHTML = ''; return; }
    var show = S.civs.filter(function (k) { return E.isNation(k) && (k.id === me || c.met[k.id] || S.over); });
    var maxV = 1; hist.forEach(function (hh) { show.forEach(function (k) { maxV = Math.max(maxV, hh[key][k.id] || 0); }); });
    var t0 = hist[0].t, t1 = hist[hist.length - 1].t;
    function px(t) { return pad[0] + (t - t0) / Math.max(1, t1 - t0) * (W - pad[0] - pad[1]); }
    function py(v) { return H - pad[3] - v / maxV * (H - pad[2] - pad[3]); }
    x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
    for (var g = 0; g <= 4; g++) { var gy = py(maxV * g / 4); x.beginPath(); x.moveTo(pad[0], gy); x.lineTo(W - pad[1], gy); x.stroke(); x.fillText(Math.round(maxV * g / 4).toLocaleString(), 8, gy + 7); }
    [t0, Math.round((t0 + t1) / 2), t1].forEach(function (tt) { x.fillText(E.yearOf(tt), px(tt) - 40, H - 12); });
    show.forEach(function (k) {
      x.strokeStyle = k.color; x.lineWidth = k.id === me ? 5 : 2.5; x.globalAlpha = k.id === me ? 1 : 0.85; x.beginPath();
      hist.forEach(function (hh, i) { var v = hh[key][k.id] || 0; if (i) x.lineTo(px(hh.t), py(v)); else x.moveTo(px(hh.t), py(v)); });
      x.stroke(); x.globalAlpha = 1;
    });
    var last = hist[hist.length - 1];
    legend.innerHTML = show.slice().sort(function (a, b) { return (last[key][b.id] || 0) - (last[key][a.id] || 0); }).map(function (k) { return '<span style="margin-right:14px;white-space:nowrap"><span class="sw" style="background:' + k.color + '"></span>' + esc(k.name) + (k.id === me ? ' (you)' : '') + ' <b class="num">' + (last[key][k.id] || 0).toLocaleString() + '</b></span>'; }).join('');
  }
  /* the turning points of your game, read from the recorded history */
  function momentsHtml() {
    var S = E.S, hist = (S.hist || []).filter(function (h) { return h.r; }), n = hist.length;
    if (n < 6) return '<p style="color:var(--mute)">Not enough history was recorded in this game to pick out its turning points.</p>';
    function rank(h, key) { var v = h[key][me] || 0; return 1 + S.civs.filter(function (k) { return E.isNation(k) && k.id !== me && (h[key][k.id] || 0) > v; }).length; }
    var span = Math.max(3, Math.round(n / 12)), bestUp = null, worstDown = null;
    for (var i = span; i < n; i++) {
      var a = hist[i - span], b = hist[i], ds = (b.s[me] || 0) - (a.s[me] || 0), dn = (b.n[me] || 0) - (a.n[me] || 0), dm = (b.m[me] || 0) - (a.m[me] || 0);
      if (!bestUp || ds > bestUp.d) bestUp = { d: ds, a: a, b: b };
      var loss = -dn * 30 - Math.min(0, dm) / 4;
      if (!worstDown || loss > worstDown.d) worstDown = { d: loss, a: a, b: b, dn: dn, dm: dm };
    }
    var topTurns = hist.filter(function (h) { return rank(h, 's') === 1; }).length * 2;
    var peakR = Math.min.apply(null, hist.map(function (h) { return rank(h, 's'); }));
    var firstTech = hist.filter(function (h) { return rank(h, 'r') === 1; })[0];
    var bigM = hist.reduce(function (m, h) { return Math.max(m, h.m[me] || 0); }, 0), bigMh = hist.filter(function (h) { return (h.m[me] || 0) === bigM; })[0];
    var li = [];
    li.push('<b>Best stretch:</b> from ' + E.yearOf(bestUp.a.t) + ' to ' + E.yearOf(bestUp.b.t) + ' your score rose by ' + bestUp.d + ' (rank ' + rank(bestUp.a, 's') + ' \u2192 ' + rank(bestUp.b, 's') + ').');
    if (worstDown && worstDown.d > 0) li.push('<b>Hardest stretch:</b> from ' + E.yearOf(worstDown.a.t) + ' to ' + E.yearOf(worstDown.b.t) + (worstDown.dn < 0 ? ' you lost ' + (-worstDown.dn) + ' cit' + (worstDown.dn === -1 ? 'y' : 'ies') : '') + (worstDown.dn < 0 && worstDown.dm < 0 ? ' and ' : worstDown.dm < 0 ? ' ' : '') + (worstDown.dm < 0 ? 'your military fell by ' + Math.round(-worstDown.dm / Math.max(1, worstDown.a.m[me]) * 100) + '%' : '') + '.');
    else li.push('<b>Hardest stretch:</b> there was none to speak of: you never lost a city or a large part of your army.');
    li.push(topTurns ? '<b>World leader</b> on score for about ' + topTurns + ' turns.' : '<b>Highest score rank:</b> ' + peakR + ' of ' + S.civs.filter(function (k) { return E.isNation(k); }).length + '.');
    if (firstTech) li.push('<b>First led the world in science</b> in ' + E.yearOf(firstTech.t) + '.');
    if (bigMh && bigM) li.push('<b>Army at its strongest</b> in ' + E.yearOf(bigMh.t) + ' (strength ' + bigM.toLocaleString() + ').');
    return '<ul style="font-size:15px;line-height:1.7;margin:4px 0 10px">' + li.map(function (q) { return '<li>' + q + '</li>'; }).join('') + '</ul>';
  }
  function statsHtml() {
    return '<div class="lbl">Turning points</div>' + momentsHtml() + '<div class="lbl">How the nations grew</div>' + metricBar('goMetric') +
      '<canvas id="goGraph" width="1640" height="700" style="width:100%;max-width:820px;height:auto;aspect-ratio:1640/700;background:#151b19;border-radius:10px"></canvas><div id="goLegend" style="font-size:13.5px;margin-top:8px"></div>';
  }
  function bindStats() { var redraw = function () { drawHistory($('goGraph'), $('goLegend'), histMetric); }; bindMetricBar('goMetric', redraw); redraw(); }

  /* ---------- installing as a desktop app ---------- */
  var installEv = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEv = e; var b = $('installBtn'); if (b) b.hidden = false; });
  window.addEventListener('appinstalled', function () { installEv = null; var b = $('installBtn'); if (b) b.hidden = true; toast('Installed. Chronicle of Nations now has its own window and works offline.', 'good'); });
  function installed() { return window.matchMedia && matchMedia('(display-mode: standalone)').matches; }
  function installApp() {
    if (installEv) { installEv.prompt(); installEv.userChoice.then(function () { installEv = null; var b = $('installBtn'); if (b) b.hidden = true; }); return; }
    showModal('Install as an app', '<p>' + (installed() ? 'You are already playing the installed app.' : 'Your browser has not offered to install this page yet. In Chrome or Edge, use the install icon at the right of the address bar (or the browser menu \\u2192 \\u201cInstall Chronicle of Nations\\u201d). In Safari on a Mac, choose File \\u2192 Add to Dock.') + '</p><p style="color:var(--mute);font-size:14px">The app opens in its own window, keeps your saves (they stay in this browser\\u2019s storage) and runs without an internet connection once it has started once.</p><div class="go"><button class="btn primary" data-close>OK</button></div>');
  }

  /* ---------- keyboard: rebinding keys, and a map cursor ----------
     Any lettered shortcut in the Keyboard shortcuts sheet can be moved to another key. A moved key's old key
     then does nothing, unless the two are swapped. Press F2 for a cursor on the map: the arrow keys move it,
     Enter acts on the tile as a click would, and Esc or F2 puts it away. */
  function keyRemap() { try { return JSON.parse(localStorage.getItem('con.keys') || '{}'); } catch (e) { return {}; } }
  function comboOf(e) { var k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toLowerCase() : e.key; return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.shiftKey && k.length === 1 && /[a-z]/.test(k) ? 'Shift+' : '') + k; }
  function comboLabel(c) { return c.replace('Ctrl+', 'Ctrl ').replace('Shift+', 'Shift ').replace(/(^|\s)([a-z])$/, function (m, a, b) { return a + b.toUpperCase(); }); }
  function labelCombo(l) { var m = /^(?:(Shift|Ctrl) )?([A-Z0-9])$/.exec(l); return m ? (m[1] ? m[1] + '+' : '') + m[2].toLowerCase() : null; }
  function remapKey(e) {
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || modalOpen || keyCapture) return keyCapture ? null : e;
    var map = keyRemap(), c = comboOf(e), to = map[c];
    if (to == null) return map['!' + c] ? null : e;
    var m = /^(Ctrl\+)?(Shift\+)?(.+)$/.exec(to), key = m[3] === 'Space' ? ' ' : m[3];
    if (m[2] && key.length === 1) key = key.toUpperCase();
    return { key: key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, shiftKey: !!m[2], ctrlKey: !!m[1], metaKey: false, altKey: false, target: e.target, preventDefault: function () { e.preventDefault(); } };
  }
  var keyCapture = null;
  /* binds the action whose default is `def` to the next key pressed */
  function captureKey(def, done) {
    keyCapture = function (e) {
      e.preventDefault(); e.stopPropagation();
      document.removeEventListener('keydown', keyCapture, true); keyCapture = null;
      if (e.key === 'Escape') { done(false); return; }
      var nk = comboOf(e), map = keyRemap();
      // undo any earlier binding of this action, then bind it
      Object.keys(map).forEach(function (k) { if (map[k] === def) delete map[k]; });
      delete map['!' + nk];
      if (nk !== def) {
        map[nk] = def;
        if (map[def] == null) {
          var displaced = KEY_ACTIONS.some(function (a) { return a === nk; });
          if (displaced) map[def] = nk; else map['!' + def] = 1;     // swap with the action that had the key, or free the old key
        }
      }
      try { localStorage.setItem('con.keys', JSON.stringify(map)); } catch (er) { }
      done(true, nk);
    };
    document.addEventListener('keydown', keyCapture, true);
  }
  var KEY_ACTIONS = [];
  function boundTo(def) { var map = keyRemap(), out = def; Object.keys(map).forEach(function (k) { if (map[k] === def && k[0] !== '!') out = k; }); return map['!' + def] && out === def ? null : out; }

  var kbCursor = null;
  function toggleCursor() {
    if (kbCursor) { kbCursor = null; hover = null; hideTip(); toast('Map cursor off.'); dirty = true; return; }
    kbCursor = sel ? [sel.x, sel.y] : (function () { var c = E.citiesOf(me)[0]; return c ? [c.x, c.y] : [0, 0]; })();
    hover = kbCursor.slice(); centerOn(kbCursor[0], kbCursor[1]); dirty = true;
    toast('Map cursor: arrow keys move it, Enter acts on the tile, F2 or Esc puts it away.');
  }
  function screenOf(x, y) { var w = Render.worldOf(x, y); return [(w[0] - view.cx) * view.z + view.W / 2, (w[1] - view.cy) * view.z + view.H / 2]; }
  function kbCursorKey(e, k) {
    var mv = { ArrowUp: [-1, -1], ArrowDown: [1, 1], ArrowLeft: [-1, 1], ArrowRight: [1, -1] }[k];
    if (mv && !e.shiftKey) {
      e.preventDefault();
      var nx = kbCursor[0] + mv[0], ny = kbCursor[1] + mv[1]; if (!E.inb(nx, ny)) return true;
      var cq = E.canon(nx, ny); kbCursor = cq; hover = cq.slice();
      var sp = screenOf(cq[0], cq[1]); if (sp[0] < 120 || sp[0] > innerWidth - 120 || sp[1] < 140 || sp[1] > innerHeight - 140) centerOn(cq[0], cq[1]);
      var tip = sel ? preview(cq[0], cq[1]) : null, who = whoTip(cq[0], cq[1]);
      var tt = [tip, who].filter(Boolean).join(' \u00b7 '); if (tt) { var p = screenOf(cq[0], cq[1]); showTip(tt, p[0], p[1]); } else hideTip();
      dirty = true; return true;
    }
    if (k === 'Enter') { e.preventDefault(); click(kbCursor.slice(), false, null); dirty = true; return true; }
    if (k === 'Escape' || k === 'F2') { e.preventDefault(); toggleCursor(); return true; }
    return false;
  }

  /* ---------- the end of an era: a front page ----------
     When you enter a new era, a newspaper front page looks back on the one that ended: its biggest
     headlines, who rose and who fell, and how your own people fared. */
  var CHRON_WEIGHT = { independence: 6, dmzbroken: 5, coalition: 7, pact: 2, nuke: 10, elim: 9, wonder: 7, captured: 6, space: 8, religion: 6, war: 4, peace: 3, golden: 4, vassal: 6, civilwar: 7, succession: 3, congress: 3, disaster: 5, warming: 5, unvote: 6, razed: 6, flip: 5, nwfound: 2, great: 2, gov: 2, alliance: 3, age: 4, agestart: 3, corp: 3, liberated: 4, monopoly: 3 };
  function eraReport() {
    var S = E.S, c = myCiv(), era = E.eraOf(c), at = c.eraAt || {}, t1 = S.turn, t0 = at[era - 1] != null ? at[era - 1] : 0;
    var prevName = R.ERAS[Math.max(0, era - 1)], nowName = R.ERAS[era];
    // headlines: the weightiest events of the era that you would have heard of
    var heard = function (e) { return e.civ == null || e.civ === me || e.civ < 0 || c.met[e.civ] || e.type === 'wonder' || e.type === 'nuke' || e.type === 'elim'; };
    var news = (S.chron || []).filter(function (e) { return e.t > t0 && e.t <= t1 && heard(e); })
      .map(function (e, i) { return { e: e, w: (CHRON_WEIGHT[e.type] || 1) + (e.civ === me ? 2 : 0) + i * 0.0001 }; })
      .sort(function (a, b) { return b.w - a.w; }).slice(0, 7).map(function (q) { return q.e; }).sort(function (a, b) { return a.t - b.t; });
    // rise and fall among the nations you know, by score rank then and now
    var hist = S.hist || [], h0 = hist.filter(function (h) { return h.t >= t0; })[0] || hist[0], h1 = hist[hist.length - 1];
    var known = S.civs.filter(function (k) { return E.isNation(k) && (k.id === me || c.met[k.id]); });
    function ranks(h) { var o = {}; if (!h) return o; known.slice().sort(function (a, b) { return (h.s[b.id] || 0) - (h.s[a.id] || 0); }).forEach(function (k, i) { o[k.id] = i + 1; }); return o; }
    var r0 = ranks(h0), r1 = ranks(h1), moves = known.filter(function (k) { return k.alive && r0[k.id] && r1[k.id]; }).map(function (k) { return { k: k, d: r0[k.id] - r1[k.id] }; }).sort(function (a, b) { return b.d - a.d; });
    var rise = moves[0] && moves[0].d > 0 ? moves[0] : null, fall = moves.length && moves[moves.length - 1].d < 0 ? moves[moves.length - 1] : null;
    var fallen = known.filter(function (k) { return !k.alive && (S.chron || []).some(function (e) { return e.type === 'elim' && e.civ === k.id && e.t > t0; }); });
    // your own era
    var mine = function (key) { return h0 && h1 && h0[key] ? [(h0[key][me] || 0), (h1[key][me] || 0)] : null; };
    var ct = mine('n'), tt = mine('r'), sc = mine('s');
    var built = (S.chron || []).filter(function (e) { return e.type === 'wonder' && e.civ === me && e.t > t0; }).length;
    var h = '<div style="background:#efe6d0;color:#2a2418;border-radius:6px;padding:16px 20px;font-family:Georgia,serif;box-shadow:inset 0 0 40px rgba(120,90,40,.25)">' +
      '<div style="text-align:center;border-bottom:3px double #2a2418;padding-bottom:6px"><div style="font-size:30px;font-weight:700;letter-spacing:1px">The ' + esc(c.name) + ' Chronicle</div>' +
      '<div style="font-size:13px;display:flex;justify-content:space-between;margin-top:4px"><span>' + esc(E.yearOf(t1)) + '</span><span>Special edition</span><span>' + esc(c.leader) + ', ruler</span></div></div>' +
      '<h2 style="font-size:24px;margin:12px 0 4px;text-align:center">The ' + esc(nowName) + ' era begins</h2>' +
      '<p style="text-align:center;font-style:italic;margin:0 0 12px">Looking back on the ' + esc(prevName) + ' era, ' + esc(E.yearOf(Math.max(1, t0))) + ' to ' + esc(E.yearOf(t1)) + '</p>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr;gap:18px"><div><div style="font-weight:700;border-bottom:1px solid #2a2418;margin-bottom:6px">The headlines</div>' +
      (news.length ? news.map(function (e) { return '<p style="margin:0 0 8px;font-size:15px"><b>' + esc(E.yearOf(e.t)) + '.</b> ' + esc(e.text) + '</p>'; }).join('') : '<p>A quiet age, remembered by few.</p>') +
      '</div><div><div style="font-weight:700;border-bottom:1px solid #2a2418;margin-bottom:6px">Rise and fall</div>' +
      (rise ? '<p style="font-size:14.5px;margin:0 0 8px"><b>Rising:</b> the ' + esc(rise.k.id === me ? c.name + ' (you)' : rise.k.name) + ', up ' + rise.d + ' place' + (rise.d > 1 ? 's' : '') + ' to ' + ordinal(r1[rise.k.id]) + '.</p>' : '') +
      (fall ? '<p style="font-size:14.5px;margin:0 0 8px"><b>Falling:</b> the ' + esc(fall.k.id === me ? c.name + ' (you)' : fall.k.name) + ', down ' + (-fall.d) + ' to ' + ordinal(r1[fall.k.id]) + '.</p>' : '') +
      (fallen.length ? '<p style="font-size:14.5px;margin:0 0 8px"><b>Gone:</b> the ' + esc(fallen.map(function (k) { return k.name; }).join(', the ')) + '.</p>' : '') +
      '<p style="font-size:14.5px;margin:0 0 8px"><b>Leading the world:</b> ' + known.filter(function (k) { return r1[k.id] && r1[k.id] <= 3; }).sort(function (a, b) { return r1[a.id] - r1[b.id]; }).map(function (k) { return esc(k.id === me ? 'you' : 'the ' + k.name); }).join(', ') + '.</p>' +
      '<div style="font-weight:700;border-bottom:1px solid #2a2418;margin:12px 0 6px">At home</div>' +
      '<p style="font-size:14.5px;margin:0">' + (ct ? 'Cities: ' + ct[0] + ' \u2192 ' + ct[1] + '. ' : '') + (tt ? 'Discoveries made: ' + (tt[1] - tt[0]) + '. ' : '') + (sc ? 'Score: ' + sc[0] + ' \u2192 ' + sc[1] + '. ' : '') + (built ? 'Wonders raised: ' + built + '.' : '') + '</p>' +
      '</div></div></div><div class="go"><button class="btn primary" data-close>Into the ' + esc(nowName) + ' era</button></div>';
    showModal('A new era', h);
  }
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }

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
  /* ---------- where gold and science come from ----------
     Hovering over gold or the research line in the top bar opens a breakdown: every city, trade with city-states and
     the world market, deals, unit upkeep, and what goes on wealth or research projects. */
  function econDetail() {
    var cs = E.citiesOf(me), rows = [], g = { city: [], units: 0, cs: 0, market: 0, dealsIn: 0, dealsOut: 0, wealth: 0, riot: 0 }, s = { city: [], research: 0 };
    cs.forEach(function (k) {
      var y = E.cityYield(k);
      if (unrest(k)) { g.riot -= y.upkeep; g.city.push([k.name, -y.upkeep, 'in disorder']); s.city.push([k.name, 0, 'in disorder']); return; }
      g.city.push([k.name, y.gold - y.upkeep, y.upkeep ? y.gold + ' less ' + y.upkeep + ' upkeep' : '']);
      s.city.push([k.name, y.sci, '']);
      if (k.build === 'wealth') g.wealth += y.p; else if (k.build === 'research') s.research += y.p;
    });
    g.units = -Math.max(0, E.unitsOf(me).length - (cs.length * 2 + 2));
    g.cs = E.csBonus(me).gold; g.market = E.marketIncome(me);
    E.dealsOf(me).forEach(function (d) { if (d.k !== 'gpt') return; if (d.a === me) g.dealsOut -= d.amt; else g.dealsIn += d.amt; });
    return { g: g, s: s };
  }
  function brkRows(list, n) {
    list = list.slice().sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
    var top = list.slice(0, n), rest = list.slice(n), h = top.map(function (r) { return brkRow(r[0], r[1], r[2]); }).join('');
    if (rest.length) { var sum = rest.reduce(function (a, r) { return a + r[1]; }, 0); h += brkRow(rest.length + ' other cities', sum, ''); }
    return h;
  }
  function brkRow(label, v, note) {
    return '<tr><td>' + esc(label) + (note ? ' <span style="color:var(--mute);font-size:12px">' + esc(note) + '</span>' : '') + '</td><td class="r num" style="color:' + (v > 0 ? 'var(--food)' : v < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (v > 0 ? '+' : '') + v + '</td></tr>';
  }
  function showBreakdown(kind, anchor) {
    var d = econDetail(), box = $('ecoPop'), h;
    if (kind === 'gold') {
      var g = d.g, tot = g.city.reduce(function (a, r) { return a + r[1]; }, 0) + g.units + g.cs + g.market + g.dealsIn + g.dealsOut + g.wealth;
      h = '<b>Gold each turn</b><table>' + brkRows(g.city, 6) +
        (g.wealth ? brkRow('Cities making Wealth', g.wealth) : '') + (g.cs ? brkRow('City-state allies', g.cs) : '') + (g.market ? brkRow('World market sales', g.market) : '') +
        (g.dealsIn ? brkRow('Deals: paid to you', g.dealsIn) : '') + (g.dealsOut ? brkRow('Deals: you pay', g.dealsOut) : '') +
        (g.units ? brkRow('Upkeep of units beyond the free ' + (E.citiesOf(me).length * 2 + 2), g.units) : '') +
        '<tr style="border-top:1px solid var(--line)"><td><b>In all</b></td><td class="r num"><b>' + (tot >= 0 ? '+' : '') + tot + '</b></td></tr></table>';
    } else {
      var s = d.s, st = s.city.reduce(function (a, r) { return a + r[1]; }, 0) + s.research;
      h = '<b>Science each turn</b><table>' + brkRows(s.city, 7) + (s.research ? brkRow('Cities making Research', s.research) : '') +
        '<tr style="border-top:1px solid var(--line)"><td><b>In all</b></td><td class="r num"><b>+' + st + '</b></td></tr></table>' +
        '<span style="color:var(--mute);font-size:12px">Science is ' + myCiv().sci + '% of trade; change it with the slider.</span>';
    }
    box.innerHTML = h; box.hidden = false;
    var r = anchor.getBoundingClientRect(); box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px'; box.style.top = (r.bottom + 6) + 'px';
  }
  function hideBreakdown() { var b = $('ecoPop'); if (b) b.hidden = true; }
  (function () {
    var gb = $('gold') && $('gold').parentNode, rb = $('resname') && $('resname').parentNode;
    if (gb) { gb.style.cursor = 'help'; gb.onmouseenter = function () { if (started) showBreakdown('gold', gb); }; gb.onmouseleave = hideBreakdown; }
    if (rb) { rb.onmouseenter = function () { if (started && myCiv().research) showBreakdown('sci', rb); }; rb.addEventListener('mouseleave', hideBreakdown); }
  })();

  /* ---------- the save browser ----------
     Every save slot and autosave as a card: a little map, the year, the nation, its score and cities, and the last
     great events before the save. */
  function saveThumb() {
    try { var c = document.createElement('canvas'); c.width = 176; c.height = 104; Render.drawMini(c, view, { explored: myCiv().explored, vis: null }); return c.toDataURL('image/jpeg', 0.7); } catch (e) { return null; }
  }
  function saveMeta() {
    var c0 = myCiv(), news = (E.S.chron || []).filter(function (e) { return e.civ === me || e.type === 'wonder' || e.type === 'war'; }).slice(-2).map(function (e) { return e.text; });
    return { civ: c0.name, leader: c0.leader, color: c0.color, year: E.yearOf(E.S.turn), turn: E.S.turn, at: Date.now(), seed: E.S.seed, score: E.score(me), cities: E.citiesOf(me).length, era: R.ERAS[E.eraOf(c0)], news: news, thumb: saveThumb() };
  }
  function slotMeta(n) { try { return JSON.parse(localStorage.getItem(SAVE + '-meta-' + n) || 'null'); } catch (e) { return null; } }
  function saveCard(m, act) {
    var when = m.at ? new Date(m.at) : null;
    return '<div class="savecard">' + (m.thumb ? '<img src="' + m.thumb + '" alt="">' : '<div class="nothumb">' + esc((m.civ || '?')[0]) + '</div>') +
      '<div class="sc-body"><b>' + esc(m.civ) + '</b>' + (m.leader ? ' <span style="color:var(--mute)">under ' + esc(m.leader) + '</span>' : '') +
      '<div>' + esc(m.year) + ' \u00b7 turn ' + m.turn + (m.era ? ' \u00b7 ' + esc(m.era) + ' era' : '') + '</div>' +
      (m.score != null ? '<div style="color:var(--mute)">Score ' + m.score + ' \u00b7 ' + m.cities + ' cit' + (m.cities === 1 ? 'y' : 'ies') + (when ? ' \u00b7 saved ' + when.toLocaleDateString() + ' ' + when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') + '</div>' : '') +
      (m.news && m.news.length ? '<div class="sc-news">' + m.news.map(esc).join('<br>') + '</div>' : '') +
      '<div class="go" style="margin:6px 0 0;justify-content:flex-start">' + act + '</div></div></div>';
  }
  function openSaves() {
    var h = '<div class="lbl">Save slots</div><div class="savegrid">';
    for (var n = 1; n <= 6; n++) {
      var m = slotMeta(n);
      if (m) h += saveCard(m, '<button class="btn primary" data-sv-load="' + n + '">Load</button>' + (started && E.S && !E.S.watch ? '<button class="btn" data-sv-save="' + n + '">Save over</button>' : '') + '<button class="btn" data-sv-del="' + n + '">Delete</button>');
      else h += '<div class="savecard empty"><div class="nothumb">' + n + '</div><div class="sc-body"><b>Slot ' + n + '</b><div style="color:var(--mute)">empty</div><div class="go" style="margin:6px 0 0;justify-content:flex-start">' + (started && E.S && !E.S.watch ? '<button class="btn" data-sv-save="' + n + '">Save here</button>' : '') + '</div></div></div>';
    }
    h += '</div>';
    var autos = []; for (var k = 0; k < AUTO_N; k++) { var am = autoMeta(k); if (am) autos.push([k, am]); }
    autos.sort(function (a, b) { return b[1].at - a[1].at; });
    if (autos.length) h += '<div class="lbl" style="margin-top:12px">Autosaves</div><div class="savegrid">' + autos.map(function (q) { return saveCard(q[1], '<button class="btn" data-sv-auto="' + q[0] + '">Load</button>'); }).join('') + '</div>';
    showModal('Saved games', h);
    function loadText(raw, label) {
      unpack(raw).then(function (txt) { E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded ' + label + ': ' + E.yearOf(E.S.turn) + '.', 'good'); })
        .catch(function (e) { console.error(e); toast('Could not load that save.', 'alert'); });
    }
    $('mbody').querySelectorAll('[data-sv-load]').forEach(function (b) { b.onclick = function () { var raw = localStorage.getItem(SAVE + '-slot-' + b.dataset.svLoad); if (raw) loadText(raw, 'slot ' + b.dataset.svLoad); }; });
    $('mbody').querySelectorAll('[data-sv-auto]').forEach(function (b) { b.onclick = function () { var raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE + '-auto-' + b.dataset.svAuto)); } catch (e) { } if (raw) loadText(raw.data, 'the autosave'); }; });
    $('mbody').querySelectorAll('[data-sv-save]').forEach(function (b) { b.onclick = function () {
      var n0 = b.dataset.svSave, meta = JSON.stringify(saveMeta());
      pack(E.save()).then(function (z) { if (storeSafe(SAVE + '-slot-' + n0, z) && storeSafe(SAVE + '-meta-' + n0, meta)) { toast('Saved to slot ' + n0 + '.', 'good'); openSaves(); } });
    }; });
    $('mbody').querySelectorAll('[data-sv-del]').forEach(function (b) { b.onclick = function () { var n0 = b.dataset.svDel; try { localStorage.removeItem(SAVE + '-slot-' + n0); localStorage.removeItem(SAVE + '-meta-' + n0); } catch (e) { } openSaves(); }; });
  }

  /* ---------- the diplomacy web ----------
     Every nation you know as a circle (sized by score) round a ring, joined by lines: red for war, gold for alliance,
     blue for a defensive pact, green dashes for trade or gold deals. Click a nation to talk to it. */
  function openDiploWeb() {
    var S = E.S, c0 = myCiv(), ns = S.civs.filter(function (o) { return E.isNation(o) && o.alive && (o.id === me || c0.met[o.id]); });
    showModal('The web of nations', '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start"><canvas id="dwCv" width="620" height="520" style="max-width:100%;border-radius:12px;background:rgba(0,0,0,.25);cursor:pointer"></canvas>' +
      '<div style="font-size:14px;line-height:1.9;min-width:180px"><div class="lbl">Key</div>' +
      '<div><span class="dwk" style="background:' + Render.cbc('bad', '#e0543e') + '"></span>At war</div><div><span class="dwk" style="background:' + Render.cbc('trade', '#ffd34d') + '"></span>Allied</div><div><span class="dwk" style="background:' + Render.cbc('good', '#6aa8ff') + '"></span>Defensive pact</div><div><span class="dwk dash" style="border-color:' + Render.cbc('food', '#7ed36b') + '"></span>Trade route or gold deal</div><div><span class="dwk" style="background:' + Render.cbc('lux', '#b070e0') + '"></span>Master and vassal</div>' +
      '<p style="color:var(--mute);font-size:13px;max-width:200px">Circle size is score. Hover over a nation to see only its ties; click to talk.</p><div id="dwInfo" style="font-size:14px"></div></div></div>');
    var cv = $('dwCv'), x = cv.getContext('2d'), W = cv.width, H = cv.height, n = ns.length, pos = {}, hover = null;
    var maxS = Math.max.apply(null, ns.map(function (o) { return E.score(o.id); }).concat([1]));
    ns.forEach(function (o, i) { var a = -Math.PI / 2 + i / n * Math.PI * 2, r = Math.min(W, H) * 0.36; pos[o.id] = [W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, 14 + 18 * Math.sqrt(E.score(o.id) / maxS)]; });
    var trade = {}; S.cities.forEach(function (c) { (c.routes || []).forEach(function (id) { var o = E.cityById(id); if (o && o.civ !== c.civ) trade[Math.min(c.civ, o.civ) + ':' + Math.max(c.civ, o.civ)] = 1; }); });
    (S.deals || []).forEach(function (d) { trade[Math.min(d.a, d.b) + ':' + Math.max(d.a, d.b)] = 1; });
    function ties() {
      var out = [];
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var a = ns[i], b = ns[j], k = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
        if (E.atWar(a.id, b.id)) out.push([a.id, b.id, 'war']);
        else if (a.master === b.id || b.master === a.id) out.push([a.id, b.id, 'vassal']);
        else if (E.allied(a.id, b.id)) out.push([a.id, b.id, 'ally']);
        else if (E.hasPact && E.hasPact(a.id, b.id)) out.push([a.id, b.id, 'pact']);
        if (trade[k] && !E.atWar(a.id, b.id)) out.push([a.id, b.id, 'trade']);
      }
      return out;
    }
    var T0 = ties(), COL = { war: Render.cbc('bad', '#e0543e'), ally: Render.cbc('trade', '#ffd34d'), pact: Render.cbc('good', '#6aa8ff'), trade: Render.cbc('food', '#7ed36b'), vassal: Render.cbc('lux', '#b070e0') };
    function draw() {
      x.clearRect(0, 0, W, H);
      T0.forEach(function (t) {
        var on = hover == null || t[0] === hover || t[1] === hover, p = pos[t[0]], q = pos[t[1]], off = t[2] === 'trade' ? 5 : 0;
        x.globalAlpha = on ? 0.95 : 0.12; x.strokeStyle = COL[t[2]]; x.lineWidth = t[2] === 'war' ? 3.5 : t[2] === 'trade' ? 1.6 : 2.6;
        x.setLineDash(t[2] === 'trade' ? [5, 5] : []);
        var dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ox = -dy / L * off, oy = dx / L * off;
        x.beginPath(); x.moveTo(p[0] + ox, p[1] + oy); x.lineTo(q[0] + ox, q[1] + oy); x.stroke();
      });
      x.setLineDash([]); x.globalAlpha = 1;
      ns.forEach(function (o) {
        var p = pos[o.id], dim = hover != null && hover !== o.id && !T0.some(function (t) { return (t[0] === hover && t[1] === o.id) || (t[1] === hover && t[0] === o.id); });
        x.globalAlpha = dim ? 0.35 : 1;
        x.fillStyle = o.color; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill();
        x.lineWidth = o.id === me ? 3.5 : 1.5; x.strokeStyle = o.id === me ? '#ffd34d' : 'rgba(255,255,255,.6)'; x.stroke();
        x.fillStyle = Render.lum(o.color) > 0.6 ? '#1d1a16' : '#fff'; x.font = '700 ' + Math.round(p[2] * 0.75) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.name[0], p[0], p[1] + 1);
        x.fillStyle = '#f2e6c8'; x.font = '600 13px sans-serif'; x.fillText(o.id === me ? 'You' : o.name, p[0], p[1] + p[2] + 12);
      });
      x.globalAlpha = 1;
    }
    function at(ev) { var r = cv.getBoundingClientRect(), mx = (ev.clientX - r.left) * W / r.width, my = (ev.clientY - r.top) * H / r.height, hit = null; ns.forEach(function (o) { var p = pos[o.id]; if (Math.hypot(mx - p[0], my - p[1]) <= p[2] + 4) hit = o.id; }); return hit; }
    cv.onmousemove = function (ev) {
      var h0 = at(ev); if (h0 === hover) return; hover = h0; draw();
      if (hover == null) { $('dwInfo').innerHTML = ''; return; }
      var o = E.civ(hover), l = T0.filter(function (t) { return t[0] === hover || t[1] === hover; }).map(function (t) { var other = E.civ(t[0] === hover ? t[1] : t[0]); return ({ war: 'at war with', ally: 'allied with', pact: 'a pact with', trade: 'trades with', vassal: 'master or vassal of' })[t[2]] + ' ' + (other.id === me ? 'you' : 'the ' + other.name); });
      $('dwInfo').innerHTML = '<b>' + (o.id === me ? 'You' : 'The ' + esc(o.name)) + '</b><br>' + (l.length ? l.map(esc).join('<br>') : '<span style="color:var(--mute)">no ties</span>');
    };
    cv.onmouseleave = function () { hover = null; draw(); };
    cv.onclick = function (ev) { var h0 = at(ev); if (h0 != null && h0 !== me) { closeModal(); openTalk(E.civ(h0)); } };
    draw();
  }
  $('savesBtn').onclick = function () { openSaves(); };

  /* ---------- "what would this change?" in the city screen ---------- */
  var WI_ROWS = [['f', 'Food surplus', 'y-f'], ['p', 'Production', 'y-p'], ['t', 'Trade', 'y-t'], ['gold', 'Gold (after upkeep)', ''], ['sci', 'Science', 'y-s'], ['cul', 'Culture', ''], ['happy', 'Happy citizens', ''], ['unhappy', 'Unhappy citizens', '']];
  function whatIfHtml(c, id) {
    var w = E.whatIf(c, id); if (!w) return null;
    var rows = WI_ROWS.map(function (r) {
      var a = w.before[r[0]], b = w.after[r[0]], d = b - a; if (!d) return '';
      var good = r[0] === 'unhappy' ? d < 0 : d > 0;
      return '<tr><td>' + r[1] + '</td><td class="r num">' + a + '</td><td style="color:var(--mute)">\u2192</td><td class="r num"><b>' + b + '</b></td><td class="r num" style="color:' + (good ? 'var(--food)' : '#ff8a70') + '">' + (d > 0 ? '+' : '') + d + '</td></tr>';
    }).join('');
    var mood = w.before.disorder !== w.after.disorder ? '<div style="color:' + (w.after.disorder ? '#ff8a70' : 'var(--food)') + ';margin-top:3px">' + (w.after.disorder ? 'The city would fall into disorder.' : 'It would end the disorder.') + '</div>' : '';
    return '<b>' + esc(B[id].name) + ' in ' + esc(c.name) + '</b>' + (rows ? '<table>' + rows + '</table>' : '<div style="color:var(--mute);margin-top:3px">No change to what the city makes now.</div>') + mood +
      '<div style="color:var(--mute);font-size:12px;margin-top:4px;max-width:300px">' + esc(B[id].desc || '') + '</div>';
  }
  function bindWhatIf(c) {
    $('mbody').querySelectorAll('[data-build]').forEach(function (btn) {
      var id = btn.dataset.build; if (!B[id] || B[id].district || B[id].space) return;
      btn.addEventListener('mouseenter', function () {
        var h = whatIfHtml(c, id); if (!h) return;
        var box = $('ecoPop'); box.innerHTML = h; box.hidden = false;
        var r = btn.getBoundingClientRect(), left = r.right + 8; if (left + box.offsetWidth > innerWidth - 8) left = r.left - box.offsetWidth - 8;
        box.style.left = Math.max(8, left) + 'px'; box.style.top = Math.max(8, Math.min(r.top, innerHeight - box.offsetHeight - 8)) + 'px';
      });
      btn.addEventListener('mouseleave', hideBreakdown);
      btn.addEventListener('click', hideBreakdown);
    });
  }
  /* ---------- the town crier ----------
     Optional (Menu > Sound): the browser's own voice reads out the great news, in the manner of the age: a crier's
     "Hear ye!" in the early eras, a newsboy's "Extra!" in the industrial age, a newsreader later. At most a few items a
     turn, and only news you would hear of. */
  var CRY_TYPES = { wonder: 1, war: 1, peace: 1, captured: 1, elim: 1, historic: 1, battle: 1, golden: 1, religion: 1, age: 1, space: 1, nuke: 1, great: 1 };
  var cryQ = [], crySaid = 0, cryTurn = -1;
  function crierOn() { try { return localStorage.getItem('con.crier') === 'on'; } catch (e) { return false; } }
  function crierLine(e) {
    var era = E.eraOf(myCiv()), t = String(e.text || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    if (era <= 2) return 'Hear ye, hear ye! ' + t;
    if (era <= 4) return 'Extra! Extra! ' + t;
    return 'And now the news. ' + t;
  }
  function crierNews(e) {
    if (!crierOn() || !window.speechSynthesis || !CRY_TYPES[e.type] || e.quiet) return;
    if (e.type === 'golden' && (e.civ !== me || !/begins/.test(e.text || ''))) return;
    if (e.type === 'great' && e.civ !== me) return;
    if (e.type === 'war' || e.type === 'peace' || e.type === 'captured') { if (e.civ !== me && e.other !== me && !(myCiv().met[e.civ] && myCiv().met[e.other])) return; }
    if (E.S.turn !== cryTurn) { cryTurn = E.S.turn; crySaid = 0; }
    if (crySaid >= 3) return;
    crySaid++; cryQ.push(crierLine(e)); crierNext();
  }
  function crierVoice() {
    var vs = window.speechSynthesis.getVoices() || [];
    return vs.filter(function (v) { return /^en(-GB)?/i.test(v.lang) && /male|daniel|george|arthur|uk/i.test(v.name); })[0] || vs.filter(function (v) { return /^en/i.test(v.lang); })[0] || null;
  }
  function crierNext() {
    var ss = window.speechSynthesis; if (!ss || ss.speaking || !cryQ.length) return;
    var u = new SpeechSynthesisUtterance(cryQ.shift()), era = E.eraOf(myCiv()), v = crierVoice();
    if (v) u.voice = v;
    u.rate = era <= 2 ? 0.92 : era <= 4 ? 1.08 : 1; u.pitch = era <= 2 ? 0.85 : era <= 4 ? 1.1 : 1;
    u.volume = Math.min(1, (window.Sound && Sound.prefs.sv != null ? Sound.prefs.sv : 0.7) + 0.2);
    u.onend = function () { setTimeout(crierNext, 350); };
    if (window.Sound && Sound.duck) Sound.duck(6);
    ss.speak(u);
  }

  /* ---------- great moments ----------
     A short animated scene when your capital falls or you take an enemy capital, and when a famous battle you fought
     in comes to an end. Drawn on a canvas, it plays until the window is closed. */
  function playScene(kind, o) {
    var title = kind === 'capital' ? (o.lost ? 'Your capital has fallen' : 'A capital falls') : kind === 'moon' ? 'Footsteps on the Moon' : o.name;
    showModal(title, '<canvas id="scCv" width="640" height="270" style="width:100%;max-width:640px;border-radius:12px;display:block;margin:0 auto 10px"></canvas><p style="font-size:16px;margin:0">' + esc(o.text) + '</p><div class="go"><button class="btn primary" data-close>Continue</button></div>');
    var cv = $('scCv'), x = cv.getContext('2d'), W = cv.width, H = cv.height, t0 = performance.now();
    var A = o.a ? E.civ(o.a) : null, Bc = o.b ? E.civ(o.b) : null, colA = A ? A.color : '#c84a3a', colB = Bc ? Bc.color : '#3a6ac8';
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(7 + (o.seed || 1));
    var soldiers = []; for (var i = 0; i < 26; i++) soldiers.push({ side: i % 2, row: Math.floor(i / 2) % 3, k: Math.floor(i / 6), j: rnd() });
    var smoke = []; for (i = 0; i < 40; i++) smoke.push({ x: rnd(), y: rnd(), s: 0.5 + rnd(), p: rnd() * 6 });
    function sky(g0, g1) { var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, g0); g.addColorStop(1, g1); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    function banner(px, py, col, h, wave) {
      x.strokeStyle = '#3a2a1a'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - h); x.stroke();
      x.fillStyle = col; x.beginPath(); x.moveTo(px, py - h); for (var q = 0; q <= 8; q++) x.lineTo(px + q * 3.5, py - h + Math.sin(wave + q * 0.7) * 2); x.lineTo(px + 28, py - h + 16 + Math.sin(wave + 5) * 2); x.lineTo(px, py - h + 16); x.closePath(); x.fill();
    }
    var calm = Render.calm && Render.calm();
    function frame(now) {
      if (!cv.isConnected) return;
      var t = calm ? 6 : (now - t0) / 1000;           // calmer effects: one still picture of the moment
      if (kind === 'capital') {
        sky('#3a1c14', '#a8502a');
        // the city: walls and towers in silhouette, fires behind
        x.fillStyle = '#1c120c';
        x.fillRect(80, 150, 480, 90);
        [[90, 95], [160, 120], [230, 80], [320, 60], [410, 90], [480, 110], [530, 100]].forEach(function (tw, q) { x.fillRect(tw[0], tw[1], 34, 160); for (var m = 0; m < 3; m++) x.fillRect(tw[0] + m * 13, tw[1] - 8, 8, 8); });
        // flames licking up over the walls: many small tongues that flicker
        x.globalCompositeOperation = 'lighter';
        for (var f = 0; f < 34; f++) {
          var fx0 = 90 + (f * 137 % 460), base = 152 + (f % 3) * 4, fl = 10 + (f * 53 % 14) + Math.sin(t * (8 + f % 5) + f) * 5;
          var g = x.createLinearGradient(fx0, base, fx0, base - fl * 2.4); g.addColorStop(0, 'rgba(255,90,20,.55)'); g.addColorStop(0.5, 'rgba(255,170,60,.45)'); g.addColorStop(1, 'rgba(255,230,140,0)');
          x.fillStyle = g; x.beginPath(); x.moveTo(fx0 - fl * 0.45, base); x.quadraticCurveTo(fx0 - fl * 0.3 + Math.sin(t * 7 + f) * 3, base - fl * 1.4, fx0 + Math.sin(t * 9 + f) * 4, base - fl * 2.4); x.quadraticCurveTo(fx0 + fl * 0.3, base - fl * 1.2, fx0 + fl * 0.45, base); x.closePath(); x.fill();
        }
        x.globalCompositeOperation = 'source-over';
        smoke.forEach(function (s) { var yy = H - ((t * 25 * s.s + s.y * H) % (H + 60)), xx = 80 + s.x * 480 + Math.sin(t + s.p) * 12; x.fillStyle = 'rgba(40,30,28,' + (0.25 * Math.min(1, yy / H + 0.2)) + ')'; x.beginPath(); x.arc(xx, yy, 18 * s.s + (H - yy) * 0.08, 0, 7); x.fill(); });
        // the conqueror's banner is raised over the highest tower
        var up = Math.min(1, t / 2.5); banner(337, 60, colA, 12 + 36 * up, t * 4);
        x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, H - 30, W, 30);
      } else if (kind === 'moon') {
        x.fillStyle = '#05060c'; x.fillRect(0, 0, W, H);
        for (var st = 0; st < 90; st++) { var sx = (st * 97) % W, sy = (st * 53) % 170, tw = calm ? 0.7 : 0.5 + 0.5 * Math.sin(t * 2 + st); x.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.5 * tw) + ')'; x.fillRect(sx, sy, st % 7 ? 1 : 2, st % 7 ? 1 : 2); }
        // the Earth hangs in the black sky
        var ex = 520, ey = 62, er = 34, eg = x.createRadialGradient(ex - 10, ey - 10, 4, ex, ey, er); eg.addColorStop(0, '#8fc4ff'); eg.addColorStop(1, '#1d4f9a');
        x.fillStyle = eg; x.beginPath(); x.arc(ex, ey, er, 0, 7); x.fill();
        x.fillStyle = 'rgba(70,140,70,.85)'; x.beginPath(); x.ellipse(ex - 8, ey - 4, 12, 8, 0.6, 0, 7); x.fill(); x.beginPath(); x.ellipse(ex + 12, ey + 10, 8, 6, -0.4, 0, 7); x.fill();
        x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(ex + 4, ey - 18, 14, 3, 0.2, 0, 7); x.fill();
        x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.arc(ex + 14, ey, er, -1.4, 1.4); x.fill();
        // the grey ground, with craters
        x.fillStyle = '#8d8d8a'; x.beginPath(); x.moveTo(0, 200); x.quadraticCurveTo(200, 184, 380, 196); x.quadraticCurveTo(520, 204, W, 190); x.lineTo(W, H); x.lineTo(0, H); x.fill();
        [[90, 225, 30], [250, 240, 18], [470, 232, 24], [590, 250, 14], [360, 255, 10]].forEach(function (c) { x.fillStyle = '#767672'; x.beginPath(); x.ellipse(c[0], c[1], c[2], c[2] * 0.3, 0, 0, 7); x.fill(); x.fillStyle = '#a2a29e'; x.beginPath(); x.ellipse(c[0] + 2, c[1] - 1, c[2] * 0.8, c[2] * 0.2, 0, Math.PI, 0); x.fill(); });
        // the lander comes down, then someone steps out and plants the flag
        var down = Math.min(1, t / 3), lx = 300, ly = 205 - (1 - down) * 150;
        if (down < 1 && !calm) { x.fillStyle = 'rgba(255,200,120,' + (0.5 + 0.3 * Math.sin(t * 30)) + ')'; x.beginPath(); x.moveTo(lx - 6, ly); x.lineTo(lx, ly + 18 + Math.sin(t * 40) * 3); x.lineTo(lx + 6, ly); x.fill(); }
        x.strokeStyle = '#c9c9c9'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx - 14, ly - 8); x.lineTo(lx - 24, ly + 2); x.moveTo(lx + 14, ly - 8); x.lineTo(lx + 24, ly + 2); x.stroke();
        x.fillStyle = '#d6a93a'; x.fillRect(lx - 16, ly - 22, 32, 16); x.fillStyle = '#c4c4c4'; x.beginPath(); x.moveTo(lx - 12, ly - 22); x.lineTo(lx - 8, ly - 38); x.lineTo(lx + 8, ly - 38); x.lineTo(lx + 12, ly - 22); x.fill();
        x.fillStyle = '#20242c'; x.fillRect(lx - 4, ly - 33, 8, 5);
        if (down >= 1) {
          var walk = Math.min(1, Math.max(0, (t - 3.3) / 1.6)), ax = lx + 30 + walk * 70, bob = calm ? 0 : Math.abs(Math.sin(t * 5)) * 2 * (walk < 1 ? 1 : 0), ay = 212 - bob;
          x.fillStyle = '#f2f2ee'; x.fillRect(ax - 5, ay - 18, 10, 13); x.beginPath(); x.arc(ax, ay - 22, 5.5, 0, 7); x.fill();
          x.fillStyle = '#c9a040'; x.beginPath(); x.arc(ax + 1, ay - 22, 3.2, -1, 1.6); x.fill();
          x.fillStyle = '#e2e2dc'; x.fillRect(ax - 4, ay - 5, 3, 6); x.fillRect(ax + 1, ay - 5, 3, 6);
          if (t > 5) { var fh = Math.min(1, (t - 5) / 0.8); x.strokeStyle = '#d0d0d0'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(ax + 14, 214); x.lineTo(ax + 14, 214 - 40 * fh); x.stroke(); if (fh >= 1) { x.fillStyle = colA; x.fillRect(ax + 15, 175, 24, 15); } }
        }
      } else {
        sky('#6a7a88', '#c8b890');
        x.fillStyle = '#6a7a4a'; x.fillRect(0, 170, W, H - 170);
        x.fillStyle = 'rgba(80,90,60,.6)'; x.beginPath(); x.moveTo(0, 170); x.quadraticCurveTo(200, 140, 360, 168); x.quadraticCurveTo(520, 150, W, 172); x.lineTo(W, 175); x.lineTo(0, 175); x.fill();
        // two lines of soldiers close in, clash in the middle, and the smoke of battle rises
        var close = Math.min(1, t / 3);
        soldiers.forEach(function (s) {
          var dir = s.side ? -1 : 1, base = s.side ? W - 70 : 70, xx = base + dir * (close * 210 + s.k * -26 + s.j * 10) + Math.sin(t * 6 + s.j * 9) * (close > 0.95 ? 3 : 0.6);
          var yy = 190 + s.row * 22 + s.j * 6, col = s.side ? colB : colA;
          x.fillStyle = col; x.fillRect(xx - 3, yy - 14, 6, 10);
          x.fillStyle = '#e0b896'; x.beginPath(); x.arc(xx, yy - 17, 3, 0, 7); x.fill();
          x.fillStyle = '#2a2016'; x.fillRect(xx - 3, yy - 4, 2, 6); x.fillRect(xx + 1, yy - 4, 2, 6);
          x.strokeStyle = '#ccc'; x.lineWidth = 1; x.beginPath(); x.moveTo(xx + dir * 3, yy - 12); x.lineTo(xx + dir * 10, yy - 22 - (close > 0.95 ? Math.abs(Math.sin(t * 8 + s.j * 5)) * 5 : 0)); x.stroke();
        });
        if (close > 0.9) {
          for (var fl2 = 0; fl2 < 5; fl2++) { var ph = (t * 3 + fl2 * 1.3) % 1.2; if (ph < 0.18) { var gx = W / 2 + (fl2 - 2) * 40, gy = 190 + (fl2 % 3) * 18; x.fillStyle = 'rgba(255,240,180,' + (0.9 - ph * 4) + ')'; x.beginPath(); x.arc(gx, gy, 10 + ph * 40, 0, 7); x.fill(); } }
          smoke.forEach(function (s) { var a = Math.min(1, (t - 2.7) / 2); var yy = 210 - ((t * 14 * s.s + s.y * 120) % 160), xx = W / 2 - 160 + s.x * 320; x.fillStyle = 'rgba(220,214,200,' + (0.18 * a) + ')'; x.beginPath(); x.arc(xx, yy, 16 * s.s + (210 - yy) * 0.1, 0, 7); x.fill(); });
        }
        banner(70 - 30 + close * 180, 180, colA, 70, t * 4); banner(W - 70 + 2 - close * 180, 180, colB, 70, t * 4 + 1);
        if (t > 4.5 && o.victor != null) { var vc = E.civ(o.victor); var a2 = Math.min(1, (t - 4.5) / 1.2); x.globalAlpha = a2; banner(W / 2 - 14, 168, vc.color, 110, t * 4); x.globalAlpha = 1; }
      }
      // a slow fade in from black
      if (t < 0.8) { x.fillStyle = 'rgba(0,0,0,' + (1 - t / 0.8) + ')'; x.fillRect(0, 0, W, H); }
      if (!calm) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (window.Sound) Sound.play(kind === 'capital' ? (o.lost ? 'lose' : 'war') : kind === 'moon' ? 'great' : 'war');
  }
  function sceneFromEvent(e) {
    if (e.type === 'captured' && e.capital && (e.civ === me || e.other === me)) {
      var lost = e.other === me;
      modalQueue.push(function () { playScene('capital', { a: e.civ, b: e.other, lost: lost, seed: e.turn, text: e.text + (lost ? ' Your government must move to another city.' : ' The fall of their capital will shake the ' + E.civ(e.other).name + '.') }); });
      return true;
    }
    if (e.type === 'moon' && e.civ === me) {
      modalQueue.push(function () { playScene('moon', { a: e.civ, seed: e.turn, text: e.you || e.text }); if (e.first && window.Sound && Sound.anthem) setTimeout(function () { Sound.anthem(myCiv().name, styleOf(myCiv()), true); }, 2500); });
      return true;
    }
    if (e.type === 'battle' && (e.civ === me || e.other === me)) {
      var f = E.famousAt(e.x, e.y), rep = f ? E.famousReport(f) : null;
      modalQueue.push(function () { playScene('battle', { name: f ? f.name : 'A great battle', a: e.civ, b: e.other, seed: e.turn, victor: rep && rep.victor ? rep.victor.civ : null, text: e.text + (rep ? ' ' + rep.clashes + ' clashes so far.' : '') }); });
      return true;
    }
    return false;
  }
  /* ---------- starting a prepared game (scenario, daily challenge, a map of yours) ---------- */
  function startPrepared(o, hello) {
    if (window.Sound) Sound.init();
    me = 0; sel = null;
    E.newGame(o);
    try { localStorage.setItem('con.played', '1'); } catch (e) { }
    enterGame();
    toast(hello || ('The ' + myCiv().name + ' begin their story in ' + E.yearOf(E.S.turn) + '.'), 'good');
    startHumanTurn();
  }
  function civIndex(name) { return R.CIVS.map(function (c) { return c.name; }).indexOf(name); }

  /* ---------- scenarios ---------- */
  function openScenarios() {
    function card(sc, i) {
        return '<div class="sccard"><b style="font-size:17px">' + esc(sc.name) + '</b><div style="color:var(--mute);font-size:13px">' + esc(R.ERAS[Math.min(R.ERAS.length - 1, sc.techEra != null ? sc.techEra : sc.era)]) + ' era \u00b7 ' + sc.turns + ' turns \u00b7 ' + sc.civs.length + ' nations</div>' +
          '<p style="margin:6px 0">' + esc(sc.blurb) + '</p><div class="lbl" style="margin-top:4px">Goals</div><ul style="margin:2px 0 8px;padding-left:18px">' + sc.goals.map(function (g) { return '<li>' + esc(g.text) + '</li>'; }).join('') + '</ul>' +
          '<div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap"><label>Lead <select data-scciv="' + i + '">' + sc.you.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
          '<button class="btn primary" data-scgo="' + i + '">Begin</button></div></div>';
    }
    var h = '<p style="margin-top:0;font-size:15px">Set starts, each with its own goals and a time limit. Meet every goal before time runs out to win.</p><div class="lbl">History</div><div class="scgrid">' +
      R.SCENARIOS.map(function (sc, i) { return sc.strange ? '' : card(sc, i); }).join('') + '</div><div class="lbl" style="margin-top:14px">Strange worlds</div><p style="margin:2px 0 8px;color:var(--mute)">Worlds with a twist: falling stars, walking dead, angry gods and rogue machines.</p><div class="scgrid">' +
      R.SCENARIOS.map(function (sc, i) { return sc.strange ? card(sc, i) : ''; }).join('') + '</div><p style="color:var(--mute);font-size:13px">The difficulty is the one chosen on the start screen (' + esc(R.DIFFICULTY[opt.difficulty] ? R.DIFFICULTY[opt.difficulty].name || opt.difficulty : opt.difficulty) + ').</p>';
    showModal('Scenarios', h);
    $('mbody').querySelectorAll('[data-scgo]').forEach(function (b) { b.onclick = function () {
      var sc = R.SCENARIOS[+b.dataset.scgo], who = $('mbody').querySelector('[data-scciv="' + b.dataset.scgo + '"]').value;
      closeModal();
      startPrepared({ civ: civIndex(who), rivals: sc.civs.length - 1, size: sc.size, difficulty: opt.difficulty, mapType: sc.map || 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era, cs: sc.twist === 'mars' ? 0 : 4 } },
        sc.name + ': ' + sc.goals.map(function (g) { return g.text.toLowerCase(); }).join(', ') + ', within ' + sc.turns + ' turns. Press Goals at the top to see how you are doing.');
      if (E.S.twist && E.S.twist.pick) choosePatronModal();
    }; });
  }
  /* the goals of the scenario or the standing in the daily challenge */
  function openGoals() {
    var S = E.S;
    if (S.scen) {
      var st = E.scenarioStatus(me);
      showModal(st.name, '<p style="margin-top:0;font-size:15px">' + st.left + ' turn' + (st.left === 1 ? '' : 's') + ' left (until ' + E.yearOf(st.until) + ').</p>' + st.goals.map(function (g) {
        var pct = Math.min(100, Math.round(g.have / g.n * 100));
        return '<div style="margin:8px 0"><div class="row"><span>' + (g.done ? '<b style="color:var(--food)">\u2713</b> ' : '') + esc(g.text) + '</span><span class="num">' + (g.k === 'keepcap' || g.k === 'wonder' || g.k === 'tech' || g.k === 'score' ? (g.done ? 'yes' : 'not yet') : g.have + ' / ' + g.n) + '</span></div><div class="pbar"><i style="width:' + pct + '%;background:' + (g.done ? 'var(--food)' : 'var(--gold)') + '"></i></div></div>';
      }).join('') + twistGoalsHtml() + '<div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
      bindTwistGoals();
      return;
    }
    if (S.daily) {
      var rows = S.civs.filter(function (o) { return E.isNation(o) && o.alive; }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
      var rank = rows.map(function (o) { return o.id; }).indexOf(me) + 1;
      showModal('Daily challenge, ' + S.daily.date, '<p style="margin-top:0;font-size:15px">' + Math.max(0, S.daily.until - S.turn) + ' turns left. You are <b>' + ordinal(rank) + '</b> of ' + rows.length + ' with a score of <b>' + E.score(me) + '</b>.</p><table><tbody>' +
        rows.map(function (o, i) { return '<tr><td>' + (i + 1) + '</td><td><span class="sw" style="background:' + o.color + '"></span>' + (o.id === me ? '<b>You</b>' : esc(myCiv().met[o.id] ? o.name : 'An unknown nation')) + '</td><td class="r num">' + E.score(o.id) + '</td></tr>'; }).join('') + '</tbody></table><div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
    }
  }

  /* ---------- world events ---------- */
  function openWorldEvent() {
    var w = E.wevStatus(me); if (!w) { toast('No contest is under way.'); return; }
    var rows = w.table.map(function (q, i) { var o = E.civ(q.civ); return '<tr><td>' + (i + 1) + '</td><td><span class="sw" style="background:' + o.color + '"></span>' + (q.civ === me ? '<b>You</b>' : q.known ? esc(o.name) : 'An unknown nation') + '</td><td class="r num">' + q.pts + '</td><td class="r num" style="color:var(--mute)">' + q.now + ' a turn</td></tr>'; }).join('');
    var h = '<p style="margin-top:0;font-size:15px">' + esc(w.name) + ': ' + esc(w.desc) + '</p><p>' + (w.open ? 'Opens in ' + (w.start - E.S.turn) + ' turns' : w.running ? 'Under way: ' + (w.end - E.S.turn) + ' turns left' : 'Closing') + '. The winner takes ' + esc(w.prize) + '; second place half the gold.</p>' +
      (rows ? '<table><thead><tr><th></th><th>Entrant</th><th class="r">Points</th><th class="r">Now</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p style="color:var(--mute)">No entrants yet.</p>') +
      '<div class="go">' + (w.entered ? '<span style="color:var(--food)">You have entered.</span>' : w.open ? '<button class="btn primary" id="weGo"' + (myCiv().gold < w.fee ? ' disabled title="Not enough gold"' : '') + '>Enter (' + w.fee + ' gold)</button>' : '<span style="color:var(--mute)">Entries have closed.</span>') + '<button class="btn" data-close>Close</button></div>';
    showModal(w.name, h);
    if ($('weGo')) $('weGo').onclick = function () { var r0 = E.enterEvent(me); if (r0.err) toast(r0.err, 'alert'); else { Sound.play('coin'); toast('You have entered ' + w.name + '.', 'good'); renderTop(); } openWorldEvent(); };
  }
  function wevAnnounce(e) {
    if (e.type !== 'wevent' || e.done || E.S.watch) return false;
    modalQueue.push(function () { openWorldEvent(); });
    return true;
  }
  /* ---------- the daily challenge ---------- */
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dailyLog() { try { return JSON.parse(localStorage.getItem('con.daily') || '{}') || {}; } catch (e) { return {}; } }
  function openDaily() {
    var day = todayStr(), d = E.dailySetup(day), log = dailyLog(), mine = log[day];
    var past = Object.keys(log).sort().reverse().slice(0, 10);
    var h = '<p style="margin-top:0;font-size:15px">Everyone gets the same world today: the same map, the same nations, the same start. The game runs ' + R.DAILY.turns + ' turns at the quick pace; then your score and your rank among the nations are your result.</p>' +
      '<div class="sccard"><b style="font-size:17px">' + esc(day) + '</b><div style="margin:6px 0">You lead the <b>' + esc(R.CIVS[d.civ].name) + '</b> under ' + esc(R.CIVS[d.civ].leader) + ' on a ' + esc(d.size) + ' ' + esc(d.mapType) + ' world, with ' + d.rivals + ' rivals, at Prince.</div>' +
      (mine ? '<div>Your best today: <b>' + mine.score + '</b> (' + ordinal(mine.rank) + ' of ' + mine.of + (mine.tries > 1 ? ', ' + mine.tries + ' tries' : '') + ').</div>' : '<div style="color:var(--mute)">You have not played today\u2019s challenge yet.</div>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn primary" id="dlGo">' + (mine ? 'Try again' : 'Begin') + '</button></div></div>' +
      (past.length ? '<div class="lbl" style="margin-top:12px">Your recent results</div><table><thead><tr><th>Day</th><th>Nation</th><th class="r">Score</th><th class="r">Rank</th></tr></thead><tbody>' + past.map(function (k) { var r = log[k]; return '<tr><td>' + esc(k) + '</td><td>' + esc(r.civ) + '</td><td class="r num">' + r.score + '</td><td class="r num">' + ordinal(r.rank) + ' of ' + r.of + '</td></tr>'; }).join('') + '</tbody></table>' : '');
    showModal('Challenges', h.replace('<div class="sccard">', '<div class="lbl">Today</div><div class="sccard">') + weeklyCard() + practiceCards());
    wirePractice();
    $('wkGo').onclick = startWeekly;
    $('dlGo').onclick = function () {
      closeModal();
      if (window.Sound) Sound.init();
      me = 0; sel = null;
      E.withSeededRandom(d.seed, function () { E.newGame({ civ: d.civ, rivals: d.rivals, size: d.size, difficulty: d.difficulty, mapType: d.mapType, seed: d.seed, adv: { turns: R.DAILY.pace }, daily: day }); });
      enterGame();
      toast('Daily challenge ' + day + ': lead the ' + myCiv().name + ' for ' + R.DAILY.turns + ' turns and finish with the highest score you can.', 'good');
      startHumanTurn();
    };
  }
  /* the weekly challenge: a full game on a world shared by everyone that week */
  function weeklyLog() { try { return JSON.parse(localStorage.getItem('con.weekly') || '{}') || {}; } catch (e) { return {}; } }
  function weeklyCard() {
    var wk = E.weekKey(new Date()), d = E.weeklySetup(wk), mine = weeklyLog()[wk];
    return '<div class="sccard" style="margin-top:12px"><b style="font-size:17px">This week: ' + esc(wk) + '</b><div style="margin:6px 0">A full game: the <b>' + esc(R.CIVS[d.civ].name) + '</b> on a ' + esc(d.size) + ' ' + esc(d.mapType) + ' world with ' + d.rivals + ' rivals, at ' + esc((R.DIFFICULTY[d.difficulty] || {}).name || d.difficulty) + '. Play it to the end; your best result of the week is kept.</div>' +
      (mine ? '<div>Your best this week: <b>' + mine.score + '</b>' + (mine.won ? ', a ' + esc(mine.how) + ' victory' : '') + ' in ' + esc(mine.year) + '.</div>' : '<div style="color:var(--mute)">Not played yet this week.</div>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn primary" id="wkGo">' + (mine ? 'Play again' : 'Begin') + '</button></div></div>';
  }
  function startWeekly() {
    var wk = E.weekKey(new Date()), d = E.weeklySetup(wk);
    closeModal(); if (window.Sound) Sound.init(); me = 0; sel = null;
    E.withSeededRandom(d.seed, function () { E.newGame({ civ: d.civ, rivals: d.rivals, size: d.size, difficulty: d.difficulty, mapType: d.mapType, seed: d.seed, adv: { turns: R.WEEKLY.pace }, weekly: wk }); });
    enterGame(); toast('Weekly challenge ' + wk + ': lead the ' + myCiv().name + ' to victory.', 'good'); startHumanTurn();
  }
  function recordWeekly() {
    var S = E.S; if (!S.weekly) return null;
    var o = S.over || {}, res = { score: E.score(me), won: !!o.win, how: o.how || 'unfinished', year: E.yearOf(S.turn), civ: myCiv().name };
    var log = weeklyLog(), old = log[S.weekly.week];
    if (!old || (res.won && !old.won) || (res.won === old.won && res.score > old.score)) log[S.weekly.week] = res;
    try { localStorage.setItem('con.weekly', JSON.stringify(log)); } catch (e) { }
    return log[S.weekly.week];
  }
  /* called when a daily game ends: keep the best result of the day */
  function recordDaily() {
    var S = E.S; if (!S.daily) return null;
    var rows = S.civs.filter(function (o) { return E.isNation(o); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
    var res = { score: E.score(me), rank: rows.map(function (o) { return o.id; }).indexOf(me) + 1, of: rows.length, civ: myCiv().name, turn: S.turn };
    var log = dailyLog(), old = log[S.daily.date];
    res.tries = (old ? old.tries || 1 : 0) + 1;
    if (!old || res.score > old.score) log[S.daily.date] = res; else old.tries = res.tries;
    try { localStorage.setItem('con.daily', JSON.stringify(log)); } catch (e) { }
    return log[S.daily.date];
  }

  /* ---------- the map editor ----------
     Paint terrain, rivers and resources, place starting positions, then save the map, export it as a file, or play
     it. Left button paints, right button (or the arrow keys) moves the map, the wheel zooms. */
  var ED = { tool: 'grass', size: 1, res: 'wheat', undo: [], name: 'My map', stroke: null, slot: 0, csize: 3, nw: Object.keys(R.NATURAL)[0] };
  var ED_TERRAIN = ['ocean', 'grass', 'plains', 'desert', 'tundra', 'forest', 'jungle', 'swamp', 'hills', 'mountains', 'glacier'];
  function savedMaps() { try { return JSON.parse(localStorage.getItem('con.maps') || '[]') || []; } catch (e) { return []; } }
  function storeMaps(l) { try { localStorage.setItem('con.maps', JSON.stringify(l)); return true; } catch (e) { toast('Browser storage is full: export the map as a file instead.', 'alert'); return false; } }
  function blankMap(w, h, fill) { return { v: 1, name: 'My map', w: w, h: h, t: new Array(w * h + 1).join(fill === 'grass' ? 'g' : 'o'), r: new Array(w * h + 1).join('0'), sp: { 0: '' }, starts: [] }; }
  function openEditorMenu() {
    var maps = savedMaps();
    var h = '<div class="sccard"><b>A new map</b><div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap;margin-top:6px">' +
      '<label>Size <select id="edSize"><option value="44x30">Small (44 \u00d7 30)</option><option value="58x38" selected>Standard (58 \u00d7 38)</option><option value="72x46">Large (72 \u00d7 46)</option><option value="96x62">Huge (96 \u00d7 62)</option></select></label>' +
      '<label>Start from <select id="edFrom"><option value="ocean">Open ocean</option><option value="grass">All grassland</option><option value="continents">A random world: continents</option><option value="pangaea">A random world: pangaea</option><option value="archipelago">A random world: archipelago</option><option value="fractal">A random world: fractal</option></select></label>' +
      '<button class="btn primary" id="edNew">Create</button></div></div>' +
      '<div class="lbl" style="margin-top:12px">Your maps</div>' + (maps.length ? '<table><tbody>' + maps.map(function (m, i) { return '<tr><td><b>' + esc(m.name) + '</b> <span style="color:var(--mute)">' + m.w + ' \u00d7 ' + m.h + ', ' + (m.starts || []).length + ' starts</span></td><td style="text-align:right;white-space:nowrap"><button class="btn" data-edplay="' + i + '">Play</button> <button class="btn" data-edopen="' + i + '">Edit</button> <button class="btn" data-eddel="' + i + '">Delete</button></td></tr>'; }).join('') + '</tbody></table>' : '<p style="color:var(--mute)">None yet.</p>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn" id="edImport">Open a map file\u2026</button></div>';
    showModal('Map editor', h);
    $('edNew').onclick = function () {
      var wh = $('edSize').value.split('x').map(Number), from = $('edFrom').value, m;
      if (from === 'ocean' || from === 'grass') m = blankMap(wh[0], wh[1], from);
      else {
        var key = { 44: 'small', 58: 'standard', 72: 'large', 96: 'huge' }[wh[0]] || 'standard';
        E.newGame({ civ: 0, rivals: 1, size: key, mapType: from, allAI: true, adv: { shape: 'flat', nw: 'none', huts: 'none' } });
        m = E.mapFromState('My map'); m.starts = [];
      }
      closeModal(); editMap(m);
    };
    $('mbody').querySelectorAll('[data-edopen]').forEach(function (b) { b.onclick = function () { closeModal(); editMap(savedMaps()[+b.dataset.edopen]); }; });
    $('mbody').querySelectorAll('[data-edplay]').forEach(function (b) { b.onclick = function () { closeModal(); playMapDialog(savedMaps()[+b.dataset.edplay]); }; });
    $('mbody').querySelectorAll('[data-eddel]').forEach(function (b) { b.onclick = function () { var l = savedMaps(); l.splice(+b.dataset.eddel, 1); storeMaps(l); openEditorMenu(); }; });
    $('edImport').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.chronmap,.json';
      inp.onchange = function () { var f = inp.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { try { var m = JSON.parse(rd.result); if (!m.t || !m.w || !m.h || m.t.length !== m.w * m.h) throw new Error('not a map'); closeModal(); editMap(m); } catch (e) { toast('That file is not a Chronicle of Nations map.', 'alert'); } }; rd.readAsText(f); };
      inp.click();
    };
  }
  function editMap(m) {
    if (window.Sound) Sound.init();
    ED.name = m.name || 'My map'; ED.undo = []; ED.map0 = m;
    var mm = JSON.parse(JSON.stringify(m)); if (mm.sp && mm.sp[0] === '') delete mm.sp[0];
    var extras = { cities: mm.cities || [], cs: mm.cs || [], camps: mm.camps || [], nw: mm.nw || {}, startCivs: mm.startCivs || [], scen: mm.scen || null };
    delete mm.cities; delete mm.cs; delete mm.camps; delete mm.nw; delete mm.startCivs; delete mm.scen;
    mm.sp = mm.sp || {};
    var hasRes = Object.keys(mm.sp).length > 0;
    // two placeholder nations (needed by the game, never shown) stand on fixed spots so even an all-ocean map works
    E.newGame({ civ: 0, rivals: 1, size: 'small', map: Object.assign({}, mm, { sp: hasRes ? mm.sp : { 0: 'none' }, starts: [[0, 0], [1, 0]], keepOrder: true }), allAI: true, adv: { nw: 'none', huts: 'none', cs: 0, barbs: 'none' } });
    var S = E.S;
    S.units = []; S.cities = []; S.camps = []; S.digs = {}; S.nws = []; S.edit = 1; S.edStarts = (m.starts || []).map(function (p) { return p.slice(); });
    S.tiles.forEach(function (t) { t.own = -1; t.hut = 0; t.camp = 0; delete t.cove; delete t.nw; if (!hasRes) t.sp = null; });
    S.civs.forEach(function (c) { if (c.explored) c.explored = null; });
    S.edCities = extras.cities; S.edCS = extras.cs; S.edStartCivs = extras.startCivs; S.edScen = extras.scen;
    Object.keys(extras.nw).forEach(function (i) { var t0 = S.tiles[E.idx(+i % m.w, Math.floor(+i / m.w))]; if (t0) { t0.nw = extras.nw[i]; S.nws.push({ k: t0.nw, x: +i % m.w, y: Math.floor(+i / m.w) }); } });
    extras.camps.forEach(function (i) { var t0 = S.tiles[E.idx(i % m.w, Math.floor(i / m.w))]; if (t0) t0.camp = 1; });
    if (E.reindex) E.reindex();
    me = 0; sel = null; started = true; overShown = false; queue = []; modalQueue = [];
    $('start').hidden = true; $('top').hidden = true; $('panel').hidden = true; $('right').hidden = true; $('toasts').innerHTML = '';
    document.body.classList.add('editing');
    view.z = 0.9; centerOn(Math.floor(S.w / 2), Math.floor(S.h / 2), true);
    updateVis(); Render.setGroundCache(true); renderEditor(); dirty = miniDirty = true;
  }
  function editing() { return !!(E.S && E.S.edit && started); }
  function renderEditor() {
    var p = $('edPanel'); if (!editing()) { p.hidden = true; return; }
    p.hidden = false;
    var land = E.S.tiles.filter(function (t) { return t.t !== 'ocean'; }).length, n = E.S.tiles.length;
    var resKeys = Object.keys(R.SPECIALS).sort(function (a, b) { return R.SPECIALS[a].name.localeCompare(R.SPECIALS[b].name); });
    p.innerHTML = '<div class="row" style="gap:6px"><input id="edName" value="' + esc(ED.name) + '" style="flex:1;font:600 15px inherit;background:#151a18;color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:4px 7px"></div>' +
      '<div class="lbl">Terrain</div><div class="edgrid">' + ED_TERRAIN.map(function (k) { return '<button class="edtool' + (ED.tool === k ? ' on' : '') + '" data-edt="' + k + '"><i style="background:' + edColor(k) + '"></i>' + R.TERRAIN[k].name + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Features</div><div class="edgrid">' +
      [['river', 'River'], ['unriver', 'Remove river'], ['res', 'Resource'], ['unres', 'Remove resource']].map(function (q) { return '<button class="edtool' + (ED.tool === q[0] ? ' on' : '') + '" data-edt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Places</div><div class="edgrid">' +
      [['start', 'Start position'], ['city', 'City'], ['citystate', 'City-state'], ['camp', 'Barbarian camp'], ['nwonder', 'Natural wonder'], ['erase', 'Remove a place']].map(function (q) { return '<button class="edtool' + (ED.tool === q[0] ? ' on' : '') + '" data-edt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      (ED.tool === 'city' ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px"><label>For <select id="edSlot">' + (E.S.edStarts.length ? E.S.edStarts.map(function (p0, i) { return '<option value="' + i + '"' + (ED.slot === i ? ' selected' : '') + '>start ' + (i + 1) + (E.S.edStartCivs[i] ? ' (' + esc(E.S.edStartCivs[i]) + ')' : '') + '</option>'; }).join('') : '<option value="">place a start first</option>') + '</select></label><label>Size <select id="edCSize">' + [1, 3, 5, 8, 12].map(function (n0) { return '<option' + (ED.csize === n0 ? ' selected' : '') + '>' + n0 + '</option>'; }).join('') + '</select></label></div>' : '') +
      (ED.tool === 'nwonder' ? '<label style="display:flex;gap:6px;margin-top:5px">Wonder <select id="edNw">' + Object.keys(R.NATURAL).map(function (k) { return '<option value="' + k + '"' + (ED.nw === k ? ' selected' : '') + '>' + esc(R.NATURAL[k].name) + '</option>'; }).join('') + '</select></label>' : '') +
      edStartsHtml() + edScenHtml() +
      '<label style="display:flex;gap:6px;align-items:center;margin-top:4px">Resource <select id="edRes">' + resKeys.map(function (k) { return '<option value="' + k + '"' + (ED.res === k ? ' selected' : '') + '>' + esc(R.SPECIALS[k].name) + '</option>'; }).join('') + '</select></label>' +
      '<div class="lbl">Brush</div><div class="seg">' + [1, 2, 3].map(function (s) { return '<button data-eds="' + s + '"' + (ED.size === s ? ' class="on"' : '') + '>' + (s * 2 - 1) + '\u00d7' + (s * 2 - 1) + '</button>'; }).join('') + '</div>' +
      '<div style="font-size:12.5px;color:var(--mute);margin:8px 0">' + E.S.w + ' \u00d7 ' + E.S.h + ' \u00b7 ' + Math.round(land / n * 100) + '% land \u00b7 ' + (E.S.edStarts || []).length + ' start positions' + ((E.S.edStarts || []).length < 2 ? ' (place at least 2, or the game chooses)' : '') + '<br>Left button paints \u00b7 right button drags the map \u00b7 Ctrl+Z undoes</div>' +
      '<div class="go" style="margin:0;justify-content:flex-start;flex-wrap:wrap;gap:6px"><button class="btn" id="edUndo"' + (ED.undo.length ? '' : ' disabled') + '>Undo</button><button class="btn primary" id="edSave">Save</button><button class="btn" id="edExport">Export file</button><button class="btn" id="edPlay">Play this map</button><button class="btn" id="edQuit">Leave</button></div>';
    p.querySelectorAll('[data-edt]').forEach(function (b) { b.onclick = function () { ED.tool = b.dataset.edt; renderEditor(); }; });
    p.querySelectorAll('[data-eds]').forEach(function (b) { b.onclick = function () { ED.size = +b.dataset.eds; renderEditor(); }; });
    $('edRes').onchange = function () { ED.res = this.value; ED.tool = 'res'; renderEditor(); };
    if ($('edSlot')) $('edSlot').onchange = function () { ED.slot = +this.value; };
    if ($('edCSize')) $('edCSize').onchange = function () { ED.csize = +this.value; };
    if ($('edNw')) $('edNw').onchange = function () { ED.nw = this.value; };
    p.querySelectorAll('[data-edsc]').forEach(function (s0) { s0.onchange = function () { E.S.edStartCivs[+s0.dataset.edsc] = s0.value || null; renderEditor(); }; });
    bindScenEditor(p);
    $('edName').oninput = function () { ED.name = this.value || 'My map'; };
    $('edUndo').onclick = edUndo;
    $('edSave').onclick = function () {
      var m = E.mapFromState(ED.name); var l = savedMaps(), at = -1;
      l.forEach(function (q, i) { if (q.name === m.name) at = i; });
      if (at >= 0) l[at] = m; else l.push(m);
      if (storeMaps(l)) toast('Saved \u201c' + m.name + '\u201d. Find it under Map editor on the start screen.', 'good');
    };
    $('edExport').onclick = function () {
      var m = E.mapFromState(ED.name), blob = new Blob([JSON.stringify(m)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = (ED.name.replace(/[^A-Za-z0-9 _-]/g, '') || 'map') + '.chronmap'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
    $('edPlay').onclick = function () { playMapDialog(E.mapFromState(ED.name)); };
    $('edQuit').onclick = function () { leaveEditor(); };
  }
  function edStartsHtml() {
    var st = E.S.edStarts || []; if (!st.length) return '';
    return '<div class="lbl">Nations at the starts</div>' + st.map(function (p0, i) {
      return '<label style="display:flex;gap:6px;align-items:center;margin:2px 0">Start ' + (i + 1) + ' <select data-edsc="' + i + '" style="flex:1"><option value="">any nation</option>' + R.CIVS.map(function (c) { return '<option' + (E.S.edStartCivs[i] === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>';
    }).join('');
  }
  var GOAL_KINDS = { cities: 'Rule N cities', wonders: 'Build N world wonders', wonder: 'Build a wonder', routes: 'Run N trade routes', gold: 'Hold N gold', capitals: 'Hold N enemy capitals', overseas: 'Hold N cities overseas', allies: 'Have N allies', tech: 'Discover a technology', keepcap: 'Keep your capital', score: 'Lead the world at the end' };
  function goalText(g) {
    var n = g.n || 1;
    return g.k === 'cities' ? 'Rule ' + n + ' cities' : g.k === 'wonders' ? 'Build ' + n + ' world wonders' : g.k === 'wonder' ? 'Build ' + ((B[g.w] || {}).name || 'a wonder') : g.k === 'routes' ? 'Run ' + n + ' trade routes' :
      g.k === 'gold' ? 'Hold ' + n + ' gold' : g.k === 'capitals' ? 'Hold ' + n + ' enemy capital' + (n > 1 ? 's' : '') : g.k === 'overseas' ? 'Hold ' + n + ' cities beyond your home continent' : g.k === 'allies' ? 'Have ' + n + ' allies (nations or city-states)' :
      g.k === 'tech' ? 'Discover ' + ((E.TECH[g.w] || {}).name || 'a technology') : g.k === 'keepcap' ? 'Keep your own capital' : 'Lead the world when time runs out';
  }
  function edScenHtml() {
    var sc = E.S.edScen;
    var h = '<div class="lbl">Scenario</div><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="edScOn"' + (sc ? ' checked' : '') + '> Give this map goals and a time limit</label>';
    if (!sc) return h;
    var wonders = Object.keys(B).filter(function (k) { return B[k].wonder; }), techs = R.TECHS;
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:5px 0"><label>Turns <input id="edScT" type="number" min="20" max="400" value="' + sc.turns + '" style="width:62px"></label><label>Starting era <select id="edScE">' + [0, 1, 2, 3].map(function (e0) { return '<option value="' + e0 + '"' + (sc.era === e0 ? ' selected' : '') + '>' + esc(R.ERAS[e0]) + '</option>'; }).join('') + '</select></label></div>' +
      '<textarea id="edScB" rows="2" placeholder="A line to set the scene" style="width:100%;font:13px inherit;background:#151a18;color:var(--ink);border:1px solid var(--line);border-radius:6px">' + esc(sc.blurb || '') + '</textarea>';
    h += sc.goals.map(function (g, i) {
      var needN = ['cities', 'wonders', 'routes', 'gold', 'capitals', 'overseas', 'allies'].indexOf(g.k) >= 0;
      return '<div style="display:flex;gap:4px;align-items:center;margin:3px 0"><select data-gk="' + i + '" style="flex:1">' + Object.keys(GOAL_KINDS).map(function (k) { return '<option value="' + k + '"' + (g.k === k ? ' selected' : '') + '>' + GOAL_KINDS[k] + '</option>'; }).join('') + '</select>' +
        (needN ? '<input data-gn="' + i + '" type="number" min="1" max="5000" value="' + (g.n || 1) + '" style="width:56px">' : '') +
        (g.k === 'wonder' ? '<select data-gw="' + i + '" style="max-width:110px">' + wonders.map(function (k) { return '<option value="' + k + '"' + (g.w === k ? ' selected' : '') + '>' + esc(B[k].name) + '</option>'; }).join('') + '</select>' : '') +
        (g.k === 'tech' ? '<select data-gw="' + i + '" style="max-width:110px">' + techs.map(function (t) { return '<option value="' + t.id + '"' + (g.w === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>' : '') +
        '<button class="btn" data-gx="' + i + '" style="min-height:26px;padding:0 7px">\u00d7</button></div>';
    }).join('') + '<button class="btn" id="edScAdd" style="margin-top:3px">Add a goal</button>';
    return h;
  }
  function bindScenEditor(p) {
    var S = E.S;
    $('edScOn').onchange = function () { S.edScen = this.checked ? { turns: 150, era: 0, blurb: '', goals: [{ k: 'cities', n: 8, text: 'Rule 8 cities' }] } : null; renderEditor(); };
    if (!S.edScen) return;
    var sc = S.edScen, fix = function () { sc.goals.forEach(function (g) { g.text = goalText(g); }); };
    $('edScT').onchange = function () { sc.turns = Math.max(20, Math.min(400, +this.value || 150)); };
    $('edScE').onchange = function () { sc.era = +this.value; };
    $('edScB').oninput = function () { sc.blurb = this.value; };
    p.querySelectorAll('[data-gk]').forEach(function (s0) { s0.onchange = function () { var g = sc.goals[+s0.dataset.gk]; g.k = s0.value; g.n = g.n || 1; if (g.k === 'wonder') g.w = 'pyramids'; if (g.k === 'tech') g.w = R.TECHS[R.TECHS.length - 1].id; fix(); renderEditor(); }; });
    p.querySelectorAll('[data-gn]').forEach(function (s0) { s0.onchange = function () { sc.goals[+s0.dataset.gn].n = Math.max(1, +s0.value || 1); fix(); }; });
    p.querySelectorAll('[data-gw]').forEach(function (s0) { s0.onchange = function () { sc.goals[+s0.dataset.gw].w = s0.value; fix(); }; });
    p.querySelectorAll('[data-gx]').forEach(function (b0) { b0.onclick = function () { sc.goals.splice(+b0.dataset.gx, 1); renderEditor(); }; });
    $('edScAdd').onclick = function () { sc.goals.push({ k: 'wonders', n: 2 }); fix(); renderEditor(); };
  }
  function edColor(k) { return ({ ocean: '#2d6a9a', grass: '#5d9a3a', plains: '#a8a048', desert: '#e0c888', tundra: '#a0a890', forest: '#2f6a2f', jungle: '#2f7a40', swamp: '#4a6a50', hills: '#8a7a4a', mountains: '#8a8a8a', glacier: '#e8f0f4' })[k] || '#888'; }
  function leaveEditor() { if (E.S) E.S.edit = 0; document.body.classList.remove('editing'); $('edPanel').hidden = true; backToStart(); }
  function edTiles(x, y) {
    var out = [], r = ED.size - 1;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) if (E.inb(x + dx, y + dy)) out.push([x + dx, y + dy]);
    return out;
  }
  function edPaint(t) {
    var S = E.S, x = t[0], y = t[1]; if (!E.inb(x, y)) return;
    var st = ED.stroke; if (!st) return;
    function keep(i) { if (!(i in st.before)) st.before[i] = JSON.stringify(S.tiles[i]); }
    if (['city', 'citystate', 'camp', 'nwonder', 'erase'].indexOf(ED.tool) >= 0) {
      if (st.didPlace) return; st.didPlace = 1;
      st.places0 = st.places0 || JSON.stringify({ c: S.edCities, cs: S.edCS }); var i0 = E.idx(x, y); keep(i0);
      var tl = S.tiles[i0], land = tl.t !== 'ocean';
      var rmPlace = function () {
        S.edCities = S.edCities.filter(function (q) { return q.x !== x || q.y !== y; }); S.edCS = S.edCS.filter(function (q) { return q[0] !== x || q[1] !== y; });
        tl.camp = 0; if (tl.nw) { S.nws = S.nws.filter(function (w) { return w.x !== x || w.y !== y; }); delete tl.nw; }
      };
      if (ED.tool === 'erase') { rmPlace(); }
      else if (ED.tool === 'nwonder') { var N = R.NATURAL[ED.nw || Object.keys(R.NATURAL)[0]]; if ((N.kind === 'water') !== !land) { toast(N.name + (N.kind === 'water' ? ' goes in the sea.' : ' goes on land.'), 'alert'); return; } rmPlace(); tl.nw = ED.nw || Object.keys(R.NATURAL)[0]; S.nws.push({ k: tl.nw, x: x, y: y }); }
      else if (!land) { toast('That goes on land.', 'alert'); return; }
      else if (ED.tool === 'camp') { rmPlace(); tl.camp = 1; }
      else if (ED.tool === 'citystate') { rmPlace(); S.edCS.push([x, y]); }
      else if (ED.tool === 'city') {
        if (!S.edStarts.length || ED.slot == null || !S.edStarts[ED.slot]) { toast('Place a start position first: a city belongs to the nation at one of the starts.', 'alert'); return; }
        rmPlace(); S.edCities.push({ x: x, y: y, slot: ED.slot, size: ED.csize || 3 });
      }
      st.dirty = true; dirty = miniDirty = true; return;
    }
    if (ED.tool === 'start') {
      if (st.didStart) return; st.didStart = 1;
      st.starts0 = st.starts0 || JSON.stringify(S.edStarts); st.places0 = st.places0 || JSON.stringify({ c: S.edCities, cs: S.edCS, sc: S.edStartCivs });
      var k = S.edStarts.findIndex(function (p) { return p[0] === x && p[1] === y; });
      if (k >= 0) {
        S.edStarts.splice(k, 1); S.edStartCivs.splice(k, 1);
        S.edCities = S.edCities.filter(function (q) { return q.slot !== k; }).map(function (q) { if (q.slot > k) q.slot--; return q; });
      }
      else if (E.tile(x, y).t === 'ocean') toast('A start must be on land.', 'alert');
      else if (S.edStarts.length >= 16) toast('Sixteen starts at most.', 'alert');
      else S.edStarts.push([x, y]);
    } else edTiles(x, y).forEach(function (p) {
      var i = E.idx(p[0], p[1]), tl = S.tiles[i]; keep(i);
      if (ED_TERRAIN.indexOf(ED.tool) >= 0) { tl.t = ED.tool; if (ED.tool === 'ocean') { tl.river = 0; tl.sp = null; } else if (tl.sp && R.SPECIALS[tl.sp] && R.SPECIALS[tl.sp].on && R.SPECIALS[tl.sp].on.indexOf(tl.t) < 0) tl.sp = null; }
      else if (ED.tool === 'river') { if (tl.t !== 'ocean') tl.river = 1; }
      else if (ED.tool === 'unriver') tl.river = 0;
      else if (ED.tool === 'res') { if (p[0] === x && p[1] === y) tl.sp = ED.res; }
      else if (ED.tool === 'unres') tl.sp = null;
    });
    st.dirty = true; dirty = miniDirty = true;
  }
  function edStrokeStart(t) { ED.stroke = { before: {} }; edPaint(t); }
  function edStrokeEnd() {
    var st = ED.stroke; ED.stroke = null; if (!st) return;
    if (Object.keys(st.before).length || st.starts0 || st.places0) { ED.undo.push(st); if (ED.undo.length > 40) ED.undo.shift(); }
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function edUndo() {
    var st = ED.undo.pop(); if (!st) return;
    for (var i in st.before) E.S.tiles[+i] = JSON.parse(st.before[i]);
    if (st.starts0) E.S.edStarts = JSON.parse(st.starts0);
    if (st.places0) { var pl = JSON.parse(st.places0); E.S.edCities = pl.c; E.S.edCS = pl.cs; if (pl.sc) E.S.edStartCivs = pl.sc; E.S.nws = []; E.S.tiles.forEach(function (t0, i) { if (t0.nw) E.S.nws.push({ k: t0.nw, x: E.xOf(i), y: E.yOf(i) }); }); }
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function playMapDialog(m) {
    var n = (m.starts || []).length, maxR = Math.max(1, Math.min(11, (n || 8) - 1));
    var set = (m.startCivs || []).filter(function (x0) { return x0; }), choices = set.length ? set : R.CIVS.map(function (c) { return c.name; });
    showModal('Play \u201c' + (m.name || 'this map') + '\u201d', '<p style="margin-top:0">' + (n >= 2 ? 'The map has ' + n + ' start positions; nations are placed on them at random.' : 'The map has no start positions, so the game chooses good sites.') + '</p>' +
      (m.scen ? '<div class="sccard" style="margin-bottom:8px"><b>A scenario</b>' + (m.scen.blurb ? '<div style="margin:4px 0">' + esc(m.scen.blurb) + '</div>' : '') + '<div style="color:var(--mute)">' + m.scen.turns + ' turns, from the ' + esc(R.ERAS[m.scen.era || 0]) + ' era. Goals:</div><ul style="margin:2px 0;padding-left:18px">' + m.scen.goals.map(function (g) { return '<li>' + esc(g.text || goalText(g)) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="row" style="gap:10px;justify-content:flex-start;flex-wrap:wrap"><label>Nation <select id="pmCiv">' + choices.map(function (nm0) { var i = civIndex(nm0); return '<option value="' + i + '"' + (i === opt.civ ? ' selected' : '') + '>' + esc(nm0) + '</option>'; }).join('') + '</select></label>' +
      '<label>Rivals <select id="pmRiv">' + Array.from({ length: maxR }, function (_, i) { return '<option' + (i + 1 === Math.min(maxR, 4) ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulty <select id="pmDif">' + Object.keys(R.DIFFICULTY).map(function (k) { return '<option value="' + k + '"' + (k === opt.difficulty ? ' selected' : '') + '>' + esc(R.DIFFICULTY[k].name || k) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="go"><button class="btn primary" id="pmGo">Begin</button><button class="btn" data-close>Cancel</button></div>');
    $('pmGo').onclick = function () {
      var civ0 = +$('pmCiv').value, riv = +$('pmRiv').value, dif = $('pmDif').value, area = m.w * m.h;
      var size = area < 1600 ? 'small' : area < 2600 ? 'standard' : area < 3800 ? 'large' : 'huge';
      closeModal(); document.body.classList.remove('editing'); $('edPanel').hidden = true;
      var civStarts = {}; (m.startCivs || []).forEach(function (nm0, i) { if (nm0 && m.starts[i]) civStarts[nm0] = m.starts[i]; });
      var mm = Object.assign({}, m, { civStarts: civStarts });
      if (set.length) riv = Math.max(riv, Math.min(maxR, set.length - 1));
      var o = { civ: civ0, rivals: riv, size: size, difficulty: dif, map: mm, civs: set.length ? set : null };
      if (m.scen) { o.scenario = { id: 'custom', name: m.name || 'Your scenario', turns: m.scen.turns, goals: m.scen.goals.map(function (g) { return { k: g.k, n: g.n, w: g.w, text: g.text || goalText(g) }; }), you: set }; o.adv = { era: m.scen.era || 0 }; }
      startPrepared(o, m.scen ? (m.name || 'Your scenario') + ': ' + o.scenario.goals.map(function (g) { return g.text.toLowerCase(); }).join(', ') + ', within ' + m.scen.turns + ' turns.' : 'The ' + R.CIVS[civ0].name + ' begin their story on \u201c' + (m.name || 'your map') + '\u201d.');
    };
  }
  $('scenBtn').onclick = openScenarios;
  $('dailyBtn').onclick = openDaily;
  $('editBtn').onclick = openEditorMenu;
  /* ---------- hotseat: two to four players on one computer ----------
     Each player sees only their own map and news. Between turns a screen hides the map until the next player is ready.
     Events that happen while one player is at the keys wait in hotQ for the others. */
  var hotQ = {}, hotSizes = {};
  function hotPush(e) {
    if (!E.S || !E.hotseat()) return;
    E.humans().forEach(function (h) { if (h.id !== me) (hotQ[h.id] = hotQ[h.id] || []).push(e); });
  }
  function hotLabel(cid) { var hs = E.humans(), i = 0; hs.forEach(function (h, k) { if (h.id === cid) i = k; }); return 'Player ' + (i + 1) + ' of ' + hs.length; }
  function hotHandTo(cid, then) {
    hotQ[me] = queue; hotSizes[me] = sizesBefore;
    me = cid; E.S.hotCur = cid; sel = null;
    queue = hotQ[cid] || []; hotQ[cid] = [];
    sizesBefore = hotSizes[cid] || null;
    hideDigest(); if (modalOpen) closeModal();
    $('toasts').innerHTML = '';
    var cv = E.civ(cid), el = $('pass');
    el.innerHTML = '<div class="pcard"><div class="lbl">' + esc(hotLabel(cid)) + ' \u00b7 turn ' + E.S.turn + ' \u00b7 ' + esc(E.yearOf(E.S.turn)) + '</div>' +
      '<h2><i style="background:' + cv.color + '"></i>The ' + esc(cv.name) + '</h2>' +
      '<p>Pass the computer to the player leading the ' + esc(cv.name) + '. Everyone else, look away from the screen.</p>' +
      '<p style="font-size:13.5px;color:var(--mute)">(Click the button, or press Tab and then Enter. Enter alone does nothing here, so a quick tap cannot skip this screen.)</p><button class="btn primary" id="passGo">I lead the ' + esc(cv.name) + ': start my turn</button></div>';
    el.hidden = false; document.body.classList.add('passing'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    autosave();
    $('passGo').onclick = function () {
      el.hidden = true; document.body.classList.remove('passing');
      var c = E.citiesOf(me)[0], u = E.unitsOf(me)[0];
      if (c) centerOn(c.x, c.y, true); else if (u) centerOn(u.x, u.y, true);
      updateVis(); renderTop(); renderPanel(); dirty = miniDirty = true;
      then();
    };
  }
  /* the player whose turn it is after loading a game */
  function loadMe() {
    var S = E.S; if (S.hot && S.hotCur != null && S.civs[S.hotCur] && S.civs[S.hotCur].alive) return S.hotCur;
    var h = S.civs.filter(function (c) { return c.human; })[0]; return h ? h.id : 0;
  }
  /* ---------- nations of your own ----------
     Made on the start screen and kept in this browser (localStorage 'con.nations'). A nation borrows an ability,
     a unique unit and a unique building from the nations of the game; its leader's looks are chosen here too. */
  var NAT_KEY = 'con.nations';
  function myNations() { try { return JSON.parse(localStorage.getItem(NAT_KEY) || '[]'); } catch (e) { return []; } }
  function saveNations(l) { try { localStorage.setItem(NAT_KEY, JSON.stringify(l)); } catch (e) { toast('Could not save the nation in this browser.', 'alert'); } }
  /* every nation of your own in R.CIVS gets its leader's looks (also those that came with a saved game) */
  function syncLooks() { R.CIVS.forEach(function (c) { if (c.custom) Render.addLook(c.name, c.look, c.style); }); }
  myNations().forEach(function (t) { E.registerNation(t); });
  syncLooks();

  var HAT_NAMES = { laurel: 'Laurel wreath', crown: 'Crown', tiara: 'Tiara', turban: 'Turban', turbancrown: 'Crowned turban', helmet: 'Crested helmet', vhelm: 'Horned helmet', furhat: 'Fur hat', feathers: 'Feather crown',
    headband: 'Headband', nemes: 'Royal headcloth', mianguan: 'Tasselled crown', eboshi: 'Court cap', gat: 'Wide-brimmed hat', keffiyeh: 'Headscarf', llautu: 'Fringed band', bicorne: 'Bicorne', tophat: 'Top hat', pickelhaube: 'Spiked helmet' };
  var SKINS = [['#f0c8a8', 'Fair'], ['#e0b896', 'Light'], ['#c09068', 'Olive'], ['#a8714a', 'Brown'], ['#6e4a2e', 'Dark brown'], ['#5a3a24', 'Deep']];
  var STYLES = [['classical', 'Classical (columns and tiles)'], ['european', 'European (timber and stone)'], ['asian', 'East Asian (curved roofs)'], ['babylonian', 'Middle Eastern (mud brick and domes)'], ['tropical', 'Tropical (thatch and wood)'], ['celtic', 'Northern (roundhouses)']];

  function openNationMaker(edit) {
    var base = R.CIVS.slice(0, E.BASE_CIVS);
    var t = edit ? JSON.parse(JSON.stringify(edit)) : { name: '', land: '', leader: '', color: '#3a8a9a', style: 'classical', src: 0, uu: base[0].uu, ub: base[0].ub, earthAs: base[0].name, cities: [], look: { hat: 'crown', robe: '#2a4a6a', trim: '#d9b24a', skin: '#e0b896', female: false } };
    var srcI = 0; base.forEach(function (c, i) { if (edit && c.ability.name === edit.ability.name) srcI = i; });
    function opt(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    var row = function (lbl, inner) { return '<label class="nm-row"><span>' + lbl + '</span>' + inner + '</label>'; };
    var h = '<div class="nm-grid"><div>' +
      row('Nation (plural)', '<input id="nmName" maxlength="24" placeholder="e.g. Lyrians" value="' + esc(t.name) + '">') +
      row('Land', '<input id="nmLand" maxlength="24" placeholder="e.g. Lyria" value="' + esc(t.land) + '">') +
      row('Leader', '<input id="nmLeader" maxlength="28" placeholder="e.g. Queen Ama" value="' + esc(t.leader) + '">') +
      row('Colour', '<input type="color" id="nmColor" value="' + esc(t.color) + '">') +
      row('Ability', '<select id="nmAb">' + base.map(function (c, i) { return opt(i, c.ability.name + ' (from the ' + c.name + ')', i === srcI); }).join('') + '</select>') +
      '<div class="setnote" id="nmAbD"></div>' +
      row('Unique unit', '<select id="nmUU">' + base.map(function (c) { return opt(c.uu, U[c.uu].name + ' (replaces ' + U[U[c.uu].replaces].name + ')', c.uu === t.uu); }).join('') + '</select>') +
      row('Unique building', '<select id="nmUB">' + base.map(function (c) { return opt(c.ub, B[c.ub].name + ' (replaces ' + B[B[c.ub].replaces].name + ')', c.ub === t.ub); }).join('') + '</select>') +
      row('Cities look', '<select id="nmStyle">' + STYLES.map(function (s) { return opt(s[0], s[1], s[0] === t.style); }).join('') + '</select>') +
      row('Homeland on the Earth map', '<select id="nmEarth">' + base.map(function (c) { return opt(c.name, 'Where the ' + c.name + ' begin', c.name === t.earthAs); }).join('') + '</select>') +
      '</div><div><canvas id="nmPortrait" width="192" height="192" style="width:144px;height:144px;border-radius:12px;display:block;margin:0 auto 10px"></canvas>' +
      row('Headwear', '<select id="nmHat">' + Render.hats.map(function (k) { return opt(k, HAT_NAMES[k] || k, k === t.look.hat); }).join('') + '</select>') +
      row('Robe', '<input type="color" id="nmRobe" value="' + esc(t.look.robe) + '">') +
      row('Headwear colour', '<input type="color" id="nmTrim" value="' + esc(t.look.trim) + '">') +
      row('Skin', '<select id="nmSkin">' + SKINS.map(function (s) { return opt(s[0], s[1], s[0] === t.look.skin); }).join('') + '</select>') +
      '<label class="nm-row"><span>Long hair</span><input type="checkbox" id="nmFem"' + (t.look.female ? ' checked' : '') + '></label>' +
      '</div></div>' +
      '<label class="nm-row" style="display:block"><span>City names, in the order they are founded (one per line or separated by commas; at least 3)</span><textarea id="nmCities" rows="4" style="width:100%;margin-top:4px">' + esc((t.cities || []).join('\n')) + '</textarea></label>' +
      '<div class="setnote" id="nmErr" style="color:#ff9f80"></div>' +
      '<div class="go"><button class="btn primary" id="nmSave">' + (edit ? 'Save changes' : 'Create the nation') + '</button>' + (edit ? '<button class="btn" id="nmDel">Delete this nation</button>' : '') + '<button class="btn" data-close>Cancel</button></div>';
    showModal(edit ? 'Edit the ' + edit.name : 'Make your own nation', h);
    $('mbody').querySelectorAll('input,textarea,select').forEach(function (el) { el.addEventListener('keydown', function (e) { e.stopPropagation(); }); });
    function look() { return { hat: $('nmHat').value, robe: $('nmRobe').value, trim: $('nmTrim').value, skin: $('nmSkin').value, female: $('nmFem').checked }; }
    function preview() {
      var nm = '\u2063preview'; Render.addLook(nm, look(), $('nmStyle').value);
      var cv = $('nmPortrait'), g = cv.getContext('2d'); g.clearRect(0, 0, 192, 192); g.drawImage(Render.portrait(nm, $('nmColor').value, 96, 'happy', 0), 0, 0, 192, 192);
      var sc = base[+$('nmAb').value]; $('nmAbD').textContent = sc.ability.desc;
    }
    ['nmHat', 'nmRobe', 'nmTrim', 'nmSkin', 'nmFem', 'nmColor', 'nmStyle', 'nmAb'].forEach(function (id) { $(id).addEventListener('input', preview); $(id).addEventListener('change', preview); });
    // choosing an ability also suggests that nation's unique unit, building and homeland, until you change them
    $('nmAb').addEventListener('change', function () { var sc = base[+this.value]; if (!edit) { $('nmUU').value = sc.uu; $('nmUB').value = sc.ub; $('nmEarth').value = sc.name; $('nmStyle').value = sc.style || 'european'; preview(); } });
    preview();
    if ($('nmDel')) $('nmDel').onclick = function () {
      if (!window.confirm('Delete the ' + edit.name + '? Saved games with them still work.')) return;
      saveNations(myNations().filter(function (n) { return n.name !== edit.name; })); E.unregisterNation(edit.name);
      if (opt0civ() >= R.CIVS.length) setStartCiv(0);
      closeModal(); renderStart(); toast('The ' + edit.name + ' are gone from this browser.');
    };
    $('nmSave').onclick = function () {
      var name = $('nmName').value.trim(), land = $('nmLand').value.trim(), leader = $('nmLeader').value.trim();
      var cities = $('nmCities').value.split(/[\n,]+/).map(function (s) { return s.trim().slice(0, 24); }).filter(Boolean);
      var err = !name ? 'Give your nation a name.' : !leader ? 'Give your nation a leader.' :
        R.CIVS.some(function (c, i) { return c.name.toLowerCase() === name.toLowerCase() && (!edit || c.name !== edit.name) ; }) ? 'There is already a nation called the ' + name + '.' :
        cities.length < 3 ? 'Give at least three city names.' : '';
      if (err) { $('nmErr').textContent = err; return; }
      var sc = base[+$('nmAb').value];
      var nt = { name: name, land: land || name, leader: leader, color: $('nmColor').value, style: $('nmStyle').value, earthAs: $('nmEarth').value,
                 ability: JSON.parse(JSON.stringify(sc.ability)), uu: $('nmUU').value, ub: $('nmUB').value, cities: cities, look: look() };
      var l = myNations().filter(function (n) { return n.name !== (edit ? edit.name : name); }); l.push(nt); saveNations(l);
      if (edit && edit.name !== name) E.unregisterNation(edit.name);
      var k = E.registerNation(nt); Render.addLook(nt.name, nt.look, nt.style);
      closeModal(); setStartCiv(k); renderStart();
      toast((edit ? 'The ' + name + ' are changed.' : 'The ' + name + ' are ready to play.') + ' They are kept in this browser.', 'good');
    };
  }
  /* ---------- ambassadors' letters ---------- */
  function showLetter(L) {
    if (!L) return runModalQueue();
    var o = E.civ(L.from), warm = L.mood >= 20, cold = L.mood <= -20;
    var h = '<div class="letter"><canvas id="ltPortrait" width="144" height="144"></canvas><div class="lhead">' + esc(E.yearOf(L.t)) + '<br>From the court of the ' + esc(o.name) + '</div>' +
      '<p class="lbody">' + (warm ? 'To our dear friends the ' : cold ? 'To the ' : 'To our neighbours the ') + esc(E.civ(L.to).name) + ',</p><p class="lbody">' + esc(L.body) + '</p>' +
      '<p class="lsign">' + (warm ? 'With warm regards,' : cold ? 'We remain watchful,' : 'Respectfully,') + '<br><b>' + esc(o.leader) + '</b></p></div>' +
      '<div class="go"><button class="btn primary" data-close>Close</button><button class="btn" id="ltTalk">Talk to ' + esc(o.leader) + '</button></div>';
    showModal('A letter from the ' + o.name, h);
    var cv = $('ltPortrait'); if (cv) cv.getContext('2d').drawImage(Render.portrait(o.name, o.color, 72, warm ? 'happy' : cold ? 'angry' : 'neutral'), 0, 0, 144, 144);
    $('ltTalk').onclick = function () { closeModal(); if (o.alive) openTalk(o); };
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-letter]'); if (!a || !E.S) return;
    var L = (E.S.letters || [])[+a.dataset.letter]; if (!L) return;
    e.preventDefault(); if (modalOpen) closeModal(); setTimeout(function () { showLetter(L); }, 30);
  });
  /* ---------- obituaries: a newspaper notice when a nation falls ---------- */
  function showObit(o) {
    if (!o) return runModalQueue();
    var yrs = function (t) { return E.yearOf(Math.max(1, t)); };
    var lines = [];
    lines.push('The ' + esc(o.name) + ' of ' + esc(o.land || o.name) + ' are no more. Their story began in ' + esc(yrs(1)) + ' and ended in ' + esc(yrs(o.t)) + '.');
    if (o.peak) lines.push('At their height' + (o.peakT ? ', around ' + esc(yrs(o.peakT)) : '') + ', they held ' + o.peak + ' cit' + (o.peak === 1 ? 'y' : 'ies') + '.');
    if (o.wonders.length) lines.push('They raised ' + (o.wonders.length === 1 ? 'the ' + esc(o.wonders[0]) : o.wonders.length + ' wonders of the world, among them the ' + esc(o.wonders.slice(0, 3).join(', the '))) + '.');
    if (o.faith) lines.push('Their people kept the faith of ' + esc(o.faith) + '.');
    if (o.moon) lines.push('They were the first people to walk on the Moon.');
    if (o.voyage) lines.push('Their sailors went round the world.');
    if (o.greats) lines.push('They gave the world ' + o.greats + ' great ' + (o.greats === 1 ? 'figure' : 'figures') + (o.golden ? ', and knew ' + o.golden + ' golden age' + (o.golden > 1 ? 's' : '') : '') + '.');
    else if (o.golden) lines.push('They knew ' + o.golden + ' golden age' + (o.golden > 1 ? 's' : '') + '.');
    if (o.wars) lines.push('They began ' + o.wars + ' war' + (o.wars > 1 ? 's' : '') + '.');
    lines.push(o.byName ? 'Their last city fell to the ' + esc(o.byName) + (o.by === me ? ' \u2014 that is, to you' : '') + '.' : 'Their last people scattered into history.');
    var h = '<div class="paper"><div class="mast">The World Chronicle</div><div class="dateline"><span>' + esc(yrs(o.t)) + '</span><span>Obituaries</span></div>' +
      '<h2><i style="background:' + o.color + '"></i>The ' + esc(o.name) + '</h2><p class="lede">' + esc(o.leader) + ' and the ' + esc(o.name) + ' pass into history</p>' +
      lines.map(function (l) { return '<p>' + l + '</p>'; }).join('') + '</div><div class="go"><button class="btn primary" data-close>Close</button></div>';
    showModal('A nation falls', h);
    if (window.Sound && Sound.anthem) Sound.anthem(o.name, (R.CIVS.filter(function (t) { return t.name === o.name; })[0] || {}).style, false, true);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-obit]'); if (!a || !E.S) return;
    var o = (E.S.obits || [])[+a.dataset.obit]; if (!o) return;
    e.preventDefault(); if (modalOpen) closeModal(); setTimeout(function () { showObit(o); }, 30);
  });
  function styleOf(cv) { var t = R.CIVS[cv.ci]; return t && t.style; }
  /* ---------- the history of a game as a video ----------
     The replay of borders (Reports → History, or a game in the Hall of Fame) is drawn frame by frame onto a 1280×720
     canvas with the title, the year and the news of the moment, and recorded with the browser's MediaRecorder
     into a WebM (or MP4) file to keep or share. d = { title, w, h, band, cols, snaps: [{ t, m, year }], news: [[t, text]] } */
  function videoType() {
    if (!window.MediaRecorder) return null;
    var types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    for (var i = 0; i < types.length; i++) if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(types[i])) return types[i];
    return null;
  }
  function recordHistoryVideo(d) {
    var type = videoType(), probe = document.createElement('canvas');
    if (!type || !probe.captureStream) { toast('This browser cannot record video. Chrome, Edge and Firefox can.', 'alert'); return; }
    var W = 1280, H = 720, top = 92, bottom = 74, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    var x = cvs.getContext('2d'), band = d.band, mw = W - 80, mh = H - top - bottom;
    var cell = band ? Math.min(mw / (d.w + 0.5), mh * 4 / d.h) : Math.min(mw / d.w, mh / d.h), chh = band ? cell / 4 : cell;
    var ox = (W - (band ? (d.w + 0.5) * cell : d.w * cell)) / 2, oy = top + (mh - d.h * chh) / 2;
    var ticker = '', frameMs = Math.max(90, Math.min(260, 26000 / Math.max(1, d.snaps.length))), i = 0, stopped = false;
    function draw(k) {
      var sn = d.snaps[k], m = sn.m;
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141a20'); g.addColorStop(1, '#0a0d10'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (var q = 0; q < m.length; q++) {
        var ch = m[q], rk = (q / d.w) | 0, X = ox + (band ? ((q % d.w) + (rk & 1) * 0.5) * cell : (q % d.w) * cell), Y = oy + rk * chh;
        x.fillStyle = ch === '#' ? '#070a0e' : ch === '.' ? '#123247' : ch === '-' ? '#4c5b45' : d.cols[E.snapId(ch)] || '#888';
        x.fillRect(X, Y, cell + 0.6, (band ? chh : cell) + 0.6);
        if (ch !== '.' && ch !== '-' && ch !== '#' && E.snapCity(ch) && cell >= 3) { x.fillStyle = '#fff'; x.fillRect(X + cell * 0.2, Y + (band ? 0 : cell * 0.2), Math.max(1.5, cell * 0.6), Math.max(1.5, band ? chh : cell * 0.6)); }
      }
      x.fillStyle = '#e8dcbc'; x.font = '700 34px Cinzel, Georgia, serif'; x.textAlign = 'left'; x.fillText(d.title, 40, 56);
      x.textAlign = 'right'; x.font = '700 40px Georgia, serif'; x.fillStyle = '#f0d28a'; x.fillText(sn.year, W - 40, 58);
      var prev = k ? d.snaps[k - 1].t : -1, now0 = d.news.filter(function (n) { return n[0] > prev && n[0] <= sn.t; });
      if (now0.length) ticker = now0.map(function (n) { return n[1]; }).join('  \u00b7  ');
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, H - bottom + 10, W, bottom - 10);
      x.fillStyle = '#d8ccb0'; x.font = '20px Georgia, serif'; x.textAlign = 'center';
      var tk = ticker.length > 120 ? ticker.slice(0, 118) + '\u2026' : ticker; x.fillText(tk, W / 2, H - 28);
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, H - 4, W * (k + 1) / d.snaps.length, 4);
    }
    var stream = cvs.captureStream(30), rec, chunks = [];
    try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4000000 }); } catch (e) { toast('This browser could not start recording.', 'alert'); return; }
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      if (stopped === 'cancel') return;
      var blob = new Blob(chunks, { type: type.split(';')[0] }), ext = /mp4/.test(type) ? 'mp4' : 'webm';
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (d.file || 'Chronicle of Nations history') + '.' + ext; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      if ($('hvP')) $('hvP').textContent = 'Done: the video (' + (blob.size / 1048576).toFixed(1) + ' MB) has been saved to your downloads.';
      if ($('hvX')) $('hvX').textContent = 'Close';
    };
    showModal('Saving the history as a video', '<p id="hvP" style="font-size:16px">Recording\u2026 0%</p><div id="hvPrev" style="text-align:center"></div><p style="color:var(--mute);font-size:13.5px">The video plays the history in about ' + Math.round(d.snaps.length * frameMs / 1000 + 3) + ' seconds and is recorded as it plays.</p><div class="go"><button class="btn" id="hvX">Cancel</button></div>',
      function () { if (rec.state !== 'inactive') { stopped = 'cancel'; rec.stop(); } });
    cvs.style.cssText = 'width:100%;max-width:640px;border-radius:8px'; $('hvPrev').appendChild(cvs);
    $('hvX').onclick = function () { closeModal(); };
    draw(0); rec.start(500);
    (function step() {
      if (stopped) return;
      if (i < d.snaps.length) { draw(i); if ($('hvP')) $('hvP').textContent = 'Recording\u2026 ' + Math.round(i / d.snaps.length * 100) + '%'; i++; setTimeout(step, frameMs); return; }
      setTimeout(function () { if (!stopped) { stopped = true; if ($('hvP')) $('hvP').textContent = 'Finishing\u2026'; rec.stop(); } }, 2500);     // hold the last picture
    })();
  }
  /* the history of the game in progress (fogged during play, like the replay) */
  function historyVideoNow() {
    var S = E.S, c = myCiv(), snaps = (S.snaps || []).slice(); snaps.push({ t: S.turn, m: E.snapOwners() });
    var fog = !S.over && c && c.explored ? c.explored : null, n = S.w * S.h;
    var list = snaps.map(function (sn) { var m = E.unRLE(sn.m); if (fog) { var a = m.split(''); for (var k = 0; k < n; k++) if (!fog[k]) a[k] = '#'; m = a.join(''); } return { t: sn.t, m: m, year: E.yearOf(sn.t) }; });
    var news = (S.chron || []).filter(function (e) { return (e.type === 'wonder' || e.type === 'captured' || e.type === 'elim' || e.type === 'war' || e.type === 'space' || e.type === 'moon' || e.type === 'voyage' || e.type === 'religion' || e.type === 'peace') && (e.civ == null || e.civ < 0 || e.civ === me || c.met[e.civ] || S.over); }).map(function (e) { return [e.t, e.text]; });
    recordHistoryVideo({ title: 'The history of the ' + c.name, file: 'History of the ' + c.name, w: S.w, h: S.h, band: S.topo === 'band', cols: S.civs.map(function (k) { return k.color; }), snaps: list, news: news });
  }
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
  /* ---------- a summit invitation ---------- */
  function showSummit(o, p) {
    var opts = p.opts || [];
    var h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' invites you to a summit. Our two peoples are friends; what shall we agree on together?</p>' +
      '<div class="sumopts">' + opts.map(function (q, i) { return '<button class="btn sumpick" data-si="' + i + '" style="display:block;width:100%;text-align:left;margin:6px 0">' + esc(q.text.charAt(0).toUpperCase() + q.text.slice(1)) + '</button>'; }).join('') + '</div>' +
      '<div class="go"><button class="btn" id="sumNo">Decline the invitation</button></div>';
    showModal('A summit', h);
    document.querySelectorAll('.sumpick').forEach(function (b) { b.onclick = function () { E.summitAnswer(me, o.id, opts[+b.dataset.si]); closeModal(); flushEvents(); renderTop(); dirty = true; }; });
    $('sumNo').onclick = function () { E.summitAnswer(me, o.id, null); closeModal(); toast('You decline. ' + o.leader + ' is a little hurt.', 'info'); flushEvents(); };
  }

  /* ---------- the royal family tree: every ruler of a nation, in order ---------- */
  function familyTreeHtml(cv) {
    var list = E.rulersOf(cv);
    return '<div class="lbl">Rulers of the ' + esc(cv.name) + '</div><div class="ftree">' + list.map(function (r, i) {
      var now = r.to == null;
      return '<div class="frow' + (now ? ' now' : '') + '"><span class="fdot"></span><b>' + esc(r.n + (r.ep ? ' ' + r.ep : '')) + '</b> <span style="color:var(--mute)">' + E.yearOf(r.from) + ' \u2013 ' + (now ? 'today' : E.yearOf(r.to)) + (i === 0 ? ' \u00b7 founder' : '') + '</span></div>';
    }).join('') + '</div>';
  }

  /* ---------- the world in numbers (game over) ---------- */
  function worldNumbersHtml() {
    var nums = E.worldNumbers();
    if (!nums.length) return '<p style="color:var(--mute)">The world kept no records this time.</p>';
    return '<div class="wnum">' + nums.map(function (q) {
      var cv = q.who != null ? E.civ(q.who) : null;
      return '<div class="wcard"' + (cv ? ' style="border-top-color:' + cv.color + '"' : '') + '><div class="wl">' + esc(q.label) + '</div><div class="wv">' + esc(q.value) + '</div>' +
        (cv ? '<div class="ww">the ' + esc(cv.name) + (q.t ? ', ' + E.yearOf(q.t) : '') + '</div>' : q.t ? '<div class="ww">from ' + E.yearOf(q.t) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }

  /* ---------- progress towards the religious and economic victories (Reports → Victory) ---------- */
  function newVictoryHtml() {
    var V = E.S.vic || {}, out = '';
    if (V.religion !== false) {
      var rows = E.S.civs.filter(function (c) { return c.alive && E.isNation(c) && (c.id === me || myCiv().met[c.id]); }).map(function (c) { return E.religionProgress(c.id) && { c: c, p: E.religionProgress(c.id) }; }).filter(Boolean);
      out += '<div class="lbl">Religious victory</div><p style="color:var(--mute);margin:2px 0 6px">Won when your religion is followed in most of the cities of every other nation (not before half the game has passed).</p>' +
        (rows.length ? rows.map(function (r) { return '<div>' + esc(r.c.name) + ' (' + esc(r.p.name) + '): ' + r.p.have + ' of ' + r.p.of + ' nations, ' + Math.round(r.p.share * 100) + '% of the world\u2019s cities</div>'; }).join('') : '<div style="color:var(--mute)">No nation has founded a religion yet.</div>');
    }
    if (V.economy !== false) {
      var sh = E.economyShares().filter(function (q) { return q.cid === me || myCiv().met[q.cid]; }).sort(function (a, b) { return b.share - a.share; }).slice(0, 5);
      out += '<div class="lbl" style="margin-top:10px">Economic victory</div><p style="color:var(--mute);margin:2px 0 6px">From the Industrial era, earn half of all the world\u2019s gold income for 20 turns in a row.</p>' +
        sh.map(function (q) { return '<div>' + esc(E.civ(q.cid).name) + ': ' + Math.round(q.share * 100) + '% of the world\u2019s gold' + (q.streak ? ', ' + q.streak + ' turns in a row' : '') + '</div>'; }).join('');
    }
    return out;
  }

  /* ---------- practice battles (in the Challenges window) ---------- */
  function practiceCards() {
    return '<div class="lbl">Practice battles</div>' + Object.keys(E.PRACTICE).map(function (k) {
      var P = E.PRACTICE[k];
      return '<div class="sccard"><b style="font-size:16px">' + esc(P.name) + '</b> <span style="color:var(--mute);font-size:12.5px">' + R.ERAS[P.era] + ' era \u00b7 ' + P.turns + ' turns</span>' +
        '<div style="font-size:13.5px;margin:4px 0">' + esc(P.blurb) + '</div><button class="btn" data-practice="' + k + '">Fight it</button></div>';
    }).join('');
  }
  function wirePractice() {
    document.querySelectorAll('[data-practice]').forEach(function (b) {
      b.onclick = function () {
        var ci = Math.floor(Math.random() * R.CIVS.length);
        var r = E.practiceBattle(b.dataset.practice, ci);
        if (!r) { toast('That battlefield could not be laid out. Try again.', 'alert'); return; }
        closeModal(); if (window.Sound) Sound.init(); me = 0; sel = null; enterGame(); startHumanTurn(); toast(E.S.scen.name + ': ' + E.S.scen.goals.map(function (g) { return g.text; }).join(', ') + '.', 'info');
      };
    });
  }

  /* ---------- a leader's personal trait, as a line of text ---------- */
  function traitLine(cv) {
    var t = E.leaderTrait(cv); if (!t) return '';
    return '<div class="trait"><b>' + esc(t.name) + '</b>: ' + esc(t.desc) + '</div>';
  }

  /* ---------- fishing boats, city strikes and who made a work ---------- */
  function boatText(k) { var b = R.BOATS[k]; if (!b) return 'Fishing boats do not help here.'; var p = []; if (b.f) p.push('+' + b.f + ' food'); if (b.p) p.push('+' + b.p + ' shield' + (b.p > 1 ? 's' : '')); if (b.t) p.push('+' + b.t + ' trade'); return p.join(', '); }
  function strikeLine(c) {
    var st = E.cityStrikeOf(c); if (!st) return '<span style="color:var(--mute)">Build City Walls and the city will fire at enemies next to it.</span>';
    return 'Fires once a turn at enemies ' + (st.r > 1 ? 'up to ' + st.r + ' tiles away' : 'next to it') + ', strength ' + (Math.round(st.a * 10) / 10) + ' (' + esc(B[st.k] ? B[st.k].name : 'City Walls') + ')';
  }
  /* a district's drawn icon, inline in text */
  function dIconHtml(k, px) { px = px || 18; var u = window.Render && Render.districtIconUrl ? Render.districtIconUrl(k) : ''; return u ? '<img class="dicon" src="' + u + '" width="' + px + '" height="' + px + '" alt="" style="vertical-align:-4px">' : '<span style="color:' + R.DISTRICTS[k].color + '">' + R.DISTRICTS[k].glyph + '</span>'; }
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
    var tw = c.twin != null ? E.cityById(c.twin) : null;
    if (tw) h += '<div class="row" style="font-size:13.5px;margin:4px 0"><span>Sister city: <b>' + esc(tw.name) + '</b> of the ' + esc(E.civ(tw.civ).name) + ' (+' + R.TWIN.cul + ' culture, +' + R.TWIN.trade + ' gold)</span></div>';
    else if (c.civ === me) {
      var cand = E.S.cities.filter(function (k) { return k.civ !== me && !E.twinBlock(c, k) && E.isNation(E.civ(k.civ)); }).sort(function (a, b) { return b.size - a.size; }).slice(0, 8);
      if (cand.length) h += '<div class="row" style="font-size:13.5px;margin:4px 0"><span>No sister city yet: twinning with a foreign city brings culture, gold and goodwill.</span><button class="btn" id="cTwinPick" style="min-height:28px">Choose a sister city</button></div>' +
        '<div id="cTwinList" hidden>' + cand.map(function (k) { return '<div class="row" style="font-size:13.5px"><span>' + esc(k.name) + ' (' + esc(E.civ(k.civ).name) + ', size ' + k.size + ')</span><button class="btn" data-twin="' + k.id + '" style="min-height:26px;padding:1px 10px">Twin</button></div>'; }).join('') + '</div>';
    }
    if (c.besieged) h += '<div class="picknote" style="border-color:#c0503c">Under siege for ' + c.besieged + ' turns: no trade, \u2212' + R.SIEGE.food + ' food, and ' + E.siegeUnrest(c) + ' more unhappy. Break the ring of enemies around the walls to lift it.' + (c.besieged < R.SIEGE.fame ? '' : ' If the city holds, its defenders will be remembered.') + '</div>';
    if ((c.mships || []).length) h += '<div style="font-size:13.5px;margin:2px 0">Museum ships in the harbour: ' + c.mships.map(function (m) { return '<b>' + esc(m.n) + '</b>'; }).join(', ') + ' (+' + R.MSHIP.cul * c.mships.length + ' culture, +' + R.MSHIP.tour * c.mships.length + ' tourism)</div>';
    if ((c.notables || []).length) h += '<div style="font-size:13.5px;margin:2px 0;color:var(--mute)">Notable citizens: ' + c.notables.map(function (n) { return esc(n.n) + ' (' + n.k + ', ' + E.yearOf(n.t) + ')'; }).join(', ') + '</div>';
    var cap = (E.S.capsules || []).filter(function (k) { return k.city === c.id && !k.open; })[0];
    if (cap) h += '<div style="font-size:13.5px;color:var(--mute);margin:2px 0">A time capsule lies buried here, to be opened in ' + (cap.at - E.S.turn) + ' turns.</div>';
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

  /* ---------- great firsts ---------- */
  function firstEvent(e) {
    var D = R.FIRSTS.feats[e.k];
    if (e.civ === me) {
      modalQueue.push(function () {
        showModal(D.name + '!', '<p style="font-size:17px;margin-top:0">' + esc(e.text) + '</p><p style="font-size:15px">The world will remember it: +' + e.cul + ' culture, fame in this age, and every nation you know thinks better of you.</p><div class="go"><button class="btn primary" id="fsGo">Show me</button><button class="btn" data-close>Close</button></div>');
        $('fsGo').onclick = function () { closeModal(); centerOn(e.x, e.y); };
      });
    } else toast(e.text, '', e);
    turnNews.push('<b>' + esc(e.text) + '</b>');
  }
  function firstsTab() {
    var F = E.S.firsts; if (!F) return '<p>No great firsts in this game.</p>';
    return '<p style="margin-top:0">Feats only one nation can be first to. The first earns culture, fame and the admiration of the world.</p><table><tbody>' +
      Object.keys(R.FIRSTS.feats).map(function (k) {
        var D = R.FIRSTS.feats[k], g = F.got[k];
        if (k === 'peak' && !F.peak) return '';
        var who = !g ? '<span style="color:var(--mute)">Not yet. ' + esc(D.hint) + '</span>' : g.pre ? '<span style="color:var(--mute)">Done before this game began.</span>' :
          '<b>' + esc(E.civ(g.civ).name) + '</b>, ' + esc(E.yearOf(g.t)) + (g.unit ? ' (' + esc(g.unit) + ')' : '');
        var go = (k === 'peak' && F.peak && E.S.civs[me].explored && E.S.civs[me].explored[E.idx(F.peak[0], F.peak[1])]) ? ' <button class="btn" data-fgo="' + F.peak[0] + ',' + F.peak[1] + '" style="min-height:26px;padding:1px 8px">Show</button>' : (g && g.x != null && !g.pre ? ' <button class="btn" data-fgo="' + g.x + ',' + g.y + '" style="min-height:26px;padding:1px 8px">Show</button>' : '');
        return '<tr><td><b>' + esc(D.name) + '</b></td><td>' + who + go + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- photo mode: no interface, a chosen light and season, and a picture to keep ---------- */
  function photoMode() {
    if ($('photobar')) return;
    select(null);
    document.body.classList.add('photo');
    var bar = document.createElement('div'); bar.id = 'photobar';
    var light = [['', 'As it is'], ['0', 'Day'], ['5', 'Dusk'], ['6', 'Night'], ['7', 'Dawn']], sea = [['', 'As it is'], ['0', 'Spring'], ['1', 'Summer'], ['2', 'Autumn'], ['3', 'Winter']];
    function sel(id, opts) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>'; }
    bar.innerHTML = '<b>Photo mode</b><label>Light ' + sel('phLight', light) + '</label><label>Season ' + sel('phSea', sea) + '</label><label><input type="checkbox" id="phNames"> Names</label>' +
      '<button class="btn primary" id="phSave">Save picture</button><button class="btn" id="phExit">Done (Esc)</button>';
    document.body.appendChild(bar);
    Render.photo({ hide: true });
    function apply() {
      var l = $('phLight').value, s = $('phSea').value;
      Render.photo({ dn: l === '' ? null : +l, sea: s === '' ? null : +s, hide: !$('phNames').checked }); dirty = true;
    }
    $('phLight').onchange = apply; $('phSea').onchange = apply; $('phNames').onchange = apply;
    $('phSave').onclick = function () {
      try {
        var a = document.createElement('a'), cv = myCiv();
        a.download = 'Chronicle ' + (cv ? cv.name + ' ' : '') + String(E.yearOf(E.S.turn)).replace(/[^A-Za-z0-9 ]/g, '') + '.png';
        a.href = $('map').toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { toast('The picture could not be saved here.', 'alert'); }
    };
    function exit() {
      Render.photo({ dn: null, sea: null, hide: false }); bar.remove(); document.body.classList.remove('photo'); dirty = true;
      document.removeEventListener('keydown', esc0, true);
    }
    function esc0(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); exit(); } }
    document.addEventListener('keydown', esc0, true);
    $('phExit').onclick = exit;
    dirty = true;
  }

  /* ---------- reigns, realms, loans and time capsules ---------- */
  function loanTalkHtml(o) {
    var mine = E.loanable(me), abroad = (E.S.works || []).filter(function (w) { return w.loan && w.loan.by === me && E.cityById(w.c) && E.cityById(w.c).civ === o.id; });
    if (!mine.length && !abroad.length) return '';
    var h = '<div class="lbl">Great works on loan</div>';
    abroad.forEach(function (w) { h += '<div style="font-size:14px">\u201c' + esc(w.title) + '\u201d is on loan to them for ' + (w.loan.until - E.S.turn) + ' more turns.</div>'; });
    if (mine.length && !E.atWar(me, o.id)) h += '<div style="font-size:13.5px;color:var(--mute);margin:2px 0 4px">Lend one of your works to their museums for ' + R.LOAN.turns + ' turns: they pay a fee, it brings them culture and tourism while it is away, and both of you think better of each other.</div>' +
      mine.slice(0, 6).map(function (w) { var bl = E.loanBlock(me, w.id, o.id); return '<div class="row" style="font-size:13.5px"><span>\u201c' + esc(w.title) + '\u201d (' + esc(w.k) + ')</span><button class="btn" data-lend="' + w.id + '" style="min-height:26px;padding:1px 10px"' + (bl ? ' disabled title="' + esc(bl) + '"' : '') + '>Lend for ' + E.loanFee(w) + ' gold</button></div>'; }).join('');
    return h;
  }
  function capsuleEvent(e) {
    if (e.civ !== me) { turnNews.push(esc(e.text)); return; }
    var s0 = e.snap;
    modalQueue.push(function () {
      showModal('A time capsule is opened', '<p style="font-size:16px;margin-top:0">' + esc(e.text) + '</p>' +
        '<div class="picknote" style="font-size:15px;line-height:1.6">In ' + esc(s0.year) + ', ' + esc(s0.leader) + ' led the ' + esc(s0.nation) + ', who knew ' + s0.techs + ' technologies. ' + esc(s0.city) + ' had ' + s0.size + ' citizens. ' +
        'There were ' + s0.nations + ' nations in the world; the greatest was the ' + esc(s0.top) + ', and the largest city ' + esc(s0.big) + '. ' +
        (s0.wars.length ? 'At war: ' + esc(s0.wars.join('; ')) + '.' : 'The world was at peace.') + '</div>' +
        '<p>' + (e.same ? 'Its makers would be glad to see it opened by their own people.' : 'It was buried by the ' + esc(s0.nation) + ', who no longer hold the city.') + ' +' + e.cul + ' culture.</p><div class="go"><button class="btn primary" id="capOk">Close</button></div>');
      $('capOk').onclick = closeModal;
    });
    turnNews.push('<b>' + esc(e.text) + '</b>');
  }

  /* ---------- double agents, flags and mottos ---------- */
  function spyCaughtEvent(e) {
    turnNews.push(esc(e.text));
    modalQueue.push(function () {
      showModal('A spy is caught', '<p style="font-size:16px;margin-top:0">' + esc(e.text) + '</p><p>We could send them home in disgrace, or turn them: as a double agent they would warn us of their masters\u2019 plans, tell us what they research and what gold they hold, and make their spies against us fail more often, for ' + R.DOUBLE.turns + ' turns, unless they are found out.</p>' +
        '<div class="go"><button class="btn primary" id="scTurn">Turn them</button><button class="btn" id="scExp">Expel them</button></div>');
      $('scTurn').onclick = function () { E.turnAgent(me, e.other, e.agent); closeModal(); flushEvents(); };
      $('scExp').onclick = function () { closeModal(); };
    });
  }
  function openFlagEditor() {
    var cv = myCiv(), F = R.FLAGS, d = { a: cv.fl.a, b: cv.fl.b, p: cv.fl.p, e: cv.fl.e }, motto = cv.motto || '';
    var PN = { plain: 'Plain', hband: 'Band across', vband: 'Band down', cross: 'Cross', saltire: 'Saltire', canton: 'Canton', border: 'Border', diagonal: 'Diagonal' };
    var EN = { none: 'None', star: 'Star', sun: 'Sun', moon: 'Moon', circle: 'Disc', diamond: 'Diamond', tower: 'Tower', crown: 'Crown' };
    function draw() { var c0 = $('feBig'); if (!c0) return; var x = c0.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 180, 120); Render.drawFlag(x, 0, 0, 180, 120, d, cv.color); }
    var h = '<div style="display:flex;gap:18px;align-items:flex-start"><canvas id="feBig" width="360" height="240" style="width:180px;height:120px;border-radius:3px;box-shadow:0 2px 8px #0008"></canvas><div style="flex:1">' +
      '<div class="lbl" style="margin-top:0">Pattern</div><div class="go" style="margin:0;flex-wrap:wrap">' + F.patterns.map(function (p) { return '<button class="btn" data-fp="' + p + '" style="min-height:28px">' + PN[p] + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Emblem</div><div class="go" style="margin:0;flex-wrap:wrap">' + F.emblems.map(function (p) { return '<button class="btn" data-fe="' + p + '" style="min-height:28px">' + EN[p] + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Colours</div><label style="font-size:14px">Field <input type="color" id="feA" value="' + d.a + '"></label> <label style="font-size:14px;margin-left:10px">Second <input type="color" id="feB" value="' + d.b + '"></label>' +
      '</div></div><div class="lbl">Motto</div><input id="feMotto" maxlength="60" style="width:100%;font-size:15px;padding:6px 8px" value="' + esc(motto) + '">' +
      '<div class="go"><button class="btn primary" id="feOk">Raise this flag</button><button class="btn" id="feNo">Cancel</button></div>';
    showModal('Flag and motto', h); draw();
    $('mbody').querySelectorAll('[data-fp]').forEach(function (b) { b.onclick = function () { d.p = b.dataset.fp; draw(); }; });
    $('mbody').querySelectorAll('[data-fe]').forEach(function (b) { b.onclick = function () { d.e = b.dataset.fe; draw(); }; });
    $('feA').oninput = function () { d.a = this.value; draw(); };
    $('feB').oninput = function () { d.b = this.value; draw(); };
    $('feOk').onclick = function () { E.setFlag(me, d, $('feMotto').value); dirty = true; openGov(); };
    $('feNo').onclick = function () { openGov(); };
  }
  /* ---------- start screen ---------- */
  var MAP_ORDER = ['continents', 'pangaea', 'smallcont', 'archipelago', 'terra', 'inland', 'highlands', 'lakes', 'serpent', 'shattered', 'mirror', 'hemispheres', 'iceage', 'islandcont', 'fractal', 'earth', 'random'];
  var MAP_NAME = { continents: 'Continents', pangaea: 'One landmass', smallcont: 'Small continents', archipelago: 'Archipelago', terra: 'Old & New World', inland: 'Inland sea', highlands: 'Highlands', fractal: 'Fractal', lakes: 'Lakeland', serpent: 'Serpent', shattered: 'Shattered lands', mirror: 'Mirrored', hemispheres: 'Hemispheres', iceage: 'Ice age', islandcont: 'Islands and a continent', earth: 'Earth', random: 'Random' };
  var SIZE_ORDER = ['small', 'standard', 'large', 'huge', 'gigantic', 'colossal', 'titanic', 'custom'];
  var SIZE_NAME = { small: 'Small', standard: 'Standard', large: 'Large', huge: 'Huge', gigantic: 'Gigantic', colossal: 'Colossal', titanic: 'Titanic', custom: 'Custom\u2026' };
  var SIZE_NOTE = { gigantic: 'About 10,000 tiles, up to 15 rivals.', colossal: 'About 16,600 tiles, up to 19 rivals. Late-game turns take a second or two.', titanic: 'About 25,600 tiles, up to 23 rivals: every nation in the game. Late-game turns can take a few seconds; the map stays live meanwhile.' };
  var MAP_DESC = {
    hemispheres: 'Two great continents, east and west, with a wide ocean between them scattered with islands. Nations are split between the two; crossing over takes ships.',
    iceage: 'A cold world with low seas: wide lands joined by narrow land bridges, broad ice caps and tundra, and little warm farmland. Every good river valley is worth fighting for.',
    islandcont: 'One great continent in the middle of an ocean full of islands. Most nations share the continent; a few begin on the larger islands.',
    lakes: 'A broad land riddled with lakes, large and small, and more rivers than anywhere else: rich farmland, and short sea trips between lakeside cities.',
    serpent: 'One long, winding continent from one side of the world to the other. Nations line up along it, so most have only two neighbours, and the ends are far apart.',
    shattered: 'One great land broken into many pieces by narrow straits. Neighbours are close but across the water: early boats matter, and every strait is a border.',
    mirror: 'Two matching halves: the west is made at random and the east is its mirror image, so both sides have the same land to work with. Good for fair games.',
    continents: 'Two to four large continents (more on big maps), each with its own shape, plus scattered islands. Nations share continents.',
    pangaea: 'One great lobed landmass with a few islands offshore. Everyone can walk to everyone.',
    smallcont: 'Five to nine mid-sized lands. Most nations get a land of their own; boats matter early.',
    archipelago: 'A scatter of islands large and small. Nations start on islands of their own and must take to the sea.',
    terra: 'Every nation starts in the Old World. Across the deep ocean lies an empty New World waiting for whoever can cross it first.',
    inland: 'A ring of land around a great inland sea, with a strait or two to the outer ocean.',
    highlands: 'One rugged landmass of hills, mountain chains and many lakes: good for production and defence, hard going for armies.',
    fractal: 'No plan at all: coasts, bays, peninsulas and islands straight from the noise. Anything can happen.',
    random: 'One of the generated kinds above, chosen at random (not Earth). You find out which when the game begins.'
  };
  var opt = { civ: Math.floor(Math.random() * R.CIVS.length), rivals: 4, size: 'standard', difficulty: 'prince', mapType: 'continents', players: 1, hot: [] };
  var adv = { era: 0, fords: false, turns: 400, barbs: 'normal', huts: 'normal', nw: 'normal', events: 'normal', cs: 'auto', aggr: 'normal', sea: 'normal', temp: 'normal', rain: 'normal', age: 'normal', space: true, culture: true, diplo: true, score: true, spy: true, succession: true, borders: true, supply: true, weather: true, pirates: true, startDist: 'normal', gap: 'auto', shape: 'globe' };
  function csSuggested() { var nt = opt.size === 'custom' ? (adv.cw || 60) * (adv.ch || 40) : 0, big = opt.size === 'custom' ? nt > 2600 : opt.size !== 'small' && opt.size !== 'standard'; return opt.mapType === 'earth' ? R.CS.earthCount[big ? 'large' : 'small'] : opt.size === 'custom' ? Math.max(2, Math.min(18, Math.round(nt / 900))) : R.CS.count[opt.size] || 6; }
  function renderCS() {
    var sug = csSuggested(), n = adv.cs === 'auto' ? sug : adv.cs;
    $('aCS').value = n;
    $('aCSv').innerHTML = (n ? n + ' city-state' + (n > 1 ? 's' : '') : 'None') + (adv.cs === 'auto' ? ' <small>(suggested)</small>' : '');
    $('aCSauto').hidden = adv.cs === 'auto' || n === sug;
  }
  $('aCS').oninput = function () { adv.cs = +this.value; renderCS(); };
  $('aCSauto').onclick = function () { adv.cs = 'auto'; renderCS(); };
  function advSeg(id, vals, key, labels) {
    var el = $(id);
    el.innerHTML = vals.map(function (v, i) { return '<button data-v="' + v + '"' + (adv[key] === v ? ' class="on"' : '') + '>' + (labels ? labels[i] : v) + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; adv[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; renderAdv(); };
  }
  function renderAdv() {
    advSeg('aEra', [0, 1, 2, 3], 'era', ['Ancient', 'Classical', 'Medieval', 'Renaissance']);
    advSeg('aTurns', [250, 400, 550, 800], 'turns', ['Quick (250)', 'Standard (400)', 'Epic (550)', 'Marathon (800)']);
    advSeg('aBarbs', ['none', 'rare', 'normal', 'raging'], 'barbs', ['None', 'Rare', 'Normal', 'Raging']);
    advSeg('aHuts', ['none', 'few', 'normal', 'many'], 'huts', ['None', 'Few', 'Normal', 'Many']);
    advSeg('aNW', ['none', 'few', 'normal', 'many'], 'nw', ['None', 'Few', 'Normal', 'Many']);
    advSeg('aEv', ['off', 'few', 'normal', 'many'], 'events', ['Off', 'Few', 'Normal', 'Many']);
    renderCS();
    advSeg('aAggr', ['peaceful', 'normal', 'aggressive'], 'aggr', ['Peaceful', 'Normal', 'Aggressive']);
    advSeg('aSea', ['low', 'normal', 'high'], 'sea', ['Low', 'Normal', 'High']);
    advSeg('aTemp', ['cold', 'normal', 'hot'], 'temp', ['Cold', 'Temperate', 'Hot']);
    advSeg('aRain', ['arid', 'normal', 'wet'], 'rain', ['Arid', 'Normal', 'Wet']);
    advSeg('aAge', ['young', 'normal', 'old'], 'age', ['Young (rugged)', 'Normal', 'Old (flat)']);
    advSeg('aStart', ['close', 'normal', 'far', 'isolated'], 'startDist', ['Close', 'Normal', 'Far', 'Isolated']);
    advSeg('aGap', ['auto', 5, 7, 10, 14, 18, 24], 'gap', ['Auto', '5', '7', '10', '14', '18', '24 tiles']);
    advSeg('aShape', ['globe', 'flat'], 'shape', ['Globe (wraps east\u2013west)', 'Flat']);
    $('aVic').innerHTML = [['space', 'Space race'], ['culture', 'Culture'], ['diplo', 'United Nations'], ['score', 'Score at the end of time'], ['religion', 'Religion (most cities of every nation follow your faith)'], ['economy', 'Economy (half the world\u2019s gold for 20 turns)']].map(function (q) { return '<label><input type="checkbox" data-vic="' + q[0] + '"' + (adv[q[0]] ? ' checked' : '') + '> ' + q[1] + '</label>'; }).join('');
    $('aVic').querySelectorAll('[data-vic]').forEach(function (cb) { cb.onchange = function () { adv[cb.dataset.vic] = cb.checked; }; });
    $('aRules').innerHTML = [['spy', 'Espionage missions', 'Station spies in rival cities for long missions'], ['succession', 'Leader succession', 'Leaders die and heirs take over'], ['borders', 'Closed borders', 'Units cannot enter the land of a nation at peace without an open-borders agreement'], ['supply', 'Supply lines', 'Troops deep in enemy land, far from your cities, lose health and cannot heal'], ['weather', 'Weather that matters', 'Storms at sea damage ships in open water; blizzards slow land units. You are warned a turn ahead.'], ['pirates', 'Pirates', 'Pirate coves send out ships that rob sea trade routes and raid the shore; take a cove for a rich reward'], ['paths', 'City paths', 'At size 10 each city chooses what it will be known for: a university town, port, holy city, fortress, market or industrial town'], ['fords', 'Rivers crossed at fords and bridges', 'A land unit that steps onto a river with no ford, road or bridge needs all its moves for it; rivers become real borders'], ['partisans', 'Partisans', 'When a city falls in war, fighters rise around it for its old owner'], ['mountains', 'Impassable mountains', 'Only workers can climb mountains until a tunnel (Explosives) is dug through; every range keeps a pass'], ['games', 'World Games', 'Every 40 turns a nation hosts the games of the world, for culture, tourism and admiration'], ['settle', 'Barbarians settle down', 'An old barbarian camp far from any city may found a city and become a city-state'], ['aliens', 'First contact (off unless ticked)', 'Late in the game a ship from another world lands. Its crew may trade, demand tribute, or invade, uniting the world against them', 1]].map(function (q) { return '<label title="' + q[2] + '"><input type="checkbox" data-rule="' + q[0] + '"' + ((q[3] ? adv[q[0]] === true : adv[q[0]] !== false) ? ' checked' : '') + '> ' + q[1] + '</label>'; }).join('');
    $('aRules').querySelectorAll('[data-rule]').forEach(function (cb) { cb.onchange = function () { adv[cb.dataset.rule] = cb.checked; }; });
    var notes = [];
    if (adv.era) notes.push('Every nation starts with the earlier eras\u2019 technologies, ' + (adv.era + 1) + ' settlers, workers, defenders and gold, in ' + E.yearOf(Math.round([1, 70, 135, 195][adv.era] * adv.turns / 400) || 1) + '.');
    if (opt.mapType === 'earth' && (adv.sea !== 'normal' || adv.temp !== 'normal' || adv.rain !== 'normal' || adv.age !== 'normal')) notes.push('Sea level, climate, rainfall and world age do not change the Earth map.');
    if (adv.turns !== 400) notes.push('Research pace is scaled to the game length.');
    if (adv.gap !== 'auto') notes.push('Nations start about ' + adv.gap + ' tiles apart (never nearer), if the map has room; the Menu shows the distance you got.' + (adv.startDist === 'close' ? ' With Close, they gather around one spot.' : adv.startDist === 'far' || adv.startDist === 'isolated' ? ' Far and Isolated still move you away from the rest.' : '') + (opt.mapType === 'earth' ? ' (Not on the Earth map: nations start in their homelands.)' : ''));
    if (adv.startDist !== 'normal') notes.push({ close: 'Rivals start near you: expect early neighbours.', far: 'Rivals start as far from you as the map allows.', isolated: 'You start on a land of your own where the map has room; otherwise as far away as possible.' }[adv.startDist] + (opt.mapType === 'earth' ? ' (Not on the Earth map: nations start in their homelands.)' : ''));
    $('advnote').textContent = notes.join(' ');
  }
  function seg(id, vals, key, labels) {
    var el = $(id);
    el.innerHTML = vals.map(function (v, i) { return '<button data-v="' + v + '" class="' + (opt[key] == v ? 'on' : '') + '">' + (labels ? labels[i] : v) + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; opt[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; if (key === 'size' || key === 'mapType' || key === 'players') renderStart(); else seg(id, vals, key, labels); };
  }
  function renderStart() {
    renderAdv();
    $('civpick').innerHTML = R.CIVS.map(function (c, i) { return '<button class="civ' + (opt.civ === i ? ' on' : '') + '" data-civ="' + i + '"><i style="background:' + c.color + '"></i><span><b>' + esc(c.name) + '</b><small>' + esc(c.leader) + (c.custom ? ' \u00b7 your own' : '') + '</small></span></button>'; }).join('') +
      '<button class="civ" id="nmNew" title="Make a nation of your own: its name, leader, colours, ability and unique unit"><i style="background:transparent;border:1px dashed var(--mute)"></i><span><b>Your own\u2026</b><small>Make a nation</small></span></button>';
    $('nmNew').onclick = function (e) { e.stopPropagation(); openNationMaker(null); };
    var pc = R.CIVS[opt.civ];
    if (!pc) { opt.civ = 0; pc = R.CIVS[0]; }
    $('civinfo').innerHTML = (pc.custom ? '<button class="btn" id="nmEdit" style="min-height:28px;padding:0 10px;font-size:13px;float:right">Edit the ' + esc(pc.name) + '\u2026</button>' : '') + '<b>' + esc(pc.ability.name) + '</b>: ' + esc(pc.ability.desc) + '<br><span style="color:var(--mute)">Unique unit</span> <b>' + esc(U[pc.uu].name) + '</b> (replaces ' + esc(U[U[pc.uu].replaces].name) + ') \u00b7 <span style="color:var(--mute)">Unique building</span> <b>' + esc(B[pc.ub].name) + '</b> (replaces ' + esc(B[B[pc.ub].replaces].name) + ')';
    if ($('nmEdit')) $('nmEdit').onclick = function () { openNationMaker(R.CIVS[opt.civ]); };
    var AL = R.ALT_LEADERS[pc.name];
    if (AL && !pc.custom) {
      $('civinfo').innerHTML += '<div class="leadpick"><span style="color:var(--mute)">Leader</span> <label><input type="radio" name="leadr" value="0"' + (opt.alt ? '' : ' checked') + '> ' + esc(pc.leader) + (R.LEADER_TRAITS[pc.name] ? ' <small style="color:var(--mute)">(' + esc(R.LEADER_TRAITS[pc.name].name) + ': ' + esc(R.LEADER_TRAITS[pc.name].desc) + ')</small>' : '') + '</label> <label title="' + esc(AL.trait.desc) + '"><input type="radio" name="leadr" value="1"' + (opt.alt ? ' checked' : '') + '> ' + esc(AL.leader) + ' <small style="color:var(--mute)">(' + esc(AL.trait.name) + ': ' + esc(AL.trait.desc) + ')</small></label></div>';
      document.querySelectorAll('input[name=leadr]').forEach(function (r) { r.onchange = function () { opt.alt = this.value === '1'; }; });
    } else { opt.alt = false; if (!pc.custom && R.LEADER_TRAITS[pc.name]) $('civinfo').innerHTML += '<div class="leadpick"><span style="color:var(--mute)">Leader</span> ' + esc(pc.leader) + ' <small style="color:var(--mute)">(' + esc(R.LEADER_TRAITS[pc.name].name) + ': ' + esc(R.LEADER_TRAITS[pc.name].desc) + ')</small></div>'; }
    var maxR = { small: 4, standard: 6, large: 9, huge: 12, gigantic: 15, colossal: 19, titanic: 23 }[opt.size];
    if (opt.size === 'custom') { var ntl = (adv.cw || 60) * (adv.ch || 40); maxR = ntl < 1500 ? 4 : ntl < 2400 ? 6 : ntl < 3600 ? 9 : ntl < 6500 ? 12 : ntl < 11500 ? 15 : ntl < 18000 ? 19 : 23; }
    var bigEarth = opt.size === 'custom' ? (adv.cw || 60) * (adv.ch || 40) > 2600 : opt.size !== 'small' && opt.size !== 'standard';
    if (opt.mapType === 'earth') maxR = bigEarth ? 15 : 9;
    $('earthnote').textContent = opt.mapType === 'earth' ? 'The real world, ' + (bigEarth ? '160×90' : '80×50') + ' tiles (map size ' + (bigEarth ? 'Large or bigger' : 'Standard or smaller') + '). Every nation starts in its historical homeland, and city-states sit in their real places; nations crowded too close together sit this one out.' : MAP_DESC[opt.mapType] || '';
    if (opt.rivals > maxR) opt.rivals = maxR;
    seg('segR', [2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 19, 23].filter(function (n) { return n <= maxR; }), 'rivals');
    seg('segS', SIZE_ORDER, 'size', SIZE_ORDER.map(function (k) { return SIZE_NAME[k]; }));
    if (opt.size === 'custom') {
      $('sizenote').innerHTML = '<label>Width <input type="number" id="cW" min="30" max="240" value="' + (adv.cw || 60) + '" style="width:70px"></label> <label>Height <input type="number" id="cH" min="20" max="160" value="' + (adv.ch || 40) + '" style="width:70px"></label> tiles <span id="cInfo" style="color:var(--mute)"></span>';
      var cinfo = function () { var n = (adv.cw || 60) * (adv.ch || 40); $('cInfo').textContent = '\u00b7 ' + n.toLocaleString() + ' tiles (30\u2013240 wide, 20\u2013160 high). A globe keeps the same number of tiles in its own shape.'; };
      cinfo();
      ['cW', 'cH'].forEach(function (id) { $(id).onchange = function () { var lo = id === 'cW' ? 30 : 20, hi = id === 'cW' ? 240 : 160, v = Math.max(lo, Math.min(hi, Math.round(+this.value || lo))); this.value = v; adv[id === 'cW' ? 'cw' : 'ch'] = v; renderStart(); }; $(id).onkeydown = function (e) { e.stopPropagation(); }; });
    } else $('sizenote').textContent = SIZE_NOTE[opt.size] || '';
    var DF = R.DIFFICULTY;
    seg('segD', DF.order, 'difficulty', DF.order.map(function (k) { return DF[k].name; }));
    $('diffnote').textContent = (DF[opt.difficulty] || DF.prince).desc;
    seg('segM', MAP_ORDER, 'mapType', MAP_ORDER.map(function (k) { return MAP_NAME[k]; }));
    renderHot(maxR);
    var has = false; try { has = !!localStorage.getItem(SAVE); } catch (e) { }
    $('cont').hidden = !has;
    var played = true; try { played = !!localStorage.getItem('con.played'); } catch (e) { }
    $('firstGame').hidden = played; $('firstGame').style.display = played ? 'none' : 'flex';
  }
  try { $('tutOn').checked = !localStorage.getItem('con.played'); } catch (e) { $('tutOn').checked = true; }
  $('civpick').onclick = function (e) { var b = e.target.closest('[data-civ]'); if (!b) return; opt.civ = +b.dataset.civ; opt.alt = false; renderStart(); };
  /* hotseat: how many people play on this computer, and the other players' nations */
  function renderHot(maxR) {
    opt.players = Math.max(1, Math.min(4, opt.players || 1));
    var most = Math.min(4, maxR); if (opt.players > most) opt.players = most;
    seg('segP', [1, 2, 3, 4].filter(function (n) { return n <= most; }), 'players', ['Just me', '2', '3', '4']);
    var hot = (opt.hot || []).filter(function (k, i, a) { return k !== opt.civ && R.CIVS[k] && a.indexOf(k) === i; });
    for (var k = 0; hot.length < opt.players - 1 && k < R.CIVS.length; k++) if (k !== opt.civ && hot.indexOf(k) < 0) hot.push(k);
    opt.hot = hot.slice(0, opt.players - 1);
    if (opt.players > 1 && opt.rivals < opt.players) opt.rivals = Math.min(maxR, opt.players);
    var h = '';
    if (opt.players > 1) {
      h = '<div style="font-size:14.5px"><b>Player 1</b>: the ' + esc(R.CIVS[opt.civ].name) + ' (chosen above)</div>';
      opt.hot.forEach(function (ci, n) {
        h += '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin-top:6px"><b>Player ' + (n + 2) + '</b> <select data-hot="' + n + '">' +
          R.CIVS.map(function (c, i) { return i === opt.civ || (opt.hot.indexOf(i) >= 0 && i !== ci) ? '' : '<option value="' + i + '"' + (i === ci ? ' selected' : '') + '>' + esc(c.name) + ' (' + esc(c.leader) + ')</option>'; }).join('') + '</select></label>';
      });
      h += '<div class="setnote">Players take turns on this computer; a screen hides the map while the next one takes over. The other players count among the rivals, and at least one nation is led by the computer. Scenarios and challenges are for one player.</div>';
    }
    $('hotpick').innerHTML = h;
    $('hotpick').querySelectorAll('[data-hot]').forEach(function (s) { s.onchange = function () { opt.hot[+s.dataset.hot] = +this.value; renderStart(); }; s.onkeydown = function (e) { e.stopPropagation(); }; });
  }
  function opt0civ() { return opt.civ; }
  function setStartCiv(k) { if (k >= 0 && R.CIVS[k]) opt.civ = k; }
  function enterGame() {
    syncLooks();
    Render.leaderLooks(E.S.civs.filter(function (c) { return c.alt && R.ALT_LEADERS[c.name]; }).map(function (c) { return { name: c.name, look: R.ALT_LEADERS[c.name].look }; }));
    started = true; overShown = false; queue = []; modalQueue = [];
    applyPalette();
    $('start').hidden = true; $('top').hidden = false; $('panel').hidden = false; $('right').hidden = false;
    $('toasts').innerHTML = '';
    var u = E.unitsOf(me)[0], c = E.citiesOf(me)[0];
    view.z = Render.art.ready && Render.art.on ? 1.5 : 1.15;
    if (c) centerOn(c.x, c.y, true); else if (u) centerOn(u.x, u.y, true);
    updateVis(); renderTop(); renderPanel(); advIdx = 0; advHidden = false; renderAdvisor();
  }
  // a first game: a gentle setup chosen for learning
  $('firstGo').onclick = function () {
    var ri = 0; R.CIVS.forEach(function (c, i) { if (c.name === 'Romans') ri = i; });
    opt.civ = ri; opt.rivals = 3; opt.size = 'small'; opt.difficulty = 'chieftain'; opt.mapType = 'pangaea';
    adv.turns = 400; adv.barbs = 'rare'; adv.aggr = 'peaceful'; adv.era = 0;
    $('tutOn').checked = true; renderStart(); $('begin').click();
  };
  /* saved setups: name the current settings, then start a new game with them in one click */
  function setupList() { try { return JSON.parse(localStorage.getItem('con.setups') || '[]'); } catch (e) { return []; } }
  function setupSave(l) { try { localStorage.setItem('con.setups', JSON.stringify(l)); } catch (e) { } }
  function useSetup(st) {
    Object.keys(st.opt).forEach(function (k) { opt[k] = st.opt[k]; });
    Object.keys(st.adv).forEach(function (k) { adv[k] = st.adv[k]; });
    if (opt.civ >= R.CIVS.length) opt.civ = 0;
    renderStart();
  }
  function renderSetups() {
    var l = setupList(), h = '<span class="lbl">Saved setups</span>';
    l.forEach(function (st, i) { h += '<span class="chipbtn" title="' + esc(setupDesc(st)) + '"><button data-su="' + i + '">' + esc(st.name) + '</button><button class="go1" data-sgo="' + i + '" title="Start a new game with this setup">Play \u25b6</button><button data-sdel="' + i + '" title="Forget this setup">\u00d7</button></span>'; });
    h += '<button class="btn" id="setupAdd" style="min-height:30px">Save this setup\u2026</button>';
    $('setups').innerHTML = h;
    $('setups').querySelectorAll('[data-su]').forEach(function (b) { b.onclick = function () { useSetup(setupList()[+b.dataset.su]); toast('Setup \u201c' + setupList()[+b.dataset.su].name + '\u201d loaded.'); }; });
    $('setups').querySelectorAll('[data-sgo]').forEach(function (b) { b.onclick = function () { useSetup(setupList()[+b.dataset.sgo]); $('begin').click(); }; });
    $('setups').querySelectorAll('[data-sdel]').forEach(function (b) { b.onclick = function () { var l2 = setupList(); l2.splice(+b.dataset.sdel, 1); setupSave(l2); renderSetups(); }; });
    $('setupAdd').onclick = function () {
      var name = (window.prompt('A name for this setup:', R.CIVS[opt.civ].name + ', ' + (MAP_NAME[opt.mapType] || opt.mapType) + ', ' + R.DIFFICULTY[opt.difficulty].name) || '').trim();
      if (!name) return;
      var l2 = setupList().filter(function (st) { return st.name !== name; });
      l2.push({ name: name.slice(0, 40), opt: JSON.parse(JSON.stringify(opt)), adv: JSON.parse(JSON.stringify(adv)) }); if (l2.length > 12) l2.shift();
      setupSave(l2); renderSetups();
    };
  }
  function setupDesc(st) { var o = st.opt; return (R.CIVS[o.civ] ? R.CIVS[o.civ].name : '?') + ' \u00b7 ' + (MAP_NAME[o.mapType] || o.mapType) + ' \u00b7 ' + (SIZE_NAME[o.size] || o.size) + ' \u00b7 ' + o.rivals + ' rivals \u00b7 ' + (R.DIFFICULTY[o.difficulty] || {}).name; }
  renderSetups();
  $('begin').onclick = function () {
    if (window.Sound) Sound.init();
    me = 0; sel = null;
    var sd = parseInt(($('aSeed').value || '').replace(/[^0-9]/g, ''), 10);
    var hotGame = opt.players > 1 && opt.hot.length;
    hotQ = {}; hotSizes = {};
    E.newGame({ alt: !!opt.alt, civ: opt.civ, rivals: opt.rivals, size: opt.size, difficulty: opt.difficulty, mapType: opt.mapType, seed: sd || undefined, adv: adv, hot: hotGame ? opt.hot.slice(0, opt.players - 1) : undefined });
    E.S.tutOn = !!($('tutOn') && $('tutOn').checked); if (E.S.tutOn) E.S.tutF = { startTurn: E.S.turn };
    try { localStorage.setItem('con.played', '1'); } catch (e) { }
    enterGame();
    var cvm = myCiv();
    if (hotGame) { hotHandTo(me, function () { toast('The ' + myCiv().name + ' begin their story. Choose a site and found your ' + (E.S.era ? 'first cities' : 'first city') + '.', 'good'); startHumanTurn(); }); return; }
    toast('The ' + cvm.name + ' begin their story in ' + E.yearOf(E.S.turn) + '. Choose a site and found your ' + (E.S.era ? 'first cities' : 'first city') + '.', 'good');
    startHumanTurn();
  };
  function loadSaved() {
    if (window.Sound) Sound.init();
    var d;
    try { d = JSON.parse(localStorage.getItem(SAVE)); } catch (err) { d = null; }
    if (!d) { toast('Could not load the saved game.', 'alert'); return; }
    unpack(d.data).then(function (txt) {
      E.load(txt); me = E.S.hot ? loadMe() : d.me; sel = null;
      enterGame(); startHumanTurn(); toast('Welcome back. It is ' + E.yearOf(E.S.turn) + '.', 'good');
    }).catch(function (err) { console.error(err); toast('Could not load the saved game.', 'alert'); });
  }
  $('cont').onclick = loadSaved;
  $('loadFile').onclick = function () { pickSaveFile(); };
  // drop a save file anywhere on the page to load it
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f || !/\.(chron|json|txt)$/i.test(f.name)) return;
    e.preventDefault(); if (modalOpen && started) return;
    var rd = new FileReader(); rd.onload = function () {
      if (!started || !E.S || E.S.over) { loadSaveText(rd.result); return; }
      showModal('Load this save?', '<p>Load ' + esc(f.name) + '? The game you are playing now will be left without saving.</p><div class="go"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="dropGo">Load it</button></div>');
      $('dropGo').onclick = function () { loadSaveText(rd.result); };
    }; rd.readAsText(f);
  });
  $('hallBtn').onclick = function () { openHall(); };
  $('installBtn').onclick = function () { installApp(); };
  /* the Hall of Fame and achievements, from the start screen or the menu */
  function openHall(t) {
    function render(t0) {
      $('mbody').innerHTML = '<div class="tabs"><button class="tab' + (t0 !== 'ach' ? ' on' : '') + '" data-ht="hof">Hall of Fame</button><button class="tab' + (t0 === 'ach' ? ' on' : '') + '" data-ht="ach">Achievements</button></div>' +
        (t0 === 'ach' ? Legacy.achHtml() : Legacy.hofHtml()) + '<p style="font-size:12.5px;color:var(--mute);margin:10px 0 0">Kept in this browser only.</p><div class="go"><button class="btn primary" data-close>Close</button></div>';
      $('mbody').querySelectorAll('[data-ht]').forEach(function (b) { b.onclick = function () { render(b.dataset.ht); }; });
    }
    showModal('Hall of Fame', ''); render(t || 'hof');
  }
  document.addEventListener('click', function (e) { if (window.Sound && e.target.closest && e.target.closest('.btn, .tab, .chip, .opt[data-pr], .opt[data-ded]')) Sound.play('click'); }, true);
  function backToStart() {
    document.body.classList.remove('editing'); if ($('edPanel')) $('edPanel').hidden = true;
    started = false; sel = null; $('top').hidden = true; $('panel').hidden = true; $('right').hidden = true; $('toasts').innerHTML = '';
    demoWorld(); renderStart(); $('start').hidden = false;
  }
  function demoWorld() {
    E.newGame({ civ: 0, rivals: 3, size: 'small', allAI: true });
    for (var i = 0; i < 70; i++) E.endTurn();
    var cs = E.S.cities.slice().sort(function (a, b) { return b.size - a.size; });
    view.z = 1.25;
    if (cs[0]) centerOn(cs[0].x - 3, cs[0].y, true);
    dirty = true;
  }

  window.addEventListener('resize', function () { resize(); clampCam(); if (started) renderTop(); });
  var ART = 'chronicle-art-style';
  try { if (localStorage.getItem(ART) === 'drawn') Render.setArt(false); } catch (e) { }
  Render.loadArt(function (ok) { dirty = miniDirty = true; if (ok && started && view.z < 1.3) zoomAt(1.5 / view.z); if (sel) renderPanel(); });
  window.ChronicleUI = { select: function (u) { select(u); }, state: function () { return drawState(); }, view: view, screenOf: function (x, y) { var w = Render.worldOf(x, y); return [(w[0] - view.cx) * view.z + view.W / 2, (w[1] - view.cy) * view.z + view.H / 2]; } };
  window.__chronicleAutosave = function () { return autosave(); };
  resize();
  try { demoWorld(); } catch (err) { console.error(err); }
  renderStart();
  requestAnimationFrame(frame);
})();
