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

