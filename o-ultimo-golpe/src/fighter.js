import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp } from './anim.js';

// Character-local convention: forward = +X, up = +Y, right = +Z.
export const RIG = {
  hip: [0, -0.07, 0.095], thigh: 0.445, shin: 0.435,
  abd: [0, 0.07, 0], chest: [0, 0.2, 0], neck: [0, 0.265, 0], head: [0, 0.075, 0],
  shoulder: [-0.01, 0.2, 0.19], upper: 0.29, fore: 0.265,
};

const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

function rotMat(m, rx, ry, rz) { _e.set(rx, ry, rz, 'YZX'); return m.makeRotationFromEuler(_e); }
function child(out, parent, x, y, z, rx, ry, rz) {
  rotMat(_m, rx, ry, rz); _m.setPosition(x, y, z);
  return out.multiplyMatrices(parent, _m);
}

export function newPose() {
  const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();
  return {
    pelvis: M(), abd: M(), chest: M(), neck: M(), head: M(), footL: M(), footR: M(), handL: M(), handR: M(),
    hipL: V(), kneeL: V(), ankleL: V(), hipR: V(), kneeR: V(), ankleR: V(),
    shL: V(), elbL: V(), wrL: V(), shR: V(), elbR: V(), wrR: V(), headPos: V(), toeL: V(), toeR: V(),
  };
}

// analytic two-bone IK
function ik(A, T, a, b, pole, B, C) {
  _v.subVectors(T, A);
  let d = _v.length();
  const dir = _v.clone().divideScalar(Math.max(d, 1e-6));
  d = clamp(d, Math.abs(a - b) + 1e-3, a + b - 1e-4);
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(a * a - x * x, 0));
  const bend = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.set(0, 1, 0).addScaledVector(dir, -dir.y);
  bend.normalize();
  B.copy(A).addScaledVector(dir, x).addScaledVector(bend, h);
  C.copy(A).addScaledVector(dir, d);
}

const rot3 = new THREE.Matrix4();
function rotOnly(m) { rot3.extractRotation(m); return rot3; }

