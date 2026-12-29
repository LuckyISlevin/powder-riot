// Strecken: Verlauf, Geländehöhe, Schanzen, Rails und Hindernisse. Reine Mathematik ohne Grafik.
// Achsen: z = Fahrtrichtung, y = oben, rechts = -x.
import { klemm, misch, glatt, zufall, rauschen, fbm } from './mathe.js';

// Abschnitt: [Art, Länge m, Gefälle, Kurvenstärke, Breite (halb), Extras]
export const STRECKEN = [
  {
    id: 'gluehkogel', name: 'Glühkogel', info: 'Alpenglühen, weite Hänge, eine gewaltige Schlussschanze.', stufe: 'Einsteiger',
    stimmung: 'abend', seed: 11, medaillen: [40000, 110000, 220000],
    abschnitte: [
      ['start', 130, 0.42, 0, 15], ['offen', 420, 0.36, 0.3, 21], ['wald', 420, 0.34, 0.42, 16],
      ['klippe', 120, 0.62, 0.1, 19], ['pipe', 420, 0.33, 0.22, 14], ['offen', 380, 0.38, 0.38, 22],
      ['park', 460, 0.35, 0.12, 19], ['gross', 260, 0.42, 0, 21], ['ziel', 220, 0.12, 0, 22],
    ],
  },
  {
    id: 'foehnspitz', name: 'Föhnspitz', info: 'Strahlender Tag, enge Waldschneisen, Stammrails ohne Ende.', stufe: 'Fortgeschritten',
    stimmung: 'tag', seed: 47, medaillen: [60000, 150000, 300000],
    abschnitte: [
      ['start', 120, 0.46, 0, 14], ['wald', 480, 0.38, 0.5, 14], ['schlucht', 380, 0.36, 0.45, 13],
      ['klippe', 110, 0.75, 0, 18], ['offen', 360, 0.4, 0.35, 22], ['wald', 380, 0.37, 0.5, 14],
      ['pipe', 460, 0.35, 0.3, 14], ['klippe', 110, 0.7, 0, 18], ['park', 420, 0.36, 0.15, 19],
      ['gross', 260, 0.44, 0, 21], ['ziel', 220, 0.12, 0, 22],
    ],
  },
  {
    id: 'polarhorn', name: 'Polarhorn', info: 'Polarlicht, blankes Eis und Neon-Loopings.', stufe: 'Wahnsinn',
    stimmung: 'nacht', seed: 83, medaillen: [80000, 190000, 380000],
    abschnitte: [
      ['start', 120, 0.5, 0, 14], ['park', 460, 0.38, 0.2, 18], ['schlucht', 440, 0.4, 0.5, 13],
      ['klippe', 120, 0.85, 0, 18], ['pipe', 460, 0.38, 0.35, 13], ['park', 520, 0.38, 0.22, 19],
      ['klippe', 120, 0.8, 0, 18], ['schlucht', 340, 0.4, 0.45, 13], ['gross', 280, 0.46, 0, 21], ['ziel', 220, 0.12, 0, 22],
    ],
  },
];

const ART = {
  start:    { rinne: 0, wand: 0.5, eis: 0, wald: 0.4 },
  offen:    { rinne: 0, wand: 0.22, eis: 0, wald: 0.25 },
  wald:     { rinne: 0, wand: 0.45, eis: 0, wald: 1 },
  klippe:   { rinne: 0, wand: 0.6, eis: 0, wald: 0.15 },
  pipe:     { rinne: 6.5, wand: 0.35, eis: 0.75, wald: 0.35 },
  schlucht: { rinne: 0, wand: 2.6, eis: 0.35, wald: 0.2 },
  park:     { rinne: 0, wand: 0.3, eis: 0, wald: 0.35 },
  gross:    { rinne: 0, wand: 0.4, eis: 0, wald: 0.3 },
  ziel:     { rinne: 0, wand: 0.5, eis: 0, wald: 0.5 },
};

const DZ = 4, VOR = 80, NACH = 700;

function weich(a, r) { // gleitender Mittelwert, zweimal für stetige Ableitung
  const n = a.length;
  for (let k = 0; k < 2; k++) {
    const s = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) s[i + 1] = s[i] + a[i];
    for (let i = 0; i < n; i++) { const l = Math.max(0, i - r), h = Math.min(n - 1, i + r); a[i] = (s[h + 1] - s[l]) / (h - l + 1); }
  }
  return a;
}
function lies(a, z) { // kubisch zwischen Stützstellen
  let f = klemm((z + VOR) / DZ, 1, a.length - 3.001); const i = f | 0; f -= i;
  const p = a[i - 1], q = a[i], r = a[i + 1], s = a[i + 2];
  return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)));
}

