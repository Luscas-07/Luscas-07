// Generic move library for any fighter pair, any facing. Fighters are Seq objects in
// global animation time (no time warp in the one-take cut). Contacts are always
// computed from the opponent's solved pose at the hit time.
import * as THREE from 'three';
import { solvePose } from './fighter.js';
import { stance, faceYaw, GD, GL, ARMS } from './choreo.js';

export const PI = Math.PI;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const fw = (y) => V(Math.cos(y), 0, -Math.sin(y));
export const rt = (y) => V(Math.sin(y), 0, Math.cos(y));
export const pose = (s, t) => solvePose(s.sample(t), null);
export const P = (s, t) => s.sample(t);
const inv = (m) => m.clone().invert();
export const toChest = (S, p) => p.clone().applyMatrix4(inv(S.chest)).toArray();
export const unwrap = (cur, a) => a + 2 * PI * Math.round((cur - a) / (2 * PI));
export const flat = (v) => V(v.x, 0, v.z);
export const v2 = (p) => V(p[0], 0, p[1]);
const G = (s) => (s.guard || GD);

export function aim(s, t, side, target, over = 0, reach = 0.553) {
  const S = pose(s, t), sh = S['sh' + side];
  const dir = target.clone().sub(sh), dist = dir.length(); dir.normalize();
  const p = sh.clone().addScaledVector(dir, Math.min(reach, dist + over));
  return { local: toChest(S, p), dist, dir, wrist: p };
}
export function legAim(s, t, side, target, over = 0, reach = 0.872) {
  const S = pose(s, t), hip = S['hip' + side];
  const dir = target.clone().sub(hip), dist = dir.length(); dir.normalize();
  const p = hip.clone().addScaledVector(dir, Math.min(reach, dist + over));
  return { ankle: p, dist, dir, hip };
}
export function blink(s, ...ts) { for (const t of ts) { s.at(t - 0.06, { blink: 0 }); s.at(t, { blink: 1 }); s.at(t + 0.09, { blink: 0 }); } }

// --------------------------------------------------------------- footwork
// step into a stance centred at c, facing point/yaw, between t0 and t1
export function moveTo(s, t0, t1, c, face, w = 0.5, south = false) {
  const P0 = P(s, t0);
  let yaw = typeof face === 'number' ? face : faceYaw(c, face);
  yaw = unwrap(P0.yaw, yaw);
  const st = stance(c[0], c[1], yaw, w, south);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const first = d(P0.footL, st.footL) >= d(P0.footR, st.footR) ? 'L' : 'R', second = first === 'L' ? 'R' : 'L';
  const mid = t0 + (t1 - t0) * 0.5;
  s.keep(t0, 'foot' + first, 'fy' + first, 'pos', 'yaw', 'fp' + first);
  s.at(mid + 0.03, { ['foot' + first]: st['foot' + first], ['fy' + first]: st['fy' + first], ['fp' + first]: 0 });
  s.keep(mid - 0.05, 'foot' + second, 'fy' + second, 'fp' + second);
  s.at(t1, { ['foot' + second]: st['foot' + second], ['fy' + second]: st['fy' + second], ['fp' + second]: 0 });
  s.at(t1, { pos: st.pos, yaw });
  s.st = st;
  return st;
}
// several shuffles along a path of centres (each ~dt), always facing `face` (point or fn)
export function walk(s, t0, pts, dt, face, w = 0.5) {
  let t = t0, st;
  for (const c of pts) { st = moveTo(s, t, t + dt, c, typeof face === 'function' ? face(t + dt) : face, w); t += dt * 0.92; }
  return { st, t };
}
export function guardUp(s, t0, t1, G = GD, torso = {}) {
  s.keep(t0, ...ARMS, 'hipY', 'twist', 'lean', 'cLean', 'cTwist', 'hPitch');
  s.at(t1, { ...G, hipY: 0.88, twist: -0.45, lean: 0.1, cLean: 0.08, cTwist: -0.05, hPitch: 0.1, ...torso });
}
export function bounce(s, t0, t1, period = 0.36, amp = 0.02) {
  for (let t = t0, i = 0; t < t1; t += period / 2, i++) s.at(t, { hipY: 0.88 + (i % 2 ? -amp : amp * 0.5), fpR: i % 2 ? 0.05 : 0.2 });
}

