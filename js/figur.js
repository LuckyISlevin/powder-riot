// Fahrerfigur: Posen als Zielpunkte, Gelenke per inverser Kinematik, beim Sturz Ragdoll (Verlet).
import * as THREE from 'three';
import { klemm, misch, daempf, glatt } from './mathe.js';

const V = THREE.Vector3;
export const FAHRER = [
  { name: 'Resi Rakete', info: 'Schnell, aber eigensinnig', jacke: '#ff2f6d', hose: '#2b1b5a', helm: '#ffd23c', brett: ['#ffd23c', '#ff2f6d'], glas: '#ff9a2e', werte: { tempo: 1.05, trick: 0.94, boost: 1 } },
  { name: 'Xaver Zack', info: 'Dreht wie ein Kreisel', jacke: '#13c4a3', hose: '#1d2733', helm: '#f4f1e6', brett: ['#13c4a3', '#ff6a2b'], glas: '#2ee6ff', werte: { tempo: 0.98, trick: 1.13, boost: 1 } },
  { name: 'Kathi Karacho', info: 'Tankt doppelt so gern', jacke: '#7a3cff', hose: '#f0e9ff', helm: '#23123f', brett: ['#ff4fd8', '#7a3cff'], glas: '#ff4fd8', werte: { tempo: 0.99, trick: 1, boost: 1.25 } },
  { name: 'Flo Föhn', info: 'Ausgewogen und windig', jacke: '#ff7a1a', hose: '#24425f', helm: '#e9edf2', brett: ['#1fa2ff', '#ff7a1a'], glas: '#6dff8e', werte: { tempo: 1.01, trick: 1.02, boost: 1.05 } },
  { name: 'Vroni Vollgas', info: 'Boost bis zum Umfallen', jacke: '#f2e63c', hose: '#1a1a22', helm: '#f2e63c', brett: ['#1a1a22', '#f2e63c'], glas: '#ff3b3b', werte: { tempo: 1.03, trick: 0.96, boost: 1.12 } },
  { name: 'Beppo Blitz', info: 'Kurze Haxn, hohe Sprünge', jacke: '#2563ff', hose: '#8b1e3f', helm: '#ff5a36', brett: ['#ffffff', '#2563ff'], glas: '#ffd23c', werte: { tempo: 1, trick: 1.07, boost: 0.97 } },
];

const K = { BECKEN: 0, TORSO: 1, KOPF: 2, OAL: 3, OAR: 4, UAL: 5, UAR: 6, OSL: 7, OSR: 8, USL: 9, USR: 10, SCHL: 11, SCHR: 12, HAL: 13, HAR: 14, BRETT: 15, KRUG: 16 };
const L = { ober: 0.45, unter: 0.45, arm1: 0.3, arm2: 0.28, rumpf: 0.5 };

// ---------- Geometrie ----------
const drehkoerper = (profil, n = 12, sx = 1, sz = 1) => { const g = new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)), n); g.scale(sx, 1, sz); g.computeVertexNormals(); return g; };
const kugel = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 14) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.75)).scale(sx, sy, sz).translate(x, y, z);

