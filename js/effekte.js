// Partikel, Schneespuren, Schneefall und Nachbearbeitung
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PV = 'attribute vec4 farbe; attribute float gr; varying vec4 vF; uniform float hoehe; void main(){ vF=farbe; vec4 p=modelViewMatrix*vec4(position,1.); vF.a*=smoothstep(.8,3.2,-p.z); gl_Position=projectionMatrix*p; gl_PointSize=min(gr*hoehe*projectionMatrix[1][1]/max(-p.z,.3),hoehe*.22); }';
const PF = 'varying vec4 vF; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=vF.a*(1.-smoothstep(HART,1.,r)); if(a<.004) discard; gl_FragColor=vec4(vF.rgb,a); }';

export class Partikel {
  constructor(szene, n, leuchtend) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.f = new Float32Array(n * 4); this.g = new Float32Array(n); this.l = new Float32Array(n); this.l0 = new Float32Array(n); this.a = new Float32Array(n); this.w = new Float32Array(n); this.s = new Float32Array(n);
    const g = new THREE.BufferGeometry(), A = (a, k) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', A(this.p, 3)); g.setAttribute('farbe', A(this.f, 4)); g.setAttribute('gr', A(this.g, 1));
    this.netz = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, defines: { HART: leuchtend ? '.1' : '.0' }, uniforms: { hoehe: { value: 800 } }, transparent: true, depthWrite: false, blending: leuchtend ? THREE.AdditiveBlending : THREE.NormalBlending })); this.netz.frustumCulled = false; szene.add(this.netz);
  }
  los(x, y, z, vx, vy, vz, r, g, b, a, gr, leben, wachsen = 0, schwer = 1) {
    const i = this.i; this.i = (i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.f.set([r, g, b, a], i * 4); this.g[i] = gr; this.l[i] = this.l0[i] = leben; this.a[i] = a; this.w[i] = wachsen; this.s[i] = schwer;
  }
  schritt(dt) {
    const { p, v, f, g, l, l0, a, w, s } = this, br = Math.exp(-1.6 * dt);
    for (let i = 0; i < this.n; i++) { if (l[i] <= 0) continue; l[i] -= dt; const k = i * 3; if (l[i] <= 0) { g[i] = 0; f[i * 4 + 3] = 0; continue; } v[k] *= br; v[k + 1] = v[k + 1] * br - 9 * s[i] * dt; v[k + 2] *= br; p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt; g[i] += w[i] * dt; const q = l[i] / l0[i]; f[i * 4 + 3] = a[i] * q; }
    for (const x of ['position', 'farbe', 'gr']) this.netz.geometry.attributes[x].needsUpdate = true;
  }
}

export class Spur {
  constructor(szene, farbe, n = 260) {
    this.n = n; this.i = 0; const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 6); this.c = new Float32Array(n * 6).fill(1); const idx = [];
    for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); } g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
    this.netz = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.netz.frustumCulled = false; this.netz.renderOrder = 1; this.farbe = farbe; szene.add(this.netz); this.letzte = new THREE.Vector3(1e9, 0, 0);
  }
  zeichne(f, an) {
    const d2 = this.letzte.distanceToSquared(f.pos), weit = d2 > 25; if (d2 < 0.45) return; this.letzte.copy(f.pos);
    const { n, p, c } = this, i = this.i, l = 0.12 + 0.17 * Math.min(1, (f.rutsch || 0) / 5), x = Math.cos(f.gier) * l, z = -Math.sin(f.gier) * l, k = this.farbe; this.i = (i + 1) % n;
    const s = f.strecke; p.set([f.pos.x + x, s.boden(f.pos.x + x, f.pos.z + z, (this.b ??= {})).y + 0.045, f.pos.z + z, f.pos.x - x, s.boden(f.pos.x - x, f.pos.z - z, this.b).y + 0.045, f.pos.z - z], i * 6);
    if (!this.voll) { this.voll = true; for (let j = 0; j < n; j++) p.copyWithin(j * 6, i * 6, i * 6 + 6); }
    if (weit) { const v = ((i + n - 1) % n) * 6; c.fill(1, v, v + 6); }
    if (an && !weit) c.set([k.x, k.y, k.z, k.x, k.y, k.z], i * 6); else c.fill(1, i * 6, i * 6 + 6); c.fill(1, this.i * 6, this.i * 6 + 6); // Lücke vor dem ältesten Stück
    for (const q of ['position', 'color']) this.netz.geometry.attributes[q].needsUpdate = true;
  }
  weg() { this.netz.parent.remove(this.netz); this.netz.geometry.dispose(); this.netz.material.dispose(); }
}

