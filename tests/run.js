#!/usr/bin/env node
/* Chronicle of Nations — tests/run.js
     node tests/run.js            every test file in tests/ (*.test.js)
     node tests/run.js borders    only files whose name contains "borders" */
'use strict';
var fs = require('fs'), path = require('path');
var filter = process.argv[2] || '', pass = 0, fail = 0, t0 = Date.now();
fs.readdirSync(__dirname).filter(function (f) { return /\.test\.js$/.test(f) && f.indexOf(filter) >= 0; }).sort().forEach(function (f) {
  var lib = require('./lib'); lib.tests.length = 0;
  require(path.join(__dirname, f));
  console.log(f);
  lib.tests.forEach(function (t) {
    var s = Date.now();
    try { t.fn(); pass++; console.log('  ✓ ' + t.name + ' (' + (Date.now() - s) + ' ms)'); }
    catch (e) { fail++; console.log('  ✗ ' + t.name + '\n      ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n      ')); }
  });
});
console.log('\n' + pass + ' passed, ' + fail + ' failed in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
process.exit(fail ? 1 : 0);
