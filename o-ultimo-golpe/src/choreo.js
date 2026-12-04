// "O Último Golpe" — choreography. All key times are in ANIMATION time (tau);
// W(t) converts an output-time beat into tau (slow motion / hit-stops live in anim.js).
import * as THREE from 'three';
import { Seq, warp } from './anim.js';
import { solvePose } from './fighter.js';

const PI = Math.PI;
const W = (t) => warp(t);

function L2W(cx, cz, yaw, lx, lz) {
  return [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
}
export function faceYaw(from, to) { return Math.atan2(-(to[1] - from[1]), to[0] - from[0]); }
const fwd = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];

function stance(cx, cz, yaw, w = 0.5, south = false) {
  const s = south ? -1 : 1;
  const front = L2W(cx, cz, yaw, 0.27, -0.11 * s), rear = L2W(cx, cz, yaw, -0.29, 0.13 * s);
  const fl = south ? rear : front, fr = south ? front : rear;
  return {
    pos: [rear[0] + (front[0] - rear[0]) * w, rear[1] + (front[1] - rear[1]) * w],
    footL: [fl[0], 0.085, fl[1]], footR: [fr[0], 0.085, fr[1]],
    fyL: south ? yaw + 0.85 : yaw - 0.25, fyR: south ? yaw + 0.25 : yaw - 0.85,
    front, rear, yaw,
  };
}

const RELAX = { handL: [0.02, -0.36, -0.26], handR: [0.02, -0.36, 0.26], elbL: [-1, -0.1, -0.3], elbR: [-1, -0.1, 0.3], rollL: 0, rollR: 0 };
const GD = { handL: [0.3, 0.31, -0.1], handR: [0.15, 0.31, 0.1], elbL: [-0.1, -1, -0.5], elbR: [-0.3, -1, 0.45], rollL: 0.25, rollR: 0.25 };
const GD_S = { handR: [0.3, 0.31, 0.1], handL: [0.15, 0.31, -0.1], elbR: [-0.1, -1, 0.5], elbL: [-0.3, -1, -0.45], rollL: 0.25, rollR: 0.25 };
const GL = { handL: [0.33, 0.2, -0.13], handR: [0.15, 0.3, 0.11], elbL: [-0.1, -1, -0.45], elbR: [-0.3, -1, 0.45], rollL: 0.15, rollR: 0.3 };
const ST = { hipY: 0.89, twist: -0.45, lean: 0.1, cLean: 0.08, cTwist: -0.05, hPitch: 0.12 };
const ARMS = ['handL', 'handR', 'elbL', 'elbR', 'rollL', 'rollR'];
const TORSO = ['pos', 'yaw', 'hipY', 'twist', 'lean', 'roll', 'cLean', 'cRoll', 'cTwist', 'hPitch', 'hYaw', 'hRoll'];

function base(pos, yaw) {
  const lf = L2W(pos[0], pos[1], yaw, 0, -0.12), rf = L2W(pos[0], pos[1], yaw, 0, 0.12);
  return {
    pos: pos.slice(), yaw, hipY: 0.965, twist: 0, lean: 0.02, roll: 0, cLean: 0, cRoll: 0, cTwist: 0,
    hPitch: 0.03, hYaw: 0, hRoll: 0, look: 1,
    footL: [lf[0], 0.085, lf[1]], footR: [rf[0], 0.085, rf[1]], fyL: yaw + 0.12, fyR: yaw - 0.12,
    fpL: 0, fpR: 0, frL: 0, frR: 0, faL: 0, faR: 0,
    kneeL: [1, 0, -0.22], kneeR: [1, 0, 0.22], ...RELAX, idle: 1, blink: 0,
  };
}

const V3 = (a) => new THREE.Vector3().fromArray(a);

