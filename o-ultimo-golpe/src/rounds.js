// Extended cut: intro, Round 1 and Round 2. Keys are in each section's LOCAL
// animation time (Seq.off holds the section start in global tau).
import * as THREE from 'three';
import { warp } from './anim.js';
import { solvePose } from './fighter.js';
import { stance, faceYaw, base, RELAX, GD, GL, ST, ARMS, TORSO } from './choreo.js';

const PI = Math.PI;
const V = (a) => new THREE.Vector3().fromArray(a);
const pose = (seq, t) => solvePose(seq.build()(t), null);
const inv = (m) => m.clone().invert();
const toChest = (S, p) => p.clone().applyMatrix4(inv(S.chest)).toArray();

// wrist target (chest-local) that sends the hand from the shoulder towards a world point
function aim(seq, t, side, target, over = 0, reach = 0.553) {
  const S = pose(seq, t), sh = S['sh' + side];
  const dir = target.clone().sub(sh), dist = dir.length(); dir.normalize();
  const p = sh.clone().addScaledVector(dir, Math.min(reach, dist + over));
  return { local: toChest(S, p), dist, dir, wrist: p };
}
// ankle target (world) along hip -> target
function kick(seq, t, side, target, over = 0, reach = 0.872) {
  const S = pose(seq, t), hip = S['hip' + side];
  const dir = target.clone().sub(hip), dist = dir.length(); dir.normalize();
  const p = hip.clone().addScaledVector(dir, Math.min(reach, dist + over));
  return { ankle: p, dist, dir, hip };
}
function stepTo(seq, s, t0, t1, frontFirst = true, south = false) {
  const front = south ? 'R' : 'L', rear = south ? 'L' : 'R';
  const [a, b] = frontFirst ? [front, rear] : [rear, front];
  const mid = t0 + (t1 - t0) * 0.5;
  seq.hold(t0, 'foot' + a, 'fy' + a, 'pos', 'yaw');
  seq.at(mid + 0.04, { ['foot' + a]: s['foot' + a], ['fy' + a]: s['fy' + a] });
  seq.hold(mid - 0.06, 'foot' + b, 'fy' + b);
  seq.at(t1, { ['foot' + b]: s['foot' + b], ['fy' + b]: s['fy' + b] });
  seq.at(t1, { pos: s.pos, yaw: s.yaw });
}
function blink(seq, ...ts) { for (const t of ts) { seq.at(t - 0.06, { blink: 0 }); seq.at(t, { blink: 1 }); seq.at(t + 0.09, { blink: 0 }); } }
const rotAbout = (p, piv, a) => {
  const dx = p[0] - piv[0], dz = p[2] - piv[2];
  return [piv[0] + dx * Math.cos(a) + dz * Math.sin(a), p[1], piv[2] - dx * Math.sin(a) + dz * Math.cos(a)];
};

export const LSTART = { hipY: 0.88, twist: -0.45, lean: 0.06, cLean: 0.06, cTwist: -0.05, hPitch: -0.02 };

// ------------------------------------------------------------------ intro
export function buildIntro(d, l) {
  d.off = l.off = 0;
  l.at(0.01, { fyL: PI + 0.12, fyR: PI - 0.12 });
  // split-screen portraits: cocky neck roll vs calm focus
  l.at(0.9, { hPitch: -0.08 }); l.at(1.15, { hRoll: 0.28 }); l.at(1.45, { hRoll: -0.12 }); l.at(1.75, { hRoll: 0.04 });
  d.at(1.0, { hPitch: 0.07 }); blink(d, 1.35); blink(l, 2.1);
  // bow (rei)
  for (const s of [d, l]) {
    s.hold(2.85, 'lean', 'hPitch', 'look', 'cLean');
    s.at(3.25, { lean: 0.5, cLean: 0.12, hPitch: 0.3, look: 0 }, 'inOut');
    s.hold(3.45, 'lean', 'hPitch', 'cLean');
    s.at(3.85, { lean: 0.02, cLean: 0, hPitch: 0.03, look: 1 }, 'inOut');
  }
  // into fighting stance
  const s1 = stance(-1.0, 0, 0, 0.45), ls1 = stance(1.0, 0, PI, 0.45);
  d.hold(4.1, ...TORSO, ...ARMS);
  d.hold(4.15, 'footL', 'fyL'); d.at(4.52, { footL: s1.footL, fyL: s1.fyL });
  d.hold(4.32, 'footR', 'fyR'); d.at(4.7, { footR: s1.footR, fyR: s1.fyR });
  d.at(4.72, { pos: s1.pos, ...ST }); d.at(4.7, { ...GD });
  l.hold(4.2, ...TORSO, ...ARMS);
  l.hold(4.24, 'footL', 'fyL'); l.at(4.52, { footL: ls1.footL, fyL: ls1.fyL });
  l.hold(4.36, 'footR', 'fyR'); l.at(4.66, { footR: ls1.footR, fyR: ls1.fyR });
  l.at(4.68, { pos: ls1.pos, ...LSTART }); l.at(4.62, { ...GL });
}

