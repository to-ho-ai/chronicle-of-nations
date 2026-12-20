  /* ---------- reports: demographics, score graph, wonders, top cities, chronicle, replay ---------- */
  function openReports(tab) {
    var S = E.S, c = myCiv();
    var alive = S.civs.filter(function (k) { return k.alive && E.isNation(k); });
    var TABS = [['victory', 'Victory'], ['demo', 'Demographics'], ['graph', 'History'], ['culture', 'Culture and tourism'], ['climate', 'Climate'], ['wonders', 'Wonders'], ['res', 'Resources'], ['market', 'World market'], ['watch', 'Rival watch'], ['cities', 'Top cities'], ['chron', 'Chronicle'], ['replay', 'World replay']];
    function stat(k) {
      var cs = E.citiesOf(k.id), pop = 0, land = 0, prod = 0, gnp = 0, hap = 0, cits = 0;
      cs.forEach(function (ct) { var y = E.cityYield(ct), h = E.happiness(ct, y); pop += ct.size; prod += y.p; gnp += y.t; hap += h.happy + h.content; cits += ct.size; });
      for (var i = 0; i < S.tiles.length; i++) if (S.tiles[i].own >= 0 && E.cityById(S.tiles[i].own) && E.cityById(S.tiles[i].own).civ === k.id && !R.TERRAIN[S.tiles[i].t].water) land++;
      return { pop: pop, land: land, prod: prod, gnp: gnp, mil: E.militaryPower(k.id), tech: Object.keys(k.techs).length, cul: k.culture || 0, happy: cits ? hap / cits : 0 };
    }
    function body(t) {
      var h = '';
      if (t === 'demo') {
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
        h += victoryHtml();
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
        h += mw.length ? '<div style="font-size:14px;line-height:1.6">' + mw.map(function (w) { var ct = E.cityById(w.c); return '<div><b>\u201c' + esc(w.title) + '\u201d</b> <span style="color:var(--mute)">' + esc(R.WORKS[w.k].name) + ' by the ' + esc(w.by) + ', ' + esc(E.yearOf(w.t)) + ', in ' + esc(ct.name) + '</span></div>'; }).join('') + '</div>'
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
        h += '<div style="display:flex;gap:12px;align-items:center;margin-bottom:8px"><button class="btn primary" id="rpPlay">Play</button><span class="seg" id="rpSpeed" style="margin:0"><button data-sp="280">Slow</button><button data-sp="140" class="on">Normal</button><button data-sp="50">Fast</button></span><input type="range" id="rpSlide" min="0" max="0" value="0" style="flex:1"><b id="rpYear" class="num" style="min-width:90px;text-align:right"></b></div>' +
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
      happiness: ['Happiness', 'A few citizens in each city are content; the rest are unhappy, and a big empire makes more of them unhappy. If unhappy citizens outnumber happy ones the city riots and produces nothing. Temples, Amphitheatres, Cathedrals and more calm citizens; luxuries make them happy; each different luxury resource you own makes one citizen content everywhere; troops keep order under Despotism and Monarchy.'],
      combat: ['Combat', 'Battles are fought in rounds until one unit is destroyed. Attack meets defence, which grows on hills (+50%), forest and jungle (+25%), mountains (+100%), rivers (+25%), when fortified or in a city (+50%), in a Fortress (×2) and behind walls (×2 or more). Veterans fight 50% harder. Hover over a target to see your odds.'],
      resources: ['Resources', 'Food resources simply make a tile richer. Strategic resources (Horses, Iron, Saltpeter, Coal, Oil, Aluminium, Uranium) are needed to build certain units and buildings, and most only appear once you know the right technology. Luxuries (Gold, Gems, Silk, Spices, Wine, Furs) each make one citizen content in every city. A resource is yours once it lies inside your borders with a road, mine or farm on it, or under a city. Nations can share resources for ' + R.RES_TRADE_TURNS + ' turns at a time.'],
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
      victory: ['Victory', 'There are five ways to win: conquer every rival; land a spaceship on Alpha Centauri; dominate every other nation with your culture (tourism; see Reports \u2192 Culture and tourism); be elected World Leader by the United Nations (two thirds of the world’s people); or have the highest score when the age ends in 2000 AD (turn ' + R.MAX_TURNS + ').'],
      diplomacy: ['Diplomacy', 'In Nations you can talk to any leader you have met: exchange technologies, resources and gold, make or break alliances, demand tribute, declare war or ask for peace. Diplomats and Spies can open embassies, steal technology, sabotage and incite revolts.'],
      pollution: ['Pollution', 'Factories, power plants and large industrial cities pollute nearby land, halving its output until Workers clean it. Too much pollution across the world brings global warming, which dries out farmland and forest. Mass Transit, Recycling Centers and Nuclear Plants help.'],
      citystates: ['City-states', 'Small independent nations of one city each. They never expand, defend themselves, and ask for help when attacked. Every nation has influence with each city-state: gifts of gold or military units, completed quests, trade routes and defeating barbarians or their enemies near the city raise it; it slips back toward zero by a point every other turn. At ' + R.CS.friend + ' you are a friend; at ' + R.CS.ally + ', with more influence than anyone else, you are its one ally. Maritime friends add food to your capital, mercantile ones gold and a luxury, cultured ones culture, militaristic ones a free unit now and then; allies get more, plus the city-state\u2019s resources and its vote in the United Nations. Declaring war drops your influence to ' + R.CS.war + ', and conquering one angers all the others (' + R.CS.capture + '). Take a conquered city-state back from its conqueror and you may set it free, which makes you its ally. Each city-state also has a unique bonus that only its ally gets, and it joins its ally\u2019s wars (making peace when the ally does). Quests include clearing camps, trade routes, wonders, resources, natural wonders, technologies, sending a Great Person and settling an old feud with another city-state. With enough troops near its city you can demand tribute of gold or workers, at a cost in influence with it and every other city-state you know.'],
      religion: ['Religion', 'Faith comes from temples, cathedrals, religious wonders, holy cities and natural wonders inside your borders. At ' + R.RELIGION.pantheon + ' faith you can adopt a pantheon, a small bonus that only one nation can have. More faith brings a Great Prophet, who can found one of a limited number of religions in one of your cities (its holy city), choosing a founder belief, which rewards you by how far your religion spreads, and a follower belief, which helps every city that follows it, whoever owns it. Later prophets can enhance it with a second follower belief, or preach. Religions spread by themselves from city to city (within ' + R.RELIGION.range + ' tiles, faster from holy cities and along trade routes), and you can speed this up with Missionaries bought with faith. Faith also buys temples and cathedrals, and festivals that start a short celebration. City-states convert too. Open the Religion screen from the top bar.'],
      ages: ['Ages and era score', 'The game moves through ages. A new age begins when the world as a whole reaches a new era (or after ' + R.AGES.maxLen + ' turns at most, scaled to the game length). During an age every nation earns era score from historic moments: founding its first few cities each age, a first colony across the sea, wonders (+' + R.AGES.MOMENTS.wonder + '), natural wonders (+' + R.AGES.MOMENTS.nw + ', +' + (R.AGES.MOMENTS.nw + R.AGES.MOMENTS.nwFirst) + ' if first), meeting nations, destroying barbarian camps, Great People, pantheons and religions, entering a new era (+' + R.AGES.MOMENTS.eraFirst + ' if first in the world), new governments, conquests, city-state alliances, big cities and more. When the age ends, a score below the dark threshold brings a Dark Age; reaching the golden threshold brings a Golden Age, and climbing straight from a dark age to golden brings a Heroic Age. The thresholds rise every age, and further after each golden age. A Golden Age gives +1 content citizen in every city, +10% culture and protection from culture flips, plus the golden bonus of your dedication; a Heroic Age the same with three dedications. A Dark Age costs one content citizen in every city but the capital and makes defections likelier, but lets you pick a powerful Dark Age policy. Click the age next to the turn counter to see your score and choose dedications.'],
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
        return h + '</tbody></table>';
      }
      if (c0 === 'govs') { var g = R.GOVS[k]; return '<h3>' + esc(g.name) + '</h3><p>' + esc(g.desc) + '</p><table><tbody><tr><td>Requires</td><td>' + (g.tech ? link('techs', g.tech, techName(g.tech)) : 'nothing') + '</td></tr><tr><td>Highest science or luxury rate</td><td class="num">' + g.rate + '%</td></tr><tr><td>Units supported free per city</td><td class="num">' + g.free + '</td></tr><tr><td>Martial law</td><td class="num">' + (g.martial ? 'up to ' + g.martial + ' units' : 'none') + '</td></tr></tbody></table>'; }
      if (c0 === 'nations') {
        var nc = R.CIVS[+k];
        return '<div style="display:flex;gap:14px;align-items:center"><canvas id="pIcon" width="192" height="192" style="width:96px;height:96px;border-radius:12px"></canvas><div><h3 style="margin:0">The ' + esc(nc.name) + '</h3><div style="color:var(--mute)">' + esc(nc.land) + ' · led by ' + esc(nc.leader) + '</div></div></div>' +
          '<p><b>' + esc(nc.ability.name) + ':</b> ' + esc(nc.ability.desc) + '</p><p>Unique unit: ' + link('units', nc.uu, U[nc.uu].name) + ' (replaces ' + esc(U[U[nc.uu].replaces].name) + '). Unique building: ' + link('buildings', nc.ub, R.BUILDINGS[nc.ub].name) + ' (replaces ' + esc(R.BUILDINGS[R.BUILDINGS[nc.ub].replaces].name) + ').</p>' +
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
