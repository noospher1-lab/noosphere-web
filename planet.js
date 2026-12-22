/* Планета и корона для сферы на главной — WebGL-слой под холстом с точками.
   Ночная Земля: настоящие материки, огни городов по их населению, облака,
   атмосфера, тонкий рассвет по краю. Солнце стоит за планетой; лучей нет.
   Если WebGL недоступен, NooPlanet вернёт null, и главная рисует планету
   по-старому, на обычном холсте.
   Данные earth.webp (сверху суша, снизу огни): Natural Earth (public domain),
   GeoNames (CC BY 4.0, geonames.org). */
window.NooPlanet = function (canvas, onReady) {
  var opt = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' };
  var gl = canvas.getContext('webgl', opt);
  if (!gl) return null;
  var VS = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';
  var FS = [
  '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
  'varying vec2 v;uniform sampler2D T;uniform float uRot,uTime,uGlow,uPl,uPx,uK;',
  'const vec3 GOLD=vec3(1.,.80,.50),BLUE=vec3(.36,.60,1.);',
  'float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
  'float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
  ' return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),',
  ' mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}',
  'float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+3.1;a*=.5;}return s;}',
  'void main(){',
  ' vec2 p=v/uK;float r=length(p);vec3 col=vec3(0.);float al=0.;',
  ' float side=smoothstep(-.9,.9,p.x/max(r,.001));',          // 0 слева, 1 справа
  // --- снаружи: атмосфера у самого края, затем спадающая корона
  ' if(r>1.-uPx){',
  '  float d=max(r-1.,0.);vec3 tint=mix(BLUE,GOLD,side);',
  '  float fade=smoothstep(1./uK,1.25,r);',                     // к краю холста — ровно ноль
  '  float wob=.82+.36*fbm(vec3(p/r*1.6,uTime*.03));',         // корона чуть дышит, без лучей
  '  vec3 c=mix(tint,vec3(1.,.97,.9),.75)*exp(-d*46.)*1.05;',
  '  c+=tint*exp(-d*7.)*.55*wob;',
  '  c+=mix(BLUE*.75,GOLD*.8,side)*exp(-d*2.5)*.30*wob*fade;',
  '  col+=c*uGlow;',
  ' }',
  // --- планета
  ' float disc=1.-smoothstep(1.-uPx,1.+uPx,r);',
  ' if(disc>0.){',
  '  vec2 q=p/max(1.,r+.0005);float z=sqrt(max(0.,1.-dot(q,q)));vec3 N=vec3(q,z);',
  '  vec3 m=N;float a=-.30,ca=cos(a),sa=sin(a);m.xy=vec2(ca*m.x-sa*m.y,sa*m.x+ca*m.y);', // наклон оси
  '  float b=.52,cb=cos(b),sb=sin(b);m.yz=vec2(cb*m.y+sb*m.z,-sb*m.y+cb*m.z);',           // взгляд с севера
  '  float lon=atan(m.x,m.z)+uRot,lat=asin(clamp(m.y,-1.,1.));',
  '  vec2 uv=vec2(fract(lon/6.2831853+.5),clamp(.5-lat/3.1415927,.002,.998)*.5);',
  '  float land=texture2D(T,uv).r,city=texture2D(T,uv+vec2(0.,.5)).r;',
  '  float cr=cos(uRot),sr=sin(uRot);vec3 g=vec3(m.x*cr+m.z*sr,m.y,m.z*cr-m.x*sr);',      // точка, прибитая к земле
  '  float rel=fbm(g*7.);',
  '  float cl=smoothstep(.50,.78,fbm(g*vec3(2.6,4.2,2.6)+vec3(uTime*.006,0.,0.)+.7*fbm(g*3.)));',
  '  vec3 sea=vec3(.010,.020,.050),gr=vec3(.034,.050,.088)*(.55+.95*rel);',
  '  vec3 base=mix(sea,gr,land);base=mix(base,vec3(.085,.110,.165),cl*.55);',
  '  float moon=.55+.75*max(0.,dot(N,normalize(vec3(-.45,.5,.75))));vec3 c=base*moon;',
  // рассвет: солнце сзади-справа, холодный отсвет сзади-слева
  '  float d1=dot(N,normalize(vec3(.80,.36,-.62))),d2=dot(N,normalize(vec3(-.86,-.20,-.46)));',
  '  float day=smoothstep(-.04,.62,d1),cold=smoothstep(.0,.6,d2);',
  '  vec3 alb=mix(vec3(.05,.11,.22),vec3(.36,.29,.20)*(.15+1.5*rel*rel),land);alb=mix(alb,vec3(.95),cl*.9);',
  '  c+=alb*vec3(1.,.80,.56)*day*2.1+alb*vec3(.45,.66,1.)*cold*.8;',
  '  float tw=.88+.12*sin(uTime*1.7+h(floor(g*60.))*40.);',
  '  c+=(vec3(1.,.70,.34)*city*.95+vec3(1.,.92,.74)*city*city*.9)*(1.-cl*.65)*(1.-day)*tw*smoothstep(.02,.35,z);',
  '  float fr=pow(1.-z,3.2);c+=mix(BLUE,GOLD,side)*fr*.75+vec3(1.,.97,.9)*pow(1.-z,11.)*.55;',
  '  c*=mix(.35,1.,uGlow);',
  '  col=mix(col,c*uPl,disc);al=disc*uPl;',
  ' }',
  ' col=1.-exp(-col*1.25);',
  ' col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*step(.004,col.b+col.r);', // без ступеней на градиенте
  ' gl_FragColor=vec4(max(col,0.),al);}'
  ].join('\n');
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn(gl.getShaderInfoLog(s)), null); }
  var U, api = { ready: false, failed: false }, img = new Image();
  function init() {
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return false;
    var pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['uRot','uTime','uGlow','uPl','uPx','uK'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return true;
  }
  img.onload = function () { if (init()) api.ready = true; else api.failed = true; if (onReady) onReady(); };
  img.onerror = function () { api.failed = true; if (onReady) onReady(); };
  img.src = '/earth.webp';
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); api.ready = false; api.failed = true; });
  canvas.addEventListener('webglcontextrestored', function () { api.ready = init(); api.failed = !api.ready; });
  /* k — радиус планеты в долях половины холста; rot — долгота, обращённая к зрителю */
  api.draw = function (px, t, rot, glow, pl, k) {
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    gl.viewport(0, 0, px, px);
    gl.uniform1f(U.uRot, rot); gl.uniform1f(U.uTime, t % 3600); gl.uniform1f(U.uGlow, glow);
    gl.uniform1f(U.uPl, pl); gl.uniform1f(U.uPx, 2 / (px * k)); gl.uniform1f(U.uK, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /* Места для точек вступления: n городов (ярче — чаще) на видимой стороне и
     rim точек по краю планеты. */
  api.seeds = function (n, rim) {
    var out = [], c = document.createElement('canvas'), w = 512, h = 256, i, d;
    try {
      c.width = w; c.height = h; var g = c.getContext('2d');
      g.drawImage(img, 0, img.naturalHeight / 2, img.naturalWidth, img.naturalHeight / 2, 0, 0, w, h);
      d = g.getImageData(0, 0, w, h).data;
      for (i = 0; i < n * 400 && out.length < n; i++) {
        var x = Math.random() * w, y = Math.random() * h;
        if (d[((y | 0) * w + (x | 0)) * 4] / 255 < .12 + Math.random() * .8) continue;
        var q = { lon: (x / w - .5) * 6.2831853, lat: (.5 - y / h) * 3.1415927, d: Math.random(), sz: .6 + Math.random() * .5 };
        if (api.project(q, .42).z > .05) out.push(q);
      }
    } catch (e) {}
    for (i = 0; i < rim; i++) out.push({ rim: true, a: Math.random() * 6.2831853, d: Math.random(), sz: .6 + Math.random() * .5 });
    return out;
  };
  /* Та же проекция, что в шейдере: x вправо, y вниз, в радиусах планеты. */
  var ca = Math.cos(-.30), sa = Math.sin(-.30), cb = Math.cos(.52), sb = Math.sin(.52);
  api.project = function (q, rot) {
    if (q.rim) return { x: Math.cos(q.a), y: Math.sin(q.a), z: 0 };
    var cl = Math.cos(q.lat), mx = cl * Math.sin(q.lon - rot), my = Math.sin(q.lat), mz = cl * Math.cos(q.lon - rot);
    var y = cb * my - sb * mz, z = sb * my + cb * mz;
    return { x: ca * mx + sa * y, y: -(-sa * mx + ca * y), z: z };
  };
  return api;
};
