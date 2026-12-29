// Fahrphysik mit festem Zeitschritt (120 Hz). Läuft auch ohne Browser, siehe tests/.
import { Quaternion, Vector3 } from 'three';
import { klemm, misch, daempf, winkel } from './mathe.js';
import { bewerte, richtungswahl, UEBER, UEBER_WAHL, WORT } from './tricks.js';

export const DT = 1 / 120;
const G = 12.5, G_LUFT = 11.5, Y = new Vector3(0, 1, 0);
const _q = new Quaternion(), _v = new Vector3(), _a = new Vector3();
export const leereEingabe = () => ({ x: 0, y: 0, sprung: false, boost: false, griff: false });

export class Fahrer {
  constructor(strecke, werte = {}) {
    this.strecke = strecke;
    this.werte = { tempo: 1, trick: 1, boost: 1, ...werte };
    this.pos = new Vector3(); this.vel = new Vector3(); this.oben = new Vector3(0, 1, 0);
    this.ein = leereEingabe(); this.alt = leereEingabe();
    this.ereignisse = [];
    this.b = { y: 0, nx: 0, ny: 1, nz: 0, schanze: null };
    this.tempofaktor = 1;
    this.setze(0, 6);
    this.punkte = 0; this.meter = 0.25; this.buchstaben = 0; this.ueberZeit = 0; this.vollgas = false;
    this.kombo = 0; this.komboZeit = 0; this.gesehen = {}; this.stuerze = 0; this.maxTempo = 0; this.besterTrick = null; this.laengsterFlug = 0;
    this.modus = 'start'; this.zeit = 0;
  }
  melde(art, daten = {}) { this.ereignisse.push({ art, ...daten }); }
  setze(u, z) {
    const s = this.strecke; this.pos.set(s.cx(z) + u, 0, z);
    s.boden(this.pos.x, z, this.b); this.pos.y = this.b.y;
    this.vel.set(0, 0, 0); this.oben.set(this.b.nx, this.b.ny, this.b.nz);
    this.gier = s.richtung(z); this.gierV = 0; this.lehn = 0; this.salto = 0; this.saltoV = 0;
    this.achse = new Vector3(1, 0, 0); this.switch = false; this.hocke = 0; this.feder = 0; this.federV = 0;
    this.boostet = false; this.griff = null; this.ueber = null; this.rail = null; this.railSperre = 0; this.kante = 0; this.luftZeit = 0; this.bisBoden = 9; this.unverwundbar = 1.2;
    this.flug = null;
  }
  get tempo() { return this.vel.length(); }
  get fortschritt() { return this.pos.z; }

  schritt() {
    const dt = DT, e = this.ein;
    this.zeit += this.modus === 'start' || this.modus === 'ziel' ? 0 : dt;
    this.gedrueckt = { sprung: e.sprung && !this.alt.sprung, boost: e.boost && !this.alt.boost, griff: e.griff && !this.alt.griff };
    this.losgelassen = !e.sprung && this.alt.sprung;
    if (this.railSperre > 0) this.railSperre -= dt;
    if (this.unverwundbar > 0) this.unverwundbar -= dt;
    if (this.komboZeit > 0 && this.modus !== 'luft' && this.modus !== 'rail') { this.komboZeit -= dt; if (this.komboZeit <= 0) this.kombo = 0; }
    if (this.ueberZeit > 0 && !this.vollgas) { this.ueberZeit -= dt; if (this.ueberZeit <= 0) this.melde('ueberEnde'); }
    if (this.modus === 'boden' || this.modus === 'ziel') this._boden(dt);
    else if (this.modus === 'luft') this._luft(dt);
    else if (this.modus === 'rail') this._rail(dt);
    else if (this.modus === 'sturz') this._sturz(dt);
    // Beine federn
    this.federV += (-this.feder * 190 - this.federV * 17) * dt; this.feder = klemm(this.feder + this.federV * dt, -0.2, 0.75);
    if (this.modus !== 'start' && this.modus !== 'sturz') {
      this._umgebung();
      const t = this.tempo; if (t > this.maxTempo) this.maxTempo = t;
      if (this.modus !== 'ziel' && this.pos.z > this.strecke.ziel) { this.modus = this.modus === 'boden' ? 'ziel' : this.modus; if (!this.fertig) { this.fertig = true; this.zielzeit = this.zeit; this.melde('ziel'); } }
    }
    Object.assign(this.alt, e);
  }

