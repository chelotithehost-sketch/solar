import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  PLANETS, PLUTO, COMETS, DEG, J2000, AU_LIGHT_MIN, mod360, jdFromDate,
  planetKep, smallKep, xyz, sunLongitude, seasonJDs, type Kep,
} from '../shared/ephemeris';
import { SYSTEMS } from '../shared/stars';
import { initCosmos, sm } from './cosmos';

console.info('Solar System build: cosmos-1');
const fmtLy = (ly: number) => (ly >= 1e9 ? `${+(ly / 1e9).toFixed(1)} billion light-years` : ly >= 1e6 ? `${+(ly / 1e6).toFixed(2)} million light-years` : `${ly.toLocaleString()} light-years`);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 1, 0.05, 1e22);
const HOME = new THREE.Vector3(60, 175, 245);
camera.position.copy(HOME);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.minDistance = 1.5; controls.maxDistance = 1e21; controls.zoomSpeed = 1.8;
controls.autoRotate = true; controls.autoRotateSpeed = 0.3; // slow drift until the visitor touches it
let voyage = false; // X: slow automatic zoom-out through the scales
controls.addEventListener('start', () => { controls.autoRotate = false; voyage = false; });
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

// Distances are compressed (scene = 20 * sqrt(AU)) so Mercury and Neptune fit on one screen. Ecliptic (x,y,z) -> three (x,z,-y).
const K = 20;
function sc(v: number[], out: THREE.Vector3) {
  const r = Math.hypot(v[0], v[1], v[2]) || 1e-9, s = (K * Math.sqrt(r)) / r;
  return out.set(v[0] * s, v[2] * s, -v[1] * s);
}

// ---------- backdrop ----------
const starGeo = new THREE.BufferGeometry();
{
  const n = 3500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    p.set([s * Math.cos(t) * 3000, u * 3000, s * Math.sin(t) * 3000], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, depthWrite: false }));
scene.add(stars);
scene.add(new THREE.AmbientLight(0xffffff, 0.32));
const sunLight = new THREE.PointLight(0xfff2dd, 2.4, 0, 0), starLight = new THREE.PointLight(0xffffff, 0, 0, 0);
scene.add(sunLight, starLight);

