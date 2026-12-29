// Ablauf, Kamera, Anzeige und Hauptschleife
import * as THREE from 'three';
import { klemm, misch, daempf } from './mathe.js';
import { STRECKEN, Strecke } from './strecke.js';
import { Fahrer, DT, leereEingabe, rempeln } from './physik.js';
import { KI } from './ki.js';
import { Figur, FAHRER } from './figur.js';
import { STIMMUNG, backeHimmel, setzeNebel } from './himmel.js';
import { Welt } from './welt.js';
import { Partikel, Spur, Schneefall, Bild } from './effekte.js';
import { Ton } from './ton.js';
import { Eingabe } from './eingabe.js';

const $ = (s) => document.querySelector(s), param = new URLSearchParams(location.search);
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches, V = THREE.Vector3;
const speicher = { lies: (k, d) => { try { return JSON.parse(localStorage.getItem('powder-riot.' + k)) ?? d; } catch { return d; } }, setze: (k, v) => { try { localStorage.setItem('powder-riot.' + k, JSON.stringify(v)); } catch { /* privater Modus */ } } };
const zahl = (n) => Math.round(n).toLocaleString('de-DE'), uhr = (t) => `${(t / 60) | 0}:${String(Math.floor(t % 60)).padStart(2, '0')},${Math.floor((t % 1) * 10)}`;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#bild'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('#laden').innerHTML = '<p>Dein Browser stellt kein WebGL 2 bereit. Bitte aktualisieren oder die Hardwarebeschleunigung einschalten.</p>'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(62, 1, 0.15, 2600), bild = new Bild(renderer, szene, kamera);
const sonne = new THREE.DirectionalLight(); sonne.castShadow = true; Object.assign(sonne.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 }); sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.05; szene.add(sonne, sonne.target);
const schnee = new Partikel(szene, 1300, false), glut = new Partikel(szene, 900, true), flocken = new Schneefall(szene);

// ---------- Grafikstufen ----------
const mobil = matchMedia('(pointer: coarse)').matches; let grafik = param.get('q') || speicher.lies('grafik', 'auto'), stufe = mobil ? 1 : 2;
const STUFEN = [{ pr: 0.8, kanten: 0, schatten: 1024 }, { pr: 1.25, kanten: 2, schatten: 1536 }, { pr: 1.75, kanten: 4, schatten: 2048 }];
function masse() {
  if (grafik === 'niedrig') stufe = 0; if (grafik === 'hoch') stufe = 2; const w = innerWidth, h = innerHeight, s = STUFEN[stufe];
  bild.groesse(w, h, Math.min(devicePixelRatio, s.pr), s.kanten); if (sonne.shadow.mapSize.x !== s.schatten) { sonne.shadow.mapSize.setScalar(s.schatten); sonne.shadow.map?.dispose(); sonne.shadow.map = null; }
  kamera.aspect = w / h; const ph = h * renderer.getPixelRatio(); schnee.netz.material.uniforms.hoehe.value = glut.netz.material.uniforms.hoehe.value = ph * 0.5; flocken.u.hoehe.value = ph; kamera.updateProjectionMatrix();
}
addEventListener('resize', masse);
let langsam = 0; const wache = (dt) => { if (grafik !== 'auto' || stufe === 0) return; langsam = misch(langsam, dt > 1 / 42 ? 1 : 0, 0.02); if (langsam > 0.75) { stufe--; langsam = 0; masse(); } };

// ---------- Zustand ----------
let zustand = 'menue', strecke, welt, stimmung, leute = [], ich, modus = 'rennen', bergNr = speicher.lies('berg', 0), fahrerNr = speicher.lies('fahrer', 0), zaehler = 0, zeit = 0, rest = 0, tempoFaktor = 1, zeitlupe = 0, wackeln = 0, hit = 0, endeIn = 0, feuerwerk = 0;
const ton = new Ton(); ton.an = speicher.lies('ton', true);
const eingabe = new Eingabe($('#touch'), { spielt: () => zustand === 'lauf' || zustand === 'start', pause: () => pausiere(), ton: () => schalteTon() });
const bot = param.has('bot');

