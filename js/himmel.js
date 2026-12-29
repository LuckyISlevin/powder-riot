// Himmel, Fernsicht und Licht. Das Bergpanorama wird einmal pro Stimmung per Raymarching in eine Cubemap gerechnet.
import * as THREE from 'three';
import { zufall } from './mathe.js';

const C = (r, g, b) => new THREE.Vector3(r, g, b);
const richtung = (hoch, seite) => { const h = hoch * Math.PI / 180, s = seite * Math.PI / 180; return C(-Math.sin(s) * Math.cos(h), Math.sin(h), Math.cos(s) * Math.cos(h)); };
export const STIMMUNG = {
  abend: { sonne: richtung(13, 58), licht: C(1, 0.56, 0.3), staerke: 5.2, zenit: C(0.07, 0.15, 0.5), horizont: C(1.0, 0.44, 0.26), dunst: C(0.4, 0.32, 0.56), umgebung: 0.7, belichtung: 0.88, bloom: 0.42, wolken: 0.5, nacht: 0, nebel: 0.0019 },
  tag: { sonne: richtung(36, -62), licht: C(1, 0.93, 0.82), staerke: 3.3, zenit: C(0.055, 0.2, 0.62), horizont: C(0.5, 0.7, 0.95), dunst: C(0.55, 0.72, 0.93), umgebung: 0.62, belichtung: 0.8, bloom: 0.22, wolken: 0.35, nacht: 0, nebel: 0.0013 },
  nacht: { sonne: richtung(32, 50), licht: C(0.5, 0.66, 1), staerke: 2.3, zenit: C(0.008, 0.014, 0.05), horizont: C(0.04, 0.1, 0.2), dunst: C(0.045, 0.1, 0.19), umgebung: 1.5, belichtung: 1.15, bloom: 0.42, wolken: 0.15, nacht: 1, nebel: 0.0023 },
};

// Kachelbare Rauschtextur: rg = Normale, b = Höhe, a = Zufall
let rausch;
export function rauschtextur() {
  if (rausch) return rausch;
  const n = 256, w = zufall(5), h = new Float32Array(n * n);
  for (let p = 8, a = 1; p <= 128; p *= 2, a *= 0.55) {
    const g = Float32Array.from({ length: p * p }, () => w()), s = n / p;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / s, fy = y / s, xi = fx | 0, yi = fy | 0; let u = fx - xi, v = fy - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const q = (i, j) => g[(j % p) * p + (i % p)];
      h[y * n + x] += a * ((q(xi, yi) * (1 - u) + q(xi + 1, yi) * u) * (1 - v) + (q(xi, yi + 1) * (1 - u) + q(xi + 1, yi + 1) * u) * v);
    }
  }
  const d = new Uint8Array(n * n * 4), at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4; d[i] = 128 + (at(x - 1, y) - at(x + 1, y)) * 420; d[i + 1] = 128 + (at(x, y - 1) - at(x, y + 1)) * 420; d[i + 2] = Math.min(255, at(x, y) * 115); d[i + 3] = w() * 255;
  }
  rausch = new THREE.DataTexture(d, n, n); rausch.wrapS = rausch.wrapT = THREE.RepeatWrapping; rausch.minFilter = THREE.LinearMipmapLinearFilter; rausch.magFilter = THREE.LinearFilter; rausch.generateMipmaps = true; rausch.anisotropy = 4; rausch.needsUpdate = true;
  return rausch;
}