  _boden(dt) {
    const e = this.ein, v = this.vel, b = this.b, s = this.strecke, imZiel = this.modus === 'ziel';
    const tempo = v.length(), u = this.pos.x - s.cx(this.pos.z), w = s.breite(this.pos.z), eis = s.eis(this.pos.z);
    const tief = klemm((Math.abs(u) - w - 2) / 6, 0, 1);
    const x = imZiel ? 0 : e.x, brems = imZiel ? 1 : Math.max(0, -e.y), tuck = imZiel ? 0 : Math.max(0, e.y);
    if (!imZiel && e.sprung) this.hocke = Math.min(1, this.hocke + dt * 2.2);
    // Lenken: je schneller, desto weiter der Bogen
    const rate = (2.5 / (1 + tempo * 0.026)) * (1 - 0.35 * tuck) * (1 + 0.45 * brems) * (1 - 0.25 * this.hocke) * (1 - 0.25 * eis);
    this.gierV = daempf(this.gierV, -x * rate, 9, dt); this.gier += this.gierV * dt;
    const zielLehn = klemm(Math.atan((-this.gierV * tempo) / G) * 0.85, -0.95, 0.95);
    this.lehn = daempf(this.lehn, zielLehn, 9, dt);
    // Bretttrichtung auf der Oberfläche
    const n = _a.set(b.nx, b.ny, b.nz);
    const f = _v.set(Math.sin(this.gier), 0, Math.cos(this.gier)); f.addScaledVector(n, -f.dot(n)).normalize();
    // Kantengriff: Quertempo wird abgebaut, ein Teil davon in Vortrieb umgesetzt
    const vn = v.dot(n), vf = v.dot(f);
    let qx = v.x - f.x * vf - n.x * vn, qy = v.y - f.y * vf - n.y * vn, qz = v.z - f.z * vf - n.z * vn;
    const q0 = Math.hypot(qx, qy, qz), k = Math.exp(-misch(misch(6.5, 2.4, eis), 3.4, tief) * dt);
    let vor = vf + q0 * (1 - k) * 0.6; this.rutsch = q0;
    if (imZiel) vor = daempf(vor, 0, 0.9, dt);
    // Luft- und Gleitwiderstand
    let kw = 0.0056 * (1 - 0.2 * tuck) * (1 + 1.6 * tief) / (this.werte.tempo * this.tempofaktor) ** 2, a = -0.035 * G * (1 + 2 * tief) - brems * 9;
    this.boostet = !imZiel && e.boost && (this.meter > 0.01 || this.vollgas);
    if (this.boostet) { a += 7.5; kw *= 0.92; if (!this.vollgas) this.meter = Math.max(0, this.meter - dt * 0.2 / this.werte.boost); }
    if (vor < 8 && !imZiel) a += 7 * (1 - vor / 8) * (brems > 0.5 ? 0.35 : 1);
    vor = Math.max(imZiel ? 0 : 0.2, vor + (a - kw * vor * vor) * dt);
    v.set(f.x * vor + qx * k + n.x * vn, f.y * vor + qy * k + n.y * vn, f.z * vor + qz * k + n.z * vn);
    v.y -= G * dt;
    this.pos.addScaledVector(v, dt);
    // Kontakt
    const schanzeVor = b.schanze;
    s.boden(this.pos.x, this.pos.z, b);
    const luecke = this.pos.y - b.y;
    if (luecke <= 0) {
      const t0 = v.length(), m = v.x * b.nx + v.y * b.ny + v.z * b.nz;
      if (m < 0) { v.x -= b.nx * m; v.y -= b.ny * m; v.z -= b.nz * m; if (m > -9) v.setLength(misch(v.length(), t0, 0.85)); this.federV += Math.min(6, -m * 0.5); }
      this.pos.y = b.y; this.kante = 0;
    } else this.kante += dt;
    this.oben.set(daempf(this.oben.x, b.nx, 16, dt), daempf(this.oben.y, b.ny, 16, dt), daempf(this.oben.z, b.nz, 16, dt)).normalize();
    this._randhilfe(u, w, dt);
    if (imZiel) return;
    if (this.losgelassen) return this._absprung(schanzeVor ? 1.1 : 1);
    if (luecke > (schanzeVor && !b.schanze ? 0.12 : 0.4)) this._abheben(false);
  }

