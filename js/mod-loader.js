/* Chronicle of Nations — mods.
   A mod changes the game's numbers and text without touching the code: it is a plain object whose parts
   are merged into RULES before the game starts. Two ways to load one:
     1. mods/mod.js (loaded on every start): call  applyChronicleMod({ ... })  there.
     2. In the game: Menu -> Rules and mods -> Load a mod file (.json). It is kept in this browser and
        applied when the page next loads.
   Merging: UNITS, BUILDINGS, SPECIALS, TERRAIN, GOVS and the like are merged entry by entry (change only the
   fields you give, or add a new entry); TECHS is merged by tech id; other objects are merged field by field;
   numbers, strings and lists replace what is there. */
(function () {
  'use strict';
  var applied = [];
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function merge(dst, src, path, notes) {
    Object.keys(src).forEach(function (k) {
      var v = src[k], here = path ? path + '.' + k : k;
      if (k === 'TECHS' && Array.isArray(dst[k]) && isObj(v)) {
        Object.keys(v).forEach(function (id) {
          var t = dst[k].filter(function (q) { return q.id === id; })[0];
          if (t) merge(t, v[id], here + '.' + id, notes);
          else { var nt = Object.assign({ id: id }, v[id]); if (!nt.name || nt.era == null) { notes.push('Skipped new tech ' + id + ': it needs a name and an era.'); return; } dst[k].push(nt); notes.push('Added tech ' + id + '.'); }
        });
        return;
      }
      if (isObj(v) && isObj(dst[k])) { merge(dst[k], v, here, notes); return; }
      if (!(k in dst) && path && path.split('.').length === 1) notes.push('Added ' + here + '.');
      dst[k] = v;
    });
  }
  window.applyChronicleMod = function (mod, name) {
    if (!isObj(mod) || typeof RULES === 'undefined') return [];
    var notes = [];
    try { merge(RULES, mod.rules || mod, '', notes); applied.push({ name: name || mod.name || 'Unnamed mod', notes: notes }); }
    catch (e) { notes.push('Could not apply: ' + e.message); }
    return notes;
  };
  window.chronicleMods = function () { return applied.slice(); };
  // a mod loaded from a file in the game is kept in this browser
  try {
    var raw = localStorage.getItem('con.mod');
    if (raw) { var m = JSON.parse(raw); window.applyChronicleMod(m, m.name || 'Mod from a file'); }
  } catch (e) { applied.push({ name: 'Saved mod', notes: ['Could not read it: ' + e.message] }); }
})();
