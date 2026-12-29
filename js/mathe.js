// Kleine Rechenhelfer, ohne DOM, damit Physik und Tests sie teilen.
export const klemm = (v, a, b) => (v < a ? a : v > b ? b : v);
export const misch = (a, b, t) => a + (b - a) * t;
export const glatt = (a, b, v) => { const t = klemm((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const daempf = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const winkel = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export function zufall(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Wertrauschen, Ergebnis -1..1, mit stetiger Krümmung
export function rauschen(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y, n) {
  let s = 0, a = 0.5;
  for (let i = 0; i < n; i++) { s += a * rauschen(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; }
  return s;
}
