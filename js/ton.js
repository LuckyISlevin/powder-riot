// Klang: alles synthetisch per Web Audio. Bei weiten Sprüngen taucht die Musik weg, bei der Landung kommt sie zurück.
import { klemm } from './mathe.js';
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const STUECK = {
  abend: { bpm: 126, akkorde: [[45, 0], [41, 1], [48, 1], [43, 1]], bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0] },
  tag: { bpm: 134, akkorde: [[40, 0], [48, 1], [43, 1], [50, 1]], bass: [1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0] },
  nacht: { bpm: 140, akkorde: [[38, 0], [38, 0], [46, 1], [45, 0]], bass: [1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1] },
};
export class Ton {
  constructor() { this.an = true; this.stueck = STUECK.abend; }
  start() {
    if (this.k) { this.k.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const k = (this.k = new A());
    this.haupt = k.createGain(); this.haupt.gain.value = this.an ? 0.8 : 0; const ko = k.createDynamicsCompressor(); this.haupt.connect(ko).connect(k.destination);
    this.musik = k.createGain(); this.musik.gain.value = 0.42; this.filter = k.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 900; this.filter.Q.value = 2; this.musik.connect(this.filter).connect(this.haupt);
    const n = k.sampleRate * 2, b = (this.rauschen = k.createBuffer(1, n, k.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const dauer = (typ, f, q) => { const s = k.createBufferSource(); s.buffer = b; s.loop = true; const fi = k.createBiquadFilter(); fi.type = typ; fi.frequency.value = f; fi.Q.value = q; const g = k.createGain(); g.gain.value = 0; s.connect(fi).connect(g).connect(this.haupt); s.start(); return { f: fi.frequency, g: g.gain }; };
    this.wind = dauer('bandpass', 500, 0.7); this.kante = dauer('highpass', 2200, 0.5); this.rail = dauer('bandpass', 3100, 9); this.schub = dauer('lowpass', 420, 1);
    this.schrittNr = 0; this.naechster = k.currentTime + 0.1; this.takt = setInterval(() => this._takt(), 25);
  }
  schalte(an) { this.an = an; if (this.haupt) this.haupt.gain.setTargetAtTime(an ? 0.8 : 0, this.k.currentTime, 0.05); }
  waehle(art) { this.stueck = STUECK[art]; }
  _stimme(typ, f, t, dauer, laut, ziel = this.musik, f2 = 0, filter = 0) {
    const k = this.k, o = k.createOscillator(), g = k.createGain(); o.type = typ; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer);
    if (filter) { const fi = k.createBiquadFilter(); fi.type = 'lowpass'; fi.Q.value = 7; fi.frequency.setValueAtTime(filter, t); fi.frequency.exponentialRampToValueAtTime(filter * 0.2, t + dauer); o.connect(fi).connect(g); } else o.connect(g); g.connect(ziel); o.start(t); o.stop(t + dauer + 0.02);
  }
  _rausch(t, dauer, laut, typ, f, ziel = this.musik) { const k = this.k, s = k.createBufferSource(), fi = k.createBiquadFilter(), g = k.createGain(); s.buffer = this.rauschen; fi.type = typ; fi.frequency.value = f; g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer); s.connect(fi).connect(g).connect(ziel); s.start(t, Math.random()); s.stop(t + dauer + 0.02); }
  _takt() {
    const k = this.k; if (k.state !== 'running') return; if (this.naechster < k.currentTime - 0.3) this.naechster = k.currentTime + 0.05;
    while (this.naechster < k.currentTime + 0.12) {
      const t = this.naechster, n = this.schrittNr, s = n % 16, S = this.stueck, takt = (n / 16) | 0, [grund, dur] = S.akkorde[takt % 4], voll = this.aktiv, sech = 60 / S.bpm / 4;
      if (voll) { if (s === 0 || s === 10 || (s === 7 && takt % 2)) this._stimme('sine', 150, t, 0.22, 0.95, this.musik, 42); if (s === 4 || s === 12 || (s === 15 && takt % 4 === 3)) { this._rausch(t, 0.17, 0.5, 'highpass', 1500); this._stimme('triangle', 210, t, 0.1, 0.4, this.musik, 120); } if (s % 2 === 0) this._rausch(t, s % 4 === 2 ? 0.1 : 0.035, 0.17, 'highpass', 8000); }
      if (S.bass[s]) this._stimme('sawtooth', hz(grund - 12 + (s === 13 ? 12 : 0)), t, sech * 1.7, 0.36, this.musik, 0, voll ? 1300 : 600);
      const drei = [0, dur ? 4 : 3, 7, 12]; if (s === 0 || (voll && (s === 6 || s === 11))) for (const d of drei) this._stimme('sawtooth', hz(grund + 12 + d) * (1 + (d % 2 ? 0.004 : -0.003)), t, s ? 0.2 : 0.75, 0.07, this.musik, 0, 3200);
      if (this.lead) this._stimme('square', hz(grund + 24 + drei[(n * 3) % 4]), t, 0.11, 0.075, this.musik, 0, 5200); else if (voll && takt % 8 > 3 && s % 3 === 0) this._stimme('triangle', hz(grund + 24 + drei[(s / 3) % 4 | 0]), t, 0.25, 0.11);
      this.naechster += sech * (s % 2 ? 0.94 : 1.06); this.schrittNr++;
    }
  }
  fahrt(f, aktiv) {
    if (!this.k) return; const t = this.k.currentTime, z = (p, v, s = 0.08) => p.setTargetAtTime(v, t, s), v = f ? f.tempo : 0, boden = f && (f.modus === 'boden' || f.modus === 'ziel'), hoch = f && f.modus === 'luft' && f.luftZeit > 0.45 && f.bisBoden > 0.35;
    this.aktiv = aktiv; this.lead = aktiv && f && (f.vollgas || f.boostet); z(this.wind.g, aktiv ? klemm(v / 60, 0, 0.5) * (hoch ? 1.5 : 0.7) : 0.02); z(this.wind.f, 260 + v * 24); z(this.kante.g, boden ? klemm(0.015 + (f.rutsch || 0) * 0.035 + Math.abs(f.lehn) * 0.06, 0, 0.3) * klemm(v / 12, 0, 1) : 0, 0.04); z(this.rail.g, f && f.modus === 'rail' ? 0.4 : 0, 0.02); z(this.schub.g, f && f.boostet ? 0.55 : 0); z(this.filter.frequency, hoch ? 420 : aktiv ? 16000 : 1100, hoch ? 0.12 : 0.05);
  }
  effekt(art, x = 1) {
    if (!this.k || this.k.state !== 'running') return; const t = this.k.currentTime, h = this.haupt;
    if (art === 'sprung') this._stimme('sine', 180, t, 0.22, 0.3, h, 480); if (art === 'landung') { this._rausch(t, 0.3, klemm(x * 0.035, 0.05, 0.6), 'lowpass', 700, h); this._stimme('sine', 95, t, 0.2, klemm(x * 0.03, 0, 0.6), h, 38); }
    if (art === 'griff') this._stimme('square', 520, t, 0.07, 0.07, h, 780); if (art === 'ueber') { [0, 4, 7, 12, 16].forEach((n, i) => this._stimme('sawtooth', hz(60 + n), t + i * 0.045, 0.32, 0.13, h, 0, 5200)); this._rausch(t, 0.6, 0.2, 'highpass', 3000, h); }
    if (art === 'trick') [0, 7, 12].forEach((n, i) => this._stimme('triangle', hz(72 + n), t + i * 0.055, 0.2, 0.16, h)); if (art === 'stern') [0, 5, 12, 17].forEach((n, i) => this._stimme('sine', hz(79 + n), t + i * 0.05, 0.3, 0.16, h));
    if (art === 'sturz') { this._rausch(t, 0.5, 0.6, 'lowpass', 900, h); this._stimme('sawtooth', 240, t, 0.55, 0.16, h, 45, 900); } if (art === 'jubel') this._rausch(t, 1.6, 0.13, 'bandpass', 1300, h); if (art === 'piep') this._stimme('square', x > 1 ? 1040 : 520, t, x > 1 ? 0.5 : 0.16, 0.13, h); if (art === 'klick') this._stimme('triangle', 700, t, 0.06, 0.12, h, 900);
    if (art === 'vollgas') for (let i = 0; i < 12; i++) this._stimme('square', hz(60 + [0, 4, 7, 12][i % 4] + 12 * ((i / 4) | 0)), t + i * 0.06, 0.22, 0.11, h, 0, 6000);
  }
}