const rgba = (hex: number) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},1)`;
function radial(color: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, color); gr.addColorStop(0.25, color.replace('1)', '.35)')); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function glow(color: string, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(color), blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
}

function tex(c1: string, c2: string, bands: boolean) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!; g.fillStyle = c1; g.fillRect(0, 0, 512, 256); g.fillStyle = c2;
  for (let i = 0; i < (bands ? 40 : 220); i++) {
    g.globalAlpha = 0.15 + Math.random() * 0.35;
    if (bands) g.fillRect(0, Math.random() * 256, 512, 2 + Math.random() * 14);
    else { g.beginPath(); g.arc(Math.random() * 512, Math.random() * 256, 3 + Math.random() * 22, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
const upgrade = (m: THREE.MeshStandardMaterial, file: string) =>
  loader.load('https://threejs.org/examples/textures/planets/' + file, (t) => { t.colorSpace = THREE.SRGBColorSpace; m.map = t; m.needsUpdate = true; });

// ---------- bodies, labels, picking ----------
interface Body { name: string; kind: string; obj: THREE.Object3D; r: number; note: string; moon?: boolean; au?: number; ly?: number; ref?: string; view?: number; hit?: THREE.Mesh; hr?: number }
const bodies: Body[] = [], picks: THREE.Object3D[] = [];
let solarActive = true;
const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
function mkBody(name: string, kind: string, obj: THREE.Object3D, r: number, note: string, moon = false): Body {
  const b: Body = { name, kind, obj, r, note, moon }; bodies.push(b); return b;
}
function addPick(parent: THREE.Object3D, b: Body, rad: number, live: () => boolean, min = 1.6) {
  const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(rad * 1.5, min), 8, 6), invisible);
  hit.userData = { body: b, live }; parent.add(hit); picks.push(hit);
  if (!b.hit) { b.hit = hit; b.hr = Math.max(rad * 1.5, min); }
}
function addBody(name: string, kind: string, obj: THREE.Object3D, r: number, note: string, moon = false): Body {
  const b = mkBody(name, kind, obj, r, note, moon); addPick(obj, b, r, () => solarActive); return b;
}

const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
sun.add(glow('rgba(255,200,110,1)', 30)); scene.add(sun);
const sunBody = addBody('Sun', 'Star', sun, 6, 'Holds 99.86% of the system\'s mass. Light takes about 8 min 19 s to reach Earth.');

interface V { r: number; tilt: number; spin: number; c: [string, string]; bands?: boolean; rings?: boolean; note: string }
const VIS: Record<string, V> = {
  Mercury: { r: 0.8, tilt: 0.03, spin: 58.65, c: ['#9a9a9a', '#c4b8a8'], note: 'Year: 88 days. No moons.' },
  Venus: { r: 1.4, tilt: 177.4, spin: -243, c: ['#f0d9aa', '#d6b074'], note: 'Spins backwards, one turn per 243 days. No moons.' },
  Earth: { r: 1.6, tilt: 23.44, spin: 0, c: ['#2f7fd0', '#3f9b4a'], note: 'Axis tilted 23.44°, fixed in space. That tilt makes the seasons.' },
  Mars: { r: 1.1, tilt: 25.2, spin: 1.026, c: ['#c9623a', '#9a4426'], note: 'Two small moons, Phobos and Deimos.' },
  Jupiter: { r: 3.6, tilt: 3.1, spin: 0.4135, c: ['#e2c29a', '#b07a50'], bands: true, note: 'Shown with its four Galilean moons.' },
  Saturn: { r: 3.2, tilt: 26.7, spin: 0.444, c: ['#ecd9a8', '#c4a86e'], bands: true, rings: true, note: 'Rings are made of ice and rock.' },
  Uranus: { r: 2.2, tilt: 97.8, spin: -0.718, c: ['#a9ecef', '#86d6dc'], note: 'Tipped on its side.' },
  Neptune: { r: 2.2, tilt: 28.3, spin: 0.671, c: ['#5b86ff', '#3f64d0'], note: 'Triton orbits backwards.' },
  Pluto: { r: 0.7, tilt: 122.5, spin: -6.39, c: ['#c9b8a5', '#8a7766'], note: 'Dwarf planet, paired with Charon.' },
};

interface Pl { name: string; kep: (jd: number) => Kep; vis: V; group: THREE.Group; eq: THREE.Group; mesh: THREE.Mesh; body: Body; period: number; tr: Trail; halo: THREE.Sprite }
const orbitsGroup = new THREE.Group(); scene.add(orbitsGroup);
type Trail = ReturnType<typeof trail>;
// A soft ribbon of light along an orbit: faint all round, brightest just behind the body and fading with distance travelled.
function trail(pts: THREE.Vector3[], color: THREE.ColorRepresentation, w: number) {
  const n = pts.length, pos = new Float32Array(n * 9), col = new Float32Array(n * 12), idx: number[] = [];
  pts.forEach((p, j) => [1 - w, 1, 1 + w].forEach((f, k) => pos.set([p.x * f, p.y * f, p.z * f], (j * 3 + k) * 3)));
  for (let j = 0; j < n - 1; j++) for (let k = 0; k < 2; k++) { const a = j * 3 + k, c = a + 3; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(), attr = new THREE.BufferAttribute(col, 4), c = new THREE.Color(color);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', attr); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return {
    mesh,
    update(phase: number) { // phase: 0..1 position of the body along its orbit (mean anomaly / 360)
      for (let j = 0; j < n; j++) {
        const d = (((phase - j / (n - 1)) % 1) + 1) % 1, a = 0.04 + 0.5 * Math.exp(-d * 8);
        for (let k = 0; k < 3; k++) { const f = k === 1 ? a : 0, o = (j * 3 + k) * 4; col[o] = c.r * f; col[o + 1] = c.g * f; col[o + 2] = c.b * f; col[o + 3] = f; }
      }
      attr.needsUpdate = true;
    },
  };
}
const _t = [0, 0, 0];
const ring = (k: Kep, n: number, map: (v: number[], o: THREE.Vector3) => THREE.Vector3) =>
  Array.from({ length: n + 1 }, (_, j) => map(xyz({ ...k, M: (j / n) * 360 }, _t), new THREE.Vector3()));

const jd0 = jdFromDate(new Date());
const defs = [
  ...PLANETS.map((p) => ({ name: p.name, kind: 'Planet', kep: (jd: number) => planetKep(p, jd), a: p.el[0] })),
  { name: PLUTO.name, kind: 'Dwarf planet', kep: (jd: number) => smallKep(PLUTO, jd), a: PLUTO.a },
];
const planets: Pl[] = defs.map((d) => {
  const vis = VIS[d.name], group = new THREE.Group(), eq = new THREE.Group();
  eq.rotation.x = -vis.tilt * DEG; // axis leans toward ecliptic +y, so the north pole faces the Sun at the June solstice
  const mat = new THREE.MeshStandardMaterial({ map: tex(vis.c[0], vis.c[1], !!vis.bands), roughness: 1 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(vis.r, 48, 32), mat);
  if (d.name === 'Earth') {
    upgrade(mat, 'earth_atmos_2048.jpg');
  }
  eq.add(mesh); group.add(eq);
  if (vis.rings) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(vis.r * 1.35, vis.r * 2.3, 96), new THREE.MeshStandardMaterial({ color: 0xcdb98a, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2; eq.add(ring);
  }
  scene.add(group);
  const halo = glow(rgba(new THREE.Color(vis.c[0]).offsetHSL(0, 0.05, 0.2).getHex()), 1); group.add(halo);
  const tr = trail(ring(d.kep(jd0), 360, sc), new THREE.Color(vis.c[0]).offsetHSL(0, 0.1, 0.25), 0.02); orbitsGroup.add(tr.mesh);
  const body = addBody(d.name, d.kind, group, vis.r, vis.note);
  return { name: d.name, kep: d.kep, vis, group, eq, mesh, body, period: Math.pow(d.a, 1.5), tr, halo };
});

// Moons: real orbital periods; display radius = planet radius * k. Earth's Moon uses its true mean longitude (phase is correct).
const moons = [
  { n: 'Moon', p: 'Earth', k: 2.6, T: 27.3217, s: 0.55, c: '#bbbbbb', L0: 218.316, inc: 5.14, ecl: true, img: 'moon_1024.jpg' },
  { n: 'Phobos', p: 'Mars', k: 2.0, T: 0.3189, s: 0.2, c: '#8a7a6a', L0: 0 }, { n: 'Deimos', p: 'Mars', k: 3.0, T: 1.263, s: 0.15, c: '#9a8a7a', L0: 90 },
  { n: 'Io', p: 'Jupiter', k: 1.9, T: 1.769, s: 0.5, c: '#e6d27a', L0: 0 }, { n: 'Europa', p: 'Jupiter', k: 2.4, T: 3.551, s: 0.45, c: '#d8cfc0', L0: 100 },
  { n: 'Ganymede', p: 'Jupiter', k: 3.0, T: 7.155, s: 0.75, c: '#a89c8c', L0: 200 }, { n: 'Callisto', p: 'Jupiter', k: 3.7, T: 16.689, s: 0.7, c: '#6e6458', L0: 300 },
  { n: 'Enceladus', p: 'Saturn', k: 2.7, T: 1.37, s: 0.3, c: '#f4f4f4', L0: 0 }, { n: 'Rhea', p: 'Saturn', k: 3.1, T: 4.518, s: 0.4, c: '#cfcfcf', L0: 120 },
  { n: 'Titan', p: 'Saturn', k: 3.8, T: 15.945, s: 0.8, c: '#d9a441', L0: 240 }, { n: 'Iapetus', p: 'Saturn', k: 4.6, T: 79.33, s: 0.35, c: '#8c8478', L0: 40 },
  { n: 'Miranda', p: 'Uranus', k: 2.0, T: 1.413, s: 0.25, c: '#b8b8b8', L0: 0 }, { n: 'Ariel', p: 'Uranus', k: 2.5, T: 2.52, s: 0.35, c: '#c4c4c4', L0: 90 },
  { n: 'Titania', p: 'Uranus', k: 3.1, T: 8.706, s: 0.4, c: '#aaa', L0: 180 }, { n: 'Oberon', p: 'Uranus', k: 3.7, T: 13.463, s: 0.4, c: '#999', L0: 270 },
  { n: 'Triton', p: 'Neptune', k: 2.8, T: -5.877, s: 0.5, c: '#d6c7c0', L0: 0 }, { n: 'Charon', p: 'Pluto', k: 2.6, T: 6.3872, s: 0.4, c: '#8f8680', L0: 0 },
].map((m) => {
  const P = planets.find((x) => x.name === m.p)!;
  const mat = new THREE.MeshStandardMaterial({ map: tex(m.c, '#555555', false), roughness: 1 });
  if (m.img) loader.load('https://threejs.org/examples/textures/planets/' + m.img, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(m.s, 24, 16), mat);
  (m.ecl ? P.group : P.eq).add(mesh);
  const body = addBody(m.n, 'Moon of ' + m.p, mesh, m.s, `Orbits ${m.p} every ${Math.abs(m.T).toFixed(2)} days${m.T < 0 ? ' (backwards)' : ''}.`, true);
  return { ...m, P, mesh, body, R: P.vis.r * m.k };
});

// ---------- comets ----------
const cometsGroup = new THREE.Group(); scene.add(cometsGroup);
const TN = 36, ax = new THREE.Vector3(), tgt = new THREE.Vector3(), dl = new THREE.Vector3();
const comets = COMETS.map((c) => {
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xeaf6ff }));
  head.add(glow('rgba(170,220,255,1)', 3));
  // The streak is a row of faint dots that fade out: no flat geometry, so nothing can twist into triangles.
  const col = new Float32Array(TN * 3), tg = new THREE.BufferGeometry();
  for (let i = 0; i < TN; i++) { const f = Math.pow(1 - i / (TN - 1), 2) * 0.8; col.set([0.55 * f, 0.8 * f, f], i * 3); }
  tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 3), 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tail = new THREE.Points(tg, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  tail.frustumCulled = false; cometsGroup.add(head, tail);
  return { c, head, tail, ready: false, body: addBody(c.name, 'Comet', head, 0.3, `Period ${Math.pow(c.a, 1.5).toFixed(1)} years. The tail always points away from the Sun.`) };
});

// ---------- asteroid belt and Kuiper belt ----------
function makeBelt(n: number, a0: number, a1: number, emax: number, imax: number, color: number, size: number, gaps: number[]) {
  const A = new Float32Array(n), E = new Float32Array(n), I = new Float32Array(n), O = new Float32Array(n), W = new Float32Array(n), M = new Float32Array(n), N = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = 0; do { a = a0 + Math.random() * (a1 - a0); } while (gaps.some((g) => Math.abs(a - g) < 0.015));
    A[i] = a; E[i] = Math.random() * emax; I[i] = (Math.random() + Math.random() - 1) * imax;
    O[i] = Math.random() * 360; W[i] = Math.random() * 360; M[i] = Math.random() * 360; N[i] = 0.9856076686 / Math.pow(a, 1.5);
  }
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  const k: Kep = { a: 0, e: 0, i: 0, O: 0, w: 0, M: 0 }, t = [0, 0, 0], v = new THREE.Vector3();
  return {
    pts,
    update(jd: number) {
      const d = jd - J2000;
      for (let i = 0; i < n; i++) {
        k.a = A[i]; k.e = E[i]; k.i = I[i]; k.O = O[i]; k.w = W[i]; k.M = mod360(M[i] + N[i] * d);
        xyz(k, t); sc(t, v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}
const belts = [makeBelt(5000, 2.1, 3.3, 0.15, 6, 0xd2bd9c, 1.5, [2.5, 2.82, 2.95, 3.27]), makeBelt(2500, 39, 48, 0.1, 8, 0x8fa6cc, 1.3, [])];

// ---------- the Milky Way and neighbouring star systems ----------
// Scale: 1 light-year = 500 scene units. Stars sit at their true RA/Dec/distance; the galaxy is built in galactic coordinates around the Sun.
const LY = 500, R0 = 26000, GR = 50000, EPS = 23.4393 * DEG;
function eq2scene(raDeg: number, decDeg: number, dist: number) {
  const a = raDeg * DEG, d = decDeg * DEG, x = Math.cos(d) * Math.cos(a), ye = Math.cos(d) * Math.sin(a), ze = Math.sin(d);
  return new THREE.Vector3(x, -ye * Math.sin(EPS) + ze * Math.cos(EPS), -(ye * Math.cos(EPS) + ze * Math.sin(EPS))).multiplyScalar(dist);
}
const gz = eq2scene(192.8595, 27.1283, 1), gy = new THREE.Vector3().crossVectors(gz, eq2scene(266.405, -28.9362, 1)).normalize(), gx = new THREE.Vector3().crossVectors(gy, gz).normalize();
const mwCentre = gx.clone().multiplyScalar(R0 * LY);
const galaxyObjs: THREE.Object3D[] = [];
{
  const N = 73000, P = new Float32Array(N * 3), C = new Float32Array(N * 3), col = new THREE.Color(), v = new THREE.Vector3();
  const warm = new THREE.Color(1, 0.84, 0.58), cool = new THREE.Color(0.62, 0.76, 1), pink = new THREE.Color(1, 0.55, 0.72), g = () => Math.random() + Math.random() + Math.random() - 1.5;
  for (let i = 0; i < N; i++) {
    let x: number, y: number, z: number;
    if (i < 14000) { x = g() * 3600; y = g() * 1500; z = g() * 1300; col.copy(warm); } // central bulge and bar
    else if (i >= 70000) { x = -R0 + g() * 400; y = (Math.random() * 2 - 1) * 4500 + g() * 500; z = g() * 150; col.set(0.75, 0.85, 1); } // the Orion Spur around the Sun
    else {
      const r = 2500 - 7500 * Math.log(1 - 0.995 * Math.random()), th = Math.floor(Math.random() * 4) * (Math.PI / 2) + 4.33 * Math.log(r / 2500) + g() * 0.5; // four log-spiral arms
      x = r * Math.cos(th); y = r * Math.sin(th); z = g() * 350 * (1 + r / 25000);
      col.copy(warm).lerp(cool, Math.min(1, r / 30000)); if (Math.random() < 0.06) col.copy(pink);
    }
    col.multiplyScalar(0.4 + 0.6 * Math.random());
    v.set(0, 0, 0).addScaledVector(gx, x + R0).addScaledVector(gy, y).addScaledVector(gz, z).multiplyScalar(LY);
    P.set([v.x, v.y, v.z], i * 3); C.set([col.r, col.g, col.b], i * 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  const centre = gx.clone().multiplyScalar(R0 * LY);
  const softPts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false })); // soft glow between the stars
  softPts.frustumCulled = false; scene.add(softPts);
  const core = glow('rgba(255,215,150,1)', 6e6); (core.material as THREE.SpriteMaterial).opacity = 0.5; core.position.copy(centre); scene.add(core); galaxyObjs.push(pts, softPts, core);
  const sgr = mkBody('Sagittarius A*', 'Supermassive black hole', core, 1, 'The black hole at the heart of the Milky Way, about 4 million times the mass of the Sun. The galaxy spans roughly 100,000 light-years.');
  sgr.ly = R0; sgr.view = 4.5e7; core.userData = { body: sgr, live: () => on.galaxy }; picks.push(core);
}

interface Sys { s: (typeof SYSTEMS)[number]; group: THREE.Group; marker: THREE.Sprite; active: boolean; pls: { k0: Kep; mesh: THREE.Mesh; tr: Trail; P: number; M0: number }[] }
const systems: Sys[] = SYSTEMS.map((s) => {
  const pos = eq2scene(s.ra, s.dec, s.ly * LY), group = new THREE.Group(), pls: Sys['pls'] = [];
  group.position.copy(pos); group.visible = false; scene.add(group);
  const sr = Math.min(24, 1.5 + 2.2 * Math.cbrt(s.rad));
  const star = new THREE.Mesh(new THREE.SphereGeometry(sr, 32, 24), new THREE.MeshBasicMaterial({ color: s.col }));
  star.add(glow(rgba(s.col), sr * 7)); group.add(star);
  const marker = glow(rgba(s.col), 1); marker.position.copy(pos); scene.add(marker);
  const np = s.planets.filter((q) => !q.star).length;
  const body = mkBody(s.name, 'Star · ' + s.type, group, sr, s.note + (np ? ` ${np} known planet${np > 1 ? 's' : ''}.` : ''));
  body.ly = s.ly;
  const sys: Sys = { s, group, marker, active: false, pls };
  marker.userData = { body, live: () => marker.visible }; picks.push(marker);
  addPick(star, body, sr, () => sys.active, 0.5);
  let ext = sr * 6;
  s.planets.forEach((q, i) => {
    const a = q.a ?? Math.cbrt(s.mass * Math.pow(q.P / 365.25, 2)), e = q.e ?? 0, ro = sr + 1.5 + 40 * Math.sqrt(a);
    const size = q.star ? 2 : 0.25 + 0.18 * Math.min(q.r, 14);
    const mat = q.star ? new THREE.MeshBasicMaterial({ color: q.star }) : new THREE.MeshStandardMaterial({ color: q.r < 1.6 ? 0xa58c78 : q.r < 4 ? 0x6fa3c7 : 0xd8a870, roughness: 1 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), mat);
    if (q.star) mesh.add(glow(rgba(q.star), size * 7));
    group.add(mesh);
    const k0: Kep = { a: ro, e, i: 0, O: 0, w: 0, M: 0 };
    const tr = trail(ring(k0, 240, (v, o) => o.set(v[0], v[2], -v[1])), q.star ?? 0x9ec8ff, 0.05); group.add(tr.mesh);
    const per = q.P < 1000 ? `${q.P.toFixed(2)} days` : `${(q.P / 365.25).toFixed(1)} years`;
    const pb = mkBody(q.n, q.star ? 'Companion star' : q.r < 1.6 ? 'Rocky planet' : q.r < 4 ? 'Super-Earth or mini-Neptune' : 'Giant planet', mesh, size,
      q.star ? `Orbits ${s.name} every ${per}.` : `Orbits ${s.name} every ${per}. Radius about ${q.r} × Earth's.`);
    pb.au = a; pb.ref = s.name; addPick(mesh, pb, size, () => sys.active, 0.5);
    pls.push({ k0, mesh, tr, P: q.P, M0: (i * 137.5) % 360 });
    ext = Math.max(ext, ro * (1 + e));
  });
  body.view = Math.max(ext * 1.7, 20);
  return sys;
});

