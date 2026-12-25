  /* ---------- Freeciv "Amplio2" artwork (GPL v2; artists listed in art/CREDITS.txt) ----------
     Freeciv tiles are 96x48; ours are 64x32 world units, so every sprite is drawn at 2/3 scale.
     Coastlines, hills, forests and mountains follow Freeciv's own matching rules. */
  var FC = { ready: false, on: true, spr: {}, k: 64 / 96, cls: null, clsFor: null, cell: {}, blend: {}, comp: {} };
  function composed(key, build) {     // one canvas per distinct tile look, so each tile is a single blit
    var c = FC.comp[key]; if (c) return c;
    c = document.createElement('canvas'); c.width = 96; c.height = 48; c.lw = 96; c.lh = 48;
    build(c.getContext('2d')); FC.comp[key] = c; return c;
  }
  var FCT = { grass: 'grassland', plains: 'plains', desert: 'desert', tundra: 'tundra', forest: 'forest', hills: 'hills', mountains: 'mountains', jungle: 'jungle', swamp: 'swamp', glacier: 'arctic' };
  var VIEWER = -1;   // whose eyes the map is drawn with (hidden resources stay hidden)
  function spv(t) { return Engine.spSeen(t, VIEWER); }
  /* an audience hall behind a leader: their colour, columns, a banner and a soft light; era 0..5 changes the hall */
  function audience(civName, color, era, mood, w, h, noBust) {
    var o = mk(w, h), c = o[0], x = o[1], dark = shade(color, -0.55), mid = shade(color, -0.25);
    var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, dark); g.addColorStop(1, '#0d0f0e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    var cols = era >= 4 ? '#5a6066' : era >= 2 ? '#6a5a48' : '#8a7a5a';
    for (var i = 0; i < 6; i++) { var cx = 12 + i * (w - 24) / 5; x.fillStyle = cols; x.globalAlpha = 0.55; x.fillRect(cx - 7, h * 0.08, 14, h); x.globalAlpha = 0.35; x.fillStyle = '#000'; x.fillRect(cx + 3, h * 0.08, 4, h); }
    x.globalAlpha = 1;
    x.fillStyle = mid; x.beginPath(); x.moveTo(w / 2 - 34, 0); x.lineTo(w / 2 + 34, 0); x.lineTo(w / 2 + 34, h * 0.7); x.lineTo(w / 2, h * 0.62); x.lineTo(w / 2 - 34, h * 0.7); x.fill();
    var lg = x.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.55);
    lg.addColorStop(0, mood === 'angry' ? 'rgba(255,90,60,.28)' : mood === 'happy' ? 'rgba(255,220,140,.3)' : 'rgba(255,240,210,.16)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    if (noBust) return c;
    var p = portrait(civName, color, 96, mood); x.save(); x.beginPath(); x.ellipse(w / 2, h * 0.52, h * 0.42, h * 0.46, 0, 0, 7); x.clip(); x.drawImage(p, w / 2 - h * 0.46, h * 0.06, h * 0.92, h * 0.92); x.restore();
    x.strokeStyle = '#c9a24a'; x.lineWidth = 3; x.beginPath(); x.ellipse(w / 2, h * 0.52, h * 0.42, h * 0.46, 0, 0, 7); x.stroke();
    return c;
  }
  /* a dig site: a mound of earth with a pick and a little flag */
  function digSprite() {
    if (cache.dig) return cache.dig;
    var o = mk(56, 56), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(28, 46, 20, 6, 0, 0, 7); x.fill();
    x.fillStyle = '#8a6238'; x.beginPath(); x.ellipse(28, 42, 18, 9, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#a9794a'; x.beginPath(); x.ellipse(24, 40, 9, 4, 0, Math.PI, 0); x.fill();
    x.strokeStyle = '#5a3d22'; x.lineWidth = 3; x.beginPath(); x.moveTo(20, 38); x.lineTo(38, 16); x.stroke();
    x.strokeStyle = '#c9ccd2'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(31, 13); x.quadraticCurveTo(38, 14, 44, 22); x.stroke();
    x.strokeStyle = '#3a2a1a'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(42, 40); x.lineTo(42, 18); x.stroke();
    x.fillStyle = '#e0b84a'; x.beginPath(); x.moveTo(42, 18); x.lineTo(52, 21); x.lineTo(42, 25); x.fill();
    cache.dig = c; return c;
  }
  var DRAWN_SP = { saltpeter: 1, aluminium: 1, uranium: 1, crabs: 1, pearls: 1, coral: 1 };   // no Freeciv sprite: drawn in code on top
  function drawnSp(sv) { return !!(DRAWN_SP[sv] || !FC.spr['sp.' + sv]); }      // ...and so is any resource the tileset has no picture for
  function loadArt(cb) {
    function fail() { FC.ready = false; if (cb) cb(false); }
    try {
      fetch('art/amplio2.json').then(function (r) { return r.json(); }).then(function (idx) {
        var img = new Image();
        img.onload = function () {
          for (var k in idx.sprites) {
            var r = idx.sprites[k], c = document.createElement('canvas');
            c.width = r[2]; c.height = r[3]; c.lw = r[2]; c.lh = r[3];
            c.getContext('2d').drawImage(img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
            FC.spr[k] = c;
          }
          FC.ready = true; if (cb) cb(true);
        };
        img.onerror = fail;
        img.src = 'art/amplio2.png';
      }).catch(fail);
    } catch (e) { fail(); }
  }
  function sub(src, sx, sy, w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.lw = w; c.lh = h; c.getContext('2d').drawImage(src, sx, sy, w, h, 0, 0, w, h); return c; }
  // a coast quarter: cut from a cellgroup sprite and masked to the tile diamond (as Freeciv's crop_sprite does)
  var CELL_CROP = { N: [24, 24], S: [24, 0], E: [0, 12], W: [48, 12] }, CELL_AT = { N: [24, 0], S: [24, 24], E: [48, 12], W: [0, 12] };
  function coastCell(code, dir) {
    var key = code + dir; if (FC.cell[key]) return FC.cell[key];
    var src = FC.spr['cg.' + code]; if (!src) return null;
    var cr = CELL_CROP[dir], at = CELL_AT[dir], c = sub(src, cr[0], cr[1], 48, 24), x = c.getContext('2d');
    x.globalCompositeOperation = 'destination-in';
    x.beginPath(); x.moveTo(48 - at[0], 0 - at[1]); x.lineTo(96 - at[0], 24 - at[1]); x.lineTo(48 - at[0], 48 - at[1]); x.lineTo(0 - at[0], 24 - at[1]); x.closePath(); x.fill();
    FC.cell[key] = c; return c;
  }
  // a neighbour's ground faded in along one edge (Freeciv's dithered terrain blending)
  var BLEND_AT = { N: [48, 0], S: [0, 24], E: [48, 24], W: [0, 0] };
  function blendCell(terr, dir) {
    var key = terr + dir; if (FC.blend[key]) return FC.blend[key];
    var at = BLEND_AT[dir], c = sub(FC.spr['base.' + terr], at[0], at[1], 48, 24), x = c.getContext('2d');
    x.globalCompositeOperation = 'destination-in'; x.drawImage(FC.spr.dither, at[0], at[1], 48, 24, 0, 0, 48, 24);
    FC.blend[key] = c; return c;
  }
  function waterClass(S) {
    if (FC.clsFor === S.tiles) return FC.cls;
    var cls = new Uint8Array(S.w * S.h);   // 0 land, 1 shallow, 2 deep
    for (var i = 0; i < S.tiles.length; i++) {
      var x = Engine.xOf(i), y = Engine.yOf(i); if (!T[S.tiles[i].t].water) continue;
      var near = false;
      for (var q = 0; q < 8 && !near; q++) { var X = x + Engine.DIR8[q][0], Y = y + Engine.DIR8[q][1]; if (Engine.inb(X, Y) && !T[S.tiles[Engine.idx(X, Y)].t].water) near = true; }
      cls[i] = S.tiles[i].deep ? 2 : 1;
    }
    FC.cls = cls; FC.clsFor = S.tiles; return cls;
  }
  function fcBlit(ctx, c, p, lx, ly, seen) {
    if (!c) return;
    var k = FC.k; ctx.drawImage(seen ? c : dim(c), p[0] - 32 + lx * k, p[1] - 16 + ly * k, c.lw * k, c.lh * k);
  }
  var LET = ['l', 's', 'd'];
  function fcGround(ctx, S, x, y, t, p, seen, exp) {
    var cls = waterClass(S);
    function L(dx, dy, me) { var X = x + dx, Y = y + dy; if (!Engine.inb(X, Y)) return me; return LET[cls[Engine.idx(X, Y)]]; }
    if (T[t.t].water) {
      var me = LET[cls[Engine.idx(x, y)]];
      var cells = { N: L(-1, -1, me) + L(0, -1, me) + me + L(-1, 0, me), S: me + L(1, 0, me) + L(1, 1, me) + L(0, 1, me),
                    E: L(0, -1, me) + L(1, -1, me) + L(1, 0, me) + me, W: L(-1, 0, me) + me + L(0, 1, me) + L(-1, 1, me) };
      var wk = 'w' + cells.N + cells.S + cells.E + cells.W, outs = '';
      [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]].forEach(function (o) { var X = x + o[1], Y = y + o[2]; if (Engine.inb(X, Y) && S.tiles[Engine.idx(X, Y)].river) outs += o[0]; });
      if (outs) wk += 'o' + outs;
      fcBlit(ctx, composed(wk, function (g) {
        for (var d in cells) { var at = CELL_AT[d], cc = coastCell(cells[d], d); if (cc) g.drawImage(cc, at[0], at[1]); }
        for (var oi = 0; oi < outs.length; oi++) { var os = FC.spr['river.out.' + outs[oi]]; if (os) g.drawImage(os, 0, 0); }
      }), p, 0, 0, seen);
      return;
    }
    var terr = FCT[t.t], NB4 = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }, nb = {}, key = 'l' + terr;
    for (var dir in NB4) {
      var X = x + NB4[dir][0], Y = y + NB4[dir][1];
      if (!Engine.inb(X, Y) || (exp && !exp[Engine.idx(X, Y)])) { key += '-'; continue; }
      var o = S.tiles[Engine.idx(X, Y)].t; if (T[o].water || o === t.t) { key += '-'; continue; }
      nb[dir] = FCT[o]; key += o[0] + o[1];
    }
    if (t.farm) key += 'F';
    var rv = t.river ? riverMask(S, x, y) : -1;
    if (rv >= 0) key += 'R' + rv;
    var city = Engine.cityAt(x, y), l1 = null, extras = [];
    if (!city && (t.t === 'forest' || t.t === 'hills' || t.t === 'jungle')) { l1 = 'l1.' + terr + '.' + l1mask(S, x, y, t); key += l1; }
    var sv = spv(t);
    if (!city && t.t !== 'mountains') {
      if (t.mine) extras.push('imp.mine');
      if (sv && !drawnSp(sv)) extras.push('sp.' + (sv === 'game' ? (t.t === 'tundra' ? 'game.tundra' : 'game.forest') : sv === 'oil' && t.t === 'glacier' ? 'oil.glacier' : sv));
      if (t.hut) extras.push('imp.hut');
      if (t.pol) extras.push('imp.pollution');
      key += extras.join('');
    }
    fcBlit(ctx, composed(key, function (g) {
      g.drawImage(FC.spr['base.' + terr], 0, 0);
      for (var d in nb) { var at2 = BLEND_AT[d]; g.drawImage(blendCell(nb[d], d), at2[0], at2[1]); }
      if (t.farm) g.drawImage(farmSprite(), 0, 0, 96, 48);
      if (rv >= 0 && FC.spr['river.' + rv]) g.drawImage(FC.spr['river.' + rv], 0, 0);
      if (l1 && FC.spr[l1]) g.drawImage(FC.spr[l1], 0, 0);
      extras.forEach(function (e) { if (FC.spr[e]) g.drawImage(FC.spr[e], 0, 0); });
    }), p, 0, 0, seen);
  }
  /* river connections: n=1 e=2 s=4 w=8, to other river tiles or the sea */
  function riverMask(S, x, y) {
    var m = 0, D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var k = 0; k < 4; k++) { var X = x + D[k][0], Y = y + D[k][1]; if (!Engine.inb(X, Y)) continue; var o = S.tiles[Engine.idx(X, Y)]; if (o.river || T[o.t].water) m |= 1 << k; }
    return m;
  }
  var ROAD_DIRS = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
  /* Freeciv railroad sprites (roads themselves are drawn as bold tracks for both art styles) */
  function fcRoads(ctx, S, x, y, t, p, seen) {
    var city = Engine.cityAt(x, y);
    var rail = t.rail || (city && Engine.civ(city.civ).techs.railroad);
    if (!rail) return;
    var any = false;
    for (var d in ROAD_DIRS) {
      var X = x + ROAD_DIRS[d][0], Y = y + ROAD_DIRS[d][1];
      if (!Engine.inb(X, Y)) continue;
      var o = S.tiles[Engine.idx(X, Y)];
      if (!(o.rail || (t.rail && Engine.cityAt(X, Y) && Engine.hasRail(X, Y)))) continue;
      fcBlit(ctx, FC.spr['rail.' + d], p, 0, 0, seen); any = true;
    }
    if (!any && t.rail) fcBlit(ctx, FC.spr['rail.isolated'], p, 0, 0, seen);
  }
  var HILLY = { hills: 1, mountains: 1 };
  function l1mask(S, x, y, t) {
    function same(X, Y) { if (!Engine.inb(X, Y)) return 1; var o = S.tiles[Engine.idx(X, Y)].t; return t.t === 'forest' || t.t === 'jungle' ? (o === 'forest' || o === 'jungle' ? 1 : 0) : (HILLY[o] ? 1 : 0); }
    return same(x, y - 1) | (same(x + 1, y) << 1) | (same(x, y + 1) << 2) | (same(x - 1, y) << 3);
  }
  // only mountains rise above their tile; everything else is baked into the ground image
  function fcStanding(ctx, S, x, y, t, p, seen, city) {
    if (!city) fcBases(ctx, t, p, seen, false);
    if (city || t.t !== 'mountains') return;
    fcBlit(ctx, FC.spr['l1.mountains.' + l1mask(S, x, y, t)], p, 0, -18, seen);
    if (t.mine) fcBlit(ctx, FC.spr['imp.mine'], p, 0, 0, seen);
    var sv2 = spv(t); if (sv2 && !drawnSp(sv2)) fcBlit(ctx, FC.spr['sp.' + sv2], p, 0, 0, seen);
    if (t.hut) fcBlit(ctx, FC.spr['imp.hut'], p, 0, 0, seen);
    if (t.pol) fcBlit(ctx, FC.spr['imp.pollution'], p, 0, 0, seen);
  }
  /* a district: a paved plaza in the district's colour with a few small buildings and its symbol */
  function shadeM(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; r = Math.min(255, Math.round(r * f)); g = Math.min(255, Math.round(g * f)); b = Math.min(255, Math.round(b * f)); return 'rgb(' + r + ',' + g + ',' + b + ')'; }
  function isoBox(ctx, x, y, w, d, h, col) {
    ctx.fillStyle = shadeM(col, 0.72); ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y + d); ctx.lineTo(x, y + d - h); ctx.lineTo(x - w, y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeM(col, 0.55); ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x, y + d); ctx.lineTo(x, y + d - h); ctx.lineTo(x + w, y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeM(col, 1.12); ctx.beginPath(); ctx.moveTo(x, y - d - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x, y + d - h); ctx.lineTo(x - w, y - h); ctx.closePath(); ctx.fill();
  }
  /* Districts are drawn like small quarters of the city: each kind with its own buildings, in the style of the era */
  function drawDistrict(ctx, t, p, seen) {
    var D = RULES.DISTRICTS[t.dk]; if (!D) return;
    var c = t.own >= 0 ? Engine.cityById(t.own) : null, cv = c ? Engine.S.civs[c.civ] : null;
    var era = cv ? Engine.eraOf(cv) : 0, spr = districtSprite(t.dk, era < 2 ? 0 : era < 4 ? 1 : era < 5 ? 2 : 3, cv ? cv.color : '#c8c0a8', cv ? CULTURE[cv.name] || 'european' : 'european');
    ctx.drawImage(seen ? spr : dim(spr), p[0] - 40, p[1] - 50, 80, 72);
  }
  function districtSprite(kind, b, color, style) {
    var key = 'dst' + kind + b + color + style; if (cache[key]) return cache[key];
    var o = mk(80, 72), cvs = o[0], x = o[1], cx = 40, cy = 50, r = prng(hash(key)), D = RULES.DISTRICTS[kind], acc = D.color;
    var stone = b >= 3 ? '#b9b8b2' : b === 2 ? '#a99c86' : '#cdbb95';
    function plaza(col) { dia(x, cx, cy, 56, 28); x.fillStyle = col; x.fill(); x.strokeStyle = 'rgba(40,30,20,.35)'; x.lineWidth = 1; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 0.6; for (var k = -3; k <= 3; k++) { line(x, cx - 26 + Math.abs(k) * 0, cy + k * 3.5, cx + 26, cy + k * 3.5); } }
    function tree(tx, ty, s0) { x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(tx + 1, ty + 1, 3 * s0, 1.4 * s0, 0, 0, 7); x.fill(); x.fillStyle = '#5a3c22'; x.fillRect(tx - 0.5, ty - 3 * s0, 1, 3 * s0); x.fillStyle = '#4f8a36'; circ(x, tx, ty - 4.5 * s0, 3.2 * s0); x.fill(); x.fillStyle = '#6aa548'; circ(x, tx - 0.8, ty - 5.3 * s0, 1.8 * s0); x.fill(); }
    function flag(fx, fy, col) { x.strokeStyle = '#2b2b2b'; x.lineWidth = 0.8; line(x, fx, fy, fx, fy - 10); x.fillStyle = col; poly(x, [fx, fy - 10, fx + 7, fy - 8.2, fx, fy - 6.4]); x.fill(); }
    function columns(x0, y0, w, h, n) { x.fillStyle = 'rgba(255,255,255,.55)'; for (var k = 0; k < n; k++) x.fillRect(x0 + k * w / n, y0 - h, 0.9, h); }
    var roofs = { classical: '#b5553a', babylonian: '#c9a46a', asian: '#8f2f2a', tropical: '#9a7a3c', celtic: '#5a4a3a', european: '#9a4a36' }, roof = roofs[style] || '#9a4a36';
    if (kind === 'port') {
      // jetties on the water, a warehouse, a boat at the quay; cranes later, a lighthouse early
      x.fillStyle = 'rgba(20,40,60,.25)'; dia(x, cx, cy, 58, 29); x.fill();
      x.fillStyle = '#8a6440'; poly(x, [cx - 24, cy + 2, cx + 2, cy - 11, cx + 6, cy - 9, cx - 20, cy + 4]); x.fill();
      poly(x, [cx - 6, cy + 10, cx + 20, cy - 3, cx + 24, cy - 1, cx - 2, cy + 12]); x.fill();
      x.strokeStyle = 'rgba(50,30,15,.6)'; x.lineWidth = 0.5; for (var pk = 0; pk < 6; pk++) { line(x, cx - 22 + pk * 4.4, cy + 2.6 - pk * 2.2, cx - 18 + pk * 4.4, cy + 4.4 - pk * 2.2); }
      box(x, cx - 8, cy - 2, 7, 6, b >= 2 ? '#9a8070' : '#b69a74', acc, b >= 2 ? 0 : 4);
      if (b >= 2) { x.fillStyle = acc; poly(x, [cx - 15, cy - 8, cx - 8, cy - 11.5, cx - 1, cy - 8, cx - 8, cy - 4.5]); x.fill(); }
      x.save(); x.translate(cx + 13, cy + 7); x.scale(0.55, 0.55); ship(x, 0, 0, b >= 2 ? 'transport' : b === 1 ? 'galleon' : 'trireme', color); x.restore();
      if (b >= 2) { x.strokeStyle = '#3b3f45'; x.lineWidth = 1.2; line(x, cx + 14, cy - 4, cx + 14, cy - 26); line(x, cx + 14, cy - 26, cx + 2, cy - 20); x.lineWidth = 0.6; line(x, cx + 4, cy - 21, cx + 4, cy - 14); }
      else { box(x, cx + 18, cy - 6, 2.8, 16, '#efe9dc', '#c8402e', 3); x.fillStyle = 'rgba(255,240,170,.85)'; circ(x, cx + 18, cy - 23, 1.6); x.fill(); }
    } else {
      plaza(kind === 'industrial' ? (b >= 2 ? '#7e776c' : '#a08a6a') : kind === 'encampment' ? '#a59468' : kind === 'holy' ? '#c8bda0' : stone);
      if (kind === 'campus') {
        // a library hall, an observatory dome and a quiet courtyard; a glass laboratory in the modern age
        tree(cx - 18, cy + 6, 1); tree(cx + 20, cy + 4, 0.9);
        var hall = box(x, cx - 6, cy + 2, 10, b >= 2 ? 10 : 7, '#ece2c8', b >= 3 ? '#6c88b8' : '#3f6fb8', 5);
        columns(cx - 15, cy + 3, 9, b >= 2 ? 9 : 6, 5);
        box(x, cx + 12, cy - 3, 5.5, b >= 2 ? 12 : 9, '#f1ebdc', null, 0);
        var dy0 = cy - 3 - (b >= 2 ? 12 : 9); x.fillStyle = '#e9eef4'; x.beginPath(); x.ellipse(cx + 12, dy0, 5.6, 5, 0, Math.PI, 0); x.fill(); x.strokeStyle = 'rgba(60,80,110,.5)'; x.lineWidth = 0.6; x.stroke();
        x.fillStyle = '#2f3a4a'; x.fillRect(cx + 11.4, dy0 - 4.6, 1.2, 4.6);
        if (b >= 1) { box(x, cx - 2, cy - 10, 3.4, b >= 2 ? 18 : 14, '#e4d9bf', acc, 4); x.fillStyle = '#f7f2e4'; circ(x, cx - 2, cy - 10 - (b >= 2 ? 13 : 10), 1.6); x.fill(); }
        if (b >= 3) { box(x, cx - 18, cy - 2, 6, 16, '#9fc4e8', null, 0); x.fillStyle = 'rgba(255,255,255,.5)'; for (var g1 = 0; g1 < 14; g1 += 3) x.fillRect(cx - 23, cy - 3 - g1, 4, 1); }
      } else if (kind === 'holy') {
        // a stepped shrine with a golden finial, a sacred grove and a pool
        x.fillStyle = '#4f8fbf'; x.beginPath(); x.ellipse(cx + 14, cy + 6, 7, 3, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 0.6; x.stroke();
        tree(cx - 20, cy + 4, 1.1); tree(cx - 15, cy + 9, 0.9); tree(cx + 22, cy - 2, 0.9);
        box(x, cx - 2, cy + 2, 13, 3, '#d9cfb6', null, 0);
        box(x, cx - 2, cy - 1, 10, 3, '#e6dcc2', null, 0);
        var top2;
        if (style === 'asian') { top2 = box(x, cx - 2, cy - 4, 6, 6, '#c33b2c', '#2f2a26', 3); box(x, cx - 2, cy - 13, 4.5, 4, '#c33b2c', '#2f2a26', 3); top2 = box(x, cx - 2, cy - 20, 3, 3, '#c33b2c', '#2f2a26', 4); }
        else if (style === 'babylonian') { top2 = box(x, cx - 2, cy - 4, 7, 8, '#e8d6ae', null, 0); x.fillStyle = b >= 1 ? '#3c7a9a' : '#d0a850'; x.beginPath(); x.ellipse(cx - 2, cy - 12, 6.4, 6, 0, Math.PI, 0); x.fill(); top2 = [cx - 2, cy - 18]; if (b >= 1) box(x, cx + 8, cy - 6, 1.8, 18, '#efe2c4', '#d0a850', 3); }
        else { top2 = box(x, cx - 2, cy - 4, 7, 8, '#ece3cc', acc, 6); if (b >= 1) top2 = box(x, cx + 6, cy - 6, 2.8, 16, '#e7dcc2', '#7a5aa8', 9); }
        x.fillStyle = '#f2c84b'; circ(x, top2[0], top2[1] - 1.5, 1.6); x.fill(); x.fillRect(top2[0] - 0.4, top2[1] - 6, 0.8, 4);
      } else if (kind === 'commercial') {
        // market stalls under striped awnings, a counting house with columns; a trading tower later
        var aw = ['#d9433a', '#e8c14a', '#3f7fc9', '#4e9a52'];
        [[-18, 6], [-10, 10], [14, 8], [20, 3]].forEach(function (q, k) {
          box(x, cx + q[0], cy + q[1], 4.5, 3, '#c8a878', null, 0);
          x.fillStyle = aw[k]; poly(x, [cx + q[0] - 5.5, cy + q[1] - 3, cx + q[0], cy + q[1] - 6.5, cx + q[0] + 5.5, cy + q[1] - 3, cx + q[0], cy + q[1] + 0.5]); x.fill();
          x.fillStyle = 'rgba(255,255,255,.65)'; poly(x, [cx + q[0] - 2.8, cy + q[1] - 4.7, cx + q[0] - 0.4, cy + q[1] - 6.1, cx + q[0] + 1.5, cy + q[1] - 5.2, cx + q[0] - 0.9, cy + q[1] - 3.6]); x.fill();
        });
        if (b >= 3) { box(x, cx + 2, cy - 4, 7, 28, '#c9b37a', null, 0); x.fillStyle = 'rgba(255,240,190,.6)'; for (var g2 = 0; g2 < 26; g2 += 3) { x.fillRect(cx - 4, cy - 6 - g2, 5, 1); x.fillRect(cx + 3, cy - 4 - g2, 5, 1); } }
        else { box(x, cx + 1, cy - 2, 9, b >= 2 ? 12 : 8, '#efe4c6', b >= 1 ? '#c99a2e' : roof, b >= 2 ? 3 : 5); columns(cx - 7, cy - 1, 8, b >= 2 ? 11 : 7, 4); }
        x.fillStyle = '#f2c84b'; circ(x, cx - 4, cy + 12, 1.6); x.fill(); circ(x, cx - 1.6, cy + 12.6, 1.3); x.fill();
      } else if (kind === 'industrial') {
        if (b <= 1) {
          // workshops, a forge and a windmill
          box(x, cx - 10, cy + 3, 8, 6, '#b8946a', roof, 4);
          box(x, cx + 10, cy + 4, 7, 5, '#a8865e', roof, 3);
          box(x, cx + 3, cy - 3, 3, 12, '#cdbfa2', null, 0);
          var mx = cx + 3, my = cy - 16; x.strokeStyle = '#6b5030'; x.lineWidth = 1.2;
          for (var bl = 0; bl < 4; bl++) { var an = bl * Math.PI / 2 + 0.4; line(x, mx, my, mx + Math.cos(an) * 10, my + Math.sin(an) * 10); }
          x.fillStyle = '#efe7d0'; for (bl = 0; bl < 4; bl++) { var an2 = bl * Math.PI / 2 + 0.4; x.save(); x.translate(mx + Math.cos(an2) * 6, my + Math.sin(an2) * 6); x.rotate(an2); x.fillRect(-4, 0, 8, 2.4); x.restore(); }
          x.fillStyle = '#3a2a1c'; circ(x, cx - 10, cy - 7, 2); x.fill(); smoke(x, cx - 10, cy - 9);
        } else {
          // brick halls with saw-tooth roofs and smoking chimneys
          for (var h2 = 0; h2 < 3; h2++) {
            var hx = cx - 14 + h2 * 9, hy = cy + 4 - h2 * 2;
            box(x, hx, hy, 6, 7, b >= 3 ? '#b8bcc0' : '#a9573d', null, 0);
            x.fillStyle = b >= 3 ? '#7f8a94' : '#5b5e63'; for (var st2 = 0; st2 < 3; st2++) poly(x, [hx - 6 + st2 * 4, hy - 7, hx - 2 + st2 * 4, hy - 11, hx - 2 + st2 * 4, hy - 7]), x.fill();
          }
          [[cx + 10, cy - 2, 22], [cx + 16, cy + 2, 18]].forEach(function (ch) { box(x, ch[0], ch[1], 2, ch[2], b >= 3 ? '#d0d4d8' : '#8a4a34', null, 0); x.fillStyle = '#c8402e'; x.fillRect(ch[0] - 2, ch[1] - ch[2] + 2, 4, 1.4); if (b < 3) smoke(x, ch[0], ch[1] - ch[2]); });
        }
      } else if (kind === 'theater') {
        // an amphitheatre of stone tiers around a stage; an opera house in later ages
        for (var tr = 0; tr < 4; tr++) { x.strokeStyle = tr % 2 ? '#d8ccb0' : '#c2b496'; x.lineWidth = 3; x.beginPath(); x.ellipse(cx - 4, cy + 2, 22 - tr * 4, 10 - tr * 2, 0, Math.PI * 0.95, Math.PI * 2.05); x.stroke(); }
        x.fillStyle = '#8a5a3a'; poly(x, [cx - 12, cy + 6, cx - 4, cy + 2, cx + 4, cy + 6, cx - 4, cy + 10]); x.fill();
        x.fillStyle = acc; x.fillRect(cx - 7, cy + 2, 1, -8); x.fillRect(cx - 1, cy + 2, 1, -8);
        x.fillStyle = acc; poly(x, [cx - 7, cy - 6, cx - 1, cy - 6, cx - 1, cy - 3, cx - 7, cy - 3]); x.fill();
        if (b >= 2) { box(x, cx + 16, cy - 4, 7, 10, '#efe6d2', null, 0); x.fillStyle = '#5f8a7a'; x.beginPath(); x.ellipse(cx + 16, cy - 14, 6.6, 6, 0, Math.PI, 0); x.fill(); columns(cx + 9, cy - 3, 7, 9, 4); }
        else { tree(cx + 18, cy + 2, 1); tree(cx + 22, cy - 4, 0.8); }
      } else if (kind === 'encampment') {
        // tents and a drill ground inside a palisade (brick barracks later)
        x.fillStyle = 'rgba(120,96,60,.6)'; dia(x, cx, cy + 1, 30, 15); x.fill();
        if (b >= 2) { box(x, cx - 8, cy - 2, 9, 7, '#9a5a42', '#4e5a4a', 0); box(x, cx + 10, cy + 2, 7, 6, '#9a5a42', '#4e5a4a', 0); }
        else [[-12, 0], [-4, -6], [6, -4], [12, 4]].forEach(function (q) { x.fillStyle = '#e6dcc0'; poly(x, [cx + q[0] - 5, cy + q[1] + 2, cx + q[0], cy + q[1] - 6, cx + q[0] + 5, cy + q[1] + 2]); x.fill(); x.fillStyle = '#b9ad90'; poly(x, [cx + q[0], cy + q[1] - 6, cx + q[0] + 5, cy + q[1] + 2, cx + q[0] + 2, cy + q[1] + 3]); x.fill(); x.fillStyle = '#3a2e22'; poly(x, [cx + q[0] - 1, cy + q[1] + 2, cx + q[0], cy + q[1] - 2, cx + q[0] + 1, cy + q[1] + 2]); x.fill(); });
        // palisade or wall around the edge
        var pts = [[cx - 27, cy], [cx, cy - 13.5], [cx + 27, cy], [cx, cy + 13.5]];
        for (var sg = 0; sg < 4; sg++) { var A = pts[sg], B2 = pts[(sg + 1) % 4]; for (var st3 = 0; st3 <= 9; st3++) { var f3 = st3 / 9, px = A[0] + (B2[0] - A[0]) * f3, py = A[1] + (B2[1] - A[1]) * f3; x.fillStyle = b >= 2 ? '#8c8478' : '#7a5632'; x.fillRect(px - 0.8, py - (b >= 2 ? 3.5 : 5), 1.6, b >= 2 ? 3.5 : 5); if (b < 2) { x.fillStyle = '#9a7246'; x.fillRect(px - 0.8, py - 5.6, 1.6, 0.8); } } }
        flag(cx + 2, cy - 8, color); flag(cx - 20, cy - 2, acc);
      }
    }
    // a small badge in the district's colour so it can be told apart at a glance
    var di = districtIcon(kind, 32); if (di) x.drawImage(di, cx + 13, cy - 32, 20, 20);
    cache[key] = cvs; return cvs;
  }
  /* ---------- district icons: a drawn symbol in a disc of the district's colour, `px` pixels across ---------- */
  var DICON = {
    campus: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 11); x.quadraticCurveTo(11, 8, 6, 9.5); x.lineTo(6, 22); x.quadraticCurveTo(11, 20.5, 16, 23.5); x.quadraticCurveTo(21, 20.5, 26, 22); x.lineTo(26, 9.5); x.quadraticCurveTo(21, 8, 16, 11); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(16, 11); x.lineTo(16, 23.5); x.stroke(); x.lineWidth = 0.8; [13, 15.5, 18].forEach(function (yy) { x.beginPath(); x.moveTo(8.5, yy - 1.2); x.lineTo(14, yy); x.moveTo(18, yy); x.lineTo(23.5, yy - 1.2); x.stroke(); }); },
    holy: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 5.5); x.lineTo(25.5, 12); x.lineTo(6.5, 12); x.closePath(); x.fill(); x.fillRect(7.5, 12.5, 17, 1.8); [9, 13, 17, 21].forEach(function (cx) { x.fillRect(cx, 14.8, 2.2, 7); }); x.fillRect(6.5, 22.2, 19, 2.4); },
    commercial: function (x) { [[12, 21], [12, 17.5], [12, 14], [21, 21], [21, 17.5]].forEach(function (c) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(c[0], c[1], 5.2, 2.2, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.8; x.stroke(); }); x.fillStyle = '#fff'; x.font = '700 9px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 21, 11.5); },
    port: function (x) { x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.arc(16, 8.5, 2.4, 0, 7); x.stroke(); x.beginPath(); x.moveTo(16, 11); x.lineTo(16, 25); x.moveTo(11, 14); x.lineTo(21, 14); x.stroke(); x.beginPath(); x.moveTo(7.5, 18); x.quadraticCurveTo(9, 25, 16, 25); x.quadraticCurveTo(23, 25, 24.5, 18); x.stroke(); x.fillStyle = '#fff'; [[7.5, 18, 5.5, 20], [24.5, 18, 26.5, 20]].forEach(function (q) { x.beginPath(); x.moveTo(q[0] - 2, q[1] + 0.5); x.lineTo(q[0], q[1] - 2.5); x.lineTo(q[0] + 2, q[1] + 0.5); x.fill(); }); },
    industrial: function (x) { x.fillStyle = '#fff'; x.beginPath(); for (var i = 0; i < 16; i++) { var a0 = i / 16 * Math.PI * 2, r0 = i % 2 ? 7 : 10; x.lineTo(16 + Math.cos(a0) * r0, 16 + Math.sin(a0) * r0); } x.closePath(); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(16, 16, 3.4, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; },
    theater: function (x) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(7, 8); x.quadraticCurveTo(16, 5.5, 25, 8); x.quadraticCurveTo(25.5, 22, 16, 26); x.quadraticCurveTo(6.5, 22, 7, 8); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(12, 13, 2.4, 1.6, 0.2, 0, 7); x.ellipse(20, 13, 2.4, 1.6, -0.2, 0, 7); x.fill(); x.lineWidth = 2; x.beginPath(); x.moveTo(11, 18.5); x.quadraticCurveTo(16, 23, 21, 18.5); x.stroke(); x.globalCompositeOperation = 'source-over'; },
    encampment: function (x) { x.strokeStyle = '#fff'; x.lineCap = 'round'; [[1, 0], [-1, 0]].forEach(function (s0) { var d = s0[0]; x.lineWidth = 2.6; x.beginPath(); x.moveTo(16 - 9 * d, 7); x.lineTo(16 + 7 * d, 23); x.stroke(); x.lineWidth = 2.2; x.beginPath(); x.moveTo(16 + 3 * d, 22.5); x.lineTo(16 + 9.5 * d, 18); x.stroke(); x.beginPath(); x.arc(16 + 8.6 * d, 24.6, 1.6, 0, 7); x.fillStyle = '#fff'; x.fill(); }); }
  };
  function districtIcon(kind, px) {
    var D = RULES.DISTRICTS[kind]; if (!D) return null;
    var key = 'dicon.' + kind + '.' + px; if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = c.height = px; var x = c.getContext('2d'), k = px / 32;
    x.scale(k, k);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(16, 17, 15, 0, 7); x.fill();
    x.fillStyle = D.color; x.beginPath(); x.arc(16, 16, 14.5, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6; x.stroke();
    var lay = document.createElement('canvas'); lay.width = lay.height = 32; var lx = lay.getContext('2d');
    if (DICON[kind]) DICON[kind](lx); else { lx.fillStyle = '#fff'; lx.font = '700 16px sans-serif'; lx.textAlign = 'center'; lx.textBaseline = 'middle'; lx.fillText(D.glyph || '?', 16, 17); }
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 1.5 / k; x.drawImage(lay, 0, 0);
    cache[key] = c; return c;
  }
  var DICON_URL = {};
  function districtIconUrl(kind) { if (!DICON_URL[kind]) { var c = districtIcon(kind, 40); DICON_URL[kind] = c ? c.toDataURL() : ''; } return DICON_URL[kind]; }
  function citadelFlag(ctx, p) {
    ctx.strokeStyle = '#3b3328'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p[0] + 10, p[1] - 4); ctx.lineTo(p[0] + 10, p[1] - 20); ctx.stroke();
    ctx.fillStyle = '#c8402e'; ctx.beginPath(); ctx.moveTo(p[0] + 10, p[1] - 20); ctx.lineTo(p[0] + 19, p[1] - 17); ctx.lineTo(p[0] + 10, p[1] - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.font = '700 5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('\u2605', p[0] + 13.5, p[1] - 15.5);
  }
  function fcBases(ctx, t, p, seen, front) {
    if (t.fortress) fcBlit(ctx, FC.spr[front ? 'base.fortress_fg' : 'base.fortress_bg'], p, 0, 0, seen);
    if (t.citadel && front) citadelFlag(ctx, p);
    if (t.airbase && !front) fcBlit(ctx, FC.spr['base.airbase'], p, 0, 0, seen);
  }
  var CULTURE = {}; RULES.CIVS.concat(RULES.CITY_STATES).forEach(function (c) { CULTURE[c.name] = c.style || 'european'; });
  function fcCityStyle(cv) {
    var era = Engine.eraOf(cv);
    if (cv.techs.computers) return 'modern';
    if (era >= 5) return 'electricage';
    if (era >= 4) return 'industrial';
    var st = CULTURE[cv.name] || (RULES.CIVS[cv.ci] || {}).style || 'european';
    if (era >= 2 && (st === 'celtic' || st === 'classical')) return 'european';
    return st;
  }
  function fcCity(ctx, c, p) {
    var cv = Engine.S.civs[c.civ], n = c.size <= 2 ? 0 : c.size <= 5 ? 1 : c.size <= 8 ? 2 : c.size <= 12 ? 3 : 4;
    fcBlit(ctx, FC.spr[(Engine.hasWalls(c) ? 'wall.' : 'city.') + fcCityStyle(cv) + '.' + n], p, 0, -24, true);
  }
  function fcUnit(ctx, u, up) {
    var cv = Engine.S.civs[u.civ];
    if (U[u.type].alien || U[u.type].undead || U[u.type].beast || U[u.type].machine) { var ak = U[u.type].mother ? 1.6 : U[u.type].still ? 1.4 : 1; ctx.drawImage(unitSprite(u.type, cv.color), up[0] - 24 * ak, up[1] - 40 * ak + 4, 48 * ak, 48 * ak); return; }      // the Visitors fly no flag
    if (cv.flMine && cv.fl) { var fsp = FC.spr['flag.' + cv.name], fk = FC.k; drawFlag(ctx, up[0] - 32 + 25 * fk, up[1] - 16 - 8 * fk, (fsp ? fsp.lw : 14) * fk, (fsp ? fsp.lh : 10) * fk, cv.fl, cv.color); }   // a flag of the player's own design
    else if (FC.spr['flag.' + cv.name]) fcBlit(ctx, FC.spr['flag.' + cv.name], up, 25, -8, true);
    else { var fk = FC.k; ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 0.8; line(ctx, up[0] - 32 + 27 * fk, up[1] - 16 - 6 * fk, up[0] - 32 + 27 * fk, up[1] - 16 + 6 * fk); ctx.fillStyle = cv.color; ctx.fillRect(up[0] - 32 + 27 * fk, up[1] - 16 - 6 * fk, 9 * fk, 6 * fk); }
    var usp = FC.spr['unit.' + (U[u.type].art || u.type)];
    if (usp) fcBlit(ctx, usp, up, 19, -6, true); else ctx.drawImage(unitSprite(u.type, cv.color), up[0] - 24, up[1] - 36, 48, 48);
    if (u.fort) fcBlit(ctx, FC.spr.fortified, up, 19, 18, true);
  }