function brettGeo() {
  const nx = 10, nz = 36, pos = [], idx = [];
  for (const o of [1, -1]) for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) {
    const t = (i / nz) * 2 - 1, a = Math.abs(t), z = t * 0.8;
    const rund = a > 0.78 ? Math.sqrt(Math.max(0, 1 - ((a - 0.78) / 0.22) ** 2)) : 1;
    const b = (0.125 + 0.022 * Math.cos(Math.min(1, a / 0.78) * Math.PI + Math.PI) * -1) * rund;
    const x = ((j / nx) * 2 - 1) * b, y = (a > 0.7 ? ((a - 0.7) / 0.3) ** 2 * 0.1 : 0) + (o > 0 ? 0.018 : 0);
    pos.push(x, y, z);
  }
  const m = (nz + 1) * (nx + 1);
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d, a + m, b + m, c + m, b + m, d + m, c + m); }
  for (let i = 0; i < nz; i++) for (const [j, s] of [[0, 1], [nx, 0]]) { const a = i * (nx + 1) + j, c = a + nx + 1; s ? idx.push(a, a + m, c, c, a + m, c + m) : idx.push(a, c, a + m, c, c + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function koerper(def) {
  const P = [], N = [], C = [], S = [], M = [], I = []; const farbe = new THREE.Color();
  const teil = (g, k, f, rau = 0.75, glueh = 0) => {
    if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    const p = g.attributes.position, n = g.attributes.normal, o = P.length / 3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      farbe.set(typeof f === 'function' ? f(x, y, z) : f);
      P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(farbe.r, farbe.g, farbe.b); S.push(k, 0, 0, 0); M.push(rau, glueh);
    }
    for (const i of g.index.array) I.push(i + o);
  };
  const { jacke, hose, helm, brett, glas } = def, dunkel = '#15161c';
  const heller = '#' + new THREE.Color(jacke).lerp(new THREE.Color('#fff'), 0.75).getHexString();
  // Becken, Jackensaum
  teil(drehkoerper([[0, -0.13], [0.13, -0.12], [0.175, -0.03], [0.17, 0.08], [0, 0.12]], 14, 1.02, 0.82), K.BECKEN, hose);
  teil(drehkoerper([[0.21, -0.07], [0.2, -0.02], [0.165, 0.12], [0.155, 0.2]], 16, 1.02, 0.86), K.BECKEN, jacke);
  // Oberkörper mit Farbstreifen, Kragen, Kapuze, Rucksack
  teil(drehkoerper([[0, -0.02], [0.155, 0], [0.165, 0.1], [0.179, 0.198], [0.18, 0.204], [0.193, 0.296], [0.194, 0.302], [0.2, 0.36], [0.185, 0.44], [0.12, 0.5], [0.085, 0.53], [0, 0.54]], 18, 1.12, 0.78), K.TORSO, (x, y) => (y > 0.2 && y < 0.3 ? heller : jacke));
  teil(new THREE.TorusGeometry(0.1, 0.035, 8, 16).rotateX(Math.PI / 2).translate(0, 0.53, -0.01), K.TORSO, heller);
  teil(kugel(0.12, 0, 0.47, -0.13, 1.05, 0.8, 0.7), K.TORSO, jacke);
  teil(new THREE.BoxGeometry(0.25, 0.32, 0.12, 3, 3, 2).translate(0, 0.24, -0.19), K.TORSO, dunkel);
  teil(new THREE.BoxGeometry(0.05, 0.05, 0.02).translate(0.05, 0.32, -0.26), K.TORSO, brett[0], 0.5, 1.5);
  // Kopf: Helm, Brille, Kinn
  teil(kugel(0.135, 0, 0.13, 0, 1, 1.05, 1.1, 20), K.KOPF, (x, y) => (Math.abs(x) < 0.022 ? jacke : helm), 0.25);
  teil(kugel(0.1, 0, 0.055, 0.035, 0.95, 0.9, 1), K.KOPF, '#d99b77', 0.6);
  teil(new THREE.TorusGeometry(0.108, 0.043, 8, 16, Math.PI * 0.86).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.07).scale(1.03, 1.05, 1.18).translate(0, 0.115, 0.012), K.KOPF, dunkel, 0.6);
  teil(new THREE.TorusGeometry(0.118, 0.034, 8, 16, Math.PI * 0.72).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.14).scale(1.03, 1.05, 1.2).translate(0, 0.118, 0.014), K.KOPF, glas, 0.06, 0.35);
  // Arme und Beine
  const arm1 = [[0, -0.05], [0.075, -0.03], [0.086, 0.04], [0.0855, 0.046], [0.085, 0.052], [0.074, 0.14], [0.068, 0.26], [0.062, 0.32], [0, 0.34]];
  const arm2 = [[0, -0.05], [0.066, -0.03], [0.068, 0.05], [0.058, 0.16], [0.056, 0.235], [0.062, 0.25], [0, 0.26]];
  const bein1 = [[0, -0.07], [0.1, -0.05], [0.115, 0.04], [0.105, 0.2], [0.092, 0.36], [0.086, 0.46], [0, 0.5]];
  const bein2 = [[0, -0.06], [0.086, -0.03], [0.092, 0.06], [0.09, 0.2], [0.092, 0.278], [0.092, 0.284], [0.094, 0.327], [0.094, 0.333], [0.108, 0.39], [0, 0.4]];
  for (const [a, b, h] of [[K.OAL, K.UAL, K.HAL], [K.OAR, K.UAR, K.HAR]]) {
    teil(drehkoerper(arm1), a, (x, y) => (y < 0.05 ? heller : jacke)); teil(drehkoerper(arm2), b, jacke);
    teil(kugel(0.062, 0, 0.055, 0, 0.8, 1.25, 1.05), h, dunkel); teil(kugel(0.028, 0, 0.03, 0.055, 1, 1.5, 1, 8), h, dunkel);
  }
  for (const [a, b, h] of [[K.OSL, K.USL, K.SCHL], [K.OSR, K.USR, K.SCHR]]) {
    teil(drehkoerper(bein1), a, hose); teil(drehkoerper(bein2), b, (x, y) => (y > 0.28 && y < 0.33 ? jacke : hose));
    teil(drehkoerper([[0, -0.1], [0.075, -0.1], [0.082, -0.03], [0.08, 0.1], [0.07, 0.14]], 12, 0.92, 1.05), h, dunkel, 0.5);
    teil(kugel(0.08, 0, -0.045, 0.07, 0.88, 0.68, 1.45), h, dunkel, 0.5);
    teil(new THREE.BoxGeometry(0.17, 0.022, 0.05).translate(0, 0.0, 0.1), h, brett[0], 0.4);
    teil(new THREE.BoxGeometry(0.18, 0.13, 0.025).translate(0, 0.0, -0.09), h, brett[0], 0.4);
  }
  // Brett mit Grafik
  teil(brettGeo(), K.BRETT, (x, y, z) => (Math.sin(z * 16 + x * 22) > 0.25 ? brett[0] : Math.abs(z) > 0.62 ? '#ffffff' : brett[1]), 0.22, 0.12);
  // Maßkrug für die Brotzeit
  teil(drehkoerper([[0, 0], [0.055, 0], [0.058, 0.13], [0, 0.13]], 12), K.KRUG, '#e9a21c', 0.08, 0.25); teil(kugel(0.06, 0, 0.14, 0, 1, 0.55, 1), K.KRUG, '#fffaf0', 0.9);
  teil(new THREE.TorusGeometry(0.04, 0.011, 6, 12).translate(0.085, 0.065, 0), K.KRUG, '#f3e6c4', 0.1);

  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('color', F(C, 3)); g.setAttribute('aMat', F(M, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', F(Float32Array.from({ length: S.length }, (_, i) => (i % 4 ? 0 : 1)), 4)); g.setIndex(I);
  return g;
}

// ---------- Posen, Fahrerkoordinaten: z = Nose, y = oben, Brust zeigt nach -x ----------
const BE = 0, BR = 3, GE = 6, BL = 9, HL = 12, HR = 15, FL = 18, FR = 21, BP = 24, BF = 27, BU = 30, N = 33;
const satz = (p, i, x, y, z) => { p[i] = x; p[i + 1] = y; p[i + 2] = z; };

function grundpose(p, o) { // o: c Hocke, t Zeit, arm Armhub, blick ±1, wind
  const c = klemm(o.c, 0, 1.15), w = Math.sin(o.t * 5) * 0.03 * o.wind;
  satz(p, BE, 0.03 + 0.2 * c, 0.97 - 0.46 * c, -0.03); satz(p, BR, -0.1 - 0.62 * c, 1, 0.08 * o.blick); satz(p, GE, -1, 0, 0.45 * o.blick); satz(p, BL, -0.35, -0.12, o.blick);
  satz(p, HL, -0.28 - 0.08 * c, 0.98 - 0.42 * c + 0.45 * o.arm + w, 0.52 + 0.14 * o.arm); satz(p, HR, -0.12 - 0.1 * c, 1.02 - 0.42 * c + 0.5 * o.arm - w, -0.56 - 0.14 * o.arm);
  satz(p, FL, 0, 0.13, 0.27); satz(p, FR, 0, 0.13, -0.27); satz(p, BP, 0, 0.0, 0); satz(p, BF, 0, 0, 1); satz(p, BU, 0, 1, 0);
}
function griffpose(p, art) {
  satz(p, BE, 0.2, 0.46, -0.02); satz(p, BR, -0.62, 0.85, 0);
  if (art === 'mitte') { satz(p, HR, -0.14, 0.05, 0.02); satz(p, HL, 0.15, 1.15, 0.62); }
  if (art === 'links') { satz(p, HL, 0.16, 0.05, 0.12); satz(p, HR, -0.25, 1.35, -0.55); satz(p, BR, 0.05, 1, 0.1); satz(p, BE, -0.12, 0.52, 0); }
  if (art === 'rechts') { satz(p, HR, 0.17, 0.05, -0.08); satz(p, HL, -0.35, 1.25, 0.6); }
  if (art === 'oben') { satz(p, HL, -0.03, 0.12, 0.7); satz(p, HR, 0.1, 1.2, -0.6); satz(p, BR, -0.4, 0.8, 0.5); satz(p, BE, 0.15, 0.5, 0.1); }
  if (art === 'unten') { satz(p, HR, -0.03, 0.12, -0.7); satz(p, HL, -0.1, 1.25, 0.6); satz(p, BR, -0.4, 0.8, -0.5); satz(p, BE, 0.15, 0.5, -0.1); }
}
const UEBERPOSE = {
  schuhplattler(p, t) {
    const a = Math.sin(t * 13), l = Math.max(0, a), r = Math.max(0, -a);
    satz(p, BE, 0, 1.0, 0); satz(p, BR, -0.12, 1, 0); satz(p, GE, -1, 0, 0.1); satz(p, BL, -1, 0.1, 0.2);
    satz(p, FL, 0.15 * l - 0.05, 0.18 + 0.72 * l, 0.14 - 0.1 * l); satz(p, FR, 0.15 * r - 0.05, 0.18 + 0.72 * r, -0.14 + 0.1 * r);
    satz(p, HR, -0.1 + 0.2 * l, 1.75 - 0.85 * l, -0.4 + 0.45 * l); satz(p, HL, -0.1 + 0.2 * r, 1.75 - 0.85 * r, 0.4 - 0.45 * r);
    satz(p, BP, 0, -0.15, 0); satz(p, BF, Math.sin(t * 16), 0, Math.cos(t * 16)); satz(p, BU, 0, 1, 0);
  },
  luftgitarre(p, t) {
    const s = Math.sin(t * 26);
    satz(p, BE, 0.05, 0.86, 0); satz(p, BR, 0.35, 1, 0.1); satz(p, GE, -1, 0, 0.1); satz(p, BL, -0.6, 0.7, 0.3 + 0.3 * Math.sin(t * 13));
    satz(p, FL, -0.35, 0.35, 0.62); satz(p, FR, 0.35, 0.1, -0.35); satz(p, BP, -0.2, 1.05, 0.12); satz(p, BF, 0, 0.42, 0.9); satz(p, BU, -1, 0, 0);
    satz(p, HL, -0.24, 1.26, 0.55 + 0.05 * Math.sin(t * 9)); satz(p, HR, -0.26, 0.95 + 0.13 * s, -0.12);
  },
  rotor(p, t) {
    const a = t * 24, k = t * 5;
    satz(p, BE, 0.06 * Math.sin(k), 0.98, 0.06 * Math.cos(k)); satz(p, BR, 0, 1, 0); satz(p, GE, -1, 0, 0); satz(p, BL, -0.6, 0.8, 0);
    satz(p, FL, 0.28 * Math.sin(k), 0.14, 0.12 + 0.2 * Math.cos(k)); satz(p, FR, 0.28 * Math.sin(k + 0.6), 0.2, -0.12 + 0.2 * Math.cos(k + 0.6));
    satz(p, BP, 0, 2.06, 0); satz(p, BF, Math.sin(a), 0, Math.cos(a)); satz(p, BU, 0, 1, 0); satz(p, HL, 0, 2.0, 0.08); satz(p, HR, 0, 2.0, -0.08);
  },
  hula(p, t) {
    const a = t * 13, r = 0.42;
    satz(p, BE, -0.12 * Math.cos(a), 0.98, -0.12 * Math.sin(a)); satz(p, BR, 0.1 * Math.cos(a), 1, 0.1 * Math.sin(a)); satz(p, GE, -1, 0, 0); satz(p, BL, -1, 0.1, 0);
    satz(p, FL, 0, 0.13, 0.24); satz(p, FR, 0, 0.13, -0.24); satz(p, HL, 0.05, 2.0, 0.42); satz(p, HR, 0.05, 2.0, -0.42);
    satz(p, BP, r * Math.cos(a), 1.02, r * Math.sin(a)); satz(p, BF, -Math.sin(a), 0.12, Math.cos(a)); satz(p, BU, Math.cos(a), 0, Math.sin(a));
  },
  superbazi(p, t) {
    const w = Math.sin(t * 8) * 0.05;
    satz(p, BE, 0, 0.85 + w, -0.05); satz(p, BR, 0, 0.12, 1); satz(p, GE, 0, -1, 0.1); satz(p, BL, 0, 0.35, 1);
    satz(p, FL, 0.1, 0.8 + w * 2, -0.9); satz(p, FR, -0.1, 0.84 - w * 2, -0.9); satz(p, HL, 0.12, 1.0, 1.1); satz(p, HR, -0.32, 0.72, 0.0);
    satz(p, BP, -0.4, 0.72, -0.05); satz(p, BF, 0, 0.1, 1); satz(p, BU, -1, 0.1, 0);
  },
  brotzeit(p, t) {
    const h = glatt(-0.2, 0.7, Math.sin(t * 6));
    satz(p, BE, 0.08, 0.2, 0); satz(p, BR, 0.1 * h - 0.05, 1, 0); satz(p, GE, -1, 0, 0); satz(p, BL, -1, 0.5 * h, 0);
    satz(p, FL, -0.4, 0.14, -0.14); satz(p, FR, -0.42, 0.18, 0.14); satz(p, HR, -0.34 + 0.05 * h, 0.55 + 0.36 * h, -0.2 + 0.16 * h); satz(p, HL, -0.25, 0.42, 0.3);
    satz(p, BP, 0, 0.04, 0); satz(p, BF, 0, 0.05 * Math.sin(t * 4), 1); satz(p, BU, 0, 1, 0);
  },
  kopfstand(p, t) {
    const s = Math.sin(t * 5.5);
    satz(p, BE, 0, 1.08, 0); satz(p, BR, 0, -1, 0); satz(p, GE, -1, 0, 0); satz(p, BL, -1, 0.2, 0.2); satz(p, FL, 0.15 * s, 1.98 - 0.35 * Math.abs(s), 0.75 * s); satz(p, FR, -0.15 * s, 1.98 - 0.35 * Math.abs(s), -0.75 * s);
    satz(p, HL, 0, 0.09, -0.24); satz(p, HR, 0, 0.09, 0.24); satz(p, BP, 0, 0.02, 0); satz(p, BF, 0, 0, 1); satz(p, BU, 0, 1, 0);
  },
  laufband(p, t) {
    const a = t * 15, s = Math.sin(a), c = Math.cos(a), r = t * 19;
    satz(p, BE, 0, 1.12, 0); satz(p, BR, 0, 1, 0.22); satz(p, GE, 0, 0, 1); satz(p, BL, 0, 0.05, 1);
    satz(p, FL, 0.1, 0.32 + 0.25 * Math.max(0, c), 0.38 * s); satz(p, FR, -0.1, 0.32 + 0.25 * Math.max(0, -c), -0.38 * s);
    satz(p, HL, 0.24, 1.35 - 0.15 * s, -0.34 * s); satz(p, HR, -0.24, 1.35 + 0.15 * s, 0.34 * s); satz(p, BP, 0, 0.12, 0); satz(p, BF, 1, 0, 0); satz(p, BU, 0, Math.cos(r), Math.sin(r));
  },
};

// Gelenke
const G = { becken: 0, nacken: 1, kopf: 2, scL: 3, scR: 4, elL: 5, elR: 6, haL: 7, haR: 8, hueL: 9, hueR: 10, knL: 11, knR: 12, fuL: 13, fuR: 14, nose: 15, tail: 16, seite: 17 };
const BINDUNG = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [0, 3], [0, 4], [3, 5], [5, 7], [4, 6], [6, 8], [0, 9], [0, 10], [9, 10], [1, 9], [1, 10], [9, 11], [11, 13], [10, 12], [12, 14], [0, 2], [15, 16], [15, 17], [16, 17]];
const _x = new V(), _y = new V(), _z = new V(), _d = new V(), _p = new V(), _m = new THREE.Matrix4(), _r = new V(), _g = new V(), _l = new V(), _o = new V();
const _q = new THREE.Quaternion();