  _randhilfe(u, w, dt) { // weit draußen: sanft zurück, ganz draußen: umsetzen
    const a = Math.abs(u);
    if (a > w + 14) this.vel.x -= Math.sign(u) * (a - w - 14) * 1.3 * dt;
    if (a > w + 42) this._umsetzen();
  }
  _absprung(faktor) {
    const j = (4.2 + 5.2 * this.hocke) * faktor;
    this.vel.y += j; this.vel.addScaledVector(this.oben, 0.6);
    this._abheben(true); this.melde('sprung', { kraft: this.hocke });
    // Vorspannen: schon beim Absprung gehaltene Richtung gibt Drehimpuls
    this.gierV = -this.ein.x * 7.5 * (0.4 + 0.6 * this.hocke) * this.werte.trick; this.saltoV = this.ein.y * 5 * (0.3 + 0.7 * this.hocke) * this.werte.trick;
    this.hocke = 0;
  }
  _abheben(aktiv) {
    this.modus = 'luft'; this.luftZeit = 0; this.kante = 0; this.takt = 0; this.gesprungen = aktiv;
    this.boostet = false;
    if (!aktiv) this.gierV *= 0.2;
    this.gier0 = this.gier; this.salto = 0; if (!aktiv) this.saltoV = 0;
    const h = Math.atan2(this.vel.x, this.vel.z);
    this.achse.set(Math.cos(h), 0, -Math.sin(h));
    this.flug = { dreh: 0, salto: 0, griffe: [], ueber: [], zeit: 0, switchStart: this.switch, faktor: 1 };
    this._vorhersage();
  }
  _vorhersage() { // Wann und auf welchem Untergrund kommt der Boden?
    const p = this.pos, v = this.vel; let t = 0;
    for (; t < 9; t += 0.08) if (p.y + v.y * t - 0.5 * G_LUFT * t * t < this.strecke.gelaende(p.x + v.x * t, p.z + v.z * t)) break;
    this.bisBoden = t;
  }

