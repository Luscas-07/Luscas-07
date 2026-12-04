// "O Último Golpe — plano-sequência": Davi against four, one continuous take.
// All times are output seconds (no time warp: the one-take runs in real time).
import * as THREE from 'three';
import { Seq } from './anim.js';
import { stance, faceYaw, base, GD, GL, ARMS } from './choreo.js';
import {
  PI, V, fw, rt, pose, P, toChest, unwrap, v2, aim, blink, moveTo, guardUp, bounce, strike, parry, catchWrist,
  duck, slip, blockHigh, crossBlock, bodyFold, recover, headSnap, fallBack, getUp, roundhouse, teep, lowKick, knee,
} from './moves.js';

const GA = { handL: [0.3, 0.3, -0.12], handR: [0.17, 0.3, 0.12], elbL: [-0.1, -1, -0.5], elbR: [-0.3, -1, 0.45], rollL: 0.2, rollR: 0.25 };
const ST0 = { hipY: 0.88, twist: -0.45, lean: 0.1, cLean: 0.08, cTwist: -0.05, hPitch: 0.1 };

function fighter(pos, faceP, guard, extra = {}) {
  const yaw = faceYaw(pos, faceP);
  const s = new Seq({ ...base(pos, yaw) });
  const st = stance(pos[0], pos[1], yaw, 0.5);
  s.at(0, { pos: st.pos, footL: st.footL, footR: st.footR, fyL: st.fyL, fyR: st.fyR, ...ST0, ...guard, ...extra });
  s.guard = guard;
  return s;
}
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dirTo = (a, b) => { const d = V(b[0] - a[0], 0, b[1] - a[1]); return d.normalize(); };
const ptFrom = (a, b, r) => { const d = dirTo(a, b); return [a[0] + d.x * r, a[1] + d.z * r]; };
const belly = (S, x = 0.15, y = 0.1) => V(x, y, 0).applyMatrix4(S.abd);
const headOf = (s, t) => pose(s, t).headPos.clone();