function ladeBerg(nr) {
  const def = STRECKEN[nr]; bergNr = nr; welt?.weg(); leereLeute();
  stimmung = STIMMUNG[def.stimmung]; setzeNebel(stimmung); strecke = new Strecke(def);
  const h = backeHimmel(renderer, def.stimmung, +param.get('himmel') || (mobil ? 768 : 1024)); szene.background = h.himmel; szene.environment = h.umgebung; szene.environmentIntensity = stimmung.umgebung;
  szene.fog = new THREE.FogExp2(new THREE.Color(stimmung.dunst.x, stimmung.dunst.y, stimmung.dunst.z), stimmung.nebel);
  sonne.color.setRGB(stimmung.licht.x, stimmung.licht.y, stimmung.licht.z); sonne.intensity = stimmung.staerke; renderer.toneMappingExposure = stimmung.belichtung; bild.bloom.strength = stimmung.bloom;
  sf = { abend: [1, 0.86, 0.82], tag: [0.97, 0.99, 1], nacht: [0.4, 0.55, 0.8] }[def.stimmung]; bild.bloom.threshold = stimmung.nacht ? 1 : 1.5; const hell = def.stimmung === 'nacht' ? 0.35 : 0.95; flocken.u.farbe.value.setRGB(hell, hell, hell * 1.05); welt = new Welt(szene, strecke, stimmung, def.stimmung, mobil ? 0.6 : 1); ton.waehle(def.stimmung); stelleAuf();
}
function leereLeute() { for (const l of leute) { l.figur.weg(); l.spur.weg(); } leute = []; }
function stelleAuf() {
  leereLeute(); welt.neustart(); const andere = FAHRER.map((_, i) => i).filter((i) => i !== fahrerNr), liste = [fahrerNr, ...(modus === 'rennen' ? andere : [])];
  liste.forEach((nr, i) => {
    const d = FAHRER[nr], f = new Fahrer(strecke, d.werte), platz = i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 ? 1 : -1); f.setze(platz * 1.9, i ? 6.5 + (i % 2) : 6); f.modus = 'start'; f.vorher = f.pos.clone();
    const hellSpur = stimmung.nacht ? new V(0.5, 0.58, 0.72) : new V(0.62, 0.68, 0.82); leute.push({ f, d, nr, figur: new Figur(szene, d), spur: new Spur(szene, hellSpur, i ? 70 : 320), ki: i || bot ? new KI(f, i ? 0.45 + (i * 0.11) : 0.9, nr * 31 + 7) : null });
  });
  leute.forEach((l, i) => { const an = !i || zustand === 'start'; l.figur.netz.visible = l.figur.schal.visible = an; });
  ich = leute[0]; kam.richtung.set(Math.sin(ich.f.gier), -0.3, Math.cos(ich.f.gier)); for (const l of leute) l.figur.zeige(l.f, l.f.pos, 0.016);
}