// --------------------------------------------------------------- strikes
const KIND = {
  jab: { side: 'L', torso: { twist: -0.64, cTwist: -0.1, lean: 0.17 }, dh: 0, step: 0.07, elb: [-0.1, -0.6, -1], roll: 1.4 },
  cross: { side: 'R', torso: { twist: 0.3, cTwist: 0.22, lean: 0.21 }, dh: -0.03, step: 0.12, elb: [-0.2, -0.4, 1], roll: 1.45, pivot: true },
  hookL: { side: 'L', torso: { twist: -0.6, cTwist: -0.35, lean: 0.12 }, dh: -0.02, step: 0.03, elb: [0, 0.6, -1], roll: 1.4, wind: [0.15, 0.32, -0.42], windE: [0, 0.5, -1] },
  hookR: { side: 'R', torso: { twist: 0.42, cTwist: 0.32, lean: 0.14 }, dh: -0.03, step: 0.05, elb: [0, 0.6, 1], roll: 1.4, wind: [0.15, 0.32, 0.42], windE: [0, 0.5, 1], pivot: true },
  bodyR: { side: 'R', torso: { twist: 0.32, cTwist: 0.22, lean: 0.24 }, dh: -0.11, step: 0.08, elb: [-0.3, -1, 0.5], roll: 1.4, pivot: true },
  bodyL: { side: 'L', torso: { twist: -0.66, cTwist: -0.22, lean: 0.24 }, dh: -0.1, step: 0.06, elb: [-0.3, -1, -0.5], roll: 1.4 },
  overR: { side: 'R', torso: { twist: 0.36, cTwist: 0.26, lean: 0.26, cLean: 0.2 }, dh: -0.05, step: 0.14, elb: [0.3, 0.5, 1], roll: 1.3, wind: [-0.02, 0.42, 0.3], windE: [0, 1, 0.6], pivot: true },
};
// s strikes so that the wrist reaches `target` (world) at t; returns contact info
export function strike(s, kind, t0, t, target, o = {}) {
  const K = KIND[kind], side = K.side, Pn = P(s, t0);
  s.keep(t0, 'twist', 'cTwist', 'lean', 'cLean', 'hipY', 'pos', ...ARMS, 'fyR', 'fpR');
  if (K.wind) s.at(t0 + (t - t0) * 0.45, { ['hand' + side]: K.wind, ['elb' + side]: K.windE });
  const f = fw(Pn.yaw), step = o.step ?? K.step;
  s.at(t, { ...K.torso, hipY: Pn.hipY + K.dh, pos: [Pn.pos[0] + f.x * step, Pn.pos[1] + f.z * step] }, 'smooth');
  if (K.pivot) s.at(t - 0.02, { fyR: Pn.fyR + 0.55, fpR: 0.5 });
  const a = aim(s, t, side, target, o.over ?? 0.04);
  s.at(t, { ['hand' + side]: a.local, ['elb' + side]: K.elb, ['roll' + side]: K.roll }, o.ease || 'smooth');
  const back = t + (o.retract ?? 0.2);
  s.keep(t + (o.hold ?? 0.03), 'twist', 'cTwist', 'lean', 'cLean', 'hipY', 'pos', ...ARMS);
  s.at(back, { ...G(s) }, 'inOut');
  if (!o.stay) s.at(back + 0.04, { twist: Pn.twist, cTwist: Pn.cTwist, lean: Pn.lean, cLean: Pn.cLean, hipY: Pn.hipY, pos: o.endPos || Pn.pos });
  if (K.pivot) s.at(back, { fyR: Pn.fyR, fpR: 0 });
  return { ...a, side, t };
}

