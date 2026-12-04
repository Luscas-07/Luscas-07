import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Fighter, solvePose, newPose } from './fighter.js';
import { buildStory } from './story.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { makeTrack, warp, unwarp, clamp, timeSpeed } from './anim.js';

const Q = new URLSearchParams(location.search);
const W = +(Q.get('w') || window.__W || 1080), H = +(Q.get('h') || window.__H || 1920);
const RENDER = Q.has('render');
const FPS = 30;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const canvas = renderer.domElement;
canvas.id = 'c';
document.getElementById('stage').appendChild(canvas);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07080c);
scene.fog = new THREE.FogExp2(0x0b0d14, 0.045);

const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 80);

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let seed = 1234;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function srand(s) { let x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); }

const tatamiTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#c9c0ad'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) {
    const v = 175 + Math.floor(rnd() * 40);
    g.fillStyle = `rgb(${v},${v - 6},${v - 22})`; g.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(60,45,20,0.18)'; g.fillRect(x, 0, 2, h); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1); }
});
const woodTex = canvasTex(512, 512, (g, w, h) => {
  for (let i = 0; i < 16; i++) {
    const v = 52 + Math.floor(rnd() * 26);
    g.fillStyle = `rgb(${v + 22},${v + 8},${v - 8})`; g.fillRect(0, i * 32, w, 31);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(20,10,0,${rnd() * 0.25})`; g.fillRect(rnd() * w, i * 32 + rnd() * 30, 40 + rnd() * 160, 1); }
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, i * 32 + 31, w, 1);
    g.fillRect(Math.floor(rnd() * w), i * 32, 1, 31);
  }
}, [10, 10]);
const bannerTex = (hue) => canvasTex(256, 768, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, `hsl(${hue},55%,16%)`); grd.addColorStop(1, `hsl(${hue},60%,8%)`);
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(214,170,90,0.9)'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28);
  // brush circle (enso)
  g.save(); g.translate(w / 2, h * 0.36); g.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const a0 = -1.1 + i * 0.09, a1 = a0 + 0.12;
    g.strokeStyle = `rgba(232,220,196,${0.9 - i * 0.008})`; g.lineWidth = 22 - i * 0.28;
    g.beginPath(); g.arc(0, 0, 78, a0, a1); g.stroke();
  }
  g.restore();
  g.fillStyle = 'rgba(214,170,90,0.85)';
  for (let i = 0; i < 5; i++) g.fillRect(w / 2 - 3, h * 0.58 + i * 34, 6, 22);
});

// ---------------------------------------------------------------- arena
function buildArena() {
  // tatami
  const tileGeo = new RoundedBoxGeometry(0.985, 0.06, 0.985, 2, 0.014);
  const tileMat = new THREE.MeshStandardMaterial({ map: tatamiTex, roughness: 0.78 });
  const N = 9, tiles = new THREE.InstancedMesh(tileGeo, tileMat, N * N);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  let idx = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = i - 4, z = j - 4, border = Math.max(Math.abs(x), Math.abs(z)) === 4;
    m.makeRotationY(((i + j) % 2) * Math.PI / 2); m.setPosition(x, -0.03, z);
    tiles.setMatrixAt(idx, m);
    const v = 0.94 + srand(i * 13 + j * 7) * 0.08;
    if (border) col.setRGB(0.62 * v, 0.1 * v, 0.1 * v); else col.setRGB(0.86 * v, 0.74 * v, 0.5 * v);
    tiles.setColorAt(idx++, col);
  }
  tiles.receiveShadow = true; scene.add(tiles);
  // start lines + center ring
  const tape = new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.5), s < 0 ? tape : new THREE.MeshStandardMaterial({ color: 0xa11a1f, roughness: 0.6 }));
    b.position.set(s * 1.5, 0.001, 0); b.receiveShadow = true; scene.add(b);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.4, 96), new THREE.MeshStandardMaterial({ color: 0x8e1b1f, roughness: 0.7 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0015; ring.receiveShadow = true; scene.add(ring);
  // wood floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.38, color: 0x9a8a7a }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.06; floor.receiveShadow = true; scene.add(floor);
  // low barrier around the platform
  const barrier = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.9, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.5, side: THREE.DoubleSide }));
  barrier.position.y = 0.39; scene.add(barrier);
  const barrierTop = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.04, 8, 128), new THREE.MeshStandardMaterial({ color: 0xc23a2a, emissive: 0x6a1408, emissiveIntensity: 1.2 }));
  barrierTop.rotation.x = Math.PI / 2; barrierTop.position.y = 0.85; scene.add(barrierTop);
  // bleachers
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x17181f, roughness: 0.7 });
  for (let t = 0; t < 7; t++) {
    const r = 8.3 + t * 0.75, h = 0.5 + t * 0.5;
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 72, 1, true), tierMat);
    tier.position.y = h / 2 - 0.06; scene.add(tier);
    const top = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.76, 72), tierMat);
    top.rotation.x = -Math.PI / 2; top.position.y = h - 0.06; scene.add(top);
  }
  // crowd
  const body = new THREE.CapsuleGeometry(0.19, 0.32, 4, 8), head = new THREE.SphereGeometry(0.11, 10, 8);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const n = 900;
  const bodies = new THREE.InstancedMesh(body, crowdMat, n), heads = new THREE.InstancedMesh(head, skinMat, n);
  const crowd = [];
  let c = 0;
  for (let t = 0; t < 7 && c < n; t++) {
    const r = 8.6 + t * 0.75, y = 0.5 + t * 0.5 - 0.06;
    const count = Math.floor((2 * Math.PI * r) / 0.52);
    for (let i = 0; i < count && c < n; i++) {
      const a = (i / count) * Math.PI * 2 + t * 0.13;
      if (srand((t * 1000 + i) * 3.1 + 0.5) < 0.12) continue;
      const jitter = (srand(c * 1.7) - 0.5) * 0.12;
      crowd.push({ a: a + jitter * 0.05, r: r + jitter, y, ph: srand(c * 9.3) * 6.28, s: 0.92 + srand(c * 4.4) * 0.16 });
      const hue = srand(c * 2.2);
      col.setHSL(hue, 0.25 + srand(c) * 0.3, 0.1 + srand(c * 5.5) * 0.18); bodies.setColorAt(c, col);
      col.setHSL(0.07, 0.4, 0.18 + srand(c * 8.1) * 0.35); heads.setColorAt(c, col);
      c++;
    }
  }
  bodies.count = heads.count = c;
  scene.add(bodies, heads);
  // walls
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 14, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: 0.9, side: THREE.BackSide }));
  wall.position.y = 6.9; scene.add(wall);
  // banners
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.31;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 4.2), new THREE.MeshStandardMaterial({ map: bannerTex(i % 2 ? 355 : 222), roughness: 0.9, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, side: THREE.DoubleSide }));
    b.position.set(Math.cos(a) * 11.5, 7.2, Math.sin(a) * 11.5); b.lookAt(0, 7.2, 0); scene.add(b);
  }
  // lighting truss + lamps
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x23252c, roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff1d6, emissiveIntensity: 9 });
  for (const s of [-1, 1]) {
    const bx = new THREE.Mesh(new THREE.BoxGeometry(7, 0.18, 0.18), trussMat); bx.position.set(0, 8, s * 3.5); scene.add(bx);
    const bz = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 7), trussMat); bz.position.set(s * 3.5, 8, 0); scene.add(bz);
  }
  const lampPos = [];
  for (const [x, z] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5], [0, -3.5], [0, 3.5], [-3.5, 0], [3.5, 0]]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.45, 16), trussMat);
    housing.position.set(x, 7.75, z); housing.lookAt(0, 0, 0); housing.rotateX(Math.PI / 2); scene.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.21, 20), lampMat);
    const p = new THREE.Vector3(x, 7.75, z), dir = new THREE.Vector3(0, 0, 0).sub(p).normalize();
    lens.position.copy(p).addScaledVector(dir, 0.24); lens.lookAt(p.clone().addScaledVector(dir, 2)); scene.add(lens);
    lampPos.push(p);
  }
  // light shafts (fake volumetrics)
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.86, 0.66) }, uStr: { value: 0.035 } },
    vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){ vH = uv.y; vec4 wp = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition-wp.xyz); vD = length(cameraPosition-wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStr; varying float vH; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){ float f = pow(abs(dot(vN, vV)), 3.0); float a = uStr * f * smoothstep(0.0, 0.6, vH) * (0.35 + 0.65*vH) * smoothstep(3.0, 7.0, vD);
        gl_FragColor = vec4(uColor*a, 1.0); }`,
  });
  for (const p of lampPos.slice(0, 4)) {
    const target = new THREE.Vector3(p.x * 0.12, 0, p.z * 0.12);
    const len = p.distanceTo(target);
    const g = new THREE.CylinderGeometry(0.22, 1.3, len, 32, 1, true);
    g.translate(0, -len / 2, 0);
    const shaft = new THREE.Mesh(g, shaftMat);
    shaft.position.copy(p); shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), target.clone().sub(p).normalize());
    scene.add(shaft);
  }
  // dust motes
  const motes = 900, mp = new Float32Array(motes * 3), ms = new Float32Array(motes);
  for (let i = 0; i < motes; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 3.6; mp.set([Math.cos(a) * r, rnd() * 6.5, Math.sin(a) * r], i * 3); ms[i] = rnd(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('seed', new THREE.BufferAttribute(ms, 1));
  const moteMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: H / 2 } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uScale; varying float vA;
      void main(){ vec3 p = position; float t = uTime*0.12 + seed*40.0;
        p += vec3(sin(t*1.3+seed*7.0)*0.25, sin(t*0.7+seed*3.0)*0.15 + mod(uTime*0.02+seed, 1.0)*0.2, cos(t*1.1+seed*5.0)*0.25);
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = (0.012 + seed*0.012) * uScale / -mv.z; vA = 0.25 + 0.5*fract(seed*13.7); }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); float a = smoothstep(0.5,0.0,d)*vA; gl_FragColor = vec4(vec3(1.0,0.9,0.75)*a, 1.0); }`,
  });
  scene.add(new THREE.Points(mg, moteMat));
  return { bodies, heads, crowd, moteMat };
}
const arena = buildArena();

// ---------------------------------------------------------------- lights
scene.add(new THREE.HemisphereLight(0x3a4a6a, 0x1a120c, 0.3));
const key = new THREE.SpotLight(0xffe4c4, 380, 30, 0.42, 0.75, 2);
key.position.set(1.6, 9.5, 2.6); key.target.position.set(-0.3, 0, -0.1);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.00015; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
key.shadow.camera.near = 4; key.shadow.camera.far = 16;
scene.add(key, key.target);
const key2 = new THREE.SpotLight(0xd8e2ff, 120, 30, 0.5, 0.8, 2);
key2.position.set(-3.5, 8.5, -3.0); key2.target.position.set(0, 0, 0);
key2.castShadow = true; key2.shadow.mapSize.set(1024, 1024); key2.shadow.bias = -0.0002; key2.shadow.normalBias = 0.02; key2.shadow.radius = 6;
scene.add(key2, key2.target);
const rimBlue = new THREE.SpotLight(0x4f7dff, 260, 30, 0.5, 0.7, 2);
rimBlue.position.set(-6.5, 3.8, -5.5); rimBlue.target.position.set(0, 1.0, 0); scene.add(rimBlue, rimBlue.target);
const rimRed = new THREE.SpotLight(0xff5530, 170, 30, 0.5, 0.7, 2);
rimRed.position.set(6.5, 3.4, -4.5); rimRed.target.position.set(0, 1.0, 0); scene.add(rimRed, rimRed.target);
const rimBack = new THREE.SpotLight(0x8fb0ff, 120, 30, 0.6, 0.8, 2);
rimBack.position.set(0, 4.0, 7.0); rimBack.target.position.set(0, 1.0, 0); scene.add(rimBack, rimBack.target);
const crowdLight = new THREE.PointLight(0x6d4b8f, 60, 18, 2); crowdLight.position.set(0, 5, 0); scene.add(crowdLight);
const fill = new THREE.DirectionalLight(0xffe7d0, 0.25); scene.add(fill, fill.target);
const impactLight = new THREE.PointLight(0xffd2a0, 0, 4, 2); scene.add(impactLight);
const faceLight = new THREE.SpotLight(0xffe6cc, 0, 6, 0.35, 0.9, 2); scene.add(faceLight, faceLight.target);
const faceLight2 = new THREE.PointLight(0xffe2c4, 0, 3, 2); scene.add(faceLight2);

// ---------------------------------------------------------------- fighters
const davi = new Fighter({
  name: 'Davi', gi: 0xeeece6, giShade: 0xd8d4c8, trim: 0xdcd6c8, belt: 0x121212, skin: 0xc08a63, hair: 0x2a1c14,
  lip: 0x8a5040, browAngle: 0.34, browLift: -0.002, giRough: 0.88,
});
const leo = new Fighter({
  name: 'Léo', gi: 0x1a1a1f, giShade: 0x101014, trim: 0xb3141f, belt: 0xb3141f, skin: 0x8a5a3c, hair: 0x0c0a09,
  lip: 0x5a3326, browAngle: 0.12, smirk: 0.12, headband: true, bun: true, cuff: true, wrap: 0xa3121c, bulk: 1.05, giRough: 0.78,
});
scene.add(davi.group, leo.group);

const C = buildStory();
window.__choreo = C;
const DURATION = C.END, CUT = C.CUT, T3 = C.T3;
const o1 = (x) => unwarp(C.tau1 + x), o2 = (x) => unwarp(C.tau2 + x);
const camB = new THREE.PerspectiveCamera(30, W / (H / 2), 0.05, 80);

// ---------------------------------------------------------------- camera shots (output time)
// abs:   absolute camera keys {p, l, fov}
// rel:   relative to the fight frame (midpoint of the fighters, axis Davi -> Léo):
//        az = 0 perpendicular on the +z side, az > 0 swings behind Léo, az < 0 behind Davi
// face:  portrait of one fighter (az around his facing direction)
// split: two stacked portraits
const R = (t, az, dist, h, lh, la, fov, e) => ({ t, az, dist, h, lh, la, fov, e });
const F = (t, az, dist, h, lh, fov) => ({ t, az, dist, h, lh, fov });
const shots = [
  { t0: 0, t1: 2.75, type: 'split', views: [
    { who: 'leo', keys: [F(0, 0.3, 1.4, -0.02, -0.05, 32), F(2.75, 0.2, 1.2, -0.02, -0.04, 32)] },
    { who: 'davi', keys: [F(0, -0.3, 1.4, -0.02, -0.05, 32), F(2.75, -0.2, 1.2, -0.02, -0.04, 32)] }] },
  { t0: 2.75, t1: o1(0.95), type: 'rel', keys: [
    R(2.75, 0.05, 6.4, 3.6, 0.85, 0, 42), R(4.6, -0.62, 3.9, 1.35, 1.0, 0, 40, 'inOut'), R(o1(0.95), -0.78, 3.2, 1.15, 1.05, 0.1, 38)] },
  { t0: o1(0.95), t1: o1(1.9), type: 'rel', keys: [
    R(o1(0.95), -1.12, 2.0, 1.45, 1.22, 0.4, 38), R(o1(1.9), -1.05, 1.75, 1.4, 1.2, 0.35, 36)] },
  { t0: o1(1.9), t1: o1(2.34), type: 'rel', keys: [
    R(o1(1.9), 0.92, 2.3, 0.85, 1.0, -0.05, 36), R(o1(2.34), 0.88, 2.15, 0.88, 1.02, -0.05, 35)] },
  { t0: o1(2.34), t1: o1(3.45), type: 'rel', keys: [
    R(o1(2.34), 1.0, 2.3, 1.3, 1.12, -0.25, 40), R(o1(2.9), 0.95, 2.45, 1.28, 1.1, -0.35, 42), R(o1(3.45), 0.9, 2.7, 1.25, 1.1, -0.3, 42)] },
  { t0: o1(3.45), t1: o1(4.72), type: 'rel', keys: [
    R(o1(3.45), -1.05, 2.9, 1.25, 1.15, 0.2, 38), R(o1(4.72), -0.7, 2.4, 1.3, 1.25, 0.35, 34)] },
  { t0: o1(4.72), t1: C.E1, type: 'face', who: 'leo', keys: [F(o1(4.72), 0.35, 1.25, 0.0, -0.08, 34), F(C.E1, 0.3, 1.05, 0.0, -0.06, 32)] },
  // ---- round 2
  { t0: C.T2, t1: o2(1.25), type: 'rel', keys: [
    R(C.T2, Math.PI - 0.92, 3.1, 1.4, 1.12, -0.2, 38), R(o2(1.25), Math.PI - 0.98, 2.7, 1.35, 1.15, -0.15, 36)] },
  { t0: o2(1.25), t1: o2(1.88), type: 'rel', keys: [
    R(o2(1.25), -2.25, 2.7, 1.0, 1.0, 0.2, 40), R(o2(1.88), -2.3, 2.55, 1.0, 1.0, 0.2, 40)] },
  { t0: o2(1.88), t1: o2(2.52), type: 'rel', keys: [
    R(o2(1.88), -0.98, 2.45, 1.05, 1.1, 0.25, 36), R(o2(2.52), -0.9, 2.3, 1.0, 1.05, 0.25, 35)] },
  { t0: o2(2.52), t1: o2(3.0), type: 'rel', keys: [
    R(o2(2.52), Math.PI - 0.55, 2.1, 0.45, 0.68, 0.2, 44), R(o2(3.0), Math.PI - 0.5, 2.2, 0.5, 0.72, 0.25, 44)] },
  { t0: o2(3.0), t1: C.E2, type: 'rel', keys: [
    R(o2(3.0), -1.05, 2.3, 1.42, 1.2, 0.5, 36), R(C.E2, -0.98, 2.0, 1.45, 1.25, 0.45, 30)] },
  // ---- final round (the original 12 s scene, absolute)
  { t0: 0, t1: 2.0, keys: [
    { t: 0, p: [-3.5, 0.55, 2.2], l: [-0.35, 1.0, 0.0], fov: 50 },
    { t: 2.0, p: [-2.2, 1.05, 3.45], l: [0.05, 1.05, 0.0], fov: 46 }], off: T3 },
  { t0: 2.0, t1: 3.95, keys: [
    { t: 2.0, p: [2.2, 1.55, 1.75], l: [-0.55, 1.2, -0.15], fov: 42 },
    { t: 2.7, p: [1.6, 1.5, 1.55], l: [-0.75, 1.22, -0.2], fov: 40 },
    { t: 3.95, p: [1.4, 1.45, 1.45], l: [-0.8, 1.15, -0.25], fov: 41 }], off: T3 },
  { t0: 3.95, t1: 7.0, keys: [
    { t: 3.95, p: [-0.15, 1.05, -3.4], l: [-0.42, 1.1, -0.15], fov: 44 },
    { t: 4.92, p: [-0.35, 1.08, -3.05], l: [-0.5, 1.15, -0.2], fov: 42 },
    { t: 5.7, p: [-0.6, 1.1, -3.3], l: [-0.5, 1.05, -0.12], fov: 46 },
    { t: 7.0, p: [-0.65, 1.12, -3.25], l: [-0.5, 1.05, -0.1], fov: 46 }], off: T3 },
  { t0: 7.0, t1: 10.4, keys: [
    { t: 7.0, p: [-1.4, 0.65, 2.9], l: [-0.65, 1.0, -0.1], fov: 46 },
    { t: 7.9, p: [-1.0, 0.72, 2.85], l: [-0.55, 1.05, -0.1], fov: 44 },
    { t: 8.3, p: [-0.62, 0.8, 2.75], l: [-0.42, 1.08, -0.1], fov: 42 },
    { t: 8.8, p: [-0.1, 0.88, 2.55], l: [0.32, 1.02, -0.05], fov: 42 },
    { t: 9.6, p: [-1.75, 1.2, 1.5], l: [0.75, 0.88, -0.05], fov: 48 },
    { t: 10.4, p: [-2.5, 1.35, 0.45], l: [0.55, 0.72, -0.12], fov: 48 }], off: T3 },
  { t0: 10.4, t1: 12, keys: [
    { t: 10.4, p: [0.6, 1.42, 0.5], l: [-0.67, 1.5, -0.14], fov: 38 },
    { t: 11.8, p: [-0.02, 1.6, 0.12], l: [-0.67, 1.57, -0.14], fov: 32 }], off: T3, closeUp: true },
];
const mkTrack = (keys, fields) => makeTrack(Object.fromEntries(fields.map((f) => [f, keys[0][f]])),
  keys.map((k) => ({ t: k.t, f: Object.fromEntries(fields.map((f) => [f, k[f]])), e: k.e || null })));
for (const s of shots) {
  if (s.off !== undefined) {
    s.t0 += s.off; s.t1 += s.off; s.type = 'abs';
    s.keys = s.keys.map((k) => ({ ...k, t: k.t + s.off }));
    s.track = mkTrack(s.keys, ['p', 'l', 'fov']);
  } else if (s.type === 'rel') s.track = mkTrack(s.keys, ['az', 'dist', 'h', 'lh', 'la', 'fov']);
  else if (s.type === 'face') s.track = mkTrack(s.keys, ['az', 'dist', 'h', 'lh', 'fov']);
  else if (s.type === 'split') for (const v of s.views) v.track = mkTrack(v.keys, ['az', 'dist', 'h', 'lh', 'fov']);
}
const shakes = [];
for (const f of C.fx) if (f.type === 'impact') shakes.push({ t: unwarp(f.t), amp: f.big ? 0.06 : 0.02 + 0.016 * f.size, dur: f.big ? 0.6 : 0.33 });
shakes.push({ t: unwarp(C.fallT), amp: 0.022, dur: 0.3 }, { t: unwarp(C.slapT), amp: 0.028, dur: 0.35 });
function noise1(x) { const i = Math.floor(x), f = x - i, a = srand(i), b = srand(i + 1); const u = f * f * (3 - 2 * f); return (a + (b - a) * u) * 2 - 1; }

// smoothed fight frame (midpoint + axis), window clamped to the shot so cuts never leak
function fightFrame(t, s) {
  let mx = 0, mz = 0, ux = 0, uz = 0, n = 0;
  for (let i = -2; i <= 2; i++) {
    const tt = clamp(t + i * 0.12, s.t0, s.t1 - 0.001), tau = warp(tt);
    const a = C.davi(tau).pos, b = C.leo(tau).pos, w = 3 - Math.abs(i);
    mx += (a[0] + b[0]) * 0.5 * w; mz += (a[1] + b[1]) * 0.5 * w; ux += (b[0] - a[0]) * w; uz += (b[1] - a[1]) * w; n += w;
  }
  const ul = Math.hypot(ux, uz) || 1;
  return { m: new THREE.Vector3(mx / n, 0, mz / n), u: new THREE.Vector3(ux / ul, 0, uz / ul), nrm: new THREE.Vector3(-uz / ul, 0, ux / ul) };
}
function relCam(k, fr) {
  const dir = fr.nrm.clone().multiplyScalar(Math.cos(k.az)).addScaledVector(fr.u, Math.sin(k.az));
  const p = fr.m.clone().addScaledVector(dir, k.dist); p.y = k.h;
  const l = fr.m.clone().addScaledVector(fr.u, k.la); l.y = k.lh;
  return { p, l, fov: k.fov };
}
function faceCam(k, who, t) {
  const tau = warp(t);
  const me = (who === 'leo' ? C.leo : C.davi)(tau), op = (who === 'leo' ? C.davi : C.leo)(tau);
  const head = new THREE.Vector3(me.pos[0], me.hipY + 0.66, me.pos[1]);
  const f = new THREE.Vector3(op.pos[0] - me.pos[0], 0, op.pos[1] - me.pos[1]).normalize();
  const side = new THREE.Vector3(-f.z, 0, f.x);
  const p = head.clone().addScaledVector(f, Math.cos(k.az) * k.dist).addScaledVector(side, Math.sin(k.az) * k.dist); p.y += k.h;
  const l = head.clone(); l.y += k.lh;
  return { p, l, fov: k.fov, head };
}
function placeCam(cam, c, t, shake = true) {
  const p = c.p.clone(), l = c.l.clone();
  const hh = 0.012;
  p.x += noise1(t * 0.7 + 11) * hh; p.y += noise1(t * 0.6 + 23) * hh; p.z += noise1(t * 0.65 + 37) * hh;
  l.x += noise1(t * 0.5 + 51) * hh * 0.6; l.y += noise1(t * 0.55 + 63) * hh * 0.6;
  let roll = noise1(t * 0.4 + 5) * 0.006;
  if (shake) for (const sk of shakes) {
    const dt = t - sk.t; if (dt < 0 || dt > sk.dur * 3) continue;
    const a = sk.amp * Math.exp(-dt / sk.dur * 2.2);
    p.x += noise1(dt * 38 + 1) * a; p.y += noise1(dt * 41 + 7) * a; l.x += noise1(dt * 36 + 3) * a * 0.6; l.y += noise1(dt * 39 + 9) * a * 0.6;
    roll += noise1(dt * 30 + 17) * a * 0.5;
  }
  cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(l); cam.rotateZ(roll);
  cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}
let curShot = null;
function updateCamera(t) {
  const s = shots.find((s) => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  curShot = s;
  let c, views = null;
  if (s.type === 'abs') { const k = s.track(t); c = { p: new THREE.Vector3().fromArray(k.p), l: new THREE.Vector3().fromArray(k.l), fov: k.fov }; }
  else if (s.type === 'rel') c = relCam(s.track(t), fightFrame(t, s));
  else if (s.type === 'face') c = faceCam(s.track(t), s.who, t);
  else if (s.type === 'split') {
    const a = faceCam(s.views[0].track(t), s.views[0].who, t), b = faceCam(s.views[1].track(t), s.views[1].who, t);
    camera.aspect = W / (H / 2); placeCam(camera, a, t, false);
    camB.aspect = W / (H / 2); placeCam(camB, b, t + 3.7, false);
    views = [{ cam: camera, rect: [0, H / 2, W, H / 2] }, { cam: camB, rect: [0, 0, W, H / 2] }];
    c = a;
  }
  if (!views) { camera.aspect = W / H; placeCam(camera, c, t); views = [{ cam: camera, rect: [0, 0, W, H] }]; }
  viewsPass.views = views;
  fill.position.copy(c.p).add(new THREE.Vector3(0, 1.5, 0)); fill.target.position.copy(c.l);
  // soft beauty light for close-ups / portraits
  const close = s.closeUp ? clamp((t - s.t0) / 0.3, 0, 1) : (s.type === 'face' || s.type === 'split') ? 0.75 : 0;
  faceLight.intensity = close * 9;
  faceLight.position.copy(c.p).add(new THREE.Vector3(0.1, 0.9, 0.9)); faceLight.target.position.copy(c.l);
  faceLight2.intensity = 0;
  if (s.type === 'split') {
    const a = viewsPass.views[0].cam, b = viewsPass.views[1].cam;
    faceLight.intensity = 7; faceLight.position.copy(a.position).add(new THREE.Vector3(0, 0.6, 0)); faceLight.target.position.copy(faceCam(s.views[0].track(t), 'leo', t).head);
    faceLight2.intensity = 0.8; faceLight2.position.copy(b.position).add(new THREE.Vector3(0, 0.5, 0));
  }
  rimRed.intensity = 170 - (s.closeUp ? close * 110 : 0);
  return s;
}

// ---------------------------------------------------------------- FX
function pointsMat(blend) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: blend,
    uniforms: { uScale: { value: H / 2 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; uniform float uScale; varying float vA; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = aSize*uScale/-mv.z; vA = aAlpha; vC = aColor; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.05,d)*vA; if(a<0.002) discard; gl_FragColor = vec4(vC, a); }`,
  });
}
function makePoints(n, blend) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const p = new THREE.Points(g, pointsMat(blend)); p.frustumCulled = false; scene.add(p); return p;
}
const sparks = makePoints(400, THREE.AdditiveBlending);
const dust = makePoints(500, THREE.NormalBlending);
const ringMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uA: { value: 0 }, uW: { value: 0.1 }, uC: { value: new THREE.Color(1, 0.85, 0.6) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uA; uniform float uW; uniform vec3 uC; varying vec2 vUv;
    void main(){ float d = length(vUv-0.5)*2.0; float r = smoothstep(1.0-uW,1.0-uW*0.5,d)*smoothstep(1.0,1.0-uW*0.3,d); float core = smoothstep(0.5,0.0,d)*0.6;
      gl_FragColor = vec4(uC*(r+core*0.0)*uA, 1.0); }`,
});
const rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat.clone()); m.visible = false; scene.add(m); return m; });
const flareMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  uniforms: { uA: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uA; varying vec2 vUv; void main(){ vec2 c = vUv-0.5; float d = length(c);
    float g = exp(-d*d*60.0) + 0.35*exp(-abs(c.y)*90.0)*exp(-abs(c.x)*5.0);
    gl_FragColor = vec4(vec3(1.0,0.86,0.66)*g*uA, 1.0); }`,
});
const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flareMat); flare.visible = false; flare.renderOrder = 10; scene.add(flare);

