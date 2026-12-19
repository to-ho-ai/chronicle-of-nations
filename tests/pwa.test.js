var L = require('./lib'), test = L.test, ok = L.ok;
var fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');

test('the offline cache lists every script the page loads, and the app manifest is valid', function () {
  var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  var scripts = []; html.replace(/<script src="([^"]+)"/g, function (m, s) { scripts.push(s); });
  ok(scripts.length >= 10, 'scripts found');
  scripts.forEach(function (s) { ok(sw.indexOf("'./" + s + "'") >= 0, 'sw.js caches ' + s); });
  var man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  ok(man.name && man.start_url && man.icons.length >= 2, 'manifest has name, start and icons');
  man.icons.forEach(function (i) { ok(fs.existsSync(path.join(root, i.src)), i.src + ' exists'); });
});
