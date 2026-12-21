// The Miners — Recap 2026 · анимированная карусель
// Каждый слайд — петля 60 с: старт = фон предыдущего слайда и пусто → элементы и фон собираются →
// живёт → в конце всё уходит обратно в старт. Фоны и эффект цифр рисует один WebGL2-контекст.
'use strict';
(() => {
  const W = 1080, H = 1350, LOOP = 60, CAP = 0.715, TAU = Math.PI * 2;
  const qs = new URLSearchParams(location.search);
  const FREEZE = qs.has('t') ? parseFloat(qs.get('t')) : null;      // QA: заморозить время слайда
  const START = qs.has('s') ? clampI(parseInt(qs.get('s'), 10) - 1, 0, 9) : 0;
  const MSAA = qs.has('msaa') ? clampI(parseInt(qs.get('msaa'), 10), 1, 6) : 4;
  const FORCE_W = qs.has('w') ? parseFloat(qs.get('w')) : null;     // QA: ширина поста в px
  const FORCE_POS = qs.has('pos') ? parseFloat(qs.get('pos')) : null; // QA: положение свайпа
  const NO_DRIFT = qs.has('nodrift');                                  // QA: фон ровно как в Figma
  const FX_AMT = qs.has('fxamt') ? parseFloat(qs.get('fxamt')) : 1;    // QA: множитель силы эффекта цифр

  function clampI(x, a, b) { return Math.min(b, Math.max(a, isNaN(x) ? a : x)); }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (t, a, d) => clamp((t - a) / d, 0, 1);
  const outQuart = x => 1 - Math.pow(1 - x, 4);
  const outCubic = x => 1 - Math.pow(1 - x, 3);
  const inCubic = x => x * x * x;
  const inOutCubic = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- сценарий слайдов ----------
  // still — фон свой с первого кадра (обложка), morph — фон перестраивается из предыдущего,
  // shock — фон бьёт снизу вверх ударной волной. drift — насколько живёт фон (0 — стоит).
  const CFG = [
    { mode: 'live', drift: 1, orbit: 150 }, { mode: 'morph', drift: 1 }, { mode: 'shock', drift: 1 },
    { mode: 'morph', drift: 0 }, { mode: 'morph', drift: 1 }, { mode: 'morph', drift: 0 },
    { mode: 'shock', drift: 1 }, { mode: 'morph', drift: 0 }, { mode: 'shock', drift: 1 },
    { mode: 'morph', drift: 1 },
  ];
  // порядок появления: главный объект (цифра, фото, сэндвич) и фон вместе, потом подписи
  const T_OBJ = 0.15;  // главный объект
  const T_IN = T_OBJ;  // фон начинает меняться одновременно с объектом (до этого — фон предыдущего слайда)
  const T_CAP = 1.1;   // подписи и мелкие значки
  const T_OUT = 57.0;  // начало ухода в стартовое состояние

  // Pattern refraction из Figma: Lenticular, Smoothness 0, Frost 0, Edge wrap Zero
  // model 1 — сдвиг как на экспорте Figma (ровный внутри полосы, kd — сдвиг у шва в px); model 0 — формула один в один
  const FX1 = { amount: 60, disp: -20, radius: 19.8725, angle: 31.2148, r0: 45, model: 1, kd: 31 };
  const FX2 = { amount: 50, disp: -10, radius: 13.66, angle: 38.1844, r0: 34, model: 1, kd: 34 };
  const FX5 = { amount: 60, disp: -10, radius: 14, angle: 34, r0: 30, model: 1, kd: 7 };   // лёгкий, слайд 5
  // варианты появления цифры (все слайды с цифрой), переключаются клавишами 1–4
  const VARIANTS = ['', 'сборка из полос', 'из блюра', 'полосы съезжаются', 'удар по чистой цифре'];
  let VARIANT = qs.has('fx') ? clampI(parseInt(qs.get('fx'), 10), 1, 4) : 3;   // Павел выбрал 3 (21.12)
  const NUMS = {
    0: { fx: FX1, intro: 'var', center: [540, 738], box: [60, 186, 1020, 1290], start: T_OBJ, lines: [{ runs: [['20', 739]], base: 186 + CAP * 739 }, { runs: [['26', 739]], base: 1290 }] },
    2: { fx: FX2, intro: 'var', center: [540, 1047], box: [60, 804, 1020, 1290], start: T_OBJ, lines: [{ runs: [['6', 680], ['.', 400], ['9', 680]], track: -6, base: 1290 }] },
    6: { fx: FX2, intro: 'var', center: [540, 1026], box: [60, 762, 1020, 1290], start: T_OBJ, lines: [{ runs: [['49', 738]], base: 1290 }] },
    8: { fx: FX2, intro: 'var', center: [540, 1115], box: [60, 940, 1020, 1290], start: T_OBJ, lines: [{ runs: [['930', 489]], base: 1290 }] },
    4: { fx: FX5, intro: 'var', dom: '#n37', start: T_OBJ },   // место берётся из вёрстки
  };
  // фото внутри статичного контейнера едет справа налево
  const PAN = {
    3: { w: 1429, h: 953, top: -87, x1: -469 },
    5: { w: 1327, h: 884.7, top: -73.7, x1: -367 },
    7: { w: 1200, h: 1500, top: -205, x1: -240 },
  };

  // ---------- фон: 3 размытых эллипса с градиентами ----------
  const BG = Object.keys(window.RECAP_BG).sort((a, b) => a - b).map(k => window.RECAP_BG[k]);
  // дрейф для каждого пятна (red, dark, pink): периоды делят 60 с, чтобы петля сходилась
  const DR = [
    [75, 20, 0.3, 55, 30, 1.9, 0.035, 15, 0.7, 0.05, 30, 2.2],
    [60, 30, 2.1, 65, 20, 0.4, 0.04, 20, 2.5, 0.04, 60, 0.9],
    [80, 60, 4.0, 50, 15, 3.1, 0.035, 30, 1.2, 0.035, 20, 4.4],
  ];
  function drifted(b, id, T, amt) {
    if (!amt || NO_DRIFT) return b.slice();
    const d = DR[id];
    const s = (A, P, ph) => A * amt * Math.sin(TAU * T / P + ph);
    return [b[0] + s(d[0], d[1], d[2]), b[1] + s(d[3], d[4], d[5]),
      b[2] * (1 + s(d[6], d[7], d[8])), b[3] * (1 + s(d[6], d[7], d[8] + 1.3)),
      b[4] + s(d[9], d[10], d[11]), b[5], b[6]];
  }
  const ownBlobs = (n, T) => BG[n].blobs.map((b, id) => {
    const m = drifted(b, id, T, CFG[n].drift);
    const o = CFG[n].orbit;
    if (o && !NO_DRIFT) {   // пятна медленно ходят по кругу, градиент внутри поворачивается
      const a = TAU * T / LOOP + id * 2.1;
      m[0] += o * Math.cos(a); m[1] += o * 0.6 * Math.sin(a);
      m[4] += 0.22 * Math.sin(TAU * T / LOOP + id);
      m[5] += 0.7 * Math.sin(TAU * T / 30 + id * 1.7);
    }
    return m;
  });
  function angLerp(a, b, e, period) {
    const d = (((b - a) % period) + period * 1.5) % period - period / 2;
    return a + d * e;
  }
  const lerpBlob = (a, b, e) => [lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e), lerp(a[3], b[3], e),
    angLerp(a[4], b[4], e, Math.PI), angLerp(a[5], b[5], e, TAU), lerp(a[6], b[6], e)];
  const sameOrder = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  function bgState(i, t, T) {
    const prev = Math.max(0, i - 1);
    // старт = продолжение фона предыдущего слайда вправо (как панорама), поэтому при свайпе нет шва
    const SH = i > 0 ? W : 0;
    const A = ownBlobs(prev, T).map(b => { const m = b.slice(); m[0] -= SH; return m; }), B = ownBlobs(i, T);
    const oA = BG[prev].order, oB = BG[i].order;
    const wA = NO_DRIFT ? 0 : CFG[prev].drift * 70, wB = NO_DRIFT ? 0 : CFG[i].drift * 70;
    const mode = CFG[i].mode;
    if (mode === 'still') return { mode: 0, b0: B, b1: B, o0: oB, o1: oB, mix: 0, warp0: wB, warp1: wB, off0: 0, off1: 0 };
    if (mode === 'live') {   // обложка: цвет поднимается снизу, как рассвет, и в конце уходит обратно
      const k = t < 30 ? outCubic(prog(t, T_IN, 1.6)) : 1 - inOutCubic(prog(t, T_OUT + 0.4, 2.3));   // заливается цветом быстро
      const sc = lerp(0.3, 1, k);
      const b = B.map(m0 => { const m = m0.slice(); m[2] *= sc; m[3] *= sc; m[1] += (1 - k) * 650; return m; });
      return { mode: 0, b0: b, b1: b, o0: oB, o1: oB, mix: 0, warp0: wB * 1.6, warp1: 0, off0: 0, off1: 0 };
    }
    if (mode === 'morph') {
      const k = t < 30 ? inOutCubic(prog(t, T_IN, 2.6)) : 1 - inOutCubic(prog(t, T_OUT + 0.4, 2.3));
      const swell = 1 + 0.07 * Math.sin(Math.PI * k);
      const b = A.map((a, j) => { const m = lerpBlob(a, B[j], k); m[2] *= swell; m[3] *= swell; return m; });
      const same = sameOrder(oA, oB);
      return { mode: 0, b0: b, b1: b, o0: same ? oB : oA, o1: oB, mix: same ? 0 : k, warp0: lerp(wA, wB, k), warp1: 0, off0: SH * (1 - k), off1: 0 };
    }
    // shock: два состояния, граница — расширяющийся круг снизу с мягким волнистым фронтом
    let R, glow = 0, push = 0, rise = 0;
    if (t < 30) {
      const p = prog(t, T_IN, 2.0);
      R = lerp(-260, 2150, 1 - Math.pow(1 - p, 3));
      glow = smooth(0, 0.06, p) * (1 - p);
      push = 150 * (1 - p);
      rise = 420 * (1 - outCubic(p));
    } else {
      R = lerp(2150, -260, inOutCubic(prog(t, T_OUT + 0.4, 2.3)));
    }
    const b1 = B.map(b => { const m = b.slice(); m[1] += rise; return m; });
    return { mode: 1, b0: A, b1, o0: oA, o1: oB, mix: 0, warp0: wA, warp1: wB, off0: SH, off1: 0, wave: [540, 1600, R, glow], push };
  }

  // ---------- WebGL ----------
  const VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragColor;
uniform vec2 u_res;
uniform vec4 u_b0[6];
uniform vec4 u_b1[6];
uniform ivec3 u_o0;
uniform ivec3 u_o1;
uniform int u_mode;
uniform float u_mix;
uniform vec4 u_wave;
uniform float u_push;
uniform float u_time;
uniform vec2 u_loop;
uniform float u_warp0;
uniform float u_warp1;
uniform vec2 u_woff;
uniform int u_num;
uniform sampler2D u_tex;
uniform vec2 u_center;
uniform vec4 u_box;
uniform mat2 u_rot;
uniform float u_invSize;
uniform float u_amount;
uniform float u_disp;
uniform float u_seam;
uniform int u_msaa;
uniform float u_capk;
uniform float u_tirw;
uniform int u_model;
uniform float u_kd;
uniform float u_fringe;
uniform float u_slide;
uniform float u_front;

const float PI = 3.14159265358979323846;
const float SIG = 141.42;               // blur 100 на пятне + blur 100 на контейнере
const vec3 BASE = vec3(191.0 / 255.0);  // #BFBFBF

float hashU(uvec2 p) {
  p = p * uvec2(1597334673u, 3812015801u);
  uint n = (p.x ^ p.y) * 1597334673u;
  n ^= n >> 16;
  return float(n) * (1.0 / 4294967296.0);
}
float hash2(vec2 p) { return hashU(uvec2(ivec2(floor(p)) + 4096)); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec2 warp(vec2 P, float amt, float off) {
  if (amt <= 0.0) return P;
  vec2 q = (P + vec2(off, 0.0)) / 560.0;
  vec2 w = vec2(vnoise(q + 1.4 * u_loop + vec2(3.7, 1.1)), vnoise(q - 1.4 * u_loop.yx + vec2(9.2, 5.3))) - 0.5;
  return P + w * 2.0 * amt;
}
vec3 gradCol(int id, float t) {
  if (id == 0) return mix(vec3(1.0, 0.0, 0.015686), vec3(1.0, 0.682353, 0.0), clamp((t - 0.466346) / 0.533654, 0.0, 1.0));
  if (id == 1) return vec3(0.066667, 0.0, 0.066667);
  return mix(vec3(1.0, 0.764706, 0.894118), vec3(0.709804, 0.137255, 0.454902), clamp(t, 0.0, 1.0));
}
vec4 blob(int set, int i) { return set == 0 ? u_b0[i] : u_b1[i]; }
vec3 bgEval(int set, ivec3 ord, vec2 P) {
  vec3 col = BASE;
  for (int k = 0; k < 3; k++) {
    int id = ord[k];
    vec4 g = blob(set, id * 2);
    vec4 h = blob(set, id * 2 + 1);
    vec2 q = P - g.xy + 0.001;
    float c = cos(h.x), s = sin(h.x);
    vec2 ql = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
    float k0 = length(ql / g.zw);
    float k1 = length(ql / (g.zw * g.zw));
    float d = k0 * (k0 - 1.0) / k1;
    float x = clamp(d / SIG, -6.0, 6.0);
    float a = 0.5 - 0.5 * tanh(0.7978846 * (x + 0.044715 * x * x * x));   // гауссов край
    vec2 eg = ql / (g.zw * g.zw);
    vec2 nOut = normalize(vec2(c * eg.x - s * eg.y, s * eg.x + c * eg.y));
    float pull = min(SIG * 0.3989423 * exp(-0.5 * x * x) / max(a, 1e-4), max(d, 0.0) + 3.0 * SIG);
    float t = 0.5 + dot(q - nOut * pull, vec2(cos(h.y), sin(h.y))) / h.z;
    col = mix(col, gradCol(id, t), a);
  }
  return col;
}

// --- Pattern refraction (Figma, WGSL → GLSL один в один) ---
float pH(vec2 p) {
  vec2 pos = u_rot * (p - u_center) * u_invSize;
  vec2 g = fract(pos) * 2.0 - 1.0;
  float h = pow(max(sin((g.x * 0.5 + 0.5) * PI), 0.0), 0.7);
  h = clamp(h, 0.0, 1.0);
  h *= pow(h, u_seam);
  return h;
}
vec3 pN(vec2 p) {
  float h = pH(p);
  float h1 = pH(p + vec2(0.125, 0.0));
  float v1 = pH(p + vec2(0.0, 0.125));
  return normalize(vec3(h - vec2(h1, v1), 0.0125));
}
vec4 tap(vec2 p) {
  if (p.x < u_box.x || p.x > u_box.z || p.y < u_box.y || p.y > u_box.w) return vec4(0.0);   // Edge wrap: Zero
  return textureLod(u_tex, p / vec2(1080.0, 1350.0), 0.0);
}
// Отличие от Figma: у шва полосы формула даёт сдвиг до ~400 px и рисует тонкие осколки.
// Замер экспорта Figma: сразу за швом сдвига нет, дальше он не больше ~7% силы.
// u_capk — потолок сдвига (доля силы), u_tirw — ширина зоны без сдвига за швом (доля полосы).
vec2 capd(vec2 d) { return d * min(1.0, abs(u_amount) * u_capk / max(length(d), 1e-4)); }
float phaseAt(vec2 p) { return fract((u_rot * (p - u_center) * u_invSize).x); }
// Как это выглядит на экспорте Figma (замер по слайду 1): внутри полосы сдвиг растёт ровно
// от середины к шву, у шва ±40 px, без всплеска. Каналы R/B — со своим коэффициентом (дисперсия).
vec4 refrFlat(vec2 P, float pxs) {
  vec2 u = vec2(u_rot[0][0], u_rot[1][0]);
  vec3 f = vec3(0.333 + u_disp, 0.333, 0.333 - u_disp) / 0.333 * u_kd;
  float n = float(u_msaa);
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 6; i++) {
    if (i >= u_msaa) break;
    for (int j = 0; j < 6; j++) {
      if (j >= u_msaa) break;
      vec2 off = vec2(float(i), float(j)) / n - (n - 1.0) / n * 0.5;
      vec2 Q = P + off * pxs;
      float X = (u_rot * (Q - u_center) * u_invSize).x;
      float g = fract(X) * 2.0 - 1.0;
      // вариант «полосы съезжаются»: каждая полоса приезжает вдоль шва, соседние — с разных сторон
      float hk = fract(sin(floor(X) * 12.9898 + 4.1) * 43758.5453);
      vec2 Pq = P + vec2(u_rot[0][1], u_rot[1][1]) * u_slide * (hk < 0.5 ? -1.0 : 1.0) * (0.55 + 0.45 * fract(hk * 7.31));
      // вариант «удар»: полоса включается, когда до неё дошёл фронт, с отдачей (чуть дальше и назад)
      float q = clamp((u_front - floor(X)) * 0.5, 0.0, 1.0);
      float y = q - 1.0;
      float act = q <= 0.0 ? 0.0 : 1.0 + 3.4 * y * y * y + 2.4 * y * y;
      g *= act;
      // каёмка как в Figma: красный чуть шире буквы, синий чуть уже → тёплый край со всех сторон
      vec2 e = u * u_fringe * clamp(act, 0.0, 1.0);
      vec4 r1 = tap(Pq + u * g * f.r + e), r2 = tap(Pq + u * g * f.r - e);
      vec4 c = tap(Pq + u * g * f.g);
      acc.r += max(r1.r, r2.r);
      acc.g += c.g;
      acc.a += max(c.a, max(r1.a, r2.a));
      acc.b += min(tap(Pq + u * g * f.b + e).b, tap(Pq + u * g * f.b - e).b);
    }
  }
  return acc / (n * n);
}
vec4 refr(vec2 P, float pxs) {
  if (u_model == 1) return refrFlat(P, pxs);
  vec3 ray = vec3(0.0, 0.0, -1.0);
  float iR = 1.333 + u_disp, iG = 1.333, iB = 1.333 - u_disp;
  float n = float(u_msaa);
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 6; i++) {
    if (i >= u_msaa) break;
    for (int j = 0; j < 6; j++) {
      if (j >= u_msaa) break;
      vec2 off = vec2(float(i), float(j)) / n - (n - 1.0) / n * 0.5;
      vec2 Q = P + off * pxs;
      vec3 nor = pN(Q);
      float on = phaseAt(Q) < u_tirw ? 0.0 : 1.0;
      acc.r += tap(P + on * capd(refract(ray, nor, iR).xy * u_amount)).r;
      vec4 g = tap(P + on * capd(refract(ray, nor, iG).xy * u_amount));
      acc.g += g.g;
      acc.a += g.a;
      acc.b += tap(P + on * capd(refract(ray, nor, iB).xy * u_amount)).b;
    }
  }
  return acc / (n * n);
}