// trails (ribbons)
const TRAIL_N = 14;
function makeTrail(color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2), 1));
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color) } },
    vertexShader: `attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC*vA, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); return mesh;
}
const trails = C.trails.map((tr) => ({ ...tr, mesh: makeTrail(tr.who === 'davi' ? 0xcfe0ff : 0xffc9a0) }));

function rng(s) { let x = s >>> 0 || 1; return () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296); }
function updateFX(tau, t) {
  const sp = sparks.geometry.attributes, du = dust.geometry.attributes;
  let si = 0, di = 0;
  sp.aAlpha.array.fill(0); du.aAlpha.array.fill(0);
  let ringI = 0, flash = 0, ca = 0;
  impactLight.intensity = 0; flare.visible = false;
  rings.forEach((r) => (r.visible = false));
  for (const f of C.fx) {
    const dt = tau - f.t;
    if (f.type === 'impact') {
      const tOut = t - unwarp(f.t); // output-time age (for screen-space punch)
      if (dt < -0.0001 || dt > 0.6) { if (tOut >= 0 && tOut < 0.5) flash = Math.max(flash, 0); continue; }
      const p = new THREE.Vector3().fromArray(f.pos);
      const age = Math.max(dt, 0);
      // sparks / sweat beads
      const r = rng(Math.floor(f.t * 1000));
      const n = f.big ? 160 : 90;
      for (let i = 0; i < n; i++) {
        const dir = new THREE.Vector3(r() * 2 - 1, r() * 1.4 - 0.4, r() * 2 - 1).normalize();
        const spd = (0.8 + r() * 2.6) * (f.big ? 1.3 : 1);
        const life = 0.18 + r() * 0.35;
        if (age > life) { r(); continue; }
        const q = p.clone().addScaledVector(dir, spd * age); q.y -= 4.5 * age * age;
        sp.position.array.set([q.x, q.y, q.z], si * 3);
        sp.aSize.array[si] = (0.006 + r() * 0.014) * (f.big ? 1.3 : 1);
        sp.aAlpha.array[si] = (1 - age / life) * 0.95;
        const warm = r();
        sp.aColor.array.set([1.0, 0.82 + warm * 0.15, 0.55 + warm * 0.35], si * 3);
        si++;
      }
      // shock rings
      if (age < 0.35 && ringI < rings.length) {
        const rr = rings[ringI++]; rr.visible = true; rr.position.copy(p); rr.quaternion.copy(camera.quaternion);
        const e = 1 - Math.pow(1 - age / 0.35, 2.5);
        const s = (0.08 + e * 0.5) * f.size * (f.big ? 0.75 : 1); rr.scale.set(s, s, s);
        rr.material.uniforms.uA.value = (1 - age / 0.35) * (f.big ? 0.45 : 0.7); rr.material.uniforms.uW.value = 0.12 + 0.2 * (1 - e);
      }
      if (age < 0.25) {
        flare.visible = true; flare.position.copy(p); flare.quaternion.copy(camera.quaternion);
        const s = f.size * (0.3 + age * 1.2); flare.scale.set(s * 1.6, s, 1);
        flareMat.uniforms.uA.value = (1 - age / 0.25) * 1.0;
        impactLight.position.copy(p); impactLight.intensity = (1 - age / 0.25) * (f.big ? 5 : 3);
      }
      if (tOut >= 0 && tOut < 0.2) { flash = Math.max(flash, (1 - tOut / 0.2) * (f.big ? 0.22 : 0.12)); ca = Math.max(ca, (1 - tOut / 0.35) * (f.big ? 1 : 0.6)); }
    } else if (f.type === 'dust') {
      if (dt < 0 || dt > 2.2) continue;
      const r = rng(Math.floor(f.t * 777));
      for (let i = 0; i < 110 && di < 500; i++) {
        const a = r() * 6.28, spd = (0.3 + r() * 1.2) * f.size, life = 0.8 + r() * 1.3;
        const drag = (1 - Math.exp(-dt * 3)) / 3;
        if (dt > life) { r(); r(); continue; }
        const q = new THREE.Vector3(f.pos[0] + Math.cos(a) * spd * drag, 0.02 + (0.15 + r() * 0.35) * drag * 2.2, f.pos[2] + Math.sin(a) * spd * drag);
        du.position.array.set([q.x, q.y, q.z], di * 3);
        du.aSize.array[di] = 0.05 + r() * 0.08 + dt * 0.05;
        du.aAlpha.array[di] = 0.16 * Math.sin(Math.PI * Math.min(1, dt / life)) ;
        du.aColor.array.set([0.75, 0.68, 0.58], di * 3);
        di++;
      }
    }
  }
  for (const a of [sp.position, sp.aSize, sp.aAlpha, sp.aColor, du.position, du.aSize, du.aAlpha, du.aColor]) a.needsUpdate = true;
  return { flash, ca };
}

function updateTrails(tau, tracks) {
  for (const tr of trails) {
    const age = tau - tr.t0, end = tr.t1 + 0.14;
    if (tau < tr.t0 || tau > end) { tr.mesh.visible = false; continue; }
    tr.mesh.visible = true;
    const pos = tr.mesh.geometry.attributes.position.array, al = tr.mesh.geometry.attributes.aA.array;
    const span = 0.13;
    for (let i = 0; i < TRAIL_N; i++) {
      const ti = clamp(Math.min(tau, tr.t1) - (i / (TRAIL_N - 1)) * span, tr.t0, tr.t1);
      const S = solvePose(tracks[tr.who](ti), null);
      const A = S[tr.a], B = S[tr.b];
      const m = new THREE.Vector3().lerpVectors(A, B, tr.w);
      pos.set([A.x, A.y, A.z, m.x, m.y, m.z], i * 6);
      const fade = (1 - i / (TRAIL_N - 1));
      const tail = tau > tr.t1 ? 1 - (tau - tr.t1) / 0.14 : 1;
      const head = clamp(age / 0.08, 0, 1);
      al[i * 2] = fade * fade * tr.str * tail * head; al[i * 2 + 1] = 0;
    }
    tr.mesh.geometry.attributes.position.needsUpdate = true; tr.mesh.geometry.attributes.aA.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: +(Q.get('msaa') || 4) });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H);
class ViewsPass extends Pass {
  constructor() { super(); this.needsSwap = false; this.views = []; }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(readBuffer); renderer.setClearColor(0x000000, 1); renderer.clear();
    for (const v of this.views) {
      readBuffer.viewport.set(...v.rect); readBuffer.scissor.set(...v.rect); readBuffer.scissorTest = true;
      renderer.setRenderTarget(readBuffer); renderer.render(scene, v.cam);
    }
    readBuffer.viewport.set(0, 0, W, H); readBuffer.scissor.set(0, 0, W, H); readBuffer.scissorTest = false;
    renderer.setRenderTarget(readBuffer);
  }
}
const viewsPass = new ViewsPass();
composer.addPass(viewsPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.32, 0.45, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const overlayCanvas = document.createElement('canvas'); overlayCanvas.width = W; overlayCanvas.height = H;
const octx = overlayCanvas.getContext('2d');
const overlayTex = new THREE.CanvasTexture(overlayCanvas); overlayTex.colorSpace = THREE.SRGBColorSpace;
const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, tOverlay: { value: overlayTex }, uOverlay: { value: 0 },
    uTime: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uCA: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uSat: { value: 1.0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tOverlay; uniform float uOverlay, uTime, uFlash, uFade, uCA, uSat; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    void main(){
      vec2 uv = vUv; vec2 c = uv-0.5;
      float k = 0.0015 + uCA*0.007;
      vec3 col = vec3(texture2D(tDiffuse, uv - c*k).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + c*k).b);
      float l = dot(col, vec3(0.2126,0.7152,0.0722));
      col = mix(vec3(l), col, uSat);
      // split toning: cool shadows, warm highlights
      col = mix(col, col*vec3(0.9,1.0,1.12), (1.0-smoothstep(0.0,0.45,l))*0.55);
      col = mix(col, col*vec3(1.06,1.0,0.92), smoothstep(0.45,1.0,l)*0.5);
      col = mix(col, col*col*(3.0-2.0*col), 0.22);
      vec2 vc = c*vec2(1.0, 1.0); float v = smoothstep(0.82, 0.22, length(vc*vec2(1.25,0.95)));
      col *= mix(0.55, 1.0, v);
      col += uFlash*vec3(1.0,0.95,0.88);
      col += (hash(uv*uRes + fract(uTime*7.31)*100.0)-0.5)*0.035;
      col *= (1.0-uFade);
      vec4 ov = texture2D(tOverlay, uv);
      col = mix(col, ov.rgb, ov.a*uOverlay);
      gl_FragColor = vec4(clamp(col,0.0,1.0),1.0);
    }`,
});
grade.uniforms.tOverlay.value = overlayTex; // ShaderPass clones uniforms: re-bind the live texture
composer.addPass(grade);

