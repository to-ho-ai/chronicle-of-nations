
  /* ---------- wonders that change the map ----------
     Panama Canal: digs a channel (t.canal) from its city across the narrowest neck of land to a different sea, which
     ships may sail through (land units still walk over it). Great Wall: while it works, barbarians cannot set foot in
     its owner's land, and the renderer draws the wall along that border. Machu Picchu: must be built beside a
     mountain; it stands on that mountain (S.wonderTile), and mountains the city works give food and gold. */
  function waterBodies() {
    var c = PF.wb; if (c && c.S === S && c.n === S.tiles.length && c.t === S.turn) return c.id;
    var N = S.tiles.length, id = new Int32Array(N).fill(-1), next = 0;
    for (var i = 0; i < N; i++) {
      if (id[i] >= 0 || !T[S.tiles[i].t].water) continue;
      var st = [i]; id[i] = next;
      while (st.length) { var k = st.pop(), x = xOf(k), y = yOf(k); for (var d = 0; d < 8; d++) { var X = x + DIR8[d][0], Y = y + DIR8[d][1]; if (!inb(X, Y)) continue; var n = idx(X, Y); if (id[n] < 0 && T[S.tiles[n].t].water) { id[n] = next; st.push(n); } } }
      next++;
    }
    PF.wb = { S: S, n: N, t: S.turn, id: id }; return id;
  }
  function digCanal(c) {
    var wb = waterBodies(), start = idx(c.x, c.y), mine = {};
    // the seas the city already touches
    for (var d = 0; d < 8; d++) { var X = c.x + DIR8[d][0], Y = c.y + DIR8[d][1]; if (inb(X, Y)) { var n0 = idx(X, Y); if (wb[n0] >= 0) mine[wb[n0]] = 1; } }
    // breadth-first over land (not mountains) until a tile touches another sea
    var from = {}, q = [start], seen = {}; seen[start] = 1; var goal = -1, goalSea = -1;
    for (var h = 0; h < q.length && q.length < 4000; h++) {
      var k = q[h], x = xOf(k), y = yOf(k);
      if (dist(x, y, c.x, c.y) > 12) continue;
      for (d = 0; d < 8; d++) {
        X = x + DIR8[d][0]; Y = y + DIR8[d][1]; if (!inb(X, Y)) continue;
        var n = idx(X, Y), t = S.tiles[n];
        if (wb[n] >= 0) { if (!mine[wb[n]] && k !== start) { goal = k; goalSea = wb[n]; break; } continue; }
        if (seen[n] || t.t === 'mountains' || t.t === 'glacier') continue;
        seen[n] = 1; from[n] = k; q.push(n);
      }
      if (goal >= 0) break;
    }
    if (goal < 0) return 0;
    var len = 0;
    for (var p = goal; p !== start && p != null; p = from[p]) { S.tiles[p].canal = 1; len++; }
    S.tiles[start].canal = 1;
    return len;
  }
  function gwOwner() { var w = S.wonders.greatwall; if (w == null || w < 0) return -1; var c = cmap[w]; return c && !civ(c.civ).techs.metallurgy ? c.civ : -1; }
  function barbBlocked(u, x, y) { if (!civ(u.civ).barb) return false; var o = gwOwner(); return o >= 0 && tileOwner(x, y) === o; }
  function mountainBeside(c) {
    var best = -1;
    for (var d = 0; d < 8; d++) { var X = c.x + DIR8[d][0], Y = c.y + DIR8[d][1]; if (inb(X, Y) && S.tiles[idx(X, Y)].t === 'mountains') { best = idx(X, Y); break; } }
    return best;
  }
  function mapWonderBuilt(c, w) {
    if (w === 'panama' || w === 'suez') {
      var len = digCanal(c);
      emit({ type: 'info', civ: c.civ, x: c.x, y: c.y, text: len ? 'The ' + B[w].name + ' is open: ' + len + ' tile' + (len > 1 ? 's' : '') + ' of channel from ' + c.name + ' join two seas, and ships may now sail across.' : 'The ' + B[w].name + ' is open in ' + c.name + ', though no second sea lay close enough to dig through to.' });
    }
    if (w === 'machupicchu') { var m = mountainBeside(c); if (m >= 0) { S.wonderTile = S.wonderTile || {}; S.wonderTile.machupicchu = m; } }
  }