export class Strecke {
  constructor(def) {
    this.def = def;
    this.abschnitte = [];
    let z = 0;
    for (const [art, len, gef, kurve, breite] of def.abschnitte) { this.abschnitte.push({ art, z0: z, z1: z + len, gef, kurve, breite, ...ART[art] }); z += len; }
    this.laenge = z;
    this.ziel = this.abschnitte.at(-1).z0 + 60;
    const n = Math.ceil((z + VOR + NACH) / DZ) + 1;
    const T = (f) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = f(this.abschnitt(i * DZ - VOR), i * DZ - VOR); return a; };
    const gef = weich(T((s, zz) => (zz > this.laenge ? 0.03 : s.gef)), 4);
    const w = zufall(def.seed); const p1 = w() * 6, p2 = w() * 6;
    const kurve = weich(T((s, zz) => (zz > this.laenge ? 0 : s.kurve)), 8);
    this.t = {
      breite: weich(T((s) => s.breite), 7), rinne: weich(T((s) => s.rinne), 8), wand: weich(T((s) => s.wand), 8),
      eis: weich(T((s) => s.eis), 6), wald: weich(T((s) => s.wald), 4), y: new Float64Array(n), x: new Float64Array(n), lage: new Float64Array(n),
    };
    let y = 0, x = 0, vor = 0;
    for (let i = 0; i < n; i++) {
      const zz = i * DZ - VOR;
      const th = kurve[i] * (0.75 * Math.sin(zz / 52 + p1) + 0.5 * Math.sin(zz / 31 + p2));
      this.t.y[i] = y; this.t.x[i] = x;
      y -= gef[i] * DZ; x += Math.tan(th) * DZ;
      this.t.lage[i] = (th - vor) / DZ; vor = th;
    }
    weich(this.t.lage, 3);
    this.schanzen = []; this.rails = []; this.baeume = []; this.felsen = []; this.sterne = [];
    this._bauen(w);
    this._raster();
  }
  abschnitt(z) { for (const s of this.abschnitte) if (z < s.z1) return s; return this.abschnitte.at(-1); }
  cx(z) { return lies(this.t.x, z); }
  richtung(z) { return Math.atan((this.cx(z + 1.5) - this.cx(z - 1.5)) / 3); }
  breite(z) { return lies(this.t.breite, z); }
  eis(z) { return lies(this.t.eis, z); }

  gelaende(x, z) {
    const t = this.t, u = x - lies(t.x, z), a = Math.abs(u), w = lies(t.breite, z), e = a > w ? a - w : 0;
    let h = lies(t.y, z);
    // Überhöhte Kurven
    h += klemm(-lies(t.lage, z) * 26, -0.3, 0.3) * u / (1 + (e / 12) * (e / 12));
    h += 0.55 * rauschen(x * 0.055, z * 0.045) + 0.16 * rauschen(x * 0.17 + 9, z * 0.13);
    const r = lies(t.rinne, z);
    if (r > 0.01) { const k = a < w ? a / w : 1; h += r * k * k * k * k; }
    if (e > 0) {
      const s = lies(t.wand, z), hang = e < 9 ? 0.03 * e * e : 2.43 + 0.54 * (e - 9);
      const steil = hang * misch(1, s * 1.5, glatt(2, 16, e)), deckel = misch(90, 34, klemm(s - 0.7, 0, 1)); // Wände enden in einem Plateau
      h += deckel * (1 - Math.exp(-steil / deckel));
      h += glatt(3, 40, e) * (fbm(x * 0.021 + 31, z * 0.021, 3) * 15 + 2);
      if (e > 70) h += glatt(70, 380, e) * (Math.abs(fbm(x * 0.0055, z * 0.0055 + 7, 4)) * 150);
    }
    return h;
  }

  // Bodenpunkt samt Normale; hoehe = aktuelle Höhe des Fahrers, damit niemand seitlich in eine Schanze springt
  boden(x, z, out) {
    const e = 0.35, y = this.gelaende(x, z);
    let gx = (this.gelaende(x + e, z) - this.gelaende(x - e, z)) / (2 * e);
    let gz = (this.gelaende(x, z + e) - this.gelaende(x, z - e)) / (2 * e);
    out.y = y; out.schanze = null;
    const f = this.fach[Math.floor(z / 40)];
    if (f) for (const s of f.schanzen) {
      const dx = x - s.x, dz = z - s.z, l = dx * s.s + dz * s.c;
      if (l < 0 || l > s.len) continue;
      const q = dx * s.c - dz * s.s, qa = Math.abs(q);
      if (qa > s.b + 1.6) continue;
      const t = l / s.len, p = s.h * t ** 1.7, dp = 1.7 * s.h / s.len * t ** 0.7;
      const m = 1 - glatt(s.b, s.b + 1.6, qa);
      out.y += p * m; out.schanze = s; out.entlang = l;
      const dq = qa > s.b ? -p * 0.9 * Math.sign(q) : 0;
      gx += dp * m * s.s + dq * s.c; gz += dp * m * s.c - dq * s.s;
    }
    const n = 1 / Math.hypot(gx, 1, gz);
    out.nx = -gx * n; out.ny = n; out.nz = -gz * n;
    return out;
  }

  _schanze(z, u, len, h, b, art = 'schanze') {
    // zeigt dorthin, wo die Piste zur Landung verläuft
    const weit = len + 45 + h * 3, th = Math.atan2(this.cx(z + weit) + u * 0.3 - this.cx(z) - u, weit), s = { z, x: this.cx(z) + u, u, len, h, b, art, s: Math.sin(th), c: Math.cos(th) };
    this.schanzen.push(s);
    if (art !== 'klein') { // Faktor-Stern über der Flugbahn
      const d = len + 30 + h * 2;
      const x = s.x + s.s * d, zz = z + s.c * d;
      this.sterne.push({ x, z: zz, y: this.gelaende(x, zz) + h * 1.55 + 5.5, faktor: h > 6 ? 5 : h > 4 ? 3 : 2 });
    }
    return s;
  }

  // Rail als Punktfolge mit Oben-Vektor; art: stamm, neon, welle, looping
  _rail(z, u, len, hoehe, art) {
    const ende = z + len + 20, th = Math.atan2(this.cx(ende) + u * 0.6 - this.cx(z) - u, ende - z), sx = Math.sin(th), cz = Math.cos(th), x0 = this.cx(z) + u;
    const pkt = [], R = 8, mitte = len * 0.45;
    const y0 = this.gelaende(x0, z), y1 = this.gelaende(x0 + sx * len, z + cz * len);
    const basis = (s, seite) => {
      const x = x0 + sx * s + cz * seite, zz = z + cz * s - sx * seite, t = s / len;
      let y = Math.max(misch(y0, y1, t), this.gelaende(x, zz)) + 0.45 + (hoehe - 0.45) * glatt(0, 0.22, t);
      if (art === 'welle') y += 1.3 * Math.sin(t * Math.PI * 6) * glatt(0.1, 0.3, t);
      return [x, y, zz];
    };
    const plus = (p, up) => pkt.push({ x: p[0], y: p[1], z: p[2], ux: up[0], uy: up[1], uz: up[2] });
    for (let s = 0; s <= len; s += 1) {
      if (art === 'looping' && s > mitte && s - 1 <= mitte) {
        const p = basis(mitte, 0);
        for (let i = 1; i < 52; i++) {
          const a = (i / 52) * Math.PI * 2, f = Math.sin(a) * R, h = (1 - Math.cos(a)) * R, q = (a / (Math.PI * 2)) * 3.2;
          plus([p[0] + sx * f + cz * q, p[1] + h - f * 0.3 * (1 - i / 52), p[2] + cz * f - sx * q], [-Math.sin(a) * sx, Math.cos(a), -Math.sin(a) * cz]);
        }
      }
      plus(basis(s, art === 'looping' && s > mitte ? 3.2 : 0), [0, 1, 0]);
    }
    let l = 0; pkt[0].l = 0;
    for (let i = 1; i < pkt.length; i++) { const a = pkt[i - 1], b = pkt[i]; l += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); b.l = l; }
    const zs = pkt.map((p) => p.z);
    this.rails.push({ art, pkt, len: l, z0: Math.min(...zs), z1: Math.max(...zs), einstieg: art === 'looping' ? Math.floor(mitte) - 4 : pkt.length - 4 });
  }

  _bauen(w) {
    let seite = 1;
    const wechsel = () => (seite = -seite);
    for (const s of this.abschnitte) {
      const L = s.z1 - s.z0, b = s.breite;
      if (s.art === 'start') this._schanze(s.z0 + 88, 0, 11, 2.4, 5, 'klein');
      if (s.art === 'offen') for (let z = s.z0 + 60; z < s.z1 - 90; z += 135) {
        this._schanze(z, wechsel() * b * 0.38, 15, 4.2 + w() * 1.2, 4.2);
        this._schanze(z + 22, seite * -b * 0.45, 11, 2.6, 3.4, 'klein');
      }
      if (s.art === 'wald') for (let z = s.z0 + 40; z < s.z1 - 90; z += 120) {
        this._rail(z, wechsel() * b * 0.45, 38 + w() * 14, 1.6, 'stamm');
        this._schanze(z + 24, -seite * b * 0.42, 13, 3.6 + w(), 3.6);
      }
      if (s.art === 'klippe') this._schanze(s.z0 + 18, 0, 13, 3.4, b * 0.55);
      if (s.art === 'pipe') for (let z = s.z0 + 90; z < s.z1 - 100; z += 150) this._schanze(z, 0, 13, 3.6, 3.6);
      if (s.art === 'schlucht') for (let z = s.z0 + 60; z < s.z1 - 90; z += 125) {
        if (w() < 0.5) this._rail(z, wechsel() * b * 0.4, 44, 2.6, 'welle');
        this._schanze(z + 30, -seite * b * 0.35, 13, 3.8, 3.4);
      }
      if (s.art === 'park') {
        let k = 0;
        for (let z = s.z0 + 40; z < s.z1 - 100; z += 140, k++) {
          const sd = wechsel();
          this._rail(z, sd * b * 0.5, k % 2 ? 60 : 72, k % 2 ? 2.4 : 2.2, k % 2 ? 'welle' : 'looping');
          this._schanze(z + 20, -sd * b * 0.4, 15, 4.6 + w(), 4);
        }
      }
      if (s.art === 'gross') { this._schanze(s.z0 + 70, 0, 34, 11.5, 8, 'gross'); }
      // Bewuchs und Felsen
      const dichte = s.wald * L * 0.75;
      for (let i = 0; i < dichte; i++) {
        const z = s.z0 + w() * L, e = 3.5 + w() ** 1.7 * 75, sd = w() < 0.5 ? -1 : 1;
        const x = this.cx(z) + sd * (this.breite(z) + e);
        if (z < 8 && e < 12) continue;
        this.baeume.push({ x, z, g: 0.75 + w() * 0.75, d: w() * 6.28 });
      }
      if (s.art === 'offen') for (let z = s.z0 + 105; z < s.z1 - 60; z += 135) { // Bauminsel mitten in der Piste
        for (let i = 0; i < 3; i++) this.baeume.push({ x: this.cx(z) + (w() - 0.5) * 5, z: z + (w() - 0.5) * 9, g: 0.8 + w() * 0.4, d: w() * 6 });
      }
      for (let i = 0; i < L * 0.09; i++) {
        const z = s.z0 + w() * L, x = this.cx(z) + (w() < 0.5 ? -1 : 1) * (this.breite(z) + 5 + w() * 45);
        this.felsen.push({ x, z, g: 0.7 + w() * w() * 3.4, d: w() * 6.28 });
      }
    }
    // Nichts darf auf Schanzen, Rails oder in Landezonen stehen
    const frei = (o) => !this.schanzen.some((s) => { const dx = o.x - s.x, dz = o.z - s.z, l = dx * s.s + dz * s.c; return l > -14 && l < s.len + 75 && Math.abs(dx * s.c - dz * s.s) < s.b + 3.5; })
      && !this.rails.some((r) => o.z > r.z0 - 8 && o.z < r.z1 + 12 && Math.abs(r.pkt[0].x + (r.pkt.at(-1).x - r.pkt[0].x) * klemm((o.z - r.z0) / (r.z1 - r.z0), 0, 1) - o.x) < 4.5);
    this.baeume = this.baeume.filter(frei); this.felsen = this.felsen.filter(frei);
    for (const o of this.baeume) o.y = this.gelaende(o.x, o.z) - 0.25;
    for (const o of this.felsen) o.y = this.gelaende(o.x, o.z);
  }
  _raster() {
    this.fach = {};
    const f = (i) => (this.fach[i] ??= { schanzen: [], rails: [], hindernisse: [], sterne: [] });
    for (const s of this.schanzen) for (let i = Math.floor((s.z - 10) / 40); i <= Math.floor((s.z + s.len + 10) / 40); i++) f(i).schanzen.push(s);
    for (const r of this.rails) for (let i = Math.floor((r.z0 - 4) / 40); i <= Math.floor((r.z1 + 4) / 40); i++) f(i).rails.push(r);
    const h = (o, r, hoch) => { const e = { x: o.x, z: o.z, r, oben: o.y + hoch, o }; for (let i = Math.floor((o.z - 5) / 40); i <= Math.floor((o.z + 5) / 40); i++) f(i).hindernisse.push(e); };
    for (const o of this.baeume) h(o, 0.4 * o.g, 8 * o.g);
    for (const o of this.felsen) h(o, 0.85 * o.g, 0.8 * o.g);
    for (const o of this.sterne) f(Math.floor(o.z / 40)).sterne.push(o);
  }
}
