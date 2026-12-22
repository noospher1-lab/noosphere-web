/* Слой мысли для сферы на главной: где и когда по облаку точек бежит мысль,
   отклик мелких точек на пальцы и подстройка под силу телефона.
   Линий нет: мысль — это свет, который проходит по самим точкам (planet.js).
   Общий файл для ru.html, uk.html, index.html. */
window.NooThoughts = function () {
  var N = 8, SPEED = .7, TRAIL = 3.2, slot = [], out = new Float32Array(N * 12), next = null, i;
  for (i = 0; i < N; i++) slot.push(null);
  function norm(a) { var l = Math.sqrt(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
  function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function put(m) { for (var j = 0; j < N; j++) if (!slot[j]) { slot[j] = m; return true; } return false; }
  /* Путь — дуга по сфере с лёгким изгибом: u — откуда, v — куда, w — вбок. */
  function path(u, v, t0, len) { return { u: u, v: v, w: cross(u, v), t0: t0, len: len, ph: Math.random() * 6.283 }; }
  function think(t, co, si) {
    var a = Math.random() * 6.283, z = .1 + Math.random() * .85, s = Math.sqrt(1 - z * z), X = s * Math.cos(a), Y = s * Math.sin(a);
    var u = [X * co + z * si, Y, -X * si + z * co]; // видимая сторона → координаты самих точек
    var v = norm(cross(u, norm([Math.random() - .5, Math.random() - .5, Math.random() - .5])));
    var m = path(u, v, t, .9 + Math.random() * 1.1);
    if (!put(m)) return;
    for (var k = 0, n = Math.random() < .75 ? (Math.random() < .4 ? 2 : 1) : 0; k < n; k++) { // мысль подхватывают
      var f = m.len * (.25 + .5 * Math.random()), c = Math.cos(f), d = Math.sin(f), o = .05 * (Math.sin(f * 3.7 + m.ph) - Math.sin(m.ph));
      var bu = norm([0, 1, 2].map(function (j) { return c * m.u[j] + d * m.v[j] + o * m.w[j]; }));
      var q = (.6 + .5 * Math.random()) * (k ? -1 : 1) * (m.ph > 3 ? 1 : -1);
      var tg = [0, 1, 2].map(function (j) { return (-d * m.u[j] + c * m.v[j]) * Math.cos(q) + m.w[j] * Math.sin(q); });
      put(path(bu, norm(cross(cross(bu, tg), bu)), t + f / SPEED, .5 + Math.random() * .6));
    }
  }
  function frame(t, co, si, on) {
    if (next === null) next = t + .4;
    if (on && t >= next) { think(t, co, si); next = t + .7 + Math.random() * .8; }
    for (var j = 0; j < N; j++) {
      var m = slot[j], o = j * 12;
      if (m && t > m.t0 + m.len / SPEED + TRAIL) m = slot[j] = null;
      if (!m) { out[o + 3] = -1; out[o + 7] = 0; continue; }
      out[o] = m.u[0]; out[o+1] = m.u[1]; out[o+2] = m.u[2]; out[o+3] = t - m.t0;
      out[o+4] = m.v[0]; out[o+5] = m.v[1]; out[o+6] = m.v[2]; out[o+7] = m.len;
      out[o+8] = m.w[0]; out[o+9] = m.w[1]; out[o+10] = m.w[2]; out[o+11] = m.ph;
    }
    return out;
  }

  /* Пальцы: сила и место каждого меняются плавно, без скачков.
     Координаты — в радиусах сферы R от центра, y вниз. */
  var F = []; for (i = 0; i < 5; i++) F.push({ x: 0, y: 0, a: 0 });
  function fingers(pts, dt) {
    for (var i = 0; i < 5; i++) {
      var f = F[i], p = pts[i];
      if (p) { var s = f.a > .08 ? Math.min(1, dt * 9) : 1; f.x += (p[0] - f.x) * s; f.y += (p[1] - f.y) * s; }
      f.a += ((p ? 1 : 0) - f.a) * Math.min(1, dt * (p ? 2.6 : 1.3));
    }
    return F;
  }

  /* Сила телефона. 0 — все мелкие точки, 1 — четверть, 2 — без них, только
     прежние крупные. После вступления меряем плавность по две секунды; если
     кадров заметно меньше 45 в секунду, спускаемся на ступень и меряем снова.
     Ступень запоминается на месяц, в следующий раз страница начинает с неё. */
  var KEY = 'noo-level', SHARE = [1, .25, 0], level = 0;
  try {
    var sv = (localStorage.getItem(KEY) || '').split(':');
    if (sv.length === 2 && Date.now() - sv[1] < 30 * 864e5) level = Math.min(2, Math.max(0, +sv[0] || 0));
    else if (navigator.deviceMemory && navigator.deviceMemory <= 3) level = 1; // мало памяти — начинаем осторожно
  } catch (e) {}
  var ts = [], sum = 0, done = false, last = null, skip = 0;
  var api = { frame: frame, fingers: fingers, level: level, weak: level === 2, keep: SHARE[level] };
  api.measure = function (now, dt) {
    if (!done && api.level < 2) {
      var gap = last === null ? 0 : now - last; last = now;
      if (skip > 0) skip -= gap; // ступень сменилась — даём успокоиться
      else if (gap > 0 && gap < 500) { ts.push(gap); sum += gap; } // долгие паузы (вкладка спала) не считаем
      if (sum > 2000 && ts.length > 5) {
        ts.sort(function (a, b) { return a - b; });
        if (ts[ts.length >> 1] > 22) {
          api.level++; api.weak = api.level === 2; ts = []; sum = 0; skip = 1500;
          try { localStorage.setItem(KEY, api.level + ':' + Date.now()); } catch (e) {}
        } else done = true;
      }
    }
    api.keep += (SHARE[api.level] - api.keep) * Math.min(1, dt * 1.6);
  };
  return api;
};

/* Слово NOOSPHERE из частиц. Берём настоящие буквы со страницы (шрифт, размер,
   место), набираем точки внутри них и отдаём видеочипу. Сам текст остаётся в
   разметке — для поиска, чтения вслух и слабых телефонов. */
window.NooWord = function (el, canvas) {
  var key = '', ready = false, checked = 0;
  if (document.fonts && document.fonts.load) document.fonts.load('400 40px Saira', 'NOSPHER').then(function () { ready = true; }, function () { ready = true; });
  else ready = true;
  /* возвращает новые данные, если буквы ещё не набраны или их место изменилось; иначе null */
  return function (now) {
    if (!ready || !el || now - checked < 400) return null;
    checked = now;
    var rc = canvas.getBoundingClientRect(), sp = el.children, r0 = sp[0].getBoundingClientRect();
    var fs = parseFloat(getComputedStyle(el).fontSize), k = [rc.width, fs, r0.left - rc.left, r0.top - rc.top].map(Math.round).join();
    if (!rc.width || k === key) return null;
    key = k;
    var q = Math.min(4, 2200 / rc.width), w = Math.round(rc.width * q), top = r0.top - rc.top - fs * .3, h = Math.round(fs * 2 * q);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true }), i;
    g.font = '400 ' + fs * q + 'px Saira, sans-serif'; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    var asc = g.measureText('N').fontBoundingBoxAscent || fs * q;
    for (i = 0; i < sp.length; i++) { var b = sp[i].getBoundingClientRect(); g.fillText(sp[i].textContent.toUpperCase(), (b.left - rc.left) * q, (b.top - rc.top - top) * q + asc); }
    var d = g.getImageData(0, 0, w, h).data, pix = [];
    for (i = 0; i < w * h; i++) if (d[i * 4 + 3] > 140) pix.push(i);
    if (!pix.length) return null;
    var N = Math.min(26000, Math.round(pix.length / (q * q) * 5.4)); // густота одинаковая на любом экране
    var D = new Float32Array(N * 6), R = rc.width * .47;
    for (i = 0; i < N; i++) {
      var p = pix[Math.random() * pix.length | 0];
      D.set([((p % w + Math.random()) / q - rc.width / 2) / R, (((p / w | 0) + Math.random()) / q + top - rc.height / 2) / R, Math.random(), Math.random(), Math.random() * 6.283, Math.random()], i * 6);
    }
    return D;
  };
};
