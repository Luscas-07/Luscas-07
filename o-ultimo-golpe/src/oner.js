// "O Último Golpe — plano-sequência": one continuous handheld take in a training gym.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Fighter, solvePose, newPose } from './fighter.js';
import { buildOner } from './oner_choreo.js';
import { setDips, clamp } from './anim.js';

const Q = new URLSearchParams(location.search);
const W = +(Q.get('w') || window.__W || 1080), H = +(Q.get('h') || window.__H || 1920);
const RENDER = Q.has('render');
const FPS = 30, CUT = 14.9, DURATION = 16.7;
setDips([], DURATION + 1);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const canvas = renderer.domElement; canvas.id = 'c';
document.getElementById('stage').appendChild(canvas);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1814);
const camera = new THREE.PerspectiveCamera(72, W / H, 0.04, 40);

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let seed = 77;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function srand(s) { const x = Math.sin(s * 127.1 + 0.37) * 43758.5453; return x - Math.floor(x); }
const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

const matTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2c55b8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = rnd(); g.fillStyle = `rgba(${v < 0.5 ? '255,255,255' : '0,0,20'},${0.04 * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  // interlocking puzzle edge
  g.strokeStyle = 'rgba(10,20,60,0.55)'; g.lineWidth = 3;
  const edge = (x0, y0, x1, y1) => {
    g.beginPath(); g.moveTo(x0, y0);
    const n = 6;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, nx = -(y1 - y0) / w * 10, ny = (x1 - x0) / w * 10;
      const s = i % 2 ? 1 : -1;
      g.lineTo(x - (x1 - x0) / n / 2 + nx * s, y - (y1 - y0) / n / 2 + ny * s); g.lineTo(x, y);
    }
    g.stroke();
  };
  edge(2, 2, w - 2, 2); edge(w - 2, 2, w - 2, h - 2); edge(w - 2, h - 2, 2, h - 2); edge(2, h - 2, 2, 2);
});
const floorTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#cdbf9f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(80,60,30,${0.05 * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
  g.strokeStyle = 'rgba(90,75,50,0.6)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
}, [14, 12]);
const wallTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d8cc9e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,240' : '90,80,40'},${0.035 * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
}, [6, 2]);
const bannerTex = canvasTex(2048, 1024, (g, w, h) => {
  g.fillStyle = '#f2efe6'; g.fillRect(0, 0, w, h);
  // angled stripes
  g.save(); g.translate(0, h * 0.62); g.rotate(-0.08);
  for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#c8a24a' : '#16161a'; g.fillRect(-50, i * 62, w + 100, 38); }
  g.restore();
  // red sun
  g.fillStyle = '#c62a22'; g.beginPath(); g.arc(w * 0.22, h * 0.42, h * 0.3, 0, 6.29); g.fill();
  g.strokeStyle = '#16161a'; g.lineWidth = 26; g.lineCap = 'round';
  g.beginPath(); g.arc(w * 0.22, h * 0.42, h * 0.2, -0.6, 3.6); g.stroke();
  g.beginPath(); g.moveTo(w * 0.24, h * 0.42); g.quadraticCurveTo(w * 0.19, h * 0.55, w * 0.23, h * 0.66); g.stroke();
  g.fillStyle = '#16161a'; g.textAlign = 'left';
  g.font = '900 210px "Inter Display", "Inter", sans-serif'; g.fillText('CT ÚLTIMO', w * 0.42, h * 0.36);
  g.fillText('GOLPE', w * 0.42, h * 0.56);
  g.fillStyle = '#b0882e'; g.font = '700 64px "Inter", sans-serif'; g.fillText('EQUIPE DE AÇÃO  ·  DUBLÊS  ·  LUTA', w * 0.42, h * 0.66);
});
const camoTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5b4a33'; g.fillRect(0, 0, w, h);
  for (const c of ['#3d3224', '#7a6a4a', '#2a241b', '#8c7d5a']) for (let i = 0; i < 60; i++) {
    g.fillStyle = c; g.beginPath(); const x = rnd() * w, y = rnd() * h;
    g.ellipse(x, y, 10 + rnd() * 40, 6 + rnd() * 22, rnd() * 3, 0, 6.3); g.fill();
  }
});
const tvTex = canvasTex(512, 288, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h);
  ['#ff3d6e', '#ffb13d', '#f7f04a', '#4cf26a', '#36d6f2', '#5a5cf0', '#d946ef'].forEach((c, i, a) => gr.addColorStop(i / (a.length - 1), c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const g2 = g.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, 'rgba(255,255,255,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = g2; g.fillRect(0, 0, w, h);
});

// ---------------------------------------------------------------- gym
const RX = 4.6, RZ = 3.8, RH = 3.1;
function box(w, h, d, mat, x, y, z, ry = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
}
function buildGym() {
  // floor + mats
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RZ * 2), std(0xffffff, 0.55, { map: floorTex }));
  fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
  const tileGeo = new RoundedBoxGeometry(1, 0.025, 1, 1, 0.006);
  const nx = 7, nz = 6, tiles = new THREE.InstancedMesh(tileGeo, std(0xffffff, 0.62, { map: matTex }), nx * nz);
  const m = new THREE.Matrix4(), col = new THREE.Color(); let i = 0;
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
    m.makeRotationY(((a + b) % 2) * Math.PI / 2); m.setPosition(a - (nx - 1) / 2, 0.0125, b - (nz - 1) / 2);
    tiles.setMatrixAt(i, m); const v = 0.92 + srand(a * 7 + b * 13) * 0.12; col.setRGB(v, v, v * 1.02); tiles.setColorAt(i++, col);
  }
  tiles.receiveShadow = true; scene.add(tiles);
  // walls + ceiling
  const wallM = std(0xffffff, 0.92, { map: wallTex });
  const wall = (w, x, z, ry) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, RH), wallM); p.position.set(x, RH / 2, z); p.rotation.y = ry; p.receiveShadow = true; scene.add(p); };
  wall(RX * 2, 0, -RZ, 0); wall(RX * 2, 0, RZ, Math.PI); wall(RZ * 2, -RX, 0, Math.PI / 2); wall(RZ * 2, RX, 0, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RZ * 2), std(0xf4f1ea, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = RH; scene.add(ceil);
  // soffit with LED cove + panels
  const sof = std(0xf6f3ec, 0.85);
  box(RX * 2, 0.22, 0.7, sof, 0, RH - 0.11, -RZ + 0.35, 0, false); box(RX * 2, 0.22, 0.7, sof, 0, RH - 0.11, RZ - 0.35, 0, false);
  const led = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xfff2dc, emissiveIntensity: 3.2 });
  for (const z of [-1.2, 1.2]) for (const x of [-1.6, 0, 1.6]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.4), led); p.rotation.x = Math.PI / 2; p.position.set(x, RH - 0.005, z); scene.add(p); }
  // baseboards
  const bb = std(0x8a7d5c, 0.7);
  box(RX * 2, 0.1, 0.02, bb, 0, 0.05, -RZ + 0.01, 0, false); box(RX * 2, 0.1, 0.02, bb, 0, 0.05, RZ - 0.01, 0, false);
  box(0.02, 0.1, RZ * 2, bb, -RX + 0.01, 0.05, 0, 0, false); box(0.02, 0.1, RZ * 2, bb, RX - 0.01, 0.05, 0, 0, false);
  // north: big banner
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), std(0xffffff, 0.75, { map: bannerTex }));
  ban.position.set(-0.6, 1.75, -RZ + 0.02); ban.receiveShadow = true; scene.add(ban);
  // truss shelving (east wall + part of north)
  const trussM = new THREE.MeshStandardMaterial({ color: 0xd7dade, roughness: 0.3, metalness: 0.85 });
  const tubeGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
  const tubes = [];
  const truss = (ox, oz, ry, bays, levels, cw = 0.55, ch = 0.55, dp = 0.45) => {
    const cr = Math.cos(ry), sr = Math.sin(ry);
    const P = (u, y, v) => new THREE.Vector3(ox + u * cr + v * sr, y, oz - u * sr + v * cr);
    for (let b = 0; b <= bays; b++) for (const v of [0, dp]) tubes.push([P(b * cw, 0, v), P(b * cw, levels * ch, v)]);
    for (let l = 0; l <= levels; l++) for (let b = 0; b < bays; b++) for (const v of [0, dp]) {
      tubes.push([P(b * cw, l * ch, v), P((b + 1) * cw, l * ch, v)]);
      if (l < levels) tubes.push([P(b * cw, l * ch, v), P((b + 1) * cw, (l + 1) * ch, v)]);
    }
    for (let l = 0; l <= levels; l++) for (let b = 0; b <= bays; b++) tubes.push([P(b * cw, l * ch, 0), P(b * cw, l * ch, dp)]);
    // stuff on the shelves
    const colors = [0xb3261e, 0x1f3f9a, 0x1a1a1a, 0xe0b030, 0x2e7d4f, 0xdedede];
    for (let l = 0; l < levels; l++) for (let b = 0; b < bays; b++) if (srand(ox * 3 + b * 7 + l * 11) > 0.35) {
      const c = colors[Math.floor(srand(b * 5 + l * 3 + oz) * colors.length)];
      const p = P(b * cw + cw / 2, l * ch + 0.15, dp / 2);
      const it = box(cw * 0.7, 0.26 + srand(b + l) * 0.12, dp * 0.7, std(c, 0.6), p.x, p.y, p.z, ry, false);
    }
  };
  truss(RX - 0.5, -2.6, Math.PI / 2, 8, 4);
  truss(-RX + 0.05, -RZ + 0.05, 0, 3, 4);
  truss(1.9, RZ - 0.5, 0, 4, 4);
  const inst = new THREE.InstancedMesh(tubeGeo, trussM, tubes.length);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), mm = new THREE.Matrix4();
  tubes.forEach(([a, b], k) => { const d = b.clone().sub(a), l = d.length(); q.setFromUnitVectors(up, d.normalize()); mm.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, l, 1)); inst.setMatrixAt(k, mm); });
  inst.castShadow = true; scene.add(inst);
  // hanging kick pad on the truss
  const pad = new THREE.Group(); scene.add(pad); pad.position.set(RX - 0.75, 1.4, -1.1);
  const padM = std(0x161616, 0.5), padR = std(0xb3261e, 0.5);
  const pd = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.6, 0.42, 3, 0.05), padM); pd.castShadow = true; pad.add(pd);
  const pr = new THREE.Mesh(new RoundedBoxGeometry(0.165, 0.12, 0.43, 2, 0.03), padR); pr.position.y = 0.18; pad.add(pr);
  // south: TV, ring light, freezer, camo curtain
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.65), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tvTex, emissiveIntensity: 1.4, roughness: 0.3 }));
  tv.position.set(-0.4, 1.85, RZ - 0.04); tv.rotation.y = Math.PI; scene.add(tv);
  box(1.22, 0.72, 0.05, std(0x111111, 0.4), -0.4, 1.85, RZ - 0.01, 0, false);
  box(1.0, 0.85, 0.62, std(0xf2f2ee, 0.35), -1.9, 0.425, RZ - 0.4);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4, 24, 1), std(0xffffff, 0.95, { map: camoTex, side: THREE.DoubleSide }));
  const cp = curtain.geometry.attributes.position; for (let k = 0; k < cp.count; k++) cp.setZ(k, Math.sin(cp.getX(k) * 9) * 0.05);
  curtain.geometry.computeVertexNormals(); curtain.position.set(-3.4, 1.3, RZ - 0.1); curtain.rotation.y = Math.PI; scene.add(curtain);
  const curtain2 = curtain.clone(); curtain2.position.set(-RX + 0.1, 1.3, 1.5); curtain2.rotation.y = Math.PI / 2; scene.add(curtain2);
  // ring light on a tripod
  const rl = new THREE.Group(); rl.position.set(2.9, 0, 2.6); scene.add(rl);
  const legM = std(0x1a1a1a, 0.4, { metalness: 0.6 });
  for (let k = 0; k < 3; k++) { const a = k * 2.09; const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0), legM); lg.position.set(Math.cos(a) * 0.22, 0.45, Math.sin(a) * 0.22); lg.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); rl.add(lg); }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.2), legM); pole.position.y = 1.4; rl.add(pole);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 12, 40), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 4 }));
  ring.position.y = 2.05; ring.lookAt(0, 2.05, 0); rl.add(ring);
  // west: wooden arched double door + jug + gloves
  const wood = std(0x5a3418, 0.55);
  box(1.5, 2.3, 0.08, wood, -RX + 0.04, 1.15, -0.6, Math.PI / 2);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 24, 1, false, 0, Math.PI), wood);
  arch.rotation.set(0, 0, Math.PI / 2); arch.rotation.order = 'ZYX'; arch.position.set(-RX + 0.04, 2.3, -0.6); arch.rotation.y = Math.PI / 2; scene.add(arch);
  for (const z of [-0.95, -0.25]) box(0.5, 1.6, 0.03, std(0x6b4220, 0.5), -RX + 0.09, 1.1, z, Math.PI / 2, false);
  const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.45, 20), new THREE.MeshStandardMaterial({ color: 0x8fc2e8, roughness: 0.1, transparent: true, opacity: 0.6 }));
  jug.position.set(2.6, 0.24, -RZ + 0.35); scene.add(jug);
  for (let k = 0; k < 6; k++) { const gl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), std(k % 2 ? 0xb3261e : 0x1f3f9a, 0.45)); gl.scale.set(1, 0.8, 1.3); gl.position.set(-RX + 0.3, 0.12, 2.2 + k * 0.22); gl.castShadow = true; scene.add(gl); }
  // a heavy bag hanging in the corner
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.75, 6, 16), std(0x7a1d18, 0.55)); bag.position.set(-3.5, 1.35, -2.6); bag.castShadow = true; scene.add(bag);
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.2), legM); ch.position.set(-3.5, 2.45, -2.6); scene.add(ch);
}
buildGym();

// ---------------------------------------------------------------- lights (practical, slightly warm)
scene.add(new THREE.HemisphereLight(0xfff1dc, 0x8a7a66, 1.1));
const spot = (x, z, I, shadow) => {
  const s = new THREE.SpotLight(0xfff0dc, I, 12, 1.05, 0.9, 2); s.position.set(x, RH - 0.05, z); s.target.position.set(x * 0.6, 0, z * 0.6);
  if (shadow) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0002; s.shadow.normalBias = 0.025; s.shadow.radius = 6; s.shadow.camera.near = 0.5; s.shadow.camera.far = 6; }
  scene.add(s, s.target); return s;
};
spot(-0.9, -0.6, 34, true); spot(1.1, 0.7, 30, true); spot(-1.9, 1.6, 14, false); spot(2.0, -1.8, 14, false);
const ringLight = new THREE.PointLight(0xf4f7ff, 5, 6, 2); ringLight.position.set(2.9, 2.05, 2.45); scene.add(ringLight);
const tvLight = new THREE.PointLight(0x9fb4ff, 1.2, 3, 2); tvLight.position.set(-0.4, 1.8, RZ - 0.5); scene.add(tvLight);
const camLight = new THREE.PointLight(0xfff3e4, 0.0, 4, 2); scene.add(camLight);

// ---------------------------------------------------------------- fighters
const mk = (o) => new Fighter({ gi: 0, giShade: 0, trim: o.trim ?? 0x222222, belt: 0x111111, lip: 0x6a3a2c, ...o });
const F = {
  davi: mk({ name: 'Davi', skin: 0xc08a63, hair: 0x22170f, browAngle: 0.34, beard: true, bulk: 1.04,
    outfit: { kind: 'rash', top: 0x17181c, trim: 0x2a2b30, pants: 0x121215, print: 'mark', arm: 1.12, topRough: 0.62 } }),
  leo: mk({ name: 'Léo', skin: 0x8a5a3c, hair: 0x0c0a09, browAngle: 0.12, smirk: 0.12, longHair: true, trim: 0xb3141f,
    outfit: { kind: 'tank', top: 0x1b1b1f, trim: 0xb3141f, pants: 0x131316 } }),
  caio: mk({ name: 'Caio', skin: 0xa86f4a, hair: 0x15100c, browAngle: 0.2,
    outfit: { kind: 'tee', top: 0x58bfb2, trim: 0x4aa89c, pants: 0x1c1c22, print: 'stripes', printColor: '#e8d57a' } }),
  rafa: mk({ name: 'Rafa', skin: 0x9b6847, hair: 0x0f0b08, browAngle: 0.25, bun: true,
    outfit: { kind: 'tee', top: 0x7a1f2b, trim: 0x641824, pants: 0x18181b, print: 'circle' } }),
  beto: mk({ name: 'Beto', skin: 0xc9956b, hair: 0x1a120c, browAngle: 0.2, bulk: 1.08,
    outfit: { kind: 'tee', top: 0x7c7f87, trim: 0x6a6d74, pants: 0x1f2433, legs: 'shorts' } }),
};
for (const f of Object.values(F)) scene.add(f.group);
const C = buildOner();
window.__oner = C;
const names = Object.keys(F);
const poses = Object.fromEntries(names.map((n) => [n, newPose()]));

// ---------------------------------------------------------------- handheld camera operator (precomputed)
// beats: which opponent the operator frames and from which side ('hero' = over Davi's shoulder,
// 'face' = over the opponent's shoulder, Davi's face to camera)
const beats = [
  { t: 0.0, opp: 'leo', mode: 'back', dist: 1.7, h: 1.5 },
  { t: 0.85, opp: 'leo', mode: 'hero', dist: 2.35, h: 1.42 },
  { t: 2.2, opp: 'caio', mode: 'face', dist: 2.35, h: 1.38 },
  { t: 3.42, opp: 'rafa', mode: 'hero', dist: 2.3, h: 1.42 },
  { t: 5.1, opp: 'leo', mode: 'face', dist: 2.45, h: 1.35 },
  { t: 6.5, opp: 'beto', mode: 'hero', dist: 2.35, h: 1.42 },
  { t: 8.2, opp: 'rafa', mode: 'face', dist: 2.3, h: 1.38 },
  { t: 9.95, opp: 'leo', mode: 'hero', dist: 2.55, h: 1.35 },
  { t: 11.6, opp: 'caio', mode: 'face', dist: 2.4, h: 1.42 },
  { t: 13.05, opp: 'caio', mode: 'down', dist: 2.4, h: 1.6 },
];
const TR = C.tracks;
const P2 = (n, t) => { const p = TR[n](t); return new THREE.Vector2(p.pos[0], p.pos[1]); };
const DT = 1 / 240, NS = Math.ceil(DURATION / DT) + 2;
const camTab = { p: new Float32Array(NS * 3), l: new Float32Array(NS * 3) };
function noise1(x) { const i = Math.floor(x), f = x - i, a = srand(i), b = srand(i + 1); const u = f * f * (3 - 2 * f); return (a + (b - a) * u) * 2 - 1; }
const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
let offK = 0; const camLog = []; window.__camLog = camLog;
function clearSpot(focus, az, r, h, t, opp) {
  const standing = names.map((n) => { const P = TR[n](t); const third = n !== 'davi' && n !== opp; return [P.pos[0], P.pos[1], P.hipY > 0.5 ? (third ? 1.3 : 1.0) : 0.95, third && P.hipY > 0.5]; });
  const blocks = (x, z) => {
    for (const [fx, fz, , third] of standing) {
      if (!third) continue;
      const sx = focus.x - x, sz = focus.z - z, L2 = sx * sx + sz * sz, u = ((fx - x) * sx + (fz - z) * sz) / L2;
      if (u < 0.02 || u > 1.15) continue;
      if (Math.hypot(x + sx * u - fx, z + sz * u - fz) < 0.5) return true;
    }
    return false;
  };
  const at = (k) => {
    const a = az + k * 0.22;
    const x = clamp(focus.x + Math.cos(a) * r, -RX + 0.45, RX - 0.45), z = clamp(focus.z + Math.sin(a) * r, -RZ + 0.45, RZ - 0.45);
    let ok = Math.hypot(x - focus.x, z - focus.z) > r * 0.8;
    for (const [fx, fz, rr] of standing) if (Math.hypot(x - fx, z - fz) < rr) ok = false;
    if (ok && blocks(x, z)) ok = false;
    return ok ? new THREE.Vector3(x, h, z) : null;
  };
  let v = at(offK);
  if (v && Math.abs(offK) > 0) { const v0 = at(0); if (v0) { offK = 0; v = v0; } }
  if (!v) for (let j = 1; j <= 14 && !v; j++) for (const k of [j, -j]) { v = at(k); if (v) { offK = k; break; } }
  return v || at(0) || new THREE.Vector3(focus.x + Math.cos(az) * r, h, focus.z + Math.sin(az) * r);
}
(function simulate() {
  let p = null, st = null, l = null, lv = new THREE.Vector3();
  let prevAz = Math.PI, bi = 0, chosenAz = Math.PI;
  for (let i = 0; i < NS; i++) {
    const t = i * DT;
    while (bi + 1 < beats.length && t >= beats[bi + 1].t) bi++;
    const B = beats[bi];
    const LA = 0.32, D = P2('davi', t + LA), O = P2(B.opp, t + LA), Dn = P2('davi', t), On = P2(B.opp, t);
    const ax = O.clone().sub(D), alpha = Math.atan2(ax.y, ax.x);
    let focus, desired;
    if (B.mode === 'down') {
      focus = new THREE.Vector3(O.x * 0.55 + D.x * 0.45, 0.7, O.y * 0.55 + D.y * 0.45);
      const away = D.clone().sub(O).normalize();
      const az = Math.atan2(away.y, away.x) + 1.0;
      desired = clearSpot(focus, az, B.dist, B.h, t + LA, B.opp);
    } else {
      const mid = D.clone().lerp(O, 0.5), midN = Dn.clone().lerp(On, 0.5);
      focus = new THREE.Vector3(mid.x, 1.08, mid.y);
      if (i === 0 || t - DT < B.t) {
        // choose side once per beat: nearest of the two candidates to where the operator is
        const cands = B.mode === 'back' ? [alpha + Math.PI] : B.mode === 'hero' ? [alpha + Math.PI - 0.95, alpha + Math.PI + 0.95] : [alpha - 1.0, alpha + 1.0];
        const cur = p ? Math.atan2(p.z - focus.z, p.x - focus.x) : prevAz;
        chosenAz = cands.reduce((a, b) => (angDist(a, cur) <= angDist(b, cur) ? a : b));
        chosenAz = alpha + Math.atan2(Math.sin(chosenAz - alpha), Math.cos(chosenAz - alpha));
      }
      // keep the chosen side relative to the (moving) fight axis
      const rel = chosenAz - (beats[bi].alpha0 ?? (beats[bi].alpha0 = alpha));
      const az = alpha + rel;
      desired = clearSpot(focus, az, B.dist, B.h, t + LA, B.opp);
      if (B.mode === 'back') { desired.x = D.x - Math.cos(alpha) * B.dist + 0.45 * Math.sin(alpha); desired.z = D.y - Math.sin(alpha) * B.dist - 0.45 * Math.cos(alpha); focus.set(O.x * 0.7 + D.x * 0.3, 1.15, O.y * 0.7 + D.y * 0.3); }
    }
    const fc = B.mode === 'down' ? new THREE.Vector2(focus.x, focus.z) : D.clone().lerp(O, 0.5);
    // aim at where things are now (slight lead), stand where they are going
    const Da = P2('davi', t + 0.06), Oa = P2(B.opp, t + 0.06);
    if (B.mode === 'down') focus.set(Oa.x * 0.55 + Da.x * 0.45, 0.7, Oa.y * 0.55 + Da.y * 0.45);
    else if (B.mode === 'back') focus.set(Oa.x * 0.7 + Da.x * 0.3, 1.15, Oa.y * 0.7 + Da.y * 0.3);
    else focus.set((Da.x + Oa.x) / 2, 1.08, (Da.y + Oa.y) / 2);
    // operator moves in orbit coordinates around the fight: changing sides walks an arc, never through people
    const tAz = Math.atan2(desired.z - fc.y, desired.x - fc.x), tR = Math.hypot(desired.x - fc.x, desired.z - fc.y);
    if (!p) { st = { c: fc.clone(), cv: new THREE.Vector2(), az: tAz, azv: 0, r: tR, rv: 0, y: desired.y, yv: 0 }; l = focus.clone(); p = new THREE.Vector3(); }
    const spring = (x, xv, target, w) => { const a = (target - x) * w * w - 2 * w * xv; xv += a * DT; return [x + xv * DT, xv]; };
    st.cv.addScaledVector(fc.clone().sub(st.c).multiplyScalar(4.0 * 4.0).addScaledVector(st.cv, -2 * 4.0), DT); st.c.addScaledVector(st.cv, DT);
    const azT = st.az + Math.atan2(Math.sin(tAz - st.az), Math.cos(tAz - st.az));
    [st.az, st.azv] = spring(st.az, st.azv, azT, 3.4);
    [st.r, st.rv] = spring(st.r, st.rv, tR, 3.6);
    [st.y, st.yv] = spring(st.y, st.yv, desired.y, 3.0);
    p.set(st.c.x + Math.cos(st.az) * st.r, st.y, st.c.y + Math.sin(st.az) * st.r);
    const wl = 8.5;
    const accl = focus.clone().sub(l).multiplyScalar(wl * wl).addScaledVector(lv, -2 * wl);
    lv.addScaledVector(accl, DT); l.addScaledVector(lv, DT);
    // stay out of people (soft)
    for (const n of names) {
      const fp = P2(n, t), dx = p.x - fp.x, dz = p.z - fp.y, dd = Math.hypot(dx, dz), hip = TR[n](t).hipY;
      const rr = hip > 0.5 ? (n === 'davi' || n === B.opp ? 0.95 : 1.25) : 0.8; if (dd < rr) { p.x = fp.x + dx / dd * rr; p.z = fp.y + dz / dd * rr; }
    }
    p.x = clamp(p.x, -RX + 0.4, RX - 0.4); p.z = clamp(p.z, -RZ + 0.4, RZ - 0.4);
    if (i % 48 === 0) camLog.push([+t.toFixed(2), bi, offK, +desired.x.toFixed(2), +desired.z.toFixed(2), +p.x.toFixed(2), +p.z.toFixed(2), +focus.x.toFixed(2), +focus.z.toFixed(2)]);
    camTab.p.set([p.x, p.y, p.z], i * 3); camTab.l.set([l.x, l.y, l.z], i * 3);
  }
})();
const impacts = C.fx.filter((f) => f.type === 'impact').map((f) => ({ t: f.t, a: f.big ? 1 : 0.55 }));
const sampleTab = (arr, t) => { const x = clamp(t / DT, 0, NS - 1.001), i = Math.floor(x), f = x - i; return new THREE.Vector3(arr[i * 3] + (arr[i * 3 + 3] - arr[i * 3]) * f, arr[i * 3 + 1] + (arr[i * 3 + 4] - arr[i * 3 + 1]) * f, arr[i * 3 + 2] + (arr[i * 3 + 5] - arr[i * 3 + 2]) * f); };
function updateCamera(t) {
  const p = sampleTab(camTab.p, t), l = sampleTab(camTab.l, t);
  const sp = sampleTab(camTab.p, t + 0.02).sub(p).length() / 0.02;
  // handheld: slow sway, walking bob, micro jitter, flinch on impacts
  const walk = clamp(sp / 0.9, 0, 1);
  p.x += noise1(t * 0.8 + 3) * 0.022 + noise1(t * 2.3 + 9) * 0.008;
  p.y += noise1(t * 0.7 + 17) * 0.018 + Math.sin(t * 2 * Math.PI * 1.9) * 0.014 * walk + noise1(t * 6 + 2) * 0.003;
  p.z += noise1(t * 0.85 + 29) * 0.022 + noise1(t * 2.1 + 41) * 0.008;
  l.x += noise1(t * 1.1 + 51) * 0.05 + noise1(t * 7 + 5) * 0.006; l.y += noise1(t * 1.0 + 63) * 0.04 + noise1(t * 6.5 + 8) * 0.005; l.z += noise1(t * 1.2 + 71) * 0.05;
  let roll = noise1(t * 0.6 + 5) * 0.035 + Math.sin(t * 2 * Math.PI * 0.95) * 0.012 * walk;
  for (const im of impacts) {
    const dt = t - im.t; if (dt < 0 || dt > 0.5) continue;
    const a = im.a * Math.exp(-dt * 9);
    p.x += noise1(dt * 40 + 1) * 0.02 * a; p.y += noise1(dt * 43 + 4) * 0.02 * a; l.y += noise1(dt * 37 + 7) * 0.06 * a; l.x += noise1(dt * 35 + 2) * 0.06 * a;
    roll += noise1(dt * 30 + 9) * 0.03 * a;
  }
  camera.position.copy(p); camera.up.set(0, 1, 0); camera.lookAt(l); camera.rotateZ(roll);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  camLight.position.copy(p).add(new THREE.Vector3(0, 0.3, 0));
}

// ---------------------------------------------------------------- FX: sweat spray + mat dust (no stylised effects)
function makePoints(n, blend) {
  const g = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['aSize', 1], ['aAlpha', 1], ['aColor', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: blend, uniforms: { uScale: { value: H / 2 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; uniform float uScale; varying float vA; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = aSize*uScale/-mv.z; vA = aAlpha; vC = aColor; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.1,d)*vA; if(a<0.002) discard; gl_FragColor = vec4(vC, a); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p;
}
const sweat = makePoints(400, THREE.NormalBlending), dust = makePoints(600, THREE.NormalBlending);
function rng(s) { let x = s >>> 0 || 1; return () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296); }
function updateFX(t) {
  const sw = sweat.geometry.attributes, du = dust.geometry.attributes;
  sw.aAlpha.array.fill(0); du.aAlpha.array.fill(0);
  let si = 0, di = 0;
  for (const f of C.fx) {
    const dt = t - f.t;
    if (f.type === 'impact') {
      if (dt < 0 || dt > 0.5 || si > 360) continue;
      const r = rng(Math.floor(f.t * 1000) + 7);
      for (let i = 0; i < 26; i++) {
        const dir = new THREE.Vector3(r() * 2 - 1, r() * 1.2 - 0.2, r() * 2 - 1).normalize(), spd = 0.6 + r() * 1.6, life = 0.25 + r() * 0.25;
        if (dt > life) continue;
        const q = new THREE.Vector3(...f.pos).addScaledVector(dir, spd * dt); q.y -= 4.9 * dt * dt;
        sw.position.array.set([q.x, q.y, q.z], si * 3); sw.aSize.array[si] = 0.004 + r() * 0.005; sw.aAlpha.array[si] = 0.45 * (1 - dt / life); sw.aColor.array.set([0.95, 0.95, 0.92], si * 3); si++;
      }
    } else if (f.type === 'dust') {
      if (dt < 0 || dt > 2.0) continue;
      const r = rng(Math.floor(f.t * 777));
      for (let i = 0; i < 90 && di < 600; i++) {
        const a = r() * 6.28, spd = (0.3 + r() * 1.0) * f.size, life = 0.7 + r() * 1.1, drag = (1 - Math.exp(-dt * 3)) / 3;
        if (dt > life) continue;
        du.position.array.set([f.pos[0] + Math.cos(a) * spd * drag, 0.04 + (0.1 + r() * 0.25) * drag * 2, f.pos[2] + Math.sin(a) * spd * drag], di * 3);
        du.aSize.array[di] = 0.04 + r() * 0.06 + dt * 0.04; du.aAlpha.array[di] = 0.1 * Math.sin(Math.PI * Math.min(1, dt / life)); du.aColor.array.set([0.8, 0.8, 0.82], di * 3); di++;
      }
    }
  }
  for (const a of [sw.position, sw.aSize, sw.aAlpha, sw.aColor, du.position, du.aSize, du.aAlpha, du.aColor]) a.needsUpdate = true;
}

// ---------------------------------------------------------------- post: phone-camera look
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: +(Q.get('msaa') || 4) });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H);
const renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.16, 0.5, 0.95); composer.addPass(bloom);
composer.addPass(new OutputPass());
const overlayCanvas = document.createElement('canvas'); overlayCanvas.width = W; overlayCanvas.height = H;
const octx = overlayCanvas.getContext('2d');
const overlayTex = new THREE.CanvasTexture(overlayCanvas); overlayTex.colorSpace = THREE.SRGBColorSpace;
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tOverlay: { value: overlayTex }, uOverlay: { value: 0 }, uTime: { value: 0 }, uFade: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tOverlay; uniform float uOverlay, uTime, uFade; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    void main(){
      vec2 uv = vUv, c = uv-0.5;
      float k = 0.0012;
      vec3 col = vec3(texture2D(tDiffuse, uv - c*k).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + c*k).b);
      // light unsharp mask (phone sharpening)
      vec2 px = 1.0/uRes;
      vec3 blur = (texture2D(tDiffuse, uv+vec2(px.x,0.)).rgb + texture2D(tDiffuse, uv-vec2(px.x,0.)).rgb + texture2D(tDiffuse, uv+vec2(0.,px.y)).rgb + texture2D(tDiffuse, uv-vec2(0.,px.y)).rgb)*0.25;
      col += (col-blur)*0.35;
      float l = dot(col, vec3(0.2126,0.7152,0.0722));
      col = mix(vec3(l), col, 1.06);
      col *= vec3(1.03, 1.0, 0.95);
      col = mix(col, col*col*(3.0-2.0*col), 0.12);
      float v = smoothstep(0.95, 0.3, length(c*vec2(1.1,0.9))); col *= mix(0.78, 1.0, v);
      col += (hash(uv*uRes + fract(uTime*7.31)*100.0)-0.5)*0.04;
      col *= (1.0-uFade);
      vec4 ov = texture2D(tOverlay, uv); col = mix(col, ov.rgb, ov.a*uOverlay);
      gl_FragColor = vec4(clamp(col,0.0,1.0),1.0);
    }`,
});
grade.uniforms.tOverlay.value = overlayTex;
composer.addPass(grade);

