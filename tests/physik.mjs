// Lässt KI-Fahrer alle Strecken abfahren und prüft Physik und Wertung.
import assert from 'node:assert/strict';
import { STRECKEN, Strecke } from '../js/strecke.js';
import { Fahrer, DT, leereEingabe } from '../js/physik.js';
import { KI } from '../js/ki.js';
import { bewerte } from '../js/tricks.js';

for (const def of STRECKEN) {
  const t0 = performance.now(), s = new Strecke(def);
  console.log(`\n${def.name}: ${s.laenge} m, ${s.schanzen.length} Schanzen, ${s.rails.length} Rails, ${s.baeume.length} Bäume (${(performance.now() - t0) | 0} ms)`);
  for (let n = 0; n < 4; n++) {
    const f = new Fahrer(s), ki = new KI(f, 0.4 + n * 0.2, n * 7 + 1), z = {}, tricks = []; f.modus = 'boden'; f.setze((n - 1.5) * 3, 6);
    let i = 0; for (; i < 120 * 260 && !f.fertig; i++) {
      ki.denke(); f.schritt(); assert(Number.isFinite(f.pos.x + f.pos.y + f.vel.z), 'NaN');
      for (const e of f.ereignisse) { z[e.art] = (z[e.art] || 0) + 1; if (e.art === 'trick') tricks.push(e.name); if (e.art === 'sturz') z[e.grund] = (z[e.grund] || 0) + 1; } f.ereignisse.length = 0;
    }
    assert(f.fertig, `KI ${n} kommt auf ${def.name} nicht ins Ziel (z=${f.pos.z})`);
    console.log(`  KI ${n}: ${f.zielzeit.toFixed(1)} s, max ${(f.maxTempo * 3.6) | 0} km/h, Flug ${f.laengsterFlug.toFixed(1)} s, ${f.punkte} P,`, JSON.stringify(z), tricks.slice(0, 3).join(' | '));
  }
}

// Eine Schanze sauber mit 720 fahren
{
  const s = new Strecke(STRECKEN[0]), k = s.schanzen.find((x) => x.art === 'gross'), f = new Fahrer(s); f.setze(0, k.z - 40); f.modus = 'boden'; f.vel.set(0, -11, 26); f.meter = 1; f.ueberZeit = 20;
  let trick = null;
  for (let i = 0; i < 2000 && !trick; i++) {
    const e = f.ein; Object.assign(e, leereEingabe());
    if (f.modus === 'boden') e.sprung = f.b.schanze && f.b.entlang < k.len - 1;
    else { e.x = f.bisBoden > 0.8 ? 1 : 0; e.boost = f.luftZeit > 0.4 && f.luftZeit < 0.5; }
    f.schritt(); trick = f.ereignisse.find((x) => x.art === 'trick');
    assert(!f.ereignisse.some((x) => x.art === 'sturz'), 'Sturz trotz sauberer Landung');
  }
  console.log('\nGroße Schanze:', trick); assert(trick.ueber === 1 && f.buchstaben === 1);
}
assert.equal(bewerte({ dreh: Math.PI * 4, salto: 0, griffe: [], ueber: [], zeit: 1 }).name, '720');
assert.equal(bewerte({ dreh: 0, salto: -Math.PI * 4, griffe: [], ueber: [], zeit: 1 }).name, 'Double Backflip');
console.log('\nAlles in Ordnung.');