  _luft(dt) {
    const e = this.ein, v = this.vel, f = this.flug;
    this.luftZeit += dt; f.zeit += dt; this.lehn = daempf(this.lehn, 0, 5, dt);
    if (this.losgelassen && !this.gesprungen && this.luftZeit < 0.22) { const h = this.hocke; this.vel.y += 4 + 4.8 * h; this.gesprungen = true; this.hocke = 0; this.melde('sprung', { kraft: h }); this.gierV = -e.x * 6; this.saltoV = e.y * 4; this._vorhersage(); }
    if (this.luftZeit > 0.22) this.hocke = daempf(this.hocke, 0, 6, dt);
    if (--this.takt <= 0) { this.takt = 6; this._vorhersage(); }
    const rest = this.bisBoden;
    // Tricks auslösen
    if (this.gedrueckt.griff && !this.ueber) { const art = richtungswahl(e.x, e.y); this.griff = { art, dauer: 0 }; f.griffe.push(this.griff); this.melde('griff', { name: art }); }
    if (this.griff) { if (e.griff && rest > 0.12) this.griff.dauer += dt; else this.griff = null; }
    if (this.gedrueckt.boost && !this.ueber && (this.ueberZeit > 0 || this.vollgas)) {
      if (rest > 0.75) {
        const wahl = UEBER_WAHL[richtungswahl(e.x, e.y)], art = f.ueber.includes(wahl[0]) || (this.letzterUeber === wahl[0]) ? wahl[1] : wahl[0];
        this.ueber = { art, name: UEBER[art].name, t: 0, dauer: klemm(rest - 0.3, 0.55, 1.7) }; this.griff = null; this.letzterUeber = art; this.melde('ueber', { art, name: UEBER[art].name });
      } else this.melde('zuTief');
    }
    if (this.ueber) {
      this.ueber.t += dt / this.ueber.dauer;
      if (this.ueber.t >= 1) { f.ueber.push(this.ueber.art); this.ueber = null; }
    }
    // Drehimpuls: enger Körper (Griff) dreht schneller
    const eng = (this.griff ? 1.22 : 1) * this.werte.trick, darf = this.luftZeit > 0.1 && rest > 0.12;
    const gx = Math.abs(e.x) > 0.3 && darf, gy = Math.abs(e.y) > 0.3 && darf;
    if (gx) this.gierV += klemm(-e.x * 8.2 * eng - this.gierV, -26 * dt, 26 * dt);
    if (gy) this.saltoV += klemm(e.y * 6.6 * eng - this.saltoV, -22 * dt, 22 * dt);
    // Landehilfe: ohne Eingabe auf die nächste saubere Lage ausrichten
    const fahrt = Math.atan2(v.x, v.z);
    if (!gx) {
      const fehler = this.gier - fahrt, ziel = Math.round((fehler + this.gierV * Math.min(rest, 0.25)) / Math.PI) * Math.PI;
      if (rest < 0.95) this.gierV = daempf(this.gierV, klemm((ziel - fehler) / Math.max(rest * 0.45, 0.07), -11, 11), 16, dt); else this.gierV *= 1 - 0.5 * dt;
    }
    if (!gy) {
      const ziel = Math.round((this.salto + this.saltoV * Math.min(rest, 0.25)) / (2 * Math.PI)) * 2 * Math.PI;
      if (rest < 1.05) this.saltoV = daempf(this.saltoV, klemm((ziel - this.salto) / Math.max(rest * 0.45, 0.07), -8.5, 8.5), 16, dt); else this.saltoV *= 1 - 0.4 * dt;
    }
    this.gier += this.gierV * dt; this.salto += this.saltoV * dt; f.dreh += this.gierV * dt; f.salto += this.saltoV * dt;
    // Flugbahn, etwas Luftlenkung
    v.y -= G_LUFT * dt; v.multiplyScalar(1 - 0.0022 * v.length() * dt);
    if (this.gesprungen || this.luftZeit > 0.3) { const l = -e.x * 2.2 * dt; v.x += Math.cos(fahrt) * l; v.z -= Math.sin(fahrt) * l; }
    this.pos.addScaledVector(v, dt);
    const b = this.strecke.boden(this.pos.x, this.pos.z, this.b), t = klemm(1 - rest / 0.7, 0, 1);
    _v.set(b.nx * t, 1 - t + b.ny * t, b.nz * t).normalize(); this.oben.lerp(_v, 1 - Math.exp(-6 * dt)).normalize();
    this._randhilfe(this.pos.x - this.strecke.cx(this.pos.z), this.strecke.breite(this.pos.z), dt);
    if (this.modus === 'luft' && this.pos.y <= b.y) this._landen();
  }