// ---------- Kamera ----------
const kam = { pos: new V(), ziel: new V(), richtung: new V(0, -0.3, 1), fov: 62, rollen: 0 }, _a = new V(), _b = new V(), _c = new V();
function kamerafahrt(dt, sofort) {
  const f = ich.f, p = f.modus === 'sturz' ? ich.figur.j[0] : ich.pos, hoch = kamera.aspect < 0.8;
  if (zustand === 'menue') { const t = zeit * 0.12, r = hoch ? 5.2 : 4.4, w = f.gier + 0.55 + Math.sin(t) * 0.35; _a.set(p.x + Math.sin(w) * r, p.y + 1.1, p.z + Math.cos(w) * r); _a.y = Math.max(_a.y, strecke.gelaende(_a.x, _a.z) + 0.7); kamera.position.copy(_a); const q = hoch ? 0 : 1.35; kamera.up.set(0, 1, 0); kamera.fov = hoch ? 58 : 46; kamera.lookAt(p.x - Math.cos(w) * q, p.y + (hoch ? -0.55 : 1.0), p.z + Math.sin(w) * q); kamera.updateProjectionMatrix(); return; }
  const tempo = f.tempo, luft = f.modus === 'luft';
  if (tempo > 3) { _a.copy(f.vel).normalize(); if (f.modus === 'rail') _a.set(Math.sin(f.gier), -0.25, Math.cos(f.gier)); _a.y = klemm(_a.y, -0.75, 0.2) * (luft ? 0.55 : 0.85); kam.richtung.lerp(_a.normalize(), sofort ? 1 : 1 - Math.exp(-(luft ? 2.4 : 5.2) * dt)).normalize(); }
  let abstand = (luft ? 6.1 : 4.7) + tempo * 0.03 + (hoch ? 1.6 : 0); if (f.fertig) { const w = zeit * 0.35; kam.richtung.lerp(_a.set(Math.sin(w), -0.12, Math.cos(w)), 1 - Math.exp(-1.5 * dt)).normalize(); abstand = 6.5; }
  kam.abstand = sofort ? abstand : daempf(kam.abstand, abstand, 3, dt); const h = luft ? 1.7 : 1.85;
  _b.copy(p).addScaledVector(kam.richtung, -kam.abstand); _b.y += h; const boden = strecke.gelaende(_b.x, _b.z) + 1.1; if (_b.y < boden) _b.y = boden;
  kam.pos.copy(_b); kam.ziel.copy(p).addScaledVector(kam.richtung, luft ? 1.5 : 5); kam.ziel.y += luft ? 0.9 : 1.25;
  kamera.position.copy(kam.pos); if (!ruhig && wackeln > 0) { wackeln = Math.max(0, wackeln - dt * 2.4); const w = wackeln * wackeln * 0.35; kamera.position.x += Math.sin(zeit * 71) * w; kamera.position.y += Math.sin(zeit * 83 + 1) * w; }
  kam.rollen = daempf(kam.rollen, ruhig ? 0 : f.modus === 'boden' ? -f.lehn * 0.13 : 0, 5, dt); _c.set(0, 1, 0).applyAxisAngle(kam.richtung, -kam.rollen); kamera.up.copy(_c); kamera.lookAt(kam.ziel);
  const fov = 60 + klemm((tempo - 12) * 0.42, 0, 17) + (f.boostet && !ruhig ? 9 : 0) + (hoch ? 12 : 0); kam.fov = sofort ? fov : daempf(kam.fov, fov, 4, dt); kamera.fov = kam.fov; kamera.updateProjectionMatrix();
}