// --------------------------------------------------------------- defence
export function parry(s, t, side, p, back = 0.16) {
  s.keep(t - 0.12, 'hand' + side, 'elb' + side, 'roll' + side, 'twist');
  s.at(t, { ['hand' + side]: toChest(pose(s, t), p), ['elb' + side]: side === 'R' ? [-0.2, -1, 0.6] : [-0.2, -1, -0.6] }, 'out');
  s.at(t + back, { ['hand' + side]: G(s)['hand' + side], ['elb' + side]: G(s)['elb' + side], ['roll' + side]: G(s)['roll' + side] });
}
export function catchWrist(s, t, side, p, hold = 0.2) {
  s.keep(t - 0.12, 'hand' + side, 'elb' + side, 'roll' + side);
  s.at(t, { ['hand' + side]: toChest(pose(s, t), p), ['elb' + side]: side === 'R' ? [0.1, -1, 0.6] : [0.1, -1, -0.6], ['roll' + side]: 0.2 }, 'out');
  if (hold >= 0) s.at(t + hold, { ['hand' + side]: G(s)['hand' + side], ['elb' + side]: G(s)['elb' + side], ['roll' + side]: G(s)['roll' + side] });
}
export function duck(s, t0, t1, tUp, side = 0) {
  const Pn = P(s, t0), r = rt(Pn.yaw);
  s.keep(t0, 'hipY', 'lean', 'roll', 'cRoll', 'pos', ...ARMS);
  s.at(t1, { hipY: 0.63, lean: 0.38, roll: 0.14 * side, cRoll: 0.1 * side, pos: [Pn.pos[0] + r.x * 0.05 * side, Pn.pos[1] + r.z * 0.05 * side], handL: [0.26, 0.36, -0.1], handR: [0.14, 0.36, 0.08] }, 'out');
  s.keep(tUp, 'hipY', 'lean', 'roll', 'cRoll', 'pos');
}
export function slip(s, t0, t1, side = -1) {
  const Pn = P(s, t0), r = rt(Pn.yaw);
  s.keep(t0, 'pos', 'hipY', 'roll', 'cRoll', 'lean', 'twist');
  s.at(t1, { pos: [Pn.pos[0] + r.x * 0.08 * side, Pn.pos[1] + r.z * 0.08 * side], hipY: 0.84, roll: 0.3 * side, cRoll: 0.22 * side, lean: 0.16, twist: -0.6 }, 'out');
}
export function blockHigh(s, t0, t, side = 'L') {
  const sg = side === 'L' ? -1 : 1;
  s.keep(t0, 'hand' + side, 'elb' + side, 'roll' + side, 'hipY', 'roll', 'cRoll', 'hPitch');
  s.at(t, { ['hand' + side]: [0.2, 0.39, 0.26 * sg], ['elb' + side]: [0.25, -1, 0.95 * sg], ['roll' + side]: 1.25, hipY: P(s, t0).hipY - 0.03, roll: -0.1 * sg, cRoll: -0.12 * sg, hPitch: 0.2 });
  return () => { const S = pose(s, t); return new THREE.Vector3().lerpVectors(S['elb' + side], S['wr' + side], 0.6); };
}
export function crossBlock(s, t, p, dir) {
  const perp = V(-dir.z, 0, dir.x).normalize();
  s.keep(t - 0.16, ...ARMS);
  const S = pose(s, t - 0.02);
  s.at(t - 0.02, {
    handL: toChest(S, p.clone().addScaledVector(perp, 0.12).addScaledVector(dir, 0.05)),
    handR: toChest(S, p.clone().addScaledVector(perp, -0.12).addScaledVector(dir, 0.05)),
    elbL: [-0.2, -0.4, -1], elbR: [-0.2, -0.4, 1], rollL: 0, rollR: 0,
  });
}

