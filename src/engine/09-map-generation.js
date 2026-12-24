  /* ---------- map generation ---------- */
  var GEN = { sea: 0, rain: 0, temp: 0, age: 'normal' };   // set from the advanced settings before a map is made
  /* Map kinds made by genMap (Earth is drawn from real data). Each is built from soft elliptical "blobs" of land
     plus layered noise, with a different recipe per kind and random variety in every recipe. */
  var MAP_KINDS = ['continents', 'pangaea', 'smallcont', 'archipelago', 'terra', 'inland', 'highlands', 'fractal', 'lakes', 'serpent', 'shattered', 'mirror', 'hemispheres', 'iceage', 'islandcont'];
  function genMap(w, h, seed, type) {
    var r = mulberry(seed), band = TP.band;
    // a globe: rows run north to south, columns wrap; noise is sampled in move units (U across, V down)
    function rim(x, y) { if (band) { var rw = x + y; return rw < 1 || rw >= h - 1; } return x < 1 || y < 1 || x >= w - 1 || y >= h - 1; }
    var scale = w / 58, centers = null, seaFrac = 0.56, ring = null, edge = false, rough = 0, startBox = null, channel = 0, mirror = false, lakeMul = 1, cold = 0;
    function rr(a, b) { return a + r() * (b - a); }
    function lobes(c, n, sz) {     // bumps around a blob's rim so no landmass is a plain ellipse
      for (var k = 0; k < n; k++) {
        var ang = r() * Math.PI * 2, f = rr(0.45, 0.8), ca = Math.cos(c[4]), sa = Math.sin(c[4]);
        var ox = Math.cos(ang) * c[2] * f, oy = Math.sin(ang) * c[3] * f;
        centers.push([c[0] + ox * ca - oy * sa, c[1] + ox * sa + oy * ca, c[2] * sz * rr(0.6, 1), c[3] * sz * rr(0.5, 0.9), r() * Math.PI, c[5]]);
      }
    }
    function isles(n, lo, hi, band) {
      for (var k = 0; k < n; k++) { var sz = rr(lo, hi); centers.push([rr(-0.88, 0.88), band ? (r() < 0.5 ? -1 : 1) * rr(0.5, 0.85) : rr(-0.85, 0.85), sz, sz * rr(1, 1.6), r() * Math.PI]); }
    }
    if (type === 'continents') {
      // two to four continents (more on big maps), in a row or a grid, each with its own size, tilt and lobes
      var kc = scale > 1.4 ? 3 + Math.floor(r() * 4) : 2 + Math.floor(r() * 3), main = [];
      centers = [];
      if (kc <= 3) for (var ci = 0; ci < kc; ci++) main.push([(ci / Math.max(1, kc - 1)) * (kc === 2 ? 1.05 : 1.3) - (kc === 2 ? 0.525 : 0.65) + rr(-0.08, 0.08), rr(-0.25, 0.25), (kc === 2 ? 0.34 : 0.27) * rr(0.8, 1.15), rr(0.5, 0.7), rr(-0.35, 0.35)]);
      else { var cols = Math.ceil(kc / 2); for (ci = 0; ci < kc; ci++) { var row = ci % 2, col = Math.floor(ci / 2); main.push([(col / Math.max(1, cols - 1)) * 1.4 - 0.7 + (row ? rr(0.05, 0.2) : -rr(0.05, 0.2)) * (cols > 1 ? 1 : 0), (row ? 0.38 : -0.38) + rr(-0.08, 0.08), (0.92 / cols) * rr(0.42, 0.55), rr(0.26, 0.36), rr(-0.5, 0.5)]); } }
      main.forEach(function (c, k) { c[5] = 'm' + k; centers.push(c); lobes(c, 1 + Math.floor(r() * 3), 0.55); });
      channel = 0.35;
      isles(Math.round((4 + Math.floor(r() * 5)) * Math.max(1, scale)), 0.06, 0.12, true);
      seaFrac = 0.6;
    } else if (type === 'smallcont') {
      // five to nine mid-sized lands scattered across the sea
      var ks = Math.round((5 + Math.floor(r() * 3)) * Math.max(1, scale * 0.8)); centers = [];
      var gc = Math.ceil(Math.sqrt(ks * 1.6)), gr = Math.ceil(ks / gc), cells = [];
      for (var gy = 0; gy < gr; gy++) for (var gx = 0; gx < gc; gx++) cells.push([gx, gy]);
      for (ci = cells.length - 1; ci > 0; ci--) { var cj = Math.floor(r() * (ci + 1)), tc = cells[ci]; cells[ci] = cells[cj]; cells[cj] = tc; }
      for (ci = 0; ci < ks; ci++) {
        var cx = ((cells[ci][0] + rr(0.3, 0.7)) / gc) * 1.75 - 0.875, cy = ((cells[ci][1] + rr(0.3, 0.7)) / gr) * 1.6 - 0.8;
        var c0 = [cx, cy, (0.85 / gc) * rr(0.45, 0.6), (0.8 / gr) * rr(0.45, 0.6), r() * Math.PI, 's' + ci]; centers.push(c0); lobes(c0, 1 + Math.floor(r() * 2), 0.5);
      }
      isles(Math.round(4 * Math.max(1, scale)), 0.05, 0.09);
      seaFrac = 0.62; channel = 0.4;
    } else if (type === 'archipelago') {
      // a scatter of islands, from large to tiny: every nation needs boats early
      var ki = Math.round((11 + Math.floor(r() * 6)) * Math.max(1, scale)); centers = [];
      var ac = Math.ceil(Math.sqrt(ki * 1.5)), ar = Math.ceil(ki / ac);
      for (ci = 0; ci < ki; ci++) {
        var col2 = ci % ac, row2 = Math.floor(ci / ac);
        var bsz = rr(0.55, 1.1) / Math.sqrt(ki / 9);
        centers.push([((col2 + rr(0.25, 0.75)) / ac) * 1.8 - 0.9, ((row2 + rr(0.25, 0.75)) / ar) * 1.7 - 0.85, 0.12 * bsz, 0.15 * bsz * rr(0.8, 1.4), r() * Math.PI]);
      }
      isles(Math.round(8 * Math.max(1, scale)), 0.04, 0.07);
      seaFrac = 0.68; channel = 0.45;
    } else if (type === 'terra') {
      // an Old World where every nation begins, and an empty New World across the deep ocean
      var left = r() < 0.5, sx = left ? -1 : 1; centers = [];
      var ow = [sx * rr(0.4, 0.5), rr(-0.1, 0.1), rr(0.4, 0.46), rr(0.62, 0.74), rr(-0.25, 0.25), 'old']; centers.push(ow); lobes(ow, 3 + Math.floor(r() * 2), 0.45);
      var nwc = [-sx * rr(0.58, 0.66), rr(-0.15, 0.15), rr(0.2, 0.26), rr(0.55, 0.72), rr(-0.3, 0.3), 'new']; centers.push(nwc); lobes(nwc, 2, 0.5);
      for (ci = 0; ci < Math.round(4 * Math.max(1, scale)); ci++) { var ts = rr(0.05, 0.09); centers.push([-sx * rr(0.3, 0.9), rr(-0.8, 0.8), ts, ts * 1.3, r() * Math.PI]); }
      startBox = left ? [0, 0.5] : [0.5, 1];
      seaFrac = 0.6; channel = 0.5;
    } else if (type === 'inland') {
      // a ring of land around a great inland sea, open to the ocean in places
      ring = [rr(-0.08, 0.08), rr(-0.06, 0.06), rr(0.56, 0.64), rr(0.2, 0.26), r() * Math.PI * 2, r() < 0.5 ? null : r() * Math.PI * 2];
      centers = []; isles(Math.round(3 * Math.max(1, scale)), 0.05, 0.08);
      seaFrac = 0.6;
    } else if (type === 'serpent') {
      // one long winding continent: a chain of blobs along a wave from one side of the world to the other
      centers = []; var segs = Math.round(9 * Math.max(1, scale * 0.8)), amp = rr(0.35, 0.55), ph = r() * Math.PI * 2, waves = rr(1, 1.8);
      for (ci = 0; ci < segs; ci++) {
        var f0 = ci / (segs - 1), sxp = f0 * 1.76 - 0.88, syp = Math.sin(ph + f0 * Math.PI * 2 * waves) * amp;
        var dyp = Math.cos(ph + f0 * Math.PI * 2 * waves) * amp * Math.PI * 2 * waves / 1.76;
        centers.push([sxp, syp, rr(0.13, 0.17) * 9 / segs * 1.3, rr(0.16, 0.22), Math.atan(dyp), 'snake']);
      }
      isles(Math.round(4 * Math.max(1, scale)), 0.05, 0.09);
      seaFrac = 0.66;
    } else if (type === 'shattered') {
      // one great land broken into many pieces by narrow straits: neighbours are close, but boats help early
      centers = []; var kp = Math.round(rr(9, 13) * Math.max(1, scale * 0.8)), pc = Math.ceil(Math.sqrt(kp * 1.4)), pr = Math.ceil(kp / pc);
      for (ci = 0; ci < kp; ci++) {
        var cxs = ((ci % pc + rr(0.35, 0.65)) / pc) * 1.5 - 0.75, cys = ((Math.floor(ci / pc) + rr(0.35, 0.65)) / pr) * 1.3 - 0.65;
        centers.push([cxs, cys, (1.05 / pc) * rr(0.6, 0.8), (0.95 / pr) * rr(0.6, 0.8), r() * Math.PI, 'p' + ci]);
      }
      channel = 0.16; seaFrac = 0.55;
    } else if (type === 'mirror') {
      // two matching halves: the west is made at random and the east is its mirror image, for a fair start
      mirror = true; centers = [];
      var hm = [rr(-0.62, -0.42), rr(-0.15, 0.15), rr(0.32, 0.42), rr(0.5, 0.7), rr(-0.4, 0.4), 'w']; centers.push(hm); lobes(hm, 2 + Math.floor(r() * 2), 0.5);
      for (ci = 0; ci < Math.round(2 * Math.max(1, scale)); ci++) { var ms = rr(0.05, 0.09); centers.push([rr(-0.9, -0.15), rr(-0.8, 0.8), ms, ms * 1.3, r() * Math.PI]); }
      seaFrac = 0.6;
    } else if (type === 'hemispheres') {
      // two great continents, east and west, with a wide ocean between them scattered with islands
      centers = [];
      [-1, 1].forEach(function (sd, k) {
        var hc = [sd * rr(0.55, 0.62), rr(-0.12, 0.12), rr(0.27, 0.33), rr(0.6, 0.72), rr(-0.3, 0.3), 'h' + k]; centers.push(hc); lobes(hc, 2 + Math.floor(r() * 2), 0.5);
      });
      for (ci = 0; ci < Math.round(7 * Math.max(1, scale)); ci++) { var hs = rr(0.05, 0.1); centers.push([rr(-0.22, 0.22), rr(-0.8, 0.8), hs, hs * rr(1, 1.5), r() * Math.PI]); }
      channel = 0.5; seaFrac = 0.62;
    } else if (type === 'iceage') {
      // a cold world with low seas: three wide lands joined by bridges of land, broad ice and tundra, little warm farmland
      centers = []; var ia = r() * Math.PI * 2;
      for (ci = 0; ci < 3; ci++) {
        var an = ia + ci * Math.PI * 2 / 3, ic = [Math.cos(an) * 0.58, Math.sin(an) * 0.42, rr(0.22, 0.27), rr(0.32, 0.4), r() * Math.PI, 'i' + ci];
        centers.push(ic); lobes(ic, 2, 0.5);
      }
      for (ci = 0; ci < 3; ci++) { var a0 = ia + ci * Math.PI * 2 / 3 + Math.PI / 3; centers.push([Math.cos(a0) * 0.34, Math.sin(a0) * 0.25, 0.07, 0.16, a0, 'i' + ci], [Math.cos(a0) * 0.34, Math.sin(a0) * 0.25, 0.16, 0.07, a0, 'i' + ((ci + 1) % 3)]); }
      cold = 0.38; seaFrac = 0.56;
    } else if (type === 'islandcont') {
      // one great continent in the middle of an ocean full of islands, large and small
      var icm = [rr(-0.06, 0.06), rr(-0.05, 0.05), rr(0.36, 0.42), rr(0.42, 0.5), rr(-0.3, 0.3), 'main']; centers = [icm]; lobes(icm, 2 + Math.floor(r() * 2), 0.45);
      for (ci = 0; ci < Math.round(20 * Math.max(1, scale)); ci++) {
        var ang1 = r() * Math.PI * 2, rad1 = rr(0.68, 0.92), is1 = rr(0.05, 0.11);
        centers.push([Math.cos(ang1) * rad1, Math.sin(ang1) * rad1 * 0.9, is1, is1 * rr(1, 1.6), r() * Math.PI, 'isle' + ci]);
      }
      channel = 0.5; seaFrac = 0.62;
    } else if (type === 'lakes') {
      // a broad land riddled with lakes, big and small, and more rivers than anywhere else
      var lm = [rr(-0.1, 0.1), rr(-0.06, 0.06), rr(0.66, 0.78), rr(0.58, 0.7), rr(-0.25, 0.25)]; centers = [lm];
      lobes(lm, 2 + Math.floor(r() * 2), 0.45); isles(Math.round(2 * Math.max(1, scale)), 0.05, 0.08);
      lakeMul = 6; seaFrac = 0.5;
    } else if (type === 'fractal') {
      // no plan at all: coasts, bays and islands straight from the noise
      edge = true; seaFrac = 0.6;
    } else {
      // one landmass (also Highlands): a tilted, lobed supercontinent with a few islands offshore
      var pm = [rr(-0.12, 0.12), rr(-0.08, 0.08), rr(0.62, 0.78), rr(0.55, 0.72), rr(-0.3, 0.3)]; centers = [pm];
      lobes(pm, 2 + Math.floor(r() * 3), 0.42);
      isles(Math.round((2 + Math.floor(r() * 4)) * Math.max(1, scale)), 0.05, 0.09);
      if (type === 'highlands') rough = 1;
      seaFrac = 0.56;
    }
    function layer(cell) {
      var per = band ? Math.max(2, Math.round(w / cell)) : 0, cw = band ? w / per : cell;
      var gw = band ? per : Math.ceil(w / cell) + 2, gh = Math.ceil((band ? h / 2 : h) / cell) + 2, g = [];
      for (var i = 0; i < gw * gh; i++) g.push(r());
      return function (x, y) {
        var fx = x / cw, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        var sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), ix1 = ix + 1;
        if (band) { ix = ((ix % per) + per) % per; ix1 = (ix + 1) % per; }
        var a = g[iy * gw + ix], b = g[iy * gw + ix1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
    }
    var n1 = layer(9 * Math.max(1, scale * 0.85)), n2 = layer(4.5 * Math.max(1, scale * 0.7)), n3 = layer(2.2), m1 = layer(7 * Math.max(1, scale * 0.8)), m2 = layer(3);
    // how ragged the coasts are differs from map to map
    var wA = edge ? 0.6 : rr(0.45, 0.6), wB = edge ? 0.3 : rr(0.25, 0.38), wC = 1 - wA - wB, fall = edge ? 0 : rr(0.7, 0.9);
    var N = w * h, elev = new Float32Array(N), moist = new Float32Array(N), lat = new Float32Array(N), UU = new Float32Array(N), VV = new Float32Array(N);
    for (var i0 = 0; i0 < N; i0++) {
      var x, y, nx, ny;
      if (band) { var rw0 = (i0 / w) | 0; x = (i0 % w) + (rw0 & 1) * 0.5; y = rw0 / 2; nx = x / w * 2 - 1; ny = rw0 / (h - 1) * 2 - 1; }
      else { x = i0 % w; y = (i0 / w) | 0; nx = x / (w - 1) * 2 - 1; ny = y / (h - 1) * 2 - 1; }
      if (mirror && nx > 0) { nx = -nx; x = band ? w - x : w - 1 - x; }
      UU[i0] = x; VV[i0] = y;
      var d2 = 9, gA = -1, dA = 9, dB = 9;
      if (centers) for (var cc = 0; cc < centers.length; cc++) {
        var C = centers[cc], qx = nx - C[0], qy = ny - C[1];
        if (band) qx -= 2 * Math.round(qx / 2);
        var ca = Math.cos(C[4] || 0), sa = Math.sin(C[4] || 0);
        var ax = (qx * ca + qy * sa) / C[2], ay = (-qx * sa + qy * ca) / C[3], dd2 = (ax * ax + ay * ay) * 0.5, gid = C[5] == null ? cc : C[5];
        d2 = Math.min(d2, dd2);
        // nearest and second-nearest separate landmass: a channel of sea is cut along the line between them
        if (dd2 < dA) { if (gid !== gA) dB = dA; dA = dd2; gA = gid; } else if (gid !== gA && dd2 < dB) dB = dd2;
      }
      var rgx = nx - (ring ? ring[0] : 0); if (band) rgx -= 2 * Math.round(rgx / 2);
      if (ring) { var rd = Math.sqrt(Math.pow(rgx / 0.95, 2) + Math.pow((ny - ring[1]) / 0.85, 2)); d2 = Math.min(d2, Math.pow((rd - ring[2]) / ring[3], 2) * 0.5); }
      if (edge) { var ex = band ? 0 : Math.max(0, Math.abs(nx) - 0.8) / 0.2, ey = Math.max(0, Math.abs(ny) - 0.75) / 0.25; d2 = (ex * ex + ey * ey) * 0.8; }
      var i = i0;
      elev[i] = n1(x, y) * wA + n2(x, y) * wB + n3(x, y) * wC - d2 * fall;
      if (ring) { var rin = Math.sqrt(Math.pow(rgx / 0.95, 2) + Math.pow((ny - ring[1]) / 0.85, 2)); if (rin < ring[2] - ring[3] * 0.5) elev[i] -= (ring[2] - ring[3] * 0.5 - rin) * 1.2;
        // one or two straits to the outer ocean
        var ang0 = Math.atan2((ny - ring[1]) / 0.85, rgx / 0.95);
        [ring[4], ring[5]].forEach(function (sa0) { if (sa0 == null) return; var da = Math.abs(((ang0 - sa0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (da < 0.13) elev[i] -= Math.min(1, (0.13 - da) / 0.07) * 0.9; }); }
      if (channel && dB < 9) { var gap = Math.sqrt(dB) - Math.sqrt(dA); if (gap < channel) elev[i] -= (channel - gap) / channel * 0.45; }
      moist[i] = m1(x, y) * 0.7 + m2(x, y) * 0.3;
      lat[i] = Math.abs(ny);
    }
    var sorted = Array.prototype.slice.call(elev).sort(function (a, b) { return a - b; });
    var sea = sorted[Math.floor(N * (seaFrac + GEN.sea))];
    var land = [];
    for (i = 0; i < N; i++) if (elev[i] > sea) land.push(i);
    // high ground: elevation plus ridge lines, so mountains run in chains rather than lumps
    var rdg = layer(3.5), hiE = new Float32Array(N);
    land.slice().sort(function (a, b) { return elev[a] - elev[b]; }).forEach(function (ii, k) { hiE[ii] = (k / land.length) * 0.55 + Math.pow(1 - Math.abs(rdg(UU[ii], VV[ii]) * 2 - 1), 2) * 0.45; });
    var byE = land.slice().sort(function (a, b) { return hiE[b] - hiE[a]; });
    var byM = land.slice().sort(function (a, b) { return moist[a] - moist[b]; });
    var terr = new Array(N).fill('ocean'), mrank = new Float32Array(N);
    byM.forEach(function (ii, k) { mrank[ii] = k / byM.length; });
    land.forEach(function (ii) {
      var q = Math.max(0, Math.min(0.999, mrank[ii] + GEN.rain - cold * 0.3)), L = lat[ii] - GEN.temp + cold, t;
      if (L > 0.9) t = 'glacier';
      else if (L > 0.8) t = q > 0.7 ? 'forest' : 'tundra';
      else if (q < 0.16 && L < 0.62) t = 'desert';
      else if (q < 0.42) t = 'plains';
      else if (q < 0.72) t = 'grass';
      else t = L < 0.38 ? 'jungle' : 'forest';
      terr[ii] = t;
    });
    // world age: young worlds are rugged, old ones worn flat; Highlands add more on top
    var mtn = (GEN.age === 'young' ? 0.1 : GEN.age === 'old' ? 0.045 : 0.07) + rough * 0.05, hil = (GEN.age === 'young' ? 0.25 : GEN.age === 'old' ? 0.14 : 0.19) + rough * 0.13;
    byE.forEach(function (ii, k) {
      var q = k / byE.length;
      if (terr[ii] === 'glacier') return;
      if (q < mtn) terr[ii] = 'mountains'; else if (q < hil) terr[ii] = 'hills';
      else if (q > 0.8 && mrank[ii] > 0.55 && lat[ii] < 0.8 && r() < 0.45) terr[ii] = 'swamp';
    });
    // rivers run downhill from high ground to the sea, along tile edges (4 directions)
    // lakes: small pockets of water in low ground well inland (many more in the Highlands)
    var nl = Math.round(land.length / (rough ? rr(70, 110) : rr(180, 420)) * lakeMul);
    for (var li = 0, ltries = 0; li < nl && ltries < nl * 30; ltries++) {
      var l0 = land[Math.floor(r() * land.length)], lx = xOf(l0), ly = yOf(l0), inner = true;
      for (var dy3 = -2; dy3 <= 2 && inner; dy3++) for (var dx3 = -2; dx3 <= 2; dx3++) { var X3 = lx + dx3, Y3 = ly + dy3; if (!inb(X3, Y3) || terr[idx(X3, Y3)] === 'ocean') { inner = false; break; } }
      if (!inner || terr[l0] === 'mountains' || terr[l0] === 'glacier') continue;
      var lake = [l0], want = 2 + Math.floor(r() * (lakeMul > 1 ? 18 : 5));
      for (var lit = 0; lake.length < want && lit < want * 6; lit++) {
        var lc = lake[Math.floor(r() * lake.length)], lnx = xOf(lc) + DIR8[Math.floor(r() * 4) * 2][0], lny = yOf(lc) + DIR8[Math.floor(r() * 4) * 2][1];
        if (rim(lnx, lny)) break;
        var lj = idx(lnx, lny); if (lake.indexOf(lj) < 0 && terr[lj] !== 'mountains') lake.push(lj); else if (lakeMul === 1 && r() < 0.3) break;
      }
      lake.forEach(function (j) { terr[j] = 'ocean'; });
      li++;
    }
    var river = new Uint8Array(N), nr = Math.round(land.length / rr(45, 75) * (lakeMul > 1 ? 1.6 : 1)), D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var rv = 0, rtries = 0; rv < nr && rtries < nr * 25; rtries++) {
      var s0 = byE[Math.floor(r() * byE.length * 0.4)];
      if (river[s0]) continue;
      var touch = false;
      for (var t4 = 0; t4 < 4; t4++) { var tx4 = xOf(s0) + D4[t4][0], ty4 = yOf(s0) + D4[t4][1]; if (inb(tx4, ty4) && river[idx(tx4, ty4)]) touch = true; }
      if (touch) continue;
      var path = [s0], cur = s0, ok = false;
      for (var st = 0; st < 70; st++) {
        var cx0 = xOf(cur), cy0 = yOf(cur), best = -1, be = 1e9, end = false;
        for (var d4 = 0; d4 < 4; d4++) {
          var X4 = cx0 + D4[d4][0], Y4 = cy0 + D4[d4][1];
          if (!inb(X4, Y4) || rim(X4, Y4)) continue;
          var j4 = idx(X4, Y4);
          if (terr[j4] === 'ocean' || river[j4]) { end = true; break; }
          if (path.indexOf(j4) >= 0) continue;
          var hugs = false;     // don't run alongside our own earlier course
          for (var k4 = 0; k4 < 4 && !hugs; k4++) { var hx4 = X4 + D4[k4][0], hy4 = Y4 + D4[k4][1]; if (!inb(hx4, hy4)) continue; var hj = idx(hx4, hy4); if (hj !== cur && path.indexOf(hj) >= 0) hugs = true; }
          if (hugs) continue;
          var e4 = elev[j4] + r() * 0.01; if (e4 < be) { be = e4; best = j4; }
        }
        if (end) { ok = true; break; }
        if (best < 0) break;
        path.push(best); cur = best;
      }
      if (ok && path.length >= 3) { path.forEach(function (j) { river[j] = 1; }); rv++; }
    }
    var tiles = [], rot = band ? Math.floor(r() * w) : 0;
    for (i = 0; i < N; i++) { var tl = { t: terr[i], sp: null, own: -1, v: Math.floor(r() * 4), c: -1 }; if (river[i]) tl.river = 1; tiles.push(tl); }
    if (rot) {     // turn the globe so the old map edge falls anywhere, often across a continent
      var turned = new Array(N);
      for (i = 0; i < N; i++) { var rw1 = (i / w) | 0; turned[rw1 * w + ((i % w) + rot) % w] = tiles[i]; }
      tiles = turned;
    }
    if (band) polarIce(tiles, w, h);
    markDeep(tiles, w, h);
    placeResources(tiles, w, h, r);
    // a mirrored world: copy the west onto the east exactly, lakes, rivers and resources too
    var mi = null, west = null;
    if (mirror) {
      mi = function (i) {
        if (!band) { var yy = (i / w) | 0; return yy * w + (w - 1 - i % w); }
        var rm = (i / w) | 0, c0 = ((i % w) - rot + w) % w, cm = (((w - c0 - (rm & 1)) % w) + w) % w;
        return rm * w + (cm + rot) % w;
      };
      west = function (i) {
        if (!band) return i % w < (w - 1) / 2;
        var rm = (i / w) | 0, c0 = ((i % w) - rot + w) % w; return c0 + (rm & 1) * 0.5 < w / 2;
      };
      for (i = 0; i < N; i++) if (west(i)) { var src = tiles[i], cp = JSON.parse(JSON.stringify(src)); cp.v = tiles[mi(i)].v; tiles[mi(i)] = cp; }
    }
    var g = components(tiles, w, h, tiles.filter(function (t) { return t.t !== 'ocean' && !t.pole; }).length, r);
    g.startBox = startBox; g.rot = rot / w; g.mirror = mi; g.west = west;
    return g;
  }
  /* the real Earth (from Freeciv's scenario maps); resources are scattered fresh each game */
  var ECODE = { o: 'ocean', g: 'grass', p: 'plains', d: 'desert', t: 'tundra', f: 'forest', h: 'hills', m: 'mountains', j: 'jungle', s: 'swamp', i: 'glacier' };
  function earthMap(em, seed) {
    var r = mulberry(seed), tiles = [], land = 0, w = TP.w, h = TP.h;
    for (var i = 0; i < w * h; i++) {
      var q = earthCell(em, i), t = { t: ECODE[em.rows[q[1]][q[0]]], sp: null, own: -1, v: Math.floor(r() * 4), c: -1 };
      if (em.river[q[1] * em.w + q[0]] === '1' && t.t !== 'ocean') t.river = 1;
      tiles.push(t);
    }
    if (TP.band) polarIce(tiles, w, h);
    tiles.forEach(function (t) { if (t.t !== 'ocean' && !t.pole) land++; });
    markDeep(tiles, w, h);
    placeResources(tiles, w, h, r);
    return components(tiles, w, h, land, r);
  }
  /* globe Earth: the real map (columns are longitude, rows latitude) sampled onto the wrapping rows */
  function earthDims(em) { var P = Math.round(em.w * 0.56); return [P, P * 2]; }    // true proportions: as far round as from pole to pole
  function earthCell(em, i) {
    if (!TP.band) return [i % em.w, (i / em.w) | 0];
    var r0 = (i / TP.w) | 0, c0 = i % TP.w, lon = (c0 + (r0 & 1) * 0.5 + 0.25) / TP.w, lat = (r0 + 0.5) / TP.h;
    return [Math.min(em.w - 1, Math.floor(lon * em.w)), Math.min(em.h - 1, Math.floor(lat * em.h))];
  }
  /* a place given on the real map ([column, row]) as globe coordinates */
  function earthPos(em, p) {
    if (!TP.band) return p;
    var r0 = Math.max(1, Math.min(TP.h - 2, Math.round((p[1] + 0.5) / em.h * TP.h - 0.5))), c0 = Math.round((p[0] + 0.5) / em.w * TP.w - 0.25 - (r0 & 1) * 0.5);
    c0 = ((c0 % TP.w) + TP.w) % TP.w;
    var i = r0 * TP.w + c0; return [xOf(i), yOf(i)];
  }
  /* the top and bottom rows of a globe are solid polar ice that nothing can cross */
  function polarIce(tiles, w, h) {
    for (var i = 0; i < w * h; i++) { var r0 = (i / w) | 0; if (r0 === 0 || r0 === h - 1) { tiles[i].t = 'glacier'; tiles[i].pole = 1; delete tiles[i].river; } }
  }
  /* Mountains cannot be crossed (until a tunnel is dug), so no valley may be sealed off: wherever a range splits a landmass,
     the lowest way through it becomes a pass of hills. Pieces of land smaller than 3 tiles are left as they are. */
  function carvePasses(tiles, w, h) {
    var N = w * h, i, land = function (k) { return tiles[k].t !== 'ocean' && !tiles[k].pole; }, open = function (k) { return land(k) && tiles[k].t !== 'mountains'; };
    function nbrs(k, f) { var x = xOf(k), y = yOf(k); for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (inb(X, Y)) f(idx(X, Y)); } }
    // landmasses, mountains included
    var mass = new Int32Array(N).fill(-1), nm = 0;
    for (i = 0; i < N; i++) { if (!land(i) || mass[i] >= 0) continue; var st = [i]; mass[i] = nm; while (st.length) { var k = st.pop(); nbrs(k, function (j) { if (land(j) && mass[j] < 0) { mass[j] = nm; st.push(j); } }); } nm++; }
    for (var guard = 0; guard < 200; guard++) {
      // the open (non-mountain) pieces of land
      var comp = new Int32Array(N).fill(-1), size = [], cm = [], nc = 0;
      for (i = 0; i < N; i++) { if (!open(i) || comp[i] >= 0) continue; var s2 = [i], n = 0; comp[i] = nc; while (s2.length) { var k2 = s2.pop(); n++; nbrs(k2, function (j) { if (open(j) && comp[j] < 0) { comp[j] = nc; s2.push(j); } }); } size.push(n); cm.push(mass[i]); nc++; }
      // in each landmass, join the biggest piece to the nearest other piece worth joining
      var done = true;
      for (var m = 0; m < nm; m++) {
        var pieces = []; for (var q = 0; q < nc; q++) if (cm[q] === m && size[q] >= 3) pieces.push(q);
        if (pieces.length < 2) continue;
        var big = pieces.sort(function (a, b) { return size[b] - size[a]; })[0];
        // 0-1 search from the big piece: open land costs 0, mountains 1; stop at the first tile of another piece
        var dist0 = new Int32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), dq = [];
        for (i = 0; i < N; i++) if (comp[i] === big) { dist0[i] = 0; dq.push(i); }
        var head = 0, hit = -1, buf = [];
        while (head < dq.length || buf.length) {
          if (head >= dq.length) { dq = dq.concat(buf); buf = []; }
          var c0 = dq[head++];
          if (comp[c0] >= 0 && comp[c0] !== big && size[comp[c0]] >= 3) { hit = c0; break; }
          nbrs(c0, function (j) {
            if (!land(j) || mass[j] !== m) return;
            var cost = dist0[c0] + (tiles[j].t === 'mountains' ? 1 : 0);
            if (cost < dist0[j]) { dist0[j] = cost; prev[j] = c0; if (tiles[j].t === 'mountains') buf.push(j); else dq.push(j); }
          });
        }
        if (hit < 0) continue;
        for (var k3 = hit; k3 >= 0; k3 = prev[k3]) if (tiles[k3].t === 'mountains') {
          tiles[k3].t = 'hills'; tiles[k3].pass = 1;
          if (tiles[k3].sp && R.SPECIALS[tiles[k3].sp] && R.SPECIALS[tiles[k3].sp].on.indexOf('hills') < 0) delete tiles[k3].sp;
        }
        done = false;
      }
      if (done) break;
    }
  }
  function components(tiles, w, h, landCount, r) {
    var N = w * h, i;
    carvePasses(tiles, w, h);
    // land components (polar ice does not join the continents)
    var comp = 0, sizes = [];
    for (i = 0; i < N; i++) {
      if (tiles[i].t === 'ocean' || tiles[i].pole || tiles[i].c >= 0) continue;
      var stack = [i], n = 0; tiles[i].c = comp;
      while (stack.length) {
        var k2 = stack.pop(); n++;
        var kx = xOf(k2), ky = yOf(k2);
        for (var dd = 0; dd < 8; dd++) {
          var X2 = kx + DIR8[dd][0], Y2 = ky + DIR8[dd][1];
          if (!inb(X2, Y2)) continue;
          var j = idx(X2, Y2);
          if (tiles[j].t !== 'ocean' && !tiles[j].pole && tiles[j].c < 0) { tiles[j].c = comp; stack.push(j); }
        }
      }
      sizes.push(n); comp++;
    }
    var main = sizes.indexOf(Math.max.apply(null, sizes));
    return { tiles: tiles, main: main, sizes: sizes, landCount: landCount, r: r };
  }

  /* ocean more than 2 tiles from land is deep: early galleys must keep to the coast */
  function markDeep(tiles, w, h) {
    for (var i = 0; i < w * h; i++) {
      var x = xOf(i), y = yOf(i), t = tiles[i]; if (t.t !== 'ocean') { delete t.deep; continue; }
      var land = false;
      for (var dy = -2; dy <= 2 && !land; dy++) for (var dx = -2; dx <= 2; dx++) { var X = x + dx, Y = y + dy; if (inb(X, Y) && tiles[idx(X, Y)].t !== 'ocean' && !tiles[idx(X, Y)].pole) { land = true; break; } }
      if (land) delete t.deep; else t.deep = 1;
    }
  }
  var RES_WEIGHT = { food: 3, luxury: 1.1, strategic: 1 }, RARE = { aluminium: 0.6, uranium: 0.45, oil: 0.8, cocoa: 1.4, tea: 1.3, marble: 1.3 };
  /* each kind of resource keeps its share of the land however many types it has: the weights were set when there were
     six land types of each kind (`RES_BASE`); luxuries get a little more now that there are many more of them */
  var RES_BASE = { food: 6, luxury: 6, strategic: 6 }, RES_MORE = { luxury: 1.15 };
  function resKindWeights() {
    var n = { food: 0, luxury: 0, strategic: 0 };
    for (var k in R.SPECIALS) { var sp = R.SPECIALS[k]; if (sp.on.length === 1 && sp.on[0] === 'ocean') continue; n[sp.kind]++; }
    var o = {}; for (var q in n) o[q] = RES_WEIGHT[q] * (n[q] ? Math.min(1, RES_BASE[q] / n[q]) : 1) * (RES_MORE[q] || 1); return o;
  }
  /* sea resources by the coast: warm waters have turtles, pearls and coral; cold ones salmon and amber */
  var SEA_RES = { any: [['fish', 0.05], ['whales', 0.02], ['crabs', 0.015], ['kelp', 0.015], ['oil', 0.006]], warm: [['turtles', 0.01], ['pearls', 0.015], ['coral', 0.013]], cold: [['salmon', 0.012], ['amber', 0.015], ['pearls', 0.009]] };
  function placeResources(tiles, w, h, r) {
    var KW = resKindWeights();
    for (var i = 0; i < tiles.length; i++) {
      var tt = tiles[i]; tt.sp = null;
      var x0 = xOf(i), y0 = yOf(i);
      if (tt.pole) continue;
      if (tt.t === 'ocean') {
        if (tt.deep) continue;
        var nearLand = false;
        for (var d = 0; d < 8; d++) { var X = x0 + DIR8[d][0], Y = y0 + DIR8[d][1]; if (inb(X, Y) && tiles[idx(X, Y)].t !== 'ocean' && !tiles[idx(X, Y)].pole) nearLand = true; }
        // shallow water by the coast: fish, whales, crabs, pearls, coral; now and then oil under the sea bed
        if (nearLand) {
          var cold = Math.abs(latOf(x0, y0)) > 0.45, list = SEA_RES.any.concat(cold ? SEA_RES.cold : SEA_RES.warm), q = r();
          for (var si = 0; si < list.length; si++) { if (!R.SPECIALS[list[si][0]]) continue; q -= list[si][1]; if (q < 0) { tt.sp = list[si][0]; break; } }
        }
        else if (r() < 0.012) tt.sp = 'oil';
        continue;
      }
      if (r() >= 0.11) continue;
      var opts = [], tot = 0;
      for (var k in R.SPECIALS) { var sp = R.SPECIALS[k]; if (sp.on.indexOf(tt.t) < 0 || sp.on.length === 1 && sp.on[0] === 'ocean') continue; var wgt = KW[sp.kind] * (RARE[k] || 1); opts.push([k, wgt]); tot += wgt; }
      var pick = r() * tot;
      for (var o = 0; o < opts.length; o++) { pick -= opts[o][1]; if (pick <= 0) { tt.sp = opts[o][0]; break; } }
    }
  }
  /* the resource on a tile as nation `cid` sees it (strategic resources need their technology first) */
  function spSeen(t, cid) {
    if (!t.sp) return null;
    var s = R.SPECIALS[t.sp];
    if (s.reveal) { if (cid == null || cid < 0 || !S.civs[cid] || !knows(S.civs[cid], s.reveal)) return null; }
    return t.sp;
  }
  /* resources a nation can use: inside its cities' land and connected (road, mine, farm or the city itself), or imported */
  var resCache = {};
  function resOf(cid) {
    var key = S.turn + ':' + S.cities.length + ':' + (S.resGen || 0);
    var hit = resCache[cid];
    if (hit && hit.key === key && hit.S === S) return hit.v;
    var v = {}, cv = S.civs[cid];
    citiesOf(cid).forEach(function (c) {
      var br = borderR(c);
      for (var dy = -br; dy <= br; dy++) for (var dx = -br; dx <= br; dx++) {
        var X = c.x + dx, Y = c.y + dy; if (!inb(X, Y)) continue;
        var t = tile(X, Y); if (t.own !== c.id) continue;
        var sp = spSeen(t, cid); if (!sp || R.SPECIALS[sp].kind === 'food') continue;
        if (t.road || t.mine || t.farm || T[t.t].water || (X === c.x && Y === c.y)) v[sp] = v[sp] || 'own';
      }
    });
    if (cv && cv.imp) for (var r0 in cv.imp) if (cv.imp[r0].until > S.turn && !v[r0]) v[r0] = 'import';
    // city-states: a mercantile friend shares its luxury; an ally shares every resource it has connected
    if (isNation(cv)) S.civs.forEach(function (cs) {
      if (!cs.cs || !cs.alive) return;
      var tier = csTier(cs, cid); if (!tier) return;
      if (cs.cs.lux && CSR.TYPES[cs.cs.type][tier === 2 ? 'ally' : 'friend'].lux && !v[cs.cs.lux]) v[cs.cs.lux] = 'cs';
      if (tier === 2) { var cr = resOf(cs.id); for (var k in cr) if (cr[k] === 'own' && !v[k]) v[k] = 'cs'; }
    });
    resCache[cid] = { key: key, S: S, v: v };
    return v;
  }
  function haveRes(cid, r0) { return !r0 || !!resOf(cid)[r0]; }
  /* content citizens from n luxuries: the first few count fully, then with diminishing returns (R.LUX_CONTENT) */
  function luxContent(n) { var LC = R.LUX_CONTENT || { full: 99, per: 1 }; return n <= LC.full ? n : LC.full + Math.floor((n - LC.full) / LC.per); }
  function nLux(cid) { var v = resOf(cid), n = 0; for (var k in v) if (R.SPECIALS[k].kind === 'luxury' && !luxBanned(k)) n++; return n + fashionLux(cid); }
  function resChanged() { S.resGen = (S.resGen || 0) + 1; }
  /* a resource deal: `from` gives `to` access to r for RES_TRADE_TURNS turns */
  function giveRes(from, to, r0) {
    var cv = civ(to); cv.imp = cv.imp || {};
    cv.imp[r0] = { from: from, until: S.turn + R.RES_TRADE_TURNS };
    resChanged();
  }
  /* resources `a` could export to `b` (owned by a, missing for b) */
  function resOnlyA(a, b) { if (fx(a).autarky || fx(b).autarky) return []; var va = resOf(a), vb = resOf(b), out = []; for (var k in va) if (va[k] === 'own' && !vb[k]) out.push(k); return out; }   // Autarky: no resource trade

  function siteScore(x, y, forAI) {
    if (!inb(x, y)) return -1;
    var t = tile(x, y);
    if (T[t.t].water || t.t === 'mountains' || t.t === 'glacier') return -1;
    var s = 0, water = 0;
    for (var k = 0; k < RAD.length; k++) {
      var X = x + RAD[k][0], Y = y + RAD[k][1];
      if (!inb(X, Y)) continue;
      var tt = tile(X, Y);
      if (forAI && tt.own >= 0) continue;
      var y0 = tileYield(X, Y);
      var wgt = T[tt.t].water ? 0.55 : 1;
      if (T[tt.t].water) water++;
      s += (y0.f * 2.2 + y0.p * 1.0 + y0.t * 0.6) * wgt;
      if (tt.nw && forAI) s += 8;
    }
    if (water > 13) s *= 0.7;
    if (t.t === 'hills') s += 3;
    if (t.t === 'grass' || t.t === 'plains') s += 2;
    if (t.sp) s -= 2;
    if (t.t === 'swamp' || t.t === 'jungle') s -= 3;
    return s;
  }

  /* start in a later era: every nation gets the earlier technologies, more settlers and workers, gold and a later date */
  var ERA_START = [1, 70, 135, 195];
  function advancedStart(era) {
    S.turn = Math.max(1, Math.round((ERA_START[era] || 1) * maxTurns() / R.MAX_TURNS));
    S.civs.forEach(function (cv) {
      if (cv.barb) return;
      R.TECHS.forEach(function (t) { if (t.era < era) cv.techs[t.id] = 1; });
      cv.gold += 60 * era;
      var st = cv.start; if (!st) return;
      for (var i = 0; i < era; i++) addUnit(cv.id, 'settlers', st[0], st[1]);
      for (i = 0; i < Math.ceil(era / 2) + 1; i++) addUnit(cv.id, ownU(cv.id, 'workers'), st[0], st[1]);
      var def = 'warrior';
      for (var k in U) { var uk = U[k]; if (uk.kind !== 'foot' || uk.civ || uk.res || !uk.tech || uk.tech === 'nobuild' || !knows(cv, uk.tech)) continue; if (uk.d > U[def].d || (uk.d === U[def].d && uk.a > U[def].a)) def = k; }
      def = ownU(cv.id, def);
      for (i = 0; i < era; i++) addUnit(cv.id, def, st[0], st[1]);
      if (cv.gov === 'despotism' && era >= 2 && cv.techs.monarchy) cv.gov = 'monarchy';
      cv.research = null;
    });
  }
  function maxTurns() { return (S && S.maxTurns) || R.MAX_TURNS; }
  /* the difficulty level's settings (old saves used easy / normal / hard) */
  var OLD_DIFF = { easy: 'chieftain', normal: 'prince', hard: 'king' };
  function diffKey() { var k = S && S.diff; k = OLD_DIFF[k] || k; return R.DIFFICULTY[k] ? k : 'prince'; }
  function D() { return R.DIFFICULTY[diffKey()]; }
  /* a difficulty setting for one nation: rivals get the level's value, the player and barbarians get 1 */
  function dAI(cv, k) { return !cv || cv.human || cv.barb || cv.cs ? 1 : D()[k]; }
  /* combat strength multiplier for a side: rivals by difficulty, barbarians by their own setting */
  function attDiff(cid) { var cv = civ(cid); if (!cv || cv.human) return 1; return cv.barb ? D().barbStr : cv.cs ? 1 : D().combat; }
  function earthSize(size) { return size === 'small' || size === 'standard' ? 'small' : 'large'; }
  /* every start gets horses or iron within reach, so nobody is locked out of early armies */
  function ensureStartRes(x, y) {
    var have = {}, spots = { horses: [], iron: [] };
    RAD.forEach(function (d) {
      var X = x + d[0], Y = y + d[1]; if (!inb(X, Y) || (d[0] === 0 && d[1] === 0)) return;
      var t = tile(X, Y); if (t.sp) { have[t.sp] = 1; return; }
      if (t.t === 'grass' || t.t === 'plains') spots.horses.push(t);
      if (t.t === 'hills' || t.t === 'mountains') spots.iron.push(t);
    });
    ['horses', 'iron'].forEach(function (k) { if (!have[k] && spots[k].length) spots[k][Math.floor(Math.random() * spots[k].length)].sp = k; });
  }

