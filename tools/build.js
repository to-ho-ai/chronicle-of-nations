#!/usr/bin/env node
/* Chronicle of Nations — tools/build.js
   The game's larger scripts are kept as parts in src/<name>/ (one file per topic) and joined, in file-name
   order, into js/<name>.js, which is what the page loads. The parts share one scope, exactly as before the
   split, so a function in one part can call any function in another.

     node tools/build.js           join the parts and write js/*.js
     node tools/build.js --check   report (and fail) if any js/*.js is out of date with its parts

   No packages are needed: only Node.js. Playing the game needs no build at all, because the joined files
   are kept in the repository. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..'), src = path.join(root, 'src');
var check = process.argv.indexOf('--check') >= 0, stale = [], failed = false;

fs.readdirSync(src).filter(function (d) { return fs.statSync(path.join(src, d)).isDirectory(); }).sort().forEach(function (mod) {
  var dir = path.join(src, mod);
  var parts = fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); }).sort();
  var text = '', map = [];
  parts.forEach(function (f) {
    var body = fs.readFileSync(path.join(dir, f), 'utf8');
    var first = text.split('\n').length;
    text += body;
    map.push({ file: mod + '/' + f, from: first, to: text.split('\n').length });
  });
  // a syntax error is reported against the part it came from
  try { new vm.Script(text, { filename: 'js/' + mod + '.js' }); }
  catch (e) {
    var m = /js\/[\w]+\.js:(\d+)/.exec(e.stack || ''), line = m ? +m[1] : 0;
    var at = map.filter(function (p) { return line >= p.from && line <= p.to; })[0];
    console.error('Syntax error in ' + (at ? 'src/' + at.file + ' (line ' + (line - at.from + 1) + ')' : 'js/' + mod + '.js') + ': ' + e.message);
    failed = true; return;
  }
  // the parts share one scope, so a name declared at the top of two parts would silently replace the other
  var seen = {}, clash = [];
  parts.forEach(function (f) {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach(function (ln) {
      var names = [], m = /^  function ([A-Za-z_$][\w$]*)/.exec(ln);
      if (m) names.push(m[1]);
      else if (/^  var /.test(ln)) { var re = /(?:^  var |, )([A-Za-z_$][\w$]*)(?= =|,|;)/g, q; while ((q = re.exec(ln))) names.push(q[1]); }
      names.forEach(function (nm) {
        if (seen[nm] && seen[nm] !== f) clash.push(nm + ' (src/' + mod + '/' + seen[nm] + ' and src/' + mod + '/' + f + ')');
        else seen[nm] = seen[nm] || f;
      });
    });
  });
  if (clash.length) { console.error('The same name is declared in two parts of ' + mod + ': ' + clash.join('; ')); failed = true; return; }
  var out = path.join(root, 'js', mod + '.js');
  var old = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null;
  if (old === text) { console.log('js/' + mod + '.js is up to date (' + parts.length + ' parts)'); return; }
  if (check) { stale.push('js/' + mod + '.js'); return; }
  fs.writeFileSync(out, text);
  console.log('wrote js/' + mod + '.js from ' + parts.length + ' parts');
});

if (failed) process.exit(1);

// the offline cache (sw.js) is named after the game's files, so players get an update as soon as any file changes
(function () {
  var swp = path.join(root, 'sw.js'); if (!fs.existsSync(swp)) return;
  var h = require('crypto').createHash('sha1');
  ['index.html', 'manifest.webmanifest'].concat(fs.readdirSync(path.join(root, 'js')).filter(function (f) { return /\.js$/.test(f); }).sort().map(function (f) { return 'js/' + f; }))
    .forEach(function (f) { h.update(fs.readFileSync(path.join(root, f))); });
  var ver = 'con-' + h.digest('hex').slice(0, 10), sw = fs.readFileSync(swp, 'utf8'), next = sw.replace(/var VERSION = '[^']*';/, "var VERSION = '" + ver + "';");
  if (next === sw) return;
  if (check) { stale.push('sw.js (cache version)'); return; }
  fs.writeFileSync(swp, next); console.log('sw.js cache version ' + ver);
})();
if (stale.length) { console.error('Out of date: ' + stale.join(', ') + '. Run: node tools/build.js'); process.exit(1); }
