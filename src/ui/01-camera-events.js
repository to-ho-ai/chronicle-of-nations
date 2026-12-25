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
