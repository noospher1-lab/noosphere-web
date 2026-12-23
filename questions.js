/* Вопросы на первом экране: сгущаются из светящейся дымки, держатся и
   растворяются обратно, а из той же дымки проступает следующий. Ведёшь
   пальцем вправо или нажимаешь — следующий, влево — предыдущий, мышка над текстом — пауза.
   Сами вопросы лежат в разметке списком (.asks li): для поиска, чтения вслух и
   на случай, если скрипт не загрузится. Общий файл для трёх языков. */
(function () {
  var box = document.querySelector('.asks'); if (!box) return;
  var Q = [].map.call(box.querySelectorAll('li'), function (e) { return e.textContent.trim(); }); if (!Q.length) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, weak = false;
  try { weak = (localStorage.getItem('noo-level') || '')[0] === '2'; } catch (e) {}
  var M = 46, IN = 2.1, HOLD = 3.1, OUT = 1.9, LAP = .95, TAU = Math.PI * 2;
  var cv = document.createElement('canvas'), g = cv.getContext('2d'), W = 0, H = 0, r = 1, fs = 0, lh = 0, font = '', side = false, raf = null, seen = true, hover = false;
  cv.setAttribute('aria-hidden', 'true'); box.appendChild(cv); box.classList.add('live');
  var cur = null, old = [], idx = 0, last = null, began = false;
  function ss(k) { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }

  function lines(t) { // перенос по словам; две строки делаем примерно равными
    g.font = font; var w = g.measureText(t).width, max = W - 8; if (w <= max) return [t];
    var a = t.split(' '), n = Math.ceil(w / max), best = null;
    for (; n < 6; n++) {
      var lim = Math.min(max, w / n * 1.12), out = [], s = '';
      a.forEach(function (x) { var q = s ? s + ' ' + x : x; if (s && g.measureText(q).width > lim) { out.push(s); s = x; } else s = q; }); out.push(s);
      if (out.length <= n && out.every(function (l) { return g.measureText(l).width <= max; })) { best = out; break; }
      lim = max; out = []; s = '';
      a.forEach(function (x) { var q = s ? s + ' ' + x : x; if (s && g.measureText(q).width > lim) { out.push(s); s = x; } else s = q; }); out.push(s);
      if (out.length <= n) { best = out; break; }
    }
    return best || [t];
  }
  function layout() {
    var cs = getComputedStyle(box), w = box.clientWidth; if (!w) return false;
    if (w === W && fs === parseFloat(cs.fontSize)) return true;
    W = w; fs = parseFloat(cs.fontSize); lh = Math.round(fs * 1.36); font = cs.fontWeight + ' ' + fs + 'px ' + cs.fontFamily;
    side = cs.textAlign === 'left' || cs.textAlign === 'start'; // телефон боком: текст стоит справа от сферы, по левому краю
    g.setTransform(1, 0, 0, 1, 0, 0);
    H = lh * Math.max.apply(null, Q.map(function (t) { return lines(t).length; })); // место под самый длинный: страница не прыгает
    box.style.height = H + 'px'; r = Math.min(weak ? 2 : 3, window.devicePixelRatio || 1);
    cv.width = Math.round((W + M * 2) * r); cv.height = Math.round((H + M * 2) * r);
    cv.style.cssText = 'left:' + -M + 'px;top:' + -M + 'px;width:' + (W + M * 2) + 'px;height:' + (H + M * 2) + 'px';
    old = []; if (cur) { var t = cur.t; cur = make(cur.i); cur.t = t; }
    return true;
  }
  function make(i) {
    var L = lines(Q[i]), y0 = (H - L.length * lh) / 2 + lh / 2, c = document.createElement('canvas'), k = 2;
    c.width = W * k; c.height = H * k; var x = c.getContext('2d', { willReadFrequently: true });
    x.scale(k, k); x.font = font; x.textAlign = side ? 'left' : 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    L.forEach(function (l, j) { x.fillText(l, side ? 0 : W / 2, y0 + j * lh); });
    var d = x.getImageData(0, 0, c.width, c.height).data, px = [], P = [], n, a = c.width, lo = 1e9, hi = 0;
    for (n = 0; n < d.length; n += 4) if (d[n + 3] > 110) { px.push(n / 4); }
    for (n = 0; n < px.length; n += 7) { var q = px[n] % a; if (q < lo) lo = q; if (q > hi) hi = q; }
    var cnt = Math.min(weak ? 900 : 3400, Math.round(px.length / (k * k) * 2.3));
    for (n = 0; n < cnt; n++) {
      var p = px[Math.random() * px.length | 0], u = (p % a - lo) / Math.max(1, hi - lo), an = Math.random() * TAU, ra = 10 + 34 * Math.random();
      P.push({ x: (p % a + Math.random()) / k, y: ((p / a | 0) + Math.random()) / k, u: u, d: u * .55 + Math.random() * .45,
        ix: Math.cos(an) * ra * 1.25 - 12, iy: Math.sin(an) * ra * .75 + 8,       // откуда сгущается
        ox: Math.cos(an + 2) * ra + 16, oy: Math.sin(an + 2) * ra * .7 - 16,       // куда уносит
        s: Math.random(), a: an, fog: n % 24 === 0 });
    }
    return { i: i, L: L, y0: y0, P: P, t: 0, out: null };
  }
  /* мягкое пятно дымки: голубое и золотое */
  function puff(c) { var e = document.createElement('canvas'); e.width = e.height = 64; var x = e.getContext('2d'), w = x.createRadialGradient(32, 32, 0, 32, 32, 32); w.addColorStop(0, 'rgba(' + c + ',.55)'); w.addColorStop(.5, 'rgba(' + c + ',.16)'); w.addColorStop(1, 'rgba(' + c + ',0)'); x.fillStyle = w; x.fillRect(0, 0, 64, 64); return e; }
  var FOG = [puff('120,165,255'), puff('255,214,150')];
  /* цвета: белый → золото, белый → голубой, по 4 ступени; прозрачность — 7 ступеней */
  var COL = []; [[232, 240, 250], [246, 226, 186], [255, 212, 138], [255, 200, 110], [196, 218, 255], [150, 192, 255], [112, 168, 255]].forEach(function (c) { for (var a = 1; a <= 7; a++) COL.push('rgba(' + c + ',' + (a / 7).toFixed(2) + ')'); });
  var BK = COL.map(function () { return []; });

  function paint(o, t, now) {
    var going = o.out !== null, T = going ? o.out : o.t, base = going ? 1 - ss(T / (OUT * .5)) : ss((T - IN * .5) / (IN * .5));
    var sw = ((now * .19) % 1) * 2.2 - .6; // перелив: золото впереди, голубой следом
    // дымка под буквами
    g.globalCompositeOperation = 'lighter';
    for (var n = 0; n < o.P.length; n += 24) {
      var f = o.P[n], h = going ? ss((T - f.d * OUT * .4) / (OUT * .25)) * (1 - ss((T - OUT * .45) / (OUT * .55))) : ss(T / (IN * .35)) * (1 - ss((T - IN * .55) / (IN * .6)));
      if (h < .02) continue;
      var z = 44 + 60 * f.s, k = going ? T / OUT : 1 - T / IN;
      g.globalAlpha = h * .085; g.drawImage(FOG[f.u + (f.s - .5) * .5 > .5 ? 1 : 0], f.x + (going ? f.ox : f.ix) * k - z / 2, f.y + (going ? f.oy : f.iy) * k - z / 2, z, z);
    }
    g.globalAlpha = 1;
    if (base > .01) { // тихая основа держит форму букв
      g.globalCompositeOperation = 'source-over'; g.font = font; g.textAlign = side ? 'left' : 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(232,240,250,' + (base * (weak ? .95 : .62)).toFixed(3) + ')';
      o.L.forEach(function (l, j) { g.fillText(l, side ? 0 : W / 2, o.y0 + j * lh); });
      g.globalCompositeOperation = 'lighter';
    }
    for (n = 0; n < o.P.length; n++) {
      var p = o.P[n], x, y, a, e;
      if (going) {
        e = Math.min(1, Math.max(0, (T - p.d * OUT * .42) / (OUT * .58))); if (e >= 1) continue;
        var w = e * e * (1.6 - .6 * e);
        x = p.x + (p.ox + (o.side || 0) * 46) * w + Math.sin(p.a + e * 3.2) * 7 * e; y = p.y + p.oy * w + Math.cos(p.a * 2 + e * 2.6) * 6 * e; a = Math.pow(1 - e, 1.3) * (.5 + .5 * p.s) * .85;
      } else {
        e = Math.min(1, Math.max(0, (T - p.d * IN * .42) / (IN * .58))); if (e <= 0) continue;
        var v = Math.pow(1 - e, 3);
        x = p.x + (p.ix - (o.side || 0) * 46) * v + Math.sin(p.a + v * 3) * 8 * v; y = p.y + p.iy * v + Math.cos(p.a * 2 + v * 3) * 7 * v; a = ss(e * 1.6) * (.42 + .5 * p.s) * (.82 + .18 * Math.sin(now * (1 + p.s) + p.a)) * (e >= 1 ? .85 : 1);
        x += Math.cos(now * (.5 + p.s) + p.a) * .22; y += Math.sin(now * (.6 + p.s) + p.a) * .22;
      }
      var d = p.u - sw, gl = Math.exp(-d * d * 60), bl = Math.exp(-(d + .17) * (d + .17) * 55), c = gl > bl ? Math.round(gl * 3) : bl > .17 ? 3 + Math.round(bl * 3) : 0;
      a = Math.min(1, a * (1 + .5 * Math.max(gl, bl))); var q = Math.round(a * 7); if (!q) continue;
      BK[c * 7 + q - 1].push(x, y, .5 + .62 * p.s * p.s + .25 * Math.max(gl, bl));
    }
    for (n = 0; n < BK.length; n++) {
      var b = BK[n]; if (!b.length) continue; g.fillStyle = COL[n]; g.beginPath();
      for (var m = 0; m < b.length; m += 3) g.rect(b[m] - b[m + 2] / 2, b[m + 1] - b[m + 2] / 2, b[m + 2], b[m + 2]);
      g.fill(); b.length = 0;
    }
  }
  function go(step, side) { // side: куда ведут пальцем — туда точки и уносит, с той же стороны приходит следующий
    dir = side || 0;
    if (cur) { if (cur.t > .35) { cur.out = 0; cur.side = dir; old.push(cur); } if (old.length > 2) old.shift(); }
    idx = (idx + step + Q.length) % Q.length; cur = null; wait = still ? 0 : dir ? .3 : LAP; next = idx;
  }
  var wait = 0, next = 0, dir = 0;
  function frame(ms) {
    raf = null; if (!seen || document.hidden) { last = null; return; }
    var now = ms / 1000, dt = last === null ? 0 : Math.min(.05, now - last); last = now;
    if (!layout()) { raf = requestAnimationFrame(frame); return; }
    if (!began) { // на первом экране ждём, пока сядут точки большой сферы
      var t0 = window.__nooT0; if (start === null) start = now;
      if (still || (t0 !== undefined && ms - t0 > 3000) || now - start > 8) { began = true; } else { raf = requestAnimationFrame(frame); return; }
    }
    if (!cur) { wait -= dt; if (wait <= 0) { cur = make(next); cur.side = dir; dir = 0; } }
    if (cur) {
      if (still) { cur.t = 99; }
      else if (!(hover && cur.t > IN)) cur.t += dt;
      if (!still && cur.t > IN + HOLD) go(1);
    }
    old.forEach(function (o) { o.out += dt; }); old = old.filter(function (o) { return o.out < OUT && !still; });
    g.setTransform(r, 0, 0, r, M * r, M * r); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(-M, -M, W + M * 2, H + M * 2);
    old.forEach(function (o) { paint(o, 0, now); }); if (cur) paint(cur, 0, now);
    if (!still) raf = requestAnimationFrame(frame);
  }
  var start = null;
  function wake() { if (!raf) { last = null; raf = requestAnimationFrame(frame); } }

  // касания здесь не должны трогать сферу: её обработчики висят на .hero
  ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove'].forEach(function (e) { box.addEventListener(e, function (x) { x.stopPropagation(); }, { passive: true }); });
  var dn = null;
  box.addEventListener('pointerdown', function (e) { dn = [e.clientX, e.clientY]; try { box.setPointerCapture(e.pointerId); } catch (x) {} });
  box.addEventListener('pointermove', function (e) { // листаем сразу, как палец прошёл 28 px, не дожидаясь отпускания
    if (!dn || !began) return; var dx = e.clientX - dn[0], dy = e.clientY - dn[1];
    if (Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    dn = null; go(dx > 0 ? 1 : -1, dx > 0 ? 1 : -1); wake();
  });
  box.addEventListener('pointerup', function (e) {
    if (!dn) return; var d = Math.hypot(e.clientX - dn[0], e.clientY - dn[1]); dn = null;
    if (d < 10 && began) { go(1); wake(); }
  });
  box.addEventListener('pointercancel', function () { dn = null; });
  box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
  box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hover = false; });
  window.addEventListener('resize', wake); document.addEventListener('visibilitychange', wake);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) wake(); }, { rootMargin: '60px' }).observe(box);
  var ok = document.fonts && document.fonts.load ? Promise.race([document.fonts.load(getComputedStyle(box).fontWeight + ' 22px ' + getComputedStyle(box).fontFamily, Q[0]), new Promise(function (z) { setTimeout(z, 2500); })]) : Promise.resolve();
  ok.then(wake, wake);
})();
