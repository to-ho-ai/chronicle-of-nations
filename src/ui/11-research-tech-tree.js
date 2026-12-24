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