// ------------------------------------------------------------------ round 1
// Léo: jab -> cross -> hook. Davi: parry, slip, duck, body shot, hook into the cover.
// Léo answers with a push kick that drives Davi back; they circle; Léo taunts.
export function buildR1(d, l, X) {
  const { ev, fx, score, trail, dip } = X;
  const LC = [0.3, 0.0], DC = [-0.8, 0.0];
  const lsA = stance(LC[0], LC[1], PI, 0.5), sA = stance(DC[0], DC[1], 0, 0.5);
  stepTo(l, stance(0.64, 0, PI, 0.5), 0.1, 0.42); stepTo(l, lsA, 0.48, 0.86);
  l.at(0.3, { hipY: 0.86, fpR: 0.15 }); l.at(0.6, { hipY: 0.89, fpR: 0 }); l.at(0.9, { hipY: 0.87 });
  stepTo(d, sA, 0.45, 0.85);

  // --- jab (Léo L) + parry (Davi R)
  const dHead0 = pose(d, 0.95).headPos.clone();
  l.hold(0.97, 'twist', 'cTwist', 'lean', 'pos', 'hipY', ...ARMS);
  l.at(1.14, { twist: -0.64, cTwist: -0.1, lean: 0.17, pos: [lsA.pos[0] - 0.07, lsA.pos[1]] }, 'smooth');
  const jabT = dHead0.clone().add(new THREE.Vector3(0, -0.02, -0.12));
  l.at(1.14, { handL: aim(l, 1.14, 'L', jabT, -0.06).local, elbL: [-0.1, -0.6, -1], rollL: 1.4 }, 'smooth');
  l.at(1.3, { ...GL }, 'inOut');
  d.hold(1.0, ...ARMS, 'twist', 'roll');
  const parryP = pose(l, 1.11).wrL.clone().add(new THREE.Vector3(-0.03, 0, 0.06));
  d.at(1.11, { handR: toChest(pose(d, 1.11), parryP), elbR: [-0.2, -1, 0.6], twist: -0.55, roll: 0.06 }, 'out');
  d.at(1.3, { ...GD, twist: -0.45, roll: 0 });
  ev('whoosh', 0.98, { gain: 0.5, pitch: 1.3, dur: 0.2 }); ev('parry', 1.11, { gain: 0.8 });
  trail('leo', 'wrL', 'elbL', 0.98, 1.14, 0.35, 0.15);

  // --- cross (Léo R) + slip (Davi)
  const dHead1 = pose(d, 1.28).headPos.clone();
  l.hold(1.3, 'twist', 'cTwist', 'lean', 'pos', 'hipY');
  l.at(1.48, { twist: 0.3, cTwist: 0.22, lean: 0.21, pos: [lsA.pos[0] - 0.13, lsA.pos[1]], hipY: 0.85 }, 'smooth');
  l.hold(1.3, 'fyR', 'fpR'); l.at(1.46, { fyR: lsA.fyR + 0.55, fpR: 0.5 });
  l.at(1.48, { handR: aim(l, 1.48, 'R', dHead1, 0.08).local, elbR: [-0.2, -0.4, 1], rollR: 1.45, handL: [0.14, 0.34, -0.08] }, 'smooth');
  d.hold(1.3, 'pos', 'hipY', 'roll', 'cRoll', 'lean', 'twist');
  d.at(1.46, { pos: [sA.pos[0] - 0.02, sA.pos[1] - 0.07], hipY: 0.84, roll: -0.3, cRoll: -0.22, lean: 0.16, twist: -0.6 }, 'out');
  ev('whoosh', 1.32, { gain: 0.7, pitch: 1.1, dur: 0.22 });
  trail('leo', 'wrR', 'elbR', 1.32, 1.48, 0.35, 0.18);

  // --- left hook (Léo) + duck under (Davi)
  const dHead2 = pose(d, 1.55).headPos.clone();
  l.at(1.62, { handR: GL.handR, elbR: GL.elbR, rollR: GL.rollR, handL: [0.15, 0.32, -0.42], elbL: [0, 0.5, -1], rollL: 0.2 });
  l.at(1.6, { fyR: lsA.fyR, fpR: 0.1 });
  l.hold(1.62, 'twist', 'cTwist');
  l.at(1.84, { twist: -0.58, cTwist: -0.35 }, 'smooth');
  d.at(1.76, { pos: [sA.pos[0] - 0.04, sA.pos[1] + 0.05], hipY: 0.63, roll: 0.14, cRoll: 0.1, lean: 0.38, twist: -0.4 }, 'smooth');
  d.at(1.7, { handL: [0.26, 0.36, -0.1], handR: [0.14, 0.36, 0.08] });
  const hookEnd = dHead2.clone().add(new THREE.Vector3(0.05, 0.06, 0.22));
  l.at(1.84, { handL: aim(l, 1.84, 'L', hookEnd, 0.04).local, elbL: [0, 0.6, -1], rollL: 1.4 }, 'smooth');
  l.hold(1.92, 'handL', 'elbL', 'rollL', 'twist', 'cTwist', 'lean', 'pos', 'hipY');
  ev('whoosh', 1.66, { gain: 0.8, pitch: 0.9, dur: 0.26 });
  trail('leo', 'wrL', 'elbL', 1.64, 1.84, 0.35, 0.2);

  // --- body shot (Davi R) — HIT
  const tBody = 2.06;
  d.hold(1.86, 'hipY', 'lean', 'twist', 'cTwist', 'roll', 'cRoll', 'pos', ...ARMS);
  d.at(tBody, { hipY: 0.77, lean: 0.24, twist: 0.32, cTwist: 0.22, roll: 0, cRoll: 0, pos: [sA.pos[0] + 0.06, sA.pos[1] + 0.02] }, 'smooth');
  l.hold(tBody, 'twist', 'cTwist', 'lean', 'pos', 'hipY', 'cLean', 'hPitch', 'footR');
  const LS = pose(l, tBody);
  const belly = new THREE.Vector3(0.15, 0.1, 0).applyMatrix4(LS.abd);
  const bodyA = aim(d, tBody, 'R', belly, -0.1);
  d.at(tBody, { handR: bodyA.local, elbR: [-0.3, -1, 0.5], rollR: 1.4, handL: [0.24, 0.36, -0.08] }, 'in2');
  fx({ type: 'impact', t: tBody, pos: belly.toArray(), size: 0.8 });
  ev('punch', tBody, { gain: 1.0 }); ev('crowd', tBody + 0.05, { gain: 0.7, dur: 1.6 });
  score('D', tBody); dip(tBody, 0.09, 0.06);
  trail('davi', 'wrR', 'elbR', 1.9, tBody, 0.35, 0.2);
  // Léo folds
  l.at(tBody + 0.24, { cLean: 0.4, lean: 0.24, hipY: 0.82, hPitch: 0.36, pos: [LS.pelvis.elements[12] + 0.13, LS.pelvis.elements[14]], twist: -0.3, cTwist: 0 }, 'out');
  l.at(tBody + 0.22, { footR: [lsA.footR[0] + 0.16, 0.085, lsA.footR[2]] });
  l.at(tBody + 0.12, { handL: [0.2, 0.08, -0.1], handR: [0.22, 0.04, 0.1], elbL: [-0.3, -1, -0.4], elbR: [-0.3, -1, 0.4], rollL: 0.3, rollR: 0.3 }, 'out');

  // --- left hook follow-up (Davi) into Léo's forearm cover
  const tHk = 2.44;
  d.at(tBody + 0.18, { handR: GD.handR, elbR: GD.elbR, rollR: GD.rollR });
  d.hold(2.22, 'twist', 'cTwist', 'lean', 'hipY', 'handL', 'elbL');
  d.at(2.28, { handL: [0.16, 0.32, -0.4], elbL: [0, 0.5, -1] });
  d.at(tHk, { twist: -0.62, cTwist: -0.3, lean: 0.18, hipY: 0.83 }, 'smooth');
  l.at(2.38, { handR: [0.2, 0.4, 0.27], elbR: [0.25, -1, 0.95], rollR: 1.25, cLean: 0.18, hPitch: 0.18 });
  l.hold(tHk, 'handR', 'elbR', 'rollR', 'cLean', 'hPitch', 'lean', 'pos', 'twist', 'hipY');
  const LS2 = pose(l, tHk);
  const cover = new THREE.Vector3().lerpVectors(LS2.elbR, LS2.wrR, 0.55);
  const coverOut = cover.clone().add(pose(d, tHk).headPos.clone().sub(cover).setY(0).normalize().multiplyScalar(0.06));
  d.at(tHk, { handL: aim(d, tHk, 'L', coverOut, -0.09).local, elbL: [0, 0.6, -1], rollL: 1.4 }, 'in2');
  fx({ type: 'impact', t: tHk, pos: coverOut.toArray(), size: 0.5 });
  ev('block', tHk, { gain: 0.65 }); ev('whoosh', 2.3, { gain: 0.5, pitch: 1.0, dur: 0.18 });
  trail('davi', 'wrL', 'elbL', 2.3, tHk, 0.35, 0.16);
  d.at(2.62, { ...GD, twist: -0.45, cTwist: -0.05, lean: 0.1, hipY: 0.88 });

  // --- push kick (Léo L) into Davi's crossed forearms — HIT
  const tTeep = 2.86;
  const lRearNow = [lsA.footR[0] + 0.16, 0.085, lsA.footR[2]];
  l.at(2.6, { pos: [lRearNow[0] - 0.12, lRearNow[2] + 0.03], lean: -0.12, cLean: 0.02, hipY: 0.9, hPitch: 0.02, twist: -0.3, ...GL });
  l.hold(2.55, 'footL', 'kneeL', 'fpL', 'faL', 'fyL');
  const LS3 = pose(l, 2.66);
  const fwdL = new THREE.Vector3(-1, 0, 0);
  l.at(2.68, { footL: LS3.hipL.clone().addScaledVector(fwdL, 0.18).setY(0.5).toArray(), kneeL: [1, 0.4, -0.15], fpL: -0.5 });
  l.at(tTeep, { lean: -0.24, pos: [lRearNow[0] - 0.08, lRearNow[2] + 0.03] }, 'smooth');
  const DS = pose(d, tTeep);
  const dBelly = new THREE.Vector3(0.2, 0.04, 0).applyMatrix4(DS.abd);
  const tk = kick(l, tTeep, 'L', dBelly, -0.12, 0.86);
  const sole = tk.ankle.clone().addScaledVector(tk.dir, 0.07).add(new THREE.Vector3(0, 0.05, 0));
  l.at(tTeep, { footL: tk.ankle.toArray(), kneeL: [1, 0.5, -0.1], fpL: -1.15, fyL: PI }, 'out2');
  const perp = new THREE.Vector3(-tk.dir.z, 0, tk.dir.x).normalize();
  d.hold(2.66, ...ARMS, 'hipY', 'lean');
  d.at(2.8, { hipY: 0.85, lean: 0.16 });
  d.at(tTeep - 0.02, {
    handL: toChest(pose(d, tTeep - 0.02), sole.clone().addScaledVector(perp, 0.13).addScaledVector(tk.dir, 0.06)),
    handR: toChest(pose(d, tTeep - 0.02), sole.clone().addScaledVector(perp, -0.13).addScaledVector(tk.dir, 0.06)),
    elbL: [-0.2, -0.4, -1], elbR: [-0.2, -0.4, 1], rollL: 0, rollR: 0,
  });
  fx({ type: 'impact', t: tTeep, pos: sole.toArray(), size: 0.8 });
  ev('kickBody', tTeep, { gain: 0.95 }); ev('whoosh', 2.66, { gain: 0.7, pitch: 0.8, dur: 0.26 }); ev('crowd', tTeep + 0.05, { gain: 0.6, dur: 1.4 });
  score('L', tTeep); dip(tTeep, 0.08, 0.06);
  trail('leo', 'ankleL', 'kneeL', 2.66, tTeep, 0.35, 0.2);
  // Davi driven back two steps
  const sB = stance(DC[0] - 0.42, 0.02, 0, 0.45);
  d.hold(tTeep + 0.01, 'pos', 'footR', 'footL', 'fyR', 'fyL', 'lean', 'hipY');
  d.at(tTeep + 0.18, { pos: [sA.pos[0] - 0.26, sA.pos[1]], lean: -0.12, hipY: 0.87 }, 'out');
  d.at(tTeep + 0.2, { footR: sB.footR, fyR: sB.fyR });
  d.at(tTeep + 0.4, { footL: sB.footL, fyL: sB.fyL });
  d.at(tTeep + 0.5, { pos: sB.pos, lean: 0.1, hipY: 0.89 });
  d.at(tTeep + 0.42, { ...GD });
  // Léo recoils the leg and lands forward
  const lsC = stance(LC[0] + 0.02, 0, PI, 0.5);
  l.hold(tTeep + 0.02, 'footL', 'kneeL', 'fpL', 'fyL', 'lean');
  l.at(tTeep + 0.2, { footL: LS3.hipL.clone().addScaledVector(fwdL, 0.25).setY(0.45).toArray(), fpL: -0.3 });
  l.at(tTeep + 0.38, { footL: lsC.footL, fpL: 0, fyL: lsC.fyL, kneeL: [1, 0, -0.22], lean: 0.08 });
  l.at(tTeep + 0.5, { pos: lsC.pos, twist: -0.45, hipY: 0.88, cLean: 0.06 });
  l.at(tTeep + 0.45, { footR: lsC.footR, fyR: lsC.fyR });

  // --- circle + taunt
  const ang = -0.3;
  const Dc2 = [-1.15, 0.36], Lc2 = [0.18, -0.24];
  const y1 = faceYaw(Dc2, Lc2), y2 = faceYaw(Lc2, Dc2);
  const sMid = stance((sB.pos[0] + Dc2[0]) / 2 - 0.01, (Dc2[1]) / 2, y1 / 2, 0.45);
  stepTo(d, sMid, 3.5, 3.9, false); stepTo(d, stance(Dc2[0], Dc2[1], y1, 0.45), 4.05, 4.45, false);
  d.at(4.0, { twist: -0.45 });
  stepTo(l, stance((lsC.pos[0] + Lc2[0]) / 2 + 0.02, Lc2[1] / 2, PI + (y2 - PI) / 2, 0.5), 3.62, 4.02);
  stepTo(l, stance(Lc2[0], Lc2[1], y2, 0.5), 4.15, 4.55);
  l.hold(4.55, ...ARMS, 'hPitch', 'hRoll', 'cRoll', 'lean');
  l.at(4.85, { handL: [0.12, -0.1, -0.22], handR: [0.08, -0.08, 0.24], elbL: [-1, -0.2, -0.3], elbR: [-1, -0.2, 0.3], hPitch: -0.14, hRoll: 0.16, cRoll: 0.08, lean: 0.0 });
  l.at(5.1, { cRoll: -0.08, hRoll: 0.08 }); l.at(5.3, { cRoll: 0.06 });
  blink(d, 4.7); blink(l, 3.3);
  d.at(5.2, { hPitch: 0.18, hipY: 0.875 });
  X.ang = ang;
  return { end: 5.6 };
}

