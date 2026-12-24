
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