function drawEnd(t) {
  octx.clearRect(0, 0, W, H);
  const sc = W / 1080, k = t - CUT;
  const a = clamp((k - 0.25) / 0.5, 0, 1);
  octx.save(); octx.textAlign = 'center'; octx.globalAlpha = a;
  octx.font = `900 ${110 * sc}px "Inter Display", "Inter", sans-serif`; octx.letterSpacing = `${4 * sc}px`;
  octx.fillStyle = '#f4efe6'; octx.fillText('O ÚLTIMO', W / 2, H * 0.47);
  octx.fillStyle = '#e0362b'; octx.fillText('GOLPE', W / 2, H * 0.47 + 112 * sc);
  octx.globalAlpha = clamp((k - 0.7) / 0.5, 0, 1);
  octx.font = `700 ${28 * sc}px "Inter", sans-serif`; octx.letterSpacing = `${10 * sc}px`; octx.fillStyle = '#d9b26a';
  octx.fillText('DAVI  ×  4  ·  PLANO-SEQUÊNCIA', W / 2, H * 0.47 + 180 * sc);
  octx.restore();
  overlayTex.needsUpdate = true;
}

// ---------------------------------------------------------------- per frame
const focusList = C.focus;
function daviLook(t) {
  // blend between focus targets over 0.18 s
  let i = 0; while (i + 1 < focusList.length && focusList[i + 1].t <= t) i++;
  const cur = focusList[i], prev = focusList[Math.max(0, i - 1)];
  const w = i === 0 ? 1 : clamp((t - cur.t) / 0.18, 0, 1);
  const h = (n) => { const p = TR[n](t); return new THREE.Vector3(p.pos[0], p.hipY + 0.62, p.pos[1]); };
  return h(prev.who).lerp(h(cur.who), w);
}
function withIdle(P, t, ph) {
  const a = P.idle; if (!a) return P;
  P.hipY += a * 0.006 * Math.sin(t * 2 * Math.PI * 1.1 + ph);
  P.cLean += a * 0.015 * Math.sin(t * 2 * Math.PI * 0.5 + ph);
  for (const h of ['handL', 'handR']) { P[h] = P[h].slice(); P[h][0] += a * 0.012 * Math.sin(t * 2 * Math.PI * 0.9 + ph + (h === 'handL' ? 0 : 1.7)); P[h][1] += a * 0.01 * Math.sin(t * 2 * Math.PI * 0.7 + ph); }
  return P;
}
export function renderFrame(t) {
  const g = grade.uniforms;
  if (t >= CUT) {
    renderPass.enabled = false; bloom.enabled = false;
    drawEnd(t); g.uOverlay.value = 1; g.uFade.value = 1; g.uTime.value = t;
    composer.render(); renderPass.enabled = true; bloom.enabled = true; return;
  }
  const Pd = withIdle(TR.davi(t), t, 0);
  const dHead = new THREE.Vector3(Pd.pos[0], Pd.hipY + 0.62, Pd.pos[1]);
  names.forEach((n, k) => {
    const P = n === 'davi' ? Pd : withIdle(TR[n](t), t, 1.3 * k);
    solvePose(P, n === 'davi' ? daviLook(t) : dHead, poses[n]);
    const dt = 0.04, Q0 = TR[n](t - dt);
    const vel = new THREE.Vector3((P.pos[0] - Q0.pos[0]) / dt, (P.hipY - Q0.hipY) / dt, (P.pos[1] - Q0.pos[1]) / dt);
    const S0 = solvePose(Q0, null), hv = poses[n].headPos.clone().sub(S0.headPos).divideScalar(dt);
    F[n].apply(poses[n], P, vel, hv, P.blink);
  });
  updateCamera(t);
  updateFX(t);
  g.uOverlay.value = 0; g.uTime.value = t;
  g.uFade.value = clamp((t - (CUT - 0.06)) / 0.06, 0, 1) * 0.3;
  composer.render();
}