// --------------------------------------------------------------- reactions
export function bodyFold(s, t, away, dist = 0.25, dur = 0.5) {
  const Pn = P(s, t);
  s.keep(t, 'cLean', 'lean', 'hipY', 'hPitch', 'pos', 'twist', 'cTwist', ...ARMS, 'footL', 'footR');
  s.at(t + 0.22, { cLean: 0.42, lean: 0.24, hipY: 0.8, hPitch: 0.36, pos: [Pn.pos[0] + away.x * dist, Pn.pos[1] + away.z * dist], twist: -0.3, cTwist: 0 }, 'out');
  s.at(t + 0.12, { handL: [0.2, 0.08, -0.1], handR: [0.22, 0.04, 0.1], elbL: [-0.3, -1, -0.4], elbR: [-0.3, -1, 0.4], rollL: 0.3, rollR: 0.3 }, 'out');
  // feet shuffle back with the body
  s.at(t + 0.24, { footR: [Pn.footR[0] + away.x * dist, 0.085, Pn.footR[2] + away.z * dist] });
  s.at(t + 0.36, { footL: [Pn.footL[0] + away.x * dist, 0.085, Pn.footL[2] + away.z * dist] });
  return t + dur;
}
export function recover(s, t0, t1) {
  s.keep(t0, 'cLean', 'lean', 'hipY', 'hPitch', 'twist', 'cTwist', 'roll', 'cRoll', ...ARMS);
  s.at(t1, { ...G(s), cLean: 0.08, lean: 0.08, hipY: 0.88, hPitch: 0.05, twist: -0.45, cTwist: -0.05, roll: 0, cRoll: 0 });
}
export function headSnap(s, t, away) {
  const Pn = P(s, t);
  s.keep(t, 'hPitch', 'lean', 'cLean', 'pos', 'hRoll');
  s.at(t + 0.1, { hPitch: -0.28, lean: -0.12, cLean: -0.15, hRoll: 0.2, pos: [Pn.pos[0] + away.x * 0.12, Pn.pos[1] + away.z * 0.12] }, 'out');
  s.at(t + 0.4, { hPitch: 0.05, lean: 0.06, cLean: 0.06, hRoll: 0 });
}
// knocked backwards along `bk` (unit, world), stumble, sit-fall, roll to the back (breakfall)
export function fallBack(s, k, bk, o = {}) {
  const sp = o.speed || 1, sc = o.scale || 1, Pn = P(s, k);
  const pp = V(-bk.z, 0, bk.x);
  const LP = (b, sd = 0) => [Pn.pos[0] + bk.x * b * sc + pp.x * sd, Pn.pos[1] + bk.z * b * sc + pp.z * sd];
  const LF = (f, b, sd, y = 0.085) => [f[0] + bk.x * b * sc + pp.x * sd, y, f[2] + bk.z * b * sc + pp.z * sd];
  const T = (x) => k + x * sp;
  s.keep(k, 'pos', 'hipY', 'lean', 'roll', 'cLean', 'cRoll', 'hPitch', 'look', ...ARMS, 'footL', 'footR', 'fpL', 'fpR', 'kneeL', 'kneeR', 'idle');
  s.at(k + 0.05, { idle: 0 });
  s.at(T(0.1), { handL: [0.14, 0.36, -0.09], handR: [0.14, 0.35, 0.09], lean: -0.28, cLean: -0.25, hPitch: -0.2, hipY: 0.9, pos: LP(0.2) }, 'out');
  s.at(T(0.4), { footR: LF(Pn.footR, 0.42, -0.04) });
  s.at(T(0.4), { pos: LP(0.48, 0.03), lean: -0.36 });
  s.at(T(0.66), { footL: LF(Pn.footL, 0.62, -0.1) });
  s.at(T(0.55), { handL: [0.05, 0.42, -0.5], handR: [0.1, 0.35, 0.5], elbL: [0, 0.4, -1], elbR: [0, 0.4, 1], rollL: 0, rollR: 0 });
  s.at(T(0.75), { pos: LP(0.78, -0.04), lean: -0.48, roll: 0.12, hipY: 0.86, cLean: -0.3, hPitch: -0.28 });
  s.at(T(0.85), { handL: [0.28, 0.5, -0.42], handR: [0.22, 0.1, 0.55] });
  s.at(T(0.98), { footR: LF(Pn.footR, 0.95, 0.06), fpR: 0.0 });
  s.at(T(1.05), { pos: LP(1.04, 0.0), lean: -0.62, roll: -0.08, hipY: 0.74 });
  s.at(T(1.15), { handL: [-0.05, 0.15, -0.6], handR: [0.3, 0.5, 0.4] });
  const fallT = T(1.52);
  s.at(fallT, { pos: LP(1.36, 0.02), hipY: 0.15, lean: -0.38, roll: 0.04, cLean: 0.12, hPitch: 0.25, look: 0.4 }, 'in2');
  s.at(fallT - 0.05, { footL: LF(Pn.footL, 0.55, -0.04), footR: LF(Pn.footR, 0.75, 0.0), fpL: 0, fpR: 0 });
  s.at(fallT, { handL: [0.32, 0.12, -0.32], handR: [0.32, 0.12, 0.32], elbL: [-0.3, 0.2, -1], elbR: [-0.3, 0.2, 1] });
  const slapT = fallT + 0.32;
  s.at(slapT, { pos: LP(1.62, 0.02), hipY: 0.12, lean: -1.42, cLean: 0.18, hPitch: 0.42, roll: 0 }, 'inOut');
  s.at(fallT + 0.2, { handL: [0.32, 0.45, -0.45], handR: [0.32, 0.45, 0.45] });
  s.at(slapT, { handL: [-0.08, 0.02, -0.55], handR: [-0.08, 0.02, 0.55], elbL: [0.2, 0, -1], elbR: [0.2, 0, 1], rollL: 1.5, rollR: 1.5 }, 'in2');
  s.at(fallT + 0.22, { footL: LF(Pn.footL, 0.95, -0.06, 0.34), footR: LF(Pn.footR, 1.12, 0.02, 0.4), fpL: 0.5, fpR: 0.5 });
  s.at(slapT + 0.28, { footL: LF(Pn.footL, 0.95, -0.12), footR: LF(Pn.footR, 1.08, 0.12), fpL: 0, fpR: 0, kneeL: [0.6, 1, -0.2], kneeR: [0.6, 1, 0.2] });
  s.at(slapT + 0.6, { hPitch: 0.15, cLean: 0.08, look: 0.0 });
  return { fallT, slapT, lie: LP(1.62, 0.02), dustA: LP(1.36, 0.02), dustB: LP(1.9, 0) };
}
// from lying on the back to standing in guard at centre c facing `face`
export function getUp(s, t0, c, face, dur = 1.3) {
  const Pn = P(s, t0);
  const T = (x) => t0 + x * dur;
  s.keep(t0, 'pos', 'hipY', 'lean', 'cLean', 'hPitch', 'roll', ...ARMS, 'footL', 'footR', 'kneeL', 'kneeR', 'fpL', 'fpR', 'look', 'yaw', 'fyL', 'fyR');
  const f = fw(Pn.yaw);
  s.at(T(0.3), { lean: -0.2, cLean: 0.35, hPitch: 0.2, hipY: 0.2, handL: [-0.1, -0.3, -0.3], handR: [-0.1, -0.3, 0.3], look: 0.6 }, 'inOut');
  s.at(T(0.35), { footL: [Pn.pos[0] + f.x * 0.25 - f.z * -0.12, 0.085, Pn.pos[1] + f.z * 0.25 + f.x * -0.12], footR: [Pn.pos[0] + f.x * 0.15 - f.z * 0.14, 0.085, Pn.pos[1] + f.z * 0.15 + f.x * 0.14], kneeL: [1, 0, -0.22], kneeR: [1, 0, 0.22] });
  s.at(T(0.62), { hipY: 0.5, lean: 0.55, cLean: 0.2, pos: [Pn.pos[0] + f.x * 0.12, Pn.pos[1] + f.z * 0.12], handL: [0.25, 0.1, -0.2], handR: [0.25, 0.1, 0.2], look: 1 }, 'inOut');
  const st = moveTo(s, T(0.62), T(1.0), c, face);
  s.at(T(1.0), { ...G(s), hipY: 0.88, lean: 0.08, cLean: 0.06, hPitch: 0.05, roll: 0 }, 'inOut');
  return st;
}

