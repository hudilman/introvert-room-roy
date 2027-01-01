// Gambar 3D "Kota Barang Hilang" (Three.js): kota, warga, tokoh, musuh, benda rakitan, dan efeknya.
import * as T from '/vendor/three/three.module.js';
import { GLOWY, MATTE, SHINY, ball, mold, pill, tube } from '../brawl/view.js';
import { BRIDGE, CRATES, FAN, GAP, SPRING, THING, THINGS, ZONES, floorAt, ready } from './world.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const ring = (r, t, arc = Math.PI * 2) => new T.TorusGeometry(r, t, 10, 30, arc);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const Q = Math.PI / 2;
const WOOD = '#8a5a40';
const INK = '#221820';
const GOLD = '#f0b93c';

/** Bahan satu kawasan: warnanya bisa memudar jadi abu-abu. */
function zoneMaterial(base) {
  const m = base.clone();
  m.userData.fade = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uFade = m.userData.fade;
    s.fragmentShader = `uniform float uFade;\n${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.095, 0.13) + grey * vec3(0.62, 0.6, 0.72), uFade);`);
  };
  return m;
}

/* ---------- Wajah dan tokoh ---------- */

function face(m, y, z, gap = 0.2, s = 0.1, x = 0) {
  for (const k of [-1, 1]) {
    m.add(ball, INK, [x + k * gap, y, z], [s, s * 1.25, s * 0.7]).add(ball, '#ffffff', [x + k * gap + s * 0.3, y + s * 0.5, z + s * 0.55], [s * 0.32, s * 0.32, s * 0.22])
      .add(ball, '#ee8f88', [x + k * (gap + s * 1.7), y - s * 1.7, z - s * 0.5], [s, s * 0.6, s * 0.5]);
  }
  return m.add(ring(s * 0.7, s * 0.18, Math.PI), INK, [x, y - s * 1.3, z + s * 0.3], [1, 1, 1], [0, 0, Math.PI]);
}
const arm = (r, len, color) => mold().add(pill(r, len), color, [0, -len / 2, 0]).add(ball, color, [0, -len, 0], [r * 1.6, r * 1.5, r * 1.6]).mesh();
const SHADE = new T.MeshBasicMaterial({ color: '#8c7bd0', depthFunc: T.GreaterDepth, depthWrite: false });

/** Satu tokoh: root > body + kaki. `ghost` = bayangan yang terlihat dari balik benda. */
export function buildChar(kind) {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const a = { kind, root, body, arms: [], legs: [], t: Math.random() * 9 };
  const m = mold();
  let limb = '#e8604e';
  let hip = 0.3;
  let shoulder = [0.42, 1.0];
  if (kind === 'kaus') {
    const cream = '#fff0d8';
    for (let i = 0; i < 5; i++) m.add(tube(0.4, 0.4 + (i ? 0 : 0.03), 0.25, 24), i % 2 ? cream : limb, [0, 0.42 + i * 0.25, 0]);
    m.add(ring(0.38, 0.1), cream, [0, 1.58, 0], [1, 1, 1.5], [Q, 0, 0]).add(tube(0.34, 0.34, 0.02, 24), '#a33c30', [0, 1.6, 0])
      .add(ball, limb, [0, 0.36, 0.14], [0.42, 0.3, 0.56]).add(ball, cream, [0, 0.34, 0.5], [0.33, 0.25, 0.3]);
    face(m, 1.2, 0.4, 0.16, 0.085);
  } else if (kind === 'kunci') {
    limb = GOLD;
    m.add(ring(0.42, 0.15), GOLD, [0, 1.55, 0]).add(tube(0.38, 0.38, 0.14, 24), '#ffe6a0', [0, 1.55, 0], [1, 1, 1], [Q, 0, 0])
      .add(pill(0.14, 0.72), GOLD, [0, 0.72, 0]).add(box(0.36, 0.14, 0.14), GOLD, [0.26, 0.42, 0]).add(box(0.28, 0.14, 0.14), GOLD, [0.22, 0.68, 0]);
    face(m, 1.6, 0.1, 0.14, 0.08);
    shoulder = [0.14, 1.0];
    hip = 0.1;
  } else if (kind === 'senter') {
    limb = '#3a63ad';
    m.add(pill(0.28, 0.55), '#4f7fd0', [0, 0.75, 0]).add(ring(0.285, 0.045), '#fff0d8', [0, 0.66, 0], [1, 1, 1], [Q, 0, 0])
      .add(tube(0.47, 0.28, 0.55, 28), '#3a63ad', [0, 1.42, 0.06], [1, 1, 1], [Q, 0, 0]).add(tube(0.42, 0.42, 0.05, 28), '#fff3c0', [0, 1.42, 0.34], [1, 1, 1], [Q, 0, 0]);
    face(m, 1.46, 0.38, 0.15, 0.075);
    shoulder = [0.29, 0.95];
    hip = 0.14;
    const cone = new T.Mesh(new T.ConeGeometry(2.3, 7, 28, 1, true).translate(0, -3.5, 0).rotateX(-Q), new T.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false }));
    cone.position.set(0, 1.35, 0.4);
    cone.visible = false;
    a.beam = cone;
    body.add(cone);
  } else {
    limb = '#4f9ad0';
    m.add(box(0.74, 0.62, 0.46), '#f29db0', [0, 1.2, 0]).add(box(0.78, 0.56, 0.5), '#4f9ad0', [0, 0.66, 0]).add(box(0.79, 0.07, 0.51), '#fff0d8', [0, 0.84, 0]);
    face(m, 1.24, 0.24, 0.18, 0.08);
    shoulder = [0.4, 0.98];
    hip = 0.2;
    const u = mold().add(tube(0.035, 0.035, 1.5, 8), '#7a4a34', [0, 0.75, 0]);
    for (let i = 0; i < 8; i++) u.add(new T.SphereGeometry(1.15, 6, 8, (i * Math.PI) / 4, Math.PI / 4, 0, 1.2), i % 2 ? '#fff0d8' : '#9a6bc0', [0, 0.55, 0], [1, 0.85, 1]);
    a.umbrella = u.mesh(DOUBLE);
    a.umbrella.position.set(0.1, 1.3, 0.1);
    body.add(a.umbrella);
  }
  const main = m.mesh(kind === 'kunci' ? SHINY : MATTE);
  body.add(main);
  for (const k of [-1, 1]) {
    const hand = arm(0.075, 0.42, kind === 'apus' ? '#f29db0' : limb);
    hand.position.set(k * shoulder[0], shoulder[1], 0);
    body.add(hand);
    a.arms.push(hand);
    const leg = arm(0.08, 0.28, limb);
    leg.position.set(k * hip, 0.34, 0);
    if (kind !== 'kaus') root.add(leg);
    a.legs.push(leg);
  }
  for (const o of [main, ...a.arms]) {
    const g = new T.Mesh(o.geometry, SHADE);
    g.renderOrder = 1;
    o.add(g);
    o.renderOrder = 2;
  }
  return a;
}
const DOUBLE = MATTE.clone();
DOUBLE.side = T.DoubleSide;

