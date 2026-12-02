// Everything beyond the Milky Way: satellites, the Local Group, galaxy clusters, the cosmic web, the cosmic microwave background,
// and (clearly marked as hypothesis) a foam of "pocket universes" from inflation theory. Scale: 1 light-year = LY scene units.
import * as THREE from 'three';
import { hms, dms } from '../shared/stars';

export const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const g = () => Math.random() + Math.random() + Math.random() - 1.5;
const warm = new THREE.Color(1, 0.84, 0.58), cool = new THREE.Color(0.62, 0.76, 1);
const MLY = 1e6;

type B = { ly?: number; view?: number };
export interface Ctx {
  scene: THREE.Scene; camera: THREE.Camera; picks: THREE.Object3D[]; LY: number; mwCentre: THREE.Vector3;
  mkBody: (name: string, kind: string, obj: THREE.Object3D, r: number, note: string) => B;
  glow: (color: string, size: number) => THREE.Sprite;
  eq2scene: (ra: number, dec: number, dist: number) => THREE.Vector3;
}

export function initCosmos(ctx: Ctx) {
  const { scene, camera, picks, LY } = ctx;
  const lay = [0, 0, 0, 0, 0, 0]; // fade of each layer: 0 local group, 1 clusters, 2 cosmic web, 3 microwave background, 4 foam, 5 Milky Way as a whole
  let D = 0;
  const v = new THREE.Vector3(), c = new THREE.Color();

  // ----- point clouds -----
  type Cloud = { p: number[]; c: number[] };
  const cloud = (): Cloud => ({ p: [], c: [] });
  const add = (k: Cloud, x: number, y: number, z: number, col: THREE.Color, b = 1) => { k.p.push(x, y, z); k.c.push(col.r * b, col.g * b, col.b * b); };
  const toPoints = (k: Cloud, size: number) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k.p), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k.c), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; pts.visible = false; scene.add(pts); return pts;
  };
  const fade = (pts: THREE.Points, base: number, f: number) => { (pts.material as THREE.PointsMaterial).opacity = base * f; pts.visible = f > 0.01; };

  // ----- clickable glows that keep a minimum on-screen size -----
  interface Beacon { s: THREE.Sprite; phys: number; layer: number; k: number }
  const beacons: Beacon[] = [];
  function beacon(name: string, kind: string, pos: THREE.Vector3, phys: number, color: string, note: string, ly: number, layer: number, k = 1) {
    const s = ctx.glow(color, 1); s.position.copy(pos); scene.add(s);
    const b = ctx.mkBody(name, kind, s, phys / 2, note); b.ly = ly; b.view = phys * 2.2;
    s.userData = { body: b, live: () => lay[layer] > 0.05 }; picks.push(s); beacons.push({ s, phys, layer, k });
  }

  // ----- Local Group (layer 0) -----
  const loc = cloud();
  const disc = (centre: THREE.Vector3, R: number, n: number, incl: number, pa: number) => { // spiral galaxy, R in light-years
    const u = centre.clone().normalize(), p0 = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(u, pa);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), u.clone().negate().applyAxisAngle(p0, incl));
    for (let i = 0; i < n; i++) {
      let x: number, y: number, z: number;
      if (i < n * 0.2) { x = g() * R * 0.14; y = g() * R * 0.14; z = g() * R * 0.1; c.copy(warm); }
      else { const r = Math.min(R, R * 0.05 - R * 0.16 * Math.log(1 - 0.995 * Math.random())), th = Math.floor(Math.random() * 2) * Math.PI + 3.5 * Math.log(r / (R * 0.05)) + g() * 0.5;
        x = r * Math.cos(th); y = r * Math.sin(th); z = g() * R * 0.02; c.copy(warm).lerp(cool, Math.min(1, r / (0.6 * R))); }
      c.multiplyScalar(0.4 + 0.6 * Math.random()); v.set(x, y, z).applyQuaternion(q).multiplyScalar(LY).add(centre); add(loc, v.x, v.y, v.z, c);
    }
  };
  const blob = (centre: THREE.Vector3, R: number, n: number) => { for (let i = 0; i < n; i++) { c.copy(warm).lerp(cool, Math.random() * 0.6).multiplyScalar(0.4 + 0.6 * Math.random()); v.set(g(), g(), g() * 0.6).multiplyScalar(R * LY).add(centre); add(loc, v.x, v.y, v.z, c); } };
  const eq = (ra: number, dec: number, dist: number) => ctx.eq2scene(ra, dec, dist);
  const m31 = eq(hms(0, 42, 44.3), dms(41, 16, 9), 2.537e6 * LY), m33 = eq(hms(1, 33, 50.9), dms(30, 39, 37), 2.73e6 * LY);
  const lmc = eq(hms(5, 23, 34.5), dms(-69, 45, 22), 163e3 * LY), smc = eq(hms(0, 52, 44.8), dms(-72, 49, 43), 200e3 * LY);
  disc(m31, 110000, 9000, 1.344, 0.66); disc(m33, 30000, 3500, 0.98, 0.4); blob(lmc, 7000, 1500); blob(smc, 9500, 1000);
  const mid = m31.clone().multiplyScalar(0.5);
  for (let i = 0; i < 45; i++) { c.copy(warm).multiplyScalar(0.5 + 0.5 * Math.random()); v.set(g(), g(), g()).multiplyScalar(1.6e6 * LY).add(mid); add(loc, v.x, v.y, v.z, c); } // dwarf galaxies of the Local Group
  const warmCss = 'rgba(255,230,190,1)';
  beacon('Andromeda Galaxy', 'Spiral galaxy (M31)', m31, 220e3 * LY, warmCss, 'The nearest large galaxy, with about a trillion stars. It and the Milky Way are falling toward each other and should merge in roughly 4.5 billion years.', 2.537e6, 0);
  beacon('Triangulum Galaxy', 'Spiral galaxy (M33)', m33, 60e3 * LY, warmCss, 'The third-largest galaxy of the Local Group, with tens of billions of stars.', 2.73e6, 0);
  beacon('Large Magellanic Cloud', 'Satellite galaxy', lmc, 14e3 * LY, warmCss, 'A small galaxy orbiting the Milky Way, home to the Tarantula Nebula.', 163e3, 0);
  beacon('Small Magellanic Cloud', 'Satellite galaxy', smc, 19e3 * LY, warmCss, 'Another satellite of the Milky Way, being stretched by its gravity.', 200e3, 0);
  beacon('Milky Way', 'Barred spiral galaxy', ctx.mwCentre, 1.2e5 * LY, warmCss, 'Our galaxy: a few hundred billion stars across about 100,000 light-years. The Sun sits in a minor spur between two spiral arms.', 26000, 5, 0.9);

  // ----- galaxy clusters and superclusters (layer 1) -----
  const clu = cloud();
  const cluster = (name: string, ra: number, dec: number, dMly: number, rMly: number, n: number, note: string) => {
    const centre = eq(ra, dec, dMly * MLY * LY);
    for (let i = 0; i < n; i++) { const t = Math.random(); c.copy(t < 0.6 ? warm : t < 0.85 ? warm.clone().lerp(cool, 0.5) : cool).multiplyScalar(0.4 + 0.6 * Math.random()); v.set(g(), g(), g()).multiplyScalar(rMly * MLY * LY * 1.3).add(centre); add(clu, v.x, v.y, v.z, c); }
    beacon(name, name.includes('Super') || name === 'Laniakea' ? 'Supercluster' : 'Galaxy cluster', centre, rMly * 2 * MLY * LY, 'rgba(255,225,170,1)', note, dMly * MLY, 1);
  };
  cluster('Virgo Cluster', hms(12, 27, 0), dms(12, 43, 0), 54, 4, 700, 'About 1,300 galaxies. Its central giant, M87, hosts the black hole imaged in 2019.');
  cluster('Fornax Cluster', hms(3, 38, 30), dms(-35, 27, 0), 62, 3, 250, 'A compact cluster of galaxies in the southern sky.');
  cluster('Centaurus Cluster', hms(12, 48, 49), dms(-41, 18, 0), 150, 5, 400, 'A rich cluster that is falling toward the Great Attractor along with us.');
  cluster('Norma Cluster', hms(16, 15, 0), dms(-60, 54, 0), 220, 6, 450, 'Sits near the Great Attractor, a gravitational pull that drags the Local Group and its neighbours.');
  cluster('Perseus Cluster', hms(3, 18, 0), dms(41, 30, 0), 240, 8, 450, 'One of the most massive structures known, glowing with very hot gas.');
  cluster('Coma Cluster', hms(12, 59, 48), dms(27, 58, 0), 320, 10, 800, 'Thousands of galaxies. In 1933 its motions led Fritz Zwicky to propose dark matter.');
  cluster('Shapley Supercluster', hms(13, 25, 0), dms(-30, 0, 0), 650, 60, 3000, 'The largest concentration of galaxies in our cosmic neighbourhood, around 650 million light-years away.');
  beacon('Laniakea', 'Supercluster', eq(hms(16, 15, 0), dms(-60, 54, 0), 230e6 * LY), 5.2e8 * LY, 'rgba(150,180,255,1)', 'Our home supercluster: about 100,000 galaxies spread across roughly 520 million light-years, all flowing toward the Great Attractor.', 2.3e8, 1, 0.3);

  // ----- cosmic web (layer 2): scale-free clustering, so every zoom reveals more structure -----
  const web = cloud(), RU = 46e9 * LY, hole = 700e6 * LY;
  const sp = (x: number, y: number, z: number, r: number, lvl: number) => {
    if (lvl === 0) {
      const d = Math.hypot(x, y, z); if (d > RU * 0.97 || d < hole) return;
      const t = Math.random(); c.copy(t < 0.7 ? warm : t < 0.9 ? warm.clone().lerp(cool, 0.5) : cool).multiplyScalar(0.4 + 0.6 * Math.random()); add(web, x, y, z, c); return;
    }
    for (let k = 0; k < 4; k++) { let a: number, b: number, d: number; do { a = Math.random() * 2 - 1; b = Math.random() * 2 - 1; d = Math.random() * 2 - 1; } while (a * a + b * b + d * d > 1); sp(x + a * r, y + b * r, z + d * r, r / 3, lvl - 1); }
  };
  for (let t = 0; t < 40; t++) { let a: number, b: number, d: number; do { a = Math.random() * 2 - 1; b = Math.random() * 2 - 1; d = Math.random() * 2 - 1; } while (a * a + b * b + d * d > 1); sp(a * RU * 0.9, b * RU * 0.9, d * RU * 0.9, RU / 3, 6); }

  // ----- microwave background (layer 3): the edge of what can be observed, about 46 billion light-years away -----
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  { const x = cv.getContext('2d')!, pal = ['#2f4fd0', '#3d7be0', '#7fc4ff', '#ffe9a0', '#ffb347', '#e04a2f'];
    x.fillStyle = '#c8863f'; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 2600; i++) { const px = Math.random() * 1024, py = Math.random() * 512, r = 4 + Math.random() * Math.random() * 46, gr = x.createRadialGradient(px, py, 0, px, py, r); const col = pal[Math.floor(Math.random() * pal.length)]; gr.addColorStop(0, col + '55'); gr.addColorStop(1, col + '00'); x.fillStyle = gr; x.fillRect(px - r, py - r, 2 * r, 2 * r); } }
  const cmb = new THREE.Mesh(new THREE.SphereGeometry(RU, 96, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  cmb.visible = false; scene.add(cmb);
  const cmbBody = ctx.mkBody('Cosmic microwave background', 'Edge of the observable universe', cmb, RU, 'The oldest light we can see, released about 380,000 years after the Big Bang. The matter that emitted it is now about 46 billion light-years from us. The colours show tiny temperature ripples that grew into galaxies.');
  cmbBody.ly = 46.5e9; cmbBody.view = RU * 3.5; cmb.userData = { body: cmbBody, live: () => lay[3] > 0.1 && D > 1.8e13 }; picks.push(cmb);

  // ----- foam of pocket universes (layer 4): HYPOTHESIS from eternal-inflation theory; no observation supports it -----
  const foam = new THREE.Group(); foam.visible = false; scene.add(foam);
  const mats = [0.02, 0.08, 0.58, 0.72, 0.9, 0.5].map((h) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(h, 0.7, 0.55), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const sg = new THREE.SphereGeometry(1, 20, 14);
  const bubble = (pos: THREE.Vector3, r: number, mat: THREE.Material, name: string, note: string) => {
    const m = new THREE.Mesh(sg, mat); m.position.copy(pos); m.scale.setScalar(r); foam.add(m);
    const b = ctx.mkBody(name, 'Speculative (hypothesis)', m, r, note); b.view = r * 3; m.userData = { body: b, live: () => lay[4] > 0.1 }; picks.push(m);
  };
  bubble(new THREE.Vector3(), 3e16, mats[0], 'Our pocket universe', 'Some inflation models suggest the observable universe is a small part of a far larger inflated region. This is a hypothesis in theoretical physics, not an observed fact.');
  for (let i = 0; i < 700; i++) {
    const r = Math.pow(10, 17 + 3.3 * Math.random()), dir = new THREE.Vector3(g(), g(), g()).normalize().multiplyScalar(r);
    bubble(dir, r * (0.04 + 0.4 * Math.pow(Math.random(), 2)), mats[Math.floor(Math.random() * mats.length)], 'Another pocket universe', 'In eternal-inflation models, inflation never stops everywhere and keeps spawning regions like ours. Pure theory: no evidence for these regions has been found, and they may never be observable.');
  }

  const locPts = toPoints(loc, 1.4), cluPts = toPoints(clu, 1.5), webPts = toPoints(web, 1.1);
  return {
    update(d: number) {
      D = d;
      lay[0] = sm(2e8, 1e9, d) * (1 - sm(3e10, 1e11, d)); lay[1] = sm(5e9, 4e10, d) * (1 - sm(2e12, 1e13, d)); lay[5] = sm(1e8, 1e9, d) * (1 - sm(1e11, 5e11, d));
      lay[2] = sm(2e11, 2e12, d) * (1 - sm(5e16, 5e17, d)); lay[3] = sm(2e12, 1.4e13, d) * (1 - sm(1e17, 1e18, d)); lay[4] = sm(3e15, 4e16, d);
      fade(locPts, 0.8, lay[0]); fade(cluPts, 0.8, lay[1]); fade(webPts, 0.75, lay[2]);
      (cmb.material as THREE.MeshBasicMaterial).opacity = 0.5 * lay[3]; cmb.visible = lay[3] > 0.01;
      foam.visible = lay[4] > 0.01; mats.forEach((m) => { m.opacity = 0.16 * lay[4]; });
      for (const b of beacons) {
        const dd = camera.position.distanceTo(b.s.position); b.s.scale.setScalar(Math.max(b.phys, dd * 0.02));
        (b.s.material as THREE.SpriteMaterial).opacity = lay[b.layer] * b.k * Math.min(1, Math.max(0, (dd - b.phys * 0.5) / (b.phys * 2))); b.s.visible = lay[b.layer] > 0.01;
      }
    },
  };
}
