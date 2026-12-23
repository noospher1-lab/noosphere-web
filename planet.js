/* Планета и корона для сферы на главной — WebGL-слой под холстом с точками.
   Ночная Земля: настоящие материки, огни городов по их населению, облака,
   атмосфера, тонкий рассвет по краю. Солнце стоит за планетой; лучей нет.
   Если WebGL недоступен, NooPlanet вернёт null, и главная рисует планету
   по-старому, на обычном холсте.
   Карты: earth.webp — лёгкая, для вступления и слабых телефонов (сверху суша,
   снизу огни; Natural Earth — public domain, GeoNames — CC BY 4.0, geonames.org).
   Подробные догружаются следом и плавно её сменяют: earth-day.webp — спутниковый
   снимок NASA Blue Marble, earth-data.webp — сверху ночные огни NASA, снизу суша
   и рельеф (снимки NASA — public domain; взяты из пакета three-globe, MIT). */
window.NooPlanet = function (canvas, onReady) {
  var opt = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' };
  var gl = canvas.getContext('webgl', opt);
  if (!gl) return null;
  var VS = 'attribute vec2 a;uniform vec4 uQ;varying vec2 v;void main(){v=a;gl_Position=vec4(a*uQ.xy+uQ.zw,0.,1.);}'; // uQ — где на холсте квадрат сферы
  var FS = [
  '#ifdef GL_OES_standard_derivatives', '#extension GL_OES_standard_derivatives : enable', '#endif',
  '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
  'varying vec2 v;uniform sampler2D T,D,H;uniform float uHD,uRot,uTime,uGlow,uPl,uPx,uK;',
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
  '  float rel=uHD<1.?fbm(g*7.):.5;',
  '  float cl=smoothstep(.50,.78,fbm(g*vec3(2.6,4.2,2.6)+vec3(uTime*.006,0.,0.)+.7*fbm(g*3.)));',
  '  if(uHD>0.)cl*=mix(1.,.55+.9*fbm(g*13.+uTime*.004),uHD);',
  // подробная карта: шов на 180-м меридиане прячем выбором развёртки
  '  vec3 dc=vec3(0.);float hs=1.,hl=0.;',
  '  if(uHD>0.){float ua=fract(lon/6.2831853+.5),ub=fract(lon/6.2831853)+.5,vv=clamp(.5-lat/3.1415927,.002,.998),us=ua;',
  '\n#ifdef GL_OES_standard_derivatives\n   if(fwidth(ub)<fwidth(ua)-.0005)us=ub;\n#endif\n',
  '   vec2 w=vec2(us,vv);dc=texture2D(D,w).rgb;dc*=dc*.45+dc*dc*.75+.12;',
  '   float ha=texture2D(H,vec2(us,vv*.5+.5)).r,hx=texture2D(H,vec2(us+.0007,vv*.5+.5)).r,hy=texture2D(H,vec2(us,vv*.5+.4993)).r;',
  '   land=mix(land,smoothstep(.08,.2,ha),uHD);hs=clamp(1.+(ha-hx)*5.+(hy-ha)*-4.,.35,1.9);hs=mix(1.,hs,step(.24,min(ha,min(hx,hy))));',
  '   hl=texture2D(H,vec2(us,vv*.5)).r;}',
  '  vec3 sea=vec3(.010,.020,.050),gr=vec3(.034,.050,.088)*(.55+.95*rel);',
  '  if(uHD>0.){float lu=dot(dc,vec3(.3,.55,.15));gr=mix(gr,(vec3(.012,.018,.036)+mix(vec3(lu),dc,.4)*vec3(.17,.21,.33))*hs,uHD);sea=mix(sea,vec3(.007,.015,.038)+dc*vec3(.08,.11,.12),uHD);}',
  '  vec3 base=mix(sea,gr,land);base=mix(base,vec3(.085,.110,.165),cl*.55);',
  '  float moon=.55+.75*max(0.,dot(N,normalize(vec3(-.45,.5,.75))));vec3 c=base*moon;',
  // рассвет: солнце сзади-справа, холодный отсвет сзади-слева
  '  float d1=dot(N,normalize(vec3(.80,.36,-.62))),d2=dot(N,normalize(vec3(-.86,-.20,-.46)));',
  '  float day=smoothstep(-.04,.62,d1),cold=smoothstep(.0,.6,d2);',
  '  vec3 alb=mix(vec3(.05,.11,.22),vec3(.36,.29,.20)*(.15+1.5*rel*rel),land);alb=mix(alb,dc*vec3(1.15,1.05,1.)*hs+vec3(.02,.035,.06),uHD);alb=mix(alb,vec3(.95),cl*.9);',
  '  c+=alb*vec3(1.,.80,.56)*day*2.1+alb*vec3(.45,.66,1.)*cold*.8;',
  '  float tw=.88+.12*sin(uTime*1.7+h(floor(g*60.))*40.);',
  '  city=mix(city,hl,uHD);',
  '  c+=(vec3(1.,.70,.34)*city*.95+vec3(1.,.92,.74)*city*city*.9)*(1.-cl*.65)*(1.-day)*tw*smoothstep(.02,.35,z);',
  '  float fr=pow(1.-z,3.2);c+=mix(BLUE,GOLD,side)*fr*.75+vec3(1.,.97,.9)*pow(1.-z,11.)*.55;',
  '  c*=mix(.35,1.,uGlow);',
  '  col=mix(col,c*uPl,disc);al=disc*uPl;',
  ' }',
  ' col=1.-exp(-col*1.25);',
  ' col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*step(.004,col.b+col.r);', // без ступеней на градиенте
  ' gl_FragColor=vec4(max(col,0.),al);}'
  ].join('\n');
  /* Пыль мысли: сто тысяч мелких точек рисует видеочип. Вращение, прилёт, отклик
     на пальцы — та же математика, что у крупных точек на главной; единица
     длины — радиус сферы R, радиус планеты в ней .4. */
  var DUST = 97000, dustBuf = null, dustOn = false;
  var DVS = [
  'precision highp float;attribute vec4 p;attribute vec2 q;varying vec4 c;varying float big;',
  'uniform vec2 uA,uTilt;uniform vec4 uV;uniform float uB,uT,uFar,uHide,uKeep,uDpr,uTw;uniform vec3 uF[5];uniform vec4 uM[24];uniform float uCalm;',
  'void main(){',
  ' float r=length(p.xyz);vec3 w=vec3(p.x*uA.x-p.z*uA.y,p.y,p.x*uA.y+p.z*uA.x);float dz=(w.z/r+1.)*.5;vec2 s=w.xy;',
  ' float e=clamp((uT-.2-p.w*1.3)/2.4,0.,1.),f=1.-pow(1.-e,3.);s+=normalize(s+1e-5)*uFar*(1.-f);',
  ' s+=uTilt*.149*(.25+.75*dz);',
  ' vec2 at=vec2(0.);float ws=0.,am=0.;',                      // к какому пальцу тянется
  ' for(int i=0;i<5;i++){vec3 F=uF[i];vec2 d=s-F.xy;float k=F.z*exp(-dot(d,d)*14.)+F.z*1e-4;at+=F.xy*k;ws+=k;am=max(am,F.z);}',
  ' float g=0.;if(am>.002){at/=max(ws,1e-6);vec2 d=s-at;float l=length(d)+1e-4;',
  '  float m=l/.8;m*=m;g=am/(1.+m*m)*(.35+.65*dz);s=mix(s,at+d/l*(.16*(.2+1.5*q.x)+l*.12),g);}', // затухает плавно: у притяжения нет края,
  // мысль: свет бежит по дуге, точки вспыхивают, когда он проходит, и гаснут
  ' vec3 n=p.xyz/r;float L=0.;',
  ' for(int i=0;i<8;i++){vec4 A=uM[i*3],B=uM[i*3+1],C=uM[i*3+2];if(A.w<0.)continue;',
  '  float ph=atan(dot(n,B.xyz),dot(n,A.xyz));if(ph<0.||ph>B.w)continue;',
  '  float o=dot(n,C.xyz)-.05*(sin(ph*3.7+C.w)-sin(C.w)),sg=q.x>.955?.034:.019+.08*q.x*q.x*q.x*q.x*q.x,age=A.w-ph/.7;',
  '  if(age>0.)L+=exp(-o*o/(sg*sg))*(1.25*exp(-age*1.0)+.7*exp(-age*age*14.))*(1.-smoothstep(B.w*.75,B.w,ph));}',
  ' L=min(L,1.9)*uCalm*(1.-smoothstep(.50,.66,r));',
  ' float a=.62*(.14+.42*dz)*(.25+.75*f)*(.45+.55*q.x)*(.8+.2*sin(uTw*(.6+q.x)+p.w*40.));',
  ' float in_=step(length(s),.4);a*=1.-in_*(w.z<0.?uHide*(1.-smoothstep(.02,.2,g)):.72*uHide*(1.-g));',
  ' a+=L*(.35+.55*dz)*(.4+.6*q.x)*(1.-in_*(w.z<0.?uHide:0.));',
  ' a*=1.+.5*g;a*=1.-smoothstep(uKeep-.04,uKeep,q.y);',
  ' vec2 v=abs(s*.94);float ed=(1.-smoothstep(.86,1.,v.x))*(1.-smoothstep(.86,1.,v.y));', // у края холста — в ноль
  // в полёте холст шире: пыль проступает из темноты по мере приближения, по кругу, прямых краёв нет
  ' if(uB>0.)ed=mix((1.-smoothstep(1.,uB,length(s)))*smoothstep(0.,.12,e),ed,smoothstep(.98,1.,f));a*=ed;',
  ' big=step(.955,q.x)*min(1.,L);a=mix(min(a,.8),a*.085,big);', // каждая двадцатая — широкое мягкое сияние
  ' float k=smoothstep(0.,1.,clamp(w.x/r*.9+.5,0.,1.));',
  ' c=vec4(mix(mix(vec3(1.,.88,.66),vec3(.50,.70,1.),k),vec3(1.,.93,.78),min(.3,L*.2)),a);',
  ' gl_Position=a<.004?vec4(2.,2.,2.,1.):vec4(s*uV.xy+uV.zw,0.,1.);gl_PointSize=max(1.,uDpr*(.55+.6*q.x*q.x*q.x)*(1.+.22*min(1.4,L))+uDpr*13.*big);}'
  ].join('\n');
  var DFS = 'precision mediump float;varying vec4 c;varying float big;void main(){float d=length(gl_PointCoord-.5)*2.,g=max(0.,1.-d);gl_FragColor=vec4(c.rgb*c.a*mix(1.-smoothstep(.35,1.,d),g*g*1.6,min(1.,big*3.)),0.);}';
  /* Пыль лежит не ровно, а лёгкими потоками — как облака или птичьи стаи. */
  function dustData() {
    var D = new Float32Array(DUST * 6), n = 0;
    while (n < DUST) {
      var u = Math.random() * 2 - 1, a = Math.random() * 6.2831853, s = Math.sqrt(1 - u * u), x = s * Math.cos(a), y = u, z = s * Math.sin(a);
      var w = Math.sin(5 * x + 3 * Math.sin(3 * y + 1) + 2 * z) + Math.sin(6 * y - 4 * z + 2 * Math.sin(4 * x)) + Math.sin(7 * z + 3 * x * y + 2);
      if (Math.random() > .26 + .74 / (1 + Math.exp(-3 * w))) continue;
      var r = Math.random() < .86 ? .412 + .34 * Math.pow(Math.random(), 1.8) : .6 + .4 * Math.pow(Math.random(), 1.5);
      D.set([x * r, y * r, z * r, Math.random(), Math.random(), n / DUST], n * 6); n++;
    }
    return D;
  }
  /* Буквы из частиц: летят в одной волне со всеми и садятся сразу на место, мерцают, по слову пробегает
     золотисто-голубой перелив; под пальцем расступаются и сходятся обратно. */
  var WVS = [
  'precision highp float;attribute vec4 p;attribute vec2 q;varying vec4 c;varying float big;',
  'uniform vec4 uV;uniform float uB,uT,uFar,uDpr,uTw,uA,uShade;uniform vec3 uF[5];',
  'void main(){',
  ' float e=clamp((uT-.2-p.z*1.3)/2.4,0.,1.),f=1.-pow(1.-e,3.);',
  ' vec2 s=p.xy+vec2(cos(q.x),sin(q.x))*uFar*(1.-f);',
  ' float sw=mod(uTw,5.5)/2.1*3.4-1.7,d=p.x+p.y*.35-sw,gl=exp(-d*d*22.),bl=exp(-(d+.22)*(d+.22)*16.);',        // золото впереди, голубой следом
  ' s+=vec2(sin(uTw*(.7+p.z)+q.x),cos(uTw*(.6+p.w)+q.x*2.))*(.0008+.005*gl*p.w);',
  ' for(int i=0;i<5;i++){vec2 v=s-uF[i].xy;float l2=dot(v,v);s+=v*uF[i].z*(.25+p.w)*.9*exp(-l2*26.);}',
  ' float tw=.72+.28*sin(uTw*(1.+2.5*p.w)+q.x*3.);',
  ' vec3 b=mix(vec3(1.,.93,.80),vec3(.66,.80,1.),smoothstep(.15,.85,abs(p.x)));',
  ' b=mix(b,vec3(1.,.70,.28),min(1.,gl*1.1));b=mix(b,vec3(.28,.55,1.),min(1.,bl*.9)*(1.-gl));',
  ' float a=(.36+.62*p.w)*tw*(1.+1.1*gl+.6*bl)*(.25+.75*f)*uA;',
  ' big=0.;float z=uDpr*(.62+.5*p.w*p.w*p.w+.35*gl*p.w);',
  ' if(uShade>.5){a=.034*smoothstep(.97,1.,f)*uA;z=uDpr*10.;big=1.;}',     // мягкая тень под севшими буквами, чтобы читались поверх огней
  ' c=vec4(b,min(1.,a));vec2 ed=1.-smoothstep(.86,1.,abs(s*.94));float fa=uB>0.?(1.-smoothstep(1.,uB,length(s)))*smoothstep(0.,.12,e):ed.x*ed.y;c.a*=mix(fa,1.,step(.999,f));gl_Position=c.a<.004?vec4(2.,2.,2.,1.):vec4(s*uV.xy+uV.zw,0.,1.);gl_PointSize=max(1.2,z);}'
  ].join('\n');
  var WFS = 'precision mediump float;uniform mediump float uSh;varying vec4 c;varying float big;void main(){float d=length(gl_PointCoord-.5)*2.,g=max(0.,1.-d);float k=c.a*mix(1.-smoothstep(.45,1.,d),g,big);gl_FragColor=vec4(c.rgb*k*(1.-uSh),k*uSh);}';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn(gl.getShaderInfoLog(s)), null); }
  var wprog = null, WU, wP, wQ, wordBuf = null, wordN = 0, wordData = null, api_hd, U, prog, triBuf, dprog = null, DU, pA_, dP, dQ, api = { ready: false, failed: false }, img = new Image();
  function tex(unit, im, fmt, mip) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, im);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var an = mip && gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); // край планеты без мыла
  }
  /* Подробные карты: грузим, когда лёгкая уже показана, меняем плавно. */
  var hdImg = null, hdOn = false, hdMix = 0, hdAsk = false, hdT = null, hdFail = false;
  function upHD() { tex(1, hdImg[0], gl.RGB, true); tex(2, hdImg[1], gl.LUMINANCE, true); hdOn = true; }
  api_hd = function () {
    if (hdAsk) return; hdAsk = true;
    var n = 0, a = new Image(), b = new Image();
    function ok() { if (++n === 2) { hdImg = [a, b]; if (onReady) onReady(); } }
    [a, b].forEach(function (i) { i.onload = function () { i.decode ? i.decode().then(ok, ok) : ok(); }; i.onerror = function () { hdFail = true; }; });
    a.src = '/earth-day.webp'; b.src = '/earth-data.webp';
  };
  /* До вступления: качаем подробные карты сразу и отдаём их видеочипу, чтобы
     Земля проступила уже с океанами. true — готово. Не успели — вступление
     идёт на лёгкой карте, подробная плавно сменит её потом. */
  api.prime = function () {
    api_hd();
    if (api.ready && hdImg && !hdOn) { upHD(); hdMix = 1; }
    return hdOn || hdFail;
  };
  function init() {
    gl.getExtension('OES_standard_derivatives');
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return false;
    var pr = prog = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    triBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    pA_ = gl.getAttribLocation(pr, 'a');
    U = {}; ['uQ','uRot','uTime','uGlow','uPl','uPx','uK','uHD','T','D','H'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    tex(0, img, gl.LUMINANCE, false);
    hdOn = false; hdMix = 0;
    // пыль: если её шейдер не собрался, остаёмся без неё
    dprog = null;
    var dv = sh(gl.VERTEX_SHADER, DVS), df = sh(gl.FRAGMENT_SHADER, DFS);
    if (dv && df) {
      var dp = gl.createProgram(); gl.attachShader(dp, dv); gl.attachShader(dp, df); gl.linkProgram(dp);
      if (gl.getProgramParameter(dp, gl.LINK_STATUS)) {
        dprog = dp; dustBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
        dustOn = false; // сами точки готовятся при первом показе: слабому телефону они не нужны
        dP = gl.getAttribLocation(dp, 'p'); dQ = gl.getAttribLocation(dp, 'q');
        DU = {}; ['uA','uTilt','uV','uB','uT','uFar','uHide','uKeep','uDpr','uTw','uF','uM','uCalm'].forEach(function (k) { DU[k] = gl.getUniformLocation(dp, k); });
      }
    }
    wprog = null; wordBuf = null;
    var wv = sh(gl.VERTEX_SHADER, WVS), wf = sh(gl.FRAGMENT_SHADER, WFS);
    if (wv && wf) {
      var wp = gl.createProgram(); gl.attachShader(wp, wv); gl.attachShader(wp, wf); gl.linkProgram(wp);
      if (gl.getProgramParameter(wp, gl.LINK_STATUS)) {
        wprog = wp; wP = gl.getAttribLocation(wp, 'p'); wQ = gl.getAttribLocation(wp, 'q');
        WU = {}; ['uV','uB','uT','uFar','uDpr','uTw','uA','uShade','uSh','uF'].forEach(function (k) { WU[k] = gl.getUniformLocation(wp, k); });
      }
    }
    return true;
  }
  img.onload = function () { if (init()) api.ready = true; else api.failed = true; if (onReady) onReady(); };
  img.onerror = function () { api.failed = true; if (onReady) onReady(); };
  img.src = '/earth.webp';
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); api.ready = false; api.failed = true; });
  canvas.addEventListener('webglcontextrestored', function () { api.ready = init(); api.failed = !api.ready; });
  /* b — размер холста (w, h), где на нём квадрат сферы (x, y, сторона n; можно дробные)
     и far — во вступлении: на каком расстоянии пыль сходит на нет, в радиусах сферы;
     k — радиус планеты в долях половины квадрата; rot — долгота, обращённая к зрителю */
  var view = [.94, -.94, 0, 0], fadeAt = 0;
  api.draw = function (b, t, rot, glow, pl, k, hd, still) {
    /* hd: 0 — лёгкая карта, 1 — подробную пока только качаем (идёт вступление), 2 — показываем */
    if (hd) api_hd();
    if (hd === 2 && hdImg && !hdOn) upHD();
    if (hdOn) { hdMix = still ? 1 : Math.min(1, hdMix + (hdT === null ? 0 : Math.min(.05, Math.max(0, t - hdT))) / 1.2); }
    hdT = t;
    if (canvas.width !== b.w || canvas.height !== b.h) { canvas.width = b.w; canvas.height = b.h; }
    var q = [b.n / b.w, b.n / b.h, (2 * b.x + b.n) / b.w - 1, 1 - (2 * b.y + b.n) / b.h];
    view = [.94 * q[0], -.94 * q[1], q[2], q[3]]; fadeAt = b.far;
    gl.viewport(0, 0, b.w, b.h);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(b.x), Math.floor(b.h - b.y - b.n), Math.ceil(b.n) + 1, Math.ceil(b.n) + 1); // планету считаем только в её квадрате
    gl.disable(gl.BLEND); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.enableVertexAttribArray(pA_); gl.vertexAttribPointer(pA_, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(U.T, 0); gl.uniform1i(U.D, 1); gl.uniform1i(U.H, 2); gl.uniform1f(U.uHD, hd ? hdMix * hdMix * (3 - 2 * hdMix) : 0);
    gl.uniform1f(U.uRot, rot); gl.uniform1f(U.uTime, t % 3600); gl.uniform1f(U.uGlow, glow);
    gl.uniform1f(U.uPl, pl); gl.uniform1f(U.uPx, 2 / (b.n * k)); gl.uniform1f(U.uK, k); gl.uniform4fv(U.uQ, q);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  };
  /* o: co, si — поворот; T — время вступления; far — откуда летят; hide — планета
     заслоняет; keep — доля точек; dpr — пикселей на точку экрана; tw — мерцание;
     gx, gy — наклон слоя; F — пальцы */
  var fv = new Float32Array(15);
  api.dust = function (o) {
    if (!dprog || o.keep < .01) return;
    gl.useProgram(dprog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform4fv(DU.uV, view); gl.uniform1f(DU.uB, fadeAt);
    if (pA_ !== dP && pA_ !== dQ) gl.disableVertexAttribArray(pA_);
    gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
    if (!dustOn) { gl.bufferData(gl.ARRAY_BUFFER, dustData(), gl.STATIC_DRAW); dustOn = true; }
    gl.enableVertexAttribArray(dP); gl.vertexAttribPointer(dP, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(dQ); gl.vertexAttribPointer(dQ, 2, gl.FLOAT, false, 24, 16);
    for (var i = 0; i < 5; i++) { fv[i*3] = o.F[i].x; fv[i*3+1] = o.F[i].y; fv[i*3+2] = o.F[i].a; }
    gl.uniform2f(DU.uA, o.co, o.si); gl.uniform2f(DU.uTilt, o.gx, o.gy); gl.uniform1f(DU.uT, o.T); gl.uniform1f(DU.uFar, o.far);
    gl.uniform1f(DU.uHide, o.hide); gl.uniform1f(DU.uKeep, o.keep * 1.04); gl.uniform1f(DU.uDpr, o.dpr); gl.uniform1f(DU.uTw, o.tw % 1000);
    gl.uniform3fv(DU.uF, fv); gl.uniform4fv(DU.uM, o.M); gl.uniform1f(DU.uCalm, o.calm);
    gl.drawArrays(gl.POINTS, 0, Math.ceil(DUST * Math.min(1, o.keep + .01)));
    if (dP !== pA_) gl.disableVertexAttribArray(dP); if (dQ !== pA_) gl.disableVertexAttribArray(dQ);
  };
  /* data — новые точки букв или null; вернёт true, если слово нарисовано */
  api.word = function (data, o) {
    if (!wprog) return false;
    if (data) { wordData = data; wordBuf = null; }
    if (!wordData) return false;
    if (!wordBuf) { wordBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wordBuf); gl.bufferData(gl.ARRAY_BUFFER, wordData, gl.STATIC_DRAW); wordN = wordData.length / 6; }
    if (o.a < .01) return true;
    gl.useProgram(wprog); gl.enable(gl.BLEND);
    gl.uniform4fv(WU.uV, view); gl.uniform1f(WU.uB, fadeAt);
    gl.disableVertexAttribArray(pA_);
    gl.bindBuffer(gl.ARRAY_BUFFER, wordBuf);
    gl.enableVertexAttribArray(wP); gl.vertexAttribPointer(wP, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(wQ); gl.vertexAttribPointer(wQ, 2, gl.FLOAT, false, 24, 16);
    for (var i = 0; i < 5; i++) { fv[i*3] = o.F[i].x; fv[i*3+1] = o.F[i].y; fv[i*3+2] = o.F[i].a; }
    gl.uniform1f(WU.uT, o.T); gl.uniform1f(WU.uFar, o.far); gl.uniform1f(WU.uDpr, o.dpr); gl.uniform1f(WU.uTw, o.tw % 990); gl.uniform1f(WU.uA, o.a); gl.uniform3fv(WU.uF, fv);
    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(WU.uShade, 1); gl.uniform1f(WU.uSh, 1); gl.drawArrays(gl.POINTS, 0, wordN >> 1);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1f(WU.uShade, 0); gl.uniform1f(WU.uSh, 0); gl.drawArrays(gl.POINTS, 0, wordN);
    gl.disableVertexAttribArray(wP); gl.disableVertexAttribArray(wQ);
    return true;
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
