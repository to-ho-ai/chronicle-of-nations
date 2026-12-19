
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
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mCb"' + (prefGet('cbsafe', 'off') === 'on' ? ' checked' : '') + '> Colour-blind-friendly nation colours</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mBp"' + (prefGet('bpattern', 'off') === 'on' ? ' checked' : '') + '> Patterned borders (each nation\u2019s border line has its own dashes)</label>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Text and interface size <select id="mUi">' + [['0.9', 'Small'], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('uisize', '1') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
  }
  function bindA11y() {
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