window.SCENE = {
  duration: DURATION, fps: FPS, renderFrame,
  events: () => C.events.map((e) => ({ ...e, tOut: e.t })).sort((a, b) => a.tOut - b.tOut),
  meta: () => ({ duration: DURATION, cut: CUT, dips: [], cards: [], rounds: [], oner: true, throw: (C.events.find((e) => e.type === 'throw') || {}).t }),
  debug: (t) => {
    if (t === undefined || isNaN(t)) return C.dbg;
    updateCamera(t);
    let bi = 0; while (bi + 1 < beats.length && t >= beats[bi + 1].t) bi++;
    const out = { opp: beats[bi].opp };
    for (const n of ['davi', beats[bi].opp]) {
      const P = TR[n](t), S = solvePose(P, null);
      const pr = (v) => { const q = v.clone().project(camera); return [+q.x.toFixed(2), +q.y.toFixed(2)]; };
      out[n] = { head: pr(S.headPos), hip: pr(new THREE.Vector3(P.pos[0], P.hipY, P.pos[1])), d: +camera.position.distanceTo(new THREE.Vector3(P.pos[0], 1, P.pos[1])).toFixed(2) };
    }
    return out;
  },
};
window.SCENE_READY = true;

if (!RENDER) {
  const audio = document.getElementById('audio'), ui = document.getElementById('ui');
  let start = null, playing = false;
  const fit = () => { const st = document.getElementById('stage'); const s = Math.min((st.clientWidth || innerWidth) / W, (st.clientHeight || innerHeight) / H); canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px'; };
  addEventListener('resize', fit); fit();
  renderFrame(0.5);
  ui.addEventListener('click', () => { ui.classList.add('hidden'); playing = true; start = performance.now(); if (audio) { audio.currentTime = 0; audio.play().catch(() => {}); } });
  const loop = () => {
    requestAnimationFrame(loop); if (!playing) return;
    const t = (performance.now() - start) / 1000;
    if (t > DURATION + 0.5) { playing = false; ui.classList.remove('hidden'); return; }
    renderFrame(Math.min(t, DURATION - 0.001));
  };
  loop();
}
