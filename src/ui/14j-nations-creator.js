  /* ---------- nations of your own ----------
     Made on the start screen and kept in this browser (localStorage 'con.nations'). A nation borrows an ability,
     a unique unit and a unique building from the nations of the game; its leader's looks are chosen here too. */
  var NAT_KEY = 'con.nations';
  function myNations() { try { return JSON.parse(localStorage.getItem(NAT_KEY) || '[]'); } catch (e) { return []; } }
  function saveNations(l) { try { localStorage.setItem(NAT_KEY, JSON.stringify(l)); } catch (e) { toast('Could not save the nation in this browser.', 'alert'); } }
  /* every nation of your own in R.CIVS gets its leader's looks (also those that came with a saved game) */
  function syncLooks() { R.CIVS.forEach(function (c) { if (c.custom) Render.addLook(c.name, c.look, c.style); }); }
  myNations().forEach(function (t) { E.registerNation(t); });
  syncLooks();

  var HAT_NAMES = { laurel: 'Laurel wreath', crown: 'Crown', tiara: 'Tiara', turban: 'Turban', turbancrown: 'Crowned turban', helmet: 'Crested helmet', vhelm: 'Horned helmet', furhat: 'Fur hat', feathers: 'Feather crown',
    headband: 'Headband', nemes: 'Royal headcloth', mianguan: 'Tasselled crown', eboshi: 'Court cap', gat: 'Wide-brimmed hat', keffiyeh: 'Headscarf', llautu: 'Fringed band', bicorne: 'Bicorne', tophat: 'Top hat', pickelhaube: 'Spiked helmet' };
  var SKINS = [['#f0c8a8', 'Fair'], ['#e0b896', 'Light'], ['#c09068', 'Olive'], ['#a8714a', 'Brown'], ['#6e4a2e', 'Dark brown'], ['#5a3a24', 'Deep']];
  var STYLES = [['classical', 'Classical (columns and tiles)'], ['european', 'European (timber and stone)'], ['asian', 'East Asian (curved roofs)'], ['babylonian', 'Middle Eastern (mud brick and domes)'], ['tropical', 'Tropical (thatch and wood)'], ['celtic', 'Northern (roundhouses)']];

  function openNationMaker(edit) {
    var base = R.CIVS.slice(0, E.BASE_CIVS);
    var t = edit ? JSON.parse(JSON.stringify(edit)) : { name: '', land: '', leader: '', color: '#3a8a9a', style: 'classical', src: 0, uu: base[0].uu, ub: base[0].ub, earthAs: base[0].name, cities: [], look: { hat: 'crown', robe: '#2a4a6a', trim: '#d9b24a', skin: '#e0b896', female: false } };
    var srcI = 0; base.forEach(function (c, i) { if (edit && c.ability.name === edit.ability.name) srcI = i; });
    function opt(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    var row = function (lbl, inner) { return '<label class="nm-row"><span>' + lbl + '</span>' + inner + '</label>'; };
    var h = '<div class="nm-grid"><div>' +
      row('Nation (plural)', '<input id="nmName" maxlength="24" placeholder="e.g. Lyrians" value="' + esc(t.name) + '">') +
      row('Land', '<input id="nmLand" maxlength="24" placeholder="e.g. Lyria" value="' + esc(t.land) + '">') +
      row('Leader', '<input id="nmLeader" maxlength="28" placeholder="e.g. Queen Ama" value="' + esc(t.leader) + '">') +
      row('Colour', '<input type="color" id="nmColor" value="' + esc(t.color) + '">') +
      row('Ability', '<select id="nmAb">' + base.map(function (c, i) { return opt(i, c.ability.name + ' (from the ' + c.name + ')', i === srcI); }).join('') + '</select>') +
      '<div class="setnote" id="nmAbD"></div>' +
      row('Unique unit', '<select id="nmUU">' + base.map(function (c) { return opt(c.uu, U[c.uu].name + ' (replaces ' + U[U[c.uu].replaces].name + ')', c.uu === t.uu); }).join('') + '</select>') +
      row('Unique building', '<select id="nmUB">' + base.map(function (c) { return opt(c.ub, B[c.ub].name + ' (replaces ' + B[B[c.ub].replaces].name + ')', c.ub === t.ub); }).join('') + '</select>') +
      row('Cities look', '<select id="nmStyle">' + STYLES.map(function (s) { return opt(s[0], s[1], s[0] === t.style); }).join('') + '</select>') +
      row('Homeland on the Earth map', '<select id="nmEarth">' + base.map(function (c) { return opt(c.name, 'Where the ' + c.name + ' begin', c.name === t.earthAs); }).join('') + '</select>') +
      '</div><div><canvas id="nmPortrait" width="192" height="192" style="width:144px;height:144px;border-radius:12px;display:block;margin:0 auto 10px"></canvas>' +
      row('Headwear', '<select id="nmHat">' + Render.hats.map(function (k) { return opt(k, HAT_NAMES[k] || k, k === t.look.hat); }).join('') + '</select>') +
      row('Robe', '<input type="color" id="nmRobe" value="' + esc(t.look.robe) + '">') +
      row('Headwear colour', '<input type="color" id="nmTrim" value="' + esc(t.look.trim) + '">') +
      row('Skin', '<select id="nmSkin">' + SKINS.map(function (s) { return opt(s[0], s[1], s[0] === t.look.skin); }).join('') + '</select>') +
      '<label class="nm-row"><span>Long hair</span><input type="checkbox" id="nmFem"' + (t.look.female ? ' checked' : '') + '></label>' +
      '</div></div>' +
      '<label class="nm-row" style="display:block"><span>City names, in the order they are founded (one per line or separated by commas; at least 3)</span><textarea id="nmCities" rows="4" style="width:100%;margin-top:4px">' + esc((t.cities || []).join('\n')) + '</textarea></label>' +
      '<div class="setnote" id="nmErr" style="color:#ff9f80"></div>' +
      '<div class="go"><button class="btn primary" id="nmSave">' + (edit ? 'Save changes' : 'Create the nation') + '</button>' + (edit ? '<button class="btn" id="nmDel">Delete this nation</button>' : '') + '<button class="btn" data-close>Cancel</button></div>';
    showModal(edit ? 'Edit the ' + edit.name : 'Make your own nation', h);
    $('mbody').querySelectorAll('input,textarea,select').forEach(function (el) { el.addEventListener('keydown', function (e) { e.stopPropagation(); }); });
    function look() { return { hat: $('nmHat').value, robe: $('nmRobe').value, trim: $('nmTrim').value, skin: $('nmSkin').value, female: $('nmFem').checked }; }
    function preview() {
      var nm = '\u2063preview'; Render.addLook(nm, look(), $('nmStyle').value);
      var cv = $('nmPortrait'), g = cv.getContext('2d'); g.clearRect(0, 0, 192, 192); g.drawImage(Render.portrait(nm, $('nmColor').value, 96, 'happy', 0), 0, 0, 192, 192);
      var sc = base[+$('nmAb').value]; $('nmAbD').textContent = sc.ability.desc;
    }
    ['nmHat', 'nmRobe', 'nmTrim', 'nmSkin', 'nmFem', 'nmColor', 'nmStyle', 'nmAb'].forEach(function (id) { $(id).addEventListener('input', preview); $(id).addEventListener('change', preview); });
    // choosing an ability also suggests that nation's unique unit, building and homeland, until you change them
    $('nmAb').addEventListener('change', function () { var sc = base[+this.value]; if (!edit) { $('nmUU').value = sc.uu; $('nmUB').value = sc.ub; $('nmEarth').value = sc.name; $('nmStyle').value = sc.style || 'european'; preview(); } });
    preview();
    if ($('nmDel')) $('nmDel').onclick = function () {
      if (!window.confirm('Delete the ' + edit.name + '? Saved games with them still work.')) return;
      saveNations(myNations().filter(function (n) { return n.name !== edit.name; })); E.unregisterNation(edit.name);
      if (opt0civ() >= R.CIVS.length) setStartCiv(0);
      closeModal(); renderStart(); toast('The ' + edit.name + ' are gone from this browser.');
    };
    $('nmSave').onclick = function () {
      var name = $('nmName').value.trim(), land = $('nmLand').value.trim(), leader = $('nmLeader').value.trim();
      var cities = $('nmCities').value.split(/[\n,]+/).map(function (s) { return s.trim().slice(0, 24); }).filter(Boolean);
      var err = !name ? 'Give your nation a name.' : !leader ? 'Give your nation a leader.' :
        R.CIVS.some(function (c, i) { return c.name.toLowerCase() === name.toLowerCase() && (!edit || c.name !== edit.name) ; }) ? 'There is already a nation called the ' + name + '.' :
        cities.length < 3 ? 'Give at least three city names.' : '';
      if (err) { $('nmErr').textContent = err; return; }
      var sc = base[+$('nmAb').value];
      var nt = { name: name, land: land || name, leader: leader, color: $('nmColor').value, style: $('nmStyle').value, earthAs: $('nmEarth').value,
                 ability: JSON.parse(JSON.stringify(sc.ability)), uu: $('nmUU').value, ub: $('nmUB').value, cities: cities, look: look() };
      var l = myNations().filter(function (n) { return n.name !== (edit ? edit.name : name); }); l.push(nt); saveNations(l);
      if (edit && edit.name !== name) E.unregisterNation(edit.name);
      var k = E.registerNation(nt); Render.addLook(nt.name, nt.look, nt.style);
      closeModal(); setStartCiv(k); renderStart();
      toast((edit ? 'The ' + name + ' are changed.' : 'The ' + name + ' are ready to play.') + ' They are kept in this browser.', 'good');
    };
  }