// ---------- Anzeige ----------
const an = {}; const setze = (id, v) => { if (an[id] !== v) { an[id] = v; $(id).textContent = v; } }; let meldungBis = 0, grossBis = 0, gezeigt = 0;
function melde(html, art = '', dauer = 2.1) { $('#meldung').innerHTML = `<div class="${art}">${html}</div>`; meldungBis = zeit + dauer; }
function gross(t) { $('#gross').innerHTML = `<span>${t}</span>`; grossBis = zeit + 1.1; }
function rang() { return 1 + leute.filter((l) => l !== ich && (l.f.fertig ? (ich.f.fertig ? l.f.zielzeit < ich.f.zielzeit : true) : !ich.f.fertig && l.f.pos.z > ich.f.pos.z)).length; }
function anzeige(dt) {
  const f = ich.f; gezeigt = Math.abs(f.punkte - gezeigt) < 15 ? f.punkte : daempf(gezeigt, f.punkte, 9, dt); setze('#punkte', zahl(gezeigt)); setze('#zeit', uhr(f.zeit)); setze('#tempo span', String(Math.round(f.tempo * 3.6)));
  const r = modus === 'rennen' ? rang() : 0; if (an.r !== r) { an.r = r; $('#platz').innerHTML = r ? `${r}.<small> von ${leute.length}</small>` : ''; }
  $('#meter i').style.transform = `scaleX(${f.vollgas ? 1 : f.meter})`; const bereit = f.ueberZeit > 0 || f.vollgas; if (an.b !== bereit) { an.b = bereit; $('#meter').classList.toggle('bereit', bereit); const b = $('[data-taste=boost]'); b.classList.toggle('bereit', bereit); b.textContent = bereit ? 'Über' : 'Boost'; }
  setze('#meterinfo', f.vollgas ? 'VOLLGAS!' : bereit ? `Über-Tricks frei: ${Math.ceil(f.ueberZeit)}` : ''); if (an.bu !== f.buchstaben + f.vollgas) { an.bu = f.buchstaben + f.vollgas; [...$('#gaudi').children].forEach((b, i) => b.classList.toggle('an', i < f.buchstaben)); $('#gaudi').classList.toggle('voll', f.vollgas); }
  $('#weg i').style.transform = `scaleX(${klemm(f.pos.z / strecke.ziel, 0, 1)})`;
  let t = ''; if (f.modus === 'luft' && f.luftZeit > 0.5 && f.flug) { const d = Math.round(Math.abs(f.flug.dreh) / Math.PI) * 180, s = Math.round(Math.abs(f.flug.salto) / 6.283); t = [f.ueber && f.ueber.name, s && `${s}× ${f.flug.salto > 0 ? 'Frontflip' : 'Backflip'}`, d ? `${d}°` : '', f.flug.faktor > 1 && `×${f.flug.faktor}`].filter(Boolean).join(' + '); } else if (f.modus === 'rail') t = `Rail ${zahl(f.rail.punkte || 0)}`; else if (f.kombo > 1) t = `Kombo ×${Math.min(8, 1 + (f.kombo - 1) * 0.5).toLocaleString('de-DE')}`; setze('#flug', t);
  if (meldungBis && zeit > meldungBis) { meldungBis = 0; $('#meldung').textContent = ''; } if (grossBis && zeit > grossBis) { grossBis = 0; $('#gross').textContent = ''; }
}

