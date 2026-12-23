/* Пример карты аргументов на главной (.amap): нити из частиц между вопросом,
   позициями и доводами, по ним бежит свет — как мысль по сфере. Общий файл для
   ru.html, uk.html, index.html. Тексты лежат в разметке: без скрипта карта
   читается целиком, просто с тонкими линиями вместо частиц.
   На телефоне позиции раскрываются нажатием, на широком экране открыты все. */
(function () {
  var box = document.querySelector('.amap'); if (!box) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, weak = false;
  try { weak = (localStorage.getItem('noo-level') || '')[0] === '2'; } catch (e) {}
  var wide = window.matchMedia('(min-width: 960px)');
  var pos = [].slice.call(box.querySelectorAll('.pos')), q = box.querySelector('.amap-q'), you = box.querySelector('.amap-you');
  var css = getComputedStyle(box), NX = parseFloat(css.getPropertyValue('--nx')) || 5, NY = parseFloat(css.getPropertyValue('--ny')) || 13;
  var TAU = Math.PI * 2;
  function ss(k) { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }

  /* --- раскрытие позиций на телефоне --- */
  function mode() {
    pos.forEach(function (p, i) {
      var h = p.querySelector('h4'), b = h.querySelector('button'), ul = p.querySelector('.args');
      if (wide.matches) { if (b) h.innerHTML = b.innerHTML; p.classList.remove('shut'); return; }
      if (b) return;
      b = document.createElement('button'); b.type = 'button'; b.innerHTML = h.innerHTML; h.innerHTML = ''; h.appendChild(b);
      b.setAttribute('aria-controls', ul.id); b.setAttribute('aria-expanded', i === 0 ? 'true' : 'false'); p.classList.toggle('shut', i !== 0);
      b.addEventListener('click', function () {
        var o = p.classList.toggle('shut'); b.setAttribute('aria-expanded', o ? 'false' : 'true'); show(p); dirty = true; wake();
      });
    });
    dirty = true;
  }

  /* --- нити --- */
  var cv = document.createElement('canvas'), g = cv.getContext('2d'), M = 30, MR = 30, W = 0, H = 0, r = 1; // поля холста: ореолы и разлёт точек выходят за рамку карты
  var dirty = true, seen = false, raf = null, last = null, clock = 0, t0 = null, grown = still;
  cv.setAttribute('aria-hidden', 'true');
  // оттенок k: 0 голубой, 1 золотой; белизна w; прозрачность a — всё ступенями, каждая корзина — одна заливка
  var KB = 7, WB = 4, AB = 8, BK = [], ST = [];
  for (var i = 0; i < KB * WB * AB; i++) {
    var k = Math.floor(i / (WB * AB)) / (KB - 1), w = Math.floor(i / AB) % WB / (WB - 1), a = (i % AB + 1) / AB;
    var c = [120 + 135 * k, 172 + 36 * k, 255 - 125 * k];
    ST.push('rgba(' + c.map(function (v, j) { return Math.round(v + ([255, 250, 242][j] - v) * w); }).join() + ',' + a.toFixed(3) + ')'); BK.push([]);
  }
  /* мягкий ореол узла: цвет берём у самого узла */
  var GL = {};
  function glow(col) {
    if (GL[col]) return GL[col];
    var e = document.createElement('canvas'); e.width = e.height = 64; var x = e.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, col); d.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = 1; x.fillStyle = d; x.fillRect(0, 0, 64, 64);
    // спад мягче линейного
    x.globalCompositeOperation = 'destination-in'; d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(0,0,0,.9)'); d.addColorStop(.25, 'rgba(0,0,0,.42)'); d.addColorStop(.6, 'rgba(0,0,0,.1)'); d.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = d; x.fillRect(0, 0, 64, 64);
    return GL[col] = e;
  }
  var P = []; for (i = 0; i < 3600; i++) P.push({ u: Math.random(), v: (Math.random() + Math.random() + Math.random() - 1.5) / 1.5, s: Math.random(), a: Math.random() * TAU, d: Math.random() });
  var paths = [], nodes = [];
  function at(L, d) { // точка пути на расстоянии d от начала
    var lo = 0, hi = L.s.length - 1; if (d <= 0) return [L.x[0], L.y[0], 1, 0]; if (d >= L.len) return [L.x[hi], L.y[hi], 1, 0];
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L.s[m] <= d) lo = m; else hi = m; }
    var f = (d - L.s[lo]) / (L.s[hi] - L.s[lo] || 1), dx = L.x[hi] - L.x[lo], dy = L.y[hi] - L.y[lo], n = Math.hypot(dx, dy) || 1;
    return [L.x[lo] + dx * f, L.y[lo] + dy * f, -dy / n, dx / n];
  }
  function line(pts, hue) {
    var L = { x: [], y: [], s: [], len: 0, hue: hue, nodes: [] };
    pts.forEach(function (p, i) { if (i) L.len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); L.x.push(p[0]); L.y.push(p[1]); L.s.push(L.len); });
    return L;
  }
  function layout() {
    var bx = box.getBoundingClientRect(); if (!bx.width) return false;
    var w = Math.round(bx.width), h = Math.round(bx.height), R = Math.min(weak ? 1.5 : 2, window.devicePixelRatio || 1);
    MR = wide.matches ? 30 : 16; // справа на телефоне поле узкое, иначе страница поедет вбок
    if (w !== W || h !== H || R !== r) { W = w; H = h; r = R; cv.width = Math.round((W + M + MR) * r); cv.height = Math.round((H + M * 2) * r); cv.style.cssText = 'left:' + -M + 'px;top:' + -M + 'px;width:' + (W + M + MR) + 'px;height:' + (H + M * 2) + 'px'; }
    function pt(e, dy) { var c = e.getBoundingClientRect(); return [c.left - bx.left + NX, c.top - bx.top + (dy === undefined ? NY : dy)]; }
    var qb = q.getBoundingClientRect(), pad = parseFloat(getComputedStyle(q).paddingBottom), Q = [NX, qb.bottom - bx.top - pad + 18];
    paths = []; nodes = [{ x: Q[0], y: Q[1], e: q, col: '#ffffff', z: 1.25, p: null, d: 0 }];
    function node(L, e, d, col, z) { nodes.push({ x: at(L, d)[0], y: at(L, d)[1], e: e, col: col, z: z, p: L, d: d }); }
    function args(p) { return p.classList.contains('shut') ? [] : [].slice.call(p.querySelectorAll('.args li')); }
    if (wide.matches) {
      pos.forEach(function (p, i) {
        var A = pt(p.querySelector('h4')), li = args(p), E = pt(li[li.length - 1]), pts = [], n, dy = A[1] - Q[1];
        for (n = 0; n <= 36; n++) { // плавный изгиб от вопроса к позиции
          var t = n / 36, m = 1 - t, c1 = Q[1] + dy * .62, c2 = A[1] - dy * .62;
          pts.push([m * m * m * Q[0] + 3 * m * m * t * Q[0] + 3 * m * t * t * A[0] + t * t * t * A[0], m * m * m * Q[1] + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * A[1]]);
        }
        var bend = pts.length - 1; pts.push(E);
        var L = line(pts, i / (pos.length - 1)); paths.push(L); var d0 = L.s[bend];
        node(L, p.querySelector('h4'), d0, '#eef2f8', 1.1);
        li.forEach(function (e) { node(L, e, d0 + pt(e)[1] - A[1], getComputedStyle(e).getPropertyValue('--c').trim(), .8); });
      });
      var y = pt(you, NY + 28); nodes.push({ x: y[0], y: y[1], e: you, col: '#b7c5d4', z: .9, p: null, d: 1e4 });
    } else {
      var Y = pt(you, NY + 2), L = line([Q, Y], null); paths.push(L);
      pos.forEach(function (p) {
        var h = p.querySelector('h4'); node(L, h, pt(h)[1] - Q[1], '#eef2f8', 1.1);
        args(p).forEach(function (e) { node(L, e, pt(e)[1] - Q[1], getComputedStyle(e).getPropertyValue('--c').trim(), .8); });
      });
      node(L, you, L.len, '#b7c5d4', .9);
    }
    var tot = paths.reduce(function (z, L) { return z + L.len; }, 0), room = weak ? 1400 : 3400, den = Math.min(2.1, room / tot), o = 0;
    paths.forEach(function (L) { L.from = o; L.n = Math.min(P.length - o, Math.round(L.len * den)); o += L.n; });
    dirty = false; return true;
  }
  /* при появлении слова ждут свет; скрываем только то, что ещё не показано */
  function show(p) { [].forEach.call((p || box).querySelectorAll('.wait'), function (e) { e.classList.remove('wait'); e.classList.add('in'); }); }

  var SPEED = 150, GAP = 520; // свет: пикселей в секунду и расстояние между огнями
  function frame(ms) {
    raf = null; if (!seen || document.hidden) { last = null; return; }
    var dt = last === null ? 0 : Math.min(.05, (ms - last) / 1000); last = ms; clock += dt;
    if (dirty || moving > ms) { if (!layout()) { raf = requestAnimationFrame(frame); return; } }
    if (t0 === null) t0 = clock;
    var T = clock - t0, front = grown ? 1e9 : 40 + T * 620, top = still ? 0 : clock; // нить растёт от вопроса вниз
    if (!grown && front > Math.max.apply(null, paths.map(function (L) { return L.len; })) + 60) { grown = true; show(); }
    g.setTransform(r, 0, 0, r, M * r, M * r); g.globalCompositeOperation = 'source-over'; g.clearRect(-M, -M, W + M * 2, H + M * 2); g.globalCompositeOperation = 'lighter';
    paths.forEach(function (L, pi) {
      var cyc = Math.max(GAP, L.len + 260), off = pi * cyc * .37, a = [], n;
      for (n = 0; n * GAP < cyc; n++) a.push((top * SPEED + off + n * GAP) % cyc); // где сейчас огни
      L.a = a;
      // тихая основа
      g.lineWidth = 1; var gr = g.createLinearGradient(0, L.y[0], 0, L.y[L.y.length - 1]), h0 = L.hue === null ? 0 : L.hue, h1 = L.hue === null ? 1 : L.hue;
      gr.addColorStop(0, 'rgba(238,242,248,.30)'); gr.addColorStop(.25, ST[Math.round(h0 * (KB - 1)) * WB * AB + 1]); gr.addColorStop(1, ST[Math.round(h1 * (KB - 1)) * WB * AB + 1]);
      g.strokeStyle = gr; g.beginPath(); var lim = Math.min(front, L.len);
      for (n = 0; n < L.x.length && L.s[n] <= lim; n++) n ? g.lineTo(L.x[n], L.y[n]) : g.moveTo(L.x[n], L.y[n]);
      if (lim < L.len) { var e = at(L, lim); g.lineTo(e[0], e[1]); } g.stroke();
      for (n = 0; n < L.n; n++) {
        var p = P[L.from + n], d = p.u * L.len; if (d > front) continue;
        var q = at(L, d), born = Math.min(1, (front - d) / 170), fly = (1 - ss(born)) * 26, dust = p.d > .84, wv = dust ? 11 : 1.5 + 1.5 * p.s;
        var x = q[0] + q[2] * p.v * wv + Math.cos(p.a) * fly + Math.cos(top * (.5 + p.s) + p.a) * .35, y = q[1] + q[3] * p.v * wv + Math.sin(p.a) * fly + Math.sin(top * (.6 + p.s) + p.a) * .35;
        var li = 0; for (var j = 0; j < a.length; j++) { var z = a[j] - d; if (z > -14 && z < 150) li = Math.max(li, z < 0 ? 1 + z / 14 : Math.exp(-z / 42)); } // голова огня резкая, хвост мягкий
        var kk = L.hue === null ? ss(p.u) : L.hue, al = (.16 + .34 * p.s * p.s + .62 * li) * born * (dust ? .62 * (1 - .6 * Math.abs(p.v)) : 1 - .35 * Math.abs(p.v)), wh = Math.min(1, .15 + .85 * li * li + (d < 60 ? .5 * (1 - d / 60) : 0));
        var b = Math.round(kk * (KB - 1)) * WB * AB + Math.round(wh * (WB - 1)) * AB + Math.min(AB, Math.max(1, Math.round(al * AB))) - 1;
        BK[b].push(x, y, .55 + .75 * p.s * p.s * p.s + .45 * li);
      }
    });
    for (var n = 0; n < BK.length; n++) {
      var b = BK[n]; if (!b.length) continue; g.fillStyle = ST[n]; g.beginPath();
      for (var m = 0; m < b.length; m += 3) g.rect(b[m] - b[m + 2] / 2, b[m + 1] - b[m + 2] / 2, b[m + 2], b[m + 2]);
      g.fill(); b.length = 0;
    }
    nodes.forEach(function (o) {
      if (o.p && o.d > front) return;
      if (!grown && o.e.classList.contains('wait') && (o.p || T > .9)) { o.e.classList.remove('wait'); o.e.classList.add('in'); }
      var li = .34; if (o.p) o.p.a.forEach(function (q) { var z = q - o.d; if (z > -10 && z < 260) li = Math.max(li, .34 + .9 * (z < 0 ? 1 + z / 10 : Math.exp(-z / 80))); });
      else li = .5 + .18 * Math.sin(top * 1.1);
      var s = (26 + 22 * li) * o.z; g.globalAlpha = Math.min(1, li); g.drawImage(glow(o.col), o.x - s / 2, o.y - s / 2, s, s); g.globalAlpha = 1;
    });
    if (!still && !(weak && grown && !dirty)) raf = requestAnimationFrame(frame);
  }
  var moving = 0; // пока позиция раскрывается, места узлов меняются каждый кадр
  function wake() { moving = performance.now() + 700; if (!raf) raf = requestAnimationFrame(frame); }

  box.insertBefore(cv, box.firstChild); box.classList.add('live'); mode();
  if (!still && window.IntersectionObserver) [].forEach.call(box.querySelectorAll('.pos h4, .args li, .amap-you'), function (e) { e.classList.add('wait'); }); else grown = true;
  if (wide.addEventListener) wide.addEventListener('change', function () { show(); grown = true; mode(); wake(); });
  if (window.ResizeObserver) new ResizeObserver(function () { dirty = true; if (seen) wake(); }).observe(box); else window.addEventListener('resize', function () { dirty = true; wake(); });
  document.addEventListener('visibilitychange', wake);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) wake(); }, { rootMargin: '-12% 0px -12% 0px' }).observe(box); else { seen = true; wake(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; if (seen) wake(); });
})();
