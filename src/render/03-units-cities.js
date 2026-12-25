  /* ---------- units ---------- */
  var SKIN = '#c8946a';
  function helmet(x, cx, cy, kind, color) {
    if (kind === 'bronze') { x.fillStyle = '#c38c3f'; x.beginPath(); x.arc(cx, cy, 2.6, Math.PI, 0); x.fill(); x.strokeStyle = '#8c2f22'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy - 1.4, 2.4, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
    else if (kind === 'plume') { x.fillStyle = '#9aa1a8'; x.beginPath(); x.arc(cx, cy, 2.6, Math.PI, 0); x.fill(); x.fillStyle = '#c0392b'; x.beginPath(); x.ellipse(cx, cy - 3, 3, 1.2, 0, 0, 7); x.fill(); }
    else if (kind === 'kettle') { x.fillStyle = '#8f969c'; x.beginPath(); x.arc(cx, cy, 2.2, Math.PI, 0); x.fill(); x.beginPath(); x.ellipse(cx, cy, 4, 0.9, 0, 0, 7); x.fill(); }
    else if (kind === 'great') { x.fillStyle = '#a7aeb5'; rrect(x, cx - 2.6, cy - 2.8, 5.2, 5.4, 1.2); x.fill(); x.fillStyle = '#2a2a2a'; x.fillRect(cx - 1.8, cy - 0.4, 3.6, 0.7); x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy - 3.4, 2.2, 1, 0, 0, 7); x.fill(); }
    else if (kind === 'tricorn') { x.fillStyle = '#26231f'; poly(x, [cx - 3.6, cy - 0.4, cx, cy - 3.6, cx + 3.6, cy - 0.4, cx, cy + 0.4]); x.fill(); }
    else if (kind === 'kepi') { x.fillStyle = '#2a3550'; x.fillRect(cx - 2.2, cy - 3, 4.4, 2.8); x.fillRect(cx - 0.4, cy - 0.6, 3.4, 0.8); }
    else if (kind === 'brodie') { x.fillStyle = '#5d6640'; x.beginPath(); x.ellipse(cx, cy - 0.6, 3.8, 1.1, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, cy - 0.6, 2.3, Math.PI, 0); x.fill(); }
    else if (kind === 'straw') { x.fillStyle = '#d9bf73'; x.beginPath(); x.ellipse(cx, cy - 0.4, 4.4, 1.2, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, cy - 0.6, 2, Math.PI, 0); x.fill(); }
    else { x.fillStyle = '#3a2a1e'; x.beginPath(); x.arc(cx, cy - 0.3, 2.5, Math.PI * 0.95, Math.PI * 2.05); x.fill(); }
  }
  function figure(x, px, py, o) {
    var dark = '#2c2520';
    x.lineCap = 'round';
    x.strokeStyle = o.legs || '#3d3229'; x.lineWidth = 1.7;
    line(x, px - 1.5, py, px - 1.1, py - 6); line(x, px + 1.5, py, px + 1.1, py - 6);
    if (o.shield) { x.fillStyle = shade(o.color, -0.35); x.beginPath(); x.ellipse(px - 3.6, py - 8.5, 2.6, 3.8, 0, 0, 7); x.fill(); x.strokeStyle = '#c9a25a'; x.lineWidth = 0.6; x.stroke(); }
    x.fillStyle = o.color; rrect(x, px - 3.1, py - 12.8, 6.2, 7.6, 1.6); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 0.5; x.stroke();
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(px - 3.1, py - 7.2, 6.2, 1);
    x.fillStyle = SKIN; circ(x, px, py - 15.3, 2.3); x.fill();
    helmet(x, px, py - 15.6, o.helm, o.color);
    var arm = o.arm;
    x.lineWidth = 1.1;
    if (arm === 'club') { x.strokeStyle = '#6b4a2c'; x.lineWidth = 1.9; line(x, px + 3.4, py - 8, px + 6, py - 15); }
    else if (arm === 'spear' || arm === 'pike') {
      var top = arm === 'pike' ? 30 : 23;
      x.strokeStyle = '#7a5532'; line(x, px + 4, py + 1, px + 4.8, py - top);
      x.fillStyle = '#c9ccd0'; poly(x, [px + 4.1, py - top + 1, px + 4.9, py - top - 3.5, px + 5.6, py - top + 1]); x.fill();
    } else if (arm === 'sword') { x.strokeStyle = '#d7dbe0'; x.lineWidth = 1.2; line(x, px + 3.8, py - 9, px + 8, py - 17); x.strokeStyle = '#8a6a3a'; line(x, px + 2.8, py - 10, px + 5, py - 8.2); }
    else if (arm === 'shovel') { x.strokeStyle = '#7a5532'; x.lineWidth = 1.2; line(x, px + 3.6, py - 12, px + 6, py + 0.5); x.fillStyle = '#9aa1a8'; poly(x, [px + 5, py - 0.5, px + 7.6, py - 1, px + 7.4, py + 2.6, px + 5.4, py + 2.8]); x.fill(); }
    else if (arm === 'pick') { x.strokeStyle = '#7a5532'; x.lineWidth = 1.2; line(x, px + 3.4, py - 8, px + 6.6, py - 17); x.strokeStyle = '#9aa1a8'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px + 3.4, py - 17.4); x.quadraticCurveTo(px + 6.6, py - 19.4, px + 10, py - 15.6); x.stroke(); }
    else if (arm === 'musket' || arm === 'rifle') {
      x.strokeStyle = '#5b3f26'; x.lineWidth = 1.3; line(x, px + 3.2, py - 5, px + 4.8, py - 20);
      if (arm === 'rifle') { x.strokeStyle = '#c9ccd0'; x.lineWidth = 0.8; line(x, px + 4.8, py - 20, px + 5.1, py - 24); }
    }
    x.strokeStyle = SKIN; x.lineWidth = 1.2; line(x, px + 2.6, py - 11, px + 3.8, py - 8.5);
  }
  function horse(x, px, py, o) {
    var s = o.scale || 1, coat = o.coat || '#7a5534', dk = '#3e2a1a';
    x.save(); x.translate(px, py); x.scale(s, s);
    x.strokeStyle = shade(coat, -0.2); x.lineWidth = 1.5; x.lineCap = 'round';
    line(x, -6, -7, -7, 0); line(x, -3.5, -7, -3, 0); line(x, 4, -7, 3.6, 0); line(x, 6.5, -7, 7.5, 0);
    x.fillStyle = coat; x.beginPath(); x.ellipse(0, -9, 8.6, 4, 0, 0, 7); x.fill();
    poly(x, [5, -11.5, 8, -18.5, 11.6, -17.6, 12.4, -15.2, 9, -14, 8.5, -9.5]); x.fill();
    x.strokeStyle = dk; x.lineWidth = 1.2; line(x, 5.6, -12.5, 8.2, -18.3);
    x.beginPath(); x.moveTo(-8.2, -10); x.quadraticCurveTo(-11.5, -8, -10.4, -3.5); x.stroke();
    if (o.color) {
      x.fillStyle = o.color; rrect(x, -3.4, -13.6, 6.8, 4.4, 1); x.fill();
      x.fillStyle = shade(o.color, -0.2); x.fillRect(-3.4, -10.2, 6.8, 1);
      // rider
      x.fillStyle = o.color; rrect(x, -2.4, -20, 4.8, 7, 1.4); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.5; x.stroke();
      x.fillStyle = SKIN; circ(x, 0, -22.4, 2.2); x.fill();
      helmet(x, 0, -22.7, o.helm, o.color);
      x.lineWidth = 1.1;
      if (o.arm === 'lance') { x.strokeStyle = '#8a6a3a'; line(x, -4, -14, 14, -27); x.fillStyle = o.color; poly(x, [11, -24.8, 14, -27, 12.6, -22.4]); x.fill(); }
      else if (o.arm === 'spear') { x.strokeStyle = '#7a5532'; line(x, 2.5, -13, 5.5, -30); }
      else if (o.arm === 'saber') { x.strokeStyle = '#d7dbe0'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(2.5, -18); x.quadraticCurveTo(6, -22, 7, -27); x.stroke(); }
    }
    x.restore();
  }
  function wheel(x, cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = 1.1; circ(x, cx, cy, r); x.stroke(); x.lineWidth = 0.6; for (var k = 0; k < 3; k++) { var a = k * Math.PI / 3; line(x, cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r); } }
  function siege(x, px, py, o) {
    if (o.arm === 'catapult') {
      x.fillStyle = '#7b5634'; x.fillRect(px - 9, py - 6, 17, 3);
      x.strokeStyle = '#6a4a2c'; x.lineWidth = 1.4; line(x, px - 3, py - 6, px - 1, py - 13); line(x, px + 2, py - 6, px - 1, py - 13);
      x.strokeStyle = '#8b6640'; x.lineWidth = 1.6; line(x, px - 7, py - 7, px + 9, py - 19);
      x.fillStyle = '#5c4026'; circ(x, px + 9.5, py - 19.5, 2); x.fill();
      x.fillStyle = '#9a9a92'; circ(x, px + 9.5, py - 21, 1.3); x.fill();
      wheel(x, px - 6, py - 2.2, 2.8, '#4e3620'); wheel(x, px + 5, py - 2.2, 2.8, '#4e3620');
    } else {
      var art = o.arm === 'artillery';
      x.fillStyle = art ? '#5a6044' : '#6e4c2e';
      poly(x, [px - 10, py - 1, px - 2, py - 6, px + 2, py - 6, px - 6, py - 1]); x.fill();
      x.save(); x.translate(px - 1, py - 8); x.rotate(-0.42);
      x.fillStyle = art ? '#4b5138' : '#2e2f33'; rrect(x, -2, -2, art ? 18 : 14, art ? 3.2 : 4, 1.4); x.fill();
      x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(0, -1.8, art ? 15 : 11, 0.9);
      x.restore();
      if (art) { x.fillStyle = '#4b5138'; poly(x, [px - 3, py - 16, px + 3, py - 18, px + 3, py - 8, px - 3, py - 6]); x.fill(); }
      wheel(x, px, py - 4.5, 4.4, art ? '#2b2d24' : '#4e3620');
    }
    figure(x, px - 12, py + 1, { color: o.color, helm: o.arm === 'catapult' ? 'none' : o.arm === 'cannon' ? 'tricorn' : 'brodie', arm: 'none' });
  }
  function tank(x, px, py, o) {
    x.fillStyle = '#2f3428'; rrect(x, px - 12, py - 6, 24, 6, 3); x.fill();
    x.fillStyle = '#596038'; for (var k = 0; k < 5; k++) { circ(x, px - 9 + k * 4.5, py - 3, 1.5); x.fill(); }
    x.fillStyle = '#66703f'; poly(x, [px - 11, py - 6, px + 11, py - 6, px + 8, py - 11, px - 9, py - 11]); x.fill();
    x.fillStyle = '#7b8650'; rrect(x, px - 5, py - 16, 10, 5.5, 2); x.fill();
    x.fillStyle = o.color; x.fillRect(px - 5, py - 13, 10, 1.6);
    x.strokeStyle = '#3d4329'; x.lineWidth = 1.8; line(x, px + 4.5, py - 13.6, px + 16, py - 15);
  }
  function wagon(x, px, py, o) {
    x.fillStyle = '#7c5735'; x.fillRect(px - 7, py - 10, 13, 5);
    x.fillStyle = '#efe6cf'; x.beginPath(); x.moveTo(px - 7, py - 10); x.bezierCurveTo(px - 7, py - 20, px + 6, py - 20, px + 6, py - 10); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(90,70,40,.5)'; x.lineWidth = 0.6; line(x, px - 3, py - 17.5, px - 3, py - 10); line(x, px + 1.5, py - 17.6, px + 1.5, py - 10);
    wheel(x, px - 4.5, py - 3.6, 3.4, '#4e3620'); wheel(x, px + 3.6, py - 3.6, 3.4, '#4e3620');
    figure(x, px + 11, py + 1, { color: o.color, helm: 'none', arm: 'club' });
  }
  function hullShape(x, px, py, len, h, col, stern) {
    var a = px - len / 2, b = px + len / 2;
    poly(x, [a, py - h - (stern || 0), b + 4, py - h - 1.5, b - 1, py, a + 3, py]); x.fillStyle = col; x.fill();
    x.fillStyle = 'rgba(255,255,255,.14)'; poly(x, [a, py - h - (stern || 0), b + 4, py - h - 1.5, b + 3, py - h + 0.6, a + 0.4, py - h + 1 - (stern || 0)]); x.fill();
    x.fillStyle = 'rgba(0,0,0,.25)'; poly(x, [a + 2, py - 1.6, b - 0.4, py - 1.6, b - 1, py, a + 3, py]); x.fill();
  }
  function sail(x, cx, top, w, h, col) {
    x.fillStyle = col; x.beginPath(); x.moveTo(cx - w / 2, top); x.lineTo(cx + w / 2, top); x.quadraticCurveTo(cx + w / 2 + 2, top + h / 2, cx + w / 2, top + h); x.lineTo(cx - w / 2, top + h); x.quadraticCurveTo(cx - w / 2 + 2, top + h / 2, cx - w / 2, top); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 0.5; x.stroke();
  }
  function mast(x, cx, bot, top) { x.strokeStyle = '#4a3222'; x.lineWidth = 1; line(x, cx, bot, cx, top); }
  function flag(x, cx, top, col) { x.fillStyle = col; poly(x, [cx, top, cx + 6, top + 1.5, cx, top + 3]); x.fill(); }
  function funnel(x, cx, top, bot, col) { x.fillStyle = '#2b2d30'; x.fillRect(cx - 1.8, top, 3.6, bot - top); x.fillStyle = col; x.fillRect(cx - 1.8, top + 1.4, 3.6, 1.8); }
  function smoke(x, cx, top) { x.fillStyle = 'rgba(120,120,120,.55)'; circ(x, cx - 2, top - 3, 2.2); x.fill(); circ(x, cx - 5.5, top - 5.5, 2.8); x.fill(); circ(x, cx - 10, top - 7, 3.2); x.fill(); }
  function turret(x, cx, cy, dir, col) { x.fillStyle = col; rrect(x, cx - 2.6, cy - 2.2, 5.2, 2.6, 1); x.fill(); x.strokeStyle = '#2b2d30'; x.lineWidth = 0.9; line(x, cx + dir * 2, cy - 1.2, cx + dir * 7, cy - 1.8); }
  function ship(x, px, py, hullType, color) {
    var wy = py - 1;
    if (hullType === 'workboat') {
      hullShape(x, px, wy, 18, 4, '#8a5a32', 1);
      mast(x, px - 1, wy - 4, wy - 18); sail(x, px + 2.5, wy - 17, 7, 10, color);
      x.strokeStyle = 'rgba(235,230,215,.8)'; x.lineWidth = 0.6; x.setLineDash([1, 1.2]); x.beginPath(); x.moveTo(px + 9, wy - 3); x.quadraticCurveTo(px + 13, wy + 1, px + 15, wy + 3); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#5a4030'; circ(x, px - 6, wy - 6, 1.6); x.fill();
    } else if (hullType === 'trireme') {
      x.strokeStyle = '#5a3c24'; x.lineWidth = 0.8; for (var k = 0; k < 6; k++) line(x, px - 10 + k * 4, wy - 3, px - 12 + k * 4, wy + 2.5);
      hullShape(x, px, wy, 28, 5, '#7a5232', 2);
      x.fillStyle = '#f2ead6'; circ(x, px + 13.5, wy - 4, 0.9); x.fill();
      mast(x, px, wy - 5, wy - 24); sail(x, px, wy - 22, 13, 12, color);
      x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(px - 6.5, wy - 17, 13, 1.4);
    } else if (hullType === 'galleon' || hullType === 'frigate') {
      var fr = hullType === 'frigate';
      hullShape(x, px, wy, 30, fr ? 7 : 8, fr ? '#3b3530' : '#6b4528', fr ? 1 : 4);
      if (fr) { x.fillStyle = '#d9b44a'; x.fillRect(px - 14, wy - 5, 28, 1.1); x.fillStyle = '#111'; for (k = 0; k < 6; k++) x.fillRect(px - 11 + k * 4.4, wy - 3.6, 1.6, 1.4); }
      [-9, 1, 10].forEach(function (mx, n) { var hgt = n === 1 ? 30 : 25; mast(x, px + mx, wy - 6, wy - hgt); sail(x, px + mx, wy - hgt + 3, n === 1 ? 11 : 9, 8, '#f3ede0'); sail(x, px + mx, wy - hgt + 12, n === 1 ? 12 : 10, 7, '#e8e0cf'); });
      flag(x, px + 1, wy - 33, color);
      if (!fr) { x.fillStyle = '#5a3a20'; x.fillRect(px - 15, wy - 13, 7, 5); x.fillStyle = color; x.fillRect(px - 15, wy - 10.6, 7, 1.2); }
    } else if (hullType === 'ironclad') {
      hullShape(x, px, wy, 32, 4.5, '#3a3f45', 0);
      x.fillStyle = '#4b5158'; poly(x, [px - 9, wy - 4.5, px + 7, wy - 4.5, px + 5, wy - 10, px - 7, wy - 10]); x.fill();
      x.fillStyle = '#16181a'; for (k = 0; k < 3; k++) x.fillRect(px - 5 + k * 4, wy - 7.6, 1.6, 1.4);
      funnel(x, px, wy - 18, wy - 10, color); smoke(x, px, wy - 18);
    } else if (hullType === 'transport') {
      hullShape(x, px, wy, 34, 7, '#6e767d', 1);
      x.fillStyle = '#e9ecee'; x.fillRect(px - 14, wy - 14, 9, 7); x.fillStyle = '#3b4f63'; x.fillRect(px - 13, wy - 12.4, 7, 1.4);
      funnel(x, px - 10, wy - 20, wy - 14, color);
      ['#a5683d', '#7d8b5a', '#8a5a4a'].forEach(function (col, n) { x.fillStyle = col; x.fillRect(px - 2 + n * 5, wy - 11, 4.4, 4); });
    } else {
      var big = hullType === 'battleship';
      hullShape(x, px, wy, big ? 40 : 36, big ? 6.5 : 4.5, big ? '#6f7880' : '#7d8892', 0);
      x.fillStyle = big ? '#7e878f' : '#8c97a0';
      if (big) { poly(x, [px - 6, wy - 6.5, px + 6, wy - 6.5, px + 4, wy - 16, px - 3, wy - 16]); x.fill(); x.fillRect(px - 1, wy - 22, 2.4, 6); funnel(x, px - 8, wy - 14, wy - 6.5, color); turret(x, px + 13, wy - 6.5, 1, '#6a737b'); turret(x, px + 7.5, wy - 9, 1, '#6a737b'); turret(x, px - 15, wy - 6.5, -1, '#6a737b'); }
      else { x.fillRect(px - 3, wy - 10, 7, 5.5); x.fillStyle = '#3b4f63'; x.fillRect(px - 2, wy - 9, 5, 1.2); funnel(x, px - 7, wy - 12, wy - 4.5, color); funnel(x, px - 11, wy - 11, wy - 4.5, color); turret(x, px + 11, wy - 4.5, 1, '#6c767f'); turret(x, px - 16, wy - 4.5, -1, '#6c767f'); }
    }
  }
  /* hand-drawn looks (the Freeciv art uses each unit's `art` sprite instead) */
  var LOOK = {
    crossbowman: { arm: 'spear', helm: 'kettle' }, machinegun: { arm: 'rifle', helm: 'brodie' }, antitank: { arm: 'rifle', helm: 'brodie' }, specialforces: { arm: 'rifle', helm: 'brodie' },
    gaesatae: { arm: 'sword', helm: 'none', shield: 1 }, cataphract: { arm: 'lance', helm: 'great' }, wingedhussar: { arm: 'lance', helm: 'kettle' },
    trebuchet: { arm: 'catapult' }, domrey: { arm: 'catapult' }, privateer: { hull: 'frigate' }, seabeggar: { hull: 'frigate' }, nau: { hull: 'galleon' },
    warrior: { arm: 'club', helm: 'none' }, jaguar: { arm: 'club', helm: 'plume' }, archer: { arm: 'spear', helm: 'none' }, slinger: { arm: 'club', helm: 'straw' }, bowman: { arm: 'spear', helm: 'bronze' },
    spearman: { arm: 'spear', helm: 'bronze', shield: 1 }, hoplite: { arm: 'spear', helm: 'plume', shield: 1 }, swordsman: { arm: 'sword', helm: 'bronze', shield: 1 }, legion: { arm: 'sword', helm: 'plume', shield: 1 }, immortal: { arm: 'spear', helm: 'kettle', shield: 1 },
    pikeman: { arm: 'pike', helm: 'kettle' }, chukonu: { arm: 'spear', helm: 'kettle' }, samurai: { arm: 'sword', helm: 'kettle' }, impi: { arm: 'spear', helm: 'none', shield: 1 },
    musketman: { arm: 'musket', helm: 'tricorn' }, janissary: { arm: 'musket', helm: 'great' }, minuteman: { arm: 'musket', helm: 'tricorn' },
    rifleman: { arm: 'rifle', helm: 'kepi' }, guard: { arm: 'rifle', helm: 'great' }, mehalsefari: { arm: 'rifle', helm: 'kepi' }, infantry: { arm: 'rifle', helm: 'brodie' }, marines: { arm: 'rifle', helm: 'brodie' }, paratroopers: { arm: 'rifle', helm: 'brodie' },
    horseman: { arm: 'spear', helm: 'none' }, chariot: { arm: 'spear', helm: 'bronze' }, warchariot: { arm: 'spear', helm: 'bronze' }, elephant: { arm: 'spear', helm: 'none' }, knight: { arm: 'lance', helm: 'great' }, crusader: { arm: 'saber', helm: 'great' },
    mandekalu: { arm: 'lance', helm: 'kettle' }, keshik: { arm: 'saber', helm: 'kettle' }, camelarcher: { arm: 'saber', helm: 'none' }, conquistador: { arm: 'saber', helm: 'kettle' },
    dragoon: { arm: 'saber', helm: 'tricorn' }, cavalry: { arm: 'saber', helm: 'kepi' }, cossack: { arm: 'saber', helm: 'kepi' },
    catapult: { arm: 'catapult' }, cannon: { arm: 'cannon' }, artillery: { arm: 'artillery' }, howitzer: { arm: 'artillery' },
    gadmiral: { hull: 'galleon' }, workboat: { hull: 'workboat' }, trireme: { hull: 'trireme' }, longship: { hull: 'trireme' }, caravel: { hull: 'galleon' }, galleon: { hull: 'galleon' }, frigate: { hull: 'frigate' }, shipline: { hull: 'frigate' }, turtleship: { hull: 'frigate' },
    ironclad: { hull: 'ironclad' }, transport: { hull: 'transport' }, destroyer: { hull: 'destroyer' }, cruiser: { hull: 'destroyer' }, submarine: { hull: 'ironclad' }, aegis: { hull: 'destroyer' }, battleship: { hull: 'battleship' }, carrier: { hull: 'battleship' }
  };
  function plane(x, px, py, type, color) {
    var heli = type === 'helicopter', big = /bomber/.test(type), stealth = /stealth/.test(type), body = stealth ? '#2b2f36' : '#8f989f';
    x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(px, py + 1, big ? 15 : 11, 3.5, 0, 0, 7); x.fill();
    var ay = py - 18;
    if (type === 'zeppelin') {                       // a long silver envelope with a gondola beneath
      var zg = x.createLinearGradient(0, ay - 7, 0, ay + 6); zg.addColorStop(0, '#e4e6e2'); zg.addColorStop(1, '#8e948f');
      x.fillStyle = zg; x.beginPath(); x.ellipse(px, ay - 2, 17, 6.5, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(80,80,80,.45)'; x.lineWidth = 0.6; for (var zr = -10; zr <= 10; zr += 5) line(x, px + zr, ay - 8, px + zr, ay + 4);
      x.fillStyle = '#7a8078'; poly(x, [px - 15, ay - 2, px - 20, ay - 8, px - 18, ay - 2, px - 20, ay + 4]); x.fill();
      x.fillStyle = '#5a4a3a'; rrect(x, px - 4, ay + 4, 8, 3, 1); x.fill();
      x.fillStyle = color; x.fillRect(px + 4, ay - 4, 6, 3);
      return;
    }
    if (type === 'spyplane') {                       // long glider wings, all black
      x.fillStyle = '#23262c'; x.beginPath(); x.ellipse(px, ay, 13, 2.2, 0, 0, 7); x.fill();
      poly(x, [px + 1, ay - 1, px - 2, ay - 15, px - 4, ay - 15, px - 3, ay - 1, px - 3, ay + 1, px - 4, ay + 15, px - 2, ay + 15, px + 1, ay + 1]); x.fill();
      poly(x, [px - 11, ay, px - 14, ay - 5, px - 12, ay - 5, px - 8, ay]); x.fill();
      x.fillStyle = color; circ(x, px - 3, ay - 11, 1.3); x.fill(); circ(x, px - 3, ay + 11, 1.3); x.fill();
      return;
    }
    if (heli) {
      x.fillStyle = body; x.beginPath(); x.ellipse(px, ay, 8, 4.4, 0, 0, 7); x.fill();
      x.fillRect(px - 16, ay - 1, 10, 2); x.fillStyle = '#3b4f63'; x.beginPath(); x.ellipse(px + 3.5, ay - 1, 3, 2.2, 0, 0, 7); x.fill();
      x.strokeStyle = '#222'; x.lineWidth = 1.2; line(x, px - 15, ay - 7, px + 15, ay - 5); line(x, px, ay - 4, px, ay - 6.5);
      x.fillStyle = color; x.fillRect(px - 5, ay + 1.5, 7, 1.6);
      return;
    }
    var span = big ? 17 : 12, len = big ? 15 : 11;
    x.fillStyle = body;
    if (stealth) { poly(x, [px + len, ay, px - len * 0.4, ay - span * 0.6, px - len * 0.7, ay, px - len * 0.4, ay + span * 0.6]); x.fill(); }
    else {
      x.beginPath(); x.ellipse(px, ay, len, 2.6, 0, 0, 7); x.fill();
      poly(x, [px + 2, ay - 1, px - 4, ay - span * 0.55, px - 7, ay - span * 0.55, px - 3, ay - 1, px - 3, ay + 1, px - 7, ay + span * 0.55, px - 4, ay + span * 0.55, px + 2, ay + 1]); x.fill();
      poly(x, [px - len + 2, ay, px - len - 1, ay - 5, px - len + 1, ay - 5, px - len + 5, ay]); x.fill();
      x.fillStyle = '#3b4f63'; x.beginPath(); x.ellipse(px + len * 0.55, ay - 0.8, 2.6, 1.3, 0, 0, 7); x.fill();
    }
    x.fillStyle = color; circ(x, px - 3, ay - span * 0.4, 1.6); x.fill(); circ(x, px - 3, ay + span * 0.4, 1.6); x.fill();
  }
  /* the creatures of the strange worlds: the walking dead, wights, a minotaur, a cyclops, machine drones and the Core */
  function strangeCreature(x, type, px, py) {
    x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 10, 3, 0, 0, 7); x.fill();
    if (type === 'zombie' || type === 'wight') {
      var w = type === 'wight', skin = w ? '#c9d6e2' : '#8fa47a', cloth = w ? '#2a2f3a' : '#5a4a3a';
      if (w) { x.fillStyle = 'rgba(160,220,255,.25)'; x.beginPath(); x.ellipse(px, py - 14, 11, 17, 0, 0, 7); x.fill(); }
      x.fillStyle = cloth; x.fillRect(px - 4, py - 10, 3, 10); x.fillRect(px + 1, py - 10, 3, 10);
      x.fillStyle = cloth; poly(x, [px - 6, py - 22, px + 6, py - 22, px + 5, py - 9, px - 5, py - 9]); x.fill();
      x.strokeStyle = skin; x.lineWidth = 2.4; line(x, px + 4, py - 20, px + 12, py - 18); line(x, px - 4, py - 20, px + 6, py - 16);   // arms reaching out
      x.fillStyle = skin; circ(x, px, py - 26, 4.2); x.fill();
      x.fillStyle = w ? '#7fdcff' : '#d23a2a'; x.fillRect(px - 2.4, py - 27, 1.4, 1.4); x.fillRect(px + 1, py - 27, 1.4, 1.4);
      if (w) { x.fillStyle = '#c9a14a'; poly(x, [px - 4, py - 30, px - 3, py - 33, px - 1, py - 31, px, py - 34, px + 1, py - 31, px + 3, py - 33, px + 4, py - 30]); x.fill(); }
    } else if (type === 'minotaur') {
      x.fillStyle = '#6a3e24'; x.fillRect(px - 5, py - 11, 4, 11); x.fillRect(px + 1, py - 11, 4, 11);
      x.fillStyle = '#8a5432'; rrect(x, px - 8, py - 26, 16, 16, 4); x.fill();
      x.fillStyle = '#5a3420'; circ(x, px, py - 30, 5.5); x.fill();
      x.strokeStyle = '#efe6cf'; x.lineWidth = 2; x.beginPath(); x.arc(px - 6, py - 33, 4, Math.PI * 0.2, Math.PI * 1.1, true); x.stroke(); x.beginPath(); x.arc(px + 6, py - 33, 4, Math.PI * 0.8, Math.PI * 1.9); x.stroke();
      x.strokeStyle = '#8a8a8a'; x.lineWidth = 2; line(x, px + 9, py - 30, px + 9, py - 6); x.fillStyle = '#b0b0b0'; poly(x, [px + 9, py - 30, px + 15, py - 26, px + 9, py - 22]); x.fill();
    } else if (type === 'cyclops') {
      x.fillStyle = '#9a8a6a'; x.fillRect(px - 6, py - 12, 5, 12); x.fillRect(px + 1, py - 12, 5, 12);
      x.fillStyle = '#b9a47e'; rrect(x, px - 10, py - 30, 20, 19, 6); x.fill();
      x.fillStyle = '#7a5a3a'; x.fillRect(px - 10, py - 16, 20, 4);
      x.fillStyle = '#b9a47e'; circ(x, px, py - 35, 6.5); x.fill();
      x.fillStyle = '#fff'; circ(x, px, py - 36, 2.8); x.fill(); x.fillStyle = '#2a2a2a'; circ(x, px, py - 36, 1.4); x.fill();
      x.fillStyle = '#6a5a4a'; x.beginPath(); x.ellipse(px - 13, py - 20, 3, 9, 0.3, 0, 7); x.fill();     // a club
    } else if (type === 'drone') {
      x.fillStyle = 'rgba(255,60,60,.25)'; x.beginPath(); x.ellipse(px, py - 2, 12, 3, 0, 0, 7); x.fill();
      x.fillStyle = '#2b2f36'; rrect(x, px - 7, py - 22, 14, 8, 3); x.fill();
      x.strokeStyle = '#4a4f58'; x.lineWidth = 1.6; line(x, px - 7, py - 18, px - 15, py - 22); line(x, px + 7, py - 18, px + 15, py - 22); line(x, px - 7, py - 16, px - 15, py - 12); line(x, px + 7, py - 16, px + 15, py - 12);
      [[-15, -22], [15, -22], [-15, -12], [15, -12]].forEach(function (q) { x.fillStyle = 'rgba(200,210,220,.5)'; x.beginPath(); x.ellipse(px + q[0], py + q[1], 5, 1.6, 0, 0, 7); x.fill(); });
      x.fillStyle = '#ff3a3a'; circ(x, px, py - 18, 2); x.fill();
    } else {                                                   // the Machine Core: a black obelisk with a red eye
      var g = x.createLinearGradient(px - 9, 0, px + 9, 0); g.addColorStop(0, '#3a3f48'); g.addColorStop(1, '#101216');
      x.fillStyle = g; poly(x, [px - 9, py, px - 6, py - 40, px + 6, py - 40, px + 9, py]); x.fill();
      x.strokeStyle = 'rgba(255,60,60,.7)'; x.lineWidth = 0.8; for (var k = 8; k < 38; k += 6) line(x, px - 7, py - k, px + 7, py - k);
      x.fillStyle = 'rgba(255,40,40,.35)'; circ(x, px, py - 28, 6); x.fill(); x.fillStyle = '#ff2a2a'; circ(x, px, py - 28, 2.6); x.fill();
    }
  }
  /* the Visitors' craft: a silver saucer with a glowing dome, or the great dark mothership with its ring of lights */
  function visitorCraft(x, px, mother) {
    var cy = mother ? 26 : 24, rw = mother ? 23 : 15, rh = mother ? 8 : 5;
    x.fillStyle = 'rgba(120,230,255,.22)'; x.beginPath(); x.moveTo(px - rw * 0.35, cy + 2); x.lineTo(px + rw * 0.35, cy + 2); x.lineTo(px + rw * 0.7, 46); x.lineTo(px - rw * 0.7, 46); x.fill();   // the beam
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(px, 44, rw * 0.8, 3.5, 0, 0, 7); x.fill();
    var g = x.createLinearGradient(0, cy - rh, 0, cy + rh);
    g.addColorStop(0, mother ? '#6a7480' : '#e8eef4'); g.addColorStop(0.5, mother ? '#3a424c' : '#a9b6c2'); g.addColorStop(1, mother ? '#1e242a' : '#6a7682');
    x.fillStyle = g; x.beginPath(); x.ellipse(px, cy, rw, rh, 0, 0, 7); x.fill();
    x.strokeStyle = mother ? '#8a96a2' : '#ffffff'; x.lineWidth = 0.8; x.stroke();
    x.fillStyle = mother ? 'rgba(120,255,170,.85)' : 'rgba(140,235,255,.9)';            // the dome
    x.beginPath(); x.ellipse(px, cy - rh * 0.4, rw * 0.38, rh * (mother ? 1.3 : 1.6), 0, Math.PI, 0); x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(px - rw * 0.12, cy - rh * 1.1, rw * 0.1, rh * 0.35, 0, 0, 7); x.fill();
    var n = mother ? 10 : 6;
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; if (Math.sin(a) < -0.2) continue; x.fillStyle = i % 2 ? '#ffd54a' : '#7af0ff'; circ(x, px + Math.cos(a) * rw * 0.82, cy + Math.sin(a) * rh * 0.6 + 1, mother ? 1.4 : 1); x.fill(); }
  }
  function unitSprite(type, color) {
    var key = 'u' + type + color; if (cache[key]) return cache[key];
    var o = mk(48, 48), c = o[0], x = o[1], ut = U[type], px = 24, py = 40;
    if (ut.alien) { visitorCraft(x, px, ut.mother); cache[key] = c; return c; }
    if (ut.undead || ut.beast || ut.machine) { strangeCreature(x, type, px, py); cache[key] = c; return c; }
    if (ut.skim) {                                   // a hovercraft: a hull on a black skirt, with a big fan at the back
      x.fillStyle = 'rgba(220,240,255,.35)'; x.beginPath(); x.ellipse(px, py, 17, 5, 0, 0, 7); x.fill();
      x.fillStyle = '#26282c'; rrect(x, px - 15, py - 7, 30, 6, 3); x.fill();
      x.fillStyle = '#8d9aa4'; rrect(x, px - 13, py - 13, 24, 7, 2); x.fill();
      x.fillStyle = '#3b4f63'; x.fillRect(px + 2, py - 12, 7, 3);
      x.strokeStyle = '#3a3e44'; x.lineWidth = 1.4; x.beginPath(); x.arc(px - 11, py - 18, 5.5, 0, 7); x.stroke();
      x.lineWidth = 0.8; line(x, px - 16, py - 18, px - 6, py - 18); line(x, px - 11, py - 23, px - 11, py - 13);
      x.fillStyle = color; x.fillRect(px - 6, py - 11, 6, 2);
      cache[key] = c; return c;
    }
    if (ut.robot) {                                  // a giant robot: steel body, glowing visor, cannon arm
      x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 12, 3.6, 0, 0, 7); x.fill();
      x.fillStyle = '#5c636b'; x.fillRect(px - 7, py - 12, 5, 12); x.fillRect(px + 2, py - 12, 5, 12);          // legs
      x.fillStyle = '#3a3f45'; x.fillRect(px - 8, py - 2, 7, 3); x.fillRect(px + 1, py - 2, 7, 3);               // feet
      var rg = x.createLinearGradient(px - 10, 0, px + 10, 0); rg.addColorStop(0, '#a9b3bc'); rg.addColorStop(1, '#5f6870');
      x.fillStyle = rg; rrect(x, px - 10, py - 30, 20, 19, 3); x.fill();                                         // body
      x.fillStyle = color; x.fillRect(px - 10, py - 22, 20, 2.4);
      x.fillStyle = '#7f8992'; rrect(x, px - 5, py - 38, 10, 8, 2); x.fill();                                    // head
      x.fillStyle = '#ff4a3a'; x.fillRect(px - 4, py - 35.5, 8, 2);                                               // visor
      x.fillStyle = '#5c636b'; x.fillRect(px - 15, py - 29, 5, 13);                                               // arm
      x.fillStyle = '#3a3f45'; x.fillRect(px + 10, py - 28, 10, 5); x.fillRect(px + 18, py - 27, 6, 3);           // cannon arm
      x.fillStyle = 'rgba(120,220,255,.9)'; circ(x, px, py - 26, 2); x.fill();
      cache[key] = c; return c;
    }
    if (ut.kind === 'ship') {
      x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.ellipse(px, py + 1, 19, 4, 0, 0, 7); x.fill();
      x.strokeStyle = color; x.lineWidth = 1.6; x.globalAlpha = 0.9; x.beginPath(); x.ellipse(px, py + 1, 19, 4, 0, 0, 7); x.stroke(); x.globalAlpha = 1;
      ship(x, px - 1, py + 1, (LOOK[type] || {}).hull || 'destroyer', color);
      cache[key] = c; return c;
    }
    x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py + 1, 13, 4.6, 0, 0, 7); x.fill();
    x.strokeStyle = color; x.lineWidth = 1.6; x.globalAlpha = 0.9; x.beginPath(); x.ellipse(px, py + 1, 13, 4.6, 0, 0, 7); x.stroke(); x.globalAlpha = 1;
    var lk = LOOK[type] || {}, opt = { color: color, arm: lk.arm || (ut.gun ? 'rifle' : 'spear'), helm: lk.helm || (ut.gun ? 'brodie' : 'none'), shield: lk.shield };
    if (ut.kind === 'air') { plane(x, px, py, type, color); cache[key] = c; return c; }
    if (ut.kind === 'missile') {    // a missile upright on its launch stand
      x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(px, py, 13, 3.5, 0, 0, 7); x.fill();
      x.fillStyle = '#4a4f55'; x.fillRect(px - 10, py - 4, 20, 4);
      x.fillStyle = '#e8e6df'; x.beginPath(); x.moveTo(px - 3.5, py - 4); x.lineTo(px - 3.5, py - 26); x.quadraticCurveTo(px, py - 36, px + 3.5, py - 26); x.lineTo(px + 3.5, py - 4); x.fill();
      x.fillStyle = color; x.fillRect(px - 3.5, py - 20, 7, 4);
      x.fillStyle = '#5a5f66'; x.beginPath(); x.moveTo(px - 3.5, py - 10); x.lineTo(px - 8, py - 4); x.lineTo(px - 3.5, py - 4); x.fill(); x.beginPath(); x.moveTo(px + 3.5, py - 10); x.lineTo(px + 8, py - 4); x.lineTo(px + 3.5, py - 4); x.fill();
      x.fillStyle = '#f2c230'; circ(x, px, py - 14, 2.2); x.fill(); x.fillStyle = '#2b1f05'; circ(x, px, py - 14, 0.8); x.fill();
      cache[key] = c; return c;
    }
    if (ut.kind === 'explorer') { figure(x, px, py, { color: color, helm: 'straw', arm: 'club' }); cache[key] = c; return c; }
    if (ut.kind === 'diplomat') { figure(x, px, py, { color: color, helm: ut.spy ? 'kepi' : 'great', arm: 'none' }); cache[key] = c; return c; }
    if (ut.kind === 'missionary' || ut.gp === 'faith') {      // robed figure with a halo
      figure(x, px, py, { color: color, helm: 'none', arm: 'none' });
      x.strokeStyle = '#ffe08a'; x.lineWidth = 1.6; x.beginPath(); x.ellipse(px, py - 33, 6, 2.2, 0, 0, 7); x.stroke();
      if (ut.gp === 'faith') { x.fillStyle = 'rgba(255,224,138,.25)'; circ(x, px, py - 24, 13); x.fill(); }
      cache[key] = c; return c;
    }
    if (ut.kind === 'great') {
      figure(x, px, py, { color: color, helm: { war: 'great', science: 'none', culture: 'plume', gold: 'tricorn', production: 'brodie' }[ut.gp] || 'none', arm: ut.gp === 'war' ? 'saber' : 'none' });
      x.fillStyle = '#f2c94c'; x.strokeStyle = '#6b4a10'; x.lineWidth = 0.8; var sx = px + 9, sy = py - 30;
      x.beginPath(); for (var si = 0; si < 10; si++) { var rr = si % 2 ? 2.2 : 5, an = -Math.PI / 2 + si * Math.PI / 5; x.lineTo(sx + Math.cos(an) * rr, sy + Math.sin(an) * rr); } x.closePath(); x.fill(); x.stroke();
      cache[key] = c; return c;
    }
    if (ut.kind === 'foot') { figure(x, px - 5, py - 2, opt); figure(x, px + 4, py + 1, opt); }
    else if (ut.kind === 'horse') horse(x, px - 1, py + 1, opt);
    else if (ut.kind === 'siege') siege(x, px + 3, py + 1, { color: color, arm: lk.arm || 'artillery' });
    else if (ut.kind === 'tank') tank(x, px, py + 1, opt);
    else if (ut.kind === 'caravan') {
      horse(x, px + 2, py + 1, { color: null, coat: '#b08a5a', scale: 0.95 });
      x.fillStyle = '#8a5a34'; x.fillRect(px - 4, py - 15, 6, 5); x.fillStyle = '#c9a66b'; x.fillRect(px + 2.5, py - 14, 5, 4.5);
      x.fillStyle = color; x.fillRect(px - 4, py - 13, 11.5, 1.4);
      figure(x, px - 10, py + 1, { color: color, helm: 'straw', arm: 'club' });
    }
    else if (ut.kind === 'worker') { var hh = ut.work ? 'brodie' : 'straw'; figure(x, px - 5, py - 2, { color: color, helm: hh, arm: 'pick' }); figure(x, px + 4, py + 1, { color: color, helm: hh, arm: 'shovel' }); }
    else wagon(x, px - 3, py + 1, opt);
    cache[key] = c; return c;
  }

  /* ---------- cities (80x72, centre 40,48) ---------- */
  function box(x, cx, cy, hw, h, wall, roof, roofH) {
    var L = [cx - hw, cy], Bt = [cx, cy + hw / 2], Rt = [cx + hw, cy], Tp = [cx, cy - hw / 2];
    poly(x, [L[0], L[1], Bt[0], Bt[1], Bt[0], Bt[1] - h, L[0], L[1] - h]); x.fillStyle = shade(wall, 0.08); x.fill();
    poly(x, [Bt[0], Bt[1], Rt[0], Rt[1], Rt[0], Rt[1] - h, Bt[0], Bt[1] - h]); x.fillStyle = shade(wall, -0.2); x.fill();
    if (roofH) {
      var ax = cx, ay = cy - h - roofH;
      poly(x, [L[0], L[1] - h, Bt[0], Bt[1] - h, ax, ay]); x.fillStyle = shade(roof, 0.05); x.fill();
      poly(x, [Bt[0], Bt[1] - h, Rt[0], Rt[1] - h, ax, ay]); x.fillStyle = shade(roof, -0.25); x.fill();
      poly(x, [L[0], L[1] - h, Tp[0], Tp[1] - h, ax, ay]); x.fillStyle = shade(roof, 0.15); x.fill();
    } else { poly(x, [L[0], L[1] - h, Tp[0], Tp[1] - h, Rt[0], Rt[1] - h, Bt[0], Bt[1] - h]); x.fillStyle = roof || shade(wall, 0.18); x.fill(); }
    return [ax || cx, (ay || cy - h)];
  }
  var SLOTS = [[0, -10], [-13, -5], [13, -5], [-22, 1], [22, 1], [-8, 2], [8, 2], [0, 8], [-15, 9], [15, 9], [0, -1]];
  /* how each culture builds before the industrial age */
  var CITY_STYLE = {
    european: { wall: null },
    classical: { wall: '#efe7d6', roof: '#b9583a', rmul: 0.8 },
    babylonian: { wall: '#e2c996', roof: '#cdb27c', flat: true, dome: '#3c7a9a' },
    asian: { wall: '#ece2cc', roof: '#6e2f26', rmul: 1.1, eaves: true, tower: 'pagoda' },
    tropical: { wall: '#c89a68', roof: '#a8843e', rmul: 1.6, round: true },
    celtic: { wall: '#cbb68f', roof: '#5b4b3b', rmul: 1.3, beams: true }
  };
  /* ---------- what a city has built, shown around it on the map ----------
     Below the city: the star-shaped bastions of a Star Fort. Above it: a Castle keep, the dish of a Defence Grid,
     and a pier with a moored ship for a Harbour (on the side facing the water). */
  /* a wonder going up beside the city: a timber or steel frame that rises with the work done (f, 0 to 1), and a crane */
  function drawScaffold(ctx, p, f, seed) {
    var bx = p[0] + 16, by = p[1] + 6, w = 22, h = 8 + 26 * f, lv = Math.max(1, Math.round(h / 7));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(bx + w / 2, by + 1, w * 0.65, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(214,196,160,.9)'; ctx.fillRect(bx + 2, by - h * 0.82, w - 4, h * 0.82);                        // the walls rising inside
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 1.2;
    for (var i = 0; i <= 3; i++) { var xx = bx + i * w / 3; ctx.beginPath(); ctx.moveTo(xx, by); ctx.lineTo(xx, by - h); ctx.stroke(); }   // poles
    for (var j = 1; j <= lv; j++) { var yy = by - j * h / lv; ctx.beginPath(); ctx.moveTo(bx - 1, yy); ctx.lineTo(bx + w + 1, yy); ctx.stroke(); }   // planks
    ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + w / 3, by - h / lv); ctx.moveTo(bx + w / 3, by); ctx.lineTo(bx + 2 * w / 3, by - h / lv); ctx.stroke();   // braces
    // the crane: a mast and jib swinging slowly over the site
    var mx = bx + w + 5, top = by - h - 14, sw = Math.sin((Date.now() / 3000) + seed) * 0.25;
    ctx.strokeStyle = '#d8a83a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(mx, by); ctx.lineTo(mx, top); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(mx + 5, top); ctx.lineTo(mx - 20 * Math.cos(sw), top + 20 * Math.sin(sw) * 0.3); ctx.stroke();
    var hx = mx - 14 * Math.cos(sw), hy = top + 14 * Math.sin(sw) * 0.3;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + 9); ctx.stroke();
    ctx.fillStyle = '#9a8a6a'; ctx.fillRect(hx - 2, hy + 9, 4, 3);
    ctx.restore();
  }
  function cityExtrasBelow(ctx, c, p, seen) {
    if (!Engine.hasB(c, 'starfort')) return;
    ctx.save(); ctx.globalAlpha = seen ? 0.95 : 0.55;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 24 : 34; ctx.lineTo(p[0] + Math.cos(a) * r, p[1] + 2 + Math.sin(a) * r * 0.5); }
    ctx.closePath(); ctx.fillStyle = 'rgba(120,108,88,.55)'; ctx.fill(); ctx.strokeStyle = '#d8ccb0'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }
  function cityExtrasAbove(ctx, c, p, seen, color) {
    ctx.save(); if (!seen) ctx.globalAlpha = 0.6;
    var WB = RULES.BUILDINGS[c.build];
    if (WB && WB.wonder && c.shields > 0) drawScaffold(ctx, p, Math.min(1, c.shields / Math.max(1, Engine.itemCost(c.build, c.civ, c))), c.id);
    if (Engine.hasB(c, 'castle') && !Engine.hasB(c, 'defencegrid')) {          // a stone keep with a banner, at the back left
      ctx.save(); ctx.translate(p[0] - 19, p[1] - 6); ctx.scale(1.35, 1.35); var kx = 0, ky = 0;
      ctx.fillStyle = '#9a9184'; ctx.fillRect(kx - 5, ky - 14, 10, 16); ctx.fillStyle = '#b4ab9c'; ctx.fillRect(kx - 5, ky - 14, 4, 16);
      ctx.fillStyle = '#9a9184'; for (var b = 0; b < 3; b++) ctx.fillRect(kx - 6 + b * 4.5, ky - 17, 3, 3);
      ctx.fillStyle = '#3a3026'; ctx.fillRect(kx - 1.2, ky - 4, 2.4, 6);
      ctx.strokeStyle = '#3a3026'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(kx, ky - 17); ctx.lineTo(kx, ky - 26); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(kx, ky - 26); ctx.lineTo(kx + 7, ky - 23.5); ctx.lineTo(kx, ky - 21); ctx.fill();
      ctx.restore();
    }
    if (Engine.hasB(c, 'defencegrid')) {                                       // a radar dish on a mast, at the back right
      var rx = p[0] + 21, ry = p[1] - 14;
      ctx.strokeStyle = '#c8ccd2'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(rx, ry + 8); ctx.lineTo(rx, ry - 4); ctx.stroke();
      ctx.fillStyle = '#e6e9ee'; ctx.beginPath(); ctx.ellipse(rx, ry - 7, 7, 3.6, -0.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#7d848c'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#ff5a40'; ctx.beginPath(); ctx.arc(rx, ry - 4.5, 1.2, 0, 7); ctx.fill();
    }
    if (Engine.hasB(c, 'harbour')) {                                          // a pier out to the nearest water, with a ship tied up
      var d = null; [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(function (q) { var X = c.x + q[0], Y = c.y + q[1]; if (Engine.inb(X, Y) && Engine.isWater(X, Y)) { d = q; return true; } return false; });
      if (d) {
        var w = worldOf(c.x + d[0], c.y + d[1]), ex = p[0] + (w[0] - p[0]) * 0.62, ey = p[1] + (w[1] - p[1]) * 0.62, sx = p[0] + (w[0] - p[0]) * 0.28, sy = p[1] + (w[1] - p[1]) * 0.28;
        ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#b88a58'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(sx, sy - 0.8); ctx.lineTo(ex, ey - 0.8); ctx.stroke();
        ctx.save(); ctx.translate(ex + 9, ey + 2); ctx.scale(1.45, 1.45); var bx = 0, by = 0;
        ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.moveTo(bx - 8, by - 2); ctx.lineTo(bx + 8, by - 2); ctx.lineTo(bx + 5.5, by + 2); ctx.lineTo(bx - 5.5, by + 2); ctx.fill();
        ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(bx, by - 13); ctx.stroke();
        ctx.fillStyle = '#f0e8d4'; ctx.beginPath(); ctx.moveTo(bx + 0.6, by - 12.5); ctx.lineTo(bx + 6.5, by - 4); ctx.lineTo(bx + 0.6, by - 4); ctx.fill();
        ctx.fillStyle = color; ctx.fillRect(bx - 0.4, by - 15.5, 4, 2.4);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /* A city grows up as well as out: 80x96 (centre 40,72). Six sizes (the last, at 22, a great metropolis); from the
     industrial age buildings get taller the bigger the city; each era has its own landmark once a city reaches 12; and the
     Information age builds in glass with roof gardens. The sprite carries .lights: its windows and doorways, lit at night. */
  function citySprite(size, era, walls, color, capital, style) {
    var bucket = size >= 22 ? 5 : size >= 16 ? 4 : size >= 12 ? 3 : size >= 7 ? 2 : size >= 3 ? 1 : 0;
    style = style || 'european';
    var key = 'c' + bucket + era + (walls ? 1 : 0) + color + (capital ? 1 : 0) + style;
    if (cache[key]) return cache[key];
    var o = mk(80, 96), c = o[0], x = o[1], cx = 40, cy = 72, r = prng(hash(key)), lit = [];
    function win(wx, wy, ww, wh) { lit.push([wx, wy, ww || 1.4, wh || 1.2]); }
    dia(x, cx, cy, 58, 29); x.fillStyle = era >= 4 ? '#8f8b84' : '#b59c74'; x.fill();
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1; x.stroke();
    function wallRing(front) {
      var hw = 27, hh = 13.5, h = 5, pts = [[cx - hw, cy], [cx, cy - hh], [cx + hw, cy], [cx, cy + hh]];
      var segs = front ? [[3, 0], [2, 3]] : [[0, 1], [1, 2]];
      segs.forEach(function (sg) {
        var a = pts[sg[0]], b = pts[sg[1]];
        poly(x, [a[0], a[1], b[0], b[1], b[0], b[1] - h, a[0], a[1] - h]); x.fillStyle = front ? (sg[0] === 3 ? '#a59c8a' : '#857c6c') : '#8f8775'; x.fill();
        x.fillStyle = '#b7ae9b';
        for (var k = 0; k < 7; k++) { var t = (k + 0.3) / 7; x.fillRect(a[0] + (b[0] - a[0]) * t - 1, a[1] + (b[1] - a[1]) * t - h - 1.6, 2, 1.6); }
      });
      if (front) { box(x, cx - hw, cy, 3, 9, '#9a917e', '#6f6759', 0); box(x, cx + hw, cy, 3, 9, '#9a917e', '#6f6759', 0); box(x, cx, cy + hh, 3.4, 10, '#9a917e', '#6f6759', 0); }
    }
    if (walls) wallRing(false);
    var n = [3, 5, 8, 11, 11, 11][bucket], slots = SLOTS.slice(0, n).sort(function (a, b) { return a[1] - b[1]; });
    var styles = [
      { wall: '#dcc59b', roof: '#b5553a', h: [4, 6], rh: [3, 5] },
      { wall: '#e2d6bd', roof: '#a9452f', h: [5, 7], rh: [3, 5] },
      { wall: '#cfc8b8', roof: '#5a5f6c', h: [6, 9], rh: [5, 8] },
      { wall: '#d8cdb4', roof: '#4a6170', h: [7, 10], rh: [5, 7] },
      { wall: '#a9573d', roof: '#5b5e63', h: [8, 12], rh: [3, 5] },
      { wall: '#9fb2c3', roof: '#6c7b88', h: [12, 26], rh: [0, 0] },
      { wall: '#bcd9e2', roof: '#6f9c62', h: [14, 30], rh: [0, 0] }
    ];
    var grow = era >= 5 ? 1 + 0.22 * Math.max(0, bucket - 1) : era === 4 ? 1 + 0.1 * bucket : 1;     // taller the bigger the city
    var st = styles[Math.min(era, 6)], flagAt = null, CS = era < 4 ? CITY_STYLE[style] || {} : {};
    if (CS.wall) st = { wall: CS.wall, roof: CS.roof, h: st.h, rh: [st.rh[0] * (CS.rmul || 1), st.rh[1] * (CS.rmul || 1)] };
    slots.forEach(function (s, k) {
      var hw = 5 + r() * 2.5, h = (st.h[0] + r() * (st.h[1] - st.h[0])) * (k % 3 === 2 ? 1 : grow), rh = st.rh[0] + r() * (st.rh[1] - st.rh[0]);
      if (k === slots.length - 1 && era >= 5) h += 8;
      var top;
      if (capital && s[0] === 0 && s[1] === -10) {
        top = box(x, cx + s[0], cy + s[1], 8, h + 4, shade(st.wall, 0.1), era >= 2 ? '#c9a14a' : st.roof, 0);
        x.fillStyle = era >= 2 ? '#d7b25a' : shade(st.roof, 0.1); x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h - 4, 6, 4.5, 0, Math.PI, 0); x.fill();
        flagAt = [cx + s[0], cy + s[1] - h - 8];
      } else {
        if (CS.round && era < 2 && k % 2 === 0) {      // round huts with conical thatch
          x.fillStyle = shade(st.wall, -0.1); x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h / 2, hw * 0.8, h / 2 + 1, 0, 0, 7); x.fill();
          x.fillStyle = st.roof; poly(x, [cx + s[0] - hw - 1, cy + s[1] - h + 1, cx + s[0], cy + s[1] - h - rh - 2, cx + s[0] + hw + 1, cy + s[1] - h + 1]); x.fill();
          top = [cx + s[0], cy + s[1] - h - rh - 2];
        } else top = box(x, cx + s[0], cy + s[1], hw, h, shade(st.wall, (r() - 0.5) * 0.12), CS.flat ? shade(st.roof, (r() - 0.5) * 0.1) : st.roof, CS.flat ? 0 : rh);
        if (CS.flat && r() < 0.35) { x.fillStyle = r() < 0.5 ? CS.dome : '#d6b25e'; x.beginPath(); x.ellipse(cx + s[0], cy + s[1] - h - 0.5, hw * 0.55, hw * 0.55, 0, Math.PI, 0); x.fill(); }
        if (CS.eaves) { x.strokeStyle = st.roof; x.lineWidth = 1.1; line(x, cx + s[0] - hw - 2, cy + s[1] - h - 2, cx + s[0] - hw + 1, cy + s[1] - h); line(x, cx + s[0] + hw + 2, cy + s[1] - h - 2, cx + s[0] + hw - 1, cy + s[1] - h); }
        if (CS.beams) { x.strokeStyle = 'rgba(60,40,24,.55)'; x.lineWidth = 0.6; line(x, cx + s[0] - hw * 0.5, cy + s[1] - h + 1, cx + s[0] - hw * 0.5, cy + s[1] - 1); line(x, cx + s[0] + hw * 0.5, cy + s[1] - h + 1, cx + s[0] + hw * 0.5, cy + s[1] - 1); }
        if (era >= 5) {
          x.fillStyle = 'rgba(240,248,255,.55)';
          for (var w = 0; w < h - 3; w += 3) {
            x.fillRect(cx + s[0] - hw + 1.5, cy + s[1] - w - 3, 1.4, 1.2); x.fillRect(cx + s[0] + 1.6, cy + s[1] - w - 3 + 1, 1.4, 1.2);
            if (r() < 0.3) win(cx + s[0] - hw + 1.5, cy + s[1] - w - 3); if (r() < 0.3) win(cx + s[0] + 1.6, cy + s[1] - w - 2);
          }
          if (era >= 6) {                                   // roof gardens, and now and then a needle with a red light
            x.fillStyle = '#7fb06a'; poly(x, [cx + s[0] - hw + 1.5, cy + s[1] - h, cx + s[0], cy + s[1] - hw / 2 - h + 1.2, cx + s[0] + hw - 1.5, cy + s[1] - h, cx + s[0], cy + s[1] + hw / 2 - h - 1.2]); x.fill();
            if (k % 4 === 1) { x.strokeStyle = '#d8e4ea'; x.lineWidth = 0.8; line(x, cx + s[0], cy + s[1] - h, cx + s[0], cy + s[1] - h - 9); x.fillStyle = '#ff4a3a'; circ(x, cx + s[0], cy + s[1] - h - 9.5, 0.9); x.fill(); win(cx + s[0] - 0.9, cy + s[1] - h - 10.4, 1.8, 1.8); }
          }
        } else if (era === 4) { for (var w4 = 2; w4 < h - 2; w4 += 3.5) if (r() < 0.5) win(cx + s[0] - hw + 1.6 + r() * (hw - 3), cy + s[1] - w4 - 1); }
        else if (r() < 0.55) win(cx + s[0] + hw * 0.35, cy + s[1] - 2.4, 1.3, 1.6);         // a lamp in a doorway
        if (era === 4 && k % 3 === 1) { x.fillStyle = '#5b5e63'; x.fillRect(cx + s[0] + 2, cy + s[1] - h - 8, 2, 7); }
      }
      if (!flagAt && k === Math.floor(slots.length / 2)) flagAt = [top[0], top[1]];
    });
    if (era >= 2 && era < 5 && bucket >= 1) {
      var tw;
      if (CS.tower === 'pagoda') { box(x, cx + 4, cy - 4, 4, 6, '#c33b2c', '#2f2a26', 2); box(x, cx + 4, cy - 12, 3.2, 5, '#c33b2c', '#2f2a26', 2); tw = box(x, cx + 4, cy - 19, 2.4, 4, '#c33b2c', '#2f2a26', 4); }
      else if (CS.flat) { tw = box(x, cx + 4, cy - 4, 2, 20, '#efe2c4', '#d0a850', 4); }
      else tw = box(x, cx + 4, cy - 4, 3.6, 17, era >= 4 ? '#b9a98d' : '#cfc6b3', '#4d5260', 7);
      flagAt = [tw[0], tw[1]];
    }
    if (bucket >= 3) landmark(x, cx - 7, cy - 5, era, bucket, st, win);    // a city of 12 or more: the landmark of its age
    if (bucket >= 5 && era >= 6) {                                           // a metropolis of the information age: an arcology dome
      x.fillStyle = 'rgba(180,225,240,.55)'; x.beginPath(); x.ellipse(cx + 14, cy + 3, 12, 11, 0, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 0.7; x.stroke();
      for (var ar = 0; ar < 3; ar++) { x.beginPath(); x.ellipse(cx + 14, cy + 3, 12 - ar * 4, 11, 0, Math.PI, 0); x.stroke(); }
      for (var aw = 0; aw < 6; aw++) win(cx + 6 + aw * 3, cy - 2 - (aw % 2) * 3);
    }
    if (walls) wallRing(true);
    if (flagAt) {
      x.strokeStyle = '#2b2b2b'; x.lineWidth = 0.8; line(x, flagAt[0], flagAt[1], flagAt[0], flagAt[1] - 9);
      x.fillStyle = color; poly(x, [flagAt[0], flagAt[1] - 9, flagAt[0] + 7, flagAt[1] - 7.4, flagAt[0], flagAt[1] - 5.6]); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.4; x.stroke();
    }
    var lo = mk(80, 96), lx = lo[1];                       // the lit windows, drawn over the city at night
    lx.fillStyle = era >= 5 ? '#fff3c4' : '#ffc977';
    lit.forEach(function (q) { lx.fillRect(q[0], q[1], q[2], q[3]); });
    c.lights = lo[0];
    cache[key] = c; return c;
  }
  /* With the Freeciv artwork the city picture itself is fixed, so the skyline rises behind it: the landmark of the age for a
     city of 12 or more, a cluster of towers behind a big modern city (taller with every size step), and an arcology dome
     behind an information-age metropolis. Like citySprite it carries .lights. Drawn just before the city. */
  function skylineSprite(size, era) {
    var bucket = size >= 22 ? 5 : size >= 16 ? 4 : size >= 12 ? 3 : 0;
    if (!bucket) return null;
    var key = 'sky' + bucket + era; if (cache[key]) return cache[key];
    var o = mk(112, 132), c = o[0], x = o[1], cx = 40, cy = 66, lit = [], r = prng(hash(key));
    x.translate(56, 100); x.scale(1.2, 1.2); x.translate(-cx, -cy);        // drawn larger, to stand up behind the Freeciv city
    function win(wx, wy, ww, wh) { lit.push([wx, wy, ww || 1.4, wh || 1.2]); }
    if (era >= 5 && bucket >= 4) {
      var spots = [[6, -4], [-2, -2], [14, -1], [20, 1], [-10, 0]].slice(0, bucket === 5 ? 5 : 3);
      spots.forEach(function (q, k) {
        var h = (13 + r() * 9) * (bucket === 5 ? 1.3 : 1), wall = era >= 6 ? '#bcd9e2' : '#9fb2c3';
        box(x, cx + q[0], cy + q[1], 3.6 + r() * 1.2, h, shade(wall, (r() - 0.5) * 0.12), era >= 6 ? '#7fb06a' : null, 0);
        x.fillStyle = 'rgba(240,248,255,.5)';
        for (var w = 2; w < h - 2; w += 3) { x.fillRect(cx + q[0] - 3, cy + q[1] - w, 1.3, 1); if (r() < 0.3) win(cx + q[0] - 3, cy + q[1] - w, 1.3, 1); if (r() < 0.25) win(cx + q[0] + 1.2, cy + q[1] - w + 0.6, 1.3, 1); }
      });
    }
    if (era >= 6 && bucket >= 5) {
      x.fillStyle = 'rgba(180,225,240,.6)'; x.beginPath(); x.ellipse(cx + 18, cy + 4, 11, 12, 0, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 0.7; for (var ar = 0; ar < 3; ar++) { x.beginPath(); x.ellipse(cx + 18, cy + 4, 11 - ar * 4, 12, 0, Math.PI, 0); x.stroke(); }
      for (var aw = 0; aw < 5; aw++) win(cx + 11 + aw * 3, cy - 1 - (aw % 2) * 3);
    }
    landmark(x, cx - 13, cy - 3, era, bucket, { wall: era >= 4 ? '#cfc8b8' : '#e2d6bd' }, win);
    var lo = mk(112, 132); lo[1].translate(56, 100); lo[1].scale(1.2, 1.2); lo[1].translate(-cx, -cy); lo[1].fillStyle = era >= 5 ? '#fff3c4' : '#ffc977'; lit.forEach(function (q) { lo[1].fillRect(q[0], q[1], q[2], q[3]); });
    c.lights = lo[0];
    cache[key] = c; return c;
  }
  /* the landmark of each age, standing over a city of 12 or more (two in a metropolis of 22) */
  function landmark(x, px, py, era, bucket, st, win) {
    var stone = '#d9ccb0';
    if (era === 0) {                                           // a stepped ziggurat
      box(x, px, py, 9, 6, '#c9a874', '#d8ba84', 0); box(x, px, py - 6, 7, 6, '#c9a874', '#d8ba84', 0); box(x, px, py - 12, 5, 6, '#c9a874', '#d8ba84', 0); var zt = box(x, px, py - 18, 3, 5, '#c9a874', '#b5553a', 0);
      win(zt[0] - 0.6, zt[1] + 1, 1.2, 1.4);
    } else if (era === 1) {                                    // a temple with columns
      box(x, px, py, 9, 5, stone, stone, 0);
      x.fillStyle = '#f2ead8'; for (var cI = 0; cI < 5; cI++) x.fillRect(px - 8 + cI * 4, py - 17, 1.6, 12);
      x.fillStyle = '#e6dcc4'; x.fillRect(px - 10, py - 19, 20, 2.4);
      x.fillStyle = '#b9583a'; poly(x, [px - 10.5, py - 19, px, py - 25, px + 10.5, py - 19]); x.fill();
      win(px - 1, py - 10, 2, 4);
    } else if (era === 2) {                                    // a cathedral and its spire
      box(x, px, py, 6, 10, stone, '#5a5f6c', 6);
      var sp = box(x, px + 5, py - 2, 2.4, 16, stone, '#4a4f5c', 12);
      win(px - 3, py - 6, 1.4, 2.4); win(px + 4.4, py - 12, 1.2, 2);
    } else if (era === 3) {                                    // a great dome on a drum
      box(x, px, py, 7, 9, shade(st.wall, 0.08), null, 0); box(x, px, py - 9, 4.5, 4, '#e8e0cc', null, 0);
      x.fillStyle = '#c9a14a'; x.beginPath(); x.ellipse(px, py - 15, 5.5, 6.5, 0, Math.PI, 0); x.fill();
      x.strokeStyle = '#8a6a2a'; x.lineWidth = 0.8; line(x, px, py - 21.5, px, py - 25);
      win(px - 4, py - 4, 1.4, 2); win(px + 2, py - 4, 1.4, 2);
    } else if (era === 4) {                                    // a clock tower, and the chimneys of the mills
      box(x, px, py, 3.5, 22, '#b4785a', '#4d5260', 6);
      x.fillStyle = '#f4ecd4'; circ(x, px - 1.6, py - 17, 1.8); x.fill(); win(px - 2.8, py - 18.2, 2.4, 2.4);
      x.fillStyle = '#6a5048'; x.fillRect(px + 10, py - 14, 2.4, 16); x.fillRect(px + 15, py - 10, 2.2, 12);
      x.fillStyle = 'rgba(140,140,140,.5)'; circ(x, px + 10, py - 17, 2.4); x.fill(); circ(x, px + 7, py - 20, 3); x.fill();
    } else if (era === 5) {                                    // a skyscraper with a lit crown
      box(x, px, py, 4.5, 30 + (bucket - 3) * 5, '#b8c8d8', null, 0);
      x.fillStyle = 'rgba(255,255,255,.55)'; for (var gw = 0; gw < 28 + (bucket - 3) * 5; gw += 3) { x.fillRect(px - 4, py - 2 - gw, 3.5, 1); if (gw % 6 === 0) win(px - 4, py - 2 - gw, 3.5, 1); }
      x.strokeStyle = '#d8dee4'; x.lineWidth = 0.8; line(x, px, py - 30 - (bucket - 3) * 5, px, py - 37 - (bucket - 3) * 5);
    } else {                                                   // a needle tower with an observation deck
      var th = 32 + (bucket - 3) * 5;
      x.fillStyle = '#e4ecf0'; poly(x, [px - 2.6, py, px - 1, py - th, px + 1, py - th, px + 2.6, py]); x.fill();
      x.fillStyle = shade('#e4ecf0', -0.2); poly(x, [px, py, px + 1, py - th, px + 2.6, py]); x.fill();
      x.fillStyle = '#9fc3d4'; x.beginPath(); x.ellipse(px, py - th * 0.72, 5.5, 2.4, 0, 0, 7); x.fill();
      for (var dw = -4; dw <= 3; dw += 1.6) win(px + dw, py - th * 0.72 - 0.6, 1, 1);
      x.strokeStyle = '#d8e4ea'; x.lineWidth = 0.7; line(x, px, py - th, px, py - th - 8);
      x.fillStyle = '#ff4a3a'; circ(x, px, py - th - 8.5, 1); x.fill(); win(px - 1, py - th - 9.5, 2, 2);
    }
    if (bucket >= 5 && era < 6) {                              // a metropolis gets a second, lesser landmark of the same age
      x.save(); x.translate(px + 26, py + 6); x.scale(0.7, 0.7); x.translate(-px, -py);
      landmark(x, px, py, era, 3, st, function () {}); x.restore();
    }
  }