export function solvePose(P, lookTarget, s) {
  s = s || newPose();
  // torso chain
  rotMat(s.pelvis, P.roll, P.yaw + P.twist, -P.lean); s.pelvis.setPosition(P.pos[0], P.hipY, P.pos[1]);
  child(s.abd, s.pelvis, 0, 0.07, 0, P.cRoll * 0.45, P.cTwist * 0.5, -P.cLean * 0.45);
  child(s.chest, s.abd, 0, 0.2, 0, P.cRoll * 0.55, P.cTwist * 0.5, -P.cLean * 0.55);
  child(s.neck, s.chest, 0, 0.265, 0, 0, 0, -P.hPitch * 0.3);
  let hy = P.hYaw, hp = P.hPitch * 0.7;
  if (lookTarget && P.look > 0) {
    _m2.copy(s.neck).invert();
    const d = _v3.copy(lookTarget).applyMatrix4(_m2);
    const ay = Math.atan2(-d.z, d.x);
    const ap = Math.atan2(d.y - 0.1, Math.hypot(d.x, d.z));
    hy += P.look * clamp(ay, -1.25, 1.25);
    hp += P.look * clamp(-ap, -0.45, 0.55) * 0.85;
  }
  child(s.head, s.neck, 0, 0.075, 0, P.hRoll, hy, -hp);
  s.headPos.set(0.01, 0.11, 0).applyMatrix4(s.head);

  // legs
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1;
    const hip = s['hip' + side].set(RIG.hip[0], RIG.hip[1], RIG.hip[2] * sg).applyMatrix4(s.pelvis);
    const T = _v3.fromArray(P['foot' + side]);
    const pole = new THREE.Vector3().fromArray(P['knee' + side]).applyMatrix4(rotOnly(s.pelvis));
    ik(hip, T.clone(), RIG.thigh, RIG.shin, pole, s['knee' + side], s['ankle' + side]);
    // foot frame
    const fy = P['fy' + side], fp = P['fp' + side], fr = P['fr' + side], fa = P['fa' + side];
    const f = new THREE.Vector3(Math.cos(fy), 0, -Math.sin(fy));
    let fx = f.clone().multiplyScalar(Math.cos(fp)).addScaledVector(Y, -Math.sin(fp));
    let fu = Y.clone().multiplyScalar(Math.cos(fp)).addScaledVector(f, Math.sin(fp));
    if (fa > 0) {
      const shin = new THREE.Vector3().subVectors(s['ankle' + side], s['knee' + side]).normalize();
      fx.lerp(shin, fa).normalize();
      fu.addScaledVector(fx, -fu.dot(fx)).normalize();
    }
    if (fr) { _q.setFromAxisAngle(fx, fr); fu.applyQuaternion(_q); }
    const fz = new THREE.Vector3().crossVectors(fx, fu);
    s['foot' + side].makeBasis(fx, fu, fz).setPosition(s['ankle' + side]);
    s['toe' + side].set(0.17, -0.06, 0).applyMatrix4(s['foot' + side]);
  }
  // arms
  const chestR = new THREE.Matrix4().extractRotation(s.chest);
  const chestUp = new THREE.Vector3(0, 1, 0).applyMatrix4(chestR);
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1;
    const sh = s['sh' + side].set(RIG.shoulder[0], RIG.shoulder[1], RIG.shoulder[2] * sg).applyMatrix4(s.chest);
    const T = new THREE.Vector3().fromArray(P['hand' + side]).applyMatrix4(s.chest);
    const pole = new THREE.Vector3().fromArray(P['elb' + side]).applyMatrix4(chestR);
    ik(sh, T, RIG.upper, RIG.fore, pole, s['elb' + side], s['wr' + side]);
    const hx = new THREE.Vector3().subVectors(s['wr' + side], s['elb' + side]).normalize();
    const hu = chestUp.clone().addScaledVector(hx, -chestUp.dot(hx));
    if (hu.lengthSq() < 1e-6) hu.copy(pole);
    hu.normalize();
    _q.setFromAxisAngle(hx, P['roll' + side] * -sg); hu.applyQuaternion(_q);
    const hz = new THREE.Vector3().crossVectors(hx, hu);
    s['hand' + side].makeBasis(hx, hu, hz).setPosition(s['wr' + side]);
  }
  return s;
}

// ------------------------------------------------------------------ meshes
function mat(color, rough = 0.8, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
}
const sph = (r, ws = 24, hs = 16) => new THREE.SphereGeometry(r, ws, hs);
function segGeo(rA, rB, seg = 18) {
  const g = new THREE.CylinderGeometry(rB, rA, 1, seg, 1, true); g.translate(0, 0.5, 0); return g;
}