/** p: { x, y, z, dir, speed, air, glide, beam, work, down, swing (0..1), skill (0..1) } */
export function poseChar(a, p, dt) {
  a.t += dt * (2 + p.speed * 1.9);
  const walk = Math.min(1, p.speed / 4);
  const s = Math.sin(a.t * 2);
  const kaus = a.kind === 'kaus';
  a.root.position.set(p.x, p.y, p.z);
  a.root.rotation.y = p.dir;
  const fall = ease(9, dt);
  a.body.rotation.x += ((p.down ? -1.45 : walk * 0.12 + (p.work ? 0.2 : 0)) - a.body.rotation.x) * fall;
  a.body.rotation.z = s * 0.06 * walk;
  const bob = p.air ? 0.06 : Math.abs(s) * (kaus ? 0.28 : 0.09) * walk + Math.sin(a.t * 0.8) * 0.015;
  a.body.position.y = bob + (p.down ? 0.2 : 0);
  const stretch = kaus && p.skill > 0 ? Math.sin(p.skill * Math.PI) : 0;
  a.body.scale.set(1 - bob * 0.25, 1 + bob * 0.35, 1 + stretch * 0.4);
  if (a.kind === 'kunci') a.body.rotation.y = p.skill > 0 ? (1 - p.skill) * Math.PI * 4 : 0;
  a.legs.forEach((leg, i) => { leg.rotation.x = p.air ? 0.5 * (i ? 1 : -1) : (i ? s : -s) * 0.9 * walk; });
  a.arms.forEach((hand, i) => {
    const k = i ? 1 : -1;
    let x = (i ? -s : s) * 0.9 * walk - 0.15;
    let z = k * 0.45;
    hand.scale.y = 1;
    if (p.air) { x = -0.6; z = k * 1.9; }
    if (p.glide) { x = -0.3; z = k * 2.75; }
    if (p.work) x = -1.4 + Math.sin(a.t * 7 + i * 2) * 0.5;
    if (p.beam) { x = -1.2; z = k * 0.3; }
    if (i && p.swing > 0) { x = -1.6; z = Math.cos(p.swing * Math.PI) * 0.9; hand.scale.y = 1.35; }
    if (i && stretch) { x = -1.6; z = 0; hand.scale.y = 1 + stretch * 9; }
    hand.rotation.set(x, 0, z);
  });
  if (a.beam) a.beam.visible = Boolean(p.beam);
  if (a.umbrella) a.umbrella.visible = Boolean(p.glide);
}

/* ---------- Musuh ---------- */

function mothParts(scale, queen) {
  const g = new T.Group();
  const in1 = new T.Group();
  in1.scale.setScalar(scale);
  g.add(in1);
  const m = mold().add(ball, queen ? '#4a3a63' : '#5d5570', [0, 0, 0], [0.3, 0.34, 0.5]).add(ball, '#cfc4e0', [0, 0.1, 0.16], [0.27, 0.22, 0.2]);
  const eye = mold();
  for (const k of [-1, 1]) {
    m.add(pill(0.02, 0.36), '#5d5570', [k * 0.14, 0.46, 0.33], [1, 1, 1], [0.4, 0, -k * 0.4]);
    eye.add(ball, queen ? '#ff8a6a' : '#ffe27a', [k * 0.13, 0.08, 0.45], [0.09, 0.11, 0.06]);
  }
  if (queen) {
    m.add(tube(0.2, 0.17, 0.12, 20), GOLD, [0, 0.4, 0.2]);
    for (let i = 0; i < 5; i++) m.add(new T.ConeGeometry(0.06, 0.18, 8), GOLD, [Math.cos(i * 1.257) * 0.17, 0.52, 0.2 + Math.sin(i * 1.257) * 0.17]);
  }
  in1.add(m.mesh(), eye.mesh(GLOWY));
  const wings = [-1, 1].map((k) => {
    const w = mold().add(ball, queen ? '#9a6bb5' : '#8b82a3', [k * 0.62, 0, 0.02], [0.62, 0.04, 0.46]).add(ball, queen ? '#6b4a8a' : '#6f6788', [k * 0.42, -0.02, -0.42], [0.42, 0.035, 0.32])
      .add(ball, queen ? '#ffd27a' : '#c5bdd6', [k * 0.72, 0.03, 0.05], [0.17, 0.03, 0.17]).mesh();
    w.position.set(k * 0.15, 0.12, 0);
    in1.add(w);
    return w;
  });
  return { root: g, in1, wings };
}
function buildFoe(kind) {
  if (kind === 'ngengat') return { kind, ...mothParts(1, false) };
  const root = new T.Group();
  const in1 = new T.Group();
  root.add(in1);
  const m = mold();
  if (kind === 'debu') {
    m.add(ball, '#9b93a8', [0, 0.45, 0], [0.5, 0.43, 0.5]);
    for (let i = 0; i < 14; i++) { const a = i * 2.4; const y = 0.2 + (i / 14) * 0.6; m.add(ball, i % 2 ? '#aca4b8' : '#8a8298', [Math.cos(a) * 0.4, y, Math.sin(a) * 0.4], [0.2, 0.17, 0.2]); }
    m.add(ball, '#fff', [-0.16, 0.55, 0.5], [0.13, 0.15, 0.08]).add(ball, '#fff', [0.16, 0.55, 0.5], [0.13, 0.15, 0.08]).add(ball, INK, [-0.14, 0.53, 0.57], [0.06, 0.08, 0.04]).add(ball, INK, [0.14, 0.53, 0.57], [0.06, 0.08, 0.04])
      .add(box(0.2, 0.05, 0.05), INK, [-0.16, 0.74, 0.52], [1, 1, 1], [0, 0, -0.4]).add(box(0.2, 0.05, 0.05), INK, [0.16, 0.74, 0.52], [1, 1, 1], [0, 0, 0.4]);
  } else {
    m.add(pill(0.07, 1.4), '#c8d0de', [0, 0.35, 0], [1, 1, 1], [Q, 0, 0]).add(pill(0.07, 1.2), '#c8d0de', [0, 0.85, 0], [1, 1, 1], [Q - 0.2, 0, 0]).add(ring(0.25, 0.07), '#c8d0de', [0, 0.6, -0.8], [1, 1, 1], [0, Q, 0])
      .add(ball, '#d9584a', [0, 0.62, 0.72], [0.34, 0.4, 0.3]).add(ball, '#fff', [-0.13, 0.72, 0.96], [0.1, 0.12, 0.07]).add(ball, '#fff', [0.13, 0.72, 0.96], [0.1, 0.12, 0.07])
      .add(ball, INK, [-0.11, 0.71, 1.02], [0.05, 0.07, 0.03]).add(ball, INK, [0.11, 0.71, 1.02], [0.05, 0.07, 0.03]);
  }
  in1.add(m.mesh(kind === 'peniti' ? SHINY : MATTE));
  return { kind, root, in1, wings: [] };
}

/* ---------- Gambar di kanvas: muka jam dan coretan ---------- */

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const clockFace = () => painted(512, 512, (q) => {
  q.fillStyle = '#fff3d8'; q.fillRect(0, 0, 512, 512);
  q.fillStyle = '#4a2f2a'; q.font = '700 58px Georgia, serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
  for (let i = 1; i < 13; i++) { const a = (i * Math.PI) / 6; q.fillText(i, 256 + Math.sin(a) * 196, 256 - Math.cos(a) * 196); }
  q.fillStyle = '#e58f86';
  for (const x of [150, 362]) { q.beginPath(); q.arc(x, 315, 26, 0, 7); q.fill(); }
  q.strokeStyle = '#4a2f2a'; q.lineWidth = 10; q.lineCap = 'round';
  for (const x of [176, 336]) { q.beginPath(); q.arc(x, 262, 24, Math.PI, 0); q.stroke(); }
  q.beginPath(); q.arc(256, 318, 26, 0.2, Math.PI - 0.2); q.stroke();
});
const scribble = () => painted(512, 384, (q) => {
  q.clearRect(0, 0, 512, 384);
  q.lineWidth = 15; q.lineCap = 'round'; q.lineJoin = 'round';
  ['#e8604e', '#4f9ad0', '#f0b93c', '#6fb56a', '#9a6bc0'].forEach((c, n) => {
    q.strokeStyle = c; q.beginPath();
    for (let i = 0; i < 46; i++) q.lineTo(256 + Math.sin(i * 1.9 + n) * 225 * Math.cos(i * 0.31 + n), 192 + Math.cos(i * 2.3 + n * 2) * 165);
    q.stroke();
  });
});

/* ---------- Kota ---------- */

