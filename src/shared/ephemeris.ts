// Positions from JPL "Keplerian Elements for Approximate Positions of the Major Planets" (valid 1800-2050 AD).
export const DEG = Math.PI / 180;
export const J2000 = 2451545.0;
export const AU_LIGHT_MIN = 8.316746;
export const jdFromDate = (d: Date) => d.getTime() / 86400000 + 2440587.5;
export const mod360 = (x: number) => ((x % 360) + 360) % 360;

export interface Kep { a: number; e: number; i: number; O: number; w: number; M: number } // degrees, AU
export interface Planet { name: string; el: number[] } // a,da, e,de, I,dI, L,dL, lonPeri,dLonPeri, lonNode,dLonNode (per century)
export interface Small { name: string; kind: string; a: number; e: number; i: number; O: number; w: number; M0: number }

export const PLANETS: Planet[] = [
  { name: 'Mercury', el: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081] },
  { name: 'Venus', el: [0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418] },
  { name: 'Earth', el: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0] },
  { name: 'Mars', el: [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343] },
  { name: 'Jupiter', el: [5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106] },
  { name: 'Saturn', el: [9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794] },
  { name: 'Uranus', el: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.9542763, 0.40805281, 74.01692503, 0.04240589] },
  { name: 'Neptune', el: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664] },
];

export const PLUTO: Small = { name: 'Pluto', kind: 'Dwarf planet', a: 39.48168677, e: 0.24880766, i: 17.14175, O: 110.30347, w: 113.76329, M0: 14.86205 };

const comet = (name: string, a: number, e: number, i: number, O: number, w: number, perihelionJD: number): Small => ({
  name, kind: 'Comet', a, e, i, O, w, M0: mod360((-0.9856076686 * (perihelionJD - J2000)) / Math.pow(a, 1.5)),
});
export const COMETS: Small[] = [
  comet('Halley', 17.834, 0.96714, 162.26, 58.42, 111.33, 2446470.96), // perihelion 9 Feb 1986
  comet('Encke', 2.215, 0.848, 11.78, 334.57, 186.55, 2460239.5), // perihelion 22 Oct 2023
  comet('Swift-Tuttle', 26.09, 0.9632, 113.45, 139.38, 152.98, 2448968.5), // perihelion 12 Dec 1992
];

export function planetKep(p: Planet, jd: number): Kep {
  const T = (jd - J2000) / 36525, r = p.el;
  const O = r[10] + r[11] * T, wb = r[8] + r[9] * T, L = r[6] + r[7] * T;
  return { a: r[0] + r[1] * T, e: r[2] + r[3] * T, i: r[4] + r[5] * T, O, w: wb - O, M: mod360(L - wb) };
}
export const smallKep = (b: Small, jd: number): Kep => ({
  a: b.a, e: b.e, i: b.i, O: b.O, w: b.w, M: mod360(b.M0 + (0.9856076686 * (jd - J2000)) / Math.pow(b.a, 1.5)),
});

export function keplerE(Mdeg: number, e: number): number {
  let M = Mdeg * DEG;
  if (M > Math.PI) M -= 2 * Math.PI;
  let E = e < 0.8 ? M : Math.PI;
  for (let n = 0; n < 30; n++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-9) break;
  }
  return E;
}

// Heliocentric ecliptic coordinates (AU), J2000 frame; z is north of the ecliptic.
export function xyzE(k: Kep, E: number, out: number[] = [0, 0, 0]): number[] {
  const xp = k.a * (Math.cos(E) - k.e), yp = k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E);
  const cw = Math.cos(k.w * DEG), sw = Math.sin(k.w * DEG), cO = Math.cos(k.O * DEG), sO = Math.sin(k.O * DEG);
  const ci = Math.cos(k.i * DEG), si = Math.sin(k.i * DEG);
  out[0] = (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp;
  out[1] = (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp;
  out[2] = sw * si * xp + cw * si * yp;
  return out;
}
export const xyz = (k: Kep, out?: number[]) => xyzE(k, keplerE(k.M, k.e), out);
export const orbitPath = (k: Kep, n: number) => Array.from({ length: n }, (_, j) => xyzE(k, (j / n) * 2 * Math.PI));

// Sun's geocentric ecliptic longitude: 0 = March equinox, 90 = June solstice, 180 = Sept equinox, 270 = December solstice.
export function sunLongitude(jd: number): number {
  const earth = planetKep(PLANETS[2], jd), p = xyz(earth);
  return mod360(Math.atan2(p[1], p[0]) / DEG + 180);
}

// Exact instants (Julian days) of the four seasonal markers in a year.
export function seasonJDs(year: number): number[] {
  const approx = [[2, 20], [5, 21], [8, 22], [11, 21]];
  return approx.map(([m, day], idx) => {
    const target = idx * 90, f = (jd: number) => ((sunLongitude(jd) - target + 540) % 360) - 180;
    const c = jdFromDate(new Date(Date.UTC(year, m, day, 12)));
    let lo = c - 4, hi = c + 4;
    for (let n = 0; n < 50; n++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  });
}
