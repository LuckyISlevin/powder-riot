// Tastatur, Gamepad und Touch liefern dieselben fünf Werte: x, y, sprung, boost, griff
import { klemm } from './mathe.js';
const TASTEN = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'h', KeyW: 'h', ArrowDown: 't', KeyS: 't', Space: 'sprung', KeyJ: 'griff', KeyE: 'griff', KeyK: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost' };
export class Eingabe {
  constructor(el, wenn) {
    this.g = new Set(); this.touch = { x: 0, y: 0 }; this.wenn = wenn; this.beruehrt = matchMedia('(pointer: coarse)').matches; this.pad = {};
    addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') { if (e.repeat || (e.code === 'Escape' && document.querySelector('dialog[open]'))) return; e.preventDefault(); wenn.pause(); return; } if (e.code === 'KeyM' && !e.repeat) wenn.ton(); if (!TASTEN[e.code] || !wenn.spielt()) return; e.preventDefault(); this.g.add(TASTEN[e.code]); this.zeigeTouch(false); });
    addEventListener('keyup', (e) => this.g.delete(TASTEN[e.code])); addEventListener('blur', () => this.g.clear());
    this.flaeche = el; const stick = el.querySelector('#stick'), knopf = stick.firstElementChild, feld = el.querySelector('#lenkfeld'); let id = null, ox = 0, oy = 0; const R = 52;
    const bewege = (e) => { let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy); if (d > R) { ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; stick.style.translate = `${ox}px ${oy}px`; } knopf.style.translate = `${dx}px ${dy}px`; const k = (v) => { v /= R; const a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * klemm((a - 0.16) / 0.72, 0, 1); }; this.touch.x = k(dx); this.touch.y = k(-dy); };
    feld.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; feld.setPointerCapture(id); ox = e.clientX; oy = e.clientY; stick.style.translate = `${ox}px ${oy}px`; stick.classList.add('an'); bewege(e); }); feld.addEventListener('pointermove', (e) => { if (e.pointerId === id) bewege(e); });
    const ende = (e) => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; stick.classList.remove('an'); }; feld.addEventListener('pointerup', ende); feld.addEventListener('pointercancel', ende);
    for (const b of el.querySelectorAll('[data-taste]')) { const k = b.dataset.taste, aus = () => { this.g.delete(k); b.classList.remove('an'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.g.add(k); b.classList.add('an'); }); for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, aus); }
    addEventListener('touchstart', () => this.zeigeTouch(true), { passive: true }); for (const x of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(x, (e) => e.preventDefault()); this.zeigeTouch(this.beruehrt);
  }
  zeigeTouch(an) { this.beruehrt = an; document.body.classList.toggle('touch', an); }
  lies(e) {
    const g = this.g; e.x = (g.has('r') ? 1 : 0) - (g.has('l') ? 1 : 0) || this.touch.x; e.y = (g.has('h') ? 1 : 0) - (g.has('t') ? 1 : 0) || this.touch.y; e.sprung = g.has('sprung'); e.boost = g.has('boost'); e.griff = g.has('griff');
    const p = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected); if (!p) return;
    const b = (i) => !!p.buttons[i]?.pressed, tot = (v) => (Math.abs(v) < 0.18 ? 0 : v), x = tot(p.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y = -tot(p.axes[1]) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
    if (x) e.x = klemm(x, -1, 1); if (y) e.y = klemm(y, -1, 1); e.sprung ||= b(0); e.boost ||= b(2) || b(7); e.griff ||= b(1) || b(3) || b(4) || b(5) || b(6); const s = b(9); if (s && !this.pad.s) this.wenn.pause(); this.pad.s = s;
  }
}