export class Fighter {
  constructor(cfg) {
    this.cfg = cfg;
    const g = (this.group = new THREE.Group());
    const M = (this.M = {
      gi: mat(cfg.gi, cfg.giRough ?? 0.86, { side: THREE.DoubleSide }),
      giDark: mat(cfg.giShade, 0.9, { side: THREE.DoubleSide }),
      trim: mat(cfg.trim, 0.75),
      belt: mat(cfg.belt, 0.7),
      skin: mat(cfg.skin, 0.55),
      hair: mat(cfg.hair, 0.65),
      eyeW: mat(0xf3eee6, 0.3), iris: mat(cfg.iris || 0x2b1a10, 0.2, { metalness: 0.0 }),
      brow: mat(cfg.hair, 0.8), lip: mat(cfg.lip, 0.6),
      wrap: mat(cfg.wrap ?? cfg.skin, 0.8),
    });
    this.frames = {};
    for (const n of ['pelvis', 'abd', 'chest', 'neck', 'head', 'footL', 'footR', 'handL', 'handR']) {
      const f = new THREE.Group(); f.matrixAutoUpdate = false; g.add(f); this.frames[n] = f;
    }
    const F = this.frames;
    const add = (parent, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    };
    const k = cfg.bulk || 1;
    if (cfg.outfit) this.buildOutfit(F, add, k);
    else {
      // pelvis: hips, jacket skirt, belt + knot + tails
      add(F.pelvis, sph(1), M.gi, 0, -0.03, 0, 0.13 * k, 0.12, 0.185 * k);
      add(F.pelvis, new THREE.CylinderGeometry(0.168 * k, 0.205 * k, 0.21, 28, 1, true), M.gi, 0.0, -0.02, 0, 0.8, 1, 1);
      add(F.pelvis, new THREE.CylinderGeometry(0.172 * k, 0.172 * k, 0.05, 28, 1, true), M.belt, 0, 0.075, 0, 0.8, 1, 1.0);
      add(F.pelvis, new RoundedBoxGeometry(0.035, 0.05, 0.065, 2, 0.012), M.belt, 0.142 * k, 0.075, 0);
      this.beltTails = new THREE.Group(); this.beltTails.position.set(0.145 * k, 0.06, 0); F.pelvis.add(this.beltTails);
      for (const s of [-1, 1]) add(this.beltTails, new RoundedBoxGeometry(0.012, 0.24, 0.04, 1, 0.005), M.belt, 0.006, -0.12, s * 0.025, 1, 1, 1, s * 0.12, 0, 0);
      // abdomen
      add(F.abd, sph(1), M.gi, 0, 0.1, 0, 0.13 * k, 0.15, 0.172 * k);
      // chest + shoulders + lapels
      add(F.chest, sph(1, 28, 20), M.gi, -0.005, 0.07, 0, 0.13 * k, 0.21, 0.195 * k);
      const sh = add(F.chest, new THREE.CapsuleGeometry(0.075 * k, 0.29 * k, 6, 16), M.gi, -0.012, 0.19, 0, 1, 1, 1, Math.PI / 2, 0, 0);
      sh.scale.set(0.95, 1, 0.9);
      // skin V at sternum
      add(F.chest, sph(1), M.skin, 0.088 * k, 0.215, 0, 0.022, 0.06, 0.04);
      for (const s of [-1, 1]) {
        const a = new THREE.Vector3(0.085 * k, 0.29, s * 0.065), b = new THREE.Vector3(0.14 * k, -0.12, -s * 0.03);
        const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
        const lap = add(F.chest, new RoundedBoxGeometry(0.016, 1, 0.052, 1, 0.006), M.trim, mid.x, mid.y, mid.z, 1, len, 1);
        lap.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
        lap.rotateY(s * -0.35);
      }
    }
    // neck + collar
    add(F.neck, new THREE.CylinderGeometry(0.052, 0.058, 0.12, 16), M.skin, 0.005, 0.03, 0);
    if (!cfg.outfit) add(F.chest, new THREE.TorusGeometry(0.078, 0.02, 8, 24), M.trim, 0.0, 0.27, 0, 1.05, 1, 1.15, Math.PI / 2, 0, 0);
    // head
    this.buildHead(F.head, add);
    // hands
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? -1 : 1, hf = F['hand' + s];
      add(hf, new RoundedBoxGeometry(0.095, 0.082, 0.064, 2, 0.022), M.skin, 0.052, 0, 0);
      add(hf, new THREE.CapsuleGeometry(0.0125, 0.03, 4, 8), M.skin, 0.05, 0.036, sg * 0.022, 1, 1, 1, 0, 0, Math.PI / 2);
      add(hf, new THREE.CapsuleGeometry(0.013, 0.06, 4, 8), M.skin, 0.094, 0.0, sg * -0.022, 1, 1, 1, Math.PI / 2, 0, 0);
    }
    // feet
    for (const s of ['L', 'R']) {
      const ff = F['foot' + s];
      add(ff, new RoundedBoxGeometry(0.255, 0.065, 0.095, 2, 0.03), M.skin, 0.06, -0.052, 0);
      add(ff, sph(0.042, 14, 10), M.skin, -0.035, -0.04, 0, 1, 1, 1);
    }
    // limb segments (placed in world each frame)
    this.segs = [];
    const seg = (a, b, rA, rB, m, f0 = 0, f1 = 1) => {
      const mesh = new THREE.Mesh(segGeo(rA, rB), m); mesh.castShadow = true; mesh.receiveShadow = true;
      g.add(mesh); this.segs.push({ mesh, a, b, f0, f1 });
    };
    const joint = (p, r, m) => {
      const mesh = new THREE.Mesh(sph(r, 16, 12), m); mesh.castShadow = true; g.add(mesh); this.segs.push({ mesh, p });
    };
    if (cfg.outfit) this.outfitSegs(seg, joint, k);
    else for (const s of ['L', 'R']) {
      seg('hip' + s, 'knee' + s, 0.09 * k, 0.072 * k, M.gi, -0.12, 1.03);
      joint('knee' + s, 0.071 * k, M.gi);
      seg('knee' + s, 'ankle' + s, 0.071 * k, 0.066 * k, M.gi, 0, 0.84);
      seg('knee' + s, 'ankle' + s, 0.046, 0.038, M.skin, 0.55, 1.0);
      joint('sh' + s, 0.07 * k, M.gi);
      seg('sh' + s, 'elb' + s, 0.066 * k, 0.058 * k, M.gi, -0.05, 1.02);
      joint('elb' + s, 0.057 * k, M.gi);
      seg('elb' + s, 'wr' + s, 0.057 * k, 0.064 * k, M.gi, 0, 0.6);
      if (cfg.cuff) seg('elb' + s, 'wr' + s, 0.065 * k, 0.067 * k, M.trim, 0.56, 0.62);
      seg('elb' + s, 'wr' + s, 0.04, 0.032, M.skin, 0.3, 1.0);
      if (cfg.wrap) seg('elb' + s, 'wr' + s, 0.036, 0.036, M.wrap, 0.8, 1.02);
    }
  }

  buildOutfit(F, add, k) {
    const O = this.cfg.outfit, M = this.M;
    M.top = mat(O.top, O.topRough ?? 0.72, { side: THREE.DoubleSide });
    M.topTrim = mat(O.trim ?? O.top, 0.7);
    M.pants = mat(O.pants, O.pantsRough ?? 0.85, { side: THREE.DoubleSide });
    const fit = O.kind === 'rash' ? 0.94 : 1;
    // hips + waistband (+ loose hem for shirts)
    add(F.pelvis, sph(1), M.pants, 0, -0.03, 0, 0.125 * k, 0.12, 0.18 * k);
    add(F.pelvis, new THREE.CylinderGeometry(0.162 * k, 0.17 * k, 0.07, 28, 1, true), M.pants, 0, 0.04, 0, 0.8, 1, 1);
    if (O.kind !== 'rash') add(F.pelvis, new THREE.CylinderGeometry(0.16 * k, 0.178 * k, 0.11, 28, 1, true), M.top, 0, 0.085, 0, 0.82, 1, 1);
    // abdomen + chest
    add(F.abd, sph(1), M.top, 0, 0.11, 0, 0.125 * k * fit, 0.18, 0.17 * k * fit);
    add(F.abd, sph(1), M.top, 0, -0.005, 0, 0.12 * k * fit, 0.09, 0.166 * k * fit);
    add(F.chest, sph(1, 28, 20), M.top, -0.005, 0.07, 0, 0.13 * k * fit, 0.21, 0.195 * k * fit);
    const shM = O.kind === 'tank' ? M.skin : M.top;
    const sh = add(F.chest, new THREE.CapsuleGeometry(0.07 * k, 0.29 * k, 6, 16), shM, -0.012, 0.19, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    sh.scale.set(0.95, 1, 0.9);
    if (O.kind === 'tank') for (const s of [-1, 1]) add(F.chest, new RoundedBoxGeometry(0.2, 0.05, 0.045, 1, 0.012), M.top, -0.005, 0.22, s * 0.085, 1, 1, 1, 0, 0, 0.0);
    // crew collar
    add(F.chest, new THREE.TorusGeometry(0.066, 0.012, 8, 24), M.topTrim, 0.005, 0.262, 0, 1.0, 1, 1.1, Math.PI / 2, 0, 0);
    // print on the back (original marks)
    if (O.print) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = O.printColor || '#e8e6e0'; g.lineCap = 'round';
      if (O.print === 'mark') { g.lineWidth = 26; g.beginPath(); g.arc(128, 120, 70, -0.4, 3.9); g.stroke(); g.lineWidth = 20; g.beginPath(); g.moveTo(150, 120); g.quadraticCurveTo(110, 170, 140, 230); g.stroke(); g.beginPath(); g.arc(128, 120, 26, 0, 6.3); g.fill(); }
      else if (O.print === 'stripes') { for (let i = 0; i < 4; i++) { g.save(); g.translate(128, 70 + i * 40); g.rotate(-0.12); g.fillRect(-90 + (i % 2) * 20, -9, 160 - (i % 2) * 40, 18); g.restore(); } }
      else if (O.print === 'circle') { g.lineWidth = 18; g.beginPath(); g.arc(128, 128, 80, 0, 6.3); g.stroke(); g.font = '900 70px sans-serif'; g.textAlign = 'center'; g.fillText('07', 128, 152); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const pm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const back = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16, Math.PI * 0.75, Math.PI * 0.5, Math.PI * 0.28, Math.PI * 0.4), pm);
      back.position.set(-0.005, 0.07, 0); back.scale.set(0.133 * k * fit, 0.213, 0.198 * k * fit);
      back.rotation.y = 0; F.chest.add(back);
      // map canvas across the patch
      const uv = back.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), uv.getY(i));
    }
  }

  outfitSegs(seg, joint, k) {
    const O = this.cfg.outfit, M = this.M, a = O.arm || 1;
    for (const s of ['L', 'R']) {
      if (O.legs === 'shorts') {
        seg('hip' + s, 'knee' + s, 0.095 * k, 0.085 * k, M.pants, -0.12, 0.82);
        seg('hip' + s, 'knee' + s, 0.074 * k, 0.062 * k, M.skin, 0.5, 1.02);
        joint('knee' + s, 0.058 * k, M.skin);
        seg('knee' + s, 'ankle' + s, 0.058 * k, 0.04, M.skin, 0, 1.0);
      } else {
        seg('hip' + s, 'knee' + s, 0.088 * k, 0.072 * k, M.pants, -0.12, 1.03);
        joint('knee' + s, 0.07 * k, M.pants);
        seg('knee' + s, 'ankle' + s, 0.07 * k, 0.058 * k, M.pants, 0, 0.9);
        seg('knee' + s, 'ankle' + s, 0.044, 0.038, M.skin, 0.6, 1.0);
      }
      joint('sh' + s, 0.062 * k * a, O.kind === 'tank' ? M.skin : M.top);
      seg('sh' + s, 'elb' + s, 0.056 * k * a, 0.047 * a, M.skin, -0.05, 1.02);
      if (O.kind === 'rash') seg('sh' + s, 'elb' + s, 0.061 * k * a, 0.053 * a, M.top, -0.05, 0.72);
      if (O.kind === 'tee') seg('sh' + s, 'elb' + s, 0.07 * k * a, 0.069 * a, M.top, -0.08, 0.52);
      joint('elb' + s, 0.046 * a, M.skin);
      seg('elb' + s, 'wr' + s, 0.046 * a, 0.033, M.skin, 0, 1.0);
      if (this.cfg.wrap) seg('elb' + s, 'wr' + s, 0.036, 0.036, M.wrap, 0.8, 1.02);
    }
  }

  buildHead(H, add) {
    const M = this.M, c = this.cfg;
    add(H, sph(0.1, 32, 24), M.skin, 0.0, 0.115, 0, 1.0, 1.12, 0.8);
    add(H, sph(0.068, 24, 16), M.skin, 0.012, 0.062, 0, 0.92, 0.85, 0.92);
    add(H, sph(1, 12, 8), M.skin, 0.1, 0.103, 0, 0.012, 0.022, 0.0105, 0, 0, 0.3);
    for (const s of [-1, 1]) add(H, sph(1, 10, 8), M.skin, -0.005, 0.11, s * 0.08, 0.016, 0.03, 0.014);
    // eyes
    this.eyes = [];
    for (const s of [-1, 1]) {
      const eg = new THREE.Group(); eg.position.set(0.08, 0.124, s * 0.034); H.add(eg);
      add(eg, sph(0.0145, 16, 12), M.eyeW);
      add(eg, sph(0.0082, 12, 10), M.iris, 0.0095, 0, 0);
      this.eyes.push(eg);
      // brow
      add(H, new RoundedBoxGeometry(0.01, 0.0075, 0.034, 1, 0.003), M.brow, 0.094, 0.146 + (c.browLift || 0), s * 0.036, 1, 1, 1, -s * (c.browAngle ?? 0.28), 0, 0.1);
      // upper lid crease shadow
      add(H, sph(1, 12, 8), M.skin, 0.079, 0.136, s * 0.034, 0.015, 0.006, 0.019);
    }
    add(H, new RoundedBoxGeometry(0.006, 0.006, 0.034, 1, 0.002), M.lip, 0.089, 0.07, c.smirk ? 0.003 : 0, 1, 1, 1, c.smirk || 0, 0, 0);
    // hair
    add(H, sph(0.104, 32, 24), M.hair, -0.024, 0.138, 0, 1.0, 1.08, 0.86, 0, 0, 0.12);
    for (const s of [-1, 1]) add(H, sph(0.04, 16, 12), M.hair, -0.03, 0.12, s * 0.062, 1.2, 1.1, 0.5);
    if (c.bun) add(H, sph(0.034, 14, 10), M.hair, -0.075, 0.215, 0, 1, 0.9, 1);
    if (c.beard) add(H, sph(0.068, 20, 14), M.hair, 0.014, 0.058, 0, 0.97, 0.8, 0.975);
    if (c.longHair) {
      add(H, sph(0.11, 20, 14), M.hair, -0.01, 0.16, 0, 1.08, 0.9, 1.06);
      this.hair = new THREE.Group(); this.hair.position.set(-0.07, 0.17, 0); H.add(this.hair);
      for (let i = 0; i < 9; i++) {
        const z = (i / 8 - 0.5) * 0.19, len = 0.2 + 0.05 * Math.sin(i * 2.3);
        add(this.hair, new THREE.CapsuleGeometry(0.028, len, 4, 8), M.hair, -0.02 - Math.abs(z) * 0.1, -len / 2, z, 1, 1, 1, z * 1.2, 0, 0.05 * Math.sin(i * 1.7));
      }
    }
    if (c.headband) {
      const hb = add(H, new THREE.TorusGeometry(0.1, 0.012, 8, 32), M.trim, -0.004, 0.165, 0, 1.03, 1, 0.84, Math.PI / 2, 0, 0.32);
      hb.rotation.order = 'ZXY';
      this.hbTails = new THREE.Group(); this.hbTails.position.set(-0.095, 0.135, 0); H.add(this.hbTails);
      for (const s of [-1, 1]) add(this.hbTails, new RoundedBoxGeometry(0.006, 0.2, 0.026, 1, 0.003), M.trim, 0, -0.1, s * 0.018, 1, 1, 1, s * 0.15, 0, 0);
    }
  }

  // Apply a solved pose to the meshes. vel: pelvis world velocity (for cloth tails)
  apply(S, P, vel, headVel, blink) {
    const F = this.frames;
    for (const n of ['pelvis', 'abd', 'chest', 'neck', 'head', 'footL', 'footR', 'handL', 'handR']) F[n].matrix.copy(S[n]);
    const up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const sg of this.segs) {
      if (sg.p) { sg.mesh.position.copy(S[sg.p]); continue; }
      a.copy(S[sg.a]); b.copy(S[sg.b]);
      const d = b.clone().sub(a), len = d.length(); d.divideScalar(len || 1);
      sg.mesh.position.copy(a).addScaledVector(d, len * sg.f0);
      sg.mesh.quaternion.setFromUnitVectors(Y, d);
      sg.mesh.scale.set(1, Math.max(1e-3, len * (sg.f1 - sg.f0)), 1);
    }
    // dangling cloth: orient toward gravity + drag
    const hang = (grp, frameM, v, drag) => {
      const dir = new THREE.Vector3(0, -1, 0).addScaledVector(v, -drag);
      dir.normalize();
      const inv = new THREE.Matrix4().extractRotation(frameM).invert();
      const loc = dir.applyMatrix4(inv).normalize();
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), loc);
    };
    if (this.beltTails) hang(this.beltTails, S.pelvis, vel, 0.16);
    if (this.hair) hang(this.hair, S.head, headVel, 0.12);
    if (this.hbTails) hang(this.hbTails, S.head, headVel, 0.2);
    const bl = 1 - blink * 0.92;
    for (const e of this.eyes) e.scale.set(1, bl, 1);
    this.group.updateMatrixWorld(true);
  }
}
