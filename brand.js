/* Знак Noosphere: ночная Земля в кольце света и слой мысли вокруг неё.
   Планета — настоящий вращающийся шар: каждый кадр карта earth-mini.webp
   (сверху ночь с огнями, снизу день) натягивается на него попиксельно; на
   таком размере это почти ничего не стоит. Пока карта не пришла, стоит
   картинка planet-mark.webp. Вокруг медленно вращаются точки. Главная зовёт NooMark для шапки сама, внутренние
   страницы получают знак во всех canvas.logo-canvas. */
(function () {
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2, G = [255,206,120], B = [96,158,255], S = 44, RES = 3;
  function ss(k) { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }
  /* Шар поперечником D пикселей. Наклон оси и вид с севера — как у большой Земли. */
  function globe(D, src, done) {
    var W = 512, H = 256, im = new Image();
    im.onload = function () {
      var tc = document.createElement('canvas'); tc.width = W; tc.height = H * 2;
      var tx = tc.getContext('2d', { willReadFrequently: true }); tx.drawImage(im, 0, 0, W, H * 2);
      var T; try { T = tx.getImageData(0, 0, W, H * 2).data; } catch (e) { return; }
      var c = document.createElement('canvas'); c.width = c.height = D; var g = c.getContext('2d'), I = g.createImageData(D, D), px = [];
      var ca = Math.cos(-.30), sa = Math.sin(-.30), cb = Math.cos(.52), sb = Math.sin(.52), r = D / 2 - 1;
      for (var y = 0; y < D; y++) for (var x = 0; x < D; x++) {
        var X = (x + .5 - D / 2) / r, Y = -(y + .5 - D / 2) / r, q = Math.sqrt(X * X + Y * Y), al = Math.min(1, Math.max(0, (1 - q) * r + .5));
        if (!al) continue;
        if (q > .999) { X *= .999 / q; Y *= .999 / q; }
        var z = Math.sqrt(1 - X * X - Y * Y), mx = ca * X - sa * Y, m = sa * X + ca * Y, my = cb * m + sb * z, mz = -sb * m + cb * z;
        var e = Math.pow(1 - z, 3), side = ss(X / Math.max(q, .01) * .55 + .5);
        var d1 = ss((X * .80 + Y * .36 - z * .62) / .95 / .62 + .06), d2 = .4 * ss((-X * .86 - Y * .2 - z * .46) / .6);
        px.push([(y * D + x) * 4, Math.atan2(mx, mz) / TAU + .5, Math.min(H - 1.01, Math.max(0, (.5 - Math.asin(my) / Math.PI) * H - .5)), d1, d2,
          (92 + 163 * side) * e * .6 + 215 * e * e * e, (150 + 55 * side) * e * .6 + 210 * e * e * e, (255 - 125 * side) * e * .6 + 200 * e * e * e, al * 255]);
      }
      function draw(rot) {
        var o = I.data, tr = rot / TAU;
        for (var i = 0; i < px.length; i++) {
          var p = px[i], u = p[1] + tr; u = (u - Math.floor(u)) * W; var x0 = u | 0, fx = u - x0, x1 = (x0 + 1) % W, y0 = p[2] | 0, fy = p[2] - y0; x0 %= W;
          var a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, dn = W * H * 4, L = W * 4;
          for (var k = 0; k < 3; k++) {
            var n = T[a+k]*w0 + T[b+k]*w1 + T[a+L+k]*w2 + T[b+L+k]*w3;
            var v = n * (1 - p[3]) + p[5 + k];
            if (p[3] + p[4] > .01) v += (T[a+dn+k]*w0 + T[b+dn+k]*w1 + T[a+dn+L+k]*w2 + T[b+dn+L+k]*w3) * (p[3] * [1.15, .92, .68][k] + p[4] * [.5, .75, 1.1][k]);
            o[p[0] + k] = v;
          }
          o[p[0] + 3] = p[8];
        }
        g.putImageData(I, 0, 0); return c;
      }
      /* n ярких мест (города) на видимой стороне: сюда садятся точки вступления */
      draw.seeds = function (rot, n) {
        draw(rot); var o = I.data, out = [];
        for (var j = 0; j < n * 60 && out.length < n; j++) {
          var p = px[Math.random() * px.length | 0], i = p[0], v = (o[i] + o[i + 1] * .6) / 408;
          if (v > .16 + Math.random() * .6) out.push([(i / 4) % D + Math.random() - D / 2, (i / 4 / D | 0) + Math.random() - D / 2]);
        }
        return out;
      };
      done(draw);
    };
    im.src = src;
  }
  /* Корона — та же, что у большой Земли: белый ободок, слева голубое сияние, справа золотое. */
  function corona(n, r) {
    var c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'), I = g.createImageData(n, n), o = I.data;
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var X = x + .5 - n / 2, Y = y + .5 - n / 2, q = Math.sqrt(X * X + Y * Y), d = q / r - 1; if (d < -.06) continue;
      d = Math.max(0, d); var s = ss(X / q * .55 + .5), fade = 1 - ss((q / (n / 2) - .6) / .4), v = [], m = 0;
      for (var k = 0; k < 3; k++) {
        var t = [.36, .60, 1][k] * (1 - s) + [1, .80, .50][k] * s, w = [1, .97, .9][k];
        v[k] = 1 - Math.exp(-1.25 * ((t * .25 + w * .75) * Math.exp(-d * 22) + t * Math.exp(-d * 6.5) * .62 + t * Math.exp(-d * 2.5) * .26) * fade); m = Math.max(m, v[k]);
      }
      if (m < .004) continue;
      var i = (y * n + x) * 4; for (k = 0; k < 3; k++) o[i + k] = v[k] / m * 255; o[i + 3] = m * 255;
    }
    g.putImageData(I, 0, 0); return c;
  }
  window.NooMark = function (canvas) {
    canvas.width = canvas.height = S * RES;
    var ctx = canvas.getContext('2d'), P = [], raf = null, img = new Image(), ok = false, ball = null;
    function add(n, r0, r1) {
      for (var i = 0; i < n; i++) {
        var u = Math.random()*2 - 1, a = Math.random()*TAU, s = Math.sqrt(1 - u*u), r = r0 + (r1 - r0) * Math.pow(Math.random(), 1.7);
        P.push({ x: s*Math.cos(a)*r, y: u*r, z: s*Math.sin(a)*r, r: r, m: Math.random() });
      }
    }
    add(900, .60, .84); add(200, .84, 1);
    var c = S / 2, R = S * .48, pr = R * .60, D = Math.round(pr * 2 * RES + 2), halo = corona(S * RES, pr * RES);
    globe(D, '/earth-mini.webp', function (f) { ball = f; start(); });
    /* Вступление — как у большой Земли: точки слетаются на свои места, часть
       садится на города, планета разгорается по мере посадки. Летят они шире
       самого знака, поэтому рисуются на временном холсте поверх шапки, потом он
       убирается. На главной волна общая с большой сферой, на внутренних
       страницах — своя, короткая. */
    var hero = document.getElementById('heroCanvas'), born = null, t0 = null, over = null, seeds = [], BOX = 220, pace = hero ? 1 : 2.4, shown = rm;
    P.forEach(function (p) { p.d = Math.random(); });
    function intro(now) { // время вступления в секундах, либо null — ещё ждём
      if (born === null) born = now;
      if (t0 === null) {
        var late = now - born > (hero ? 4600 : 2500);
        if (hero && window.__nooT0 !== undefined) { if (ball || late) t0 = window.__nooT0; }
        else if (!hero && ball || late) t0 = now;
        if (t0 === null) return null;
        if (now - t0 > 1500) t0 = now; // карта знака пришла позже — летим отдельно
        if (ball) for (var i = 0, q = ball.seeds(.42 - (t0 / 1000 + 2.6 / pace) * .16, 170); i < q.length; i++) seeds.push({ x: q[i][0] / RES, y: q[i][1] / RES, a: Math.random() * TAU, d: Math.random(), s: .4 + .35 * Math.random() });
        over = document.createElement('canvas'); over.width = over.height = BOX * RES; over.setAttribute('aria-hidden', 'true');
        document.body.appendChild(over);
      }
      return (now - t0) / 1000 * pace;
    }
    function frame(now) {
      raf = null;
      var T = 99, gI = 1, main = ctx, o2 = null;
      if (!shown) {
        T = intro(now);
        if (T === null) { ctx.clearRect(0, 0, S * RES, S * RES); if (!document.hidden) raf = requestAnimationFrame(frame); return; }
        if (T >= 4.9) { shown = true; over.remove(); over = null; seeds = []; T = 99; }
        else {
          gI = ss((T - 1.9) / 2.3);
          var rc = canvas.getBoundingClientRect(), u = rc.width / S || 1; // точно по центру знака, где бы он ни стоял
          over.style.cssText = 'position:fixed;pointer-events:none;z-index:1000;width:' + BOX * u + 'px;height:' + BOX * u + 'px;left:' + (rc.left + rc.width / 2 - BOX * u / 2) + 'px;top:' + (rc.top + rc.height / 2 - BOX * u / 2) + 'px';
          o2 = over.getContext('2d'); o2.setTransform(1, 0, 0, 1, 0, 0); o2.clearRect(0, 0, BOX * RES, BOX * RES);
          o2.setTransform(RES, 0, 0, RES, (BOX - S) / 2 * RES, (BOX - S) / 2 * RES);
        }
      }
      var ang = rm ? 0 : now / 1000 * .12, co = Math.cos(ang), si = Math.sin(ang);
      ctx.setTransform(RES, 0, 0, RES, 0, 0); ctx.clearRect(0, 0, S, S); ctx.globalAlpha = gI;
      if (ball) {
        ctx.drawImage(halo, 0, 0, S, S);
        ctx.drawImage(ball(rm ? .42 : .42 - now / 1000 * .16), c - pr - 1 / RES, c - pr - 1 / RES, D / RES, D / RES); // полный оборот ~40 с
      } else if (ok) ctx.drawImage(img, c - pr * 2, c - pr * 2, pr * 4, pr * 4); // планета — половина картинки
      ctx.globalAlpha = 1;
      if (o2) ctx = o2;
      /* Перелив: золотой и голубой свет без остановки плывут по кругу навстречу
         друг другу; там, где они встречаются, точки мягко белеют. */
      var t = rm ? 0 : now / 1000, g1 = 2.6 + t * .62, b1 = -.5 - t * .62;
      for (var i = 0; i < P.length; i++) {
        var p = P[i], x = p.x*co - p.z*si, z = p.x*si + p.z*co, px = c + x*R, py = c + p.y*R;
        if (Math.hypot(px - c, py - c) < pr * 1.04) continue; // на малом размере планета чистая
        var an = Math.atan2(p.y, x);
        var gl = Math.exp(3.2 * (Math.cos(an - g1) - 1)), bl = Math.exp(3.2 * (Math.cos(an - b1) - 1)), w = Math.min(1, gl * bl * 1.6);
        /* основа — бледные золотые и голубые точки, как у большой; бегущий свет их подкрашивает */
        var dz = (z / p.r + 1) / 2, lit = Math.min(1, gl + bl), k0 = 1 - ss(x / p.r * .55 + .5), k = k0 + (bl / (gl + bl + .0001) - k0) * lit;
        var a = Math.min(1, (.22 + .34 * dz + (.26 + .22 * dz) * lit + .3 * w) * (.45 + .55 * p.m) * (.84 + .16 * Math.sin(t * (.8 + 1.4 * p.m) + p.m * 40)));
        var wh = Math.max(w, .42 * (1 - lit) + .12), q = (p.m > .95 ? .8 : .34 + .3 * p.m * p.m) * (1 + .25 * lit);
        if (o2) {
          var f = 1 - Math.pow(1 - Math.min(1, Math.max(0, (T - .2 - p.d * 1.3) / 2.4)), 3), dd = Math.hypot(px - c, py - c) || 1, far = 105 * (1 - f);
          px += (px - c) / dd * far; py += (py - c) / dd * far;
          a *= (.3 + .7 * f) * (1 - ss((dd + far - 70) / 38)); if (a < .02) continue; // у края холста — в ноль
        }
        ctx.fillStyle = 'rgba(' + Math.round(G[0] + (B[0] - G[0]) * k + (255 - G[0] - (B[0] - G[0]) * k) * wh) + ',' + Math.round(G[1] + (B[1] - G[1]) * k + (250 - G[1] - (B[1] - G[1]) * k) * wh) + ',' + Math.round(G[2] + (B[2] - G[2]) * k + (240 - G[2] - (B[2] - G[2]) * k) * wh) + ',' + a.toFixed(2) + ')';
        if (q > .6) { ctx.beginPath(); ctx.arc(px, py, q / 2, 0, TAU); ctx.fill(); } else ctx.fillRect(px - q / 2, py - q / 2, q, q);
      }
      if (o2) {
        for (i = 0; i < seeds.length; i++) { // точки-города гаснут, когда их место занял свет планеты
          var e = seeds[i], f2 = 1 - Math.pow(1 - Math.min(1, Math.max(0, (T - .2 - e.d * 1.3) / 2.4)), 3), r2 = 105 * (1 - f2);
          var a2 = (.25 + .65 * f2) * (1 - ss((r2 - 65) / 38)) * (1 - ss((T - 2.7 - e.d * .9) / 1.2)); if (a2 < .02) continue;
          ctx.fillStyle = 'rgba(255,222,160,' + a2.toFixed(2) + ')';
          ctx.fillRect(c + e.x + Math.cos(e.a) * r2 - e.s / 2, c + e.y + Math.sin(e.a) * r2 - e.s / 2, e.s, e.s);
        }
        ctx = main;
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
