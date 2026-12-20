  /* ---------- ambassadors' letters ---------- */
  function showLetter(L) {
    if (!L) return runModalQueue();
    var o = E.civ(L.from), warm = L.mood >= 20, cold = L.mood <= -20;
    var h = '<div class="letter"><canvas id="ltPortrait" width="144" height="144"></canvas><div class="lhead">' + esc(E.yearOf(L.t)) + '<br>From the court of the ' + esc(o.name) + '</div>' +
      '<p class="lbody">' + (warm ? 'To our dear friends the ' : cold ? 'To the ' : 'To our neighbours the ') + esc(E.civ(L.to).name) + ',</p><p class="lbody">' + esc(L.body) + '</p>' +
      '<p class="lsign">' + (warm ? 'With warm regards,' : cold ? 'We remain watchful,' : 'Respectfully,') + '<br><b>' + esc(o.leader) + '</b></p></div>' +
      '<div class="go"><button class="btn primary" data-close>Close</button><button class="btn" id="ltTalk">Talk to ' + esc(o.leader) + '</button></div>';
    showModal('A letter from the ' + o.name, h);
    var cv = $('ltPortrait'); if (cv) cv.getContext('2d').drawImage(Render.portrait(o.name, o.color, 72, warm ? 'happy' : cold ? 'angry' : 'neutral'), 0, 0, 144, 144);
    $('ltTalk').onclick = function () { closeModal(); if (o.alive) openTalk(o); };
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-letter]'); if (!a || !E.S) return;
    var L = (E.S.letters || [])[+a.dataset.letter]; if (!L) return;
    e.preventDefault(); if (modalOpen) closeModal(); setTimeout(function () { showLetter(L); }, 30);
  });
