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
