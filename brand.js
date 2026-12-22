/* Знак Noosphere: ночная Земля в кольце света и слой мысли вокруг неё.
   Планета — готовая картинка planet-mark.webp (снята с planet.js), вокруг
   медленно вращаются точки. Главная зовёт NooMark для шапки сама, внутренние
   страницы получают знак во всех canvas.logo-canvas. */
(function () {
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2, G = [246,222,170], B = [120,172,255], S = 44, RES = 3;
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
    add(190, .63, .82); add(44, .82, 1);
    var c = S / 2, R = S * .48, pr = R * .60;
    function frame(now) {
      raf = null;
      var ang = rm ? 0 : now / 1000 * .12, co = Math.cos(ang), si = Math.sin(ang);
      ctx.setTransform(RES, 0, 0, RES, 0, 0); ctx.clearRect(0, 0, S, S);
      if (ok) ctx.drawImage(img, c - pr * 2, c - pr * 2, pr * 4, pr * 4); // планета — половина картинки
      var t = rm ? 0 : now / 1000, sw = (t % 5.5) / 2.1 * 3.6 - 1.8; // тот же перелив, что у слова на главной
      for (var i = 0; i < P.length; i++) {
        var p = P[i], x = p.x*co - p.z*si, z = p.x*si + p.z*co, px = c + x*R, py = c + p.y*R;
        if (Math.hypot(px - c, py - c) < pr * 1.04) continue; // на малом размере планета чистая
        var k = ss((x / p.r) * .9 + .5), d = x + p.y * .35 - sw, gl = rm ? 0 : Math.exp(-d * d * 14), a = Math.min(1, (.4 + .45 * (z / p.r + 1) / 2) * (.78 + .22 * Math.sin(t * (1 + 2 * p.m) + p.m * 40)) + .6 * gl);
        ctx.fillStyle = 'rgba(' + Math.round(G[0]+(B[0]-G[0])*k) + ',' + Math.round(G[1]+(B[1]-G[1])*k) + ',' + Math.round(G[2]+(B[2]-G[2])*k) + ',' + a + ')';
        ctx.beginPath(); ctx.arc(px, py, (p.m > .9 ? .62 : .34 + .14 * p.m) * (1 + .5 * gl), 0, TAU); ctx.fill();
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