// --------------------------------------------------------------- kicks
// roundhouse with leg `side`; target world point; returns contact
export function roundhouse(s, side, t0, t, target, o = {}) {
  const Pn = P(s, t0), f = fw(Pn.yaw), r = rt(Pn.yaw);
  const sg = side === 'R' ? 1 : -1, other = side === 'R' ? 'L' : 'R';
  const L = (k) => k + side;
  s.keep(t0, L('foot'), L('knee'), L('fa'), L('fp'), L('fy'), 'twist', 'lean', 'roll', 'cRoll', 'cTwist', 'hipY', 'pos', 'foot' + other, 'fy' + other, 'fp' + other, ...ARMS);
  // plant / pivot standing foot
  const sf = o.skipTo || Pn['foot' + other];
  if (o.skipTo) s.at(t0 + (t - t0) * 0.32, { ['foot' + other]: o.skipTo });
  s.at(t0 + (t - t0) * 0.5, { ['fy' + other]: Pn['fy' + other] + sg * 1.1, ['fp' + other]: 0.3, ['foot' + other]: [sf[0], 0.11, sf[2]] });
  s.at(t, { twist: sg * 1.25, lean: -0.28, roll: -sg * 0.48, cRoll: -sg * 0.18, cTwist: sg * 0.15, hipY: 0.96, pos: o.pos || [sf[0] - f.x * 0.04, sf[2] - f.z * 0.04] }, 'linear');
  s.at(t, side === 'R' ? { handR: [-0.18, 0.0, 0.42], elbR: [-1, 0.3, 0.2], handL: [0.22, 0.34, -0.1] } : { handL: [-0.1, -0.08, -0.4], elbL: [-1, 0.2, -0.3], handR: [0.26, 0.32, 0.16] });
  const k = legAim(s, t, side, target, o.over ?? 0.1);
  const side3 = r.clone().multiplyScalar(sg);
  const chamber = k.hip.clone().addScaledVector(side3, 0.05).addScaledVector(f, 0.1); chamber.y = 0.55;
  const pre = k.ankle.clone().addScaledVector(k.dir, -0.22).addScaledVector(side3, 0.22); pre.y = k.ankle.y - 0.05;
  s.at(t0 + (t - t0) * 0.55, { [L('foot')]: chamber.toArray(), [L('knee')]: [0.4, 0.35, sg], [L('fa')]: 0.6, [L('fp')]: 1.0 });
  s.at(t - 0.07, { [L('foot')]: pre.toArray(), [L('fa')]: 0.9 }, 'in2');
  s.at(t, { [L('foot')]: k.ankle.toArray(), [L('knee')]: [0.2, 0.2, sg], [L('fa')]: 0.95 }, 'linear');
  // rebound and land back in stance (or at o.land)
  const land = o.land || null;
  s.keep(t + 0.02, L('foot'), 'twist', 'lean', 'roll', 'cRoll', 'hipY', 'cTwist', 'pos');
  const reb = chamber.clone(); reb.y += 0.05;
  s.at(t + 0.2, { [L('foot')]: reb.toArray(), [L('fa')]: 0.5, [L('knee')]: [0.6, 0.4, sg] });
  const back = land || { pos: Pn.pos, footL: Pn.footL, footR: Pn.footR, fyL: Pn.fyL, fyR: Pn.fyR };
  s.at(t + 0.42, { [L('foot')]: back['foot' + side], [L('fa')]: 0, [L('fp')]: 0, [L('fy')]: back['fy' + side], [L('knee')]: side === 'R' ? [1, 0, 0.22] : [1, 0, -0.22] });
  s.at(t + 0.47, { twist: -0.45, lean: 0.08, roll: 0, cRoll: 0, hipY: 0.88, cTwist: -0.05, pos: back.pos, ['fy' + other]: back['fy' + other], ['fp' + other]: 0, ['foot' + other]: back['foot' + other] });
  s.at(t + 0.4, { ...G(s) });
  return { ...k, t, contact: target };
}
// push kick (rear leg R by default) into a body point
export function teep(s, t0, t, target, side = 'R') {
  const Pn = P(s, t0), f = fw(Pn.yaw);
  const L = (k) => k + side, sg = side === 'R' ? 1 : -1;
  s.keep(t0, L('foot'), L('knee'), L('fp'), L('fy'), 'lean', 'cLean', 'hipY', 'pos', 'twist', ...ARMS);
  const S0 = pose(s, t0);
  s.at(t0 + (t - t0) * 0.45, { [L('foot')]: S0['hip' + side].clone().addScaledVector(f, 0.2).setY(0.5).toArray(), [L('knee')]: [1, 0.4, 0.15 * sg], [L('fp')]: -0.5, twist: side === 'R' ? -0.1 : -0.6, lean: -0.1 });
  s.at(t, { lean: -0.24, cLean: 0.02, hipY: 0.9, pos: [Pn.pos[0] + f.x * 0.06, Pn.pos[1] + f.z * 0.06] }, 'smooth');
  const k = legAim(s, t, side, target, -0.1, 0.86);
  s.at(t, { [L('foot')]: k.ankle.toArray(), [L('knee')]: [1, 0.5, 0.1 * sg], [L('fp')]: -1.15, [L('fy')]: Pn.yaw }, 'out2');
  const sole = k.ankle.clone().addScaledVector(k.dir, 0.07).add(V(0, 0.05, 0));
  s.keep(t + 0.03, L('foot'), L('knee'), L('fp'), L('fy'), 'lean', 'pos', 'twist');
  s.at(t + 0.22, { [L('foot')]: S0['hip' + side].clone().addScaledVector(f, 0.25).setY(0.45).toArray(), [L('fp')]: -0.3 });
  s.at(t + 0.42, { [L('foot')]: Pn['foot' + side], [L('fp')]: 0, [L('fy')]: Pn['fy' + side], [L('knee')]: [1, 0, 0.22 * sg], lean: 0.08, twist: -0.45, pos: Pn.pos });
  s.at(t + 0.4, { ...G(s) });
  return { ...k, sole, t };
}
// low kick (rear leg) into a thigh point
export function lowKick(s, t0, t, target, o = {}) {
  const Pn = P(s, t0), r = rt(Pn.yaw), f = fw(Pn.yaw), stp = o.step || 0;
  s.keep(t0, 'twist', 'cTwist', 'footR', 'fyR', 'fpR', 'kneeR', 'faR', 'footL', 'fyL', 'fpL', 'hipY', 'lean', 'roll', 'cRoll', 'pos', ...ARMS);
  s.at(t, { hipY: 0.9, lean: -0.08, roll: -0.32, cRoll: -0.12, twist: 0.85, cTwist: 0.15, pos: [Pn.pos[0] + f.x * stp, Pn.pos[1] + f.z * stp] }, 'smooth');
  if (stp) s.at(t0 + (t - t0) * 0.45, { footL: [Pn.footL[0] + f.x * stp, 0.11, Pn.footL[2] + f.z * stp] });
  s.at(t0 + (t - t0) * 0.5, { fyL: Pn.fyL + 0.9, fpL: 0.3 });
  if (!stp) s.at(t0 + (t - t0) * 0.45, { footL: [Pn.footL[0], 0.11, Pn.footL[2]] });
  s.at(t, { handL: [0.24, 0.36, -0.08], handR: [-0.12, -0.05, 0.42], elbR: [-1, 0.2, 0.3] });
  const k = legAim(s, t, 'R', target, 0.1);
  const pre = k.ankle.clone().addScaledVector(k.dir, -0.22).addScaledVector(r, 0.3); pre.y = Math.max(0.25, pre.y - 0.05);
  s.at(t - 0.1, { footR: pre.toArray(), kneeR: [0.3, 0.2, 1], faR: 0.6, fpR: 0.8 }, 'in2');
  s.at(t, { footR: k.ankle.toArray(), faR: 0.85 }, 'linear');
  s.keep(t + 0.02, 'footR', 'kneeR', 'faR', 'fpR', 'twist', 'roll', 'lean', 'cRoll', 'cTwist', 'hipY', 'pos', 'fyL', 'fpL', 'footL');
  s.at(t + 0.38, { footR: Pn.footR, faR: 0, fpR: 0, kneeR: [1, 0, 0.22], fyR: Pn.fyR });
  s.at(t + 0.42, { twist: -0.45, roll: 0, lean: 0.1, cRoll: 0, cTwist: -0.05, hipY: 0.89, pos: Pn.pos, fyL: Pn.fyL, fpL: 0, footL: Pn.footL });
  if (stp) s.at(t + 0.42, { pos: [Pn.pos[0] + f.x * stp * 0.6, Pn.pos[1] + f.z * stp * 0.6], footL: [Pn.footL[0] + f.x * stp, 0.085, Pn.footL[2] + f.z * stp], footR: [Pn.footR[0] + f.x * stp * 0.5, 0.085, Pn.footR[2] + f.z * stp * 0.5] });
  s.at(t + 0.35, { ...G(s) });
  return { ...k, t };
}
// knee strike (rear knee) into a body point while holding with both hands
export function knee(s, t0, t, target) {
  const Pn = P(s, t0), f = fw(Pn.yaw);
  s.keep(t0, 'footR', 'kneeR', 'fpR', 'lean', 'cLean', 'hipY', 'pos', 'twist');
  s.at(t, { lean: -0.12, cLean: 0.18, hipY: 0.92, twist: -0.1, pos: [Pn.pos[0] + f.x * 0.06, Pn.pos[1] + f.z * 0.06] }, 'out2');
  const S = pose(s, t);
  const hip = S.hipR, dir = target.clone().sub(hip).normalize();
  const kneeP = hip.clone().addScaledVector(dir, 0.445);
  const foot = kneeP.clone().add(f.clone().multiplyScalar(-0.5).add(V(0, -1, 0)).normalize().multiplyScalar(0.425));
  s.at(t, { footR: foot.toArray(), kneeR: [1, 0.6, 0.1], fpR: 0.9, lean: -0.12, cLean: 0.18, hipY: 0.92, twist: -0.1, pos: [Pn.pos[0] + f.x * 0.06, Pn.pos[1] + f.z * 0.06] }, 'out2');
  s.keep(t + 0.04, 'footR', 'kneeR', 'fpR', 'lean', 'cLean', 'hipY', 'twist', 'pos');
  s.at(t + 0.32, { footR: Pn.footR, kneeR: [1, 0, 0.22], fpR: 0, lean: 0.1, cLean: 0.08, hipY: 0.88, twist: -0.45, pos: Pn.pos });
  return { kneeP, t };
}