export class Schneefall {
  constructor(szene, n = 1400) {
    const p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.u = { zeit: { value: 0 }, kam: { value: new THREE.Vector3() }, hoehe: { value: 800 }, farbe: { value: new THREE.Color(1, 1, 1) } };
    this.netz = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'uniform float zeit,hoehe; uniform vec3 kam; varying float vA; void main(){ vec3 b=vec3(36.,24.,36.), q=position*b+vec3(sin(zeit*.7+position.y*20.)*.8,-zeit*(1.4+position.x*1.2),cos(zeit*.5+position.x*20.)*.8); q=mod(q-kam,b)-b*.5+kam; vec4 p=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(.045*hoehe/max(-p.z,.5),1.,14.); vA=smoothstep(18.,8.,-p.z)*smoothstep(.5,2.,-p.z)*.75; }',
      fragmentShader: 'uniform vec3 farbe; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(farbe,vA*(1.-smoothstep(.2,1.,r))); }' })); this.netz.frustumCulled = false; szene.add(this.netz);
  }
}

const SCHLUSS = {
  uniforms: { tDiffuse: { value: null }, tempo: { value: 0 }, hit: { value: 0 }, seite: { value: 1 }, warm: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float tempo,hit,seite; varying vec2 vUv;
  void main(){ vec2 d=vUv-vec2(.5,.52); float r=length(d*vec2(min(seite,1.6),1.)); vec3 c=texture2D(tDiffuse,vUv).rgb; float s=(tempo+hit)*smoothstep(.22,.85,r);
    if(s>.004){ float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)*.6; vec3 a=vec3(0.); for(int i=0;i<8;i++){ float k=(float(i)+j)/8.*s*.13; a+=vec3(texture2D(tDiffuse,vUv-d*k*1.12).r,texture2D(tDiffuse,vUv-d*k).g,texture2D(tDiffuse,vUv-d*k*.88).b); } c=a/8.; }
    float l=dot(c,vec3(.21,.72,.07)); c=max(mix(vec3(l),c,1.2),0.); c=mix(c,c*c*(3.-2.*min(c,1.))*1.12,.45*step(l,1.)*(1.-l)); c*=1.-.42*smoothstep(.35,1.05,r); gl_FragColor=vec4(c,1.); }`,
};

export class Bild {
  constructor(renderer, szene, kamera) {
    this.r = renderer; const z = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.c = new EffectComposer(renderer, z);
    this.c.addPass(new RenderPass(szene, kamera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.55, 1.05); this.c.addPass(this.bloom); this.schluss = new ShaderPass(SCHLUSS); this.c.addPass(this.schluss); this.c.addPass(new OutputPass());
  }
  groesse(w, h, pr, kanten) { this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.c.renderTarget1.samples = this.c.renderTarget2.samples = kanten; this.c.renderTarget1.dispose(); this.c.renderTarget2.dispose(); this.c.setPixelRatio(pr); this.c.setSize(w, h); this.bloom.setSize(w * pr * 0.5, h * pr * 0.5); this.schluss.uniforms.seite.value = w / h; }
  zeichne(dt) { this.c.render(dt); }
}
