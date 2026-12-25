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