export function buildOner() {
  const EV = [], FX = [], TR = [], dbg = {};
  const ev = (type, t, o = {}) => EV.push({ type, t, ...o });
  const fx = (t, p, size = 0.7, big = false) => FX.push({ type: 'impact', t, pos: p.toArray ? p.toArray() : p, size, big });
  const dust = (t, p, size = 1) => FX.push({ type: 'dust', t, pos: [p[0], 0.02, p[1]], size });
  const trail = (who, a, b, t0, t1, w = 0.35, str = 0.16) => TR.push({ who, a, b, t0, t1, w, str });

  const d = new Seq({ ...base([0, 0], 0) }); d.guard = GD;
  const leo = fighter([1.25, 0.05], [0, 0], GL, { hipY: 0.88 });
  const caio = fighter([0.62, 1.45], [0, 0], GA);
  const rafa = fighter([0.38, -1.5], [0, 0], GD);
  const beto = fighter([-1.42, 0.78], [0, 0], GA);
  const F = { davi: d, leo, caio, rafa, beto };
  const pos = (s, t) => P(s, t).pos;
  const focus = [{ t: 0, who: 'leo' }];
  const look = (t, who) => focus.push({ t, who });

  // ================================================================ 0 – 1.3 · cerco
  d.at(0.05, { hPitch: 0.05 });
  moveTo(d, 0.32, 0.78, [0, 0], [1.25, 0.05], 0.48);
  guardUp(d, 0.38, 0.82);
  look(0.55, 'caio'); look(0.85, 'rafa'); look(1.12, 'leo');
  // the four close in, each with their own rhythm
  moveTo(caio, 0.15, 0.55, [0.55, 1.28], [0, 0]); moveTo(caio, 0.8, 1.15, [0.5, 1.2], [0, 0]);
  moveTo(rafa, 0.25, 0.62, [0.36, -1.34], [0, 0]); moveTo(rafa, 0.95, 1.3, [0.3, -1.3], [0, 0]);
  moveTo(beto, 0.4, 0.8, [-1.3, 0.72], [0, 0]); moveTo(beto, 1.4, 1.8, [-1.25, 0.66], [0, 0]);
  bounce(leo, 0.1, 1.2, 0.34, 0.02);
  blink(d, 0.25, 1.0); blink(leo, 0.7); blink(caio, 1.1); blink(rafa, 0.5); blink(beto, 0.9);

  // ================================================================ B1 · Léo: jab, direto — Davi desvia e responde no corpo
  const L1 = [1.0, 0.04];
  moveTo(leo, 1.24, 1.5, L1, [0, 0]);
  {
    const tJ = 1.7, tC = 1.95, tB = 2.16;
    const hJ = headOf(d, 1.58).add(V(0, -0.02, -0.05));
    const jab = strike(leo, 'jab', 1.54, tJ, hJ, { over: -0.04, retract: 0.16 });
    parry(d, tJ - 0.02, 'R', jab.wrist.clone().add(rt(P(d, tJ).yaw).multiplyScalar(-0.06)));
    ev('whoosh', 1.58, { gain: 0.5, pitch: 1.3, dur: 0.18 }); ev('parry', tJ, { gain: 0.8 });
    trail('leo', 'wrL', 'elbL', 1.56, tJ);
    const hC = headOf(d, 1.8);
    strike(leo, 'cross', 1.8, tC, hC, { over: 0.08, retract: 0.2 });
    slip(d, 1.8, 1.95, -1);
    ev('whoosh', 1.83, { gain: 0.7, pitch: 1.1, dur: 0.22 }); trail('leo', 'wrR', 'elbR', 1.82, tC, 0.35, 0.18);
    leo.keep(tB, 'pos', 'twist', 'lean', 'hipY', 'cLean', 'hPitch', ...ARMS);
    const b = belly(pose(leo, tB));
    const hit = strike(d, 'bodyR', 1.98, tB, b, { over: -0.08, retract: 0.2 });
    dbg.b1 = hit.dist;
    fx(tB, b, 0.75); ev('punch', tB, { gain: 1 }); ev('crowd', tB, { gain: 0.5, dur: 0.8 }); ev('grunt', tB + 0.02, { who: 'L' });
    trail('davi', 'wrR', 'elbR', 2.0, tB, 0.35, 0.2);
    bodyFold(leo, tB, dirTo(pos(d, tB), pos(leo, tB)), 0.42, 0.6);
    recover(d, 2.4, 2.62);
    recover(leo, 3.3, 3.75);
  }

  // ================================================================ B2 · Caio: gancho aberto — Davi abaixa, gancho no corpo e chute frontal
  {
    const Dp = pos(d, 2.3), Cp = pos(caio, 2.0);
    const Cc = ptFrom(Dp, Cp, 1.02);
    moveTo(caio, 2.02, 2.42, Cc, Dp);
    look(2.2, 'caio');
    moveTo(d, 2.3, 2.52, Dp, Cc, 0.5);
    const tH = 2.72;
    const hd = headOf(d, 2.5).add(V(0, 0.03, 0));
    strike(caio, 'hookR', 2.48, tH, hd, { over: 0.12, retract: 0.22, step: 0.1 });
    ev('whoosh', 2.56, { gain: 0.8, pitch: 0.9, dur: 0.26 }); trail('caio', 'wrR', 'elbR', 2.56, tH, 0.35, 0.2);
    duck(d, 2.56, 2.72, 2.8, -1);
    const tL = 2.96;
    caio.keep(tL, 'pos', 'twist', 'lean', 'hipY', 'cLean', 'hPitch', ...ARMS);
    const b = belly(pose(caio, tL), 0.13, 0.13);
    const h2 = strike(d, 'bodyL', 2.8, tL, b, { over: -0.08, retract: 0.18 });
    dbg.b2 = h2.dist;
    recover(d, 3.12, 3.2);
    fx(tL, b, 0.6); ev('punch', tL, { gain: 0.85 }); ev('grunt', tL + 0.02, { who: 'C' });
    bodyFold(caio, tL, dirTo(Dp, Cc), 0.12, 0.4);
    const tT = 3.3;
    caio.keep(tT, 'pos', 'cLean', 'lean', 'hipY');
    const b2 = belly(pose(caio, tT), 0.16, 0.05);
    const tp = teep(d, 3.06, tT, b2, 'R');
    dbg.b2teep = tp.dist;
    fx(tT, tp.sole, 0.85); ev('kickBody', tT, { gain: 1 }); ev('whoosh', 3.12, { gain: 0.7, pitch: 0.8, dur: 0.24 });
    trail('davi', 'ankleR', 'kneeR', 3.1, tT, 0.35, 0.2);
    const fc = fallBack(caio, tT + 0.01, dirTo(Dp, Cc), { speed: 0.62, scale: 0.85 });
    dust(fc.fallT, fc.dustA, 0.7); dust(fc.slapT, fc.dustB, 1.0);
    ev('fall', fc.fallT, { gain: 0.8 }); ev('slap', fc.slapT, { gain: 0.9 }); ev('crowd', tT + 0.05, { gain: 0.8, dur: 1.4 });
    dbg.caioLie = fc.lie;
    F.caio.lieT = fc.slapT;
  }

  // ================================================================ B3 · Rafa: chute frontal e direto — bloqueio, aparo, corpo e gancho
  {
    const Dp = pos(d, 3.6), Rp = pos(rafa, 3.3);
    const Rc = ptFrom(Dp, Rp, 1.1);
    moveTo(rafa, 3.3, 3.7, Rc, Dp);
    look(3.45, 'rafa');
    moveTo(d, 3.72, 3.92, Dp, Rc, 0.5);
    const tK = 4.12;
    d.keep(tK - 0.2, 'pos');
    const db = belly(pose(d, tK), 0.2, 0.04);
    const tk = teep(rafa, 3.86, tK, db, 'R');
    crossBlock(d, tK, tk.sole, tk.dir);
    fx(tK, tk.sole, 0.7); ev('block', tK, { gain: 0.9 }); ev('whoosh', 3.94, { gain: 0.6, pitch: 0.85, dur: 0.22 });
    trail('rafa', 'ankleR', 'kneeR', 3.92, tK, 0.35, 0.18);
    // Davi absorbs: slides back a step
    const back = dirTo(Rc, Dp), Dn = [Dp[0] + back.x * 0.18, Dp[1] + back.z * 0.18];
    d.keep(tK + 0.01, 'pos', 'lean', 'hipY', 'footL', 'footR');
    d.at(tK + 0.16, { pos: Dn, lean: -0.08, hipY: 0.86 }, 'out');
    const sB = stance(Dn[0], Dn[1], P(d, tK).yaw, 0.5);
    d.at(tK + 0.18, { footR: sB.footR }); d.at(tK + 0.3, { footL: sB.footL });
    d.at(tK + 0.32, { ...GD, lean: 0.1, hipY: 0.88 });
    // cross: parried outward, then body shot + hook into the cover
    const tC = 4.66;
    const hd = headOf(d, 4.5);
    const Rq0 = P(rafa, 4.5), rfw = fw(Rq0.yaw);
    const cr = strike(rafa, 'cross', 4.5, tC, hd, { over: 0.02, retract: 0.2, step: 0.16, endPos: [Rq0.pos[0] + rfw.x * 0.16, Rq0.pos[1] + rfw.z * 0.16] });
    rafa.at(tC + 0.24, { footL: [Rq0.footL[0] + rfw.x * 0.16, 0.085, Rq0.footL[2] + rfw.z * 0.16] }); rafa.at(tC + 0.3, { footR: [Rq0.footR[0] + rfw.x * 0.16, 0.085, Rq0.footR[2] + rfw.z * 0.16] });
    parry(d, tC - 0.02, 'L', cr.wrist.clone().add(rt(P(d, tC).yaw).multiplyScalar(0.05)));
    ev('whoosh', 4.52, { gain: 0.6, pitch: 1.15, dur: 0.2 }); ev('parry', tC, { gain: 0.8 }); trail('rafa', 'wrR', 'elbR', 4.52, tC);
    const tBd = 4.86;
    rafa.keep(tBd, 'pos', 'twist', 'lean', 'hipY', ...ARMS);
    const b = belly(pose(rafa, tBd));
    const Dq3 = P(d, 4.7), dfw = fw(Dq3.yaw), Dst = [Dq3.pos[0] + dfw.x * 0.2, Dq3.pos[1] + dfw.z * 0.2];
    const h3 = strike(d, 'bodyR', 4.7, tBd, b, { over: -0.08, retract: 0.16, step: 0.2, endPos: Dst });
    d.at(tBd - 0.06, { footL: [Dq3.footL[0] + dfw.x * 0.2, 0.085, Dq3.footL[2] + dfw.z * 0.2] }); d.at(tBd + 0.14, { footR: [Dq3.footR[0] + dfw.x * 0.2, 0.085, Dq3.footR[2] + dfw.z * 0.2] });
    dbg.b3 = h3.dist;
    fx(tBd, b, 0.6); ev('punch', tBd, { gain: 0.9 }); ev('grunt', tBd + 0.02, { who: 'R' });
    rafa.at(tBd + 0.1, { cLean: 0.25, hPitch: 0.2, hipY: 0.84 }, 'out');
    const tHk = 5.1;
    blockHigh(rafa, 4.92, 5.04, 'R');
    rafa.keep(tHk, 'handR', 'elbR', 'rollR', 'cLean', 'hPitch', 'hipY', 'pos');
    const RS = pose(rafa, tHk);
    const cover = new THREE.Vector3().lerpVectors(RS.elbR, RS.wrR, 0.55);
    const hk = strike(d, 'hookL', 4.92, tHk, cover, { over: -0.06, retract: 0.2, step: 0.06 });
    dbg.b3hook = hk.dist;
    fx(tHk, cover, 0.5); ev('block', tHk, { gain: 0.7 }); trail('davi', 'wrL', 'elbL', 4.96, tHk);
    headSnap(rafa, tHk, dirTo(Dn, Rc));
    const Rb = ptFrom(Dn, Rc, 1.65);
    moveTo(rafa, tHk + 0.08, tHk + 0.5, Rb, Dn);
    recover(rafa, tHk + 0.2, tHk + 0.6);
    F.rafa.free = tHk + 0.6;
  }

  // ================================================================ B4 · Léo: chute circular — bloqueio de antebraço, chute baixo
  {
    const Dp = pos(d, 5.3), Lp = pos(leo, 4.6);
    const Lc = ptFrom(Dp, Lp, 1.12);
    moveTo(leo, 4.7, 5.12, Lc, Dp);
    look(5.15, 'leo');
    moveTo(d, 5.32, 5.52, Dp, Lc, 0.5);
    const tK = 5.86;
    const arm = blockHigh(d, 5.6, 5.8, 'L');
    d.keep(tK, 'handL', 'elbL', 'rollL', 'hipY', 'roll', 'cRoll', 'hPitch');
    d.at(tK + 0.08, { roll: 0.2, cRoll: 0.2, hipY: 0.84 }, 'out');
    d.at(tK + 0.32, { ...GD, roll: 0, cRoll: 0, hipY: 0.88, hPitch: 0.1 });
    const contact = arm();
    const rk = roundhouse(leo, 'R', 5.52, tK, contact, { over: 0.1 });
    dbg.b4 = rk.dist;
    fx(tK, contact, 0.85); ev('block', tK, { gain: 1 }); ev('whoosh', tK - 0.2, { gain: 0.9, pitch: 0.8, dur: 0.28 }); ev('crowd', tK, { gain: 0.4, dur: 0.6 });
    trail('leo', 'ankleR', 'kneeR', 5.66, tK, 0.4, 0.2);
    const tL = 6.3;
    const LS = pose(leo, tL);
    const thigh = new THREE.Vector3().lerpVectors(LS.hipL, LS.kneeL, 0.6).addScaledVector(rt(P(leo, tL).yaw), -0.08);
    const lk = lowKick(d, 6.08, tL, thigh, { step: 0.16 });
    dbg.b4low = lk.dist;
    fx(tL, thigh, 0.8); ev('lowkick', tL, { gain: 1 }); ev('whoosh', tL - 0.14, { gain: 0.8, pitch: 0.9, dur: 0.22 }); ev('grunt', tL + 0.03, { who: 'L' });
    trail('davi', 'ankleR', 'kneeR', 6.14, tL, 0.4, 0.22);
    // Léo: leg buckles, hops back, shakes it out
    const Lq = P(leo, tL), away = dirTo(Dp, Lc), A = (x) => [Lq.pos[0] + away.x * x, Lq.pos[1] + away.z * x];
    const AF = (f, x, y = 0.085) => [f[0] + away.x * x, y, f[2] + away.z * x];
    leo.keep(tL, 'hipY', 'roll', 'cRoll', 'lean', 'cLean', 'hPitch', 'pos', 'footL', 'footR', ...ARMS);
    leo.at(tL + 0.16, { hipY: 0.76, roll: -0.25, cRoll: -0.12, lean: 0.2, cLean: 0.22, hPitch: 0.3, pos: A(0.05), footL: AF(Lq.footL, 0.04) }, 'out');
    leo.at(tL + 0.1, { handL: [0.2, 0.05, -0.2], handR: [0.2, 0.2, 0.15] });
    leo.at(tL + 0.45, { pos: A(0.32), hipY: 0.84, roll: 0.05, lean: 0.08 });
    leo.at(tL + 0.38, { footR: AF(Lq.footR, 0.32) });
    leo.at(tL + 0.6, { footL: AF(Lq.footL, 0.34, 0.27) }); leo.at(tL + 0.74, { footL: AF(Lq.footL, 0.36, 0.2) });
    leo.at(tL + 0.88, { footL: AF(Lq.footL, 0.35, 0.25) }); leo.at(tL + 1.08, { footL: AF(Lq.footL, 0.33) });
    leo.at(tL + 1.2, { pos: A(0.33), hipY: 0.88, roll: 0, cRoll: 0, lean: 0.06, cLean: 0.06, hPitch: -0.05 });
    leo.at(tL + 1.3, { ...GL });
  }

  // ================================================================ B5 · Beto por trás: overhand — bloqueio, direto no corpo, circular
  {
    const Dp = pos(d, 6.75), Bp = pos(beto, 6.0);
    const Bc = ptFrom(Dp, Bp, 1.05);
    moveTo(beto, 6.05, 6.5, Bc, Dp);
    look(6.55, 'beto');
    // Davi spins round to face him (two steps)
    const yNow = P(d, 6.74).yaw, yT = unwrap(yNow, faceYaw(Dp, Bc));
    moveTo(d, 6.74, 7.02, Dp, yNow + (yT - yNow) * 0.55, 0.5);
    moveTo(d, 6.96, 7.18, Dp, Bc, 0.5);
    const tO = 7.4;
    const arm = blockHigh(d, 7.18, 7.34, 'L');
    d.keep(tO, 'handL', 'elbL', 'rollL', 'hipY', 'roll', 'cRoll', 'hPitch');
    d.at(tO + 0.12, { ...GD, roll: 0, cRoll: 0, hipY: 0.88, hPitch: 0.1 });
    const c = arm();
    strike(beto, 'overR', 7.14, tO, c, { over: 0.0, retract: 0.24 });
    fx(tO, c, 0.6); ev('block', tO, { gain: 0.8 }); ev('whoosh', 7.22, { gain: 0.8, pitch: 0.85, dur: 0.24 });
    trail('beto', 'wrR', 'elbR', 7.2, tO, 0.35, 0.18);
    const tB = 7.6;
    beto.keep(tB, 'pos', 'twist', 'lean', 'hipY', ...ARMS);
    const b = belly(pose(beto, tB));
    const h5 = strike(d, 'bodyR', 7.44, tB, b, { over: -0.08, retract: 0.16 });
    dbg.b5 = h5.dist;
    fx(tB, b, 0.6); ev('punch', tB, { gain: 0.9 }); ev('grunt', tB + 0.02, { who: 'B' });
    bodyFold(beto, tB, dirTo(Dp, Bc), 0.1, 0.4);
    // switch-kick: lead roundhouse to the ribs
    const tR = 8.02;
    beto.keep(tR, 'pos', 'cLean', 'lean', 'hipY', 'twist', ...ARMS);
    const BS = pose(beto, tR);
    const ribs = V(0.02, 0.16, -0.17).applyMatrix4(BS.abd);
    const Dq = P(d, 7.8), fwd = fw(Dq.yaw);
    const rgt = rt(Dq.yaw), skip = [Dq.footL[0] - fwd.x * 0.04 + rgt.x * 0.1, 0.085, Dq.footL[2] - fwd.z * 0.04 + rgt.z * 0.1];
    const rk = roundhouse(d, 'L', 7.8, tR, ribs, { over: 0.12, skipTo: skip, pos: [skip[0] - fwd.x * 0.02, skip[2] - fwd.z * 0.02] });
    dbg.b5kick = rk.dist;
    fx(tR, ribs, 0.9); ev('kickBody', tR, { gain: 1 }); ev('whoosh', tR - 0.18, { gain: 0.9, pitch: 0.85, dur: 0.26 }); ev('crowd', tR, { gain: 0.7, dur: 1.2 });
    trail('davi', 'ankleL', 'kneeL', 7.88, tR, 0.4, 0.22);
    const away = dirTo(Dp, Bc).applyAxisAngle(V(0, 1, 0), 0.5);
    const fb = fallBack(beto, tR + 0.01, away, { speed: 0.6, scale: 0.8 });
    dust(fb.fallT, fb.dustA, 0.7); dust(fb.slapT, fb.dustB, 1.0);
    ev('fall', fb.fallT, { gain: 0.8 }); ev('slap', fb.slapT, { gain: 0.9 });
  }

  // ================================================================ B6 · Rafa de novo: jab e direto — aparo, agarra o punho, joelhada, empurra
  {
    const Dp = pos(d, 8.5), Rp = pos(rafa, 7.6);
    const Rc = ptFrom(Dp, Rp, 1.02);
    moveTo(rafa, 7.7, 8.15, Rc, Dp);
    look(8.25, 'rafa');
    moveTo(d, 8.5, 8.7, Dp, Rc, 0.5);
    const tJ = 8.92, tC = 9.14;
    const hJ = headOf(d, 8.78).add(V(0, -0.02, 0));
    const jb = strike(rafa, 'jab', 8.76, tJ, hJ, { over: -0.05, retract: 0.14 });
    parry(d, tJ - 0.02, 'R', jb.wrist.clone().add(rt(P(d, tJ).yaw).multiplyScalar(-0.06)));
    ev('parry', tJ, { gain: 0.7 }); trail('rafa', 'wrL', 'elbL', 8.78, tJ);
    const hC = headOf(d, 8.98);
    const cr = strike(rafa, 'cross', 8.98, tC, hC, { over: -0.12, retract: 0.75, step: 0.1 });
    trail('rafa', 'wrR', 'elbR', 9.0, tC);
    // Davi catches the wrist and pulls it past his head
    d.keep(tC - 0.1, 'roll', 'cRoll', 'hipY', 'pos');
    d.at(tC, { roll: 0.16, cRoll: 0.12, hipY: 0.85 });
    catchWrist(d, tC, 'L', cr.wrist, -1);
    ev('catch', tC, { gain: 0.9 });
    // Rafa's arm is dragged forward and down with Davi's hand
    const pullT = [tC + 0.08, tC + 0.18, tC + 0.3];
    d.at(pullT[1], { handL: [0.32, 0.18, -0.3] });
    d.at(pullT[2], { handL: [0.3, 0.05, -0.25] });
    rafa.keep(tC + 0.02, 'pos', 'lean', 'cLean', 'hipY');
    const Rq = P(rafa, tC), rf = fw(Rq.yaw);
    rafa.at(tC + 0.24, { pos: [Rq.pos[0] + rf.x * 0.12, Rq.pos[1] + rf.z * 0.12], lean: 0.3, cLean: 0.2, hipY: 0.84 });
    for (const t of [tC + 0.06, tC + 0.12, tC + 0.18, tC + 0.24, tC + 0.32, tC + 0.42]) {
      const w = pose(d, t).wrL.clone().add(fw(P(d, t).yaw).multiplyScalar(0.04));
      rafa.at(t, { handR: toChest(pose(rafa, t), w) });
    }
    // knee to the body
    const tN = 9.46;
    rafa.keep(tN, 'pos', 'lean', 'cLean', 'hipY', 'twist', 'handL', 'elbL');
    const b = belly(pose(rafa, tN), 0.15, 0.06);
    const kn = knee(d, 9.26, tN, b);
    dbg.b6knee = b.distanceTo(pose(d, tN).kneeR);
    fx(tN, b, 0.7); ev('kickBody', tN, { gain: 0.9 }); ev('grunt', tN + 0.02, { who: 'R' });
    rafa.at(tN + 0.12, { cLean: 0.42, hPitch: 0.38, hipY: 0.78 }, 'out');
    rafa.at(tN + 0.1, { handL: [0.2, 0.08, -0.1], elbL: [-0.3, -1, -0.4] });
    // two-hand shove, Rafa falls
    const tP = 9.82;
    d.keep(tN + 0.3, 'handL', 'handR', 'elbL', 'elbR', 'rollL', 'rollR', 'lean', 'pos');
    rafa.keep(tP, 'pos', 'cLean', 'lean', 'hipY', 'hPitch', 'handR', 'elbR', 'rollR');
    const RS = pose(rafa, tP), chest = V(0.16, 0.08, 0).applyMatrix4(RS.chest);
    const DS = pose(d, tP), side = rt(P(d, tP).yaw);
    const Dq = P(d, tP), fwd = fw(Dq.yaw);
    d.at(tP, { handL: toChest(DS, chest.clone().addScaledVector(side, -0.1)), handR: toChest(DS, chest.clone().addScaledVector(side, 0.1)), elbL: [-0.2, -1, -0.6], elbR: [-0.2, -1, 0.6], rollL: 0, rollR: 0, lean: 0.25, pos: [Dq.pos[0] + fwd.x * 0.1, Dq.pos[1] + fwd.z * 0.1] }, 'in2');
    d.at(tP + 0.3, { ...GD, lean: 0.1, pos: Dq.pos });
    ev('push', tP, { gain: 0.8 });
    const fr = fallBack(rafa, tP + 0.01, dirTo(Dp, Rc), { speed: 0.55, scale: 1.0 });
    dust(fr.fallT, fr.dustA, 0.7); dust(fr.slapT, fr.dustB, 1.0);
    ev('fall', fr.fallT, { gain: 0.8 }); ev('slap', fr.slapT, { gain: 0.9 }); ev('crowd', tP, { gain: 0.6, dur: 1.0 });
  }

  // ================================================================ Caio levanta (fica de pé até o fim)
  {
    const t0 = 8.1;
    const Dp = pos(d, 9.0), Cp = pos(caio, t0);
    const Cc = ptFrom(Dp, Cp, 1.9);
    getUp(caio, t0, Cc, Dp, 1.35);
  }

  // ================================================================ B7 · Léo: gancho — Davi abaixa e acerta o chute giratório na guarda
  let LK;
  {
    const Dp = pos(d, 10.15), Lp = pos(leo, 9.4);
    const Lc = ptFrom(Dp, Lp, 1.06);
    moveTo(leo, 9.6, 10.05, Lc, Dp);
    look(10.0, 'leo');
    moveTo(d, 10.15, 10.36, Dp, Lc, 0.5);
    const tH = 10.56;
    const hd = headOf(d, 10.38).add(V(0, 0.03, 0));
    strike(leo, 'hookL', 10.36, tH, hd, { over: 0.1, retract: 0.2 });
    duck(d, 10.4, 10.56, 10.64, 1);
    ev('whoosh', 10.42, { gain: 0.8, pitch: 0.9, dur: 0.24 }); trail('leo', 'wrL', 'elbL', 10.42, tH, 0.35, 0.2);
    recover(d, 10.64, 10.78);
    // Léo resets a half step back and raises a double guard
    const Lb = ptFrom(Dp, Lc, 1.36);
    moveTo(leo, 10.62, 10.9, Lb, Dp);
    const LGuard = { handL: [0.28, 0.36, -0.07], handR: [0.28, 0.34, 0.07], elbL: [0.5, -1, -0.25], elbR: [0.5, -1, 0.25], rollL: 1.3, rollR: 1.3 };
    leo.keep(10.8, ...ARMS, 'lean', 'hipY', 'hPitch');
    leo.at(11.0, { ...LGuard, lean: 0.17, hipY: 0.86, hPitch: 0.18 });
    const tK = 11.42;
    leo.keep(tK, ...ARMS, 'lean', 'hipY', 'hPitch', 'pos', 'footL', 'footR', 'twist');
    const LgS = pose(leo, tK);
    const guardC = new THREE.Vector3().addVectors(
      new THREE.Vector3().lerpVectors(LgS.elbL, LgS.wrL, 0.35), new THREE.Vector3().lerpVectors(LgS.elbR, LgS.wrR, 0.35)).multiplyScalar(0.5);
    LK = spinKick(d, 10.8, tK, guardC, dbg);
    fx(tK, guardC, 1.3, true); ev('kick', tK, { gain: 1 }); ev('whoosh', tK - 0.3, { gain: 1, pitch: 0.65, dur: 0.5 }); ev('crowd', tK, { gain: 1, dur: 2.2 });
    trail('davi', 'ankleR', 'kneeR', 11.12, tK, 0.4, 0.24);
    const fl = fallBack(leo, tK + 0.01, dirTo(Dp, Lb), { speed: 0.72, scale: 1.0 });
    dust(fl.fallT, fl.dustA, 0.8); dust(fl.slapT, fl.dustB, 1.2);
    ev('fall', fl.fallT, { gain: 0.9 }); ev('slap', fl.slapT, { gain: 1 });
  }

  // ================================================================ B8 · Caio: direto — Davi agarra e projeta por cima do quadril
  {
    const tCatch = 12.42;
    const Dp = pos(d, 12.05), Cp = pos(caio, 11.4);
    const Cc = ptFrom(Dp, Cp, 1.0);
    moveTo(caio, 11.55, 12.0, Cc, Dp);
    look(11.9, 'caio');
    moveTo(d, 12.02, 12.22, Dp, Cc, 0.5);
    d.at(12.22, { twist: -0.45, ...GD });
    const hC = headOf(d, 12.26);
    const cr = strike(caio, 'cross', 12.24, tCatch, hC, { over: -0.12, retract: 1.2, step: 0.12, stay: true });
    catchWrist(d, tCatch, 'L', cr.wrist, -1);
    ev('catch', tCatch, { gain: 1 }); ev('whoosh', 12.28, { gain: 0.6, pitch: 1.1, dur: 0.2 });
    // Davi turns in: back to Caio's chest, knees bent
    const u = dirTo(Dp, Cc), yD = P(d, tCatch).yaw;
    const yIn = yD + PI;
    const Din = [Dp[0] + u.x * 0.5, Dp[1] + u.z * 0.5];
    const t1 = 12.52, t2 = 12.72, tApex = 12.92, tLand = 13.16;
    d.keep(tCatch + 0.02, 'pos', 'yaw', 'footL', 'footR', 'fyL', 'fyR', 'hipY', 'lean', 'twist', 'cTwist', 'look', 'hYaw', 'handR', 'elbR', 'rollR');
    const sIn = stance(Din[0], Din[1], yIn, 0.5);
    const mid = [sIn.footR[0], 0.085, sIn.footR[2]];
    d.at(t1, { footR: mid, fyR: yIn }); d.at(t2 - 0.04, { footL: [Din[0] - rt(yIn).x * 0.17, 0.085, Din[1] - rt(yIn).z * 0.17], fyL: yIn });
    d.at(t2, { pos: Din, yaw: yIn, hipY: 0.78, lean: 0.25, twist: 0, cTwist: 0, look: 0, hYaw: 0.9 }, 'inOut');
    d.at(t2, { footR: [Din[0] + rt(yIn).x * 0.17, 0.085, Din[1] + rt(yIn).z * 0.17] });
    d.at(tApex, { lean: 0.85, hipY: 0.8, hYaw: 0.4 }, 'inOut');
    d.at(tLand, { lean: 0.6, hipY: 0.66, hYaw: 0.2, look: 0.6 }, 'out');
    // Davi's left hand pulls the wrist over and down (chest-local)
    d.at(t1, { handL: [0.25, 0.35, 0.05], elbL: [0, -1, -0.6] });
    d.at(t2, { handL: [0.32, 0.3, -0.05] });
    d.at(tApex, { handL: [0.4, 0.05, -0.02] });
    d.at(tLand, { handL: [0.42, -0.2, 0.02] });
    // Caio's body: pulled onto Davi's back, flipped over the hip, lands on his back
    const yC = P(caio, tCatch).yaw, fC = fw(yC), rC = rt(yC);
    const C0 = P(caio, tCatch).pos;
    caio.keep(tCatch + 0.02, 'pos', 'hipY', 'lean', 'cLean', 'hPitch', 'look', 'footL', 'footR', 'fpL', 'fpR', 'kneeL', 'kneeR', 'idle', 'roll', 'handL', 'elbL');
    caio.at(tCatch + 0.05, { idle: 0 });
    const over = [Din[0] + u.x * 0.05, Din[1] + u.z * 0.05];
    const landP = [Din[0] - u.x * 1.0, Din[1] - u.z * 1.0];
    const keysC = [
      [t1, [C0[0] + fC.x * 0.12, C0[1] + fC.z * 0.12], 0.9, 0.2],
      [t2, [Din[0] + u.x * 0.32, Din[1] + u.z * 0.32], 1.0, 0.75],
      [t2 + 0.1, [Din[0] + u.x * 0.18, Din[1] + u.z * 0.18], 1.22, 1.7],
      [tApex, over, 1.38, PI],
      [tApex + 0.12, [Din[0] - u.x * 0.45, Din[1] - u.z * 0.45], 0.95, 4.0],
      [tLand, landP, 0.13, 2 * PI - 1.42],
    ];
    for (const [t, p, h, ln] of keysC) caio.at(t, { pos: p, hipY: h, lean: ln, cLean: t >= tApex ? 0.1 : 0.2, look: 0 }, t === tLand ? 'in2' : null);
    caio.at(tLand + 0.5, { cLean: 0.18, hPitch: 0.4, look: 0.3 });
    // legs follow the body rotation
    for (let i = 0; i <= 16; i++) {
      const t = t1 + (tLand - t1) * (i / 16);
      const Q = P(caio, t);
      const th = Q.lean, down = V(0, -Math.cos(th), 0).addScaledVector(fC, -Math.sin(th));
      const hip = V(Q.pos[0], Q.hipY, Q.pos[1]);
      const k = i < 4 ? 0.86 : 0.8;
      const fL = hip.clone().addScaledVector(down, k).addScaledVector(rC, -0.12), fR = hip.clone().addScaledVector(down, k).addScaledVector(rC, 0.12);
      fL.y = Math.max(0.085, fL.y); fR.y = Math.max(0.085, fR.y);
      if (i === 0) continue;
      caio.at(t, { footL: fL.toArray(), footR: fR.toArray(), fpL: i > 3 ? 0.6 : 0.2, fpR: i > 3 ? 0.6 : 0.2 });
    }
    const LF = (sd, b) => [landP[0] - fC.x * -0.0 + (-u.x) * b + rC.x * sd, 0.085, landP[1] + (-u.z) * b + rC.z * sd];
    caio.at(tLand + 0.3, { footL: LF(-0.14, 0.75), footR: LF(0.14, 0.8), fpL: 0, fpR: 0, kneeL: [0.6, 1, -0.2], kneeR: [0.6, 1, 0.2] });
    // Caio's caught arm follows Davi's hand; free arm flails then slaps the mat
    for (let t = tCatch + 0.04; t <= tLand + 0.06; t += 0.04) {
      const w = pose(d, t).wrL.clone();
      caio.at(t, { handR: toChest(pose(caio, t), w), elbR: [0, -1, 0.6] });
    }
    caio.at(t2, { handL: [0.1, 0.45, -0.45], elbL: [0, 0.4, -1] });
    caio.at(tApex, { handL: [-0.1, 0.4, -0.5] });
    caio.at(tLand, { handL: [-0.08, 0.02, -0.55], elbL: [0.2, 0, -1], rollL: 1.5 }, 'in2');
    caio.at(tLand + 0.35, { handR: [-0.05, 0.05, 0.5], elbR: [0.2, 0, 1] });
    // Davi's right hand rides on Caio's upper arm until the landing
    for (const t of [tCatch + 0.1, t1, t2, tApex, tLand - 0.06]) {
      const CS = pose(caio, t), p = new THREE.Vector3().lerpVectors(CS.shR, CS.elbR, 0.6);
      d.at(t, { handR: toChest(pose(d, t), p), elbR: [-0.3, -1, 0.6], rollR: 0.3 });
    }
    fx(tLand, [landP[0], 0.15, landP[1]], 1.0, true);
    dust(tLand, landP, 1.4);
    ev('throw', tApex - 0.1, { gain: 1 }); ev('fall', tLand, { gain: 1.1 }); ev('slap', tLand + 0.01, { gain: 1.1 }); ev('crowd', tLand, { gain: 1.1, dur: 2.5 });
    // release, rise, guard; look around at the floor
    const tR = 13.5;
    d.keep(tR, 'handL', 'handR', 'elbL', 'elbR', 'rollL', 'rollR', 'lean', 'hipY', 'look', 'hYaw', 'yaw', 'pos', 'footL', 'footR', 'fyL', 'fyR');
    const yBack = unwrap(yIn, faceYaw(Din, landP));
    moveTo(d, 13.55, 13.95, [Din[0] + u.x * 0.15, Din[1] + u.z * 0.15], yBack, 0.45);
    d.at(13.95, { ...GD, lean: 0.12, hipY: 0.88, look: 1, hYaw: 0 }, 'inOut');
    look(13.6, 'caio');
    d.at(14.5, { hipY: 0.87, lean: 0.14 }); d.at(15.0, { hipY: 0.88, lean: 0.11 });
    blink(d, 14.2, 15.1);
    dbg.throw = { Din, landP };
  }

  // idle sway amounts during big moves
  d.at(0.0, { idle: 1 });
  for (const [s, ts] of [[d, [[2.0, 3.6], [5.5, 6.6], [7.8, 8.4], [10.8, 12.0], [12.3, 13.9]]]]) for (const [a, b] of ts) { s.at(a - 0.1, { idle: 1 }); s.at(a, { idle: 0.2 }); s.at(b, { idle: 0.2 }); s.at(b + 0.2, { idle: 1 }); }

  // footsteps from foot keys
  for (const [name, s] of Object.entries(F)) {
    for (const foot of ['footL', 'footR']) {
      const ks = s.keys.filter((k) => k.f[foot]).sort((a, b) => a.t - b.t);
      let prev = s.defaults[foot];
      for (const k of ks) {
        const v = k.f[foot];
        const dd = Math.hypot(v[0] - prev[0], v[2] - prev[2]);
        if (k.t > 0.05 && ((dd > 0.05 && v[1] < 0.1) || (prev[1] > 0.2 && v[1] < 0.1))) EV.push({ type: 'step', t: k.t, gain: Math.min(1, 0.35 + dd * 0.8), who: name });
        prev = v;
      }
    }
  }
  const tracks = Object.fromEntries(Object.entries(F).map(([k, s]) => [k, s.buildGlobal()]));
  return { tracks, events: EV, fx: FX, trails: TR, focus: focus.sort((a, b) => a.t - b.t), dbg, kickT: LK };
}

