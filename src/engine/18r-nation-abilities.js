  /* ---------- abilities of the later nations ---------- */
  /* the Maya long count: five turns in every twenty */
  function longCount() { return S.turn % 20 < 5; }
  /* Brazil: +1 culture for each jungle tile the city works, up to 4 */
  function jungleCulture(c) {
    var n = 0; (c.worked || []).forEach(function (i) { if (S.tiles[i] && S.tiles[i].t === 'jungle') n++; });
    return Math.min(4, n * (fx(c.civ).jungleCul || 0));
  }
  /* a city-state that shares its name with a city of a nation in this game does not appear */
  function csNameTaken(i) {
    var nm = R.CITY_STATES[i] && R.CITY_STATES[i].name; if (!nm || !S || !S.civs) return false;
    return S.civs.some(function (cv) { var t = !cv.cs && R.CIVS[cv.ci]; return t && t.cities && t.cities.indexOf(nm) >= 0; });
  }