  lage(q) { // Ausrichtung des Bretts in der Welt
    q.setFromUnitVectors(Y, this.oben);
    if (this.salto) q.premultiply(_q.setFromAxisAngle(this.achse, this.salto));
    q.multiply(_q.setFromAxisAngle(Y, this.gier + (this.railDreh || 0)));
    if (this.lehn) q.multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), this.lehn));
    if (this.switch) q.multiply(_q.setFromAxisAngle(Y, Math.PI));
    return q;
  }

  _landen() {
    const v = this.vel, b = this.b, f = this.flug, n = _a.set(b.nx, b.ny, b.nz);
    this.pos.y = b.y;
    const oben = _v.copy(this.oben); if (this.salto) oben.applyAxisAngle(this.achse, this.salto);
    const kipp = oben.angleTo(n), wucht = -v.dot(n), fahrt = Math.atan2(v.x, v.z);
    const roh = this.gier - fahrt, halb = Math.round(roh / Math.PI), quer = Math.abs(roh - halb * Math.PI);
    const kurz = f.zeit < 0.45;
    if (!kurz && (kipp > 1.05 || quer > 1.05 || wucht > 34)) return this._stuerzen(kipp > 1.05 ? 'Kopf voraus' : quer > 1.05 ? 'Verkantet' : 'Zu hart');
    const wackel = !kurz && (kipp > 0.6 || quer > 0.6);
    const t0 = v.length(); v.addScaledVector(n, wucht > 0 ? wucht : 0);
    v.setLength(misch(v.length(), t0, 0.35) * (wackel ? 0.8 : 1));
    if (halb % 2) this.switch = !this.switch;
    this.gier = fahrt; this.gierV = 0; this.salto = 0; this.saltoV = 0; this.griff = null; this.ueber = null;
    this.feder = Math.max(this.feder, 0); this.federV += klemm(wucht * 0.55, 0, 11); this.modus = 'boden'; this.oben.copy(n);
    if (this.ein.sprung) this.hocke = 0.15; else this.hocke = 0;
    this.melde('landung', { wucht, wackel, luft: f.zeit });
    if (f.zeit > this.laengsterFlug) this.laengsterFlug = f.zeit;
    this._werten(f, wackel, !wackel && quer < 0.16 && kipp < 0.25);
    this.flug = null;
  }

  _werten(f, wackel, perfekt) {
    const t = bewerte(f); if (!t.punkte || !t.name) return;
    const mal = (this.gesehen[t.kennung] = (this.gesehen[t.kennung] || 0) + 1);
    this.kombo++; this.komboZeit = 3.5;
    const faktor = Math.min(8, 1 + (this.kombo - 1) * 0.5) * f.faktor;
    let p = t.punkte * faktor * Math.max(0.3, 1 - (mal - 1) * 0.25) * (wackel ? 0.5 : perfekt ? 1.2 : 1);
    p = Math.round(p / 10) * 10; this.punkte += p;
    if (!this.besterTrick || p > this.besterTrick.punkte) this.besterTrick = { name: t.name, punkte: p };
    this._tanken(p);
    this.melde('trick', { name: t.name, punkte: p, faktor, wackel, perfekt, ueber: f.ueber.length });
    for (let i = 0; i < f.ueber.length; i++) if (this.buchstaben < WORT.length) {
      this.buchstaben++; this.melde('buchstabe', { n: this.buchstaben });
      if (this.buchstaben === WORT.length) { this.vollgas = true; this.meter = 1; this.melde('vollgas'); }
    }
  }
  _tanken(p) {
    const vor = this.meter; this.meter = Math.min(1, this.meter + (p / 11000) * this.werte.boost);
    if (this.meter >= 1) { const neu = this.ueberZeit <= 0; this.ueberZeit = 22; if (neu && vor < 1) this.melde('ueberBereit'); }
  }

  // --- Rails ---
  _railSuche() {
    if (this.railSperre > 0) return;
    const p = this.pos, f = this.strecke.fach[Math.floor(p.z / 40)]; if (!f) return;
    for (const r of f.rails) {
      if (p.z < r.z0 - 1 || p.z > r.z1) continue;
      for (let i = 0; i < r.einstieg; i++) {
        const q = r.pkt[i]; if (Math.abs(q.z - p.z) > 0.8 || Math.abs(q.x - p.x) > 1.35) continue;
        const dy = p.y - q.y; if (dy < -0.9 || dy > 0.7 || (this.modus === 'luft' && this.vel.y > 3 + q.y - r.pkt[0].y && dy > 0.2)) continue;
        if (this.modus === 'luft' && this.flug && this.flug.zeit > 0.45) this._werten(this.flug, false, false);
        if (Math.round((this.gier - Math.atan2(this.vel.x, this.vel.z)) / Math.PI) % 2) this.switch = !this.switch;
        this.modus = 'rail'; this.rail = { r, i, l: q.l, v: Math.max(15, Math.hypot(this.vel.x, this.vel.z)), zeit: 0 };
        this.flug = null; this.griff = null; this.ueber = null; this.salto = 0; this.saltoV = 0; this.lehn = 0; this.railDreh = 0; this.kombo++; this.komboZeit = 3.5;
        this.melde('railAn', { railart: r.art }); return;
      }
    }
  }
  _rail(dt) {
    const R = this.rail, r = R.r, e = this.ein; R.zeit += dt;
    this.boostet = e.boost && (this.meter > 0.01 || this.vollgas);
    if (this.boostet) { R.v = Math.min(48, R.v + 9 * dt); if (!this.vollgas) this.meter = Math.max(0, this.meter - dt * 0.2); }
    R.v = Math.max(14, R.v + (1.2 - 0.0022 * R.v * R.v) * dt); R.l += R.v * dt;
    while (R.i < r.pkt.length - 2 && r.pkt[R.i + 1].l < R.l) R.i++;
    const a = r.pkt[R.i], b = r.pkt[R.i + 1], t = klemm((R.l - a.l) / (b.l - a.l), 0, 1);
    this.pos.set(misch(a.x, b.x, t), misch(a.y, b.y, t) + 0.1, misch(a.z, b.z, t));
    this.vel.set(b.x - a.x, b.y - a.y, b.z - a.z).setLength(R.v);
    this.oben.set(misch(a.ux, b.ux, t), misch(a.uy, b.uy, t), misch(a.uz, b.uz, t)).normalize();
    // Orientierung: im Looping zählt die feste Railrichtung
    this.gier = Math.atan2(r.pkt.at(-1).x - r.pkt[0].x, r.pkt.at(-1).z - r.pkt[0].z);
    this.railDreh = daempf(this.railDreh || 0, -e.x * 1.5, 9, dt); // Boardslide
    if (e.sprung) this.hocke = Math.min(1, this.hocke + dt * 2.6);
    R.punkte = Math.round((R.zeit * 260 + (r.art === 'looping' && R.i > r.pkt.length * 0.75 ? 1500 : 0)) / 10) * 10;
    if (this.losgelassen || R.l >= r.len - 0.2) {
      const faktor = Math.min(8, 1 + (this.kombo - 1) * 0.5), p = Math.round(R.punkte * faktor / 10) * 10, voll = r.art === 'looping' && R.i > r.pkt.length * 0.75;
      this.punkte += p; this._tanken(p); this.komboZeit = 3.5;
      this.melde('railAb', { name: voll ? 'Neon-Looping' : { stamm: 'Stamm-Rail', neon: 'Neon-Rail', welle: 'Wellen-Rail', looping: 'Neon-Rail' }[r.art], punkte: p, faktor });
      this.railSperre = 0.7; this.rail = null; this.gier += this.railDreh * 0.3; this.railDreh = 0;
      if (this.losgelassen) this._absprung(1.05); else { this.vel.y += 2.2; this._abheben(true); this.gierV = 0; }
    }
  }

  // --- Sturz ---
  _stuerzen(grund) {
    if (this.unverwundbar > 0 && this.modus === 'boden') return;
    this.modus = 'sturz'; this.sturzZeit = 0; this.stuerze++; this.kombo = 0; this.griff = null; this.ueber = null; this.flug = null; this.rail = null; this.boostet = false; this.railDreh = 0;
    if (!this.vollgas) { this.meter = Math.max(0, this.meter - 0.25); this.ueberZeit = 0; }
    this.melde('sturz', { grund });
  }
  _sturz(dt) {
    this.sturzZeit += dt; const v = this.vel, b = this.b;
    v.y -= G * dt; this.pos.addScaledVector(v, dt); this.strecke.boden(this.pos.x, this.pos.z, b);
    if (this.pos.y < b.y) { const m = v.x * b.nx + v.y * b.ny + v.z * b.nz; this.pos.y = b.y; if (m < 0) { v.x -= b.nx * m * 1.25; v.y -= b.ny * m * 1.25; v.z -= b.nz * m * 1.25; } v.multiplyScalar(1 - 1.5 * dt); }
    if (this.sturzZeit > 1.9) this._umsetzen();
  }
  _umsetzen() {
    const s = this.strecke; let z = klemm(this.pos.z, 6, s.laenge); const w = s.breite(z);
    let u = klemm(this.pos.x - s.cx(z), -w * 0.6, w * 0.6);
    // nicht im Baum und nicht unter einer Schanze aufstehen
    for (let i = 0; i < 12 && (s.fach[Math.floor(z / 40)]?.hindernisse.some((h) => Math.hypot(h.x - s.cx(z) - u, h.z - z) < 4) || s.boden(s.cx(z) + u, z, this.b).schanze); i++) { z += 3; u *= 0.8; }
    this.setze(u, z); this.modus = 'boden';
    this.vel.set(Math.sin(this.gier), 0, Math.cos(this.gier)).multiplyScalar(11); this.melde('umgesetzt');
  }

  _umgebung() {
    const p = this.pos;
    if (this.modus !== 'rail' && !this.fertig) this._railSuche();
    const f = this.strecke.fach[Math.floor(p.z / 40)]; if (!f) return;
    if (this.modus !== 'rail') for (const h of f.hindernisse) {
      const dx = p.x - h.x, dz = p.z - h.z, r = h.r + 0.4; if (dx * dx + dz * dz > r * r || p.y > h.oben) continue;
      const d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, m = this.vel.x * nx + this.vel.z * nz;
      p.x = h.x + nx * r; p.z = h.z + nz * r;
      if (m < 0) { this.vel.x -= nx * m * 1.5; this.vel.z -= nz * m * 1.5; if (m < -11 && this.unverwundbar <= 0) { this.melde('aufprall'); this._stuerzen('Baum geküsst'); } else { this.gier = Math.atan2(this.vel.x, this.vel.z); this.melde('streifen'); } }
    }
    if (this.modus === 'luft') for (const s of f.sterne) if (!(this.sterneWeg ??= new Set()).has(s) && Math.hypot(p.x - s.x, p.y + 1 - s.y, p.z - s.z) < 4.2) {
      this.sterneWeg.add(s); this.flug.faktor *= s.faktor; this.melde('stern', { faktor: s.faktor, stern: s });
    }
  }
}

// Rempeln zwischen Fahrern
export function rempeln(liste) {
  for (let i = 0; i < liste.length; i++) for (let j = i + 1; j < liste.length; j++) {
    const a = liste[i], b = liste[j]; if (a.modus !== 'boden' || b.modus !== 'boden' || a.unverwundbar > 0 || b.unverwundbar > 0) continue;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 1.15 || Math.abs(a.pos.y - b.pos.y) > 1.4) continue;
    const nx = d ? dx / d : 1, nz = d ? dz / d : 0, t = (1.15 - d) / 2;
    a.pos.x -= nx * t; a.pos.z -= nz * t; b.pos.x += nx * t; b.pos.z += nz * t;
    const m = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
    if (m < 0) { a.vel.x += nx * m * 0.8; a.vel.z += nz * m * 0.8; b.vel.x -= nx * m * 0.8; b.vel.z -= nz * m * 0.8; }
    if (a.boostet !== b.boostet) { const [s, o] = a.boostet ? [a, b] : [b, a]; o._stuerzen('Weggerempelt'); s._tanken(1200); s.melde('rempler', { opfer: o }); } else { a.melde('streifen'); b.unverwundbar = a.unverwundbar = 0.4; }
  }
}