// spinning back kick (port of the final-round kick, any facing), Davi's right heel into guardC
function spinKick(d, t0, tK, guardC, dbg) {
  const Q = P(d, t0);
  const y5 = Q.yaw, piv = [Q.footL[0], Q.footL[2]];
  const ux = [guardC.x - Q.pos[0], guardC.z - Q.pos[1]], un = Math.hypot(...ux), u = [ux[0] / un, ux[1] / un];
  const yFace = unwrap(y5, Math.atan2(-u[1], u[0]));
  const S = (x) => t0 + ((x - 7.0) / (8.03 - 7.0)) * (tK - t0);
  const f = fw(yFace), r = rt(yFace);
  d.keep(t0, 'pos', 'hipY', 'lean', 'hPitch', 'footL', 'fyL', 'fpL', 'yaw', 'twist', 'cTwist', 'look', 'hYaw', ...ARMS, 'footR', 'fyR', 'fpR', 'kneeR', 'faR', 'frR', 'cLean', 'roll', 'idle');
  d.at(S(7.22), { pos: [Q.pos[0] + (piv[0] - Q.pos[0]) * 0.8, Q.pos[1] + (piv[1] - Q.pos[1]) * 0.8], hipY: 0.87, lean: 0.14, hPitch: 0.16 });
  const yK = yFace - PI - 0.28;
  d.at(S(7.66), { yaw: yK, twist: 0.0, cTwist: -0.15 }, 'inOut');
  d.at(S(7.32), { look: 0 }); d.at(S(7.4), { hYaw: -1.2 });
  d.at(S(7.5), { handL: [0.2, 0.32, -0.14], handR: [0.18, 0.2, 0.16], elbR: [-0.6, -1, 0.3] });
  d.at(S(7.3), { fyL: yFace - 0.7, fpL: 0.3, footL: [piv[0], 0.11, piv[1]] });
  d.at(S(7.66), { fyL: yK + 0.4 });
  const back = [-u[0], -u[1]];
  const pivP = [piv[0] - u[0] * 0.02, piv[1] - u[1] * 0.02];
  const chamber = [pivP[0] + back[0] * 0.14, 0.5, pivP[1] + back[1] * 0.14];
  d.at(S(7.5), { footR: [pivP[0] + back[0] * 0.05 + f.x * 0.02 + r.x * 0.12, 0.24, pivP[1] + back[1] * 0.05 + f.z * 0.02 + r.z * 0.12], fpR: 0.5, fyR: yK + 0.3 });
  d.at(S(7.74), { footR: chamber, kneeR: [1, -0.6, 0.15], fpR: 1.4, fyR: yK, faR: 0 });
  d.at(S(7.66), { pos: [pivP[0] + back[0] * 0.04, pivP[1] + back[1] * 0.04], hipY: 0.9, lean: 0.4, cLean: 0.12, roll: 0.0 });
  d.at(tK, { lean: 0.58, cLean: 0.18, roll: -0.22, hipY: 0.95, cTwist: -0.3, pos: [pivP[0] + back[0] * 0.1, pivP[1] + back[1] * 0.1], hYaw: -1.25 }, 'out2');
  d.at(tK, { handL: [0.3, 0.25, -0.2], handR: [0.05, 0.05, 0.42], elbR: [-1, 0, 0.6] });
  const DS = pose(d, tK), hip = DS.hipR.clone();
  const dir = guardC.clone().sub(hip).normalize();
  const ankle = guardC.clone().addScaledVector(dir, -0.105);
  dbg.spin = ankle.distanceTo(hip);
  let kickYaw = Math.atan2(-dir.z, dir.x) + PI;
  kickYaw += 2 * PI * Math.round((yK - kickYaw) / (2 * PI));
  d.at(tK, { footR: ankle.toArray(), kneeR: [0.3, -1, 0], fpR: 1.45, fyR: kickYaw }, 'out2');
  // rebound and land forward in southpaw, then back to orthodox
  const yS = yFace - 2 * PI, c6 = [piv[0] + u[0] * 0.27, piv[1] + u[1] * 0.27];
  const s6 = stance(c6[0], c6[1], yS, 0.45, true);
  const k = 0.8;
  d.keep(tK + 0.03, 'footR', 'kneeR', 'fpR', 'fyR', 'pos', 'lean', 'hipY', 'cLean', 'roll', 'cTwist', 'yaw', 'twist', 'hYaw', 'look', ...ARMS);
  d.at(tK + 0.2 * k, { footR: [chamber[0] + u[0] * 0.05, 0.48, chamber[2] + u[1] * 0.05], kneeR: [1, -0.4, 0.2], fpR: 1.0 });
  d.at(tK + 0.45 * k, { footR: s6.footR, fpR: 0, fyR: s6.fyR, kneeR: [1, 0, 0.22] });
  d.at(tK + 0.5 * k, { yaw: yS, twist: 0.45, pos: s6.pos, lean: 0.1, hipY: 0.88, cLean: 0.08, roll: 0, cTwist: 0.05 }, 'inOut');
  d.at(tK + 0.5 * k, { hYaw: 0, look: 1, handR: [0.3, 0.31, 0.1], handL: [0.15, 0.31, -0.1], elbR: [-0.1, -1, 0.5], elbL: [-0.3, -1, -0.45], rollL: 0.25, rollR: 0.25 });
  d.keep(tK + 0.25 * k, 'footL', 'fyL', 'fpL'); d.at(tK + 0.55 * k, { footL: s6.footL, fyL: s6.fyL, fpL: 0 });
  return tK;
}
