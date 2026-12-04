// Keyframe engine: per-parameter tracks with monotone cubic (Fritsch–Carlson)
// interpolation, optional per-segment easing and automatic foot-lift arcs.

export const EASE = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in: (t) => t * t * t,
  in2: (t) => t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  out2: (t) => 1 - (1 - t) * (1 - t),
  smooth: (t) => t * t * (3 - 2 * t),
  outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  step: (t) => (t < 1 ? 0 : 1),
};

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;

function slopes(ts, ys) {
  const n = ys.length, m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const h0 = ts[i] - ts[i - 1], h1 = ts[i + 1] - ts[i];
    if (h0 <= 0 || h1 <= 0) continue;
    const d0 = (ys[i] - ys[i - 1]) / h0, d1 = (ys[i + 1] - ys[i]) / h1;
    if (d0 * d1 <= 0) m[i] = 0;
    else { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; m[i] = (w1 + w2) / (w1 / d0 + w2 / d1); }
  }
  return m;
}

// Sequence builder: author keys chronologically per parameter.
export class Seq {
  constructor(init) { this.defaults = clone(init); this.cur = clone(init); this.keys = []; this.off = 0; }
  at(t, fields, e) {
    const k = { t: t + this.off, f: clone(fields), e: e || null };
    this.keys.push(k); Object.assign(this.cur, clone(fields)); return this;
  }
  hold(t, ...names) {
    const f = {}; for (const n of names) f[n] = clone(this.cur[n]);
    this.keys.push({ t: t + this.off, f, e: null }); return this;
  }
  // instantaneous jump (scene cut): hold everything just before t, then set fields at t
  cut(t, fields) {
    const before = makeTrack(this.defaults, this.keys)(t + this.off - 0.0005);
    this.keys.push({ t: t + this.off - 0.0005, f: before, e: null });
    const k = { t: t + this.off, f: clone({ ...this.cur, ...fields }), e: 'step', cut: true };
    this.keys.push(k); Object.assign(this.cur, clone(fields)); return this;
  }
  get(n) { return clone(this.cur[n]); }
  // like hold(), but holds the value the track really has at t (authoring order independent)
  keep(t, ...names) {
    const v = this.sample(t), f = {};
    for (const n of names) f[n] = v[n];
    this.keys.push({ t: t + this.off, f, e: null }); Object.assign(this.cur, clone(f)); return this;
  }
  sample(t) { return makeTrack(this.defaults, this.keys)(t + this.off); }
  // sampler in this sequence's LOCAL time (used while authoring contacts)
  build() { const tr = makeTrack(this.defaults, this.keys), off = this.off; return (t) => tr(t + off); }
  buildGlobal() { return makeTrack(this.defaults, this.keys); }
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }

export function makeTrack(defaults, keys) {
  const tracks = {};
  for (const n of Object.keys(defaults)) {
    const def = defaults[n];
    const isArr = Array.isArray(def);
    const pts = [{ t: 0, v: isArr ? def.slice() : [def], e: null }];
    const ks = keys.filter((k) => k.f[n] !== undefined).sort((a, b) => a.t - b.t);
    for (const k of ks) {
      const v = isArr ? k.f[n].slice() : [k.f[n]];
      if (k.t <= 0) pts[0] = { t: 0, v, e: null };
      else pts.push({ t: k.t, v, e: k.e, cut: !!k.cut });
    }
    const ts = pts.map((p) => p.t);
    const ms = [];
    for (let c = 0; c < pts[0].v.length; c++) {
      const m = slopes(ts, pts.map((p) => p.v[c]));
      for (let i = 0; i < pts.length; i++) if (pts[i].cut || (pts[i + 1] && pts[i + 1].cut)) m[i] = 0;
      ms.push(m);
    }
    tracks[n] = { pts, ms, isArr, foot: /^foot[LR]$/.test(n) };
  }
  return function sample(t) {
    const out = {};
    for (const n in tracks) out[n] = sampleTrack(tracks[n], t);
    return out;
  };
}

function sampleTrack(tr, t) {
  const { pts, ms } = tr;
  const dim = pts[0].v.length;
  let res;
  if (t <= pts[0].t) res = pts[0].v.slice();
  else if (t >= pts[pts.length - 1].t) res = pts[pts.length - 1].v.slice();
  else {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1].t <= t) i++;
    const a = pts[i], b = pts[i + 1];
    const h = b.t - a.t, u = (t - a.t) / h;
    res = new Array(dim);
    if (b.e && EASE[b.e]) {
      const w = EASE[b.e](u);
      for (let c = 0; c < dim; c++) res[c] = a.v[c] + (b.v[c] - a.v[c]) * w;
    } else {
      const u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      for (let c = 0; c < dim; c++) res[c] = h00 * a.v[c] + h10 * h * ms[c][i] + h01 * b.v[c] + h11 * h * ms[c][i + 1];
    }
    // foot lift arc for steps between two grounded positions
    if (tr.foot) {
      const dx = b.v[0] - a.v[0], dz = b.v[2] - a.v[2];
      const d = Math.hypot(dx, dz);
      if (d > 0.03 && a.v[1] < 0.14 && b.v[1] < 0.14) {
        const p = clamp(((res[0] - a.v[0]) * dx + (res[2] - a.v[2]) * dz) / (d * d), 0, 1);
        res[1] += Math.sin(Math.PI * p) * Math.min(0.13, 0.03 + d * 0.2);
      }
    }
  }
  return tr.isArr ? res : res[0];
}

// ---------------------------------------------------------------- time warp
// Output time t -> animation time tau. Speed dips create hit-stops / slow motion.
let DIPS = [
  { a: 4.915, b: 5.02, s: 0.06, edge: 0.02 },   // block hit-stop
  { a: 7.86, b: 8.80, s: 0.36, edge: 0.12 },    // slow motion (spin kick)
  { a: 8.30, b: 8.42, s: 0.05 / 0.36, edge: 0.015 }, // impact hit-stop (multiplies)
];
function speed(t) {
  let s = 1;
  for (const d of DIPS) {
    const e = d.edge;
    let w;
    if (t < d.a - e || t > d.b + e) w = 0;
    else if (t < d.a) w = smooth01((t - (d.a - e)) / e);
    else if (t > d.b) w = 1 - smooth01((t - d.b) / e);
    else w = 1;
    s *= 1 + (d.s - 1) * w;
  }
  return s;
}
function smooth01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

const WARP_DT = 1 / 2400;
let WARP_END = 13, warpTable;
function buildWarp() {
  const n = Math.ceil(WARP_END / WARP_DT) + 1, tab = new Float64Array(n);
  let acc = 0;
  for (let i = 1; i < n; i++) { const t = (i - 0.5) * WARP_DT; acc += speed(t) * WARP_DT; tab[i] = acc; }
  warpTable = tab;
}
buildWarp();
export function setDips(dips, end) { DIPS = dips; WARP_END = end; buildWarp(); }
export function getDips() { return DIPS; }
export function warp(t) {
  const x = clamp(t / WARP_DT, 0, warpTable.length - 1.001), i = Math.floor(x), f = x - i;
  return warpTable[i] + (warpTable[i + 1] - warpTable[i]) * f;
}
export function unwarp(tau) {
  let lo = 0, hi = warpTable.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (warpTable[m] < tau) lo = m; else hi = m; }
  const f = (tau - warpTable[lo]) / Math.max(1e-9, warpTable[hi] - warpTable[lo]);
  return (lo + clamp(f, 0, 1)) * WARP_DT;
}
export function timeSpeed(t) { return speed(t); }