void main() {
  vec2 P = vec2(gl_FragCoord.x / u_res.x * 1080.0, (1.0 - gl_FragCoord.y / u_res.y) * 1350.0);
  vec3 col;
  if (u_mode == 0) {
    vec2 Pw = warp(P, u_warp0, u_woff.x);
    if (u_mix <= 0.0) col = bgEval(0, u_o0, Pw);
    else if (u_mix >= 1.0) col = bgEval(0, u_o1, Pw);
    else col = mix(bgEval(0, u_o0, Pw), bgEval(0, u_o1, Pw), u_mix);
  } else {
    vec2 d = P - u_wave.xy;
    float dist = length(d);
    vec2 dir = d / max(dist, 1.0);
    float ang = atan(d.y, d.x);
    float wob = 1.0 + 0.035 * sin(ang * 5.0 + u_time * 1.7) + 0.02 * sin(ang * 9.0 - u_time * 2.3);
    float de = dist - u_wave.z * wob;
    float m = 1.0 - smoothstep(-180.0, 180.0, de);
    float band = exp(-de * de / (2.0 * 220.0 * 220.0));
    vec3 ca = vec3(0.0), cb = vec3(0.0);
    if (m < 1.0) ca = bgEval(0, u_o0, warp(P - dir * u_push * band, u_warp0, u_woff.x));
    if (m > 0.0) cb = bgEval(1, u_o1, warp(P, u_warp1, u_woff.y));
    col = mix(ca, cb, m);
    col += u_wave.w * exp(-de * de / (2.0 * 100.0 * 100.0)) * vec3(0.25, 0.21, 0.18);
  }
  if (u_num == 1 && P.x >= u_box.x && P.x <= u_box.z && P.y >= u_box.y && P.y <= u_box.w) {
    vec4 r = refr(P, 1080.0 / u_res.x);
    col = r.rgb + col * (1.0 - r.a);
  }
  // зерно теперь отдельным слоем поверх всего кадра; здесь только невидимый дизеринг, чтобы градиенты не шли полосами
  uvec2 fc = uvec2(gl_FragCoord.xy);
  col += (hashU(fc) + hashU(fc + uvec2(7919u, 104729u)) - 1.0) / 255.0;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  const glc = document.createElement('canvas');
  const gl = glc.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) { document.body.innerHTML = '<p style="color:#fff;font:16px sans-serif">Нужен Chrome с WebGL2</p>'; return; }
  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program = gl.createProgram();
  gl.attachShader(program, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(program, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const U = {};
  ['u_res', 'u_b0', 'u_b1', 'u_o0', 'u_o1', 'u_mode', 'u_mix', 'u_wave', 'u_push', 'u_time', 'u_loop', 'u_warp0', 'u_warp1', 'u_woff',
    'u_num', 'u_tex', 'u_center', 'u_box', 'u_rot', 'u_invSize', 'u_amount', 'u_disp', 'u_seam', 'u_msaa', 'u_capk', 'u_tirw', 'u_model', 'u_kd', 'u_fringe', 'u_slide', 'u_front']
    .forEach(n => { U[n] = gl.getUniformLocation(program, n); });
  gl.uniform1i(U.u_tex, 0);
  gl.uniform1i(U.u_msaa, MSAA);
  gl.uniform1f(U.u_seam, 0.001);
  const emptyTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, emptyTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  const packBlobs = blobs => {
    const a = new Float32Array(24);
    blobs.forEach((b, j) => a.set([b[0], b[1], b[2], b[3], b[4], b[5], b[6], 0], j * 8));
    return a;
  };

  // ---------- DOM ----------
  const stage = document.getElementById('stage');
  const track = document.getElementById('track');
  const dotsEl = document.getElementById('dots');
  const slides = [...document.querySelectorAll('.slide')].map((el, i) => ({
    el, i, canvas: el.querySelector('canvas'), content: el.querySelector('.content'), units: [], cache: new Map(),
  }));
  slides.forEach(s => { s.ctx = s.canvas.getContext('2d', { alpha: false }); });
  const dots = slides.map((s, i) => {
    const d = document.createElement('i');
    d.addEventListener('click', () => goTo(i));
    dotsEl.appendChild(d);
    return d;
  });
  const head = document.getElementById('head');

  function split(el, chars) {
    const walk = node => {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          const parts = chars ? [...ch.textContent] : ch.textContent.split(/(\s+)/);
          for (const part of parts) {
            if (!part) continue;
            if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
            else { const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s); }
          }
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1 && ch.tagName !== 'BR') walk(ch);
      }
    };
    walk(el);
  }
  document.querySelectorAll('.split').forEach(el => split(el, false));
  document.querySelectorAll('.splitc').forEach(el => split(el, true));

  const latte = document.getElementById('latte');
  const sandwich = document.getElementById('sandwich');
  const isMain = el => el === head || el === latte || el === sandwich || el.classList.contains('photo');
  slides.forEach(s => {
    // главный объект выходит первым, подписи и мелкие значки — после фона
    let tm = T_OBJ + (s.i === 4 ? 0.15 : 0), tc = T_CAP;
    const els = [...s.content.querySelectorAll('.w, .a')];
    if (s.i === 4) els.unshift(head);
    els.forEach((el, k) => {
      const media = !el.classList.contains('w');
      const main = isMain(el);
      const fs = media ? 0 : parseFloat(getComputedStyle(el).fontSize);
      const delay = main ? tm : tc;
      if (main) tm += 0.12; else tc += media ? 0.1 : 0.045;
      s.units.push({ el, k, media, delay, dur: media ? 1.5 : 1.15, dy: main ? 90 : media ? 40 : Math.max(26, fs * 0.5) });
    });
    if (PAN[s.i]) {
      const p = PAN[s.i];
      s.pan = s.content.querySelector('.photo img');
      Object.assign(s.pan.style, { width: p.w + 'px', height: p.h + 'px', top: p.top + 'px' });
    }
  });
  latte.style.transformOrigin = '884.6px 1556.6px';

  function setStyle(s, el, key, val) {
    const id = key + (el.__rid || (el.__rid = Math.random()));
    if (s.cache.get(id) === val) return;
    s.cache.set(id, val);
    el.style[key] = val;
  }
  function unitState(u, t) {
    const p = prog(t, u.delay, u.dur);
    let a = smooth(0, 0.55, p);
    let dy = (1 - outQuart(p)) * u.dy;
    const q = prog(t, T_OUT + u.k * 0.02, 0.65);
    a *= 1 - smooth(0, 1, q);
    dy -= 0.3 * u.dy * outCubic(q);
    return [a, dy];
  }
  function updateDom(s, t) {
    for (const u of s.units) {
      const [a, dy] = unitState(u, t);
      let tr;
      if (u.el === head) {
        tr = `translate3d(${155 * scale}px,${dy * scale}px,0) scale(${scale})`;
      } else if (u.el === latte) {
        const sc = 1.07 - 0.07 * outCubic(prog(t, u.delay, 2.6)) + 0.05 * (t / LOOP);
        tr = `translate3d(0,${dy - 30 * (t / LOOP)}px,0) scale(${sc})`;
      } else if (u.el === sandwich) {
        // старт — точно как в Figma; дальше едет влево (~28 px/с) и чуть замедляется, чтобы правый край не показался
        const x = -1180 * (1 - Math.pow(1 - Math.min(t, 58) / 58, 1.4));
        tr = `translate3d(${x.toFixed(2)}px,${dy}px,0)`;
      } else {
        tr = `translate3d(0,${dy.toFixed(2)}px,0)`;
      }
      setStyle(s, u.el, 'opacity', a.toFixed(3));
      setStyle(s, u.el, 'transform', tr);
    }
    if (s.pan) {
      const x = PAN[s.i].x1 * (1 - Math.pow(1 - t / LOOP, 1.7));
      setStyle(s, s.pan, 'transform', `translate3d(${x.toFixed(2)}px,0,0)`);
    }
  }

  // ---------- крупные цифры: текстура для шейдера ----------
  function initNums() {
    for (const k of Object.keys(NUMS)) {
      const n = NUMS[k];
      n.canvas = document.createElement('canvas');
      n.canvas.width = W; n.canvas.height = H;
      n.ctx = n.canvas.getContext('2d');
      n.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, n.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      n.sig = null;
      n.glyphs = [];
      const ctx = n.ctx;
      if (n.dom) {   // цифра свёрстана в HTML (скрыта) — берём её место и кегль
        const el = document.querySelector(n.dom);
        const cr = el.closest('.content').getBoundingClientRect(), sc = cr.width / W;
        const r = el.getBoundingClientRect();
        const left = (r.left - cr.left) / sc, top = (r.top - cr.top) / sc;
        const size = parseFloat(getComputedStyle(el).fontSize);
        ctx.font = `900 ${size}px "NH Display"`;
        const tw = ctx.measureText(el.textContent).width;
        n.lines = [{ runs: [[el.textContent, size]], base: top + CAP * size, x0: left }];
        n.box = [left - 12, top - 16, left + tw + 12, top + CAP * size + 16];
        n.center = [(n.box[0] + n.box[2]) / 2, (n.box[1] + n.box[3]) / 2];
      }
      for (const line of n.lines) {
        const track = line.track || 0;
        const items = [];
        let x = 0;
        for (const [txt, size] of line.runs) {
          ctx.font = `900 ${size}px "NH Display"`;
          for (let i = 0; i < txt.length; i++) {
            items.push({ ch: txt[i], size, x: x + ctx.measureText(txt.slice(0, i)).width + track * items.length, base: line.base });
          }
          x += ctx.measureText(txt).width;
        }
        const total = x + track * items.length;
        const off = line.x0 !== undefined ? line.x0 : 60 + (960 - total) / 2;
        items.forEach(g => { g.x += off; n.glyphs.push(g); });
      }
      // прогрев блюра canvas, чтобы первый кадр варианта «из блюра» не дёргался
      ctx.filter = 'blur(20px)'; ctx.fillStyle = '#fff'; ctx.font = '900 300px "NH Display"'; ctx.fillText('0', 100, 400);
      ctx.filter = 'none'; ctx.clearRect(0, 0, W, H);
      gl.bindTexture(gl.TEXTURE_2D, n.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, n.canvas);
    }
  }
  function glyphState(n, k, size, t) {
    if (n.intro === 'var') {   // без наезда: цифра собирается эффектом, а не движением
      const s0 = n.start;
      if (VARIANT === 2) {
        const p = prog(t, s0 + 0.07 * k, 2.0);
        const q = prog(t, T_OUT + 0.2 + 0.05 * k, 1.7);
        return [smooth(0, 0.5, p) * (1 - smooth(0.35, 1, q)), 0, 38 * (1 - outCubic(p)) + 38 * inCubic(q)];
      }
      if (VARIANT === 4) {
        const a = smooth(0, 1, prog(t, s0 - 0.1 + 0.06 * k, 0.6)) * (1 - smooth(0, 1, prog(t, T_OUT + 1.2 + 0.04 * k, 0.8)));
        return [a, 0, 0];
      }
      const a = smooth(0, 1, prog(t, s0 + 0.03 * k, 0.5)) * (1 - smooth(0, 1, prog(t, T_OUT + 1.5 + 0.03 * k, 0.9)));
      return [a, 0, 0];
    }
    const p = prog(t, n.start + 0.14 * k, 1.6);
    let a = smooth(0, 0.45, p);
    let dy = (1 - outQuart(p)) * 0.42 * size;
    const q = prog(t, T_OUT + 0.1 + 0.05 * k, 0.75);
    a *= 1 - smooth(0, 1, q);
    dy -= 40 * outCubic(q);
    return [a, dy, 0];
  }
  function updateNum(n, t) {
    const st = n.glyphs.map((g, k) => glyphState(n, k, g.size, t));
    const sig = st.map(([a, dy, b]) => a < 0.002 ? '0' : a.toFixed(3) + ':' + dy.toFixed(1) + ':' + b.toFixed(1)).join('|');
    n.blur = Math.max(0, ...st.map(x => (x[0] >= 0.002 ? x[2] : 0)));
    n.visible = st.some(([a]) => a >= 0.002);
    if (sig === n.sig) return;
    n.sig = sig;
    const ctx = n.ctx;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    n.glyphs.forEach((g, k) => {
      const [a, dy, b] = st[k];
      if (a < 0.002) return;
      ctx.globalAlpha = a;
      ctx.filter = b > 0.05 ? `blur(${b.toFixed(1)}px)` : 'none';
      ctx.font = `900 ${g.size}px "NH Display"`;
      ctx.fillText(g.ch, g.x, g.base + dy);
    });
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    gl.bindTexture(gl.TEXTURE_2D, n.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, n.canvas);
  }
  function fxAt(n, t) {
    const f = n.fx;
    if (n.intro === 'var') return fxVar(n, t);
    const e = outCubic(prog(t, n.start - 0.3, 3.4));
    const idle = smooth(3.5, 6.5, t) * (1 - smooth(55.5, 57.5, t));
    const out = inCubic(prog(t, T_OUT, 2.6));
    const angle = f.angle + 80 * (1 - e) + 6 * Math.sin(TAU * t / 20) * idle + 70 * out;
    const radius = f.radius + (f.r0 - f.radius) * (1 - e) + 2.2 * Math.sin(TAU * t / 30 + 0.8) * idle + (f.r0 - f.radius) * out;
    return { angle, radius, kd: f.kd || 0, slide: 0, front: 1 };
  }
  // варианты появления: эффект сам собирает цифру и в конце разбирает её обратно
  function fxVar(n, t) {
    const f = n.fx, s0 = n.start;
    // эффект живёт: полосы плывут поперёк цифры, проскальзывают вдоль разрезов, чуть дышат шириной, углом и силой
    const idle = smooth(s0 + 1.4, s0 + 4.0, t) * (1 - smooth(T_OUT - 1.5, T_OUT + 0.5, t));
    const wa = idle * (4 * Math.sin(TAU * t / 15 + 0.4) + 1.5 * Math.sin(TAU * t / 6 + 1.3));
    const wr = idle * f.radius * 0.07 * Math.sin(TAU * t / 12 + 0.8);
    const wk = 1 + idle * 0.2 * Math.sin(TAU * t / 7.5 + 2.1);
    const shift = idle * 0.22 * Math.sin(TAU * t / 10);              // в долях полосы
    const slip = idle * 0.45 * f.kd * Math.sin(TAU * t / 8 + 0.6);    // px вдоль разреза, соседние полосы — в разные стороны
    if (VARIANT === 1) {   // сборка из полос: много узких полос с сильным сдвигом → полосы расширяются, сдвиг уходит
      const k = Math.max(1 - inOutCubic(prog(t, s0, 2.8)), inCubic(prog(t, T_OUT + 0.6, 2.2)));
      return { angle: f.angle + 55 * k + wa, radius: lerp(f.radius, 2.6, k) + wr, kd: f.kd * (1 + 4.5 * k) * wk, slide: slip, shift, front: 1 };
    }
    if (VARIANT === 2) {   // из блюра: цифра проявляется из размытия, полосы прорезаются по мере резкости
      const e = outCubic(prog(t, s0 + 0.3, 2.4)), o = inCubic(prog(t, T_OUT + 0.2, 2.2));
      return { angle: f.angle + 24 * (1 - e) - 24 * o + wa, radius: f.radius + (f.r0 - f.radius) * 0.5 * (1 - e + o) + wr, kd: f.kd * e * (1 - o) * wk, slide: slip, shift, front: 1 };
    }
    if (VARIANT === 3) {   // полосы съезжаются: каждая полоса приезжает вдоль разреза со своей стороны
      const e = outQuart(prog(t, s0, 2.3)), o = inCubic(prog(t, T_OUT + 0.6, 2.0));
      return { angle: f.angle + wa, radius: f.radius + wr, kd: f.kd * (1 + 1.2 * (1 - e) + 1.2 * o) * wk, slide: 1300 * (1 - e) + 1300 * o + slip, shift };
    }
    // удар по чистой цифре: цифра стоит чистая, потом фронт за 0,4 с режет её полоса за полосой;
    // в конце рефракшен так же сходит, и цифра снова чистая
    const hit = s0 + 1.15;
    const kick = t > hit ? Math.exp(-(t - hit) * 3.2) : 0;
    const front = t < 30 ? prog(t, hit, 0.4) : 1 - prog(t, T_OUT + 0.4, 0.45);
    return { angle: f.angle + 9 * kick + wa, radius: f.radius + wr, kd: f.kd * (1 + 0.6 * kick) * wk, slide: slip, shift, front };
  }

  // ---------- рендер слайда ----------
  let BW = 1080, BH = 1350, SW = 540, scale = 0.5;
  function renderSlide(s, t, T) {
    const st = bgState(s.i, t, T);
    gl.viewport(0, 0, BW, BH);
    gl.uniform2f(U.u_res, BW, BH);
    gl.uniform4fv(U.u_b0, packBlobs(st.b0));
    gl.uniform4fv(U.u_b1, packBlobs(st.b1));
    gl.uniform3i(U.u_o0, st.o0[0], st.o0[1], st.o0[2]);
    gl.uniform3i(U.u_o1, st.o1[0], st.o1[1], st.o1[2]);
    gl.uniform1i(U.u_mode, st.mode);
    gl.uniform1f(U.u_mix, st.mix);
    gl.uniform4fv(U.u_wave, st.wave || [0, 0, 0, 0]);
    gl.uniform1f(U.u_push, st.push || 0);
    gl.uniform1f(U.u_time, t);
    gl.uniform2f(U.u_loop, Math.cos(TAU * T / LOOP), Math.sin(TAU * T / LOOP));
    gl.uniform1f(U.u_warp0, st.warp0);
    gl.uniform1f(U.u_warp1, st.warp1);
    gl.uniform2f(U.u_woff, st.off0, st.off1);
    const n = NUMS[s.i];
    gl.activeTexture(gl.TEXTURE0);
    if (n) {
      updateNum(n, t);
      gl.bindTexture(gl.TEXTURE_2D, n.tex);
      const fx = fxAt(n, t);
      const ang = -fx.angle * Math.PI / 180;
      const c = Math.cos(ang), si = Math.sin(ang);
      gl.uniform1i(U.u_num, n.visible ? 1 : 0);
      const sh = (fx.shift || 0) * (20 + fx.radius / 100 * 980);   // полосы плывут поперёк цифры
      const cx = n.center[0] + sh * c, cy = n.center[1] - sh * si;
      gl.uniform2f(U.u_center, cx, cy);
      const pad = (n.blur || 0) * 2.5;   // пока цифра в блюре, рамка шире, чтобы край не резался
      gl.uniform4fv(U.u_box, [n.box[0] - pad, n.box[1] - pad, n.box[2] + pad, n.box[3] + pad]);
      gl.uniform1f(U.u_slide, fx.slide);
      let front = 1e4;
      if (fx.front <= 0) front = -1e4;
      else if (fx.front < 1) {   // от первой полосы рамки цифры до последней
        const sz = 20 + fx.radius / 100 * 980;
        const xs = [[n.box[0], n.box[1]], [n.box[2], n.box[1]], [n.box[0], n.box[3]], [n.box[2], n.box[3]]]
          .map(([x, y]) => (c * (x - cx) - si * (y - cy)) / sz);
        front = lerp(Math.min(...xs) - 1, Math.max(...xs) + 3, fx.front);
      }
      gl.uniform1f(U.u_front, front);
      gl.uniformMatrix2fv(U.u_rot, false, [c, si, -si, c]);
      const size = 20 + fx.radius / 100 * 980;
      gl.uniform1f(U.u_invSize, 1 / size);
      gl.uniform1f(U.u_fringe, (qs.has('fr') ? parseFloat(qs.get('fr')) : 1.3) * Math.abs(n.fx.disp) / 20);
      gl.uniform1i(U.u_model, qs.has('model') ? parseInt(qs.get('model'), 10) : (n.fx.model || 0));
      gl.uniform1f(U.u_kd, (qs.has('kd') ? parseFloat(qs.get('kd')) * fx.kd / (n.fx.kd || 1) : fx.kd) * FX_AMT);
      gl.uniform1f(U.u_amount, n.fx.amount * 10 * FX_AMT);
      gl.uniform1f(U.u_disp, n.fx.disp / 100 * 0.25);
      gl.uniform1f(U.u_capk, qs.has('capk') ? parseFloat(qs.get('capk')) : (n.fx.capk || 0.14));
      gl.uniform1f(U.u_tirw, qs.has('tirw') ? parseFloat(qs.get('tirw')) : (n.fx.tirw || 0));
    } else {
      gl.bindTexture(gl.TEXTURE_2D, emptyTex);
      gl.uniform1i(U.u_num, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    s.ctx.drawImage(glc, 0, 0);
  }

  // ---------- плёночное зерно поверх всего кадра ----------
  // как на киноплёнке: еле заметное, меняется 24 раза в секунду; на белом и в глубоких тенях почти пропадает (overlay)
  const grainEl = document.getElementById('grain');
  const GRAIN_PX = 1.4, GRAIN_N = 256;   // размер зерна в пикселях макета 1080, сторона плитки
  let grainFrame = -1;
  (function makeGrain() {
    if (qs.has('nograin')) { grainEl.remove(); return; }
    if (qs.has('grain')) grainEl.style.opacity = qs.get('grain');
    const N = GRAIN_N, one = new ImageData(N, N), d = one.data;
    for (let i = 0; i < N * N; i++) {
      const g = (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.732;   // ≈ гаусс, σ = 1
      const l = 128 + g * 40;
      for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = l + (Math.random() - 0.5) * 16;   // чуть цвета, как у плёнки
      d[i * 4 + 3] = 255;
    }
    const src = document.createElement('canvas'); src.width = src.height = N * 3;
    const sx = src.getContext('2d');
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) sx.putImageData(one, x * N, y * N);
    const out = document.createElement('canvas'); out.width = out.height = N;
    const ox = out.getContext('2d');
    ox.filter = 'blur(0.55px)';   // зерно круглое, а не квадратные пиксели; плитка без шва
    ox.drawImage(src, -N, -N);
    grainEl.style.backgroundImage = `url(${out.toDataURL('image/png')})`;
  })();
  function grainTick(now) {
    if (!grainEl.isConnected) return;
    const f = FREEZE !== null ? 0 : Math.floor(now / 1000 * 24);
    if (f === grainFrame) return;
    grainFrame = f;
    const r = k => { const v = Math.sin(f * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    grainEl.style.backgroundPosition = `${(r(1) * 997).toFixed(1)}px ${(r(2) * 991).toFixed(1)}px`;
  }

  // ---------- раскладка ----------
  function layout() {
    const maxH = innerHeight - 64, maxW = innerWidth - 32;
    let w = FORCE_W || Math.min(maxW, maxH * 0.8);
    w = Math.max(200, Math.floor(w / 4) * 4);
    const h = w * 1.25;
    SW = w; scale = w / W;
    grainEl.style.backgroundSize = (GRAIN_N * GRAIN_PX * scale).toFixed(2) + 'px';
    stage.style.width = w + 'px'; stage.style.height = h + 'px';
    BW = Math.min(W, Math.round(w * (devicePixelRatio || 1)));
    BW -= BW % 4; BH = BW * 1.25;
    glc.width = BW; glc.height = BH;
    slides.forEach(s => {
      s.el.style.width = w + 'px'; s.el.style.height = h + 'px';
      s.canvas.width = BW; s.canvas.height = BH;
      s.content.style.transform = `scale(${scale})`;
      s.cache.clear();
    });
  }
  addEventListener('resize', layout);

  // ---------- листание ----------
  let pos = START, cur = START, anim = null, drag = null;
  const startAt = new Array(10).fill(null);
  function setCurrent(j) {
    cur = j;
    startAt[j] = performance.now();
    dots.forEach((d, i) => d.classList.toggle('on', i === j));
    if (typeof showHint === 'function') showHint();
    if (j === 4) { try { head.currentTime = 0; head.play(); } catch (e) { /* ничего */ } }
  }
  function goTo(j) {
    j = clampI(j, 0, 9);
    anim = { from: pos, to: j, t0: performance.now(), dur: 420 };
    if (j !== cur) setCurrent(j);
  }
  function settle() {
    slides.forEach((s, i) => { if (i !== cur) startAt[i] = null; });
    if (cur !== 4) head.pause();
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = { x0: e.clientX, pos0: pos, lx: e.clientX, lt: e.timeStamp, v: 0 };
    anim = null;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('drag');
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return;
    let p = drag.pos0 - (e.clientX - drag.x0) / SW;
    if (p < 0) p *= 0.3;
    if (p > 9) p = 9 + (p - 9) * 0.3;
    pos = clamp(p, cur - 1, cur + 1);
    const dt = Math.max(1, e.timeStamp - drag.lt);
    drag.v = 0.7 * drag.v + 0.3 * ((e.clientX - drag.lx) / dt);
    drag.lx = e.clientX; drag.lt = e.timeStamp;
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = pos - cur;
    let j = cur;
    if (moved > 0.18 || drag.v < -0.35) j = cur + 1;
    else if (moved < -0.18 || drag.v > 0.35) j = cur - 1;
    drag = null;
    stage.classList.remove('drag');
    goTo(j);
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  let wheelAcc = 0, wheelLock = 0;
  addEventListener('wheel', e => {
    e.preventDefault();
    const now = performance.now();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (now < wheelLock) { wheelLock = now + 220; return; }
    wheelAcc += d;
    if (Math.abs(wheelAcc) > 40) { goTo(cur + Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 650; }
  }, { passive: false });
  const hint = document.getElementById('hint');
  function showHint() {
    hint.style.display = qs.has('hint') && NUMS[cur] && NUMS[cur].intro === 'var' && FREEZE === null ? '' : 'none';
    hint.innerHTML = `Появление цифры: <b>${VARIANT} · ${VARIANTS[VARIANT]}</b><br>клавиши 1–4 — сменить вариант`;
  }
  function setVariant(v) {
    VARIANT = v;
    Object.values(NUMS).forEach(n => { n.sig = null; });
    if (NUMS[cur] && NUMS[cur].intro === 'var') startAt[cur] = performance.now();   // показать заново
    showHint();
  }
  addEventListener('keydown', e => {
    if (e.key >= '1' && e.key <= '4' && e.key.length === 1) setVariant(+e.key);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); goTo(cur + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goTo(cur - 1); }
  });

  // ---------- цикл ----------
  function slideTime(i, now) {
    if (FREEZE !== null) return i === cur ? FREEZE : 0;
    if (startAt[i] === null) return 0;
    return ((now - startAt[i]) / 1000) % LOOP;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (anim) {
      const p = clamp((now - anim.t0) / anim.dur, 0, 1);
      pos = lerp(anim.from, anim.to, outCubic(p));
      if (p >= 1) { pos = anim.to; anim = null; settle(); }
    }
    if (FORCE_POS !== null) pos = FORCE_POS;
    track.style.transform = `translate3d(${(-pos * SW).toFixed(2)}px,0,0)`;
    grainTick(now);
    const T = FREEZE !== null ? FREEZE : now / 1000;
    const a = Math.floor(pos), b = Math.ceil(pos);
    for (const i of a === b ? [a] : [a, b]) {
      if (i < 0 || i > 9) continue;
      const t = slideTime(i, now);
      updateDom(slides[i], t);
      renderSlide(slides[i], t, T);
    }
  }

  window.recap = { goTo, get cur() { return cur; }, slides, NUMS };

  Promise.all([
    document.fonts.load('900 100px "NH Display"'),
    document.fonts.load('400 40px "NH Display"'),
    ...[...document.images].map(img => img.decode().catch(() => null)),
  ]).then(() => {
    initNums();
    layout();
    setCurrent(START);
    if (START === 4 && FREEZE !== null) { head.currentTime = FREEZE % 12; head.pause(); }
    document.documentElement.dataset.ready = '1';
    if (qs.has('bench')) {   // QA: время кадра на видеокарте, мс
      const res = {};
      for (const i of [0, 2, 1, 3]) {
        const s = slides[i];
        const px = new Uint8Array(4);
        const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        renderSlide(s, 20, 20); sync();
        const t0 = performance.now();
        for (let k = 0; k < 40; k++) { renderSlide(s, 20 + k * 0.01, 20 + k * 0.01); sync(); }
        res['s' + (i + 1)] = +((performance.now() - t0) / 40).toFixed(2);
      }
      document.documentElement.dataset.bench = JSON.stringify(res) + ' BW=' + BW;
    }
    requestAnimationFrame(frame);
  });
})();