const FRAG = /* glsl */`
precision highp float; varying vec3 vD; uniform sampler2D R; uniform vec3 S, licht, zenit, horizont, dunst; uniform float wolken, nacht;
float rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(R,(i+f+.5)/256.,0.).a; }
float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*rn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s; }
float grat(vec2 p, int n){ float s=0.,a=.5,w=1.; for(int i=0;i<7;i++){ if(i>=n) break; float r=1.-abs(rn(p)*2.-1.); r*=r; s+=a*r*w; w=clamp(r*1.6,0.,1.); p=mat2(1.6,1.2,-1.2,1.6)*p+11.3; a*=.5; } return s; }
float H(vec2 p,int n){ float r=length(p); return grat(p*.16+4.3,n)*4.6*smoothstep(3.,9.,r)*(.65+.5*rn(p*.07)) - .2; }
vec3 himmel(vec3 d){
  float h=max(d.y,0.); vec3 c=mix(horizont,zenit,pow(h,.42)); float s=max(dot(d,S),0.);
  c+=licht*(pow(s,6.)*.28+pow(s,40.)*.5)*(1.-nacht*.75); c+=licht*(nacht>.5?smoothstep(.99955,.9997,s)*5.:smoothstep(.9992,.9997,s)*14.);
  if(d.y>.01){ vec2 p=d.xz/(d.y+.12); float w=smoothstep(.62-.3*wolken,.95,fb(p*1.3+7.)); float w2=fb(p*1.3+7.+S.xz*.12);
    c=mix(c,mix(horizont,licht,.55)*(1.1-.6*w2)*(nacht>.5?.25:1.)+licht*pow(s,8.)*.5,w*smoothstep(.01,.18,d.y)*.85); }
  if(nacht>.5 && d.y>.02){
    vec3 q=floor(d*230.); float st=fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5); c+=vec3(.8,.9,1.)*smoothstep(.9975,1.,st)*1.6*smoothstep(.02,.3,d.y);
    vec3 a=vec3(0.); for(int i=0;i<34;i++){ float k=float(i)/34., hh=1.+k*1.5; vec2 p=d.xz/d.y*hh; if(length(p)>14.) continue; float b=rn(p*.45+1.3)*2.+rn(p*1.1)*.8; float v=pow(1.-abs(sin(p.x*.55+b*2.1)),9.); a+=mix(vec3(.05,1.,.45),vec3(.6,.12,.9),k)*v*exp(-k*2.4)*(.4+rn(p*5.)*.9); }
    c+=a*.13*smoothstep(.03,.25,d.y); }
  return c; }
void main(){
  vec3 d=normalize(vD), o=vec3(0.,2.7,0.); vec3 c=himmel(d); float tn=1e5; float meer=.75;
  if(d.y<.42 && d.y>-.75){
    float t=2.5; bool hit=false; for(int i=0;i<90;i++){ vec3 p=o+d*t; if(p.y<meer-.3||t>46.) break; float h=p.y-H(p.xz,5); if(h<.004*t){hit=true;break;} t+=clamp(h*.42,.03+.004*t,1.4); }
    if(hit){ vec3 p=o+d*t; float e=.012*t*.35; vec3 n=normalize(vec3(H(p.xz-vec2(e,0.),7)-H(p.xz+vec2(e,0.),7),2.*e,H(p.xz-vec2(0.,e),7)-H(p.xz+vec2(0.,e),7)));
      float fels=smoothstep(.62,.45,n.y+rn(p.xz*9.)*.12), l=max(dot(n,S),0.); vec3 alb=mix(vec3(.86,.9,.96),vec3(.16,.15,.17),fels);
      float sch=1.; vec3 q=p+n*.03; for(int i=1;i<9;i++){ vec3 r=q+S*float(i)*.16; if(r.y<H(r.xz,4)){sch=.12;break;} }
      vec3 m=alb*(licht*l*sch*(nacht>.5?.5:1.9)+zenit*(nacht>.5?1.5:.75)+horizont*.18); float f=1.-exp(-t*.045); c=mix(m,mix(dunst,horizont,.5)+licht*pow(max(dot(d,S),0.),5.)*.25*(1.-nacht),f*.85); tn=t; }
  }
  if(d.y<0.){ float t=(o.y-meer)/-d.y; if(t<tn){ vec2 p=d.xz*t; float w=fb(p*.55), w2=fb(p*.55+S.xz*.35); vec3 k=mix(dunst*.75,mix(horizont,licht,.4)*1.05,clamp(.35+(w-w2)*2.6+w*.4,0.,1.)); if(nacht>.5) k=mix(dunst*.6,horizont*1.5,w); c=mix(k,mix(dunst,horizont,.6),1.-exp(-t*.035)); } }
  gl_FragColor=vec4(min(c,vec3(14.)),1.);
}`;

const fertig = {};
export function backeHimmel(renderer, art, groesse = 1024) {
  if (fertig[art]) return fertig[art];
  const s = STIMMUNG[art], szene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, fragmentShader: FRAG, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    uniforms: { R: { value: rauschtextur() }, S: { value: s.sonne }, licht: { value: s.licht }, zenit: { value: s.zenit }, horizont: { value: s.horizont }, dunst: { value: s.dunst }, wolken: { value: s.wolken }, nacht: { value: s.nacht } } });
  const kiste = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat); szene.add(kiste);
  const ziel = new THREE.WebGLCubeRenderTarget(groesse, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(0.1, 50, ziel).update(renderer, szene); renderer.toneMapping = tm;
  const pm = new THREE.PMREMGenerator(renderer), umgebung = pm.fromCubemap(ziel.texture).texture;
  kiste.geometry.dispose(); mat.dispose(); return (fertig[art] = { himmel: ziel.texture, umgebung });
}

// Dunst, der zur Sonne hin aufglüht; ersetzt den Standardnebel aller Materialien
export function setzeNebel(s) {
  const v = (c) => `vec3(${c.x.toFixed(4)},${c.y.toFixed(4)},${c.z.toFixed(4)})`, K = THREE.ShaderChunk;
  K.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
  K.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z; vFogW=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
  K.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogDensity;\n#endif';
  K.fog_fragment = `#ifdef USE_FOG\n float fogFactor=1.-exp(-fogDensity*max(vFogDepth-12.,0.)); float fs=max(dot(normalize(vFogW),${v(s.sonne)}),0.); gl_FragColor.rgb=mix(gl_FragColor.rgb, fogColor+${v(s.licht)}*pow(fs,5.)*${s.nacht ? '.08' : '.3'}, fogFactor);\n#endif`;
}
