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