// ---------------------------------------------------------------- overlay (broadcast graphics)
const GOLD = '#d9b26a', CREAM = '#f4efe6', RED = '#e0362b';
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const win = (t, a, b, fi = 0.25, fo = 0.25) => clamp((t - a) / fi, 0, 1) * clamp((b - t) / fo, 0, 1);
function txt(s, x, y, size, color, o = {}) {
  const sc = W / 1080;
  octx.save();
  octx.globalAlpha = o.a ?? 1; octx.textAlign = o.align || 'center'; octx.textBaseline = o.base || 'alphabetic';
  octx.font = `${o.w || 800} ${size * sc}px ${o.mono ? '"JetBrains Mono", monospace' : '"Inter Display", "Inter", sans-serif'}`;
  octx.letterSpacing = `${(o.ls || 0) * sc}px`;
  if (o.shadow !== false) { octx.shadowColor = 'rgba(0,0,0,0.65)'; octx.shadowBlur = (o.blur || 18) * sc; }
  if (o.scale && o.scale !== 1) { octx.translate(x, y); octx.scale(o.scale, o.scale); x = 0; y = 0; }
  octx.fillStyle = color; octx.fillText(s, x, y);
  octx.restore();
}
function rect(x, y, w, h, color, a = 1) { octx.save(); octx.globalAlpha = a; octx.fillStyle = color; octx.fillRect(x, y, w, h); octx.restore(); }
function scoreAt(t) {
  let d = 0, l = 0, ko = false;
  for (const s of C.score) if (s.t <= t) { if (s.who === 'D') d++; else if (s.who === 'L') l++; else ko = true; }
  return { d, l, ko };
}
function lastScore(t) { let r = null; for (const s of C.score) if (s.t <= t) r = s; return r; }
const inCard = (t) => C.cards.find((c) => t >= c.t0 && t < c.t1);