// ------------------------------------------------------------------ round 2
// Davi: feint + jab (caught), lead roundhouse to the body (elbow block).
// Léo: spinning backfist — Davi ducks under and answers with a low kick to the thigh.
export function buildR2(d, l, X) {
  const { ev, fx, score, trail, dip } = X;
  const s1 = stance(-1.0, 0, 0, 0.45), ls1 = stance(1.0, 0, PI, 0.45);
  d.cut(0, { ...base([-1.0, 0], 0), ...s1, ...ST, ...GD, look: 1, blink: 0, idle: 1 });
  l.cut(0, { ...base([1.0, 0], PI), ...ls1, ...LSTART, ...GL, look: 1, blink: 0, idle: 1 });
  const DC = [-0.62, 0], LC = [0.6, 0];
  const sA = stance(DC[0], DC[1], 0, 0.5), lsA = stance(LC[0], LC[1], PI, 0.5);
  stepTo(d, stance(-0.8, 0, 0, 0.5), 0.12, 0.42); stepTo(d, sA, 0.45, 0.72);
  stepTo(l, lsA, 0.22, 0.6);
  l.at(0.35, { hipY: 0.86, fpR: 0.2 }); l.at(0.62, { hipY: 0.88, fpR: 0 });

  // --- feint jab
  d.hold(0.74, 'handL', 'elbL', 'rollL', 'twist');
  d.at(0.84, { handL: [0.46, 0.3, -0.08], twist: -0.55 }, 'out'); d.at(0.96, { ...GD, twist: -0.45 });
  l.hold(0.8, 'hPitch', 'lean', ...ARMS);
  l.at(0.9, { hPitch: -0.16, lean: -0.04, handL: [0.26, 0.38, -0.09], handR: [0.24, 0.38, 0.09] }, 'out');
  // --- real jab, caught by Léo's right palm
  const tJab = 1.12;
  const lHead = pose(l, 0.98).headPos.clone();
  d.hold(1.0, 'pos', 'lean', 'twist');
  d.at(tJab, { pos: [sA.pos[0] + 0.07, sA.pos[1]], lean: 0.16, twist: -0.64 }, 'smooth');
  const jab = aim(d, tJab, 'L', lHead, -0.2);
  d.at(tJab, { handL: jab.local, elbL: [-0.1, -0.6, -1], rollL: 1.4 }, 'smooth');
  const catchP = jab.wrist.clone().addScaledVector(jab.dir, 0.15);
  l.hold(1.02, 'handR', 'elbR', 'rollR');
  l.at(tJab - 0.01, { handR: toChest(pose(l, tJab - 0.01), catchP), elbR: [0.1, -1, 0.6], rollR: 0.2 }, 'out');
  d.at(1.26, { ...GD, twist: -0.45, lean: 0.1, pos: sA.pos });
  l.at(1.24, { ...GL, hPitch: -0.02, lean: 0.06 });
  ev('whoosh', 1.0, { gain: 0.5, pitch: 1.3, dur: 0.18 }); ev('catch', tJab, { gain: 0.8 });
  trail('davi', 'wrL', 'elbL', 1.0, tJab, 0.35, 0.15);

  // --- Davi lead roundhouse to the body (Léo elbow block) — HIT
  const tRk = 1.56;
  const SK = [sA.footL[0] - 0.03, 0.085, sA.footL[2] + 0.1]; // skip step: rear foot replaces the lead
  const sB = stance(-0.36, 0, 0, 0.5);
  d.hold(1.24, 'pos', 'twist', 'roll', 'lean', 'cRoll', 'hipY', 'fyR', 'fpR', 'footR', 'footL', 'kneeL', 'faL', 'fpL', 'fyL', 'look', 'hYaw');
  d.at(1.36, { pos: [SK[0] + 0.06, SK[2] - 0.06], hipY: 0.9 });
  d.at(1.37, { footR: SK, fyR: sA.fyR - 0.3 }); d.at(1.44, { fyR: sA.fyR - 0.9, fpR: 0.35, footR: [SK[0], 0.1, SK[2]] });
  // Léo presses forward after the catch (half step in)
  l.hold(1.26, 'footL', 'pos', 'footR');
  l.at(1.42, { footL: [lsA.footL[0] - 0.14, 0.085, lsA.footL[2]] });
  l.at(1.5, { pos: [lsA.pos[0] - 0.1, lsA.pos[1]] });
  l.hold(1.3, 'handR', 'elbR', 'rollR', 'cRoll', 'roll');
  l.at(1.48, { handR: [0.13, 0.17, 0.21], elbR: [0.1, -1, 0.55], rollR: 1.2, cRoll: -0.08 });
  d.at(tRk, { twist: -1.25, roll: 0.45, lean: -0.24, cRoll: 0.15, hipY: 0.94, pos: [SK[0] + 0.03, SK[2] - 0.05] }, 'linear');
  d.at(tRk, { handL: [0.26, 0.32, -0.16], handR: [-0.1, -0.08, 0.4], elbR: [-1, 0.2, 0.3] });
  {
    const LS = pose(l, tRk);
    const elbow = new THREE.Vector3().lerpVectors(LS.elbR, LS.wrR, 0.25);
    const DS = pose(d, tRk);
    const out = new THREE.Vector3(0, 0, -1); // Davi's left side
    const hitP = elbow.clone().add(DS.hipL.clone().sub(elbow).setY(0).normalize().multiplyScalar(0.06));
    const k = kick(d, tRk, 'L', hitP, 0.12);
    const chamber = k.hip.clone().addScaledVector(out, 0.12).addScaledVector(k.dir.clone().setY(0).normalize(), 0.08); chamber.y = 0.55;
    const pre = k.ankle.clone().addScaledVector(k.dir, -0.2).addScaledVector(out, 0.22); pre.y -= 0.04;
    d.at(1.4, { footL: chamber.toArray(), kneeL: [0.4, 0.3, -1], faL: 0.6, fpL: 0.9 });
    d.at(tRk - 0.06, { footL: pre.toArray(), faL: 0.9 }, 'in2');
    d.at(tRk, { footL: k.ankle.toArray(), kneeL: [0.2, 0.2, -1], faL: 0.95 }, 'linear');
    fx({ type: 'impact', t: tRk, pos: hitP.toArray(), size: 0.85 });
    ev('kickBody', tRk, { gain: 0.9 }); ev('whoosh', tRk - 0.18, { gain: 0.9, pitch: 0.85, dur: 0.28 }); ev('crowd', tRk + 0.05, { gain: 0.5, dur: 1.0 });
    dip(tRk, 0.08, 0.06);
    trail('davi', 'ankleL', 'kneeL', 1.42, tRk, 0.4, 0.2);
    X.__r2kick = { hipToHit: k.dist };
    // rebound and plant
    d.hold(tRk + 0.02, 'footL', 'kneeL', 'faL', 'fpL', 'twist', 'roll', 'lean', 'cRoll', 'hipY', 'pos', 'fyR', 'fpR', 'footR');
    d.at(tRk + 0.2, { footL: chamber.clone().setY(0.5).toArray(), faL: 0.4 });
    d.at(tRk + 0.4, { footL: sB.footL, faL: 0, fpL: 0, kneeL: [1, 0, -0.22], fyL: sB.fyL });
    d.at(tRk + 0.42, { twist: -0.45, roll: 0, lean: 0.12, cRoll: 0, hipY: 0.88, pos: sB.pos, fyR: sB.fyR, fpR: 0, footR: sB.footR });
    d.at(tRk + 0.36, { ...GD });
  }
  // Léo absorbs
  l.at(tRk + 0.12, { roll: 0.12, cRoll: 0.06, pos: [lsA.pos[0] + 0.07, lsA.pos[1] + 0.04] }, 'out');
  l.at(tRk + 0.3, { roll: 0, cRoll: 0, ...GL });
  l.at(tRk + 0.34, { footL: lsA.footL }); l.at(tRk + 0.4, { pos: [lsA.pos[0] + 0.03, lsA.pos[1] + 0.02] });

  // --- Léo spinning backfist; Davi ducks
  const piv = lsA.footL;
  const tSp0 = 1.96, tBf = 2.3, tSp1 = 2.46;
  l.hold(tSp0, 'yaw', 'twist', 'pos', 'footL', 'fyL', 'fpL', 'footR', 'fyR', 'look', 'hYaw', ...ARMS, 'lean');
  const y0 = PI;
  const spinKeys = [[2.1, -0.5 * PI], [2.2, -PI], [tBf, -1.5 * PI], [tSp1, -2 * PI]];
  for (const [t, a] of spinKeys) {
    const rp = rotAbout(lsA.footR, piv, a);
    l.at(t, { yaw: y0 + a, footR: [rp[0], t === tSp1 ? 0.085 : 0.12, rp[2]], fyR: lsA.fyR + a, fyL: lsA.fyL + a, pos: (() => { const q = rotAbout([lsA.pos[0], 0, lsA.pos[1]], piv, a); return [piv[0] + (q[0] - piv[0]) * 0.45, piv[2] + (q[2] - piv[2]) * 0.45]; })() }, 'linear');
  }
  l.at(2.02, { twist: -0.15, lean: 0.12, footL: [piv[0], 0.1, piv[2]], fpL: 0.3 });
  l.at(2.04, { look: 0 }); l.at(2.12, { hYaw: -1.15 }); l.at(tBf, { hYaw: -0.9 }); l.at(tSp1 + 0.05, { hYaw: 0, look: 1 });
  l.at(2.16, { handR: [0.16, 0.3, -0.18], elbR: [-0.2, -0.2, -1], rollR: 0.3 });
  const dHead = pose(d, 2.05).headPos.clone();
  l.at(tBf, { handR: aim(l, tBf, 'R', dHead, 0.1).local, elbR: [-0.3, 0.3, 1], rollR: -1.2 }, 'in2');
  l.at(tSp1 + 0.08, { ...GL, twist: -0.45, lean: 0.06, footL: lsA.footL, fpL: 0 });
  ev('whoosh', 2.14, { gain: 1.0, pitch: 0.75, dur: 0.34 }); ev('pivot', 2.0, { gain: 0.6 });
  dip(2.1, 0.5, 0.4, 0.08); // slow motion as the backfist passes over Davi
  trail('leo', 'wrR', 'elbR', 2.18, tBf, 0.35, 0.22);
  d.hold(2.12, 'hipY', 'lean', 'roll', 'cRoll', 'pos', 'twist', ...ARMS);
  d.at(2.27, { hipY: 0.63, lean: 0.38, roll: -0.12, cRoll: -0.1, pos: [sB.pos[0] - 0.03, sB.pos[1] - 0.04], handL: [0.26, 0.36, -0.1], handR: [0.14, 0.36, 0.08] }, 'out');
  d.hold(2.36, 'hipY', 'lean', 'roll', 'cRoll', 'pos');

  // --- Davi low kick to Léo's lead thigh — HIT
  const tLk = 2.66;
  d.hold(2.4, 'twist', 'cTwist', 'footR', 'fyR', 'fpR', 'kneeR', 'faR', 'footL', 'fyL', 'fpL');
  d.at(tLk, { hipY: 0.9, lean: -0.08, roll: -0.32, cRoll: -0.12, twist: 0.85, cTwist: 0.15, pos: [sB.pos[0] - 0.05, sB.pos[1] + 0.02] }, 'smooth');
  d.at(2.52, { fyL: sB.fyL + 0.9, fpL: 0.3, footL: [sB.footL[0], 0.11, sB.footL[2]] });
  d.at(tLk, { handL: [0.24, 0.36, -0.08], handR: [-0.12, -0.05, 0.42], elbR: [-1, 0.2, 0.3] });
  l.hold(tLk, 'footL', 'pos', 'hipY', 'twist', 'lean', 'roll', 'cLean', 'cRoll', 'hPitch', ...ARMS, 'yaw', 'fyL', 'fyR', 'footR');
  {
    const LS = pose(l, tLk);
    const thigh = new THREE.Vector3().lerpVectors(LS.hipL, LS.kneeL, 0.6);
    const leoLeft = new THREE.Vector3(0, 0, -1).applyMatrix4(new THREE.Matrix4().extractRotation(LS.pelvis)).setY(0).normalize();
    const hitP = thigh.clone().addScaledVector(leoLeft, 0.08);
    const k = kick(d, tLk, 'R', hitP, 0.1);
    const side = new THREE.Vector3(0, 0, 1);
    const pre = k.ankle.clone().addScaledVector(k.dir, -0.22).addScaledVector(side, 0.3); pre.y = Math.max(0.25, pre.y - 0.05);
    d.at(2.56, { footR: pre.toArray(), kneeR: [0.3, 0.2, 1], faR: 0.6, fpR: 0.8 }, 'in2');
    d.at(tLk, { footR: k.ankle.toArray(), faR: 0.85 }, 'linear');
    fx({ type: 'impact', t: tLk, pos: hitP.toArray(), size: 0.85 });
    ev('lowkick', tLk, { gain: 1.0 }); ev('whoosh', tLk - 0.16, { gain: 0.8, pitch: 0.9, dur: 0.24 }); ev('crowd', tLk + 0.05, { gain: 0.9, dur: 2.0 });
    score('D', tLk); dip(tLk, 0.1, 0.05);
    trail('davi', 'ankleR', 'kneeR', 2.5, tLk, 0.4, 0.22);
    X.__lowkick = { hipToHit: k.dist };
  }
  // Davi recovers
  d.hold(tLk + 0.02, 'footR', 'kneeR', 'faR', 'fpR', 'twist', 'roll', 'lean', 'cRoll', 'cTwist', 'hipY', 'pos', 'fyL', 'fpL', 'footL');
  d.at(tLk + 0.38, { footR: sB.footR, faR: 0, fpR: 0, kneeR: [1, 0, 0.22], fyR: sB.fyR });
  d.at(tLk + 0.42, { twist: -0.45, roll: 0, lean: 0.1, cRoll: 0, cTwist: -0.05, hipY: 0.89, pos: sB.pos, fyL: sB.fyL, fpL: 0, footL: sB.footL });
  d.at(tLk + 0.35, { ...GD });
  // Léo: leg buckles, hops back, shakes it out, angry
  const LP = (dx, dz = 0) => [lsA.pos[0] + dx, lsA.pos[1] + dz];
  l.at(tLk + 0.16, { hipY: 0.76, roll: -0.25, cRoll: -0.12, lean: 0.2, cLean: 0.22, hPitch: 0.3, pos: LP(0.04, 0.04), footL: [lsA.footL[0] + 0.03, 0.085, lsA.footL[2] + 0.04] }, 'out');
  l.at(tLk + 0.1, { handL: [0.2, 0.05, -0.2], handR: [0.2, 0.2, 0.15] });
  l.at(tLk + 0.45, { pos: LP(0.3, 0.02), hipY: 0.84, roll: 0.05, lean: 0.08 });
  l.at(tLk + 0.38, { footR: [lsA.footR[0] + 0.3, 0.085, lsA.footR[2]] });
  l.at(tLk + 0.62, { footL: [lsA.footL[0] + 0.32, 0.27, lsA.footL[2] + 0.02] });
  l.at(tLk + 0.75, { footL: [lsA.footL[0] + 0.34, 0.2, lsA.footL[2] - 0.03] });
  l.at(tLk + 0.88, { footL: [lsA.footL[0] + 0.33, 0.25, lsA.footL[2] + 0.03] });
  l.at(tLk + 1.1, { footL: [lsA.footL[0] + 0.3, 0.085, lsA.footL[2]] });
  l.at(tLk + 1.0, { hPitch: 0.25, cLean: 0.1 });
  l.at(tLk + 1.25, { pos: LP(0.3), hipY: 0.88, roll: 0, cRoll: 0, lean: 0.06, cLean: 0.06, hPitch: -0.05, hRoll: 0.2 });
  l.at(tLk + 1.3, { handL: [0.3, 0.14, -0.03], handR: [0.3, 0.14, 0.03], elbL: [-0.3, -1, -0.6], elbR: [-0.3, -1, 0.6], rollL: 1.4, rollR: 1.4 });
  l.at(tLk + 1.42, { handL: [0.26, 0.16, -0.04], handR: [0.26, 0.16, 0.04] });
  l.at(tLk + 1.65, { ...GL, hRoll: 0.05 });
  // Davi steps forward, composed
  const sC = stance(-0.3, 0.02, 0, 0.5);
  stepTo(d, sC, 3.5, 3.85);
  blink(d, 3.95); blink(l, 3.2);
  d.at(4.0, { hPitch: 0.16, hipY: 0.875 });
  return { end: 4.35 };
}