// ---------- Ereignisse und Partikel ----------
const zf = (a) => (Math.random() - 0.5) * a; let sf = [1, 1, 1];
function staub(p, n, v, kraft, gr = 0.28) { for (let i = 0; i < n; i++) schnee.los(p.x + zf(0.7), p.y + 0.08, p.z + zf(0.7), v.x * 0.45 + zf(kraft), Math.random() * kraft * 0.75, v.z * 0.45 + zf(kraft), sf[0], sf[1], sf[2], 0.55, gr * (0.6 + Math.random()), 0.5 + Math.random() * 0.7, 0.9, 0.55); }
function rakete(x, y, z) { const c = new THREE.Color().setHSL(Math.random(), 0.95, 0.55); for (let i = 0; i < 80; i++) { _a.randomDirection().multiplyScalar(9 + Math.random() * 5); glut.los(x, y, z, _a.x, _a.y, _a.z, c.r * 3, c.g * 3, c.b * 3, 1, 0.42, 1 + Math.random() * 0.8, -0.15, 0.4); } }
function ereignisse(l) {
  const f = l.f, me = l === ich, nah = me || f.pos.distanceToSquared(ich.f.pos) < 3600;
  for (const e of f.ereignisse) {
    if (nah) { if (e.art === 'landung' && e.wucht > 4) staub(f.pos, Math.min(60, e.wucht * 3) | 0, f.vel, 3 + e.wucht * 0.28, 0.4); if (e.art === 'sturz') staub(f.pos, 90, f.vel, 9, 0.6); if (e.art === 'ueber') rakete(f.pos.x, f.pos.y + 1, f.pos.z); }
    if (!me) continue;
    if (e.art === 'sprung') ton.effekt('sprung'); if (e.art === 'griff') ton.effekt('griff');
    if (e.art === 'landung') { ton.effekt('landung', e.wucht); wackeln = klemm(e.wucht / 24, 0, 1); }
    if (e.art === 'ueber') { ton.effekt('ueber'); zeitlupe = 0.42; hit = 1; melde(`<strong>${e.name}!</strong>`, '', 1.2); }
    if (e.art === 'zuTief') melde('Zu tief für Über-Tricks', '', 1);
    if (e.art === 'trick') { ton.effekt('trick'); melde(`${e.perfekt ? 'Sauber! ' : e.wackel ? 'Wacklig: ' : ''}${e.name}<strong>+${zahl(e.punkte)}${e.faktor > 1 ? ` <small>×${e.faktor.toLocaleString('de-DE')}</small>` : ''}</strong>`); if (e.punkte > 9000) ton.effekt('jubel'); }
    if (e.art === 'railAb') { ton.effekt('trick'); melde(`${e.name}<strong>+${zahl(e.punkte)}</strong>`, '', 1.5); }
    if (e.art === 'stern') { ton.effekt('stern'); welt.sternWeg(e.stern); rakete(e.stern.x, e.stern.y, e.stern.z); gross(`×${e.faktor}`); }
    if (e.art === 'ueberBereit') { ton.effekt('ueber'); gross('ÜBER<br>FREI'); } if (e.art === 'vollgas') { ton.effekt('vollgas'); gross('GAUDI!'); hit = 1; }
    if (e.art === 'sturz') { ton.effekt('sturz'); wackeln = 1; melde(`<strong>${e.grund}</strong>`, 'schlecht', 1.6); } if (e.art === 'rempler') { melde(`<strong>${leute.find((x) => x.f === e.opfer).d.name} weggerempelt</strong>`); ton.effekt('landung', 16); } if (e.art === 'umgesetzt') kam.neu = true;
    if (e.art === 'ziel') { endeIn = 3.6; feuerwerk = 5; ton.effekt('jubel'); ton.effekt('vollgas'); gross(modus === 'rennen' ? `${rang()}. Platz` : 'ZIEL!'); }
  }
  f.ereignisse.length = 0;
}
function fahrspuren(l, dt) {
  const f = l.f, boden = f.modus === 'boden' || f.modus === 'ziel'; l.spur.zeichne(f, boden && f.kante < 0.05); if (f.pos.distanceToSquared(ich.f.pos) > 4900) return;
  const menge = boden && f.kante < 0.06 ? klemm((f.rutsch * 0.55 + Math.abs(f.lehn) * 5) * f.tempo * 0.055 + f.tempo * 0.035, 0, 7) : 0; l.rest = (l.rest || 0) + menge * dt * 60 * (l === ich ? 1 : 0.4) * (stufe ? 1 : 0.5);
  const s = Math.sign(f.lehn) || 1; while (l.rest >= 1) { l.rest--; const t = zf(1.4), k = 1 + Math.abs(f.lehn) * 3.5; schnee.los(f.pos.x + Math.sin(f.gier) * t, f.pos.y + 0.06, f.pos.z + Math.cos(f.gier) * t, f.vel.x * 0.5 + Math.cos(f.gier) * s * k + zf(1.4), 0.6 + Math.random() * (1 + k * 0.7), f.vel.z * 0.5 - Math.sin(f.gier) * s * k + zf(1.4), sf[0], sf[1], sf[2], 0.42, 0.1 + Math.random() * 0.16, 0.3 + Math.random() * 0.55, 0.85, 0.6); }
  if (f.boostet) { const g = f.vollgas ? [2.6, 0.5, 1.4] : [0.4, 1.8, 2.8]; for (let i = 0; i < (stufe ? 3 : 1); i++) glut.los(f.pos.x - Math.sin(f.gier) * 0.7 + zf(0.3), f.pos.y + 0.12, f.pos.z - Math.cos(f.gier) * 0.7 + zf(0.3), f.vel.x * 0.72 + zf(1.5), Math.random() * 1.6, f.vel.z * 0.72 + zf(1.5), g[0], g[1], g[2], 0.75, 0.36, 0.3 + Math.random() * 0.2, -0.7, 0); }
  if (f.modus === 'rail') for (let i = 0; i < 2; i++) glut.los(f.pos.x, f.pos.y, f.pos.z, f.vel.x * 0.4 + zf(5), 1 + Math.random() * 4, f.vel.z * 0.4 + zf(5), 3, 1.6, 0.5, 1, 0.1, 0.25 + Math.random() * 0.3, 0, 1.4);
  if (f.ueber) { const c = new THREE.Color().setHSL((zeit * 1.4) % 1, 1, 0.5); for (let i = 0; i < 2; i++) glut.los(l.figur.j[15 + i].x, l.figur.j[15 + i].y, l.figur.j[15 + i].z, f.vel.x * 0.8, f.vel.y * 0.8, f.vel.z * 0.8, c.r * 2, c.g * 2, c.b * 2, 0.9, 0.24, 0.5, -0.35, 0); }
}