function drawPlate(y0, name, nick, color, alpha, slide, alignLeft) {
  const sc = W / 1080, x = alignLeft ? 70 * sc - (1 - slide) * 300 * sc : W - 70 * sc + (1 - slide) * 300 * sc;
  const al = alignLeft ? 'left' : 'right';
  rect(alignLeft ? x : x - 12 * sc, y0 - 128 * sc, 12 * sc, 150 * sc, color, alpha);
  const tx = alignLeft ? x + 34 * sc : x - 34 * sc;
  txt(nick, tx, y0 - 92 * sc, 26, GOLD, { a: alpha, align: al, w: 700, ls: 8 });
  txt(name, tx, y0 + 6 * sc, 112, CREAM, { a: alpha, align: al, w: 900, ls: 2 });
}

function drawOverlay(t, Sd, Sl) {
  octx.clearRect(0, 0, W, H);
  const sc = W / 1080;
  let any = false;
  const card = inCard(t);
  if (card) {
    any = true;
    const k = t - card.t0, out = clamp((card.t1 - t) / 0.2, 0, 1);
    if (card.kind === 'round') {
      const s = scoreAt(card.t0);
      const a = easeOut(k / 0.35) * out;
      const lw = easeOut((k - 0.1) / 0.5) * 520 * sc;
      rect(W / 2 - lw / 2, H * 0.535, lw, 6 * sc, RED, out);
      txt('ROUND', W / 2, H * 0.4, 46, GOLD, { a, w: 700, ls: 26 });
      const big = card.n === 3 ? 'FINAL' : String(card.n);
      txt(big, W / 2, H * 0.515, card.n === 3 ? 190 : 300, card.n === 3 ? RED : CREAM, { a, w: 900, scale: 1.25 - 0.25 * easeOut(k / 0.4) });
      const a2 = easeOut((k - 0.45) / 0.35) * out;
      txt('PLACAR', W / 2, H * 0.6, 26, GOLD, { a: a2, w: 700, ls: 10 });
      txt(`DAVI  ${s.d}  ×  ${s.l}  LÉO`, W / 2, H * 0.645, 54, CREAM, { a: a2, w: 800, ls: 4 });
      if (card.n === 3) txt('quem acertar agora, leva o título', W / 2, H * 0.69, 30, 'rgba(244,239,230,0.75)', { a: a2, w: 500 });
    } else {
      const a = easeOut((k - 0.15) / 0.5);
      txt('O ÚLTIMO', W / 2, H * 0.33, 92, CREAM, { a, w: 900, ls: 4 });
      txt('GOLPE', W / 2, H * 0.33 + 96 * sc, 92, RED, { a, w: 900, ls: 4 });
      const a2 = easeOut((k - 0.7) / 0.4);
      rect(W / 2 - 40 * sc, H * 0.47, 80 * sc, 5 * sc, GOLD, a2);
      txt('VENCEDOR POR IPPON', W / 2, H * 0.53, 30, GOLD, { a: a2, w: 700, ls: 10 });
      txt('DAVI', W / 2, H * 0.62, 150, CREAM, { a: a2, w: 900, ls: 6, scale: 1.12 - 0.12 * easeOut((k - 0.7) / 0.5) });
      const a3 = easeOut((k - 1.3) / 0.4);
      txt('chute giratório no round final', W / 2, H * 0.67, 32, 'rgba(244,239,230,0.8)', { a: a3, w: 500 });
      txt(`placar final  ·  DAVI ${scoreAt(t).d} × ${scoreAt(t).l} LÉO  ·  IPPON`, W / 2, H * 0.71, 24, 'rgba(217,178,106,0.85)', { a: a3, w: 600, ls: 2 });
    }
    overlayTex.needsUpdate = true;
    return true;
  }
  // ---- intro: split-screen plates
  if (t < 2.8) {
    any = true;
    const a = win(t, 0.15, 2.75, 0.3, 0.2);
    // divider + VS
    const dv = easeOut((t - 0.1) / 0.45);
    rect(W / 2 - (W / 2) * dv, H / 2 - 4 * sc, W * dv, 8 * sc, '#0a0a0c', a);
    rect(W / 2 - (W / 2) * dv, H / 2 - 1.5 * sc, W * dv, 3 * sc, GOLD, a);
    const vs = easeOut((t - 0.85) / 0.3) * win(t, 0.85, 2.75, 0.01, 0.2);
    if (vs > 0) {
      octx.save(); octx.globalAlpha = vs; octx.translate(W / 2, H / 2); octx.rotate(Math.PI / 4);
      octx.fillStyle = '#0a0a0c'; octx.fillRect(-58 * sc, -58 * sc, 116 * sc, 116 * sc);
      octx.strokeStyle = GOLD; octx.lineWidth = 4 * sc; octx.strokeRect(-58 * sc, -58 * sc, 116 * sc, 116 * sc); octx.restore();
      txt('VS', W / 2, H / 2 + 22 * sc, 62, CREAM, { a: vs, w: 900, scale: 1.4 - 0.4 * easeOut((t - 0.85) / 0.3), shadow: false });
    }
    drawPlate(H * 0.455, 'LÉO', '“O FURACÃO”  ·  QUIMONO PRETO', RED, a * win(t, 0.3, 2.75, 0.3, 0.2), easeOut((t - 0.3) / 0.45), true);
    drawPlate(H * 0.955, 'DAVI', '“A TÉCNICA”  ·  QUIMONO BRANCO', CREAM, a * win(t, 0.6, 2.75, 0.3, 0.2), easeOut((t - 0.6) / 0.45), false);
    txt('ARENA CENTRAL  ·  DISPUTA DO TÍTULO', W / 2, 92 * sc, 24, GOLD, { a: a * 0.95, w: 700, ls: 8 });
  }
  // ---- title over the crane shot
  const ta = win(t, 3.0, 4.75, 0.45, 0.35);
  if (ta > 0) {
    any = true;
    const y = H * 0.16 + (1 - easeOut((t - 3.0) / 0.6)) * 24 * sc;
    txt('O ÚLTIMO', W / 2, y, 108, CREAM, { a: ta, w: 900, ls: 4, blur: 30 });
    txt('GOLPE', W / 2, y + 108 * sc, 108, RED, { a: ta, w: 900, ls: 4, blur: 30 });
    txt('3 ROUNDS  ·  1 CAMPEÃO', W / 2, y + 168 * sc, 26, GOLD, { a: ta, w: 700, ls: 10 });
  }
  // ---- round start slams
  for (const r of C.rounds) {
    const k = t - r.t0;
    if (k < 0 || k > 1.1) continue;
    any = true;
    const a = clamp(k / 0.08, 0, 1) * clamp((1.1 - k) / 0.25, 0, 1);
    const sl = 1.6 - 0.6 * easeOut(k / 0.22);
    if (r.n === 1) txt('ROUND 1', W / 2, H * 0.74, 64, GOLD, { a, w: 800, ls: 14, scale: 1 + (sl - 1) * 0.5 });
    txt('LUTE!', W / 2, H * 0.82, 150, CREAM, { a, w: 900, ls: 4, scale: sl, blur: 34 });
  }
  // ---- score bug
  const inRound = C.rounds.find((r) => t >= r.t0 && t < r.t1);
  const bugA = inRound ? clamp((t - inRound.t0 - 0.2) / 0.3, 0, 1) * (inRound.n === 3 ? clamp((T3 + 10.3 - t) / 0.3, 0, 1) : 1) : 0;
  if (bugA > 0) {
    any = true;
    const s = scoreAt(t), last = lastScore(t);
    const pop = (who) => (last && last.who === who && t - last.t < 0.5 ? 1 + 0.45 * Math.exp(-(t - last.t) * 7) : 1);
    const cx = W / 2, cy = 120 * sc, bw = 640 * sc, bh = 82 * sc;
    rect(cx - bw / 2, cy - bh / 2, bw, bh, 'rgba(8,8,11,0.78)', bugA);
    rect(cx - bw / 2, cy - bh / 2, 8 * sc, bh, CREAM, bugA);
    rect(cx + bw / 2 - 8 * sc, cy - bh / 2, 8 * sc, bh, RED, bugA);
    rect(cx - 62 * sc, cy - bh / 2, 124 * sc, bh, 'rgba(217,178,106,0.16)', bugA);
    txt('DAVI', cx - bw / 2 + 30 * sc, cy + 13 * sc, 36, CREAM, { a: bugA, align: 'left', w: 800, ls: 3, shadow: false });
    txt('LÉO', cx + bw / 2 - 30 * sc, cy + 13 * sc, 36, CREAM, { a: bugA, align: 'right', w: 800, ls: 3, shadow: false });
    txt(String(s.d), cx - 100 * sc, cy + 16 * sc, 48, CREAM, { a: bugA, w: 900, scale: pop('D'), shadow: false });
    txt(String(s.l), cx + 100 * sc, cy + 16 * sc, 48, RED, { a: bugA, w: 900, scale: pop('L'), shadow: false });
    txt(inRound.n === 3 ? 'FINAL' : `R${inRound.n}`, cx, cy - 2 * sc, 22, GOLD, { a: bugA, w: 800, ls: 4, shadow: false });
    // round clock (cosmetic)
    const clock = Math.max(0, 90 - (t - inRound.t0) * 1.0 - (inRound.n - 1) * 0);
    const mm = Math.floor(clock / 60), ss = Math.floor(clock % 60);
    txt(`${mm}:${String(ss).padStart(2, '0')}`, cx, cy + 26 * sc, 22, CREAM, { a: bugA * 0.85, w: 600, mono: true, shadow: false });
    // point callout
    if (last && last.who !== 'KO' && t - last.t < 1.3) {
      const k = t - last.t, ca = clamp(k / 0.08, 0, 1) * clamp((1.3 - k) / 0.3, 0, 1);
      const who = last.who === 'D' ? 'DAVI' : 'LÉO', col = last.who === 'D' ? CREAM : RED;
      txt(`+1  ${who}`, last.who === 'D' ? cx - bw / 4 : cx + bw / 4, cy + bh / 2 + 52 * sc + (1 - easeOut(k / 0.3)) * -20 * sc, 38, col, { a: ca, w: 900, ls: 3 });
    }
  }
  // ---- IPPON slam on the fall
  const ip = unwarp(C.slapT) - 0.05, k = t - ip;
  if (k >= 0 && t < T3 + 10.38) {
    any = true;
    const a = clamp(k / 0.06, 0, 1) * clamp((T3 + 10.38 - t) / 0.15, 0, 1);
    txt('IPPON!', W / 2, H * 0.2, 170, RED, { a, w: 900, ls: 6, scale: 1.5 - 0.5 * easeOut(k / 0.2), blur: 40 });
    txt('PONTO DECISIVO  ·  DAVI', W / 2, H * 0.2 + 62 * sc, 30, CREAM, { a: a * easeOut((k - 0.2) / 0.3), w: 700, ls: 8 });
  }
  if (any) overlayTex.needsUpdate = true;
  return any;
}

