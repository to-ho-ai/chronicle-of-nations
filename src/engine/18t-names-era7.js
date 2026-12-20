  /* ---------- named great people ---------- */
  function gpName(cv, type) {
    var t = R.CIVS[cv.ci], st = (t && t.style) || 'european', L = (R.GP_NAMES[st] || {})[type] || [];
    S.gpUsed = S.gpUsed || {};
    for (var i = 0; i < L.length; i++) if (S.gpUsed[L[i]] == null) { S.gpUsed[L[i]] = cv.id; return L[i]; }
    return null;
  }
  function leaderTrait(cv) { var a = altOf(cv); return a ? a.trait : (!cv.cust && R.LEADER_TRAITS[cv.name]) || null; }