// ---------- Schleife ----------
function simuliere(dt) {
  rest += dt; let n = 0;
  while (rest >= DT && n++ < 14) {
    rest -= DT; for (const l of leute) { l.f.vorher.copy(l.f.pos); if (l === ich && !bot) { if (zustand === 'lauf') eingabe.lies(l.f.ein); else Object.assign(l.f.ein, leereEingabe()); } else if (l.ki) { l.ki.denke(); if (l !== ich) l.f.tempofaktor = klemm(1 - (l.f.pos.z - ich.f.pos.z) * 0.0011, 0.84, 1.13) * ([0.9, 0.94, 0.97][bergNr] + (l.ki.k - 0.45) * 0.14); } l.f.schritt(); }
    if (leute.length > 1) rempeln(leute);
  }
  if (n >= 14) rest = 0; const a = rest / DT; for (const l of leute) (l.pos ??= new V()).lerpVectors(l.f.vorher, l.f.pos, a);
}
let letzte = 0;
function bildschritt(jetzt) {
  requestAnimationFrame(bildschritt); let roh = (jetzt - letzte) / 1000; letzte = jetzt; if (zustand === 'laden' || document.hidden) return; roh = klemm(roh, 0, 0.1); schritt(roh); if (zustand === 'lauf') wache(roh);
}
function schritt(roh, malen = true) {
  if (zustand === 'pause') return; zeitlupe = Math.max(0, zeitlupe - roh); tempoFaktor = daempf(tempoFaktor, zeitlupe > 0 && !ruhig ? 0.4 : 1, 14, roh); const dt = roh * tempoFaktor; zeit += dt;
  if (zustand === 'start') { const vor = Math.ceil(zaehler); zaehler -= dt; const n = Math.ceil(zaehler); if (n !== vor && n > 0 && n < 4) { gross(n); ton.effekt('piep'); } if (zaehler <= 0) { zustand = 'lauf'; gross('LOS!'); ton.effekt('piep', 2); for (const l of leute) { l.f.modus = 'boden'; l.f.vel.set(Math.sin(l.f.gier), -0.4, Math.cos(l.f.gier)).multiplyScalar(7); } } }
  simuliere(dt); for (const l of leute) { ereignisse(l); l.figur.zeige(l.f, l.pos, dt, l.f.modus === 'ziel' && l.f.tempo < 9 ? 1 : 0); fahrspuren(l, dt); }
  if (feuerwerk > 0) { feuerwerk -= dt; if (Math.random() < dt * 5) rakete(ich.pos.x + zf(40), ich.pos.y + 13 + Math.random() * 14, ich.pos.z + zf(40)); }
  schnee.schritt(dt); glut.schritt(dt); welt.schritt(zeit, dt); kamerafahrt(dt, kam.neu); kam.neu = false; flocken.u.zeit.value = zeit; flocken.u.kam.value.copy(kamera.position);
  // Schattenfenster wandert mit und rastet auf Texel ein
  _a.copy(ich.pos); if (zustand !== 'menue') _a.addScaledVector(kam.richtung, 22); const r = 96 / sonne.shadow.mapSize.x * 4; _a.set(Math.round(_a.x / r) * r, Math.round(_a.y / r) * r, Math.round(_a.z / r) * r); sonne.target.position.copy(_a); sonne.position.copy(_a).addScaledVector(stimmung.sonne, 130);
  hit = Math.max(0, hit - dt * 1.7); const u = bild.schluss.uniforms; u.hit.value = ruhig ? 0 : hit; u.tempo.value = ruhig ? 0 : daempf(u.tempo.value, zustand === 'lauf' ? klemm((ich.f.tempo - 24) / 34, 0, 0.7) + (ich.f.boostet ? 0.55 : 0) : 0, 6, dt);
  ton.fahrt(ich.f, zustand === 'lauf' || zustand === 'start'); if (zustand !== 'menue') anzeige(dt); if (malen) bild.zeichne(dt);
  if (endeIn > 0) { endeIn -= dt; if (endeIn <= 0) ergebnis(); }
}

