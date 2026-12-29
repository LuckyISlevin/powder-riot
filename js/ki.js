// Gegner: gleiche Physik wie der Spieler, nur die Eingaben kommen von hier.
import { klemm, winkel, zufall } from './mathe.js';

export class KI {
  constructor(fahrer, koennen, seed) { this.f = fahrer; this.k = koennen; this.w = zufall(seed); this.spur = (this.w() - 0.5) * 1.2; this.bis = 0; this.plan = null; }
  denke() {
    const f = this.f, e = f.ein, s = f.strecke, z = f.pos.z, tempo = f.tempo;
    if (f.modus === 'luft') {
      if (!this.plan) this.plan = this.waehle(f.bisBoden);
      const p = this.plan, rest = f.bisBoden;
      e.x = p.x && rest > p.stopp ? p.x : 0; e.y = p.y && rest > p.stopp + 0.15 ? p.y : 0;
      e.griff = p.griff && f.luftZeit > 0.3 && rest > 0.5; e.boost = p.ueber && f.luftZeit > 0.25 && rest > 0.8; e.sprung = false; return;
    }
    this.plan = null; e.griff = false;
    if (f.modus === 'rail') { e.x = 0; e.y = 0; e.sprung = false; e.boost = false; return; }
    if (z > this.bis) { this.bis = z + 60 + this.w() * 80; this.spur = (this.w() - 0.5) * 1.3; this.ziel = null;
      // nächste Schanze oder Rail ansteuern
      let nah = null; for (const k of s.schanzen) if (k.z > z + 18 && k.z < z + 110 && (!nah || this.w() < 0.5)) nah = k;
      if (nah && this.w() < 0.5 + 0.5 * this.k) { this.ziel = nah; this.bis = nah.z + nah.len + 3; } }
    const vor = z + 9 + tempo * 0.55; let zx = s.cx(vor) + this.spur * s.breite(vor) * 0.55;
    if (this.ziel && vor < this.ziel.z + this.ziel.len + 25) zx = this.ziel.x + this.ziel.s / this.ziel.c * (vor - this.ziel.z);
    // Hindernissen ausweichen
    for (let i = 0; i < 2; i++) for (const h of s.fach[Math.floor(z / 40) + i]?.hindernisse || []) {
      const dz = h.z - z; if (dz < 1 || dz > 32) continue;
      const q = h.x - (f.pos.x + (f.vel.x / Math.max(f.vel.z, 4)) * dz); if (Math.abs(q) < 3) zx -= (q < 0 ? -1 : 1) * 5;
    }
    const soll = Math.atan2(zx - f.pos.x, vor - z);
    e.x = klemm(-winkel(soll - f.gier) * 3.2, -1, 1); e.y = Math.abs(e.x) < 0.3 ? 0.8 * this.k : 0;
    const b = f.b; e.sprung = !!(b.schanze && b.entlang > b.schanze.len * 0.25 && b.entlang < b.schanze.len - tempo * 0.02);
    e.boost = f.meter > 0.35 && Math.abs(e.x) < 0.4 && f.ueberZeit <= 0 && this.k > 0.35;
  }
  waehle(t) {
    const w = this.w; if (t < 0.9) return {};
    const r = w();
    return { x: r < 0.65 ? (w() < 0.5 ? -1 : 1) : 0, y: r > 0.45 && t > 1.5 ? (w() < 0.6 ? -1 : 1) : 0, stopp: 0.75, griff: w() < 0.7, ueber: this.f.ueberZeit > 0 && t > 1.4 };
  }
}