export function createView(canvas, touch) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new T.Scene();
  scene.background = new T.Color('#2a2038');
  scene.fog = new T.Fog('#2f2540', 26, 58);
  const camera = new T.PerspectiveCamera(42, 1, 1, 120);
  const sky = new T.HemisphereLight('#c3bdf5', '#5a3a30', 1.35);
  const sun = new T.DirectionalLight('#ffdcae', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 17, bottom: -15, near: 1, far: 60 });
  sun.shadow.normalBias = 0.05;
  const rim = new T.DirectionalLight('#8a9cff', 1.1);
  rim.position.set(10, 8, -10);
  const warm = new T.PointLight('#ffb860', 0, 15); // pindah ke jendela terdekat
  const torch = new T.PointLight('#ffe9a0', 0, 9);
  scene.add(sky, sun, sun.target, rim, warm, torch);

  // Tiap kawasan dilebur jadi beberapa mesh saja, dengan bahan yang bisa memudar
  const zones = Object.fromEntries(Object.keys(ZONES).map((id) => [id, { matte: mold(), shiny: mold(), glow: mold(), fade: 1, mats: [zoneMaterial(MATTE), zoneMaterial(SHINY), zoneMaterial(GLOWY)] }]));
  const { pusat, barat, selatan, timur } = zones;
  const windowAt = (z, x, y, d, s = 0.5, ry = 0) => {
    z.matte.add(box(s * 1.5, s * 1.8, 0.1), '#5a3a2a', [x, y, d], [1, 1, 1], [0, ry, 0]);
    z.glow.add(box(s * 1.15, s * 1.45, 0.14), '#ffcb6a', [x, y, d], [1, 1, 1], [0, ry, 0]);
    z.matte.add(box(s * 0.12, s * 1.45, 0.17), '#5a3a2a', [x, y, d], [1, 1, 1], [0, ry, 0]);
  };
  const doorAt = (z, x, d, s = 1, color = '#7a4a34') => {
    z.matte.add(box(1.1 * s, 1.5 * s, 0.16), color, [x, 0.75 * s, d]).add(tube(0.55 * s, 0.55 * s, 0.16, 24), color, [x, 1.5 * s, d], [1, 1, 1], [Q, 0, 0]);
    z.shiny.add(ball, GOLD, [x + 0.35 * s, 0.8 * s, d + 0.12], [0.08, 0.08, 0.08]);
  };
  const spool = (z, x, d, r, h, color) => z.matte.add(tube(r, r, h * 0.16, 30), '#d9a25e', [x, h * 0.08, d]).add(tube(r * 0.76, r * 0.76, h * 0.7, 30), color, [x, h * 0.5, d]).add(tube(r, r, h * 0.16, 30), '#d9a25e', [x, h * 0.92, d]);

  // Lantai papan, dipotong jurang
  for (let x = -40; x < 56; x += 2) {
    if (x >= GAP.x0 && x < GAP.x1) continue;
    const tone = ['#9a6a48', '#8f6142', '#a06f4b'][(x / 2 + 90) % 3];
    const edge = x < -14 ? 13 : 12;
    const cut = x >= GAP.x1 ? [[timur, -17, 31]] : [[x < -14 ? barat : pusat, -17, edge], [selatan, edge, 31]];
    for (const [z, a, b] of cut) z.matte.add(box(1.94, 0.6, b - a), tone, [x + 1, -0.3, (a + b) / 2]);
  }
  for (const [x, z] of [[GAP.x0, pusat], [GAP.x1, timur]]) z.matte.add(box(0.5, 12, 48), '#4a3038', [x + (x === GAP.x0 ? -0.25 : 0.25), -6.6, 7]);
  // Balik dinding: papan belakang, tiang, pipa
  for (const [z, x0, x1] of [[barat, -44, -14], [pusat, -14, 20], [timur, 20, 60]]) {
    z.matte.add(box(x1 - x0, 20, 0.6), '#4b3850', [(x0 + x1) / 2, 4, -19]).add(box(x1 - x0, 0.9, 0.9), '#6b4a3a', [(x0 + x1) / 2, 12, -18.4]);
    for (let x = x0 + 4; x < x1; x += 10) z.matte.add(box(1.2, 24, 1), '#6b4a3a', [x, 4, -18.4]);
    z.shiny.add(tube(0.4, 0.4, x1 - x0, 16), '#b07a4a', [(x0 + x1) / 2, 9.5, -18], [1, 1, 1], [0, 0, Q]);
  }
  barat.matte.add(box(0.6, 20, 50), '#433249', [-41, 4, 7]);
  timur.matte.add(box(0.6, 20, 50), '#433249', [57, 4, 7]);

  // Pusat: plaza, menara korek, toko
  pusat.matte.add(tube(6.5, 6.5, 0.05, 56), '#b5574a', [0, 0.03, 0.5]).add(ring(6.2, 0.07), '#ffe2b0', [0, 0.05, 0.5], [1, 1, 1], [Q, 0, 0]).add(tube(2.4, 2.4, 0.05, 40), '#d9a05a', [0, 0.05, 0.5]);
  pusat.matte.add(box(9, 0.35, 5), WOOD, [0, 0.175, -11]);
  const tower = (x, z, w, d, floors, colors) => colors.slice(0, floors).forEach((c, i) => {
    const y = 1.05 + i * 2.1;
    pusat.matte.add(box(w, 2, d), c, [x, y, z]).add(box(w + 0.08, 0.35, d + 0.08), '#3a2a2a', [x, y - 0.84, z]);
    for (const k of [-1, 1]) windowAt(pusat, x + k * w * 0.25, y + 0.12, z + d / 2, 0.55);
  });
  tower(-8.5, -13, 4.2, 3.1, 4, ['#d9644a', '#e0a84a', '#5b7fc4', '#7fae6a']);
  tower(8.5, -13, 3.9, 3.9, 3, ['#6a9fb5', '#e8c27a', '#b56a8a']);
  for (const x of [-1, 0, 1]) pusat.matte.add(tube(0.07, 0.07, 1.5, 8), '#e9c890', [8.5 + x, 7.2, -13.6], [1, 1, 1], [0, 0, -x * 0.25]).add(ball, '#d9443a', [8.5 + x * 1.2, 7.95, -13.6], [0.16, 0.22, 0.16]);
  pusat.matte.add(box(3.6, 1.2, 1.5), '#5b8a7a', [9, 0.6, -6.4]).add(box(3.8, 0.12, 1.7), '#f4d9a0', [9, 1.25, -6.4]);
  for (const x of [7.3, 10.7]) pusat.matte.add(tube(0.08, 0.08, 3.1, 10), '#e9c890', [x, 1.55, -6.9]);
  for (let i = 0; i < 6; i++) pusat.matte.add(box(0.65, 0.1, 2.1), i % 2 ? '#fff0d8' : '#e8604e', [7.38 + i * 0.65, 3.1, -6.3], [1, 1, 1], [0.3, 0, 0]);
  [GOLD, '#9ad8ff', '#e8604e', '#8fca7a'].forEach((c, i) => pusat.shiny.add(tube(0.24, 0.24, 0.1, 20), c, [7.9 + i * 0.72, 1.45, -6.2], [1, 1, 1], [1.1, 0, 0]));

  // Barat: teko, rak buku, cangkir
  barat.shiny.add(ball, '#4f9a94', [-24, 2.35, -9], [3.5, 2.5, 3.4]).add(tube(1.6, 2.2, 0.5), '#3f7f7a', [-24, 4.55, -9]).add(pill(0.5, 2.4), '#4f9a94', [-20.2, 3, -9], [1, 1, 1], [0, 0, -0.75]).add(ring(1.4, 0.3), '#4f9a94', [-27.6, 2.5, -9]).add(ring(3.45, 0.1), '#ffe9c8', [-24, 1.75, -9], [1, 0.97, 1], [Q, 0, 0]);
  face(barat.matte, 2.9, -5.65, 0.75, 0.26, -24);
  doorAt(barat, -21.9, -6.25, 0.95, '#e88a3c');
  const books = ['#a8503f', '#4f6a9a', '#c99a3b', '#5f8a5a', '#7a4a6a', '#3f6a6a', '#c0704a', '#8a8a9a', '#b5574a'];
  books.forEach((c, i) => { barat.matte.add(box(0.94, 5.7, 4.6), c, [-39 + i, 2.85, -13]).add(box(0.96, 0.3, 4.62), '#f4d9a0', [-39 + i, 4.6, -13]).add(box(0.96, 0.14, 4.62), '#f4d9a0', [-39 + i, 1.3, -13]); });
  barat.matte.add(box(9.2, 0.3, 5.1), WOOD, [-35, 5.86, -13]);
  barat.shiny.add(tube(2, 1.5, 3, 36), '#e8dcc8', [-17, 1.5, -14]).add(ring(0.8, 0.17), '#e8dcc8', [-15, 1.6, -14]).add(tube(1.8, 1.8, 0.06, 32), '#8a5230', [-17, 2.98, -14]).add(ring(1.95, 0.07), '#4f7fb0', [-17, 2.6, -14], [1, 1, 1], [Q, 0, 0]);
  barat.matte.add(box(1.7, 1.5, 1.7), '#c9a06a', [-20, 0.75, -14.5]).add(box(1.72, 0.12, 0.5), '#e9d2a0', [-20, 1.46, -14.5]);
  barat.matte.add(box(3, 4, 3), '#7fae6a', [-38, 2, 3]).add(new T.ConeGeometry(2.5, 1.8, 4), '#c0604a', [-38, 4.9, 3], [1, 1, 1], [0, Math.PI / 4, 0]);
  windowAt(barat, -36.45, 2.4, 3, 0.7, Q);
  spool(barat, -29, 3, 1.1, 1.6, '#5b9a6a');

  // Selatan: bantal jarum, laci, deretan gulungan benang
  selatan.matte.add(ball, '#c9485a', [-16, 1.15, 17], [2.5, 1.35, 2.5]).add(tube(2.2, 2.3, 0.6, 32), '#8a5a40', [-16, 0.3, 17]);
  for (let i = 0; i < 8; i++) selatan.matte.add(tube(0.03, 0.03, 1.1, 6), '#dfe5ef', [-16 + Math.cos(i * 0.9) * 1.25, 2.6, 17 - Math.abs(Math.sin(i * 0.9)) * 1.1], [1, 1, 1], [-0.2, 0, Math.cos(i * 0.9) * -0.35]).add(ball, ['#ffcf4a', '#9ad8ff', '#8fca7a', '#fff'][i % 4], [-16 + Math.cos(i * 0.9) * 1.45, 3.15, 17 - Math.abs(Math.sin(i * 0.9)) * 1.2], [0.17, 0.17, 0.17]);
  face(selatan.matte, 1.5, 19.4, 0.55, 0.2, -16);
  selatan.matte.add(box(17.2, 3.8, 0.8), '#7a4a38', [4, 1.9, 17.5]).add(box(0.8, 3.8, 14), '#7a4a38', [12.2, 1.9, 24.5]).add(box(0.8, 3.8, 5), '#7a4a38', [-4.2, 1.9, 20.2]).add(box(0.8, 3.8, 5.6), '#7a4a38', [-4.2, 1.9, 28.8])
    .add(box(17.4, 0.2, 1), '#a8704e', [4, 3.85, 17.5]).add(box(1, 0.2, 14), '#a8704e', [12.2, 3.85, 24.5]).add(box(1, 0.2, 5), '#a8704e', [-4.2, 3.85, 20.2]).add(box(1, 0.2, 5.6), '#a8704e', [-4.2, 3.85, 28.8])
    .add(box(6, 3.5, 4), '#6a7a9a', [8.5, 1.75, 28]).add(box(6.1, 0.3, 4.1), '#c9b48a', [8.5, 3.46, 28]).add(box(16, 0.04, 13), '#5a3a4a', [4, 0.02, 24.4]);
  [[-24, 30, '#4f7fd0'], [-29, 29.5, '#e8604e'], [-36, 22, '#9a6bc0'], [-38, 17, '#e0a84a']].forEach(([x, z, c]) => spool(selatan, x, z, 0.95, 1.9, c));
  selatan.matte.add(ring(1.6, 0.14), '#6fb56a', [-26, 0.15, 22], [1, 1, 1], [Q, 0, 0]).add(ring(1.3, 0.14), '#6fb56a', [-25.7, 0.35, 22.2], [1, 1, 1], [Q, 0, 0]);

  // Timur: radio, dinding coretan, menara balok
  timur.matte.add(box(4.4, 3.5, 2.3), '#a8623e', [32, 1.8, -9]).add(box(4.5, 0.2, 2.4), '#7a4630', [32, 3.5, -9]).add(tube(0.8, 0.8, 0.1, 30), '#e8d2a0', [30.9, 1.5, -7.82], [1, 1, 1], [Q, 0, 0]);
  for (let i = -3; i < 4; i++) timur.matte.add(box(1.3, 0.06, 0.05), '#6a4a34', [30.9, 1.5 + i * 0.17, -7.75]);
  timur.glow.add(box(1.6, 0.5, 0.08), '#ffcb6a', [32.9, 2.85, -7.83]);
  timur.shiny.add(tube(0.3, 0.3, 0.2, 20), GOLD, [33.6, 1, -7.8], [1, 1, 1], [Q, 0, 0]).add(tube(0.3, 0.3, 0.2, 20), GOLD, [32.4, 1, -7.8], [1, 1, 1], [Q, 0, 0]);
  face(timur.matte, 2.2, -7.78, 0.42, 0.17, 33);
  timur.matte.add(box(1.5, 1.3, 1.5), '#c9a06a', [29, 0.65, -6.6]).add(box(1.6, 2.5, 1.6), '#b58a5a', [28.6, 1.25, -9]);
  for (const [z, d] of [[-11, 14], [11, 14], [24.5, 13]]) timur.matte.add(box(0.8, 6, d), '#8a6a72', [38, 3, z]).add(box(1, 0.3, d), '#b59a90', [38, 6, z]);
  const block = (x, y, z, w, h, c, mark) => { timur.matte.add(box(w, h, w), c, [x, y + h / 2, z]).add(box(w * 0.7, h * 0.6, 0.06), '#fff3d8', [x, y + h / 2, z + w / 2]).add(mark === 'o' ? ring(0.42, 0.12) : box(0.9, 0.22, 0.1), c, [x, y + h / 2, z + w / 2 + 0.05]); };
  block(48, 0, -11, 5, 3.5, '#4f9ad0', 'o');
  block(48, 3.5, -11, 5, 3.5, '#e8604e', 'i');
  block(43, 0, -12, 4, 3.5, '#f0b93c', 'i');
  block(50, 0, 7, 3.2, 4, '#6fb56a', 'o');

  for (const z of Object.values(zones)) {
    z.meshes = [z.matte.mesh(z.mats[0]), z.shiny.mesh(z.mats[1]), ...(z.glow ? [z.glow.mesh(z.mats[2])] : [])].filter((m) => m.geometry.attributes.position.count);
    z.meshes.forEach((m, i) => { if (i === 2) m.castShadow = false; scene.add(m); });
  }

  // Serpihan kelabu yang melayang di kawasan yang memudar
  const ASH = 90;
  const ash = new T.InstancedMesh(box(0.16, 0.16, 0.16), new T.MeshStandardMaterial({ color: '#a7a2ba', transparent: true, opacity: 0.55 }), ASH);
  ash.frustumCulled = false;
  scene.add(ash);

  /* ---- Bu Weker ---- */
  const weker = new T.Group();
  weker.position.set(0, 0, -12);
  weker.scale.setScalar(1.42);
  const gold = mold().add(ring(2.32, 0.2), GOLD, [0, 3.3, 0.76]).add(ball, GOLD, [-1.5, 5.75, 0], [0.9, 0.62, 0.9], [0, 0, 0.45]).add(ball, GOLD, [1.5, 5.75, 0], [0.9, 0.62, 0.9], [0, 0, -0.45]);
  weker.add(mold().add(tube(2.5, 2.5, 1.5, 56), '#d8584a', [0, 3.3, 0], [1, 1, 1], [Q, 0, 0]).add(pill(0.17, 1.1), '#8a3a32', [-1.55, 0.75, 0], [1, 1, 1], [0, 0, -0.45]).add(pill(0.17, 1.1), '#8a3a32', [1.55, 0.75, 0], [1, 1, 1], [0, 0, 0.45]).add(box(2, 0.16, 1.6), WOOD, [0, 6.53, 0]).add(box(1.2, 0.8, 1), WOOD, [0, 6.1, 0]).mesh(zones.pusat.mats[0]), gold.mesh(zones.pusat.mats[1]));
  const dial = new T.Mesh(new T.CircleGeometry(2.15, 56), new T.MeshStandardMaterial({ map: clockFace(), roughness: 0.8 }));
  dial.position.set(0, 3.3, 0.77);
  weker.add(dial);
  const hands = [[0.15, 1.05, '#4a2f2a', 0], [0.12, 1.6, '#4a2f2a', 0.03], [0.06, 1.75, '#d8443a', 0.06]].map(([w, h, c, d]) => {
    const m = mold().add(box(w, h, 0.05), c, [0, h / 2 - 0.15, 0]).add(ball, c, [0, 0, 0], [0.14, 0.14, 0.06]).mesh();
    m.position.set(0, 3.3, 0.84 + d);
    weker.add(m);
    return m;
  });
  scene.add(weker);
  let chime = 0;

  /* ---- Benda rakitan: bagiannya terbang masuk satu per satu ---- */
  const builds = {};
  function kit(id, at, parts, scatter = 1.8) {
    const g = new T.Group();
    g.position.set(...at);
    scene.add(g);
    builds[id] = {
      g, at: 0, parts: parts.map(([m, r = [0, 0, 0]], i) => {
        // Titik tengah bagian jadi porosnya supaya enak saat melayang
        m.geometry.computeBoundingBox();
        const c = m.geometry.boundingBox.getCenter(V(0, 0, 0));
        m.geometry.translate(-c.x, -c.y, -c.z);
        g.add(m);
        const a = i * 2.4 + 0.6;
        return { m, to: c, r, from: V(Math.cos(a) * scatter * (0.7 + (i % 3) * 0.25), 0.28, Math.sin(a) * scatter * (0.7 + (i % 3) * 0.25)), tilt: V(Q * (i % 2), a, 0.3 * (i % 3)) };
      }),
    };
  }
  const wood = '#d9a25e';
  kit('pegas', [SPRING.x, 0, SPRING.z], [
    [mold().add(tube(1.25, 1.35, 0.2, 30), wood, [0, 0.1, 0]).mesh()], [mold().add(ring(0.7, 0.09), '#c8d0de', [0, 0.35, 0], [1, 1, 1], [Q, 0, 0]).mesh(SHINY)], [mold().add(ring(0.7, 0.09), '#c8d0de', [0, 0.55, 0], [1, 1, 1], [Q, 0, 0]).mesh(SHINY)],
    [mold().add(ring(0.7, 0.09), '#c8d0de', [0, 0.75, 0], [1, 1, 1], [Q, 0, 0]).mesh(SHINY)], [mold().add(tube(1.2, 1.2, 0.14, 30), '#e8604e', [0, 0.92, 0]).add(tube(0.5, 0.5, 0.16, 24), '#fff0d8', [0, 0.93, 0]).mesh()]]);
  const blade = (a) => mold().add(ball, '#9ad8ff', [Math.cos(a) * 0.75, 0.5, Math.sin(a) * 0.75], [0.7, 0.05, 0.3], [0, -a, 0]).mesh(SHINY);
  kit('kipas', [FAN.x, 0, FAN.z], [[mold().add(tube(1.6, 1.7, 0.24, 30), '#4f6a9a', [0, 0.12, 0]).mesh()], [mold().add(tube(0.25, 0.3, 0.5, 16), GOLD, [0, 0.4, 0]).mesh(SHINY)], [blade(0)], [blade(2.09)], [blade(4.19)]]);
  kit('jembatan', [BRIDGE.x, 0, BRIDGE.z], [-1, 0, 1].flatMap((k) => {
    const x = k * 4.3;
    return [[mold().add(box(4.2, 0.4, 3.9), ['#3a3a48', '#4a4058', '#38465a'][k + 1], [x, -0.22, 0]).mesh()],
      [mold().add(box(3.6, 0.04, 2.3), '#f4d9a0', [x, 0, 0.2]).add(box(3.6, 0.05, 0.4), ['#e0705a', '#5b9a6a', '#4f7fd0'][k + 1], [x, 0.005, -0.8]).add(tube(0.5, 0.5, 0.07, 24), '#ffffff', [x - 0.9, 0, 0.35]).add(tube(0.5, 0.5, 0.07, 24), '#ffffff', [x + 0.9, 0, 0.35]).add(tube(0.25, 0.25, 0.09, 6), '#3a3a48', [x - 0.9, 0, 0.35]).add(tube(0.25, 0.25, 0.09, 6), '#3a3a48', [x + 0.9, 0, 0.35]).mesh()]];
  }), 0);
  builds.jembatan.parts.forEach((p, i) => p.from.set(-8 + (i % 2) * 0.3, 0.5 + Math.floor(i / 2) * 0.5, -2.2));
  const slope = Math.atan2(3.5, 6.4);
  const rungs = Array.from({ length: 5 }, (_, i) => [mold().add(box(2.3, 0.16, 1.45), i % 2 ? '#f2cf72' : '#ffe08a', [0, 3.35 - (i + 0.5) * 0.7, -3.2 + (i + 0.5) * 1.28]).add(box(0.1, 0.18, 1.45), '#7a4a34', [-0.9, 3.36 - (i + 0.5) * 0.7, -3.2 + (i + 0.5) * 1.28]).mesh(), [slope, 0, 0]]);
  kit('tangga', [43, 0, -6.8], rungs, 2.6);
  const silver = '#d5dbe6';
  kit('ketapel', [-5.5, 0, -5.6], [
    [mold().add(box(3.1, 0.22, 0.9), '#f2cf72', [0, 0.3, 0]).mesh()], [mold().add(tube(0.6, 0.6, 0.2, 26), wood, [-1.1, 0.6, 0.65], [1, 1, 1], [Q, 0, 0]).add(tube(0.6, 0.6, 0.2, 26), wood, [1.1, 0.6, 0.65], [1, 1, 1], [Q, 0, 0]).mesh()],
    [mold().add(tube(0.6, 0.6, 0.2, 26), wood, [-1.1, 0.6, -0.65], [1, 1, 1], [Q, 0, 0]).add(tube(0.6, 0.6, 0.2, 26), wood, [1.1, 0.6, -0.65], [1, 1, 1], [Q, 0, 0]).mesh()], [mold().add(tube(0.32, 0.32, 1.3, 20), '#d8584a', [-0.9, 0.85, 0], [1, 1, 1], [Q, 0, 0]).mesh()],
    [mold().add(pill(0.11, 2.4), silver, [0.3, 1.25, 0], [1, 1, 1], [0, 0, -Q + 0.3]).add(ball, silver, [1.9, 1.78, 0], [0.75, 0.16, 0.52], [0, 0, 0.3]).mesh(SHINY)]], 2);

  // Gerbang laci, coretan, penggaris laci (jembatan miring)
  const gate = mold().add(box(0.5, 3.6, 3.3), '#b08a4a', [-4.2, 1.8, 24.35]).add(box(0.3, 0.9, 0.9), GOLD, [-4.6, 1.5, 24.35]).add(ring(0.33, 0.09, Math.PI), '#c8d0de', [-4.6, 1.95, 24.35], [1, 1, 1], [0, Q, 0]).add(ball, INK, [-4.77, 1.5, 24.35], [0.05, 0.14, 0.11]).mesh();
  const slab = new T.Mesh(box(6.6, 0.16, 2.1), new T.MeshStandardMaterial({ color: '#ffe08a', roughness: 0.6 }));
  const ruler = new T.Group();
  ruler.position.set(8, 3.6, 26);
  slab.position.set(0, -0.08, -3.3);
  slab.rotation.y = Q;
  slab.castShadow = slab.receiveShadow = true;
  ruler.add(slab);
  const wallMat = new T.MeshBasicMaterial({ map: scribble(), transparent: true, side: T.DoubleSide });
  const mural = new T.Mesh(new T.PlaneGeometry(8, 5.8), wallMat);
  mural.position.set(37.5, 2.95, 0);
  mural.rotation.y = -Q;
  scene.add(gate, ruler, mural);

  // Lampu laci
  const lamps = [THING.lampu0, THING.lampu1, THING.lampu2].map((t) => {
    const g = new T.Group();
    g.position.set(t.x, t.y, t.z);
    g.add(mold().add(tube(0.28, 0.36, 0.3, 20), '#5a4a5a', [0, 0.15, 0]).add(tube(0.06, 0.06, 1.1, 10), '#5a4a5a', [0, 0.8, 0]).mesh());
    const bulb = new T.Mesh(ball, new T.MeshStandardMaterial({ color: '#8a8494', emissive: '#ffcf6a', emissiveIntensity: 0 }));
    bulb.scale.setScalar(0.36);
    bulb.position.y = 1.6;
    const light = new T.PointLight('#ffcf7a', 0, 12);
    light.position.y = 2;
    g.add(bulb, light);
    scene.add(g);
    return { id: t.id, bulb, light };
  });

  // Pengait untuk Kaus
  for (const t of [THING.kaitRak, THING.kaitMenara]) {
    const h = mold().add(ring(0.42, 0.1), '#ffcf4a', [0, 0, 0]).add(tube(0.04, 0.04, 6, 8), '#e9c890', [0, 3.4, 0]).mesh(SHINY);
    h.position.set((t.x + t.to[0]) / 2, t.to[1] + 2.2, (t.z + t.to[2]) / 2);
    scene.add(h);
  }

  // Benda yang bisa diambil
  const takes = THINGS.filter((t) => t.act === 'take').map((t) => {
    const m = mold();
    let mat = MATTE;
    if (t.id.startsWith('kaset')) m.add(box(1, 0.65, 0.16), '#4a4058').add(box(0.8, 0.28, 0.18), '#f4d9a0', [0, 0.05, 0]).add(tube(0.1, 0.1, 0.2, 12), '#fff', [-0.2, 0.05, 0], [1, 1, 1], [Q, 0, 0]).add(tube(0.1, 0.1, 0.2, 12), '#fff', [0.2, 0.05, 0], [1, 1, 1], [Q, 0, 0]);
    else if (t.id === 'tutup') { mat = SHINY; m.add(ball, '#3f7f7a', [0, 0, 0], [0.8, 0.35, 0.8]).add(ball, GOLD, [0, 0.42, 0], [0.18, 0.18, 0.18]); } else if (t.id === 'benang') m.add(tube(0.4, 0.4, 0.12, 20), wood, [0, 0.38, 0]).add(tube(0.3, 0.3, 0.65, 20), '#e0403a').add(tube(0.4, 0.4, 0.12, 20), wood, [0, -0.38, 0]);
    else if (t.id === 'antena') { mat = SHINY; m.add(tube(0.04, 0.07, 1.6, 10), '#c8d0de', [0, 0.2, 0]).add(ball, '#e8604e', [0, 1.05, 0], [0.13, 0.13, 0.13]); } else m.add(box(0.72, 0.86, 0.05), '#fff6e4').add(box(0.58, 0.56, 0.07), '#8a6a4a', [0, 0.08, 0]).add(ball, '#e9c8a0', [0, 0.12, 0.03], [0.14, 0.16, 0.03]).add(ball, '#e9c8a0', [0, 0.12, -0.03], [0.14, 0.16, 0.03]);
    const mesh = m.mesh(mat);
    const halo = new T.Mesh(new T.RingGeometry(0.55, 0.7, 28), new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.8, depthWrite: false }));
    halo.rotation.x = -Q;
    halo.position.set(t.x, t.y + 0.07, t.z);
    scene.add(mesh, halo);
    return { t, mesh, halo };
  });

  // Kardus, kaleng, stoples
  const CRATE = [
    mold().add(box(1.15, 1.15, 1.15), '#c9a06a', [0, 0.58, 0]).add(box(1.17, 0.1, 0.3), '#e9d2a0', [0, 1.12, 0]).add(box(0.3, 0.5, 1.18), '#e9d2a0', [0, 0.92, 0]).mesh(),
    mold().add(tube(0.55, 0.55, 1.2, 22), '#b9c2d0', [0, 0.6, 0]).add(tube(0.56, 0.56, 0.7, 22), '#e0705a', [0, 0.6, 0]).add(tube(0.57, 0.57, 0.16, 22), '#fff0d8', [0, 0.6, 0]).mesh(SHINY),
    mold().add(tube(0.5, 0.54, 0.95, 22), '#9ad0c8', [0, 0.48, 0]).add(tube(0.44, 0.44, 0.24, 22), '#e0a84a', [0, 1.08, 0]).add(ball, GOLD, [0.2, 0.4, 0.42], [0.15, 0.15, 0.1]).add(ball, '#e8604e', [-0.18, 0.6, 0.42], [0.14, 0.14, 0.1]).mesh(SHINY),
  ].map((m, k) => {
    const list = CRATES.filter((c) => c.k === k);
    const inst = new T.InstancedMesh(m.geometry, m.material, list.length);
    inst.castShadow = inst.receiveShadow = true;
    inst.frustumCulled = false;
    scene.add(inst);
    return { inst, list };
  });
  const M4 = new T.Matrix4();
  const spin = new T.Quaternion();
  let crateKey = null;
  function crates(broken) {
    const key = broken.join();
    if (key === crateKey) return;
    crateKey = key;
    for (const { inst, list } of CRATE) {
      list.forEach((c, i) => inst.setMatrixAt(i, M4.compose(V(c.x, 0, c.z), spin.setFromAxisAngle(V(0, 1, 0), c.id * 1.7), V(1, 1, 1).multiplyScalar(broken.includes(c.id) ? 0.0001 : 1))));
      inst.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---- Hiasan dari Toko Kancing ---- */
  const decorAdd = (g, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  const DECORS = {
    lampion(g) {
      const m = mold();
      const line = mold();
      for (const s of [-1, 1]) for (let i = 0; i <= 10; i++) { const k = i / 10; m.add(ball, ['#ffcf6a', '#ff9a7a', '#9ad8ff', '#b8e88a'][i % 4], [s * (4 + k * 9), 6.4 - Math.sin(k * Math.PI) * 1.4, -9 + k * 13], [0.2, 0.25, 0.2]); }
      for (const s of [-1, 1]) line.add(tube(0.1, 0.14, 6.6, 10), '#7a4a34', [s * 13, 3.3, 4]);
      g.add(m.mesh(GLOWY), line.mesh());
    },
    bendera(g) {
      const m = mold();
      const tri = new T.ConeGeometry(0.4, 0.8, 3);
      for (const s of [-1, 1]) for (let i = 0; i <= 9; i++) { const k = i / 9; m.add(tri, ['#e8604e', '#f0b93c', '#4f9ad0', '#6fb56a'][i % 4], [s * (11.5 - k * 2), 5.2 - Math.sin(k * Math.PI), -10 + k * 18], [1, 1, 0.12], [Math.PI, Q, 0]); }
      for (const s of [-1, 1]) m.add(tube(0.09, 0.12, 5.4, 10), '#fff0d8', [s * 9.5, 2.7, 8]);
      g.add(m.mesh());
    },
    bunga(g) {
      const m = mold();
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28; if (Math.sin(a) < -0.55) continue; const x = Math.cos(a) * 7.4; const z = 0.5 + Math.sin(a) * 7.4; const c = ['#f29db0', '#ffcf4a', '#9ad8ff', '#e8604e'][i % 4]; m.add(tube(0.04, 0.04, 0.6, 6), '#5f9a5a', [x, 0.3, z]); for (let p = 0; p < 5; p++) m.add(ball, c, [x + Math.cos(p * 1.257) * 0.17, 0.64, z + Math.sin(p * 1.257) * 0.17], [0.13, 0.06, 0.13]); m.add(ball, '#fff3c0', [x, 0.67, z], [0.09, 0.08, 0.09]); }
      g.add(m.mesh());
    },
    pancuran(g) {
      decorAdd(g, mold().add(tube(1.5, 1.1, 0.7, 32), '#e8dcc8', [0, 0.35, 0]).add(tube(1.35, 1.35, 0.05, 32), '#7fc4e8', [0, 0.66, 0]).add(tube(0.2, 0.3, 1.3, 16), '#e8dcc8', [0, 1.1, 0]).add(tube(0.75, 0.4, 0.35, 24), '#4f7fb0', [0, 1.75, 0]).add(tube(0.65, 0.65, 0.04, 24), '#9fdcf5', [0, 1.92, 0]).mesh(SHINY), 0, 0.05, 0.5);
      const drops = new T.InstancedMesh(ball, new T.MeshBasicMaterial({ color: '#bfeaff' }), 22);
      drops.frustumCulled = false;
      g.add(drops);
      return (t) => { for (let i = 0; i < 22; i++) { const k = (t * 0.8 + i / 22) % 1; const a = i * 2.4; drops.setMatrixAt(i, M4.compose(V(Math.cos(a) * k * 1.15, 2 + k * 1.6 - k * k * 2.9, 0.5 + Math.sin(a) * k * 1.15), spin.identity(), V(0.07, 0.09, 0.07))); } drops.instanceMatrix.needsUpdate = true; };
    },
    balon(g) {
      const m = mold();
      for (let i = 0; i < 8; i++) m.add(new T.SphereGeometry(1.7, 5, 14, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? '#fff0d8' : '#e8604e', [0, 0, 0], [1, 1.15, 1]);
      m.add(box(0.8, 0.6, 0.8), '#b5804a', [0, -2.9, 0]);
      for (const x of [-0.35, 0.35]) for (const z of [-0.35, 0.35]) m.add(tube(0.025, 0.025, 1.2, 5), '#7a4a34', [x, -2.1, z]);
      const b = decorAdd(g, m.mesh());
      return (t) => b.position.set(-9 + Math.sin(t * 0.12) * 5, 9 + Math.sin(t * 0.7) * 0.4, -5 + Math.cos(t * 0.12) * 3);
    },
    patung(g) {
      decorAdd(g, mold().add(tube(1.5, 1.7, 0.7, 30), '#8a7a8a', [0, 0.35, 0]).add(tube(1.2, 1.4, 0.3, 30), '#a89aa8', [0, 0.85, 0]).mesh(), 0, 0, 9.3);
      ['kaus', 'kunci', 'senter', 'apus'].forEach((k, i) => { const a = buildChar(k); poseChar(a, { x: -0.9 + i * 0.6, y: 1, z: 9.2 + (i % 2) * 0.5, dir: 0, speed: 0, glide: false }, 0.01); a.root.scale.setScalar(0.62); g.add(a.root); });
    },
  };
  const decor = new Map();

  /* ---- Tokoh, musuh, efek ---- */
  const people = new Map();
  const foes = new Map();
  let queen = null;
  const drop = (o) => { o.removeFromParent(); };
  const spot = new T.Mesh(new T.RingGeometry(0.42, 0.56, 28), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, depthWrite: false }));
  spot.rotation.x = -Q;
  const danger = new T.Mesh(new T.CircleGeometry(2.4, 40), new T.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.35, depthWrite: false }));
  danger.rotation.x = -Q;
  danger.visible = false;
  scene.add(spot, danger);

  const BITS = 140; // debu, serpihan, dan kancing yang beterbangan
  const bits = new T.InstancedMesh(ball, new T.MeshStandardMaterial({ roughness: 0.6 }), BITS);
  bits.frustumCulled = false;
  bits.instanceColor = new T.InstancedBufferAttribute(new Float32Array(BITS * 3), 3);
  scene.add(bits);
  const list = Array.from({ length: BITS }, () => ({ life: 0 }));
  let next = 0;
  const TONE = new T.Color();
  function burst(x, y, z, n, colors, power = 4, flat = false) {
    for (let i = 0; i < n; i++) {
      const id = next++ % BITS;
      const a = Math.random() * 6.28;
      Object.assign(list[id], { life: 1, flat, x, y, z, vx: Math.cos(a) * power * (0.3 + Math.random() * 0.7), vy: power * (0.6 + Math.random()), vz: Math.sin(a) * power * (0.3 + Math.random() * 0.7), r: 0.08 + Math.random() * 0.13 });
      bits.setColorAt(id, TONE.set(colors[i % colors.length]));
    }
    bits.instanceColor.needsUpdate = true;
  }

  const size = { w: 0, h: 0 };
  let ratio = Math.min(touch ? 1.5 : 2, window.devicePixelRatio || 1);
  let shake = 0;
  let slow = 0;
  let frames = 0;
  let clock = 0;
  const eye = V(0, 9, 17);
  const aim = V(0, 1, 4);
  let first = true;
  let gloom = 0;

  return {
    burst, shake: (v) => { shake = Math.max(shake, v); }, ring: () => { chime = 3; },
    project(x, y, z) {
      const v = V(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * size.w, y: ((1 - v.y) / 2) * size.h, off: v.z > 1 };
    },
    resize(w, h) {
      if (w === size.w && h === size.h) return;
      Object.assign(size, { w, h });
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 54 : 42;
      camera.updateProjectionMatrix();
    },
    /** w: { f, me, people, foes, boss, work, broken, decor, near } */
    draw(w, dt) {
      clock += dt;
      const { f } = w;
      const me = w.people.find((p) => p.id === w.me) ?? w.people[0];
      // HP yang kewalahan: turunkan ketajaman pelan-pelan
      if (++frames > 30) {
        slow += dt > 0.034 ? 1 : -0.5;
        if (slow < 0) slow = 0;
        if (slow > 45 && ratio > 0.75) { ratio = Math.max(0.75, ratio - 0.25); slow = 0; size.w += 0.001; this.resize(Math.round(size.w), size.h); }
      }
      for (const [id, z] of Object.entries(zones)) {
        const goal = f.ratu ? 0 : f[ZONES[id].done] ? 0 : id === 'pusat' ? 0.42 : 0.72;
        z.fade = first ? goal : z.fade + Math.sign(goal - z.fade) * Math.min(Math.abs(goal - z.fade), dt * 0.35);
        for (const m of z.mats) m.userData.fade.value = z.fade;
      }
      crates(w.broken);

      // Rakitan
      for (const [id, k] of Object.entries(builds)) {
        const t = THING[id];
        k.g.visible = Boolean(f[id]) || ready(t, f);
        const goal = f[id] ? 1 : w.work[id] ?? 0;
        k.at = first ? goal : k.at + (goal - k.at) * ease(8, dt);
        const n = k.parts.length;
        k.parts.forEach((p, i) => {
          const s = Math.max(0, Math.min(1, k.at * (n + 0.4) - i));
          const e = s * s * (3 - 2 * s);
          p.m.position.lerpVectors(p.from, p.to, e);
          p.m.position.y += Math.sin(e * Math.PI) * 1.4;
          p.m.rotation.set(p.tilt.x * (1 - e) + p.r[0] * e, p.tilt.y * (1 - e), p.tilt.z * (1 - e));
        });
      }
      if (f.kipas) builds.kipas.parts.slice(2).forEach((p, i) => { const a = clock * 9 + i * 2.09; p.m.position.set(Math.cos(a) * 0.75, 0.5, Math.sin(a) * 0.75); p.m.rotation.y = -a - i * -2.09; });
      if (f.kipas && !f.ratu && Math.random() < dt * 14) burst(FAN.x + Math.random() * 2 - 1, 0.6, FAN.z + Math.random() * 2 - 1, 1, ['#cfeaff'], 4.5, true);

      gate.visible = !f.gerbang;
      ruler.rotation.x += ((f.saklar ? -Math.atan2(3.6, 5.6) : 1.45) - ruler.rotation.x) * (first ? 1 : ease(4, dt));
      mural.visible = !f.coretan;
      wallMat.opacity = 1 - (w.work.coretan ?? 0);
      let lit = 0;
      for (const l of lamps) {
        const on = f[l.id] ? 1 : 0;
        lit += on;
        l.bulb.material.emissiveIntensity += (on * 2.2 - l.bulb.material.emissiveIntensity) * ease(5, dt);
        l.light.intensity = l.bulb.material.emissiveIntensity * 16;
      }
      for (const { t, mesh, halo } of takes) {
        const show = ready(t, f);
        mesh.visible = halo.visible = show;
        if (!show) continue;
        mesh.position.set(t.x, t.y + 0.95 + Math.sin(clock * 2.4 + t.x) * 0.13, t.z);
        mesh.rotation.y = clock * 1.3 + t.z;
      }
      for (const id of w.decor) if (!decor.has(id) && DECORS[id]) { const g = new T.Group(); decor.set(id, { g, step: DECORS[id](g) }); scene.add(g); }
      for (const d of decor.values()) d.step?.(clock);

      // Jarum jam: kosong sampai dipasang, berdetak sesudahnya
      chime = Math.max(0, chime - dt);
      hands.forEach((h) => { h.visible = Boolean(f.pasang); });
      hands[2].rotation.z = -Math.floor(clock) * 0.105;
      hands[1].rotation.z = f.ratu ? -clock * 0.02 - 0.9 : -0.9;
      hands[0].rotation.z = 0.7;
      weker.rotation.z = chime > 0 ? Math.sin(clock * 45) * 0.03 : Math.sin(clock * 1.5) * 0.006;

      // Tokoh
      const seen = new Set();
      for (const p of w.people) {
        seen.add(p.id);
        let a = people.get(p.id);
        if (a?.kind !== p.char) {
          if (a) drop(a.root);
          a = buildChar(p.char);
          people.set(p.id, a);
          scene.add(a.root);
        }
        poseChar(a, p, dt);
        a.root.visible = !(p.blink && Math.floor(clock * 14) % 2);
      }
      for (const [id, a] of people) if (!seen.has(id)) { drop(a.root); people.delete(id); }
      // Musuh
      const alive = new Set();
      for (const e of w.foes) {
        alive.add(e.id);
        let a = foes.get(e.id);
        if (!a || a.kind !== e.k) { if (a) drop(a.root); a = buildFoe(e.k); foes.set(e.id, a); scene.add(a.root); }
        a.root.position.set(e.x, e.y, e.z);
        a.root.rotation.y = e.dir;
        const shiver = e.s === 2 ? Math.sin(clock * 60) * 0.07 : 0;
        a.in1.position.set(shiver, e.k === 'debu' ? Math.abs(Math.sin(clock * 6 + e.id)) * 0.18 : 0, 0);
        a.in1.rotation.z = e.s === 1 ? Math.sin(clock * 16) * 0.3 : 0;
        a.wings.forEach((v, i) => { v.rotation.z = (i ? 1 : -1) * (Math.sin(clock * (e.s === 1 ? 4 : 17) + e.id) * 0.65 + 0.25); });
      }
      for (const [id, a] of foes) if (!alive.has(id)) { drop(a.root); foes.delete(id); }
      // Ratu Ngengat
      if (w.boss && !queen) { queen = mothParts(3.3, true); scene.add(queen.root); }
      if (!w.boss && queen) { drop(queen.root); queen = null; }
      danger.visible = Boolean(w.boss?.dive);
      if (queen && w.boss) {
        const b = w.boss;
        queen.root.position.set(b.x, b.y + (b.fall ? 0.5 : 0), b.z);
        queen.root.rotation.y = b.dir;
        queen.in1.rotation.z = b.fall ? Math.sin(clock * 9) * 0.12 : 0;
        queen.wings.forEach((v, i) => { v.rotation.z = (i ? 1 : -1) * (b.fall ? -0.35 + Math.sin(clock * 20) * 0.06 : Math.sin(clock * (8 + b.phase * 2)) * 0.6 + 0.25); });
        if (b.dive) { danger.position.set(b.dive[0], 0.13, b.dive[1]); danger.material.opacity = 0.25 + Math.abs(Math.sin(clock * 12)) * 0.3; }
      }

      // Serbuk kelabu mengikuti pemain
      const grey = me ? zones[w.zone]?.fade ?? 0 : 0;
      ash.visible = grey > 0.05;
      if (ash.visible) {
        for (let i = 0; i < ASH; i++) {
          const k = (i * 0.618) % 1;
          const x = me.x + ((i * 7.3 - me.x + 1000 * 26) % 26) - 13;
          const z = me.z + ((i * 4.1 - me.z + 1000 * 24) % 24) - 15;
          ash.setMatrixAt(i, M4.compose(V(x, ((clock * (0.25 + k * 0.4) + k * 9) % 8) + 0.3, z), spin.setFromEuler(new T.Euler(clock * k, clock * 0.5 + i, 0)), V(1, 1, 1).multiplyScalar((0.4 + k) * Math.min(1, grey * 1.6))));
        }
        ash.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < BITS; i++) {
        const b = list[i];
        if (b.life > 0) {
          b.life -= dt * (b.flat ? 0.9 : 1.2);
          if (!b.flat) b.vy -= 15 * dt;
          b.x += b.vx * dt * (b.flat ? 0.1 : 1); b.y += b.vy * dt; b.z += b.vz * dt * (b.flat ? 0.1 : 1);
          if (b.y < 0.1 && b.y > -0.5 && b.vy < 0) { b.y = 0.1; b.vy *= -0.4; }
        }
        bits.setMatrixAt(i, M4.compose(V(b.x ?? 0, b.y ?? -50, b.z ?? 0), spin.identity(), V(1, b.flat ? 1 : 0.7, 1).multiplyScalar(Math.max(0.0001, (b.r ?? 0) * Math.min(1, b.life * 2.5)))));
      }
      bits.instanceMatrix.needsUpdate = true;

      if (me) {
        const floor = floorAt(f, me.x, me.z, me.y);
        spot.visible = floor > -5;
        spot.position.set(me.x, floor + 0.08, me.z);
        // Laci Gelap: remang sampai lampunya menyala
        const dark = me.x > -4 && me.x < 12 && me.z > 18 ? 1 - lit / 3 : 0;
        gloom += (dark - gloom) * (first ? 1 : ease(3, dt));
        sky.intensity = (1.35 + (f.ratu ? 0.35 : 0)) * (1 - gloom * 0.78);
        sun.intensity = (2.5 + (f.ratu ? 0.5 : 0)) * (1 - gloom * 0.93);
        rim.intensity = 1.1 * (1 - gloom * 0.8);
        const beam = w.people.find((p) => p.beam);
        torch.intensity += ((beam ? 42 : me.char === 'senter' ? 14 : 5 * gloom) - torch.intensity) * ease(9, dt);
        const from = beam ?? me;
        torch.position.set(from.x + Math.sin(from.dir) * (beam ? 3 : 1), from.y + 1.9, from.z + Math.cos(from.dir) * (beam ? 3 : 1));
        const [lx, ly, lz] = { pusat: [-5.5, 3, -8.5], barat: [-21, 2.5, -4], selatan: [-14, 3, 20], timur: [32, 2.6, -5.5] }[w.zone];
        warm.position.set(lx, ly, lz);
        warm.intensity = 45;

        const clockward = !w.boss && me.y < 3 && Math.abs(me.x) < 7 && me.z < -3 ? Math.min(1, (-3 - me.z) / 3) : 0; // dekat Bu Weker: perlihatkan mukanya
        const big = w.boss && Math.hypot(me.x, me.z) < 17;
        const back = (size.w < size.h ? 1.16 : 1) * (big ? 1.3 : 1 + clockward * 0.12);
        const k = first ? 1 : ease(5, dt);
        aim.lerp(V(big ? me.x * 0.7 : me.x, me.y * 0.9 + 1.3 + clockward * 2.1, big ? me.z * 0.75 - 0.8 : me.z - 0.6), k);
        eye.lerp(V(big ? me.x * 0.7 : me.x, me.y * 0.9 + 9.4 * back, (big ? me.z * 0.75 : me.z) + 12.6 * back), k);
        shake = Math.max(0, shake - dt * 1.6);
        camera.position.copy(eye).add(V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
        camera.lookAt(aim);
        sun.target.position.set(Math.round(aim.x), 0, Math.round(aim.z) - 2);
        sun.position.copy(sun.target.position).add(V(-9, 19, 11));
      }
      first = false;
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); o.dispose?.(); });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** Foto kecil tiap tokoh: { kaus: dataURL, ... }. */
export function portraits() {
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(200, 200, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 50);
  const light = new T.DirectionalLight('#ffe9cc', 3);
  light.position.set(-3, 5, 6);
  scene.add(light, new T.HemisphereLight('#dcd8ff', '#6a4a4a', 1.7));
  const out = {};
  for (const kind of ['kaus', 'kunci', 'senter', 'apus']) {
    const a = buildChar(kind);
    const high = kind === 'apus';
    camera.position.set(0, high ? 1.7 : 1.3, high ? 6.2 : 4.5);
    camera.lookAt(0, high ? 1.45 : 1, 0);
    poseChar(a, { x: 0, y: 0, z: 0, dir: 0.35, speed: 0, glide: high }, 0.05);
    a.root.traverse((o) => { if (o.material === SHADE) o.visible = false; });
    scene.add(a.root);
    renderer.render(scene, camera);
    out[kind] = canvas.toDataURL();
    drop(a.root);
  }
  function drop(o) { o.removeFromParent(); o.traverse((m) => m.geometry?.dispose()); }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
