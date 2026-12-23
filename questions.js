/* Вопросы под сферой: белый текст тихо проступает из темноты слева направо,
   стоит и так же уходит, за ним — следующий. Ведёшь пальцем вправо или
   нажимаешь — следующий, влево — предыдущий; мышка над текстом — пауза.
   Сами вопросы лежат в разметке списком (.asks li) — для поиска и чтения вслух.
   Как проступает буква — в стилях (.asks .now i). Один файл на три языка. */
(function () {
  var box = document.querySelector('.asks'); if (!box) return;
  var Q = [].map.call(box.querySelectorAll('li'), function (e) { return e.textContent.trim(); }); if (!Q.length) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IN = 2400, HOLD = 3200, OUT = 1700, idx = 0, cur = null, timer = null, hover = false, seen = true, began = false;
  box.classList.add('live');

  function build(t) {
    var p = document.createElement('p'), n = t.length, k = 0; p.setAttribute('aria-hidden', 'true');
    t.split(' ').forEach(function (w, j) {
      if (j) p.appendChild(document.createTextNode(' '));
      var b = document.createElement('b');
      w.split('').forEach(function (c) {
        var i = document.createElement('i'), u = k++ / n; i.textContent = c;
        // ровная мягкая волна слева направо
        i.style.setProperty('--d', Math.round(u * (IN - 1400)) + 'ms');
        i.style.setProperty('--o', Math.round(u * (OUT - 1100)) + 'ms');
        b.appendChild(i);
      });
      p.appendChild(b); k++;
    });
    return p;
  }
  function room() { // место под самый высокий вопрос, чтобы страница не прыгала
    var h = 0; Q.forEach(function (t) { var p = build(t); p.className = 'probe'; box.appendChild(p); h = Math.max(h, p.offsetHeight); p.remove(); });
    if (h) box.style.height = h + 'px';
  }
  function show(side) {
    var p = build(Q[idx]); p.style.setProperty('--x', -(side || 0) * 16 + 'px'); box.appendChild(p); cur = p;
    p.offsetWidth; p.className = 'now';
    clearTimeout(timer); if (!still) timer = setTimeout(next, IN + HOLD);
  }
  function next() { if (hover || !seen || document.hidden) { timer = setTimeout(next, 500); return; } go(1, 0); }
  function go(step, side) {
    clearTimeout(timer); idx = (idx + step + Q.length) % Q.length;
    var p = cur; cur = null;
    if (p) { p.style.setProperty('--x', side * 16 + 'px'); p.className = 'gone'; setTimeout(function () { p.remove(); }, still ? 0 : OUT + 100); }
    timer = setTimeout(function () { show(side); }, still ? 0 : side ? 450 : OUT * .8);
  }

  // касания здесь не должны трогать сферу: её обработчики висят на .hero
  ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove'].forEach(function (e) { box.addEventListener(e, function (x) { x.stopPropagation(); }, { passive: true }); });
  var dn = null;
  box.addEventListener('pointerdown', function (e) { dn = [e.clientX, e.clientY]; try { box.setPointerCapture(e.pointerId); } catch (x) {} });
  box.addEventListener('pointermove', function (e) { // листаем сразу, как палец прошёл 28 px
    if (!dn || !began) return; var dx = e.clientX - dn[0], dy = e.clientY - dn[1];
    if (Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    dn = null; go(dx > 0 ? 1 : -1, dx > 0 ? 1 : -1);
  });
  box.addEventListener('pointerup', function (e) {
    if (!dn) return; var d = Math.hypot(e.clientX - dn[0], e.clientY - dn[1]); dn = null; if (d < 10 && began) go(1, 0);
  });
  box.addEventListener('pointercancel', function () { dn = null; });
  box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
  box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hover = false; });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(box);
  window.addEventListener('resize', room);
  room(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(room);

  /* первый вопрос — когда главная даст знак, что сфера собралась (класс lit) */
  var root = document.documentElement, t = Date.now();
  (function wait() {
    if (root.classList.contains('lit') || Date.now() - t > 8000) { began = true; show(0); } else setTimeout(wait, 80);
  })();
})();
