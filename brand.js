/* Знак Noosphere: ночная Земля в кольце света и слой мысли вокруг неё.
   Планета — готовая картинка planet-mark.webp (снята с planet.js), вокруг
   медленно вращаются точки. Главная зовёт NooMark для шапки сама, внутренние
   страницы получают знак во всех canvas.logo-canvas. */
(function () {
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2, G = [255,206,120], B = [96,158,255], S = 44, RES = 3;
  function ss(k) { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }
  window.NooMark = function (canvas) {
    canvas.width = canvas.height = S * RES;
    var ctx = canvas.getContext('2d'), P = [], raf = null, img = new Image(), ok = false;
    function add(n, r0, r1) {
      for (var i = 0; i < n; i++) {
        var u = Math.random()*2 - 1, a = Math.random()*TAU, s = Math.sqrt(1 - u*u), r = r0 + (r1 - r0) * Math.random();
        P.push({ x: s*Math.cos(a)*r, y: u*r, z: s*Math.sin(a)*r, r: r, m: Math.random() });
      }
    }
    add(430, .62, .82); add(110, .82, 1);
    var c = S / 2, R = S * .48, pr = R * .60;
    function frame(now) {
      raf = null;
      var ang = rm ? 0 : now / 1000 * .12, co = Math.cos(ang), si = Math.sin(ang);
      ctx.setTransform(RES, 0, 0, RES, 0, 0); ctx.clearRect(0, 0, S, S);
      if (ok) ctx.drawImage(img, c - pr * 2, c - pr * 2, pr * 4, pr * 4); // планета — половина картинки
      /* Перелив: золотой и голубой свет без остановки плывут по кругу навстречу
         друг другу; там, где они встречаются, точки мягко белеют. */
      var t = rm ? 0 : now / 1000, g1 = 2.6 + t * .62, b1 = -.5 - t * .62;
      for (var i = 0; i < P.length; i++) {
        var p = P[i], x = p.x*co - p.z*si, z = p.x*si + p.z*co, px = c + x*R, py = c + p.y*R;
        if (Math.hypot(px - c, py - c) < pr * 1.04) continue; // на малом размере планета чистая
        var an = Math.atan2(p.y, x);
        var gl = Math.exp(3.2 * (Math.cos(an - g1) - 1)), bl = Math.exp(3.2 * (Math.cos(an - b1) - 1)), w = Math.min(1, gl * bl * 1.6);
        var dz = (z / p.r + 1) / 2, k = bl / (gl + bl + .0001), lit = Math.min(1, gl + bl);
        var a = Math.min(1, (.16 + .22 * dz + (.42 + .3 * dz) * lit + .3 * w) * (.86 + .14 * Math.sin(t * (.8 + 1.4 * p.m) + p.m * 40)));
        ctx.fillStyle = 'rgba(' + [0, 1, 2].map(function (j) { var v = G[j] + (B[j] - G[j]) * k; return Math.round(v + ([255, 250, 240][j] - v) * w); }).join() + ',' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(px, py, (p.m > .93 ? .5 : .24 + .13 * p.m) * (1 + .35 * lit), 0, TAU); ctx.fill();
      }
      if (!rm && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) raf = requestAnimationFrame(frame); }
    img.onload = function () { ok = true; start(); };
    img.src = '/planet-mark.webp';
    document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
    start();
    return { start: start };
  };
  document.querySelectorAll('.logo-canvas').forEach(function (c) { window.NooMark(c); });
})();