// ---------------------------------------------------------------- per-frame
const poseD = newPose(), poseL = newPose();
const tracks = { davi: C.davi, leo: C.leo };
function withIdle(P, tau, ph) {
  const a = P.idle;
  if (!a) return P;
  P.hipY += a * 0.007 * Math.sin(tau * 2 * Math.PI * 0.9 + ph);
  P.cLean += a * 0.018 * Math.sin(tau * 2 * Math.PI * 0.42 + ph);
  for (const h of ['handL', 'handR']) {
    P[h] = P[h].slice();
    P[h][0] += a * 0.012 * Math.sin(tau * 2 * Math.PI * 0.8 + ph + (h === 'handL' ? 0 : 1.7));
    P[h][1] += a * 0.01 * Math.sin(tau * 2 * Math.PI * 0.62 + ph + (h === 'handL' ? 0.6 : 2.4));
  }
  return P;
}
function headTarget(P) { return new THREE.Vector3(P.pos[0], P.hipY + 0.62, P.pos[1]); }

// crowd photo flashes
const FLASH_N = 70;
const flashPts = makePoints(FLASH_N, THREE.AdditiveBlending);
const flashSeats = Array.from({ length: FLASH_N }, (_, i) => arena.crowd[Math.floor(srand(i * 7.7 + 3) * arena.crowd.length)]);
window.__fs = { n: flashSeats.filter(Boolean).length, len: arena.crowd.length };
const impactsOut = C.fx.filter((f) => f.type === 'impact').map((f) => ({ t: unwarp(f.t), big: !!f.big, s: f.size }));
function excitement(t) {
  let e = 0.15;
  for (const f of impactsOut) { const dt = t - f.t; if (dt > -0.1 && dt < 3.5) e += (f.big ? 1.0 : 0.35 + 0.2 * f.s) * Math.exp(-Math.max(0, dt) / (f.big ? 1.6 : 0.9)); }
  if (t > unwarp(C.slapT)) e += 0.55;
  for (const r of C.rounds) { const dt = t - r.t0; if (dt > 0 && dt < 1.2) e += 0.3 * (1 - dt / 1.2); }
  return clamp(e, 0, 1.3);
}
function updateFlashes(t, excite) {
  const a = flashPts.geometry.attributes, fr = Math.floor(t * 30);
  for (let i = 0; i < FLASH_N; i++) {
    const c = flashSeats[i], h = srand(i * 13.1 + fr * 0.917);
    const on = h < 0.006 + excite * 0.035;
    a.aAlpha.array[i] = on ? 0.9 : 0;
    a.position.array.set([Math.cos(c.a) * (c.r - 0.15), c.y + 0.95 * c.s, Math.sin(c.a) * (c.r - 0.15)], i * 3);
    a.aSize.array[i] = 0.32; a.aColor.array.set([1, 0.97, 0.92], i * 3);
  }
  for (const k of ['position', 'aSize', 'aAlpha', 'aColor']) a[k].needsUpdate = true;
}

