  /* ---------- hotseat: two to four players taking turns on one computer ----------
     S.hot marks such a game. Every living human nation plays its turn in order (S.hotCur is whose turn it is);
     the rivals move once the last of them ends the turn. Requests from rivals carry p.to, the player they are for,
     and the World Congress and the United Nations wait until every player has voted. */
  function humans() { return S.civs.filter(function (c) { return c.human && c.alive; }); }
  function hotseat() { return !!(S && S.hot); }
  /* the next player after cid in this round, or null when cid was the last */
  function hotNext(cid) { var h = humans(); for (var i = 0; i < h.length; i++) if (h[i].id > cid) return h[i].id; return null; }
  function hotFirst() { var h = humans(); return h.length ? h[0].id : null; }
  /* a request for one player (or for every player when to is omitted) */
  function pendFor(p, to) {
    S.pending = S.pending || [];
    var who = to != null ? [to] : humans().map(function (c) { return c.id; });
    who.forEach(function (cid) { var q = {}; for (var k in p) q[k] = p[k]; q.to = cid; S.pending.push(q); });
  }
  /* is this request for cid? (older saves have no p.to: those are for the only player) */
  function pendingFor(p, cid) { return p.to == null || p.to === cid; }
  /* the World Congress: each player's votes; the session closes once every player has voted */
  function congressVote(cid, votes) {
    var sess = S.wc && S.wc.sess; if (!sess) return null;
    sess.hv = sess.hv || {}; sess.hv[cid] = votes;
    if (humans().every(function (c) { return sess.hv[c.id]; })) return finishCongress({ byCiv: sess.hv });
    return null;
  }
  function congressWaiting(cid) { var sess = S.wc && S.wc.sess; return !!(sess && sess.hv && sess.hv[cid]); }
  /* the United Nations: a player's choice (a candidate's id, or -1 to abstain) */
  function unVoteCast(cid, choice) {
    var v = S.unVote; if (!v) return null;
    v.hv = v.hv || {}; v.hv[cid] = choice;
    if (humans().every(function (c) { return v.cands.indexOf(c.id) >= 0 || v.hv[c.id] != null; })) return finishVote({ byCiv: v.hv });
    return null;
  }
