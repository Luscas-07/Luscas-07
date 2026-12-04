// Full timeline of the extended cut: intro -> Round 1 -> card -> Round 2 -> card -> final round -> end card.
// Animation keys live in tau (animation time); dips (hit-stops / slow motion) map output time -> tau.
import { Seq, setDips, warp, unwarp } from './anim.js';
import { base, buildFinal } from './choreo.js';
import { buildIntro, buildR1, buildR2 } from './rounds.js';

const PI = Math.PI;
const CARD = 1.5;        // black round card between rounds (output seconds)
const FINAL_CUT = 11.8;  // cut to black inside the final round (output, relative)
const END_CARD = 3.4;

export function buildStory() {
  const dips = [];
  setDips(dips.slice(), 90);
  const d = new Seq(base([-1.02, 0], 0)), l = new Seq(base([1.02, 0], PI));
  const EV = [], FX = [], TR = [], SC = [];
  const ctx = (off) => {
    const X = {
      ev: (type, t, o = {}) => EV.push({ type, t: t + off, ...o }),
      fx: (f) => FX.push({ ...f, t: f.t + off }),
      score: (who, t) => SC.push({ who, tau: t + off }),
      trail: (who, a, b, t0, t1, w, str) => TR.push({ who, a, b, t0: t0 + off, t1: t1 + off, w, str }),
      reqs: [],
      dip: (t, dur, s, edge = 0.012) => X.reqs.push({ tau: t + off, dur, s, edge }),
    };
    return X;
  };
  // hit-stops: freeze starts exactly at the contact frame
  const applyDips = (reqs) => {
    for (const r of reqs.sort((a, b) => a.tau - b.tau)) {
      const a = unwarp(r.tau);
      dips.push({ a: a + (r.edge > 0.05 ? r.edge * 0.5 : 0), b: a + r.dur, s: r.s, edge: r.edge });
      setDips(dips.slice(), 90);
    }
  };

  // ---- intro (0 – 5 s): portraits, bow, guard up
  buildIntro(d, l);
  const T1 = 5.0;
  // ---- round 1
  d.off = l.off = warp(T1);
  const X1 = ctx(d.off);
  const r1 = buildR1(d, l, X1);
  applyDips(X1.reqs);
  const E1 = unwarp(d.off + r1.end);
  const T2 = E1 + CARD;
  // ---- round 2 (starts from a cut, both back at their lines)
  d.off = l.off = warp(T2);
  const X2 = ctx(d.off);
  const r2 = buildR2(d, l, X2);
  applyDips(X2.reqs);
  const E2 = unwarp(d.off + r2.end);
  const T3 = E2 + CARD;
  // ---- final round: the original 12 s scene (block, spinning kick, fall)
  for (const k of [
    { a: 4.915, b: 5.02, s: 0.06, edge: 0.02 },
    { a: 7.86, b: 8.80, s: 0.36, edge: 0.12 },
    { a: 8.30, b: 8.42, s: 0.05 / 0.36, edge: 0.015 },
  ]) dips.push({ ...k, a: k.a + T3, b: k.b + T3 });
  setDips(dips.slice(), 90);
  const F = buildFinal(d, l, T3, EV, FX);
  const t3 = F.tau0;
  TR.push({ who: 'leo', a: 'wrR', b: 'elbR', t0: t3 + 2.45, t1: t3 + 2.72, w: 0.35, str: 0.18 });
  TR.push({ who: 'leo', a: 'ankleR', b: 'kneeR', t0: t3 + 4.6, t1: F.tB + 0.01, w: 0.4, str: 0.2 });
  TR.push({ who: 'davi', a: 'ankleR', b: 'kneeR', t0: t3 + 7.5, t1: F.tK + 0.01, w: 0.4, str: 0.22 });
  const CUT = T3 + FINAL_CUT, END = CUT + END_CARD;

  const cards = [
    { t0: E1, t1: T2, kind: 'round', n: 2, title: 'ROUND 2' },
    { t0: E2, t1: T3, kind: 'round', n: 3, title: 'ROUND FINAL' },
    { t0: CUT, t1: END, kind: 'end' },
  ];
  const inCard = (tOut) => cards.some((c) => tOut >= c.t0 - 0.02 && tOut < c.t1 + 0.02);

  // footsteps from foot keys (skip scene cuts and anything hidden by a card)
  for (const [seq, who] of [[d, 'D'], [l, 'L']]) {
    for (const foot of ['footL', 'footR']) {
      const ks = seq.keys.filter((kk) => kk.f[foot]).sort((a, b) => a.t - b.t);
      let prev = seq.defaults[foot];
      for (const kk of ks) {
        const v = kk.f[foot];
        const dd = Math.hypot(v[0] - prev[0], v[2] - prev[2]);
        if (!kk.cut && !inCard(unwarp(kk.t)) && ((dd > 0.05 && v[1] < 0.14) || (prev[1] > 0.2 && v[1] < 0.14)))
          EV.push({ type: 'step', t: kk.t, gain: Math.min(1, 0.35 + dd * 0.8), who });
        prev = v;
      }
    }
  }
  // round bells + card hits
  EV.push({ type: 'bell', tOutFixed: T1 + 0.05, gain: 1.0 });
  EV.push({ type: 'bell', tOutFixed: T2 + 0.05, gain: 1.0 });
  EV.push({ type: 'bell', tOutFixed: T3 + 0.05, gain: 1.0 });
  for (const c of cards) EV.push({ type: c.kind === 'end' ? 'endhit' : 'cardhit', tOutFixed: c.t0 + 0.02, gain: 1.0 });

  const score = SC.map((s) => ({ who: s.who, t: unwarp(s.tau) }));
  score.push({ who: 'KO', t: unwarp(F.tK) });

  return {
    davi: d.buildGlobal(), leo: l.buildGlobal(),
    events: EV, fx: FX, trails: TR, score, cards,
    rounds: [{ n: 1, t0: T1, t1: E1 }, { n: 2, t0: T2, t1: E2 }, { n: 3, t0: T3, t1: CUT }],
    T1, T2, T3, E1, E2, CUT, END, tau1: warp(T1), tau2: warp(T2), tau3: t3,
    tB: F.tB, tK: F.tK, fallT: F.fallT, slapT: F.slapT,
    dips: dips.slice(),
    dbg: { r1: X1, r2: X2 },
  };
}