export function buildChoreo() {
  const events = [];   // audio events in tau
  const fx = [];       // visual effects in tau
  const ev = (type, t, o = {}) => events.push({ type, t, ...o });

  // ======================================================== DAVI (part A)
  const d = new Seq(base([-1.02, 0], 0));
  // 0–2 s: confrontation — steps into stance, raises guard
  const s1 = stance(-1.0, 0, 0, 0.45);
  d.hold(0.36, ...TORSO, ...ARMS);
  d.hold(0.42, 'footL', 'fyL'); d.at(0.8, { footL: s1.footL, fyL: s1.fyL });
  d.hold(0.6, 'footR', 'fyR'); d.at(0.98, { footR: s1.footR, fyR: s1.fyR });
  d.at(1.0, { pos: s1.pos, ...ST });
  d.at(0.98, { ...GD });
  const s2 = stance(-0.92, 0, 0, 0.5);
  d.hold(1.42, 'footL'); d.at(1.6, { footL: s2.footL });
  d.hold(1.4, 'pos'); d.at(1.8, { pos: s2.pos });
  d.hold(1.55, 'footR'); d.at(1.78, { footR: s2.footR });

  // 2–4 s: lateral slip
  d.hold(2.4, 'pos', 'hipY', 'roll', 'cRoll', 'lean', 'twist', 'footL', 'fyL');
  d.at(2.62, { pos: [-0.98, -0.27], hipY: 0.82, roll: -0.3, cRoll: -0.22, lean: 0.12, twist: -0.62 });
  d.at(2.58, { footL: [-0.66, 0.085, -0.42], fyL: -0.35 });
  d.hold(2.56, 'footR', 'fyR'); d.at(2.84, { footR: [-1.2, 0.085, -0.15] });
  d.hold(2.4, ...ARMS); d.at(2.6, { handL: [0.27, 0.34, -0.08], handR: [0.13, 0.34, 0.08] });
  const D2 = [-0.95, -0.3], L2 = [0.28, 0.0];
  const y2 = faceYaw(D2, L2);
  const s3 = stance(D2[0], D2[1], y2, 0.5);
  d.hold(2.9, 'pos', 'hipY', 'roll', 'cRoll', 'lean', 'twist', 'yaw');
  d.at(3.4, { pos: s3.pos, hipY: 0.89, roll: 0, cRoll: 0, lean: 0.1, twist: -0.45, yaw: y2 });
  d.at(3.1, { ...GD });
  d.hold(3.05, 'footL', 'fyL'); d.at(3.3, { footL: s3.footL, fyL: s3.fyL });
  d.hold(3.25, 'footR', 'fyR'); d.at(3.55, { footR: s3.footR, fyR: s3.fyR });

  // 4–7 s: high forearm block, then one step back
  const tB = W(4.92);
  d.hold(4.45, 'handL', 'elbL', 'rollL', 'hipY', 'roll', 'cRoll', 'hPitch', 'twist', 'cTwist');
  d.at(4.78, { handL: [0.2, 0.39, -0.26], elbL: [0.25, -1, -0.95], rollL: 1.25, hipY: 0.86, roll: 0.1, cRoll: 0.12, hPitch: 0.22, twist: -0.32, cTwist: 0.05 });
  d.hold(tB, 'handL', 'elbL', 'rollL', 'hipY', 'roll', 'cRoll', 'twist');
  // recoil
  const D4 = [-1.26, -0.17], L4 = [0.16, -0.04];
  const y4 = faceYaw(D4, L4);
  const s4 = stance(D4[0], D4[1], y4, 0.45);
  d.at(tB + 0.07, { handL: [0.16, 0.41, -0.17], roll: 0.24, cRoll: 0.22, twist: -0.2, hipY: 0.84 });
  d.hold(tB + 0.005, 'pos', 'yaw', 'footR', 'fyR', 'footL', 'fyL');
  d.at(tB + 0.17, { pos: [s3.pos[0] * 0.4 + s4.pos[0] * 0.6, s3.pos[1] * 0.4 + s4.pos[1] * 0.6] });
  d.at(tB + 0.28, { footR: s4.footR, fyR: s4.fyR });
  d.hold(tB + 0.2, 'footL'); d.at(tB + 0.52, { footL: s4.footL, fyL: s4.fyL });
  d.at(tB + 0.55, { pos: s4.pos, yaw: y4 });
  d.at(tB + 0.55, { ...GD });
  d.at(tB + 0.65, { roll: 0, cRoll: 0, hipY: 0.89, hPitch: 0.12, twist: -0.45, cTwist: -0.05 });
  // breathing reset, tiny weight shifts
  d.at(6.2, { hipY: 0.875, lean: 0.13 }); d.at(6.8, { hipY: 0.885, lean: 0.11 });

  const dTrackA = d.build();

  // ======================================================== LÉO
  const l = new Seq(base([1.02, 0], PI));
  l.at(0.01, { fyL: PI + 0.12, fyR: PI - 0.12 });
  // cocky neck roll, then snaps into stance
  l.at(0.3, { hRoll: 0.28, hPitch: -0.05 }); l.at(0.6, { hRoll: -0.12 }); l.at(0.85, { hRoll: 0.06, hPitch: -0.04 });
  const ls1 = stance(1.0, 0, PI, 0.45);
  l.hold(0.55, 'pos', 'hipY', 'twist', 'lean', 'cLean', 'cTwist', ...ARMS);
  l.hold(0.58, 'footL', 'fyL'); l.at(0.88, { footL: ls1.footL, fyL: ls1.fyL });
  l.hold(0.72, 'footR', 'fyR'); l.at(1.02, { footR: ls1.footR, fyR: ls1.fyR });
  l.at(1.0, { pos: ls1.pos, hipY: 0.88, twist: -0.45, lean: 0.06, cLean: 0.06, cTwist: -0.05 });
  l.at(0.95, { ...GL });
  // bouncing on the balls of the feet
  const bounce = (t, up) => l.at(t, { hipY: up ? 0.9 : 0.86, fpL: up ? 0.22 : 0.05, fpR: up ? 0.25 : 0.06 });
  bounce(1.2, 1); bounce(1.4, 0); bounce(1.6, 1); bounce(1.8, 0); bounce(1.98, 1);
  l.at(1.3, { hPitch: -0.02 });

  // 2–4 s: lunge + right cross
  const ls2 = stance(0.2, 0.0, PI, 0.6);
  l.hold(2.0, 'footL', 'pos', 'lean'); l.at(2.25, { footL: ls2.footL });
  l.at(2.36, { pos: ls2.pos, lean: 0.18 });
  l.at(2.2, { hipY: 0.86, fpL: 0, fpR: 0.1 });
  l.hold(2.1, 'footR'); l.at(2.4, { footR: ls2.footR });
  l.hold(2.4, 'twist', 'cTwist', ...ARMS, 'fyR', 'fpR', 'pos', 'lean', 'hipY');
  const punchFoot = [ls2.footR[0], 0.11, ls2.footR[2]];
  l.at(2.665, {
    twist: 0.28, cTwist: 0.2, elbR: [-0.2, -0.4, 1], rollR: 1.45,
    handL: [0.14, 0.34, -0.08], elbL: [-0.2, -1, -0.4], fyR: ls2.fyR + 0.65, fpR: 0.55,
    pos: [ls2.pos[0] - 0.13, ls2.pos[1]], lean: 0.27, hipY: 0.85,
  }, 'smooth');
  l.hold(2.4, 'footR'); l.at(2.6, { footR: punchFoot });
  {
    const headT = solvePose(dTrackA(2.4), null).headPos.clone();
    const LS = solvePose(l.build()(2.665), null);
    const sh = LS.shR.clone(), dir = headT.clone().sub(sh).normalize();
    const target = sh.clone().addScaledVector(dir, 0.6);
    const local = target.applyMatrix4(LS.chest.clone().invert());
    l.at(2.665, { handR: local.toArray() }, 'smooth');
    globalThis.__punch = { reach: headT.distanceTo(sh) };
  }
  l.hold(2.73, 'twist', 'cTwist', ...ARMS, 'pos', 'lean');
  l.at(3.02, { ...GL }, 'inOut');
  ev('whoosh', 2.5, { gain: 0.7, pitch: 1.15, dur: 0.28 });
  ev('cloth', 2.63, { gain: 0.5 });
  const yL2 = faceYaw(L2, D2);
  const ls3 = stance(L2[0], L2[1], yL2, 0.5);
  l.at(3.2, { twist: -0.45, cTwist: -0.05, lean: 0.08, hipY: 0.88, pos: ls3.pos, yaw: yL2, fpR: 0, fyR: ls3.fyR });
  l.at(3.1, { footR: ls3.footR });
  l.hold(3.15, 'footL', 'fyL'); l.at(3.45, { footL: ls3.footL, fyL: ls3.fyL });
  bounce(3.65, 1); bounce(3.85, 0);

  // 4–7 s: roundhouse kick into Davi's forearm block
  const atk = (() => { const dx = D2[0] - L2[0], dz = D2[1] - L2[1], n = Math.hypot(dx, dz); return [dx / n, dz / n]; })();
  const stepIn = [ls3.footL[0] + atk[0] * 0.1, 0.085, ls3.footL[2] + atk[1] * 0.1 + 0.04];
  l.hold(4.0, 'footL', 'fyL', 'pos', 'hipY', 'fpL', 'fpR');
  l.at(4.22, { footL: stepIn, fyL: yL2 + 0.2 });
  l.at(4.38, { pos: [stepIn[0] - atk[0] * 0.06, stepIn[2] - atk[1] * 0.06], hipY: 0.9, fpL: 0, fpR: 0.3 });
  l.hold(4.3, 'twist', 'lean', 'roll', 'cRoll', 'cTwist', 'fpL', ...ARMS);
  l.at(4.62, { twist: 0.45, lean: -0.05, roll: -0.2, cTwist: 0.05, fyL: yL2 + 1.1, fpL: 0.3 });
  l.at(4.55, { handR: [-0.12, -0.12, 0.34], elbR: [-1, 0, 0.3], handL: [0.22, 0.34, -0.1] });
  l.at(4.62, { footL: [stepIn[0], 0.11, stepIn[2]] });
  // kicking leg path
  l.hold(4.32, 'footR', 'kneeR', 'faR', 'fyR', 'fpR');
  const rear = ls3.footR;
  l.at(4.48, { footR: [rear[0] - atk[0] * 0.05, 0.32, rear[2] - 0.12], fpR: 0.6, kneeR: [0.6, 0.2, 1] });
  // contact frame: torso first, then leg target from Davi's real block arm
  l.at(tB, { twist: 1.25, lean: -0.3, roll: -0.5, cRoll: -0.2, cTwist: 0.15, hipY: 0.97, fyL: yL2 + 1.65, pos: [stepIn[0] - atk[0] * 0.02, stepIn[2] - atk[1] * 0.02] }, 'linear');
  l.at(tB, { handR: [-0.18, 0.0, 0.42], elbR: [-1, 0.3, 0.2] });
  {
    const P = l.build()(tB);
    const LS = solvePose(P, null);
    const DS = solvePose(dTrackA(tB), null);
    const arm = new THREE.Vector3().lerpVectors(DS.elbL, DS.wrL, 0.62);
    const hip = LS.hipR.clone();
    const dir = arm.clone().sub(hip); const dist = dir.length(); dir.normalize();
    // outer surface of the forearm (towards the kicker)
    const contact = arm.clone().addScaledVector(dir, -0.055);
    const ankle = hip.clone().addScaledVector(dir, Math.min(0.875, contact.distanceTo(hip) + 0.12));
    const side = new THREE.Vector3(-atk[1], 0, atk[0]); // horizontal perpendicular
    const chamber = hip.clone().addScaledVector(side, -0.05).add(new THREE.Vector3(atk[0] * 0.1, -0.33, atk[1] * 0.1));
    const pre = ankle.clone().addScaledVector(dir, -0.22).addScaledVector(side, -0.22);
    pre.y = ankle.y - 0.05;
    l.at(4.72, { footR: chamber.toArray(), kneeR: [0.4, 0.35, 1], faR: 0.6, fpR: 1.0 });
    l.at(tB - 0.07, { footR: pre.toArray(), faR: 0.9 }, 'in2');
    l.at(tB, { footR: ankle.toArray(), kneeR: [0.2, 0.2, 1], faR: 0.95 }, 'linear');
    fx.push({ type: 'impact', t: tB, pos: contact.toArray(), size: 0.9, color: [1.0, 0.82, 0.55] });
    events.push({ type: 'block', t: tB, gain: 1.0 });
    ev('whoosh', tB - 0.2, { gain: 1.0, pitch: 0.8, dur: 0.3 });
    globalThis.__contactB = { dist, hipToContact: contact.distanceTo(hip) };
    // rebound
    l.hold(tB + 0.02, 'footR', 'twist', 'lean', 'roll', 'cRoll', 'hipY', 'cTwist', 'pos');
    const reb = chamber.clone().addScaledVector(side, -0.12); reb.y += 0.05;
    l.at(tB + 0.2, { footR: reb.toArray(), faR: 0.5, kneeR: [0.6, 0.4, 1] });
    l.at(tB + 0.45, { footR: rear, faR: 0, fpR: 0, fyR: ls3.fyR, kneeR: [1, 0, 0.22] });
  }
  l.at(tB + 0.5, { twist: -0.45, lean: 0.08, roll: 0, cRoll: 0, hipY: 0.88, cTwist: -0.05, fyL: ls3.fyL, fpL: 0, pos: ls3.pos });
  l.at(tB + 0.42, { footL: ls3.footL });
  l.at(tB + 0.45, { ...GL });
  // confident shake-off + advance
  l.at(5.85, { cRoll: 0.12, hRoll: 0.18, hPitch: -0.12 }); l.at(6.1, { cRoll: -0.08, hRoll: 0.1 }); l.at(6.3, { cRoll: 0, hRoll: 0.05, hPitch: -0.02 });
  const yL4 = faceYaw(L4, D4);
  const ls4 = stance(L4[0], L4[1], yL4, 0.5);
  l.hold(6.3, 'footL', 'fyL', 'pos', 'yaw'); l.at(6.55, { footL: ls4.footL, fyL: ls4.fyL });
  l.at(6.75, { pos: ls4.pos, yaw: yL4 });
  l.hold(6.45, 'footR', 'fyR'); l.at(6.78, { footR: ls4.footR, fyR: ls4.fyR });

  // 7–10 s: Léo reads the spin, raises a double forearm guard
  const tK = W(8.3);
  const LGuard = { handL: [0.28, 0.36, -0.07], handR: [0.28, 0.34, 0.07], elbL: [0.5, -1, -0.25], elbR: [0.5, -1, 0.25], rollL: 1.3, rollR: 1.3 };
  l.hold(7.35, ...ARMS, 'lean', 'hipY', 'hPitch', 'twist');
  l.at(7.62, { ...LGuard, lean: 0.17, hipY: 0.86, hPitch: 0.18, twist: -0.3 });
  l.hold(tK, ...ARMS, 'lean', 'hipY', 'hPitch', 'twist', 'pos', 'footL', 'footR', 'cLean', 'roll', 'cRoll');
  const LgS = solvePose(l.build()(tK), null);
  const guardC = new THREE.Vector3().addVectors(
    new THREE.Vector3().lerpVectors(LgS.elbL, LgS.wrL, 0.35),
    new THREE.Vector3().lerpVectors(LgS.elbR, LgS.wrR, 0.35)).multiplyScalar(0.5);

  // knocked back, stumbles, loses balance and falls onto the tatami
  const bk = (() => { const dx = L4[0] - D4[0], dz = L4[1] - D4[1], n = Math.hypot(dx, dz); return [dx / n, dz / n]; })();
  const pp = [-bk[1], bk[0]];
  const LP = (back, side = 0) => [ls4.pos[0] + bk[0] * back + pp[0] * side, ls4.pos[1] + bk[1] * back + pp[1] * side];
  const LF = (f, back, side, y = 0.085) => [f[0] + bk[0] * back + pp[0] * side, y, f[2] + bk[1] * back + pp[1] * side];
  const k = tK;
  l.at(k + 0.1, { handL: [0.14, 0.36, -0.09], handR: [0.14, 0.35, 0.09], lean: -0.28, cLean: -0.25, hPitch: -0.2, hipY: 0.9, pos: LP(0.2) }, 'out');
  l.at(k + 0.4, { footR: LF(ls4.footR, 0.42, -0.04) });
  l.at(k + 0.4, { pos: LP(0.48, 0.03), lean: -0.36 });
  l.at(k + 0.66, { footL: LF(ls4.footL, 0.62, -0.1) });
  l.at(k + 0.55, { handL: [0.05, 0.42, -0.5], handR: [0.1, 0.35, 0.5], elbL: [0, 0.4, -1], elbR: [0, 0.4, 1], rollL: 0, rollR: 0 });
  l.at(k + 0.75, { pos: LP(0.78, -0.04), lean: -0.48, roll: 0.12, hipY: 0.86, cLean: -0.3, hPitch: -0.28 });
  l.at(k + 0.85, { handL: [0.28, 0.5, -0.42], handR: [0.22, 0.1, 0.55] });
  l.at(k + 0.98, { footR: LF(ls4.footR, 0.95, 0.06), fpR: 0.0 });
  l.at(k + 1.05, { pos: LP(1.04, 0.0), lean: -0.62, roll: -0.08, hipY: 0.74 });
  l.at(k + 1.15, { handL: [-0.05, 0.15, -0.6], handR: [0.3, 0.5, 0.4] });
  // sit-fall (heel catches, legs buckle)
  const fallT = k + 1.52;
  l.at(fallT, { pos: LP(1.36, 0.02), hipY: 0.15, lean: -0.38, roll: 0.04, cLean: 0.12, hPitch: 0.25, look: 0.4 }, 'in2');
  l.at(fallT - 0.05, { footL: LF(ls4.footL, 0.55, -0.04), footR: LF(ls4.footR, 0.75, 0.0), fpL: 0, fpR: 0 });
  l.at(fallT, { handL: [0.32, 0.12, -0.32], handR: [0.32, 0.12, 0.32], elbL: [-0.3, 0.2, -1], elbR: [-0.3, 0.2, 1] });
  // roll onto the back, breakfall slap
  const slapT = fallT + 0.32;
  l.at(slapT, { pos: LP(1.62, 0.02), hipY: 0.12, lean: -1.42, cLean: 0.18, hPitch: 0.42, roll: 0 }, 'inOut');
  l.at(fallT + 0.2, { handL: [0.32, 0.45, -0.45], handR: [0.32, 0.45, 0.45] });
  l.at(slapT, { handL: [-0.08, 0.02, -0.55], handR: [-0.08, 0.02, 0.55], elbL: [0.2, 0, -1], elbR: [0.2, 0, 1], rollL: 1.5, rollR: 1.5 }, 'in2');
  l.at(fallT + 0.22, { footL: LF(ls4.footL, 0.95, -0.06, 0.34), footR: LF(ls4.footR, 1.12, 0.02, 0.4), fpL: 0.5, fpR: 0.5 });
  l.at(slapT + 0.28, { footL: LF(ls4.footL, 0.95, -0.12, 0.085), footR: LF(ls4.footR, 1.08, 0.12, 0.085), fpL: 0, fpR: 0, kneeL: [0.6, 1, -0.2], kneeR: [0.6, 1, 0.2] });
  l.at(slapT + 0.6, { hPitch: 0.15, cLean: 0.08, look: 0.0 });
  l.at(slapT + 1.4, { hPitch: 0.35, cLean: 0.16 });
  fx.push({ type: 'dust', t: fallT, pos: [...LP(1.36, 0.02).slice(0, 1), 0.02, LP(1.36, 0.02)[1]], size: 0.8 });
  fx.push({ type: 'dust', t: slapT, pos: [...LP(1.9, 0).slice(0, 1), 0.02, LP(1.9, 0)[1]], size: 1.3 });
  ev('fall', fallT, { gain: 0.9 });
  ev('slap', slapT, { gain: 1.0 });
  ev('fall', slapT + 0.01, { gain: 0.8 });
  ev('crowd', k + 0.05, { gain: 1.0, dur: 3.2 });

  // ======================================================== DAVI (part B) — spinning back kick
  const y5 = y4;
  const piv = s4.front;  // pivot on lead foot
  const ux = [L4[0] - D4[0], L4[1] - D4[1]], un = Math.hypot(...ux), u = [ux[0] / un, ux[1] / un];
  d.hold(7.0, 'pos', 'hipY', 'lean', 'hPitch', 'footL', 'fyL', 'fpL');
  d.at(7.22, { pos: [s4.pos[0] + (piv[0] - s4.pos[0]) * 0.8, s4.pos[1] + (piv[1] - s4.pos[1]) * 0.8], hipY: 0.87, lean: 0.14, hPitch: 0.16 });
  const yK = y5 - PI - 0.28;
  d.hold(7.16, 'yaw', 'twist', 'cTwist', 'look', 'hYaw', ...ARMS);
  d.at(7.66, { yaw: yK, twist: 0.0, cTwist: -0.15 }, 'inOut');
  d.at(7.32, { look: 0 });
  d.at(7.4, { hYaw: -1.2 });
  d.at(7.5, { handL: [0.2, 0.32, -0.14], handR: [0.18, 0.2, 0.16], elbR: [-0.6, -1, 0.3] });
  d.at(7.3, { fyL: y5 - 0.7, fpL: 0.3, footL: [piv[0], 0.11, piv[1]] });
  d.at(7.66, { fyL: yK + 0.4 });
  d.hold(7.32, 'footR', 'fyR', 'fpR', 'kneeR', 'faR', 'frR');
  {
    // chamber: knee drawn up in front (away from target), heel cocked toward target
    const back = [-u[0], -u[1]];
    const pivP = [piv[0] - u[0] * 0.02, piv[1] - u[1] * 0.02];
    const chamber = [pivP[0] + back[0] * 0.14, 0.5, pivP[1] + back[1] * 0.14];
    d.at(7.5, { footR: [pivP[0] + back[0] * 0.05 + 0.02, 0.24, pivP[1] + back[1] * 0.05 + 0.12], fpR: 0.5, fyR: yK + 0.3 });
    d.at(7.74, { footR: chamber, kneeR: [1, -0.6, 0.15], fpR: 1.4, fyR: yK, faR: 0 });
    d.at(7.66, { pos: [pivP[0] + back[0] * 0.04, pivP[1] + back[1] * 0.04], hipY: 0.9, lean: 0.4, cLean: 0.12, roll: 0.0 });
    // extension to impact
    const kickPose = { lean: 0.58, cLean: 0.18, roll: -0.22, hipY: 0.95, cTwist: -0.3, pos: [pivP[0] + back[0] * 0.1, pivP[1] + back[1] * 0.1], hYaw: -1.25 };
    d.at(tK, kickPose, 'out2');
    d.at(tK, { handL: [0.3, 0.25, -0.2], handR: [0.05, 0.05, 0.42], elbR: [-1, 0, 0.6] });
    const P = d.build()(tK);
    const DS = solvePose(P, null);
    const hip = DS.hipR.clone();
    const dir = guardC.clone().sub(hip).normalize();
    const heelOff = 0.105; // ankle sits this far behind the heel's striking surface
    const ankle = guardC.clone().addScaledVector(dir, -heelOff);
    globalThis.__contactK = { hipToAnkle: ankle.distanceTo(hip) };
    let kickYaw = Math.atan2(-(dir.z), dir.x) + PI; // toes point away from target
    kickYaw += 2 * PI * Math.round((yK - kickYaw) / (2 * PI));
    d.at(tK, { footR: ankle.toArray(), kneeR: [0.3, -1, 0], fpR: 1.45, fyR: kickYaw }, 'out2');
    fx.push({ type: 'impact', t: tK, pos: guardC.toArray(), size: 1.5, color: [1.0, 0.9, 0.7], big: true });
    events.push({ type: 'kick', t: tK, gain: 1.0 });
    ev('whoosh', tK - 0.32, { gain: 1.0, pitch: 0.65, dur: 0.6 });
    ev('cloth', tK - 0.02, { gain: 0.9 });
    ev('pivot', 7.25, { gain: 0.6 });
    ev('riser', W(7.55), { gain: 0.9 });
    // rebound & land forward into southpaw, finishing the turn
    const yS = y5 - 2 * PI;
    const c6 = [piv[0] + u[0] * 0.27, piv[1] + u[1] * 0.27];
    const s6 = stance(c6[0], c6[1], yS, 0.45, true);
    d.hold(tK + 0.03, 'footR', 'kneeR', 'fpR', 'fyR', 'pos', 'lean', 'hipY', 'cLean', 'roll', 'cTwist', 'yaw', 'twist', 'hYaw', 'look', ...ARMS);
    d.at(tK + 0.2, { footR: [chamber[0] + u[0] * 0.05, 0.48, chamber[2] + u[1] * 0.05], kneeR: [1, -0.4, 0.2], fpR: 1.0 });
    d.at(tK + 0.45, { footR: s6.footR, fpR: 0, fyR: s6.fyR, kneeR: [1, 0, 0.22] });
    d.at(tK + 0.5, { yaw: yS, twist: 0.45, pos: s6.pos, lean: 0.1, hipY: 0.88, cLean: 0.08, roll: 0, cTwist: 0.05 }, 'inOut');
    d.at(tK + 0.5, { hYaw: 0, look: 1, ...GD_S });
    d.hold(tK + 0.25, 'footL', 'fyL', 'fpL'); d.at(tK + 0.55, { footL: s6.footL, fyL: s6.fyL, fpL: 0 });
    // switch back to orthodox — "recupera a posição de combate"
    const yF = yS; const c7 = [c6[0] - u[0] * 0.08, c6[1] - u[1] * 0.08];
    const s7 = stance(c7[0], c7[1], yF, 0.47);
    d.hold(tK + 0.9, 'footR', 'fyR', 'pos', 'twist', ...ARMS);
    d.at(tK + 1.2, { footR: s7.footR, fyR: s7.fyR });
    d.hold(tK + 1.05, 'footL', 'fyL'); d.at(tK + 1.32, { footL: s7.footL, fyL: s7.fyL });
    d.at(tK + 1.35, { pos: s7.pos, twist: -0.45, ...GD });
    d.at(tK + 1.6, { hipY: 0.885, lean: 0.11, hPitch: 0.14 });
    d.at(10.0, { look: 1 }); d.at(10.6, { hipY: 0.875, lean: 0.12, hPitch: 0.06, cLean: 0.1, look: 0.3 });
    d.at(11.4, { hipY: 0.88, hPitch: 0.03 });
    globalThis.__davEnd = { c7, yF };
  }
  // blinks
  for (const bt of [1.6, 5.8, 9.9, 10.75]) { d.at(bt - 0.06, { blink: 0 }); d.at(bt, { blink: 1 }); d.at(bt + 0.09, { blink: 0 }); }
  for (const bt of [1.2, 3.7, 6.6]) { l.at(bt - 0.06, { blink: 0 }); l.at(bt, { blink: 1 }); l.at(bt + 0.09, { blink: 0 }); }

  // idle amount
  d.at(7.0, { idle: 1 }); d.at(7.2, { idle: 0 }); d.at(tK + 0.8, { idle: 0 }); d.at(tK + 1.4, { idle: 1 });
  l.at(7.4, { idle: 1 }); l.at(7.6, { idle: 0.3 }); l.at(k + 1.6, { idle: 0.3 }); l.at(k + 2.2, { idle: 1.2 });

  // footstep audio from foot keys
  for (const [seq, who] of [[d, 'D'], [l, 'L']]) {
    for (const foot of ['footL', 'footR']) {
      const ks = seq.keys.filter((kk) => kk.f[foot]).sort((a, b) => a.t - b.t);
      let prev = seq.defaults[foot];
      for (const kk of ks) {
        const v = kk.f[foot];
        const dd = Math.hypot(v[0] - prev[0], v[2] - prev[2]);
        if ((dd > 0.05 && v[1] < 0.14) || (prev[1] > 0.2 && v[1] < 0.14)) ev('step', kk.t, { gain: Math.min(1, 0.35 + dd * 0.8), who });
        prev = v;
      }
    }
  }

  return { davi: d.build(), leo: l.build(), events, fx, tB, tK, fallT, slapT, D4, L4 };
}
