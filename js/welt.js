// Baut aus einer Strecke die sichtbare Landschaft.
import * as THREE from 'three';
import { klemm, zufall, rauschen, glatt } from './mathe.js';
import { rauschtextur } from './himmel.js';

const VON = -64, SCHRITT = 1.5;
const NEON = { abend: ['#ff3d8b', '#ffb52e', '#38e0ff'], tag: ['#ff2f6d', '#1fd1ff', '#ffe03c'], nacht: ['#29ffc9', '#ff3df0', '#5b7bff'] };

function schneematerial(licht, nacht) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, envMapIntensity: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.R = { value: rauschtextur() }; s.uniforms.sonnenfarbe = { value: licht };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aArt; varying vec3 vArt, vW, vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt=aArt; vW=(modelMatrix*vec4(position,1.)).xyz; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D R; uniform vec3 sonnenfarbe; varying vec3 vArt, vW, vWN; float gFels, gPiste, gEis;
      float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec4 r1=texture2D(R,vW.xz*.021), r2=texture2D(R,vW.xz*.13);
      gPiste=1.-smoothstep(vArt.y-1.2,vArt.y+1.,abs(vArt.x)); gEis=clamp(vArt.z*(.55+r1.b),0.,1.);
      gFels=smoothstep(.7,.56,normalize(vWN).y+(r1.b-.5)*.22+(r2.b-.5)*.1)*(1.-gPiste);
      vec3 schnee=mix(vec3(.9,.925,.97),vec3(.84,.885,.95),r1.b); schnee=mix(schnee,vec3(.5,.72,.88),gEis*.75);
      vec3 stein=mix(vec3(.13,.12,.13),vec3(.33,.3,.29),r2.b)*(0.7+.6*texture2D(R,vec2(vW.y*.08,(vW.x+vW.z)*.02)).b);
      diffuseColor.rgb=mix(schnee,stein,gFels);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.82,.16,gEis),.92,gFels);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float nah=exp(-length(vViewPosition)*.02); vec2 a=texture2D(R,vW.xz*.055).rg-.502, b=texture2D(R,vW.xz*.37).rg-.502, c=texture2D(R,vW.xz*.013).rg-.502;
        vec2 n=c*.55+a*(.55+.5*(1.-gPiste))*(.35+.65*nah)+b*.5*nah; n*=mix(1.,.3,gEis); n+=(texture2D(R,vec2(vW.x+vW.z,vW.y)*.09).rg-.502)*gFels*2.2;
        float per=vArt.x*18., fw=fwidth(per); n.x+=cos(per)*.13*gPiste*(1.-gEis)*(1.-smoothstep(.25,1.3,fw));
        normal=normalize(normal+(viewMatrix*vec4(n.x,0.,n.y,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float dist=length(vViewPosition); if(dist<45.){ vec2 zz=vW.xz*30., z=floor(zz); float rund=1.-smoothstep(.12,.42,length(fract(zz)-.5)); float h=hs(z); vec3 blick=normalize(cameraPosition-vW);
        float ph=fract(h*91.7+dot(blick,vec3(3.1,2.3,3.7))*5.); float g=step(.955,hs(z+17.3))*smoothstep(.86,1.,ph)*(1.-smoothstep(14.,45.,dist))*(1.-gFels)*rund;
        totalEmissiveRadiance+=sonnenfarbe*g*${nacht ? '.5' : '1.5'}; } }`);
  };
  return m;
}

export class Welt {
  constructor(szene, strecke, stimmung, art, fein = 1) {
    this.g = new THREE.Group(); szene.add(this.g); this.szene = szene; this.s = strecke; this.zeit = { value: 0 }; this.fein = fein;
    this.neon = NEON[art]; this.nacht = art === 'nacht'; this.schnee = schneematerial(stimmung.licht, this.nacht);
    this._boden(); this._fern(); this._schanzen(); this._rails(); this._baeume(); this._felsen(); this._tore(); this._leute(); this._sterne(); this._gondeln(); this._huetten();
  }
  leuchte(farbe, i = 2.2) { return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: farbe, emissiveIntensity: this.nacht ? i * 1.25 : i, roughness: 0.4 }); }

  _gitter(us, z0, schritt, zeilen, teilung, versatz = 0) {
    const s = this.s, nu = us.length, P = new Float32Array((zeilen + 1) * nu * 3), No = new Float32Array(P.length), A = new Float32Array(P.length);
    for (let i = 0; i <= zeilen; i++) {
      const z = z0 + i * schritt, c = s.cx(z), b = s.breite(z), e = s.eis(z);
      for (let j = 0; j < nu; j++) { const k = (i * nu + j) * 3, x = c + us[j]; P[k] = x; P[k + 1] = s.gelaende(x, z) + versatz; P[k + 2] = z; A[k] = us[j]; A[k + 1] = b; A[k + 2] = e; }
    }
    for (let i = 0; i <= zeilen; i++) for (let j = 0; j < nu; j++) {
      const a = (i * nu + Math.max(0, j - 1)) * 3, b = (i * nu + Math.min(nu - 1, j + 1)) * 3, c = (Math.max(0, i - 1) * nu + j) * 3, d = (Math.min(zeilen, i + 1) * nu + j) * 3, k = (i * nu + j) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, l = Math.hypot(nx, ny, nz) || 1; No[k] = nx / l; No[k + 1] = ny / l; No[k + 2] = nz / l;
    }
    for (let i0 = 0; i0 < zeilen; i0 += teilung) {
      const n = Math.min(teilung, zeilen - i0), g = new THREE.BufferGeometry(), idx = [], von = i0 * nu * 3, bis = (i0 + n + 1) * nu * 3;
      for (const [name, a] of [['position', P], ['normal', No], ['aArt', A]]) g.setAttribute(name, new THREE.BufferAttribute(a.slice(von, bis), 3));
      for (let i = 0; i < n; i++) for (let j = 0; j < nu - 1; j++) { const a = i * nu + j, b = a + 1, c = a + nu, d = c + 1; idx.push(a, c, b, b, c, d); }
      g.setIndex(idx); const m = new THREE.Mesh(g, this.schnee); m.receiveShadow = true; m.matrixAutoUpdate = false; this.g.add(m);
    }
  }
  _boden() {
    const us = [0]; let u = 0, d = 1.15; while (u < 74) { u += d; if (u > 25) d *= 1.1; us.push(u); us.unshift(-u); }
    this.rand = us.at(-1); this._gitter(us, VON, SCHRITT, Math.ceil((this.s.laenge + 190 - VON) / SCHRITT), 60);
  }
  _fern() {
    for (const sd of [-1, 1]) {
      const us = []; let u = this.rand - 7, d = 8; while (u < 720) { us.push(u * sd); u += d; d *= 1.09; } us.push(u * sd); if (sd < 0) us.reverse();
      this._gitter(us, VON, 9, Math.ceil((this.s.laenge + 640 - VON) / 9), 24, -0.5);
    }
    const us = []; for (let u = -90; u <= 90; u += 6) us.push(u); this._gitter(us, this.s.laenge + 180, 9, 50, 25, -0.3);
  }
  _schanzen() {
    const holz = new THREE.MeshStandardMaterial({ color: 0x2a3350, roughness: 0.6 });
    this.s.schanzen.forEach((k, nr) => {
      const nq = 14, nl = 22, P = [], A = [], I = [], breit = k.b + 1.6, top = [];
      const welt = (q, l) => [k.x + k.s * l + k.c * q, k.z + k.c * l - k.s * q];
      for (let i = 0; i <= nl; i++) for (let j = 0; j <= nq; j++) {
        const l = (i / nl) * k.len, q = ((j / nq) * 2 - 1) * breit, [x, z] = welt(q, l), h = k.h * (l / k.len) ** 1.7 * (1 - glatt(k.b, breit, Math.abs(q)));
        P.push(x, this.s.gelaende(x, z) + h + 0.03, z); A.push(q, k.b, 0);
      }
      const n = nq + 1; for (let i = 0; i < nl; i++) for (let j = 0; j < nq; j++) { const a = i * n + j; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aArt', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.schnee); m.receiveShadow = true; this.g.add(m);
      // Stirnwand
      const W = [], WI = []; for (let j = 0; j <= nq; j++) { const a = (nl * n + j) * 3; W.push(P[a], P[a + 1], P[a + 2], P[a], P[a + 1] - k.h * 1.4 - 1, P[a + 2]); if (j < nq) WI.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3); }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); wg.setIndex(WI); wg.computeVertexNormals(); const wm = new THREE.Mesh(wg, holz); wm.material.side = THREE.DoubleSide; this.g.add(wm);
      // Neonkanten und Pfeile
      const farbe = this.neon[nr % 3], mat = this.leuchte(farbe), hoehe = (q, l) => { const [x, z] = welt(q, l); return new THREE.Vector3(x, this.s.gelaende(x, z) + k.h * (l / k.len) ** 1.7 + 0.09, z); };
      const rohr = (pkt, r) => this.g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pkt), 24, r, 5), mat));
      for (const q of [-k.b, k.b]) rohr([0, 0.25, 0.5, 0.75, 1].map((t) => hoehe(q, t * k.len)), 0.07); rohr([-1, -0.5, 0, 0.5, 1].map((t) => hoehe(t * k.b, k.len)), 0.09);
      for (const t of [0.3, 0.52, 0.74]) { const b = k.b * 0.45, l = t * k.len; const pf = []; for (const [q, e] of [[-b, -1.1], [0, 0], [b, -1.1]]) for (const x of [0, -0.55]) pf.push(...hoehe(q, l + e + x).toArray());
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pf, 3)); pg.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]); pg.computeVertexNormals(); const pm = new THREE.Mesh(pg, mat); pm.material.side = THREE.DoubleSide; this.g.add(pm); }
    });
  }
  _rails() {
    const holz = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.95 }), stahl = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.9, roughness: 0.3 });
    const pfosten = [];
    this.s.rails.forEach((r, i) => {
      const k = new THREE.CatmullRomCurve3(r.pkt.filter((_, j) => j % 2 === 0 || j === r.pkt.length - 1).map((p) => new THREE.Vector3(p.x, p.y, p.z))), stamm = r.art === 'stamm';
      const m = new THREE.Mesh(new THREE.TubeGeometry(k, Math.ceil(r.len * 0.9), stamm ? 0.24 : 0.1, stamm ? 9 : 7), stamm ? holz : this.leuchte(this.neon[i % 3], 1.9)); if (stamm) m.geometry.translate(0, -0.2, 0); m.castShadow = true; this.g.add(m);
      for (let j = 3; j < r.pkt.length; j += 9) { const p = r.pkt[j], y = this.s.gelaende(p.x, p.z); if (p.uy > 0.98 && p.y - y > 0.4) pfosten.push([p.x, y - 0.4, p.z, p.y - y + 0.3]); }
    });
    if (!pfosten.length) return;
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, 0.5, 0), stahl, pfosten.length), M = new THREE.Matrix4(); pfosten.forEach(([x, y, z, h], i) => im.setMatrixAt(i, M.makeScale(1, h, 1).setPosition(x, y, z))); im.castShadow = true; this.g.add(im);
  }
  _verteilt(geo, mat, liste, matrix, farbe, laenge = 170) { // Instanzen in Abschnitte teilen, damit Unsichtbares wegfällt
    const f = {}; for (const o of liste) (f[Math.floor(o.z / laenge)] ??= []).push(o);
    for (const l of Object.values(f)) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((o, i) => { m.setMatrixAt(i, matrix(o)); if (farbe) m.setColorAt(i, farbe(o)); }); m.castShadow = true; m.receiveShadow = true; this.g.add(m); }
  }
  _baeume() {
    const w = zufall(3), P = [], C = [], I = [], gruen = new THREE.Color('#17402f'), dunkel = new THREE.Color('#071a15'), weiss = new THREE.Color('#eef4ff'), c = new THREE.Color();
    const v = (x, y, z, f) => { P.push(x, y, z); C.push(f.r, f.g, f.b); return P.length / 3 - 1; };
    const n = this.fein > 0.7 ? 16 : 12, stufen = this.fein > 0.7 ? 7 : 5; // Astkränze mit Zacken, Schnee liegt obenauf
    for (let s = 0; s < stufen; s++) {
      const t = s / (stufen - 1), y = 0.9 + t * 5.6, r = 1.95 * (1 - t) ** 0.85 + 0.28, h = 1.75 - t * 0.5, sp = v(0, y + h, 0, weiss), kr = [], um = [];
      for (let i = 0; i < n; i++) { const a = ((i + (s % 2) * 0.5) / n) * 6.283, z = i % 2 ? 0.66 : 1, rr = r * z * (0.9 + w() * 0.22); um.push(v(Math.cos(a) * rr * 0.55, y + h * 0.42, Math.sin(a) * rr * 0.55, c.copy(weiss).lerp(gruen, i % 2 ? 1 : 0.35))); kr.push(v(Math.cos(a) * rr, y - (i % 2 ? 0 : 0.28), Math.sin(a) * rr, c.copy(gruen).lerp(weiss, i % 2 ? 0 : 0.12))); }
      const u = v(0, y + 0.35, 0, dunkel);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(sp, um[j], um[i], um[i], um[j], kr[i], um[j], kr[j], kr[i], u, kr[i], kr[j]); }
    }
    const br = new THREE.Color('#3a2a20'); for (let i = 0; i < 6; i++) { const a = i * 1.047, b = a + 1.047, q = [v(Math.cos(a) * 0.17, -0.4, Math.sin(a) * 0.17, br), v(Math.cos(b) * 0.17, -0.4, Math.sin(b) * 0.17, br), v(Math.cos(a) * 0.13, 1.6, Math.sin(a) * 0.13, br), v(Math.cos(b) * 0.13, 1.6, Math.sin(b) * 0.13, br)]; I.push(q[0], q[2], q[1], q[1], q[2], q[3]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0), f = new THREE.Color();
    this._verteilt(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), this.s.baeume, (o) => M.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(O, o.d), new THREE.Vector3(o.g, o.g * (0.9 + (o.d % 0.35)), o.g)), (o) => f.setScalar(0.78 + (o.d % 1) * 0.28));
  }
  _felsen() {
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, C = [], v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 1 + 0.32 * rauschen(v.x * 1.7 + 5, v.y * 1.9 + v.z * 1.3) + 0.14 * rauschen(v.z * 4.3, v.x * 4.1 + v.y * 3); v.multiplyScalar(r); v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = glatt(0.35, 0.6, n.getY(i)), k = 0.13 + 0.1 * Math.abs(rauschen(p.getX(i) * 5, p.getY(i) * 6)); C.push(k + (0.9 - k) * s, k * 0.95 + (0.94 - k) * s, k * 0.95 + (1 - k) * s); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0);
    this._verteilt(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), this.s.felsen, (o) => M.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(O, o.d), new THREE.Vector3(o.g, o.g, o.g * 1.15)));
  }
  _schild(text, farbe, w, h) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const x = c.getContext('2d'); x.fillStyle = farbe; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 800 ${c.height * 0.82}px "Barlow Condensed", sans-serif`; x.fillText(text, 512, c.height * 0.54);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: this.nacht ? 0.8 : 0.45, side: THREE.DoubleSide }));
  }
  _tore() {
    const tor = (z, farbe, text, hoch = 9) => {
      const g = new THREE.Group(), s = this.s, r = s.breite(z) + 2.5, k = [], mitte = s.gelaende(s.cx(z), z); for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; k.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) ** 0.7 * hoch - (i === 0 || i === 24 ? 3 : 0), 0)); }
      const kurve = new THREE.CatmullRomCurve3(k); g.add(new THREE.Mesh(new THREE.TubeGeometry(kurve, 60, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x1c2036, roughness: 0.45 })));
      const n1 = new THREE.Mesh(new THREE.TubeGeometry(kurve, 60, 0.13, 6).translate(0, 0, -0.52), this.leuchte(farbe, 3)); g.add(n1);
      if (text) { const b = this._schild(text, farbe, 13, 2.2); b.rotation.y = Math.PI; b.position.set(0, hoch - 1.9, -0.6); g.add(b); }
      g.position.set(s.cx(z), mitte, z); g.rotation.y = s.richtung(z); g.traverse((o) => { o.castShadow = o.isMesh; }); this.g.add(g);
    };
    tor(15, this.neon[0], 'POWDER RIOT'); tor(this.s.ziel, this.neon[1], 'ZIEL', 11);
    const namen = { pipe: 'EISRÖHRE', park: 'GAUDIPARK', gross: 'GROSSE SCHANZE', schlucht: 'SCHLUCHT' };
    this.s.abschnitte.forEach((a, i) => namen[a.art] && tor(a.z0 + 8, this.neon[i % 3], namen[a.art]));
    // Pistenfähnchen
    const stangen = [], M = new THREE.Matrix4(); for (let z = 20; z < this.s.laenge; z += 24) for (const sd of [-1, 1]) { const x = this.s.cx(z) + sd * (this.s.breite(z) + 0.6); stangen.push({ x, z, y: this.s.gelaende(x, z), sd }); }
    this._verteilt(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 5).translate(0, 0.9, 0), this.leuchte(this.neon[2], 1.3), stangen, (o) => M.makeTranslation(o.x, o.y, o.z), null, 340);
  }
  _leute() {
    const w = zufall(9), l = [], s = this.s, rein = (z, sd, e) => { const x = s.cx(z) + sd * (s.breite(z) + 2.2 + e); l.push({ x, z, y: s.gelaende(x, z), d: sd, p: w() * 6.28, f: w() }); };
    for (const k of s.schanzen) if (k.art !== 'klein') for (let i = 0; i < (k.art === 'gross' ? 70 : 9); i++) rein(k.z + k.len + w() * (k.art === 'gross' ? 60 : 16), w() < 0.5 ? -1 : 1, w() * 5);
    for (let i = 0; i < 110; i++) rein(s.ziel - 20 + w() * 70, w() < 0.5 ? -1 : 1, w() * 7); for (let i = 0; i < 26; i++) rein(4 + w() * 26, w() < 0.5 ? -1 : 1, w() * 4);
    const g = new THREE.CapsuleGeometry(0.24, 0.75, 3, 8).translate(0, 0.72, 0), kopf = new THREE.SphereGeometry(0.17, 8, 6).translate(0, 1.5, 0), arm = (x) => new THREE.CapsuleGeometry(0.075, 0.5, 2, 5).rotateZ(-x * 0.35).translate(x * 0.36, 1.5, 0);
    const P = [], N = [], C = [], I = []; for (const [t, c] of [[g, [1, 1, 1]], [kopf, [0.85, 0.6, 0.45]], [arm(1), [1, 1, 1]], [arm(-1), [1, 1, 1]]]) { const o = P.length / 3; P.push(...t.attributes.position.array); N.push(...t.attributes.normal.array); for (let i = 0; i < t.attributes.position.count; i++) C.push(...c); for (const i of t.index.array) I.push(i + o); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m.setIndex(I);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); mat.onBeforeCompile = (sh) => { sh.uniforms.zeit = this.zeit; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float zeit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7; transformed.y+=abs(sin(zeit*(5.+fract(ph)*2.)+ph))*.28;'); };
    const M = new THREE.Matrix4(), f = new THREE.Color(); this._verteilt(m, mat, l, (o) => M.makeRotationY(-o.d * 1.57).setPosition(o.x, o.y, o.z), (o) => f.setHSL(o.f, 0.75, 0.5));
  }
  _sterne() {
    this.sterne = this.s.sterne.map((o) => {
      const g = new THREE.Group(), farbe = { 2: '#38e0ff', 3: '#ffb52e', 5: '#ff3d8b' }[o.faktor], ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.13, 8, 40), this.leuchte(farbe, 3));
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = 'italic 800 104px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(`×${o.faktor}`, 62, 70);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: farbe, fog: true })); sp.scale.setScalar(2.4); g.add(ring, sp); g.position.set(o.x, o.y, o.z); this.g.add(g); g.userData = { ring, o }; return g;
    });
  }
  _gondeln() {
    const s = this.s, punkte = [], n = Math.ceil(s.laenge / 210); for (let i = 0; i <= n; i++) { const z = 40 + (i / n) * (s.laenge - 60), x = s.cx(z) - s.breite(z) - 21; punkte.push(new THREE.Vector3(x, s.gelaende(x, z) + 17, z)); }
    const stahl = new THREE.MeshStandardMaterial({ color: 0x4a5268, roughness: 0.6 }), M = new THREE.Matrix4();
    const st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.5, 20, 8).translate(0, -10, 0), stahl, n + 1), q = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, 0.35, 0.5), stahl, n + 1); punkte.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); st.setMatrixAt(i, M); q.setMatrixAt(i, M); }); st.castShadow = true; this.g.add(st, q);
    this.seil = (t) => { const f = klemm(t, 0, 0.99999) * n, i = f | 0, a = punkte[i], b = punkte[i + 1], u = f - i; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - 4 * u * (1 - u) * 4.5, a.z + (b.z - a.z) * u]; };
    for (const d of [-2, 2]) { const k = []; for (let i = 0; i <= n * 10; i++) { const [x, y, z] = this.seil(i / (n * 10)); k.push(new THREE.Vector3(x + d, y, z)); } this.g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(k), new THREE.LineBasicMaterial({ color: 0x222633 }))); }
    const kab = new THREE.CapsuleGeometry(1.1, 0.9, 4, 12).scale(1, 0.95, 1.15).translate(0, -3.1, 0); this.kabinen = new THREE.InstancedMesh(kab, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, emissive: 0xffc67a, emissiveIntensity: this.nacht ? 0.5 : 0.08 }), 22); const f = new THREE.Color(); for (let i = 0; i < 22; i++) this.kabinen.setColorAt(i, f.set(this.neon[i % 3])); this.kabinen.frustumCulled = false; this.g.add(this.kabinen);
  }
  _huetten() {
    const wand = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.9 }), dach = new THREE.MeshStandardMaterial({ color: 0xf0f5ff, roughness: 0.85 }), licht = this.leuchte('#ffb45a', 1.6), s = this.s;
    const orte = [[34, 1, 9], [s.ziel + 24, 1, 14], [s.ziel + 44, -1, 13], [s.ziel + 62, 1, 12]]; for (let z = 420; z < s.laenge - 300; z += 520) orte.push([z, z % 3 > 1 ? 1 : -1, 17]);
    for (const [z, sd, e] of orte) {
      const x = s.cx(z) + sd * (s.breite(z) + e), g = new THREE.Group(), y = s.gelaende(x, z); g.position.set(x, y, z); g.rotation.y = -sd * 1.57;
      const b = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 6), wand); b.position.y = 1; const dg = new THREE.CylinderGeometry(0.01, 5.6, 2.9, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.95), d = new THREE.Mesh(dg, dach); d.position.y = 4.8; g.add(b, d);
      for (const fx of [-2.1, 0, 2.1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), licht); f.position.set(fx, 2, 3.03); g.add(f); }
      b.castShadow = d.castShadow = true; this.g.add(g);
    }
  }
  schritt(t, dt) {
    this.zeit.value = t; for (const g of this.sterne) { g.userData.ring.rotation.y = t * 2.2; if (g.userData.weg) { g.scale.multiplyScalar(1 + 5 * dt); g.visible = g.scale.x < 3; } }
    const M = new THREE.Matrix4(), n = 22; for (let i = 0; i < n; i++) { const auf = i % 2, p = ((i / n + (auf ? -1 : 1) * t * 0.0022) % 1 + 1) % 1, [x, y, z] = this.seil(p); this.kabinen.setMatrixAt(i, M.makeTranslation(x + (auf ? 2 : -2), y, z)); } this.kabinen.instanceMatrix.needsUpdate = true;
  }
  neustart() { for (const g of this.sterne) { g.userData.weg = false; g.visible = true; g.scale.setScalar(1); } }
  sternWeg(o) { const g = this.sterne.find((x) => x.userData.o === o); if (g) g.userData.weg = true; }
  weg() { this.szene.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
}