export function renderFrame(t) {
  const g = grade.uniforms;
  const card = inCard(t);
  if (card) {
    // black card: skip the 3D scene entirely
    viewsPass.enabled = false; bloom.enabled = false;
    g.uOverlay.value = drawOverlay(t, null, null) ? 1 : 0;
    g.uTime.value = t; g.uFlash.value = 0; g.uCA.value = 0; g.uFade.value = 1; g.uSat.value = 1;
    composer.render();
    viewsPass.enabled = true; bloom.enabled = true;
    return;
  }
  const tau = warp(t);
  const Pd = withIdle(C.davi(tau), tau, 0.0), Pl = withIdle(C.leo(tau), tau, 1.9);
  solvePose(Pd, headTarget(Pl), poseD);
  solvePose(Pl, headTarget(Pd), poseL);
  // velocities for dangling cloth
  const dt = 0.05;
  const vel = (tr, P) => { const Q0 = tr(tau - dt); return new THREE.Vector3((P.pos[0] - Q0.pos[0]) / dt, (P.hipY - Q0.hipY) / dt, (P.pos[1] - Q0.pos[1]) / dt); };
  const hv = (tr, S) => { const S0 = solvePose(tr(tau - dt), null); return S.headPos.clone().sub(S0.headPos).divideScalar(dt); };
  // right after a scene cut the look-back would cross the cut: zero the velocity there
  const fresh = C.rounds.some((r) => t - r.t0 >= 0 && t - r.t0 < 0.12);
  const Z = new THREE.Vector3();
  davi.apply(poseD, Pd, fresh ? Z : vel(C.davi, Pd), fresh ? Z : hv(C.davi, poseD), Pd.blink);
  leo.apply(poseL, Pl, fresh ? Z : vel(C.leo, Pl), fresh ? Z : hv(C.leo, poseL), Pl.blink);

  updateCamera(t);
  const { flash, ca } = updateFX(tau, t);
  updateTrails(tau, tracks);
  const excite = excitement(t);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3();
  arena.crowd.forEach((c, i) => {
    const bob = Math.max(0, Math.sin(tau * 9 + c.ph)) * 0.08 * excite + Math.sin(tau * 1.3 + c.ph) * 0.01;
    const x = Math.cos(c.a) * c.r, z = Math.sin(c.a) * c.r;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -c.a - Math.PI / 2);
    sv.setScalar(c.s);
    m.compose(new THREE.Vector3(x, c.y + 0.42 * c.s + bob, z), q, sv); arena.bodies.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, c.y + 0.86 * c.s + bob * 1.1, z), q, sv); arena.heads.setMatrixAt(i, m);
  });
  arena.bodies.instanceMatrix.needsUpdate = true; arena.heads.instanceMatrix.needsUpdate = true;
  arena.moteMat.uniforms.uTime.value = tau;
  updateFlashes(t, excite);

  const ov = drawOverlay(t, poseD, poseL);
  g.uOverlay.value = ov ? 1 : 0;
  g.uTime.value = t; g.uFlash.value = flash; g.uCA.value = ca;
  const slow = timeSpeed(t);
  g.uSat.value = 1.0 - (1 - slow) * 0.25;
  // fades: in from black at the start and after each card, a dip before each hard cut
  let fade = clamp((0.3 - t) / 0.3, 0, 1);
  for (const c of C.cards) {
    fade = Math.max(fade, clamp((t - (c.t0 - 0.12)) / 0.12, 0, 1) * 0.35);
    if (t >= c.t1) fade = Math.max(fade, clamp((c.t1 + 0.3 - t) / 0.3, 0, 1));
  }
  g.uFade.value = fade;
  composer.render();
}