function ik(a, ziel, l1, l2, pol, mitte, ende) {
  _d.subVectors(ziel, a); let d = _d.length() || 1e-4; _d.divideScalar(d); d = klemm(d, 0.12, (l1 + l2) * 0.998);
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
  _p.copy(pol).addScaledVector(_d, -pol.dot(_d)); if (_p.lengthSq() < 1e-5) _p.set(0.1, 0, 0.1); _p.normalize();
  mitte.copy(a).addScaledVector(_d, c).addScaledVector(_p, h); ende.copy(a).addScaledVector(_d, d);
}

function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMat; varying vec2 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMat;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vMat.y;
        float rand = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * rand * 0.35;`);
  };
  return m;
}

export class Figur {
  constructor(szene, def, mitSchal = true) {
    this.def = def; this.szene = szene;
    this.knochen = Array.from({ length: 17 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.netz = new THREE.SkinnedMesh(koerper(def), material());
    this.netz.frustumCulled = false; this.netz.castShadow = true; this.netz.receiveShadow = true;
    this.netz.bind(new THREE.Skeleton(this.knochen, this.knochen.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    szene.add(this.netz);
    this.p = new Float32Array(N); this.ziel = new Float32Array(N); this.ue = new Float32Array(N); this.voll = new Float32Array(N);
    grundpose(this.p, { c: 0.35, t: 0, arm: 0, blick: 1, wind: 1 });
    this.j = Array.from({ length: 18 }, () => new V()); this.jAlt = this.j.map(() => new V()); this.fest = null;
    this.wUeber = 0; this.drehpunkt = 0; this.t = Math.random() * 10; this.pos = new V(); this.q = new THREE.Quaternion(); this.krug = 0; this.art = null;
    if (mitSchal) this._schal();
  }
  _schal() {
    const n = (this.sn = 10); this.sp = Array.from({ length: n }, () => new V()); this.sa = this.sp.map(() => new V());
    const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.schal = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: this.def.brett[0], side: THREE.DoubleSide, roughness: 0.9, emissive: this.def.brett[0], emissiveIntensity: 0.15 }));
    this.schal.frustumCulled = false; this.schal.castShadow = true; this.szene.add(this.schal);
  }
  weg() { this.szene.remove(this.netz); this.netz.geometry.dispose(); this.netz.material.dispose(); this.netz.skeleton.dispose(); if (this.schal) { this.szene.remove(this.schal); this.schal.geometry.dispose(); this.schal.material.dispose(); } }

  zeige(f, pos, dt, jubel = 0) {
    this.t += dt; const t = this.t;
    if (f.modus === 'sturz') this._ragdoll(f, dt); else {
      if (this.fest) { this.fest = null; this.wUeber = 0; this.p.set(this.ziel); this.neuSchal = true; }
      this._pose(f, dt, jubel);
      const tief = f.modus === 'luft' ? 1 : 0; this.drehpunkt = daempf(this.drehpunkt, tief * 0.75, 14, dt);
      f.lage(this.q); this.pos.copy(pos); this.pos.y += this.drehpunkt + 0.03; _r.set(0, this.drehpunkt, 0).applyQuaternion(this.q); this.pos.sub(_r);
      this._gelenke();
    }
    this._knochen(f); if (this.schal) this._schalSchritt(f, dt);
  }
  _pose(f, dt, jubel) {
    const luft = f.modus === 'luft', rail = f.modus === 'rail', o = { t: this.t, wind: klemm(f.tempo / 20, 0.2, 1.4), blick: f.switch ? -1 : 1, arm: 0, c: 0.3 };
    if (luft) { o.c = 0.62; o.arm = klemm(f.luftZeit * 1.4, 0, 0.8) - klemm(Math.abs(f.gierV) * 0.09, 0, 0.7); if (f.bisBoden < 0.35) { o.c = 0.25; o.arm = 0.5; } }
    else if (rail) { o.c = 0.5 + f.hocke * 0.4; o.arm = 0.5; }
    else { o.c = 0.3 + f.hocke * 0.62 + f.feder * 1.3 + (f.ein.y > 0.3 ? 0.35 : 0) + Math.abs(f.lehn) * 0.25; o.arm = f.hocke * -0.15 + Math.abs(f.lehn) * 0.25; if (f.modus === 'start') o.c = 0.22 + 0.05 * Math.sin(this.t * 2); }
    grundpose(this.ziel, o);
    if (jubel) { const s = Math.sin(this.t * 9) * 0.12; satz(this.ziel, HL, -0.1, 1.95 + s, 0.4); satz(this.ziel, HR, -0.1, 1.95 - s, -0.4); }
    if (f.griff) griffpose(this.ziel, f.griff.art);
    const a = 1 - Math.exp(-(f.griff ? 15 : 13) * dt); for (let i = 0; i < N; i++) this.p[i] += (this.ziel[i] - this.p[i]) * a;
    if (f.ueber) this.art = f.ueber.art;
    this.wUeber = daempf(this.wUeber, f.ueber && f.ueber.t < 0.88 ? 1 : 0, 13, dt); this.voll.set(this.p);
    if (this.wUeber > 0.01 && this.art) { UEBERPOSE[this.art](this.ue, this.t); const w = this.wUeber; for (let i = 0; i < N; i++) this.voll[i] += (this.ue[i] - this.voll[i]) * w; }
    this.krug = this.art === 'brotzeit' ? this.wUeber : 0;
  }
  _gelenke() { // erst lokal, dann in die Welt
    const p = this.voll, j = this.j, h = (i, v) => v.set(p[i], p[i + 1], p[i + 2]);
    h(BE, j[0]); const ob = h(BR, _y).normalize().clone(), ge = h(GE, _g); ge.addScaledVector(ob, -ge.dot(ob)); if (ge.lengthSq() < 1e-4) ge.set(-1, 0, 0); ge.normalize();
    const g = ge.clone(), li = _l.crossVectors(ob, g).clone();
    j[1].copy(j[0]).addScaledVector(ob, L.rumpf); h(BL, _o).normalize(); this.blick = (this.blick || new V()).copy(_o).applyQuaternion(this.q);
    j[2].copy(j[1]).addScaledVector(ob, 0.22).addScaledVector(g, 0.03);
    j[3].copy(j[1]).addScaledVector(ob, -0.09).addScaledVector(li, 0.2); j[4].copy(j[1]).addScaledVector(ob, -0.09).addScaledVector(li, -0.2);
    j[9].copy(j[0]).addScaledVector(li, 0.095).addScaledVector(ob, -0.03); j[10].copy(j[0]).addScaledVector(li, -0.095).addScaledVector(ob, -0.03);
    const pol = new V(), z = new V();
    pol.copy(ob).multiplyScalar(-0.7).addScaledVector(g, -0.7);
    ik(j[3], h(HL, z), L.arm1, L.arm2, pol.addScaledVector(li, 0.4), j[5], j[7]); ik(j[4], h(HR, z), L.arm1, L.arm2, pol.addScaledVector(li, -0.8), j[6], j[8]);
    ik(j[9], h(FL, z), L.ober, L.unter, pol.copy(g).addScaledVector(li, 0.35), j[11], j[13]); ik(j[10], h(FR, z), L.ober, L.unter, pol.copy(g).addScaledVector(li, -0.35), j[12], j[14]);
    // Brett
    const bf = h(BF, new V()).normalize(), bu = h(BU, new V()); bu.addScaledVector(bf, -bu.dot(bf)).normalize(); const bx = _x.crossVectors(bu, bf); h(BP, _p);
    j[15].copy(_p).addScaledVector(bf, 0.8); j[16].copy(_p).addScaledVector(bf, -0.8); j[17].copy(_p).addScaledVector(bx, 0.3);
    this.fussOben = (this.fussOben || new V()).copy(bu).lerp(ob, this.wUeber * 0.9).applyQuaternion(this.q).normalize();
    for (const v of j) v.applyQuaternion(this.q).add(this.pos);
  }
  _setze(k, a, y, zh) { _y.copy(y).normalize(); _x.crossVectors(_y, zh); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _y); this.knochen[k].matrixWorld.makeBasis(_x, _y, _z).setPosition(a); }
  _knochen(f) {
    const j = this.j, d = new V(), ob = new V().subVectors(j[1], j[0]).normalize(), li = new V().subVectors(j[3], j[4]), g = new V().crossVectors(li, ob).normalize();
    const gl = (k, a, b) => this._setze(k, j[a], d.subVectors(j[b], j[a]), g);
    gl(K.TORSO, 0, 1); this._setze(K.BECKEN, j[0], ob, g); this.knochen[K.TORSO].matrixWorld.multiply(_m.makeTranslation(0, 0.03, 0));
    this._setze(K.KOPF, j[1], d.subVectors(j[2], j[1]), this.fest ? g : this.blick);
    gl(K.OAL, 3, 5); gl(K.OAR, 4, 6); gl(K.UAL, 5, 7); gl(K.UAR, 6, 8);
    this._setze(K.HAL, j[7], d.subVectors(j[7], j[5]), g); this._setze(K.HAR, j[8], d.subVectors(j[8], j[6]), g);
    // Knie zeigen nach vorn: Vorzugsrichtung aus der Beinebene
    for (const [o, u, s, h, k, fu] of [[K.OSL, K.USL, K.SCHL, 9, 11, 13], [K.OSR, K.USR, K.SCHR, 10, 12, 14]]) { gl(o, h, k); gl(u, k, fu); this._setze(s, j[fu], this.fest ? d.subVectors(j[k], j[fu]) : this.fussOben, g); }
    _z.subVectors(j[15], j[16]).normalize(); _d.addVectors(j[15], j[16]).multiplyScalar(0.5); _x.subVectors(j[17], _d); _x.addScaledVector(_z, -_x.dot(_z)).normalize(); _y.crossVectors(_z, _x);
    this.knochen[K.BRETT].matrixWorld.makeBasis(_x, _y, _z).setPosition(_d);
    const s = Math.max(this.fest ? 0 : this.krug, 0.0001); this._setze(K.KRUG, j[8], ob.lerp(d.set(0, 1, 0), 0.5), g); this.knochen[K.KRUG].matrixWorld.scale(d.set(s, s, s));
  }
  _ragdoll(f, dt) {
    const j = this.j, a = this.jAlt, s = f.strecke;
    if (!this.fest) {
      this.fest = BINDUNG.map(([x, y]) => j[x].distanceTo(j[y])); this.boden = { y: 0 };
      for (let i = 0; i < 18; i++) { a[i].copy(j[i]).addScaledVector(f.vel, -1 / 60); const r = i > 14 ? 0.09 : 0.05; a[i].x -= (Math.random() - 0.5) * r; a[i].y -= Math.random() * r * 0.8; a[i].z -= (Math.random() - 0.5) * r; }
      this.rest = 0;
    }
    this.rest = Math.min(this.rest + dt, 0.06);
    while (this.rest >= 1 / 60) {
      this.rest -= 1 / 60;
      for (let i = 0; i < 18; i++) { const x = j[i], o = a[i]; _d.subVectors(x, o).multiplyScalar(0.995); o.copy(x); x.add(_d); x.y -= 12.5 / 3600; }
      for (let k = 0; k < 7; k++) BINDUNG.forEach(([x, y], i) => { _d.subVectors(j[y], j[x]); const l = _d.length() || 1e-4; _d.multiplyScalar((l - this.fest[i]) / l / 2); j[x].add(_d); j[y].sub(_d); });
      for (let i = 0; i < 18; i++) { const y = s.boden(j[i].x, j[i].z, this.boden).y + (i > 14 ? 0.03 : 0.1); if (j[i].y < y) { j[i].y = y; a[i].x = misch(a[i].x, j[i].x, 0.1); a[i].z = misch(a[i].z, j[i].z, 0.1); a[i].y = misch(y, a[i].y, 0.35); } }
    }
  }
  _schalSchritt(f, dt) {
    const s = this.sp, a = this.sa, l = 0.085, g = _g.subVectors(this.j[1], this.j[0]).normalize();
    _o.copy(this.j[1]).addScaledVector(g, 0.03); if (this.neuSchal !== false || s[0].distanceTo(_o) > 6) { s.forEach((v, i) => { v.copy(_o); v.y -= i * 0.02; a[i].copy(v); }); this.neuSchal = false; }
    const n = Math.min(dt, 0.033);
    for (let i = 1; i < s.length; i++) { _d.subVectors(s[i], a[i]).multiplyScalar(0.9); a[i].copy(s[i]); s[i].add(_d); s[i].y -= 5 * n * n; const w = this.t * 14 - i * 0.9; s[i].x += Math.sin(w) * 0.006; s[i].y += Math.cos(w * 1.2) * 0.005 + 0.002; }
    s[0].copy(_o); for (let k = 0; k < 4; k++) for (let i = 1; i < s.length; i++) { _d.subVectors(s[i], s[i - 1]); const d = _d.length() || 1e-4; s[i].copy(s[i - 1]).addScaledVector(_d, l / d); }
    const p = this.schal.geometry.attributes.position;
    for (let i = 0; i < s.length; i++) { const b = 0.045 + 0.002 * i; p.setXYZ(i * 2, s[i].x, s[i].y + b, s[i].z); p.setXYZ(i * 2 + 1, s[i].x + 0.02, s[i].y - b, s[i].z); }
    p.needsUpdate = true; this.schal.geometry.computeVertexNormals();
  }
}
