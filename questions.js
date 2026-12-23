/* Вопросы под сферой. Живая тёмная дымка: слова проступают из неё, а уходя,
   вытягиваются струями и растворяются. Ведёшь пальцем вправо или нажимаешь —
   следующий вопрос, влево — предыдущий; мышка над текстом — пауза.
   Сами вопросы лежат в разметке списком (.asks li) — для поиска и чтения вслух.
   Дым рисует видеочип (smoke ниже). Нет WebGL, слабый телефон или «меньше
   анимации» — буквы просто проступают из темноты (стили .asks .now i). */
(function () {
  var box = document.querySelector('.asks'); if (!box) return;
  var Q = [].map.call(box.querySelectorAll('li'), function (e) { return e.textContent.trim(); }); if (!Q.length) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fx = null, IN = 2300, HOLD = 3200, OUT = 2000, idx = 0, cur = null, timer = null, hover = false, seen = true, began = false;
  box.classList.add('live');

  /* ---- дым ---- */
  var FS = [
  '#ifdef GL_FRAGMENT_PRECISION_HIGH','precision highp float;','#else','precision mediump float;','#endif',
  'uniform sampler2D T;uniform vec2 S;uniform vec4 B;uniform float t,k,o,sd,dp,a;', // S — размер в css-px, B — поле текста, k — сколько слова видно, o — уходит
  'float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*17.);}',
  'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
  'float fb(vec2 p){float s=0.,w=.5;for(int i=0;i<4;i++){s+=w*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;w*=.5;}return s;}',
  'float tx(vec2 p){return texture2D(T,clamp(p/S,0.,1.)).r;}',
  'void main(){',
  ' vec2 p=vec2(gl_FragCoord.x,S.y*dp-gl_FragCoord.y)/dp;',
  ' vec2 q=p*.0105;vec2 w=vec2(fb(q+vec2(0.,t*.13)),fb(q+vec2(5.2,1.3)-vec2(t*.10,0.)))-.47;',            // медленное течение
  ' float f1=fb(p*vec2(.017,.012)+w*3.4+vec2(0.,t*.16));',
  ' float rg=1.-abs(2.*fb(p*vec2(.026,.016)+w*4.6+vec2(t*.05,t*.21))-1.);rg=pow(rg,5.);',                 // жилы, щупальца
  // где слово уже есть, а где ещё тьма: граница рваная и движется вместе с дымом
  ' float th=fb(p*.022+w*1.6+3.7)*.75+(p.x-B.x)/max(B.z-B.x,1.)*.32;',
  ' float l=smoothstep(th-.10,th+.24,k*1.42-.06),u=1.-l;',
  // вытягивание: слово тянется вдоль течения длинными струями
  ' vec2 dr=normalize(w*2.6+vec2(sd*1.5,-.9))*mix(-1.,1.,o);float acc=0.,ww=0.,jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);',
  ' for(int i=0;i<18;i++){float z=(float(i)+jt)/18.;vec2 d=dr*z*z*(16.+92.*u)*u+w*z*44.*u;float g=1.-z*.8;acc+=tx(p-d)*g;ww+=g;}',
  ' acc/=ww;float body=tx(p-w*26.*u*u)*l;',
  ' float str=acc*u*smoothstep(0.,.35,k+.25*o)*(.55+1.9*rg);',
  // облако дыма вокруг слова
  ' vec2 c=(B.xy+B.zw)*.5,r=(B.zw-B.xy)*.5+vec2(70.,46.);vec2 e=(p-c+w*vec2(90.,70.))/r;float env=exp(-dot(e,e)*1.35);',
  ' float act=.42+.58*(1.-smoothstep(.55,1.,k));',
  ' float den=env*act*smoothstep(.28,.78,f1+.22*rg);',
  ' vec3 st=vec3(.30,.36,.46);',                                                                       // холодная сталь, едва видная
  ' vec3 col=st*(den*.10+den*rg*.42);',
  ' col+=vec3(.46,.53,.63)*str*1.45;',
  ' float veil=1.-.30*smoothstep(.45,.9,f1)*smoothstep(.2,.8,rg+.25);',                                 // тень дыма скользит по буквам
  ' col=mix(col,vec3(.93,.955,.985)*veil,body);',
  ' float al=max(max(den*.88,body),min(1.,str*1.3));',
  ' vec2 ed=min(p,S-p);float m=smoothstep(0.,34.,ed.x)*smoothstep(0.,34.,ed.y)*a;gl_FragColor=vec4(col*m,al*m);}'
  ].join('\n');
  function smoke() {
    var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    function sh(ty, src) { var x = gl.createShader(ty); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(x)); return null; } return x; }
    var v = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return null;
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    var A = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(A); gl.vertexAttribPointer(A, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['S','B','t','k','o','sd','dp','a'].forEach(function (x) { U[x] = gl.getUniformLocation(pr, x); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    cv.setAttribute('aria-hidden', 'true'); box.insertBefore(cv, box.firstChild);
    var W, H, X0, dp, TOP = 78, BOT = 62, tc = document.createElement('canvas'), txt = null, st = { k: 0, o: 0, sd: 0, v: 0, a: 0, B: [0, 0, 1, 1] }, last = null, raf = null, slow = [];
    function fit() {
      var bw = box.clientWidth; W = Math.min(bw + 40, 760); X0 = getComputedStyle(box).textAlign === 'left' ? -20 : (bw - W) / 2; H = box.clientHeight + TOP + BOT; dp = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dp); cv.height = Math.round(H * dp); cv.style.cssText = 'left:' + X0 + 'px;top:' + -TOP + 'px;width:' + W + 'px;height:' + H + 'px';
      if (txt) put(txt);
    }
    function put(s) { // буквы — ровно там, где их поставила бы вёрстка
      txt = s; var p = build(s); p.className = 'probe'; p.style.transform = 'none'; box.appendChild(p); var y0 = (box.clientHeight - p.offsetHeight) / 2;
      var q = Math.min(3, Math.max(2, window.devicePixelRatio || 1)); tc.width = Math.round(W * q); tc.height = Math.round(H * q); var g = tc.getContext('2d'), cs = getComputedStyle(box);
      g.fillStyle = '#000'; g.fillRect(0, 0, tc.width, tc.height); g.scale(q, q); g.fillStyle = '#fff'; g.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; g.textBaseline = 'middle';
      var b = [1e9, 1e9, 0, 0], pt = box.clientHeight / 2; [].forEach.call(p.children, function (w) { var x = w.offsetLeft - X0, y = w.offsetTop + y0 + TOP + w.offsetHeight / 2; g.fillText(w.textContent, x, y); b = [Math.min(b[0], x), Math.min(b[1], y - 14), Math.max(b[2], x + w.offsetWidth), Math.max(b[3], y + 14)]; });
      p.remove(); st.B = b; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, tc);
    }
    function frame(ms) {
      raf = null; if (!seen || document.hidden || dead) { last = null; return; }
      var gap = last === null ? 0 : ms - last, dt = Math.min(.05, gap / 1000); last = ms;
      st.k = Math.min(1, Math.max(0, st.k + st.v * dt)); st.a = Math.min(1, st.a + dt / 1.6);
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.S, W, H); gl.uniform4f(U.B, st.B[0], st.B[1], st.B[2], st.B[3]);
      gl.uniform1f(U.t, ms / 1000 % 1000); gl.uniform1f(U.k, st.k); gl.uniform1f(U.o, st.o); gl.uniform1f(U.sd, st.sd); gl.uniform1f(U.dp, dp); gl.uniform1f(U.a, st.a);
      gl.drawArrays(gl.TRIANGLES, 0, 3); raf = requestAnimationFrame(frame);
    }
    var dead = false; cv.addEventListener('webglcontextlost', function () { dead = true; cv.remove(); fx = null; if (began) go(0, 0); });
    fit();
    return {
      wake: function () { if (!raf) { last = null; raf = requestAnimationFrame(frame); } }, fit: fit,
      show: function (s, side) { put(s); st.k = 0; st.o = 0; st.sd = -side; st.v = 1 / (IN / 1000); this.wake(); },
      hide: function (side, fast) { st.o = 1; st.sd = side; st.v = -1 / ((fast ? 750 : OUT) / 1000); },
      drop: function () { dead = true; cv.remove(); }
    };
  }
  function build(t) {
    var p = document.createElement('p'), n = t.length, k = 0; p.setAttribute('aria-hidden', 'true');
    t.split(' ').forEach(function (w, j) {
      if (j) p.appendChild(document.createTextNode(' '));
      var b = document.createElement('b');
      w.split('').forEach(function (c) {
        var i = document.createElement('i'), u = k++ / n; i.textContent = c;
        // слева направо, но неровно: будто свет находит буквы в темноте
        i.style.setProperty('--d', Math.round((u * .55 + Math.random() * .45) * (IN - 1000)) + 'ms');
        i.style.setProperty('--o', Math.round((u * .4 + Math.random() * .6) * (OUT - 800)) + 'ms');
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
    if (weak() && fx) { fx.drop(); fx = null; }
    if (fx) { fx.show(Q[idx], side || 0); clearTimeout(timer); timer = setTimeout(next, IN + HOLD); return; }
    var p = build(Q[idx]); p.style.setProperty('--x', -(side || 0) * 16 + 'px'); box.appendChild(p); cur = p;
    p.offsetWidth; p.className = 'now';
    clearTimeout(timer); if (!still) timer = setTimeout(next, IN + HOLD);
  }
  function next() { if (hover || !seen || document.hidden) { timer = setTimeout(next, 500); return; } go(1, 0); }
  function go(step, side) {
    clearTimeout(timer); idx = (idx + step + Q.length) % Q.length;
    if (fx) { fx.hide(side, !!side); timer = setTimeout(function () { show(side); }, side ? 780 : OUT + 150); return; }
    var p = cur; cur = null;
    if (p) { p.style.setProperty('--x', side * 16 + 'px'); p.className = 'gone'; setTimeout(function () { p.remove(); }, still ? 0 : OUT + 100); }
    timer = setTimeout(function () { show(side); }, still ? 0 : side ? 450 : OUT * .8);
  }

  function weak() { try { return (localStorage.getItem('noo-level') || '')[0] === '2'; } catch (e) { return false; } }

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
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen && fx) fx.wake(); }).observe(box);
  window.addEventListener('resize', function () { room(); if (fx) fx.fit(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && fx) fx.wake(); });
  room(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(room);

  /* первый вопрос — когда главная даст знак, что сфера собралась (класс lit) */
  var root = document.documentElement, t = Date.now();
  (function wait() {
    if (root.classList.contains('lit') || Date.now() - t > 8000) { began = true; room(); if (!still && !weak()) fx = smoke(); show(0); } else setTimeout(wait, 80);
  })();
})();