const sunMarker = glow('rgba(255,214,140,1)', 1); sunMarker.visible = false; scene.add(sunMarker);
sunMarker.userData = { body: sunBody, live: () => sunMarker.visible }; picks.push(sunMarker);

const pinGeo = new THREE.BufferGeometry(); pinGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
const sunPin = new THREE.Points(pinGeo, new THREE.PointsMaterial({ color: 0xfff1cc, size: 5, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
sunPin.frustumCulled = false; scene.add(sunPin); // far out, the Sun becomes one pixel-sized star among the others
const cosmos = initCosmos({ scene, camera, picks, LY, mwCentre, mkBody, glow, eq2scene });

// Level of detail: only the layer around the camera is simulated, and only its star lights the scene.
function layers() {
  const len = camera.position.length();
  solarActive = len < 1500;
  sun.visible = solarActive; planets.forEach((p) => { p.group.visible = solarActive; });
  const sf = 1 - sm(3e5, 3e6, len), pf = sm(3e5, 3e6, len) * (1 - sm(1e8, 1e9, len));
  sunMarker.visible = on.galaxy && len > 600 && sf > 0.01; sunMarker.scale.setScalar(len * 0.03); (sunMarker.material as THREE.SpriteMaterial).opacity = sf;
  sunPin.visible = on.galaxy && pf > 0.01; (sunPin.material as THREE.PointsMaterial).opacity = pf;
  let act: Sys | null = null, best = 700;
  for (const S of systems) {
    const d = camera.position.distanceTo(S.group.position);
    S.active = d < 700; S.group.visible = S.active; const mf = 1 - sm(3e5, 3e6, d); S.marker.visible = on.galaxy && d > 40 && mf > 0.01; (S.marker.material as THREE.SpriteMaterial).opacity = mf; S.marker.scale.setScalar(d * 0.03);
    if (d < best) { best = d; act = S; }
  }
  sunLight.intensity = act ? 0 : 2.4; starLight.intensity = act ? 2.4 : 0;
  if (act) { starLight.position.copy(act.group.position); starLight.color.setHex(act.s.col); }
  const mwF = 1 - sm(2e8, 2e9, len), mwOp = [0.85, 0.06, 0.5]; // the Milky Way's stars give way to a single glow as you leave it
  galaxyObjs.forEach((o, i) => { ((o as THREE.Points).material as THREE.PointsMaterial).opacity = mwOp[i] * mwF; o.visible = on.galaxy && mwF > 0.01; });
  cosmos.update(len);
}
function updateSystems(d: number) {
  for (const S of systems) if (S.active) for (const p of S.pls) {
    p.k0.M = mod360(p.M0 + (360 * d) / p.P); xyz(p.k0, _t); p.mesh.position.set(_t[0], _t[2], -_t[1]); p.tr.update(p.k0.M / 360);
  }
}

// ---------- time (no on-screen text until an item is clicked) ----------
let simMs = Date.now(), speed = 21600, lastSpeed = 21600; // starts at the real current moment, flowing 6 hours per second
const POS = [1, 3600, 21600, 86400, 864000, 2592000, 31557600];
function fmtSpeed(s: number) {
  if (s === 0) return 'paused';
  const a = Math.abs(s);
  if (a === 1) return s < 0 ? 'real time, reversed' : 'real time';
  const u: [number, string] = a >= 31557600 ? [a / 31557600, 'year'] : a >= 2592000 ? [a / 2592000, 'month'] : a >= 86400 ? [a / 86400, 'day'] : [a / 3600, 'hour'];
  return `${s < 0 ? 'reverse ' : ''}${+u[0].toFixed(1)} ${u[1]}${u[0] > 1 ? 's' : ''} per second`;
}
function step(dir: number) {
  let i = POS.indexOf(Math.abs(speed) || lastSpeed); if (i < 0) i = 2;
  speed = (speed < 0 ? -1 : 1) * POS[Math.max(0, Math.min(POS.length - 1, i + dir))];
}
const earth = planets.find((p) => p.name === 'Earth')!;

// ---------- interaction ----------
let focus: Body | null = null, hovered: Body | null = null, zoomTo = 0;
const prev = new THREE.Vector3(), tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
const info = $('info'), nameEl = $('i-name'), kindEl = $('i-kind'), noteEl = $('i-note'), dynEl = $('i-dyn'), seasonRow = $('i-seasons');
function setFocus(b: Body | null, reset = false) {
  focus = b; controls.autoRotate = false;
  if (b) { b.obj.getWorldPosition(prev); zoomTo = b.view ?? Math.max(b.r * 6, 9); nameEl.textContent = b.name; kindEl.textContent = b.kind; noteEl.textContent = b.note; seasonRow.style.display = b === earth.body ? 'flex' : 'none'; info.style.display = 'block'; }
  else { zoomTo = 0; info.style.display = 'none'; if (reset) { controls.target.set(0, 0, 0); camera.position.copy(HOME); } }
}
function season(i: number) {
  const jd = seasonJDs(new Date(simMs).getUTCFullYear())[i];
  simMs = (jd - 2440587.5) * 86400000; speed = 3600; setFocus(earth.body); // 1 hour per second: the date holds near the solstice while Earth visibly turns
}
const ACT: Record<string, () => void> = {
  pause: () => { if (speed) { lastSpeed = Math.abs(speed); speed = 0; } else speed = lastSpeed; },
  slow: () => step(-1), fast: () => step(1), rev: () => { speed = -speed; },
  now: () => { simMs = Date.now(); speed = 1; },
  s0: () => season(0), s1: () => season(1), s2: () => season(2), s3: () => season(3), close: () => setFocus(null),
};
info.querySelectorAll('button').forEach((b) => { b.onclick = () => ACT[(b as HTMLButtonElement).dataset.a!]?.(); });
const on = { orbits: true, belts: true, comets: true, galaxy: true };
const KEYS: Record<string, () => void> = {
  ' ': ACT.pause, ArrowUp: ACT.fast, ArrowDown: ACT.slow, r: ACT.rev, n: ACT.now, Escape: ACT.close, h: () => setFocus(null, true),
  '1': ACT.s0, '2': ACT.s1, '3': ACT.s2, '4': ACT.s3,
  o: () => { on.orbits = !on.orbits; }, x: () => { voyage = !voyage; controls.autoRotate = false; }, g: () => { on.galaxy = !on.galaxy; }, b: () => { on.belts = !on.belts; }, c: () => { on.comets = !on.comets; },
};
addEventListener('keydown', (e) => { const f = KEYS[e.key]; if (f) { e.preventDefault(); f(); } });

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9);
let down = { x: 0, y: 0 };
canvas.addEventListener('pointermove', (e) => { mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // a drag, not a click
  pick(); if (hovered) setFocus(hovered); else setFocus(null);
});
canvas.addEventListener('dblclick', () => { pick(); if (!hovered) setFocus(null, true); }); // double-click empty space: back to overview
function pick() {
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(picks, false).find((x) => x.object.userData.live());
  hovered = hit ? (hit.object.userData.body as Body) : null;
  canvas.style.cursor = hovered ? 'pointer' : 'grab';
}

// ---------- loop ----------
const tmp = [0, 0, 0];
let last = performance.now(), dynCache = '';
function frame(t: number) {
  const dt = Math.min((t - last) / 1000, 0.1); last = t;
  simMs += dt * speed * 1000;
  const jd = simMs / 86400000 + 2440587.5, d = jd - J2000;
  layers(); updateSystems(d);

  if (solarActive) for (const P of planets) {
    const pk = P.kep(jd); P.tr.update(pk.M / 360); xyz(pk, tmp); sc(tmp, P.group.position); P.body.au = Math.hypot(tmp[0], tmp[1], tmp[2]);
    const cd = camera.position.distanceTo(P.group.position), pr = P.vis.r; // halo fades out as the camera closes in; click target grows with distance
    P.halo.scale.setScalar(Math.max(pr * 4, cd * 0.03)); (P.halo.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.max(0, (cd - pr * 10) / (pr * 25))) * 0.85;
    P.body.hit!.scale.setScalar(Math.max(1, (cd * 0.022) / P.body.hr!));
    P.mesh.rotation.y = P.name === 'Earth' ? mod360(280.46061837 + 360.98564736629 * d) * DEG : P.vis.spin ? (2 * Math.PI * d) / P.vis.spin : 0; // Earth: true sidereal angle
  }
  if (solarActive) for (const M of moons) {
    const a = (M.L0 + (360 * d) / M.T) * DEG;
    M.mesh.position.set(M.R * Math.cos(a), M.R * Math.sin((M.inc || 0) * DEG) * Math.sin(a), -M.R * Math.sin(a)); M.body.au = M.P.body.au;
  }
  if (solarActive) for (const C of comets) {
    xyz(smallKep(C.c, jd), tmp); const au = Math.hypot(tmp[0], tmp[1], tmp[2]); C.body.au = au;
    // Comets glide: the dot may not move faster than 60 units per second on screen, so a fast perihelion pass (or fast time) can never make it dart across the frame
    sc(tmp, tgt);
    if (!C.ready) { C.head.position.copy(tgt); C.ready = true; }
    else { dl.subVectors(tgt, C.head.position); const dist = dl.length(), step = 60 * dt; C.head.position.addScaledVector(dl, dist > step ? step / dist : 1); }
    ax.copy(C.head.position).normalize(); // streak runs away from the Sun, longer when closer to it
    const L = 5 + 13 * Math.min(1, Math.max(0, (6 - au) / 4.5)), pa = C.tail.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < TN; i++) { const f = (L * i) / (TN - 1); pa.setXYZ(i, C.head.position.x + ax.x * f, C.head.position.y + ax.y * f, C.head.position.z + ax.z * f); }
    pa.needsUpdate = true;
    const cd = camera.position.distanceTo(C.head.position), show = Math.abs(speed) > 864000 ? 0 : Math.min(1, Math.max(0, (220 - cd) / 120)); // streaks only appear when you are near a comet
    C.tail.visible = show > 0; (C.tail.material as THREE.PointsMaterial).opacity = show;
    C.body.hit!.scale.setScalar(Math.max(1, (cd * 0.022) / C.body.hr!));
  }
  belts.forEach((b) => { b.pts.visible = solarActive && on.belts; if (b.pts.visible) b.update(jd); });
  orbitsGroup.visible = solarActive && on.orbits; cometsGroup.visible = solarActive && on.comets;
  scene.updateMatrixWorld();

  if (focus) {
    focus.obj.getWorldPosition(tv); camera.position.add(tv2.subVectors(tv, prev)); controls.target.copy(tv); prev.copy(tv);
    if (zoomTo) {
      const off = camera.position.clone().sub(controls.target), L = off.length(), nl = L + (zoomTo - L) * Math.min(1, dt * 3);
      camera.position.copy(controls.target).add(off.setLength(nl)); if (Math.abs(nl - zoomTo) < 0.2) zoomTo = 0;
    }
  }
  controls.zoomSpeed = Math.min(9, Math.max(1.8, 0.9 * Math.log10(camera.position.distanceTo(controls.target) + 10))); // faster wheel zoom at larger scales
  if (voyage) { const off = camera.position.clone().sub(controls.target), L = off.length(); if (L < 1e20) camera.position.copy(controls.target).add(off.setLength(L * Math.pow(10, dt / 2.2))); }
  controls.update();
  stars.position.copy(camera.position); stars.rotation.y = mouse.x * 0.02; stars.rotation.x = -mouse.y * 0.02; // cursor parallax on the star field
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(picks, false).find((x) => x.object.userData.live()), h = hit ? (hit.object.userData.body as Body) : null;
  if (h !== hovered) { hovered = h; canvas.style.cursor = h ? 'pointer' : 'grab'; }

  if (focus) {
    const lon = sunLongitude(jd), yr = new Date(simMs).getUTCFullYear();
    let s = focus.ly != null ? `${fmtLy(focus.ly)} from the Sun\n` : '';
    if (focus.au != null) s += `${focus.au.toFixed(3)} AU from ${focus.ref || 'the Sun'} · ${(focus.au * AU_LIGHT_MIN).toFixed(1)} light-minutes\n`;
    s += new Date(simMs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC · ' + fmtSpeed(speed);
    if (focus === earth.body) s += `\nSun's ecliptic longitude ${lon.toFixed(1)}° · northern ${['spring', 'summer', 'autumn', 'winter'][Math.floor(lon / 90)]}`;
    if (yr < 1800 || yr > 2050) s += '\nOutside 1800–2050: lower accuracy';
    if (s !== dynCache) { dynEl.textContent = s; dynCache = s; }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
