/* Фон — жива чорна діра, намальована шейдером (без картинок).
   Шари, як на фото: зоряне небо → туманність із «блискавичними» волокнами, що
   закручується довкола діри й лінзується гравітацією → гало з концентричних волокон
   (лінзований задній бік диска) → фотонне кільце → тінь → яскрава смуга акреційного
   диска, що перетинає діру спереду. Усе обертається з кеплерівською швидкістю:
   ближче до діри — швидше.

   Кожен слайд задає свою позу діри атрибутом data-bh="x y r tilt dim":
     x, y  — центр (екран: x від -1.78 до 1.78, y від -1 низ до 1 верх)
     r     — радіус тіні
     tilt  — нахил диска, рад
     dim   — яскравість фону під текстом (0…1)
   При зміні слайда діра перепливає в нову позу пружиною й на мить розкручується.

   API:  Bg.scene()  Bg.theme('dark' | 'light')  Bg.kick()                         */
(() => {
  const cv = document.getElementById('bg');
  const api = { scene() {}, theme() {}, kick() {} };
  window.Bg = api;

  const gl = cv.getContext('webgl', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, powerPreference: 'high-performance'
  });
  if (!gl) { document.documentElement.classList.add('no-webgl'); return; }

  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `
precision highp float;
uniform vec2 R; uniform float T; uniform float PX; uniform float SH;
uniform vec4 S0;   // центр.xy, радіус, нахил
uniform vec4 S1;   // диск, туманність, яскравість, фаза обертання
uniform float INV; // 0 — темна тема, 1 — інверсія (світла)
uniform vec3 cPaper; uniform vec3 cInk;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
const mat2 M = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = M * p; a *= .5; } return s; }
float fbm3(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 3; i++) { s += a * vn(p); p = M * p; a *= .5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

float stars(vec2 p, float sc, float th) {
  vec2 g = p * sc, id = floor(g), f = fract(g) - .5;
  float h = hash(id);
  if (h < th) return 0.;
  vec2 o = vec2(hash(id + 7.1), hash(id + 3.7)) - .5;
  float d = length(f - o * .7) / sc;
  float tw = .55 + .45 * sin(T * (1. + h * 3.) + h * 40.);
  float s = PX * (.6 + 1.1 * fract(h * 91.7));
  return exp(-d * d / (s * s)) * tw * (h - th) / (1. - th) * 1.6;
}

void main() {
  // координати сцени 16:9: діра стоїть на тому ж місці відносно тексту на будь-якому екрані
  vec2 p = (gl_FragCoord.xy - R * .5) / (SH * .5);

  vec2 c = S0.xy; float Rs = S0.z; float tilt = S0.w;
  float disk = S1.x, nebA = S1.y, dim = S1.z, ph = S1.w;

  vec2 d = p - c; float r = length(d) + 1e-4; vec2 n = d / r;
  float rr = r / Rs;

  // ── гравітаційна лінза: фон біля діри відтягується назовні, з'являється кільце Ейнштейна
  float pull = Rs * Rs * 1.15 / r;
  vec2 bp = p - n * min(pull, r * 1.6);
  // ── вихор: застиглий спіральний закрут + повільне обертання всієї туманності як одного цілого.
  //    (Різна швидкість для різних радіусів з часом накручувала б туманність у суцільні кільця.)
  float sw = ph * .07 + 1.1 / (.6 + rr * rr * .18);
  bp = c + rot(sw) * (bp - c);

  // ── зорі
  vec3 col = vec3(.012, .012, .014);
  float st = stars(bp, 70., .991) + stars(bp + 13.1, 160., .993) * .5 + stars(bp - 4.3, 30., .9975) * 1.4;
  col += vec3(st);

  // ── туманність: розмита хмара + світлі волокна-блискавки
  vec2 q = bp * 1.05 + vec2(T * .006, -T * .004);
  vec2 w = vec2(fbm(q * 1.2 + T * .012), fbm(q * 1.2 + vec2(5.2, 1.3) - T * .01));
  float cloud = fbm(q * 1.5 + w * 1.9);
  float rid = 1. - abs(fbm(q * 3.4 + w * 2.6) * 2. - 1.);
  float fil = pow(rid, 9.) * smoothstep(.38, .62, cloud);
  float env = .03 + exp(-pow(rr / 3.3, 2.)) + .35 * exp(-pow(rr / 7., 2.));
  vec2 lb = rot(-tilt) * d;                       // система диска: x уздовж, y поперек
  env += .45 * exp(-pow(lb.y / (Rs * 2.2), 2.)) * exp(-abs(lb.x) / (Rs * 8.));
  float neb = (smoothstep(.45, .9, cloud) * .14 + fil * .7) * env * nebA;
  col += vec3(neb) * vec3(.96, .97, 1.);

  // ── гало: лінзований задній бік диска — концентричні волокна навколо тіні
  float a = atan(lb.y, lb.x);
  float kep = ph * .3 + .9 * pow(max(rr, 1.), -1.5);       // без накручування з часом
  vec2 dir = vec2(cos(a + kep), sin(a + kep));
  float fib = fbm(vec2(rr * 15., 0.) + dir * 1.35);
  float fib2 = fbm3(vec2(rr * 42., 3.) + dir * 2.4);
  float up = smoothstep(-.35, .85, lb.y / r);                 // верх яскравіший
  float dop = 1. + .28 * (lb.x / r);                           // доплер: один бік світліший
  float prof = smoothstep(.97, 1.03, rr) * (exp(-(rr - 1.) / .22) * .95 + exp(-(rr - 1.) / .55) * .45 + exp(-(rr - 1.) / 1.4) * .08);
  float halo = prof * (.3 + .7 * up) * dop * (.35 + 1.15 * fib * fib + .4 * fib2 * fib2) * disk;
  col += vec3(halo) * 1.7;

  // ── фотонне кільце
  float ring = exp(-pow((rr - 1.035) / .013, 2.)) * 1.6 + .5 * exp(-pow((rr - 1.1) / .03, 2.));
  col += vec3(ring) * disk * (.75 + .25 * up);

  // ── тінь
  col *= smoothstep(.985, 1.005, rr);

  // ── акреційна смуга спереду: тонка в центрі, ширшає до країв, волокниста
  float x = lb.x / Rs;
  float v0 = -.42 * Rs + .004 * Rs * x * x;
  float th = Rs * (.1 + .055 * abs(x));
  float vy = (lb.y - v0) / th;
  float bf = fbm(vec2(x * .3 - ph * .3, vy * 2.4));
  float bf2 = fbm3(vec2(x * .8 - ph * .5, vy * 8.));
  float core = exp(-vy * vy * .9);
  float far = exp(-abs(x) / 11.);
  float bandL = core * far * (.15 + 1.4 * bf * bf + .8 * pow(1. - abs(bf2 * 2. - 1.), 4.)) * disk;
  float edge = exp(-pow(abs(vy) - 1.15, 2.) * 5.) * far * .35 * disk;   // світлий кант
  float bandA = clamp(core * 1.05 * smoothstep(14., 2., abs(x)), 0., .95);
  vec3 bandC = vec3(bandL * 1.25 + edge) * vec3(1., .995, .985);
  // темне тіло смуги перекриває все позаду, світла поверхня — зверху
  col = mix(col, bandC * .55, bandA * .65);
  col += bandC * .7;

  // ── тон, яскравість під текст, віньєтка
  col = 1. - exp(-col * 1.35);
  col *= dim;
  float vig = smoothstep(2.4, .6, length(p * vec2(.62, 1.)));
  col *= .55 + .45 * vig;
  col += (hash(gl_FragCoord.xy + fract(T) * 61.) - .5) * .018;

  // ── інверсія для світлої теми
  float l = clamp(dot(col, vec3(.333)), 0., 1.);
  vec3 inv = mix(cPaper, cInk, pow(l, .85));
  col = mix(col, inv, INV);
  gl_FragColor = vec4(col, 1.);
}`;

  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) {
    console.warn('bg shader:', e.message);
    document.documentElement.classList.add('no-webgl');
    return;
  }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ['R', 'T', 'PX', 'SH', 'S0', 'S1', 'INV', 'cPaper', 'cInk'].forEach(k => U[k] = gl.getUniformLocation(prog, k));

  /* ───────── тема ───────── */
  const hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
  const paper = hex('#f3f1ec'), ink = hex('#0b0b0d');
  let inv = 0, invTo = 0;
  api.theme = t => { invTo = t === 'light' ? 1 : 0; };

  /* ───────── пози по слайдах ───────── */
  const DEF = [.95, .1, .32, .22, 1];
  const parse = el => {
    const v = (el && el.dataset.bh || '').trim().split(/\s+/).map(Number);
    return DEF.map((x, k) => Number.isFinite(v[k]) ? v[k] : x);
  };
  const first = parse(document.querySelector('.slide'));
  const cur = first.slice(), vel = cur.map(() => 0);
  let target = first.slice();
  let kick = 0, kickVel = 0, kickTo = 0;

  api.scene = () => {
    target = parse(document.querySelector('.slide.is-active'));
    // нахил — найкоротшим шляхом (диск симетричний на пів оберту)
    target[3] += Math.PI * Math.round((cur[3] - target[3]) / Math.PI);
  };
  api.kick = (s = 1) => { kickTo = Math.max(kickTo, s); };
  let paused = false;
  api.pause = v => { paused = !!v; };
  addEventListener('pointerdown', () => api.kick(.3));

  /* ───────── курсор ───────── */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => {
    mouse.tx = (e.clientX / innerWidth - .5) * 2;
    mouse.ty = (.5 - e.clientY / innerHeight) * 2;
  }, { passive: true });

  /* ───────── роздільність: якщо не встигає — крок униз ───────── */
  const DPR = Math.min(devicePixelRatio || 1, 1.5);
  const LEVELS = [.8, .6, .45, .34];
  let level = 0;
  function resize() {
    const q = LEVELS[level] * DPR;
    cv.width = Math.max(2, Math.round(innerWidth * q));
    cv.height = Math.max(2, Math.round(innerHeight * q));
    gl.viewport(0, 0, cv.width, cv.height);
  }
  resize();
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 80); });

  /* ───────── кадр ───────── */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now(), lastDraw = 0, time = 0, phase = 0;
  let slow = 0, sampled = 0;

  function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - lastDraw < 15.5 || document.hidden || paused) { if (paused) last = ms; return; }
    lastDraw = ms;
    const dt = Math.min(.1, (ms - last) / 1000); last = ms;
    const rate = reduced ? .2 : 1;
    time += dt * rate;

    if (level < LEVELS.length - 1 && dt < .2) {
      sampled++; if (dt > .028) slow++;
      if (sampled >= 120) { if (slow > 70) { level++; resize(); } sampled = 0; slow = 0; }
    }

    // пружини з критичним загасанням
    const SUB = Math.max(1, Math.ceil(dt / .016)), h = dt / SUB;
    const KS = 5.2, DS = 2 * Math.sqrt(KS);
    const KK = 8, DK = 2 * Math.sqrt(KK);
    for (let s = 0; s < SUB; s++) {
      kickTo += (0 - kickTo) * (1 - Math.exp(-h * 1.8));
      kickVel += ((kickTo - kick) * KK - kickVel * DK) * h; kick += kickVel * h;
      for (let j = 0; j < cur.length; j++) { vel[j] += ((target[j] - cur[j]) * KS - vel[j] * DS) * h; cur[j] += vel[j] * h; }
    }
    const kp = Math.max(0, kick);
    const km = 1 - Math.exp(-dt * 2.2);
    mouse.x += (mouse.tx - mouse.x) * km;
    mouse.y += (mouse.ty - mouse.y) * km;
    inv += (invTo - inv) * (1 - Math.exp(-dt * 3.2));

    phase += dt * rate * (.32 + 1.6 * kp);     // базова швидкість обертання
    const breathe = 1 + Math.sin(time * .35) * .012;

    gl.uniform2f(U.R, cv.width, cv.height);
    gl.uniform1f(U.T, time + 10);
    const sh = Math.min(cv.width / (16 / 9), cv.height);
    gl.uniform1f(U.SH, sh);
    gl.uniform1f(U.PX, 2 / sh);
    gl.uniform4f(U.S0, cur[0] + mouse.x * .04, cur[1] + mouse.y * .03, cur[2] * breathe * (1 + .05 * kp), cur[3] + Math.sin(time * .11) * .02);
    gl.uniform4f(U.S1, 1 + .25 * kp, 1, Math.max(.05, cur[4]), phase);
    gl.uniform1f(U.INV, inv);
    gl.uniform3fv(U.cPaper, paper); gl.uniform3fv(U.cInk, ink);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);

  api.warp = sec => { time += sec; phase += sec * .32; };   // службове: перемотати час
  api.debug = () => ({ cur: cur.map(v => +v.toFixed(3)), kick: +kick.toFixed(2), level, inv: +inv.toFixed(2) });
})();