// ---------- Menü und Ablauf ----------
function fuelle() {
  const wahl = (id, name, liste, nr) => { $(id).insertAdjacentHTML('beforeend', liste.map((x, i) => `<label style="--f:${x.f}"><input type="radio" name="${name}" value="${i}"${i === nr ? ' checked' : ''}><span><b>${x.name}</b><small>${x.info}</small></span></label>`).join('')); };
  wahl('#strecken', 'berg', STRECKEN.map((s) => ({ name: s.name, info: s.stufe, f: { abend: '#ff6a5a', tag: '#38b6ff', nacht: '#29ffc9' }[s.stimmung] })), bergNr); wahl('#fahrer', 'fahrer', FAHRER.map((d) => ({ name: d.name, info: d.info, f: d.jacke })), fahrerNr);
  $('#wahl').addEventListener('change', (e) => { ton.effekt('klick'); if (e.target.name === 'berg') lade(() => ladeBerg(+e.target.value)); if (e.target.name === 'fahrer') { fahrerNr = +e.target.value; stelleAuf(); } if (e.target.name === 'modus') { modus = e.target.value; stelleAuf(); } speicher.setze('berg', +$('[name=berg]:checked').value); speicher.setze('fahrer', fahrerNr); });
  $('#wahl').addEventListener('submit', (e) => { e.preventDefault(); ton.start(); starte(); });
  const dlg = (k, f) => $(k).addEventListener('click', f); dlg('#hilfeknopf', () => $('#hilfe').showModal()); dlg('#hilfezu', () => $('#hilfe').close()); dlg('#tonknopf', schalteTon); dlg('#pauseknopf', () => pausiere()); dlg('#weiter', () => pausiere()); dlg('#neu', () => { $('#pause').close(); starte(); }); dlg('#insmenue', () => { $('#pause').close(); insMenue(); }); dlg('#nochmal', () => { $('#ergebnis').close(); starte(); }); dlg('#fertigmenue', () => { $('#ergebnis').close(); insMenue(); });
  dlg('#grafikknopf', () => { grafik = { auto: 'hoch', hoch: 'niedrig', niedrig: 'auto' }[grafik]; speicher.setze('grafik', grafik); if (grafik === 'auto') stufe = mobil ? 1 : 2; masse(); knoepfe(); }); $('#pause').addEventListener('cancel', (e) => { e.preventDefault(); pausiere(); }); $('#ergebnis').addEventListener('cancel', (e) => { e.preventDefault(); $('#ergebnis').close(); insMenue(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (zustand === 'lauf') pausiere(); ton.k?.suspend(); } else if (zustand !== 'pause') ton.k?.resume(); }); knoepfe();
}
function knoepfe() { $('#tonknopf').textContent = ton.an ? 'Ton an' : 'Ton aus'; $('#tonknopf').setAttribute('aria-pressed', ton.an); $('#grafikknopf').textContent = `Grafik: ${{ auto: 'Auto', hoch: 'Hoch', niedrig: 'Niedrig' }[grafik]}`; }
function schalteTon() { ton.schalte(!ton.an); speicher.setze('ton', ton.an); knoepfe(); }
function lade(tu) { const alt = zustand; zustand = 'laden'; const l = $('#laden'); l.classList.remove('weg'); setTimeout(() => { try { tu(); zustand = alt; schritt(0.016); l.classList.add('halb', 'weg'); } catch (e) { console.error(e); l.innerHTML = '<p>Der Berg ließ sich nicht laden. Bitte die Seite neu laden.</p>'; } }, 60); }
function starte() {
  zustand = 'start'; stelleAuf(); zaehler = 3.6; zeit = 0; rest = 0; endeIn = 0; feuerwerk = 0; gezeigt = 0; zeitlupe = 0; meldungBis = grossBis = 0; $('#meldung').textContent = $('#gross').textContent = ''; $('#menue').hidden = true; $('#hud').hidden = false; kam.neu = true; document.activeElement?.blur();
}
function insMenue() { zustand = 'menue'; endeIn = 0; stelleAuf(); $('#hud').hidden = true; $('#menue').hidden = false; $('#start').focus({ preventScroll: true }); }
let vorPause; function pausiere() { if (zustand === 'lauf' || zustand === 'start') { vorPause = zustand; zustand = 'pause'; ton.k?.suspend(); $('#pause').showModal(); } else if (zustand === 'pause') { zustand = vorPause; $('#pause').close(); ton.k?.resume(); } }
function ergebnis() {
  const f = ich.f, r = rang(), def = STRECKEN[bergNr], m = def.medaillen, medaille = f.punkte >= m[2] ? 'Gold' : f.punkte >= m[1] ? 'Silber' : f.punkte >= m[0] ? 'Bronze' : null, k = `best.${def.id}.${modus}`, alt = speicher.lies(k, null), rekord = modus === 'rennen' ? !alt || f.zielzeit < alt : !alt || f.punkte > alt; if (rekord && !bot) speicher.setze(k, modus === 'rennen' ? f.zielzeit : f.punkte);
  $('#ergebnis h2').textContent = modus === 'rennen' ? (r === 1 ? 'Sieg!' : `${r}. Platz`) : medaille ? `${medaille}!` : 'Im Ziel';
  $('#ezeile').textContent = (rekord ? 'Neue Bestmarke. ' : `Bestmarke: ${modus === 'rennen' ? uhr(alt) : zahl(alt)}. `) + (modus === 'show' ? (medaille === 'Gold' ? 'Mehr geht nicht, außer noch mehr.' : `Für ${medaille === 'Silber' ? 'Gold' : medaille ? 'Silber' : 'Bronze'} brauchst du ${zahl(medaille === 'Silber' ? m[2] : medaille ? m[1] : m[0])} Punkte.`) : '');
  $('#ergebnis dl').innerHTML = [['Zeit', uhr(f.zielzeit)], ['Punkte', zahl(f.punkte)], ['Bester Trick', f.besterTrick ? `${f.besterTrick.name} (${zahl(f.besterTrick.punkte)})` : 'keiner'], ['Längster Flug', `${f.laengsterFlug.toLocaleString('de-DE', { maximumFractionDigits: 1 })} s`], ['Höchsttempo', `${Math.round(f.maxTempo * 3.6)} km/h`], ['Stürze', f.stuerze]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('#ergebnis').showModal();
}

(async () => {
  await Promise.all([document.fonts.load('italic 800 40px "Barlow Condensed"'), document.fonts.load('600 17px "Barlow Condensed"')]).catch(() => {}); if (param.has('berg')) bergNr = +param.get('berg'); if (!STRECKEN[bergNr]) bergNr = 0; if (!FAHRER[fahrerNr]) fahrerNr = 0; fuelle(); masse(); $('#menue').hidden = false; lade(() => { ladeBerg(bergNr); }); requestAnimationFrame(bildschritt);
  // Für automatische Tests: Zeit von Hand vorspulen
  if (param.has('test')) window.spiel = { schritt, bild, starte, get ich() { return ich; }, get zustand() { return zustand; }, get leute() { return leute; }, setModus: (m) => { modus = m; }, renderer, kamera, get strecke() { return strecke; }, halt: () => { zustand = 'pause'; }, weiter: (z = 'lauf') => { zustand = z; }, kam };
})();
