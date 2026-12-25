  /* ---------- terrain features standing on a tile (64x96, centre 32,64) ---------- */
  function conifer(x, cx, cy, s, r) {
    x.strokeStyle = '#4a3222'; x.lineWidth = 1.4 * s; line(x, cx, cy, cx, cy - 3 * s);
    for (var k = 0; k < 3; k++) {
      var w = (6.5 - k * 1.6) * s, y0 = cy - 2 * s - k * 4.2 * s, h = 7 * s;
      poly(x, [cx - w, y0, cx, y0 - h, cx, y0]); x.fillStyle = '#3f7d39'; x.fill();
      poly(x, [cx + w, y0, cx, y0 - h, cx, y0]); x.fillStyle = '#2b5b2b'; x.fill();
    }
  }
  function broadleaf(x, cx, cy, s) {
    x.strokeStyle = '#4f3625'; x.lineWidth = 1.6 * s; line(x, cx, cy, cx, cy - 5 * s);
    x.fillStyle = '#356628'; circ(x, cx, cy - 8 * s, 5.2 * s); x.fill();
    x.fillStyle = '#477f32'; circ(x, cx - 1.6 * s, cy - 9.5 * s, 3.8 * s); x.fill();
    x.fillStyle = '#62a043'; circ(x, cx - 2.4 * s, cy - 10.5 * s, 1.9 * s); x.fill();
  }
  function peak(x, cx, cy, w, h, snow) {
    poly(x, [cx - w, cy, cx, cy - h, cx + w * 0.15, cy]); x.fillStyle = '#a49b86'; x.fill();
    poly(x, [cx + w * 0.15, cy, cx, cy - h, cx + w, cy]); x.fillStyle = '#6f6757'; x.fill();
    if (snow) {
      var sh = h * 0.34;
      poly(x, [cx, cy - h, cx - w * sh / h, cy - h + sh, cx - w * 0.12, cy - h + sh * 0.75, cx + w * 0.03, cy - h + sh * 1.05, cx + w * sh / h * 0.95, cy - h + sh * 0.9]);
      x.fillStyle = '#f4f1ea'; x.fill();
    }
    x.strokeStyle = 'rgba(40,35,28,.35)'; x.lineWidth = 0.7; line(x, cx, cy - h, cx + w * 0.15, cy);
  }
  function mound(x, cx, cy, w, h) {
    var g = x.createLinearGradient(cx - w, 0, cx + w, 0); g.addColorStop(0, '#b4bf74'); g.addColorStop(0.55, '#8b9a52'); g.addColorStop(1, '#5f6e38');
    x.beginPath(); x.ellipse(cx, cy, w, h, 0, Math.PI, 0); x.closePath(); x.fillStyle = g; x.fill();
    x.strokeStyle = 'rgba(50,60,30,.35)'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(cx, cy, w, h, 0, Math.PI * 1.05, Math.PI * 1.6); x.stroke();
  }
  function decorSprite(t, v) {
    var key = 'd' + t + v; if (cache[key] !== undefined) return cache[key];
    var o = mk(64, 96), c = o[0], x = o[1], r = prng(hash(key) + 7), any = true;
    if (t === 'forest') {
      var pts = [];
      for (var i = 0; i < 7; i++) {
        var a = (r() - 0.5) * 1.5, b = (r() - 0.5) * 1.5;   // inside diamond
        if (Math.abs(a) + Math.abs(b) > 0.85) { i--; continue; }
        pts.push([32 + a * 32 * 0.85, 64 + b * 16 * 0.85 + 4]);
      }
      pts.sort(function (p, q) { return p[1] - q[1]; });
      pts.forEach(function (p) { var s = 0.8 + r() * 0.35; if (v % 2) conifer(x, p[0], p[1], s, r); else if (r() < 0.75) broadleaf(x, p[0], p[1], s); else conifer(x, p[0], p[1], s, r); });
    } else if (t === 'hills') {
      mound(x, 22 + r() * 4, 62, 14, 10 + r() * 3);
      mound(x, 40 + r() * 4, 70, 15, 9 + r() * 3);
      if (v > 1) mound(x, 30, 76, 9, 5);
    } else if (t === 'mountains') {
      peak(x, 20 + r() * 4, 64, 13, 22 + r() * 6, r() < 0.7);
      peak(x, 36 + r() * 4, 72, 17, 30 + r() * 8, true);
      if (v === 3) peak(x, 50, 74, 9, 15, false);
    } else if (t === 'jungle') {
      var jp = [];
      for (var j = 0; j < 8; j++) { var ja = (r() - 0.5) * 1.5, jb = (r() - 0.5) * 1.5; if (Math.abs(ja) + Math.abs(jb) > 0.85) { j--; continue; } jp.push([32 + ja * 27, 68 + jb * 13]); }
      jp.sort(function (p, q) { return p[1] - q[1]; });
      jp.forEach(function (p) { if (r() < 0.45) palm(x, p[0], p[1], 0.8 + r() * 0.3); else { broadleaf(x, p[0], p[1], 0.75 + r() * 0.25); x.fillStyle = 'rgba(30,90,30,.35)'; x.beginPath(); x.arc(p[0], p[1] - 9, 5, 0, 7); x.fill(); } });
    } else if (t === 'swamp') {
      if (v > 0) { x.strokeStyle = '#47613a'; x.lineWidth = 1.1; for (var sj = 0; sj < 6; sj++) { var sx = 20 + sj * 4 + r() * 3, sy = 70 + r() * 4; line(x, sx, sy, sx - 1 + r() * 2, sy - 7 - r() * 4); } x.fillStyle = '#6b4a2c'; x.fillRect(29, 60, 1.6, 5); x.fillRect(35, 62, 1.6, 4); }
      if (v === 3) broadleaf(x, 42, 72, 0.7);
    } else if (t === 'glacier') {
      if (v % 2) { x.fillStyle = '#f7fbfc'; poly(x, [22, 72, 28, 60, 36, 58, 42, 72]); x.fill(); x.fillStyle = '#bcd3de'; poly(x, [36, 58, 42, 72, 34, 72]); x.fill(); }
      else { x.fillStyle = '#eef5f8'; poly(x, [30, 74, 34, 66, 40, 68, 44, 76]); x.fill(); x.fillStyle = '#b5ccd8'; poly(x, [40, 68, 44, 76, 39, 76]); x.fill(); }
    } else if (t === 'plains' && v === 2) { broadleaf(x, 38, 66, 0.9); }
    else if (t === 'grass' && v === 3) {
      x.fillStyle = '#4f8030'; x.beginPath(); x.ellipse(26, 66, 4.5, 3, 0, 0, 7); x.fill();
      ['#e7d36a', '#f1f0e6', '#d88a9a'].forEach(function (col, k) { x.fillStyle = col; circ(x, 36 + k * 5, 62 + (k % 2) * 4, 0.9); x.fill(); });
    } else if (t === 'tundra' && v > 1) {
      x.fillStyle = '#8a8c84'; x.beginPath(); x.ellipse(28, 66, 4, 2.6, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#b2b4ab'; x.beginPath(); x.ellipse(27, 65.6, 2.4, 1.6, 0, Math.PI, 0); x.fill();
      if (v === 3) conifer(x, 40, 70, 0.7, r);
    } else if (t === 'desert' && v === 3) {
      x.fillStyle = '#9b8a5e'; x.beginPath(); x.ellipse(36, 66, 4, 2.5, 0, Math.PI, 0); x.fill();
    } else any = false;
    cache[key] = any ? c : null; return cache[key];
  }

  function palm(x, px, py, s) {
    x.strokeStyle = '#6d4f2c'; x.lineWidth = 1.6 * s; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px - 2 * s, py - 8 * s, px + 1 * s, py - 15 * s); x.stroke();
    x.strokeStyle = '#2f7a2a'; x.lineWidth = 1.8 * s;
    [[-7, 3], [7, 4], [-5, -2], [5, -2], [0, -4]].forEach(function (d) { x.beginPath(); x.moveTo(px + s, py - 15 * s); x.quadraticCurveTo(px + s + d[0] * s * 0.5, py - 18 * s, px + s + d[0] * s, py - 15 * s + d[1] * s); x.stroke(); });
  }
  /* ---------- leader portraits: stylised busts in period dress (no likenesses) ---------- */
  var DRESS = {
    Romans: ['laurel', '#f1ede4', '#8b2a22'], Egyptians: ['nemes', '#f2e6c2', '#c79a2a', 1], Chinese: ['mianguan', '#202020', '#b8862a'], Persians: ['tiara', '#8a63c4', '#d9b24a'],
    Malians: ['turbancrown', '#f3f0e6', '#d9a72a'], English: ['crown', '#2a2440', '#e2c045', 1], Japanese: ['eboshi', '#1b1b1b', '#5a6f8f'], Aztecs: ['feathers', '#1b8f7a', '#d9b24a'],
    Greeks: ['helmet', '#b88b3a', '#9a2b22'], Mongols: ['furhat', '#6d4a2a', '#2f5f8a'], Vikings: ['vhelm', '#8a8f96', '#6b3a22'], Zulus: ['headband', '#2b2b2b', '#c9a040'],
    Ottomans: ['turban', '#f5f2ea', '#2a6a3a'], Russians: ['crown', '#30264a', '#e2c045', 1], Incas: ['llautu', '#b8352b', '#e2b440'], Arabs: ['keffiyeh', '#f3f0e6', '#2f6a4a'],
    French: ['bicorne', '#1d1d24', '#2b3f8f'], Germans: ['pickelhaube', '#2b2b2b', '#5a5f66'], Spanish: ['crown', '#3a1f24', '#e2c045', 1], Indians: ['turban', '#e0a33a', '#7a2a5a'],
    Koreans: ['gat', '#111111', '#3a7a9a'], Babylonians: ['tiara', '#3a5ea0', '#d9b24a'], Americans: ['tophat', '#151515', '#2a2a2a'], Ethiopians: ['crown', '#5a3a22', '#e2c045'],
    Dutch: ['crown', '#e8781e', '#2a2a2a'], Portuguese: ['crown', '#2a5a3a', '#e2c045'], Polish: ['furhat', '#b82a3a', '#e2c045'], Byzantines: ['crown', '#5a2a7a', '#e2c045', 1],
    Khmer: ['tiara', '#c8963a', '#e2c045'], Celts: ['headband', '#2f6a44', '#c9a040', 1],
    Maya: ['feathers', '#e8c040', '#2a7a6a', 1], Carthaginians: ['tiara', '#d9b24a', '#5a1f5f', 1], Vietnamese: ['headband', '#e8c040', '#c8302a', 1], Polynesians: ['feathers', '#e8d8a0', '#c0582a'],
    Swahili: ['turban', '#c9a040', '#f0ece0'], Hungarians: ['crown', '#d9b24a', '#3a5a20'], Swedes: ['crown', '#e8c840', '#1a3a7a', 1], Mapuche: ['headband', '#d8d8d8', '#3a4a8a'],
    Hittites: ['helmet', '#c9a040', '#8a3a10'], Venetians: ['turbancrown', '#e8d8a0', '#b01838'], Kush: ['crown', '#c9a040', '#e0c088', 1], Brazilians: ['tophat', '#1a1a1a', '#1a3a2a']
  };
  var LEADER_SKIN = { Maya: '#a8714a', Polynesians: '#a8714a', Swahili: '#6e4a2e', Kush: '#5a3a24', Vietnamese: '#e0b896', Mapuche: '#a8714a', Carthaginians: '#c09068', Egyptians: '#b07a4f', Malians: '#6b4428', Zulus: '#5a3a24', Ethiopians: '#6e4a2e', Aztecs: '#a8714a', Incas: '#a8714a', Indians: '#a06e48', Arabs: '#b8875c', Persians: '#c09068', Babylonians: '#b8875c', Ottomans: '#c79a72', Khmer: '#a8714a', Byzantines: '#d0a07a' };
  var HATS = ['laurel', 'crown', 'tiara', 'turban', 'turbancrown', 'helmet', 'vhelm', 'furhat', 'feathers', 'headband', 'nemes', 'mianguan', 'eboshi', 'gat', 'keffiyeh', 'llautu', 'bicorne', 'tophat', 'pickelhaube'];
  /* a nation of your own: how its leader looks, and the style of its cities */
  /* alternative leaders change a nation's portrait for one game; leaderLooks puts every nation back first */
  var DRESS0 = null, SKIN0 = null;
  function leaderLooks(list) {
    if (!DRESS0) { DRESS0 = JSON.parse(JSON.stringify(DRESS)); SKIN0 = JSON.parse(JSON.stringify(LEADER_SKIN)); }
    for (var k in DRESS0) DRESS[k] = DRESS0[k].slice();
    (list || []).forEach(function (q) { if (q.look) DRESS[q.name] = q.look.slice(); });
    for (var c in cache) if (c.indexOf('pt') === 0) delete cache[c];
  }
  function addLook(name, look, style) {
    look = look || {};
    DRESS[name] = [HATS.indexOf(look.hat) >= 0 ? look.hat : 'crown', look.trim || '#c9a040', look.robe || '#444444', look.female ? 1 : 0];     // [headwear, its colour, robe, long hair]
    if (look.skin) LEADER_SKIN[name] = look.skin; else delete LEADER_SKIN[name];
    if (style) CULTURE[name] = style;
    for (var k in cache) if (k.indexOf('pt' + name) === 0) delete cache[k];
  }
  function skinOf(civName) { return LEADER_SKIN[civName] || '#e0b896'; }
  /* mood: 'happy' | 'neutral' | 'angry' | 'sad' changes the brows and mouth */
  function portrait(civName, color, size, mood, age) {
    if (age == null) age = window.Engine && Engine.S && Engine.leaderAgeByName ? Engine.leaderAgeByName(civName) : 0;
    var key = 'pt' + civName + color + size + (mood || '') + 'a' + age; if (cache[key]) return cache[key];
    var o = mk(size, size), c = o[0], x = o[1], k = size / 96, d = DRESS[civName] || ['crown', '#444', '#c9a040'];
    x.scale(k, k);
    var g = x.createRadialGradient(48, 40, 8, 48, 48, 70); g.addColorStop(0, shade(color, 0.25)); g.addColorStop(1, shade(color, -0.35));
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    var skin = skinOf(civName);
    var female = d[3];
    // shoulders and robe
    x.fillStyle = d[2]; x.beginPath(); x.moveTo(8, 96); x.quadraticCurveTo(14, 66, 48, 62); x.quadraticCurveTo(82, 66, 88, 96); x.fill();
    x.fillStyle = shade(d[2], -0.25); x.beginPath(); x.moveTo(40, 64); x.lineTo(48, 82); x.lineTo(56, 64); x.fill();
    if (female) { x.fillStyle = '#f4efe4'; x.beginPath(); x.ellipse(48, 63, 17, 5, 0, 0, 7); x.fill(); }
    // neck and head
    x.fillStyle = shade(skin, -0.12); x.fillRect(42, 50, 12, 14);
    x.fillStyle = skin; x.beginPath(); x.ellipse(48, 40, 14, 17, 0, 0, 7); x.fill();
    if (female) { x.fillStyle = '#5a3a22'; x.beginPath(); x.ellipse(48, 34, 16, 14, 0, Math.PI, 0); x.fill(); x.fillRect(32, 32, 5, 18); x.fillRect(59, 32, 5, 18); }
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.ellipse(42.5, 40, 1.8, 1.3, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(53.5, 40, 1.8, 1.3, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(80,40,30,.6)'; x.lineWidth = 1.2;
    if (mood === 'happy') { x.beginPath(); x.moveTo(44, 49); x.quadraticCurveTo(48, 53, 52, 49); x.stroke(); }
    else if (mood === 'angry' || mood === 'sad') { x.beginPath(); x.moveTo(44.5, 51.5); x.quadraticCurveTo(48, 48.5, 51.5, 51.5); x.stroke(); }
    else line(x, 45, 50, 51, 50);
    x.strokeStyle = 'rgba(40,24,16,.75)'; x.lineWidth = 1.5;
    if (mood === 'angry') { line(x, 39.5, 35.5, 45, 37.5); line(x, 56.5, 35.5, 51, 37.5); }
    else if (mood === 'sad') { line(x, 40, 37, 45, 35.5); line(x, 56, 37, 51, 35.5); }
    else if (mood === 'happy') { x.beginPath(); x.arc(42.5, 37.5, 3, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); x.beginPath(); x.arc(53.5, 37.5, 3, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); }
    else { line(x, 40, 36.5, 45, 36.5); line(x, 51, 36.5, 56, 36.5); }
    if (!female && /Persians|Babylonians|Vikings|Ottomans|Americans|Mongols|Ethiopians|Arabs|Greeks/.test(civName)) { x.fillStyle = civName === 'Vikings' ? '#b5652a' : '#2b2018'; x.beginPath(); x.moveTo(35, 44); x.quadraticCurveTo(48, 70, 61, 44); x.quadraticCurveTo(48, 52, 35, 44); x.fill(); }
    // the years of the reign: lines on the face, then grey at the temples and in the beard, then white
    if (age > 0) {
      x.strokeStyle = 'rgba(70,35,25,' + (0.18 + age * 0.1) + ')'; x.lineWidth = 0.8;
      line(x, 37.5, 41.5, 39.5, 43); line(x, 58.5, 41.5, 56.5, 43);                 // crow's feet
      if (age >= 2) { line(x, 42, 31, 54, 31); line(x, 44, 33.2, 52, 33.2); line(x, 43.5, 45.5, 42, 49); line(x, 52.5, 45.5, 54, 49); }
      if (age >= 2) {
        var grey = age >= 3 ? 'rgba(240,240,236,.95)' : 'rgba(196,196,192,.9)';
        x.fillStyle = grey; x.beginPath(); x.ellipse(34.6, 39, 2.8, 8, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(61.4, 39, 2.8, 8, 0, 0, 7); x.fill();
        if (!female && /Persians|Babylonians|Vikings|Ottomans|Americans|Mongols|Ethiopians|Arabs|Greeks/.test(civName)) {
          x.globalAlpha = age >= 3 ? 0.85 : 0.55; x.fillStyle = '#dcdcd8';
          x.beginPath(); x.moveTo(36, 45); x.quadraticCurveTo(48, 69, 60, 45); x.quadraticCurveTo(48, 56, 36, 45); x.fill(); x.globalAlpha = 1;
        }
        if (female) { x.strokeStyle = grey; x.lineWidth = 1.6; line(x, 34, 33, 34, 48); line(x, 62, 33, 62, 48); line(x, 41, 22, 46, 21); }
      }
      if (age >= 3) { x.fillStyle = 'rgba(255,250,240,.08)'; x.beginPath(); x.ellipse(48, 40, 14, 17, 0, 0, 7); x.fill(); }
    }
    // headgear
    var h = d[0], a = d[1], b = d[2];
    x.fillStyle = a;
    if (h === 'laurel') { x.strokeStyle = '#4f8a3a'; x.lineWidth = 3; x.beginPath(); x.arc(48, 34, 14, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); x.fillStyle = '#6b4a2a'; x.beginPath(); x.ellipse(48, 28, 13, 6, 0, Math.PI, 0); x.fill(); }
    else if (h === 'nemes') { x.beginPath(); x.moveTo(30, 58); x.lineTo(33, 26); x.quadraticCurveTo(48, 14, 63, 26); x.lineTo(66, 58); x.lineTo(58, 44); x.lineTo(38, 44); x.fill(); x.strokeStyle = b; x.lineWidth = 2; for (var i = 0; i < 4; i++) line(x, 33 + i * 0.6, 30 + i * 7, 38, 30 + i * 7); for (i = 0; i < 4; i++) line(x, 63 - i * 0.6, 30 + i * 7, 58, 30 + i * 7); x.fillStyle = b; x.fillRect(46, 20, 4, 8); }
    else if (h === 'mianguan') { x.fillRect(32, 18, 32, 5); x.fillRect(40, 22, 16, 9); x.fillStyle = b; for (i = 0; i < 7; i++) { x.fillRect(33 + i * 5, 23, 1, 9); circ(x, 33.5 + i * 5, 32, 1.3); x.fill(); } }
    else if (h === 'tiara') { x.beginPath(); x.moveTo(35, 30); x.lineTo(37, 6); x.lineTo(59, 6); x.lineTo(61, 30); x.fill(); x.fillStyle = b; for (i = 0; i < 4; i++) x.fillRect(37, 10 + i * 5, 22, 1.5); }
    else if (h === 'crown' || h === 'turbancrown') {
      if (h === 'turbancrown') { x.beginPath(); x.ellipse(48, 28, 17, 10, 0, Math.PI, 0); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.moveTo(35, 27); x.lineTo(35, 15); x.lineTo(40, 21); x.lineTo(44, 12); x.lineTo(48, 20); x.lineTo(52, 12); x.lineTo(56, 21); x.lineTo(61, 15); x.lineTo(61, 27); x.fill();
      x.fillStyle = '#b8352b'; circ(x, 48, 23, 2); x.fill(); x.fillStyle = '#2f6aa8'; circ(x, 40, 24, 1.5); x.fill(); circ(x, 56, 24, 1.5); x.fill();
    }
    else if (h === 'eboshi') { x.beginPath(); x.moveTo(36, 30); x.quadraticCurveTo(40, 6, 56, 10); x.lineTo(60, 30); x.fill(); }
    else if (h === 'feathers') { var cols = ['#1b8f7a', '#2fb89a', '#d9b24a', '#1b8f7a', '#b8352b', '#1b8f7a', '#2fb89a']; for (i = 0; i < 7; i++) { var an = Math.PI * (1.15 + i * 0.117); x.fillStyle = cols[i]; x.save(); x.translate(48 + Math.cos(an) * 12, 30 + Math.sin(an) * 12); x.rotate(an + Math.PI / 2); x.beginPath(); x.ellipse(0, -10, 4, 13, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = b; x.fillRect(34, 26, 28, 5); }
    else if (h === 'helmet') { x.beginPath(); x.ellipse(48, 32, 16, 15, 0, Math.PI, 0); x.fill(); x.fillRect(32, 32, 6, 16); x.fillRect(58, 32, 6, 16); x.fillStyle = b; x.beginPath(); x.ellipse(48, 13, 4, 12, 0, 0, 7); x.fill(); x.fillRect(30, 10, 36, 5); }
    else if (h === 'furhat') { x.beginPath(); x.ellipse(48, 26, 19, 10, 0, 0, 7); x.fill(); x.fillStyle = b; x.beginPath(); x.ellipse(48, 18, 11, 9, 0, Math.PI, 0); x.fill(); }
    else if (h === 'vhelm') { x.beginPath(); x.ellipse(48, 31, 15, 14, 0, Math.PI, 0); x.fill(); x.fillRect(46.5, 30, 3, 14); x.fillStyle = shade(a, -0.3); x.fillRect(33, 29, 30, 3); }
    else if (h === 'headband') { x.fillRect(34, 26, 28, 5); x.fillStyle = b; x.beginPath(); x.ellipse(40, 16, 2.5, 9, -0.3, 0, 7); x.fill(); x.beginPath(); x.ellipse(56, 16, 2.5, 9, 0.3, 0, 7); x.fill(); x.fillStyle = '#d8c7a0'; x.beginPath(); x.ellipse(48, 82, 20, 6, 0, 0, 7); x.fill(); }
    else if (h === 'turban') { x.beginPath(); x.ellipse(48, 25, 18, 12, 0, Math.PI * 0.95, Math.PI * 2.05); x.fill(); x.strokeStyle = shade(a, -0.15); x.lineWidth = 1.2; for (i = 0; i < 3; i++) { x.beginPath(); x.ellipse(48, 25 + i * 2, 16, 7, -0.25, Math.PI, 0); x.stroke(); } x.fillStyle = b; circ(x, 48, 24, 2.6); x.fill(); }
    else if (h === 'llautu') { x.fillRect(34, 26, 28, 4); x.fillStyle = b; for (i = 0; i < 7; i++) x.fillRect(38 + i * 3, 30, 2, 7); x.fillStyle = '#222'; x.beginPath(); x.ellipse(48, 14, 3, 9, 0, 0, 7); x.fill(); }
    else if (h === 'keffiyeh') { x.beginPath(); x.moveTo(30, 60); x.lineTo(32, 28); x.quadraticCurveTo(48, 14, 64, 28); x.lineTo(66, 60); x.lineTo(58, 46); x.lineTo(60, 30); x.lineTo(36, 30); x.lineTo(38, 46); x.fill(); x.fillStyle = '#222'; x.fillRect(33, 27, 30, 3.5); }
    else if (h === 'bicorne') { x.beginPath(); x.moveTo(24, 30); x.quadraticCurveTo(48, 6, 72, 30); x.quadraticCurveTo(48, 22, 24, 30); x.fill(); x.fillStyle = '#d84a3a'; circ(x, 56, 21, 2.6); x.fill(); }
    else if (h === 'pickelhaube') { x.beginPath(); x.ellipse(48, 30, 15, 12, 0, Math.PI, 0); x.fill(); x.fillStyle = '#c9a040'; poly(x, [46, 18, 48, 6, 50, 18]); x.fill(); x.fillRect(33, 29, 30, 2); }
    else if (h === 'gat') { x.globalAlpha = 0.85; x.beginPath(); x.ellipse(48, 27, 24, 5, 0, 0, 7); x.fill(); x.fillRect(40, 14, 16, 13); x.globalAlpha = 1; }
    else if (h === 'tophat') { x.fillRect(36, 6, 24, 20); x.beginPath(); x.ellipse(48, 26, 18, 3.5, 0, 0, 7); x.fill(); x.fillStyle = '#444'; x.fillRect(36, 21, 24, 3); }
    // frame
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 93, 93);
    cache[key] = c; return c;
  }

  /* drawn art for resources with no Freeciv sprite: each draws on a 24x24 canvas, standing on (12, 19) */
  function ln(x, c, w, pts) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.stroke(); }
  function blob(x, c, cx, cy, rx, ry, rot) { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, 7); x.fill(); }
  var RES_ART = {
    rice: function (x) { [[-4, 0], [-1, -2], [2, -1], [5, 0]].forEach(function (d) { ln(x, '#6f9a3a', 1, [12 + d[0], 19, 12 + d[0] + 1.5, 9 + d[1]]); x.save(); x.translate(12 + d[0] + 1.5, 9 + d[1]); x.rotate(0.5); blob(x, '#e9dfb0', 1.6, 2.5, 1.2, 2.6); x.restore(); }); blob(x, 'rgba(90,160,200,.55)', 12, 19, 8, 1.6); },
    maize: function (x) { ln(x, '#5d8a2a', 1.2, [12, 20, 12, 6]); blob(x, '#f0c63a', 12, 11, 2.4, 4.8); x.fillStyle = '#c99a1e'; for (var i = 0; i < 4; i++) x.fillRect(10.4, 8 + i * 2, 3.2, 0.6); ln(x, '#6fa83a', 1.3, [12, 16, 7, 12]); ln(x, '#6fa83a', 1.3, [12, 14, 17, 10]); },
    cattle: function (x) { blob(x, '#f2ede4', 12, 13, 6.5, 3.6); blob(x, '#3a2a20', 10, 12, 2, 1.6); blob(x, '#3a2a20', 14.5, 14, 1.6, 1.2); ['8', '15.5'].forEach(function (lx) { ln(x, '#e6ded0', 1.6, [+lx, 15.5, +lx, 19]); }); blob(x, '#f2ede4', 19, 11, 2.6, 2.2); ln(x, '#d8c9a6', 0.9, [18, 9, 17, 7]); ln(x, '#d8c9a6', 0.9, [20, 9, 21, 7]); blob(x, '#d89a8a', 20.6, 12.3, 1, 0.8); },
    sheep: function (x) { [[9, 12], [12, 11], [15, 12], [10.5, 14.5], [13.5, 14.5]].forEach(function (p) { blob(x, '#f4f1ea', p[0], p[1], 3, 2.6); }); blob(x, '#3d342c', 18.5, 12, 1.8, 1.5); ln(x, '#3d342c', 1.2, [10, 16, 10, 19]); ln(x, '#3d342c', 1.2, [14.5, 16, 14.5, 19]); },
    deer: function (x) { blob(x, '#b07a45', 11, 13, 5.2, 2.6); ln(x, '#b07a45', 1.2, [8, 15, 7.5, 19]); ln(x, '#b07a45', 1.2, [14, 15, 14.5, 19]); ln(x, '#b07a45', 1.6, [15.5, 12, 17.5, 8]); blob(x, '#b07a45', 18.3, 7.6, 1.6, 1.2); ln(x, '#6b4a2a', 0.8, [17.8, 6.5, 16, 2.5]); ln(x, '#6b4a2a', 0.8, [16.8, 4.4, 14.8, 3.6]); ln(x, '#6b4a2a', 0.8, [18.8, 6.5, 20.8, 2.5]); ln(x, '#6b4a2a', 0.8, [19.8, 4.4, 21.8, 3.8]); x.fillStyle = '#f4ead8'; circ(x, 10, 12.2, 0.5); x.fill(); circ(x, 12, 12.6, 0.5); x.fill(); },
    stone: function (x) { [[7, 17, 5, 4], [14, 17, 6, 5], [11, 12, 5, 4]].forEach(function (b, i) { x.fillStyle = ['#a8a39a', '#bdb8ae', '#cfcac0'][i]; x.fillRect(b[0] - b[2] / 2, b[1] - b[3], b[2], b[3]); x.strokeStyle = 'rgba(60,55,50,.6)'; x.lineWidth = 0.6; x.strokeRect(b[0] - b[2] / 2, b[1] - b[3], b[2], b[3]); }); },
    copper: function (x) { [[8, 16, 3.6], [14, 15.5, 3.2], [11, 11.5, 2.8]].forEach(function (n) { poly(x, [n[0] - n[2], n[1] + 1, n[0] - n[2] * 0.4, n[1] - n[2] * 0.8, n[0] + n[2] * 0.7, n[1] - n[2] * 0.6, n[0] + n[2], n[1] + 1.2]); x.fillStyle = '#c8733a'; x.fill(); x.fillStyle = '#5fb09a'; circ(x, n[0] + n[2] * 0.3, n[1] - n[2] * 0.2, 0.9); x.fill(); }); },
    bananas: function (x) { ln(x, '#6b4a2a', 1.2, [12, 6, 12, 9]); [-4, -1.5, 1, 3.5].forEach(function (d) { x.strokeStyle = '#f2d23a'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(12, 9); x.quadraticCurveTo(12 + d * 1.6, 12, 12 + d * 1.2, 18); x.stroke(); }); },
    rubber: function (x) { ln(x, '#7a5a3a', 2, [12, 20, 12, 7]); blob(x, '#2f7a3a', 12, 6, 6, 3.4); ln(x, '#e8e4d8', 1, [12, 13, 15.5, 14]); x.fillStyle = '#7a5a3a'; x.fillRect(14.6, 14, 3, 4); x.fillStyle = '#f2efe6'; x.fillRect(15.1, 15.6, 2, 2); },
    ivory: function (x) { [[-1, 0], [1, 1]].forEach(function (d) { x.strokeStyle = '#f3ead2'; x.lineWidth = 2.4 - d[1] * 0.4; x.beginPath(); x.moveTo(6 + d[0] * 2, 18 - d[1]); x.quadraticCurveTo(10, 7, 19 + d[0], 7 + d[1] * 2); x.stroke(); }); },
    incense: function (x) { x.fillStyle = '#9a6a3a'; x.beginPath(); x.moveTo(7, 15); x.lineTo(17, 15); x.lineTo(15, 19); x.lineTo(9, 19); x.fill(); x.fillStyle = '#c99a5a'; x.fillRect(7, 14, 10, 1.4); x.strokeStyle = 'rgba(230,230,240,.85)'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(12, 13); x.bezierCurveTo(9, 10, 15, 8, 12, 5); x.bezierCurveTo(10, 3, 13, 2, 13, 1); x.stroke(); },
    dyes: function (x) { [['#c4283a', 7], ['#2a4fb8', 12], ['#e0b020', 17]].forEach(function (d) { x.fillStyle = '#7a5a3a'; x.fillRect(d[1] - 2.6, 13, 5.2, 6); blob(x, d[0], d[1], 13, 2.6, 1); }); },
    cotton: function (x) { ln(x, '#6b8a3a', 1, [12, 20, 12, 10]); ln(x, '#6b8a3a', 1, [12, 15, 8, 11]); ln(x, '#6b8a3a', 1, [12, 14, 16, 10]); [[12, 9], [8, 10.5], [16, 9.5]].forEach(function (p) { blob(x, '#fbfaf6', p[0], p[1], 2.6, 2.3); blob(x, '#e6e2d6', p[0] + 0.8, p[1] + 1, 1.2, 0.9); }); },
    tea: function (x) { [[8, 13, -0.6], [12, 9, 0], [16, 13, 0.6], [12, 15, 0]].forEach(function (l) { x.save(); x.translate(l[0], l[1]); x.rotate(l[2]); blob(x, '#3f8f3a', 0, 0, 2.2, 4); ln(x, '#2a6a2a', 0.6, [0, -3.4, 0, 3.4]); x.restore(); }); },
    coffee: function (x) { [[9, 12], [14, 11], [11.5, 16]].forEach(function (p) { blob(x, '#5a3320', p[0], p[1], 3, 3.8, 0.4); ln(x, '#2a160c', 0.8, [p[0] - 1, p[1] - 3, p[0] + 1, p[1] + 3]); }); },
    sugar: function (x) { [8, 12, 16].forEach(function (cx, i) { x.fillStyle = '#8fb84a'; x.fillRect(cx - 1, 6 + i, 2, 13 - i); x.fillStyle = '#5f8a2a'; for (var k = 0; k < 3; k++) x.fillRect(cx - 1, 9 + i + k * 3.5, 2, 0.7); ln(x, '#6fa83a', 1, [cx, 6 + i, cx + 3, 3 + i]); }); },
    cocoa: function (x) { blob(x, '#a35a26', 12, 13, 4.2, 6.5, 0.2); x.strokeStyle = '#6a3410'; x.lineWidth = 0.7; for (var i = -2; i <= 2; i++) { x.beginPath(); x.ellipse(12 + i * 1.3, 13, 0.4, 5.8, 0.2, 0, 7); x.stroke(); } ln(x, '#4a3a20', 1.1, [12, 6.5, 13, 4]); },
    marble: function (x) { x.fillStyle = '#f2efe8'; x.fillRect(6, 9, 12, 10); x.fillStyle = '#ffffff'; x.fillRect(6, 9, 12, 2); x.strokeStyle = '#9aa0aa'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(7, 12); x.quadraticCurveTo(11, 15, 9, 18); x.moveTo(13, 10); x.quadraticCurveTo(17, 13, 15, 18); x.stroke(); x.strokeStyle = 'rgba(60,60,70,.5)'; x.strokeRect(6, 9, 12, 10); },
    silver: function (x) { [[7, 17], [12, 17], [9.5, 13.5], [14.5, 13.5]].forEach(function (p) { poly(x, [p[0] - 2.5, p[1], p[0] + 2.5, p[1], p[0] + 2, p[1] - 3, p[0] - 2, p[1] - 3]); x.fillStyle = '#c9ced6'; x.fill(); x.fillStyle = '#f4f7fb'; x.fillRect(p[0] - 1.6, p[1] - 3, 3.2, 0.8); }); },
    jade: function (x) { poly(x, [12, 5, 18, 11, 15, 19, 9, 19, 6, 11]); x.fillStyle = '#2f9a6a'; x.fill(); poly(x, [12, 5, 15, 11, 12, 19, 9, 11]); x.fillStyle = '#6fd0a0'; x.fill(); x.fillStyle = '#d8ffe8'; circ(x, 10.5, 9, 0.8); x.fill(); },
    tobacco: function (x) { [[9, 12, -0.5], [15, 12, 0.5], [12, 9, 0]].forEach(function (l) { x.save(); x.translate(l[0], l[1]); x.rotate(l[2]); blob(x, '#8a9a3a', 0, 0, 2.8, 5.5); ln(x, '#5a6a20', 0.6, [0, -5, 0, 5]); x.restore(); }); blob(x, '#a7783a', 12, 16, 3, 2.6); },
    turtles: function (x) { blob(x, '#8a6a3a', 7, 13, 1.6, 1.2); blob(x, '#8a6a3a', 17, 13, 1.6, 1.2); blob(x, '#8a6a3a', 12, 7.6, 1.6, 1.4); blob(x, '#3f7a4a', 12, 13, 5.4, 4.2); x.strokeStyle = '#a7c86a'; x.lineWidth = 0.7; x.beginPath(); x.ellipse(12, 13, 2.4, 1.9, 0, 0, 7); x.moveTo(12, 9); x.lineTo(12, 11); x.moveTo(12, 15); x.lineTo(12, 17); x.stroke(); },
    kelp: function (x) { [[8, '#3f6a2a'], [12, '#5a8a2a'], [16, '#3f6a2a']].forEach(function (k, i) { x.strokeStyle = k[1]; x.lineWidth = 1.8; x.beginPath(); x.moveTo(k[0], 20); x.bezierCurveTo(k[0] - 3, 15, k[0] + 3, 10, k[0] - 1, 4 + i); x.stroke(); }); },
    salmon: function (x) { x.save(); x.translate(12, 12); x.rotate(-0.45); blob(x, '#e0806a', 0, 0, 6.5, 2.8); blob(x, '#c9d4dc', 0, 1.2, 5.5, 1.3); poly(x, [5.5, 0, 9.5, -3, 9.5, 3]); x.fillStyle = '#e0806a'; x.fill(); x.fillStyle = '#222'; circ(x, -4, -0.6, 0.6); x.fill(); x.restore(); blob(x, 'rgba(120,180,220,.6)', 12, 19, 7, 1.4); },
    crabs: function (x) { blob(x, '#d0502a', 12, 14, 5, 3.4); ln(x, '#d0502a', 1, [8, 15, 5, 18]); ln(x, '#d0502a', 1, [16, 15, 19, 18]); ln(x, '#d0502a', 1, [8.5, 16, 7, 19]); ln(x, '#d0502a', 1, [15.5, 16, 17, 19]); ln(x, '#d0502a', 1.2, [9, 12, 6, 8]); ln(x, '#d0502a', 1.2, [15, 12, 18, 8]); blob(x, '#e0683a', 5.6, 7, 1.8, 1.4, -0.6); blob(x, '#e0683a', 18.4, 7, 1.8, 1.4, 0.6); x.fillStyle = '#222'; circ(x, 10.5, 11.2, 0.6); x.fill(); circ(x, 13.5, 11.2, 0.6); x.fill(); },
    coral: function (x) { x.strokeStyle = '#ef7a6a'; x.lineCap = 'round'; x.lineWidth = 1.8; [[12, 19, 12, 7], [12, 14, 7, 9], [12, 12, 17, 6], [7, 9, 5.5, 5.5], [17, 6, 19, 3.5], [12, 10, 10, 5]].forEach(function (q) { x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); x.stroke(); }); blob(x, '#ffb0a0', 12, 7, 0.9, 0.9); },
    saltpeter: function (x) { [[8, 17, 3.6], [15, 17, 3], [11.5, 13.5, 3]].forEach(function (n) { blob(x, '#ebe6d6', n[0], n[1], n[2], n[2] * 0.7); blob(x, '#ffffff', n[0] - 1, n[1] - 1, n[2] * 0.4, n[2] * 0.3); }); },
    aluminium: function (x) { [[7, 18], [13, 18], [10, 14]].forEach(function (p) { poly(x, [p[0] - 3, p[1], p[0] + 3, p[1], p[0] + 4, p[1] - 3, p[0] - 2, p[1] - 3]); x.fillStyle = '#b9c3cc'; x.fill(); x.fillStyle = '#e6edf3'; x.fillRect(p[0] - 1.6, p[1] - 3, 4.6, 0.9); }); },
    uranium: function (x) { poly(x, [12, 4, 17, 9, 15.5, 18, 8.5, 18, 7, 9]); x.fillStyle = '#4a8a2a'; x.fill(); x.fillStyle = 'rgba(190,255,120,.85)'; circ(x, 12, 12, 2.2); x.fill(); x.strokeStyle = 'rgba(190,255,120,.35)'; x.lineWidth = 1.2; circ(x, 12, 12, 5.5); x.stroke(); },
    amber: function (x) { [[9, 14, 3.4], [15, 15, 2.8], [12, 10, 2.6]].forEach(function (a) { blob(x, '#d98a1a', a[0], a[1], a[2], a[2] * 0.85, 0.4); blob(x, '#f8c04a', a[0] - a[2] * 0.25, a[1] - a[2] * 0.25, a[2] * 0.45, a[2] * 0.35, 0.4); }); }
  };
  /* a tunnel through a mountain: two stone portals with the road between them (36x20) */
  function tunnelSprite() {
    var key = 'tunnel'; if (cache[key]) return cache[key];
    var o = mk(36, 20), c = o[0], x = o[1];
    [[7, 12], [29, 9]].forEach(function (q) {
      x.fillStyle = '#8f8678'; x.beginPath(); x.moveTo(q[0] - 6, q[1] + 6); x.lineTo(q[0] - 6, q[1] - 1); x.arc(q[0], q[1] - 1, 6, Math.PI, 0); x.lineTo(q[0] + 6, q[1] + 6); x.fill();
      x.fillStyle = '#1c1814'; x.beginPath(); x.moveTo(q[0] - 3.6, q[1] + 6); x.lineTo(q[0] - 3.6, q[1] - 0.5); x.arc(q[0], q[1] - 0.5, 3.6, Math.PI, 0); x.lineTo(q[0] + 3.6, q[1] + 6); x.fill();
      x.strokeStyle = '#b3aa9a'; x.lineWidth = 0.8; x.beginPath(); x.arc(q[0], q[1] - 1, 6, Math.PI, 0); x.stroke();
    });
    x.strokeStyle = 'rgba(150,120,80,.8)'; x.lineWidth = 1.6; x.setLineDash([2, 2]); x.beginPath(); x.moveTo(10, 17); x.quadraticCurveTo(18, 10, 26, 14); x.stroke(); x.setLineDash([]);
    cache[key] = c; return c;
  }
  /* a victory monument: a triumphal arch (before the industrial age) or a victory column (36x40) */
  function monumentSprite(era) {
    var key = 'monu' + (era >= 4 ? 1 : 0); if (cache[key]) return cache[key];
    var o = mk(36, 40), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(18, 35, 13, 3.5, 0, 0, 7); x.fill();
    if (era >= 4) {
      x.fillStyle = '#b9b2a2'; x.fillRect(12, 31, 12, 4);
      var g = x.createLinearGradient(15, 0, 21, 0); g.addColorStop(0, '#ece6d6'); g.addColorStop(1, '#a8a090');
      x.fillStyle = g; x.fillRect(15.5, 8, 5, 23);
      x.fillStyle = '#d9b44a'; x.beginPath(); x.moveTo(18, 1); x.lineTo(21, 7); x.lineTo(15, 7); x.fill(); x.fillRect(14.5, 7, 7, 1.6);
    } else {
      x.fillStyle = '#d8ccae'; x.fillRect(5, 12, 26, 23);
      x.fillStyle = '#b5a888'; x.fillRect(4, 10, 28, 3.4); x.fillRect(5, 32, 26, 3);
      x.fillStyle = '#3a3226'; x.beginPath(); x.moveTo(12, 35); x.lineTo(12, 23); x.arc(18, 23, 6, Math.PI, 0); x.lineTo(24, 35); x.fill();
      x.fillStyle = '#c9a14a'; x.fillRect(9, 6, 18, 4);
    }
    cache[key] = c; return c;
  }
  /* a resort: parasols on the sand, or a chalet and a ski lift on the snow (32x24) */
  function resortSprite(ski) {
    var key = 'resort' + (ski ? 1 : 0); if (cache[key]) return cache[key];
    var o = mk(32, 24), c = o[0], x = o[1];
    if (ski) {
      x.fillStyle = '#7a5a3a'; x.fillRect(6, 13, 10, 7); x.fillStyle = '#c0392b'; x.beginPath(); x.moveTo(4, 14); x.lineTo(11, 8); x.lineTo(18, 14); x.fill();
      x.fillStyle = '#ffe9a8'; x.fillRect(8.5, 15, 2, 2); x.fillRect(12.5, 15, 2, 2);
      x.strokeStyle = '#3a3a3a'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(18, 20); x.lineTo(30, 4); x.stroke();
      [[21, 16], [25, 11], [28, 7]].forEach(function (q) { x.fillStyle = '#d23a2a'; x.fillRect(q[0] - 1, q[1], 2.4, 2.4); });
    } else {
      x.fillStyle = 'rgba(240,220,160,.7)'; x.beginPath(); x.ellipse(16, 18, 13, 4, 0, 0, 7); x.fill();
      [[8, '#e74c3c'], [16, '#f1c40f'], [24, '#2e86c1']].forEach(function (q) {
        x.strokeStyle = '#6a5a4a'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(q[0], 18); x.lineTo(q[0], 9); x.stroke();
        x.fillStyle = q[1]; x.beginPath(); x.moveTo(q[0] - 5, 10); x.quadraticCurveTo(q[0], 4, q[0] + 5, 10); x.fill();
      });
    }
    cache[key] = c; return c;
  }
  /* an open barrow mound with a dark doorway and a sickly glow (32x24) */
  function barrowSprite() {
    var key = 'barrow'; if (cache[key]) return cache[key];
    var o = mk(32, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(120,255,160,.18)'; x.beginPath(); x.ellipse(16, 16, 15, 7, 0, 0, 7); x.fill();
    x.fillStyle = '#5b6a48'; x.beginPath(); x.ellipse(16, 17, 12, 7, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#7c7364'; x.fillRect(12, 10, 2, 8); x.fillRect(18, 10, 2, 8); x.fillRect(11, 9, 10, 2);
    x.fillStyle = '#0d120c'; x.fillRect(14, 11, 4, 7);
    x.fillStyle = 'rgba(150,255,170,.75)'; x.fillRect(15, 13, 0.9, 0.9); x.fillRect(16.6, 13, 0.9, 0.9);
    cache[key] = c; return c;
  }
  /* a smoking caldera (40x24) and a crater (36x20) */
  function calderaSprite() {
    var key = 'caldera'; if (cache[key]) return cache[key];
    var o = mk(40, 24), c = o[0], x = o[1];
    x.fillStyle = '#4a3a30'; x.beginPath(); x.ellipse(20, 15, 17, 7, 0, 0, 7); x.fill();
    x.fillStyle = '#ff6a1e'; x.beginPath(); x.ellipse(20, 15, 8, 3.2, 0, 0, 7); x.fill();
    x.fillStyle = '#ffc04a'; x.beginPath(); x.ellipse(20, 15, 4, 1.4, 0, 0, 7); x.fill();
    [[20, 9, 3, .4], [23, 5, 4, .3], [19, 1, 4.4, .2]].forEach(function (p) { x.fillStyle = 'rgba(110,105,100,' + p[3] + ')'; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); });
    cache[key] = c; return c;
  }
  function craterSprite() {
    var key = 'crater'; if (cache[key]) return cache[key];
    var o = mk(36, 20), c = o[0], x = o[1];
    x.fillStyle = 'rgba(60,45,35,.75)'; x.beginPath(); x.ellipse(18, 11, 15, 6.5, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(200,170,140,.6)'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(18, 11, 15, 6.5, 0, Math.PI, 2 * Math.PI); x.stroke();
    x.fillStyle = 'rgba(30,20,15,.6)'; x.beginPath(); x.ellipse(18, 12, 8, 3.2, 0, 0, 7); x.fill();
    cache[key] = c; return c;
  }
  /* the wreck of a pillaged improvement: scattered beams and smoke (28x24) */
  function ruinSprite() {
    var key = 'ruin'; if (cache[key]) return cache[key];
    var o = mk(28, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(40,30,20,.35)'; x.beginPath(); x.ellipse(14, 19, 11, 3.6, 0, 0, 7); x.fill();
    [[6, 17, 0.5, '#5a3a22'], [15, 18, -0.4, '#6a4528'], [10, 15, 0.1, '#3a2a1c'], [19, 16, 0.9, '#4a3220']].forEach(function (b) { x.save(); x.translate(b[0], b[1]); x.rotate(b[2]); x.fillStyle = b[3]; x.fillRect(-5, -1, 10, 2.2); x.restore(); });
    x.fillStyle = '#d0581e'; x.beginPath(); x.ellipse(13, 15.5, 2, 1.3, 0, 0, 7); x.fill();
    [[13, 11, 3, .45], [15, 7, 4, .32], [12, 3, 4.6, .2]].forEach(function (p) { x.fillStyle = 'rgba(90,90,95,' + p[3] + ')'; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); });
    cache[key] = c; return c;
  }
  /* fishing boats on an improved sea resource (28x20) */
  function boatsSprite() {
    var key = 'boats'; if (cache[key]) return cache[key];
    var o = mk(28, 20), c = o[0], x = o[1];
    [[9, 14, 1], [20, 11, 0.8]].forEach(function (b) {
      var bx = b[0], by = b[1], k = b[2];
      x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(bx, by + 2, 7 * k, 1.6 * k, 0, 0, 7); x.fill();
      x.fillStyle = '#8a5a32'; x.beginPath(); x.moveTo(bx - 7 * k, by - 2 * k); x.lineTo(bx + 7 * k, by - 2 * k); x.lineTo(bx + 5 * k, by + 1.5 * k); x.lineTo(bx - 5 * k, by + 1.5 * k); x.fill();
      x.fillStyle = '#b07a48'; x.fillRect(bx - 7 * k, by - 2.6 * k, 14 * k, 1 * k);
      x.strokeStyle = '#4a3222'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(bx, by - 2 * k); x.lineTo(bx, by - 10 * k); x.stroke();
      x.fillStyle = '#efe6d0'; x.beginPath(); x.moveTo(bx + 0.5, by - 10 * k); x.lineTo(bx + 5.5 * k, by - 3.2 * k); x.lineTo(bx + 0.5, by - 3.2 * k); x.fill();
    });
    x.strokeStyle = 'rgba(230,230,220,.7)'; x.lineWidth = 0.5; x.setLineDash([1, 1]); x.beginPath(); x.moveTo(3, 15); x.quadraticCurveTo(9, 19, 15, 15.5); x.stroke(); x.setLineDash([]);
    cache[key] = c; return c;
  }
  /* ---------- resources (24x24, anchor 12,18) ---------- */
  function specialSprite(sp) {
    var key = 's' + sp; if (cache[key]) return cache[key];
    var o = mk(24, 24), c = o[0], x = o[1];
    x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(12, 19, 7, 2.6, 0, 0, 7); x.fill();
    x.lineCap = 'round';
    var drawnIcon = function (bg, glyph, fg) {
      x.fillStyle = 'rgba(0,0,0,.35)'; circ(x, 12, 12.6, 7.4); x.fill();
      x.fillStyle = bg; circ(x, 12, 12, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; circ(x, 12, 12, 7); x.stroke();
      x.fillStyle = fg || '#fff'; x.font = 'bold 9px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(glyph, 12, 12.5);
    };
    var simple = { whales: ['#2d5d7a', 'Wh'], fruit: ['#d35a2a', 'Fr'], buffalo: ['#7a5232', 'Bu'], peat: ['#4c3b26', 'Pe'], coal: ['#2b2b2b', 'Co'], oil: ['#151515', 'Oil'],
      saltpeter: ['#d9d4c3', 'Sa', '#5a4a2a'], aluminium: ['#9aa7b3', 'Al', '#1c2833'], uranium: ['#3f8f2f', 'U', '#eaffd0'], gems: ['#8a3dbf', 'Ge'], silk: ['#d8a7c4', 'Si', '#4a1f38'],
      spices: ['#b8471f', 'Sp'], wine: ['#6e1f3a', 'Wi'], furs: ['#8e6a43', 'Fu'], crabs: ['#c4502a', 'Cr'], coral: ['#e07a6a', 'Co', '#4a1a14'] };
    if (RES_ART[sp]) RES_ART[sp](x);
    else if (simple[sp]) { drawnIcon(simple[sp][0], simple[sp][1], simple[sp][2]); }
    else if (sp === 'pearls') {
      x.fillStyle = '#7a6a8a'; x.beginPath(); x.ellipse(12, 15, 7.5, 4.5, 0, 0, Math.PI); x.fill();
      x.fillStyle = '#9a8aaa'; x.beginPath(); x.ellipse(12, 11, 7.5, 4.5, 0, Math.PI, 0); x.fill();
      [[9.5, 13.5], [12.5, 13], [15, 14]].forEach(function (p) { x.fillStyle = '#f4f2ee'; circ(x, p[0], p[1], 1.7); x.fill(); x.fillStyle = '#fff'; circ(x, p[0] - 0.5, p[1] - 0.6, 0.5); x.fill(); });
    }
    else if (sp === 'wheat') {
      [[-3, 0], [0, -1], [3, 0]].forEach(function (d) {
        x.strokeStyle = '#a7842f'; x.lineWidth = 0.9; line(x, 12 + d[0], 19, 12 + d[0] * 1.3, 8 + d[1]);
        x.fillStyle = '#e6c04f'; for (var k = 0; k < 4; k++) { x.beginPath(); x.ellipse(12 + d[0] * 1.3, 9 + d[1] + k * 2, 1.4, 1, 0, 0, 7); x.fill(); }
      });
    } else if (sp === 'fish') {
      x.fillStyle = '#dfe9ee'; x.beginPath(); x.ellipse(11, 14, 6, 3, -0.2, 0, 7); x.fill();
      poly(x, [16, 12.5, 20.5, 9.5, 20, 16.5]); x.fill();
      x.fillStyle = '#244'; circ(x, 7.5, 13, 0.8); x.fill();
      x.strokeStyle = '#8fb3c2'; x.lineWidth = 0.6; line(x, 9, 11.8, 9, 16);
    } else if (sp === 'game') {
      x.fillStyle = '#8b5a33'; x.beginPath(); x.ellipse(11, 13, 5.5, 2.8, 0, 0, 7); x.fill();
      x.strokeStyle = '#8b5a33'; x.lineWidth = 1.2; line(x, 8, 15, 7.5, 19); line(x, 14, 15, 14.5, 19); line(x, 15.5, 12, 18, 8);
      x.fillStyle = '#8b5a33'; circ(x, 18.5, 7.5, 1.6); x.fill();
      x.strokeStyle = '#4b3522'; x.lineWidth = 0.7; line(x, 18, 6, 16.5, 2.5); line(x, 17.2, 4.4, 15.4, 4); line(x, 19, 6, 20.5, 2.6);
    } else if (sp === 'oasis') {
      x.fillStyle = '#4fa3c7'; x.beginPath(); x.ellipse(12, 17.5, 7, 2.6, 0, 0, 7); x.fill();
      x.strokeStyle = '#7b5a35'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(10, 17); x.quadraticCurveTo(9, 10, 12, 5); x.stroke();
      x.strokeStyle = '#3f8a3a'; x.lineWidth = 1.4; [[-6, 2], [6, 3], [-4, -1], [5, -1]].forEach(function (d) { x.beginPath(); x.moveTo(12, 5); x.quadraticCurveTo(12 + d[0] / 2, 3, 12 + d[0], 5 + d[1]); x.stroke(); });
    } else if (sp === 'gold') {
      [[8, 16, 4], [14, 15, 3.4], [11, 12, 3]].forEach(function (n) {
        poly(x, [n[0] - n[2], n[1] + 1, n[0] - n[2] * 0.4, n[1] - n[2] * 0.8, n[0] + n[2] * 0.7, n[1] - n[2] * 0.6, n[0] + n[2], n[1] + 1.2]);
        x.fillStyle = '#e8b830'; x.fill(); x.fillStyle = '#fff2a8'; circ(x, n[0] - n[2] * 0.25, n[1] - n[2] * 0.3, 0.8); x.fill();
      });
    } else if (sp === 'iron') {
      [[6, 15], [12, 15], [9, 11.5]].forEach(function (p) {
        poly(x, [p[0], p[1], p[0] + 6, p[1], p[0] + 5, p[1] - 3, p[0] + 1, p[1] - 3]); x.fillStyle = '#7d8590'; x.fill();
        x.fillStyle = '#b8c0c8'; x.fillRect(p[0] + 1.2, p[1] - 3, 3.6, 0.9);
      });
    } else if (sp === 'horses') {
      horse(x, 12, 20, { color: null, coat: '#9a6a3e', scale: 0.8 });
    }
    cache[key] = c; return c;
  }


  /* ---------- a sunken ship ---------- */
  var _wreck = null;
  function wreckSprite() {
    if (_wreck) return _wreck;
    var cv = document.createElement('canvas'); cv.width = 56; cv.height = 52; var x = cv.getContext('2d'); x.scale(2, 2);
    x.fillStyle = 'rgba(20,40,52,.45)'; x.beginPath(); x.ellipse(14, 20, 12, 4, 0, 0, 7); x.fill();
    x.strokeStyle = '#5a4630'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(10, 21); x.lineTo(15, 5); x.stroke();
    x.lineWidth = 1.2; x.beginPath(); x.moveTo(11, 11); x.lineTo(19, 13); x.stroke();
    x.fillStyle = 'rgba(220,210,190,.6)'; x.beginPath(); x.moveTo(15, 6); x.lineTo(20, 11); x.lineTo(14, 10); x.fill();
    x.strokeStyle = 'rgba(230,240,245,.7)'; x.lineWidth = 1; x.beginPath(); x.ellipse(13, 21, 7, 2, 0, 0, 7); x.stroke();
    _wreck = cv; return cv;
  }
  /* ---------- a nation's flag: fl = { a, b, p: pattern, e: emblem } in the box x, y, w, h ---------- */
  function drawFlag(x, X, Y, w, h, fl, col) {
    fl = fl || { a: col || '#888', b: '#f2ead8', p: 'plain', e: 'none' };
    var a = fl.a, b = fl.b, p = fl.p, e = fl.e, cx = X + w / 2, cy = Y + h / 2, ec = b;
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    x.fillStyle = a; x.fillRect(X, Y, w, h); x.fillStyle = b; x.strokeStyle = b;
    if (p === 'hband') { x.fillRect(X, Y + h / 3, w, h / 3); ec = a; }
    else if (p === 'vband') { x.fillRect(X + w / 3, Y, w / 3, h); ec = a; }
    else if (p === 'cross') { x.fillRect(X + w * 0.3, Y, w * 0.14, h); x.fillRect(X, Y + h * 0.42, w, h * 0.16); ec = null; }
    else if (p === 'saltire') { x.lineWidth = h / 5; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y + h); x.moveTo(X + w, Y); x.lineTo(X, Y + h); x.stroke(); ec = a; }
    else if (p === 'canton') { x.fillRect(X, Y, w / 2, h / 2); cx = X + w / 4; cy = Y + h / 4; ec = a; }
    else if (p === 'border') { x.lineWidth = Math.max(1, h / 7); x.strokeRect(X + x.lineWidth / 2, Y + x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth); }
    else if (p === 'diagonal') { x.beginPath(); x.moveTo(X + w, Y); x.lineTo(X + w, Y + h); x.lineTo(X, Y + h); x.fill(); ec = null; }
    if (e && e !== 'none') {
      var r = (p === 'canton' ? h / 6 : h / 4);
      if (ec == null) { ec = a; x.fillStyle = b; x.beginPath(); x.arc(cx, cy, r * 1.35, 0, 7); x.fill(); }
      x.fillStyle = ec; x.strokeStyle = ec; x.lineWidth = Math.max(0.6, r / 3);
      if (e === 'star') { x.beginPath(); for (var i = 0; i < 10; i++) { var rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); } x.fill(); }
      else if (e === 'sun') { x.beginPath(); x.arc(cx, cy, r * 0.55, 0, 7); x.fill(); for (var k = 0; k < 8; k++) { var q = k * Math.PI / 4; x.beginPath(); x.moveTo(cx + Math.cos(q) * r * 0.7, cy + Math.sin(q) * r * 0.7); x.lineTo(cx + Math.cos(q) * r * 1.05, cy + Math.sin(q) * r * 1.05); x.stroke(); } }
      else if (e === 'moon') { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = ec === a ? b : a; x.beginPath(); x.arc(cx + r * 0.4, cy - r * 0.15, r * 0.82, 0, 7); x.fill(); }
      else if (e === 'circle') { x.beginPath(); x.arc(cx, cy, r * 0.8, 0, 7); x.fill(); }
      else if (e === 'diamond') { x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r * 0.75, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r * 0.75, cy); x.fill(); }
      else if (e === 'tower') { x.fillRect(cx - r * 0.5, cy - r * 0.5, r, r * 1.4); for (var m = 0; m < 3; m++) x.fillRect(cx - r * 0.5 + m * r * 0.4, cy - r * 0.85, r * 0.2, r * 0.4); }
      else if (e === 'crown') { x.beginPath(); x.moveTo(cx - r, cy + r * 0.6); x.lineTo(cx - r, cy - r * 0.4); x.lineTo(cx - r * 0.5, cy + r * 0.1); x.lineTo(cx, cy - r * 0.7); x.lineTo(cx + r * 0.5, cy + r * 0.1); x.lineTo(cx + r, cy - r * 0.4); x.lineTo(cx + r, cy + r * 0.6); x.fill(); }
    }
    x.restore();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 0.6; x.strokeRect(X, Y, w, h);
  }
