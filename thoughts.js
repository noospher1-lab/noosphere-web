/* Слой мысли для сферы на главной: вспышки мыслей между точками, отклик
   мелкой пыли на пальцы и облегчённый режим для слабых телефонов.
   Общий файл для ru.html, uk.html, index.html. */
window.NooThoughts = function (P) {
  var list = [], next = null, G = [255,232,186], B = [150,192,255];
  var HOP = .2, FADE = 1.5; // секунд на один перелёт и на угасание следа

  /* Мысль — ветвящийся путь: импульс идёт от точки к точке, иногда его
     подхватывают двое. Точки крутятся вместе, поэтому связи не рвутся. */
  function think(t) {
    var seed = null, i, c;
    for (i = 0; i < 60 && !seed; i++) { c = P[Math.random() * P.length | 0]; if (c.on > .3 && c.z3 > -.1 && c.r < .7) seed = c; }
    if (!seed) return;
    var used = new Set([seed]), E = [], heads = [{ p: seed, t: t, dx: 0, dy: 0, dz: 0 }], depth = 5 + (Math.random() * 5 | 0);
    for (var d = 0; d < depth && heads.length && E.length < 22; d++) {
      var nh = [];
      heads.forEach(function (h) {
        var want = d > 0 && Math.random() < .3 ? 2 : 1;
        for (var n = 0; n < 900 && want; n++) {
          var q = P[Math.random() * P.length | 0]; if (used.has(q) || q.r > .74) continue;
          var x = q.x - h.p.x, y = q.y - h.p.y, z = q.z - h.p.z, l = Math.sqrt(x * x + y * y + z * z);
          if (l < .07 || l > .19) continue;
          if (d && (x * h.dx + y * h.dy + z * h.dz) / l < .25) continue; // вперёд, без метаний
          used.add(q); want--;
          var hop = HOP * (.7 + l * 3);
          E.push({ a: h.p, b: q, t: h.t, h: hop });
          nh.push({ p: q, t: h.t + hop, dx: x / l, dy: y / l, dz: z / l });
        }
      });
      heads = nh;
    }
    if (E.length > 2) list.push({ E: E, end: E[E.length - 1].t + HOP * 2 + FADE });
  }
  function rgb(k, a) { return 'rgba(' + Math.round(G[0] + (B[0] - G[0]) * k) + ',' + Math.round(G[1] + (B[1] - G[1]) * k) + ',' + Math.round(G[2] + (B[2] - G[2]) * k) + ',' + a.toFixed(3) + ')'; }
  function dot(c, spr, x, y, w, a) { c.globalAlpha = Math.min(1, a); c.drawImage(spr, x - w / 2, y - w / 2, w, w); }

  /* calm: 1 — слой спокоен, 0 — его держит палец (там свои связи) */
  function draw(c, t, S, spr, calm, weak) {
    if (next === null) next = t + .3;
    if (t >= next) { if (calm > .6 && list.length < (weak ? 2 : 6)) think(t); next = t + (weak ? 1.3 : .35) + Math.random() * (weak ? 1 : .6); }
    if (!list.length) return;
    list = list.filter(function (m) { return t < m.end; });
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    var u = Math.max(.75, Math.min(1.15, S / 440));
    list.forEach(function (m) { m.E.forEach(function (e) {
      var q = (t - e.t) / e.h; if (q <= 0) return;
      var a = e.a, b = e.b, vis = Math.min(a.on, b.on) * calm; if (vis < .02) return;
      var fade = q < 1 ? 1 : Math.pow(Math.max(0, 1 - (t - e.t - e.h) / FADE), 1.6); if (fade < .01) return;
      var p = Math.min(1, q), hx = a.px + (b.px - a.px) * p, hy = a.py + (b.py - a.py) * p, k = (a.k + b.k) / 2;
      c.globalAlpha = 1;
      c.strokeStyle = rgb(k, .16 * fade * vis); c.lineWidth = 2.6 * u; // мягкий ореол нити
      c.beginPath(); c.moveTo(a.px, a.py); c.lineTo(hx, hy); c.stroke();
      c.strokeStyle = rgb(k, .72 * fade * vis); c.lineWidth = .7 * u;
      c.beginPath(); c.moveTo(a.px, a.py); c.lineTo(hx, hy); c.stroke();
      var s = spr[Math.round(k * (spr.length - 1))];
      if (q < 1) dot(c, s, hx, hy, 9 * u, vis);                         // бегущий импульс
      else dot(c, s, b.px, b.py, (5 + 7 * fade) * u, .95 * fade * vis);  // точка приняла мысль
      if (e === m.E[0]) dot(c, s, a.px, a.py, (5 + 7 * fade) * u, .95 * fade * vis);
    }); });
    c.restore();
  }

  /* Пальцы для пыли: сила и место каждого меняются плавно, без скачков.
     Координаты — в радиусах сферы R от центра, y вниз. */
  var F = []; for (var i = 0; i < 5; i++) F.push({ x: 0, y: 0, a: 0 });
  function fingers(pts, dt) {
    for (var i = 0; i < 5; i++) {
      var f = F[i], p = pts[i];
      if (p) { var s = f.a > .08 ? Math.min(1, dt * 9) : 1; f.x += (p[0] - f.x) * s; f.y += (p[1] - f.y) * s; }
      f.a += ((p ? 1 : 0) - f.a) * Math.min(1, dt * (p ? 2.6 : 1.3));
    }
    return F;
  }

  /* Слабый телефон: после вступления меряем плавность; если кадров заметно
     меньше 45 в секунду — мелкие точки плавно уходят, остаются прежние крупные.
     Телефон запоминается, и в следующий раз страница сразу открывается лёгкой. */
  var KEY = 'noo-light', known = false;
  try { known = Date.now() - (+localStorage.getItem(KEY) || 0) < 30 * 864e5; } catch (e) {}
  var ts = [], sum = 0, done = false, last = null, api = { draw: draw, fingers: fingers, weak: known, keep: known ? 0 : 1 };
  api.measure = function (now, dt) {
    if (!api.weak && !done) { // две секунды кадров; долгие паузы (вкладка спала) не считаем
      var gap = last === null ? 0 : now - last; last = now;
      if (gap > 0 && gap < 500) { ts.push(gap); sum += gap; }
      if (sum > 2000 && ts.length > 5) {
        done = true;
        var s = ts.sort(function (a, b) { return a - b; });
        if (s[s.length >> 1] > 22) { api.weak = true; try { localStorage.setItem(KEY, Date.now()); } catch (e) {} }
      }
    }
    api.keep += ((api.weak ? 0 : 1) - api.keep) * Math.min(1, dt * 1.2);
  };
  return api;
};