// ---------------------------------------------------------------- API / playback
const tOutOf = (e) => (e.tOutFixed !== undefined ? e.tOutFixed : unwarp(e.t));
window.SCENE = {
  duration: DURATION, fps: FPS, renderFrame,
  events: () => C.events.map((e) => ({ ...e, tOut: tOutOf(e) })).sort((a, b) => a.tOut - b.tOut),
  meta: () => ({
    duration: DURATION, cut: CUT, T1: C.T1, T2: C.T2, T3: C.T3, E1: C.E1, E2: C.E2,
    dips: C.dips, cards: C.cards, rounds: C.rounds, score: C.score,
    tB: unwarp(C.tB), tK: unwarp(C.tK), fall: unwarp(C.fallT), slap: unwarp(C.slapT),
    shots: shots.map((s) => ({ t0: s.t0, t1: s.t1, type: s.type })),
  }),
  debug: (t) => {
    const tau = warp(t);
    const Sd = solvePose(C.davi(tau), null), Sl = solvePose(C.leo(tau), null);
    const J = (S) => Object.fromEntries(Object.entries(S).filter(([k, v]) => v.isVector3).map(([k, v]) => [k, v.toArray().map((x) => +x.toFixed(3))]));
    return { tau, davi: J(Sd), leo: J(Sl), contactB: globalThis.__contactB, punch: globalThis.__punch, contactK: globalThis.__contactK };
  },
};
window.SCENE_READY = true;


if (!RENDER) {
  const audio = document.getElementById('audio');
  const ui = document.getElementById('ui');
  let start = null, playing = false;
  const fit = () => { const st = document.getElementById('stage'); const s = Math.min((st.clientWidth || innerWidth) / W, (st.clientHeight || innerHeight) / H); canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px'; };
  addEventListener('resize', fit); fit();
  renderFrame(0.9);
  const play = () => {
    ui.classList.add('hidden'); playing = true; start = performance.now();
    if (audio) { audio.currentTime = 0; audio.play().catch(() => {}); }
  };
  ui.addEventListener('click', play);
  const loop = () => {
    requestAnimationFrame(loop);
    if (!playing) return;
    const t = (performance.now() - start) / 1000;
    if (t > DURATION + 0.6) { playing = false; ui.classList.remove('hidden'); ui.querySelector('span').textContent = '↻ Assistir de novo'; return; }
    renderFrame(Math.min(t, DURATION - 0.001));
  };
  loop();
}
